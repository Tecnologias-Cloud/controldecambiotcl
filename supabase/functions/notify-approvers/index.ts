import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { Resend } from "https://esm.sh/resend@2.0.0";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { getCorsHeaders, handleCorsPreflightRequest } from "../_shared/cors.ts";

const resend = new Resend(Deno.env.get("RESEND_API_KEY"));
const TEAMS_WEBHOOK_URL = Deno.env.get("TEAMS_WEBHOOK_URL");

function getAppBaseUrl(): string | null {
  const url = Deno.env.get("APP_BASE_URL");
  return url ? url.trim() : null;
}

const RATE_LIMIT_MAX = 10;
const RATE_LIMIT_WINDOW_MS = 3600000; // 1 hour

interface NotifyRequest {
  changeRequestId: string;
  isResend?: boolean;
}

/**
 * Check if user has permission to access the change request
 */
async function checkAuthorization(
  supabase: any,
  userId: string,
  changeRequestId: string
): Promise<{ authorized: boolean; reason?: string }> {
  // Check user roles
  const { data: userRoles } = await supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", userId);

  const isAdminOrGestor = userRoles?.some(
    (r: { role: string }) => r.role === "admin" || r.role === "gestor"
  );

  if (isAdminOrGestor) {
    return { authorized: true };
  }

  // Check if user is requester
  const { data: changeRequest } = await supabase
    .from("change_requests")
    .select("requester_id")
    .eq("id", changeRequestId)
    .single();

  if (changeRequest?.requester_id === userId) {
    return { authorized: true };
  }

  // Check if user is approver
  const { data: isApprover } = await supabase
    .from("change_request_approvers")
    .select("id")
    .eq("change_request_id", changeRequestId)
    .eq("user_id", userId)
    .single();

  if (isApprover) {
    return { authorized: true };
  }

  return { authorized: false, reason: "No tienes permiso para esta solicitud" };
}

/**
 * Check rate limiting based on audit_logs
 */
async function checkRateLimit(
  supabase: any,
  userId: string,
  action: string
): Promise<{ allowed: boolean; count?: number }> {
  const oneHourAgo = new Date(Date.now() - RATE_LIMIT_WINDOW_MS).toISOString();
  
  const { count } = await supabase
    .from("audit_logs")
    .select("*", { count: "exact", head: true })
    .eq("user_id", userId)
    .eq("action", action)
    .gte("created_at", oneHourAgo);

  if (count !== null && count >= RATE_LIMIT_MAX) {
    return { allowed: false, count };
  }

  return { allowed: true, count: count || 0 };
}

const handler = async (req: Request): Promise<Response> => {
  console.log("[notify-approvers] Function called");
  
  const corsResponse = handleCorsPreflightRequest(req);
  if (corsResponse) return corsResponse;

  const corsHeaders = getCorsHeaders(req);

  try {
    // Verify user is authenticated
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      console.error("[notify-approvers] No authorization header");
      return new Response(
        JSON.stringify({ success: false, error: "No autorizado" }),
        { status: 401, headers: { "Content-Type": "application/json", ...corsHeaders } }
      );
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const authSupabase = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } }
    });

    const { data: { user }, error: userError } = await authSupabase.auth.getUser();
    if (userError || !user) {
      console.error("[notify-approvers] Auth error:", userError);
      return new Response(
        JSON.stringify({ success: false, error: "No autorizado" }),
        { status: 401, headers: { "Content-Type": "application/json", ...corsHeaders } }
      );
    }

    console.log("[notify-approvers] User authenticated:", user.id);

    const { changeRequestId, isResend }: NotifyRequest = await req.json();
    console.log("[notify-approvers] Processing change request:", changeRequestId, "isResend:", isResend);

    if (!changeRequestId) {
      throw new Error("changeRequestId is required");
    }

    // Create Supabase client with service role for data operations
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    // Authorization check
    const authCheck = await checkAuthorization(supabase, user.id, changeRequestId);
    if (!authCheck.authorized) {
      console.warn("[notify-approvers] Authorization denied for user:", user.id);
      return new Response(
        JSON.stringify({ success: false, error: authCheck.reason }),
        { status: 403, headers: { "Content-Type": "application/json", ...corsHeaders } }
      );
    }

    // Rate limiting check
    const rateCheck = await checkRateLimit(supabase, user.id, "notificacion_enviada");
    if (!rateCheck.allowed) {
      console.warn("[notify-approvers] Rate limit exceeded for user:", user.id, "count:", rateCheck.count);
      return new Response(
        JSON.stringify({ 
          success: false, 
          error: "Has excedido el límite de notificaciones. Intenta de nuevo más tarde." 
        }),
        { status: 429, headers: { "Content-Type": "application/json", ...corsHeaders } }
      );
    }

    // Fetch change request details
    const { data: changeRequest, error: crError } = await supabase
      .from("change_requests")
      .select("*")
      .eq("id", changeRequestId)
      .single();

    if (crError || !changeRequest) {
      console.error("[notify-approvers] Error fetching change request:", crError);
      throw new Error("Solicitud de cambio no encontrada");
    }

    // Fetch project data
    const { data: project } = await supabase
      .from("projects")
      .select("id, name, code, jenkins_job_prod")
      .eq("id", changeRequest.project_id)
      .single();

    // Fetch requester data
    const { data: requester } = await supabase
      .from("profiles")
      .select("full_name, email")
      .eq("id", changeRequest.requester_id)
      .single();

    console.log("[notify-approvers] Change request fetched:", {
      id: changeRequest.id,
      request_number: changeRequest.request_number,
      environment: changeRequest.environment,
      status: changeRequest.status,
    });

    // Fetch approvers
    const { data: approversData, error: approversError } = await supabase
      .from("change_request_approvers")
      .select("*")
      .eq("change_request_id", changeRequestId);

    if (approversError) {
      console.error("[notify-approvers] Error fetching approvers:", approversError);
    }

    const approversList = approversData || [];
    console.log("[notify-approvers] Approvers count:", approversList.length);

    // Get approver profiles
    const approverUserIds = approversList.filter(a => a.user_id).map(a => a.user_id);
    let approverProfiles: Record<string, { full_name: string; email: string }> = {};
    
    if (approverUserIds.length > 0) {
      const { data: profilesData } = await supabase
        .from("profiles")
        .select("id, full_name, email")
        .in("id", approverUserIds);
      
      if (profilesData) {
        approverProfiles = profilesData.reduce((acc: any, p: any) => {
          acc[p.id] = { full_name: p.full_name, email: p.email };
          return acc;
        }, {});
      }
    }

    // Build email list
    const emailList: { email: string; name: string }[] = [];
    
    for (const approver of approversList) {
      if (approver.user_id && approverProfiles[approver.user_id]?.email) {
        emailList.push({ 
          email: approverProfiles[approver.user_id].email, 
          name: approverProfiles[approver.user_id].full_name 
        });
      } else if (approver.external_email) {
        emailList.push({ email: approver.external_email, name: approver.external_email.split("@")[0] });
      }
    }

    // Add requester in CC
    if (requester?.email) {
      emailList.push({ 
        email: requester.email, 
        name: requester.full_name 
      });
    }

    console.log("[notify-approvers] Email list:", emailList.map(e => e.email));

    const appBaseUrl = getAppBaseUrl();
    if (!appBaseUrl) {
      console.error("[notify-approvers] APP_BASE_URL not configured");
      return new Response(
        JSON.stringify({ success: false, error: "No está configurada la URL pública de la aplicación (APP_BASE_URL)." }),
        { status: 500, headers: { "Content-Type": "application/json", ...corsHeaders } }
      );
    }

    const requestLink = `${appBaseUrl}/solicitud/${changeRequestId}`;
    const projectName = project?.name || "Proyecto";
    const projectCode = project?.code || "N/A";
    
    // Track notification results
    let emailSuccess = false;
    let emailError: string | null = null;
    let teamsSuccess = false;
    let teamsError: string | null = null;

    // Send emails to approvers
    const emailResults = [];
    for (const recipient of emailList) {
      try {
        console.log("[notify-approvers] Sending email to:", recipient.email);
        const emailResponse = await resend.emails.send({
          from: "Control de Cambios <onboarding@resend.dev>",
          to: [recipient.email],
          subject: `Nueva solicitud de paso a producción – ${projectName} – #${changeRequest.request_number}`,
          html: `
            <!DOCTYPE html>
            <html>
            <head>
              <style>
                body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
                .container { max-width: 600px; margin: 0 auto; padding: 20px; }
                .header { background-color: #1a365d; color: white; padding: 20px; text-align: center; }
                .content { padding: 20px; background-color: #f8fafc; }
                .info-row { margin: 10px 0; padding: 8px 0; border-bottom: 1px solid #e2e8f0; }
                .info-label { font-weight: bold; color: #64748b; }
                .info-value { color: #1e293b; }
                .button { 
                  display: inline-block; 
                  background-color: #3b82f6; 
                  color: white; 
                  padding: 12px 24px; 
                  text-decoration: none; 
                  border-radius: 6px; 
                  margin-top: 20px;
                }
                .footer { text-align: center; padding: 20px; color: #64748b; font-size: 12px; }
              </style>
            </head>
            <body>
              <div class="container">
                <div class="header">
                  <h1 style="margin: 0;">Nueva Solicitud de Paso a Producción</h1>
                </div>
                <div class="content">
                  <p>Hola ${recipient.name},</p>
                  <p>Se ha creado una nueva solicitud de paso a producción que requiere tu revisión:</p>
                  
                  <div class="info-row">
                    <span class="info-label">Proyecto:</span>
                    <span class="info-value">${projectName} (${projectCode})</span>
                  </div>
                  <div class="info-row">
                    <span class="info-label">Entorno:</span>
                    <span class="info-value">${changeRequest.environment}</span>
                  </div>
                  <div class="info-row">
                    <span class="info-label">Versión/Tag:</span>
                    <span class="info-value">${changeRequest.version_tag}</span>
                  </div>
                  ${changeRequest.namespaces ? `
                  <div class="info-row">
                    <span class="info-label">Namespaces:</span>
                    <span class="info-value">${changeRequest.namespaces}</span>
                  </div>
                  ` : ''}
                  <div class="info-row">
                    <span class="info-label">Resumen:</span>
                    <span class="info-value">${changeRequest.summary}</span>
                  </div>
                  <div class="info-row">
                    <span class="info-label">Estado:</span>
                    <span class="info-value">En espera de aprobación</span>
                  </div>
                  <div class="info-row">
                    <span class="info-label">Solicitante:</span>
                    <span class="info-value">${requester?.full_name || 'N/A'}</span>
                  </div>
                  
                  <p style="text-align: center; margin-top: 30px;">
                    <a href="${requestLink}" class="button" style="color: white;">
                      Ver Solicitud y Aprobar/Rechazar
                    </a>
                  </p>
                </div>
                <div class="footer">
                  <p>Este es un mensaje automático del sistema de Control de Cambios.</p>
                  <p>Si tienes dudas, contacta al administrador del sistema.</p>
                </div>
              </div>
            </body>
            </html>
          `,
        });
        
        console.log("[notify-approvers] Email sent successfully to:", recipient.email, "Response:", JSON.stringify(emailResponse));
        emailResults.push({ email: recipient.email, success: true });
      } catch (emailErr: any) {
        console.error("[notify-approvers] Error sending email to:", recipient.email, "Error:", emailErr?.message || emailErr);
        emailResults.push({ email: recipient.email, success: false, error: emailErr?.message });
      }
    }

    // Determine email success/error
    const successfulEmails = emailResults.filter(r => r.success);
    const failedEmails = emailResults.filter(r => !r.success);
    
    if (successfulEmails.length > 0) {
      emailSuccess = true;
    }
    if (failedEmails.length > 0) {
      emailError = `Falló envío a: ${failedEmails.map(f => f.email).join(", ")}`;
    }

    // Send Teams notification
    if (TEAMS_WEBHOOK_URL) {
      try {
        console.log("[notify-approvers] Sending Teams notification to webhook");
        const teamsPayload = {
          "@type": "MessageCard",
          "@context": "http://schema.org/extensions",
          "themeColor": "0076D7",
          "summary": `Nueva solicitud de paso a PRODUCCIÓN - ${projectName}`,
          "sections": [{
            "activityTitle": "🚀 Nueva solicitud de paso a PRODUCCIÓN",
            "facts": [
              { "name": "Proyecto", "value": `${projectName} (${projectCode})` },
              { "name": "Entorno", "value": changeRequest.environment },
              { "name": "Versión/Tag", "value": changeRequest.version_tag },
              { "name": "Namespaces", "value": changeRequest.namespaces || "No especificados" },
              { "name": "Número de solicitud", "value": `#${changeRequest.request_number}` },
              { "name": "Solicitante", "value": requester?.full_name || "N/A" },
            ],
            "markdown": true
          }],
          "potentialAction": [{
            "@type": "OpenUri",
            "name": "Ver Solicitud",
            "targets": [{ "os": "default", "uri": requestLink }]
          }]
        };

        const teamsResponse = await fetch(TEAMS_WEBHOOK_URL, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(teamsPayload),
        });

        if (teamsResponse.ok) {
          console.log("[notify-approvers] Teams notification sent successfully, status:", teamsResponse.status);
          teamsSuccess = true;
        } else {
          const teamsErrorText = await teamsResponse.text();
          console.error("[notify-approvers] Teams notification failed, status:", teamsResponse.status, "error:", teamsErrorText);
          teamsError = `HTTP ${teamsResponse.status}: ${teamsErrorText.substring(0, 200)}`;
        }
      } catch (teamsErr: any) {
        console.error("[notify-approvers] Error sending Teams notification:", teamsErr?.message || teamsErr);
        teamsError = teamsErr?.message || "Error desconocido";
      }
    } else {
      console.log("[notify-approvers] TEAMS_WEBHOOK_URL not configured, skipping Teams notification");
      teamsError = "TEAMS_WEBHOOK_URL no configurado";
    }

    // Update change_requests with notification status
    const updateData: any = {
      email_notifications_sent: emailSuccess,
      email_notifications_at: emailSuccess ? new Date().toISOString() : null,
      email_notifications_error: emailError,
      teams_notification_sent: teamsSuccess,
      teams_notification_at: teamsSuccess ? new Date().toISOString() : null,
      teams_notification_error: teamsError,
    };

    console.log("[notify-approvers] Updating change_request with notification status:", updateData);

    const { error: updateError } = await supabase
      .from("change_requests")
      .update(updateData)
      .eq("id", changeRequestId);

    if (updateError) {
      console.error("[notify-approvers] Error updating notification status:", updateError);
    }

    // Log notification event in audit_logs
    const auditAction = isResend 
      ? (emailSuccess ? "notify_email_resend" : "notify_email_resend_error")
      : "notificacion_enviada";
    
    await supabase.from("audit_logs").insert({
      user_id: user.id,
      action: auditAction,
      entity_type: "change_request",
      entity_id: changeRequestId,
      details: {
        emails_sent: successfulEmails.length,
        emails_failed: failedEmails.length,
        teams_notified: teamsSuccess,
        teams_error: teamsError,
        isResend: isResend || false,
      },
    });

    // Log errors to audit_logs if any
    if (emailError) {
      await supabase.from("audit_logs").insert({
        user_id: user.id,
        action: "notify_email_error",
        entity_type: "change_request",
        entity_id: changeRequestId,
        details: { error: emailError },
      });
    }

    if (teamsError && TEAMS_WEBHOOK_URL) {
      await supabase.from("audit_logs").insert({
        user_id: user.id,
        action: "notify_teams_error",
        entity_type: "change_request",
        entity_id: changeRequestId,
        details: { error: teamsError },
      });
    }

    return new Response(
      JSON.stringify({
        success: true,
        emailResults: {
          sent: successfulEmails.length,
          failed: failedEmails.length,
          success: emailSuccess,
          error: emailError,
        },
        teamsResult: {
          success: teamsSuccess,
          error: teamsError,
        },
      }),
      {
        status: 200,
        headers: { "Content-Type": "application/json", ...corsHeaders },
      }
    );
  } catch (error: any) {
    console.error("[notify-approvers] Error:", error);
    return new Response(
      JSON.stringify({ success: false, error: error.message }),
      {
        status: 500,
        headers: { "Content-Type": "application/json", ...getCorsHeaders(req) },
      }
    );
  }
};

serve(handler);

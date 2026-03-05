import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { getCorsHeaders, handleCorsPreflightRequest } from "../_shared/cors.ts";

const RATE_LIMIT_MAX = 10;
const RATE_LIMIT_WINDOW_MS = 3600000; // 1 hour

interface NotifyClickUpRequest {
  changeRequestId: string;
  tipoEvento: "nueva_solicitud" | "aprobada";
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

  const { data: changeRequest } = await supabase
    .from("change_requests")
    .select("requester_id")
    .eq("id", changeRequestId)
    .single();

  if (changeRequest?.requester_id === userId) {
    return { authorized: true };
  }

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

/**
 * Create a task in ClickUp using the API
 */
async function createClickUpTask(
  apiToken: string,
  listId: string,
  taskData: {
    name: string;
    description: string;
    status?: string;
    priority?: number;
    dueDate?: number | null;
    tags?: string[];
  }
): Promise<{ success: boolean; taskId?: string; taskUrl?: string; error?: string; httpStatus?: number }> {
  const url = `https://api.clickup.com/api/v2/list/${listId}/task`;
  
  const payload: any = {
    name: taskData.name,
    description: taskData.description,
    priority: taskData.priority ?? 3, // 3 = Normal priority
  };

  // Add due_date if provided (in milliseconds)
  if (taskData.dueDate) {
    payload.due_date = taskData.dueDate;
  }

  // Add tags if provided
  if (taskData.tags && taskData.tags.length > 0) {
    payload.tags = taskData.tags;
  }

  // Note: status is intentionally not set to let ClickUp use the default status
  // Setting an invalid status would cause an error

  console.log("[notify-clickup] Creating ClickUp task with payload:", JSON.stringify(payload, null, 2));

  try {
    const response = await fetch(url, {
      method: "POST",
      headers: {
        "Authorization": apiToken,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });

    const responseText = await response.text();
    console.log("[notify-clickup] ClickUp API response status:", response.status);
    console.log("[notify-clickup] ClickUp API response body:", responseText);

    if (response.ok) {
      const data = JSON.parse(responseText);
      return {
        success: true,
        taskId: data.id,
        taskUrl: data.url,
      };
    } else {
      let errorMessage = `HTTP ${response.status}`;
      try {
        const errorData = JSON.parse(responseText);
        if (errorData.err) {
          errorMessage = `HTTP ${response.status} – ClickUp API error: ${errorData.err}`;
        } else if (errorData.error) {
          errorMessage = `HTTP ${response.status} – ClickUp API error: ${errorData.error}`;
        } else if (errorData.message) {
          errorMessage = `HTTP ${response.status} – ClickUp API error: ${errorData.message}`;
        }
      } catch {
        errorMessage = `HTTP ${response.status} – Error al llamar a ClickUp`;
      }

      return {
        success: false,
        error: errorMessage,
        httpStatus: response.status,
      };
    }
  } catch (err: any) {
    console.error("[notify-clickup] Network error calling ClickUp API:", err);
    return {
      success: false,
      error: `Error de red: ${err.message || String(err)}`,
    };
  }
}

serve(async (req: Request): Promise<Response> => {
  const corsResponse = handleCorsPreflightRequest(req);
  if (corsResponse) return corsResponse;

  const corsHeaders = getCorsHeaders(req);

  try {
    // Verify JWT authentication
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      console.error("[notify-clickup] No authorization header provided");
      return new Response(
        JSON.stringify({ error: "No authorization header" }),
        { status: 401, headers: { "Content-Type": "application/json", ...corsHeaders } }
      );
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const clickupApiToken = Deno.env.get("CLICKUP_API_TOKEN");
    const clickupListId = Deno.env.get("CLICKUP_LIST_ID");
    const appBaseUrl = Deno.env.get("APP_BASE_URL");

    // Validate required secrets
    if (!clickupApiToken) {
      console.error("[notify-clickup] CLICKUP_API_TOKEN not configured");
      return new Response(
        JSON.stringify({ 
          success: false,
          error: "clickup_api_token_not_configured", 
          message: "No está configurado el token de API de ClickUp (CLICKUP_API_TOKEN)." 
        }),
        { status: 500, headers: { "Content-Type": "application/json", ...corsHeaders } }
      );
    }

    if (!clickupListId) {
      console.error("[notify-clickup] CLICKUP_LIST_ID not configured");
      return new Response(
        JSON.stringify({ 
          success: false,
          error: "clickup_list_id_not_configured", 
          message: "No está configurado el ID de lista de ClickUp (CLICKUP_LIST_ID)." 
        }),
        { status: 500, headers: { "Content-Type": "application/json", ...corsHeaders } }
      );
    }

    if (!appBaseUrl) {
      console.error("[notify-clickup] APP_BASE_URL not configured");
      return new Response(
        JSON.stringify({ 
          success: false,
          error: "app_base_url_not_configured", 
          message: "No está configurada la URL pública de la aplicación (APP_BASE_URL)." 
        }),
        { status: 500, headers: { "Content-Type": "application/json", ...corsHeaders } }
      );
    }

    // Verify user authentication
    const supabaseAuth = createClient(supabaseUrl, Deno.env.get("SUPABASE_ANON_KEY")!, {
      auth: { persistSession: false },
      global: { headers: { Authorization: authHeader } },
    });

    const { data: { user }, error: authError } = await supabaseAuth.auth.getUser();
    if (authError || !user) {
      console.error("[notify-clickup] Authentication failed:", authError);
      return new Response(
        JSON.stringify({ error: "No autorizado" }),
        { status: 401, headers: { "Content-Type": "application/json", ...corsHeaders } }
      );
    }

    // Parse request body
    const { changeRequestId, tipoEvento, isResend }: NotifyClickUpRequest = await req.json();

    if (!changeRequestId || !tipoEvento) {
      return new Response(
        JSON.stringify({ error: "changeRequestId y tipoEvento son requeridos" }),
        { status: 400, headers: { "Content-Type": "application/json", ...corsHeaders } }
      );
    }

    console.log(`[notify-clickup] Processing for change request ${changeRequestId}, tipo: ${tipoEvento}, isResend: ${isResend}`);

    // Create service role client for database operations
    const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey, {
      auth: { persistSession: false },
    });

    // Authorization check
    const authCheck = await checkAuthorization(supabaseAdmin, user.id, changeRequestId);
    if (!authCheck.authorized) {
      console.warn("[notify-clickup] Authorization denied for user:", user.id);
      return new Response(
        JSON.stringify({ error: authCheck.reason }),
        { status: 403, headers: { "Content-Type": "application/json", ...corsHeaders } }
      );
    }

    // Rate limiting check
    const rateCheck = await checkRateLimit(supabaseAdmin, user.id, "notify_clickup");
    if (!rateCheck.allowed) {
      console.warn("[notify-clickup] Rate limit exceeded for user:", user.id, "count:", rateCheck.count);
      return new Response(
        JSON.stringify({ error: "Has excedido el límite de notificaciones. Intenta de nuevo más tarde." }),
        { status: 429, headers: { "Content-Type": "application/json", ...corsHeaders } }
      );
    }

    // Fetch change request details
    const { data: changeRequest, error: crError } = await supabaseAdmin
      .from("change_requests")
      .select("*")
      .eq("id", changeRequestId)
      .single();

    if (crError || !changeRequest) {
      console.error("[notify-clickup] Change request not found:", crError);
      return new Response(
        JSON.stringify({ error: "Solicitud de cambio no encontrada" }),
        { status: 404, headers: { "Content-Type": "application/json", ...corsHeaders } }
      );
    }

    // Fetch project info
    const { data: project } = await supabaseAdmin
      .from("projects")
      .select("id, name, code")
      .eq("id", changeRequest.project_id)
      .single();

    // Fetch requester info
    const { data: requester } = await supabaseAdmin
      .from("profiles")
      .select("full_name, email")
      .eq("id", changeRequest.requester_id)
      .single();

    const requestNumber = `CC-${changeRequest.request_number}`;
    const projectName = project?.name || "Proyecto";
    const requestLink = `${appBaseUrl}/solicitud/${changeRequestId}`;

    // Build task name and description based on event type
    let taskName: string;
    let taskDescription: string;

    // Helper to format risks
    const formatRisks = () => {
      const risksSelected = changeRequest.risks_selected as string[] | null;
      const risksOther = changeRequest.risks_other as string | null;
      
      if (risksSelected && risksSelected.length > 0) {
        let risksText = risksSelected.filter(r => r !== "Otro").join("\n  • ");
        if (risksText) risksText = "  • " + risksText;
        if (risksOther) risksText += `\n  • Otro: ${risksOther}`;
        return risksText || "N/A";
      }
      return changeRequest.risks_considerations || "N/A";
    };

    // Helper to format rollback
    const formatRollback = () => {
      const rollbackStrategies = changeRequest.rollback_strategies as string[] | null;
      const rollbackOther = changeRequest.rollback_other as string | null;
      const rollbackDetails = changeRequest.rollback_details as string | null;
      
      let rollbackText = "";
      if (rollbackStrategies && rollbackStrategies.length > 0) {
        let strategies = rollbackStrategies.filter(r => r !== "Otro").join("\n  • ");
        if (strategies) rollbackText = "  • " + strategies;
        if (rollbackOther) rollbackText += `\n  • Otro: ${rollbackOther}`;
        if (rollbackDetails) rollbackText += `\n\nDetalle: ${rollbackDetails}`;
        return rollbackText || "N/A";
      }
      return changeRequest.rollback_plan || "N/A";
    };

    // Format QA status
    const qaStatus = changeRequest.qa_approved 
      ? `✅ Aprobado${changeRequest.qa_approved_by ? ` por ${changeRequest.qa_approved_by}` : ""}${changeRequest.qa_approved_date ? ` el ${changeRequest.qa_approved_date}` : ""}`
      : "❌ Pendiente";

    if (tipoEvento === "nueva_solicitud") {
      taskName = `[${requestNumber}] ${projectName} – ${changeRequest.version_tag} – ${changeRequest.environment}`;
      taskDescription = `Proyecto: ${projectName}
Código: ${project?.code || "N/A"}
Entorno: ${changeRequest.environment}
Versión/Tag: ${changeRequest.version_tag}
Namespaces afectados: ${changeRequest.namespaces || "N/A"}
Fecha objetivo: ${changeRequest.target_date}
Solicitante: ${requester?.full_name || requester?.email || "N/A"}

Resumen:
${changeRequest.summary}

---
GESTIÓN DE RIESGOS
---

Riesgos y Consideraciones:
${formatRisks()}

Plan de Rollback:
${formatRollback()}

QA: ${qaStatus}

📌 Ver solicitud completa: ${requestLink}`;
    } else {
      // tipoEvento === "aprobada"
      taskName = `[${requestNumber}] ✅ APROBADA – ${projectName} – ${changeRequest.version_tag}`;
      taskDescription = `Solicitud APROBADA para paso a producción

Proyecto: ${projectName}
Código: ${project?.code || "N/A"}
Entorno: ${changeRequest.environment}
Versión/Tag: ${changeRequest.version_tag}
Namespaces afectados: ${changeRequest.namespaces || "N/A"}
Fecha objetivo: ${changeRequest.target_date}
Solicitante: ${requester?.full_name || requester?.email || "N/A"}

Resumen:
${changeRequest.summary}

---
GESTIÓN DE RIESGOS
---

Riesgos y Consideraciones:
${formatRisks()}

Plan de Rollback:
${formatRollback()}

QA: ${qaStatus}

📌 Ver solicitud completa: ${requestLink}`;
    }

    // Parse target_date to due_date timestamp (in milliseconds)
    let dueDate: number | null = null;
    if (changeRequest.target_date) {
      try {
        const targetDate = new Date(changeRequest.target_date);
        if (!isNaN(targetDate.getTime())) {
          dueDate = targetDate.getTime();
        }
      } catch {
        console.warn("[notify-clickup] Could not parse target_date:", changeRequest.target_date);
      }
    }

    // Create task in ClickUp
    const result = await createClickUpTask(clickupApiToken, clickupListId, {
      name: taskName,
      description: taskDescription,
      priority: 3, // Normal
      dueDate,
      tags: ["ControlCambio", project?.code || projectName],
    });

    const now = new Date().toISOString();

    // Update change request with result
    if (result.success) {
      await supabaseAdmin
        .from("change_requests")
        .update({
          clickup_notification_sent: true,
          clickup_notification_at: now,
          clickup_notification_error: null,
          clickup_task_id: result.taskId,
        })
        .eq("id", changeRequestId);

      // Log success to audit
      const auditAction = isResend ? "notify_clickup_resend" : "notify_clickup";
      await supabaseAdmin.from("audit_logs").insert({
        user_id: user.id,
        entity_type: "change_request",
        entity_id: changeRequestId,
        action: auditAction,
        details: {
          tipoEvento,
          isResend: isResend || false,
          taskId: result.taskId,
          taskUrl: result.taskUrl,
        },
      });

      console.log(`[notify-clickup] ClickUp task created successfully: ${result.taskId}`);

      return new Response(
        JSON.stringify({
          success: true,
          taskId: result.taskId,
          taskUrl: result.taskUrl,
        }),
        { status: 200, headers: { "Content-Type": "application/json", ...corsHeaders } }
      );
    } else {
      // Save error to change request
      await supabaseAdmin
        .from("change_requests")
        .update({
          clickup_notification_sent: false,
          clickup_notification_at: now,
          clickup_notification_error: result.error,
        })
        .eq("id", changeRequestId);

      // Log error to audit
      const auditAction = isResend ? "notify_clickup_resend_error" : "notify_clickup_error";
      await supabaseAdmin.from("audit_logs").insert({
        user_id: user.id,
        entity_type: "change_request",
        entity_id: changeRequestId,
        action: auditAction,
        details: {
          tipoEvento,
          isResend: isResend || false,
          error: result.error,
          httpStatus: result.httpStatus,
        },
      });

      console.error(`[notify-clickup] Failed to create ClickUp task: ${result.error}`);

      return new Response(
        JSON.stringify({
          success: false,
          error: result.error,
          errorMessage: result.error,
        }),
        { status: 200, headers: { "Content-Type": "application/json", ...corsHeaders } }
      );
    }
  } catch (error: any) {
    console.error("[notify-clickup] Unexpected error:", error);
    return new Response(
      JSON.stringify({ success: false, error: "Error interno del servidor", errorMessage: error.message }),
      { status: 500, headers: { "Content-Type": "application/json", ...getCorsHeaders(req) } }
    );
  }
});

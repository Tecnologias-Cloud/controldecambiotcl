import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { getCorsHeaders, handleCorsPreflightRequest } from "../_shared/cors.ts";

const RATE_LIMIT_MAX = 5;
const RATE_LIMIT_WINDOW_MS = 3600000; // 1 hour

// Job de Jenkins a usar para Pecunpay Producción Chile
const JENKINS_JOB_NAME = "PECUNPAY-APIS-PROD-GITLAB-JP";

interface TriggerRequest {
  changeRequestId: string;
}

interface DeploymentRunResult {
  id: string;
  status: "DISPARADO" | "ERROR";
  errorMessage?: string;
}

/**
 * Check if user has permission to trigger deployment for the change request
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

  return { authorized: false, reason: "Solo administradores, gestores o el solicitante pueden disparar despliegues" };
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
 * Trigger Jenkins deployment for PECUNPAY-APIS-PROD-GITLAB-JP
 */
async function triggerJenkinsDeployment(
  jenkinsBaseUrl: string,
  jenkinsUser: string,
  jenkinsToken: string,
  params: {
    CHANGE_ID: string;
    RELEASE_TAG: string;
    SKIP_SWAGGER: string;
    FORCE_RESTART: string;
    IMG_OVERRIDE: string;
  }
): Promise<{ success: boolean; statusCode?: number; error?: string }> {
  const url = `${jenkinsBaseUrl}/job/${JENKINS_JOB_NAME}/buildWithParameters`;
  
  // Construir el body como x-www-form-urlencoded
  const formData = new URLSearchParams();
  formData.append("CHANGE_ID", params.CHANGE_ID);
  formData.append("RELEASE_TAG", params.RELEASE_TAG);
  formData.append("SKIP_SWAGGER", params.SKIP_SWAGGER);
  formData.append("FORCE_RESTART", params.FORCE_RESTART);
  formData.append("IMG_OVERRIDE", params.IMG_OVERRIDE);

  console.log(`[trigger-jenkins] Calling Jenkins: ${url}`);
  console.log(`[trigger-jenkins] Parameters: CHANGE_ID=${params.CHANGE_ID}, RELEASE_TAG=${params.RELEASE_TAG}`);

  try {
    const response = await fetch(url, {
      method: "POST",
      headers: {
        "Authorization": `Basic ${btoa(`${jenkinsUser}:${jenkinsToken}`)}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: formData.toString(),
    });

    console.log(`[trigger-jenkins] Jenkins response status: ${response.status}`);

    // Jenkins devuelve 201 para build creado exitosamente, pero también puede ser 200
    if (response.ok || response.status === 201) {
      return { success: true, statusCode: response.status };
    }

    // Error de Jenkins
    const errorText = await response.text().catch(() => "No response body");
    console.error(`[trigger-jenkins] Jenkins error: ${response.status} - ${errorText}`);
    
    return { 
      success: false, 
      statusCode: response.status,
      error: `Error HTTP ${response.status} al invocar Jenkins. ${response.status === 403 ? 'Revisa credenciales o permisos.' : ''}`.trim()
    };
  } catch (fetchError: any) {
    console.error(`[trigger-jenkins] Fetch error:`, fetchError);
    return { 
      success: false, 
      error: `Error de conexión con Jenkins: ${fetchError.message}`
    };
  }
}

/**
 * Main handler for triggering Jenkins deployment
 */
const handler = async (req: Request): Promise<Response> => {
  console.log("[trigger-jenkins] Function called");
  
  const corsResponse = handleCorsPreflightRequest(req);
  if (corsResponse) return corsResponse;

  const corsHeaders = getCorsHeaders(req);

  try {
    // Verify user is authenticated
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      console.error("[trigger-jenkins] No authorization header");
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
      console.error("[trigger-jenkins] Auth error:", userError);
      return new Response(
        JSON.stringify({ success: false, error: "No autorizado" }),
        { status: 401, headers: { "Content-Type": "application/json", ...corsHeaders } }
      );
    }

    console.log("[trigger-jenkins] User authenticated:", user.id);

    const { changeRequestId }: TriggerRequest = await req.json();
    console.log("[trigger-jenkins] Processing change request:", changeRequestId);

    if (!changeRequestId) {
      throw new Error("changeRequestId es requerido");
    }

    // Create Supabase client with service role for data operations
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    // Authorization check
    const authCheck = await checkAuthorization(supabase, user.id, changeRequestId);
    if (!authCheck.authorized) {
      console.warn("[trigger-jenkins] Authorization denied for user:", user.id);
      return new Response(
        JSON.stringify({ success: false, error: authCheck.reason }),
        { status: 403, headers: { "Content-Type": "application/json", ...corsHeaders } }
      );
    }

    // Rate limiting check
    const rateCheck = await checkRateLimit(supabase, user.id, "trigger_jenkins_deployment");
    if (!rateCheck.allowed) {
      console.warn("[trigger-jenkins] Rate limit exceeded for user:", user.id, "count:", rateCheck.count);
      return new Response(
        JSON.stringify({ 
          success: false, 
          error: "Has excedido el límite de despliegues. Intenta de nuevo más tarde." 
        }),
        { status: 429, headers: { "Content-Type": "application/json", ...corsHeaders } }
      );
    }

    // Fetch change request with project details (sin join a profiles por el error anterior)
    const { data: changeRequest, error: crError } = await supabase
      .from("change_requests")
      .select(`
        *,
        project:projects(id, name, code, jenkins_job_prod, jenkins_job_qa, git_repo_url)
      `)
      .eq("id", changeRequestId)
      .single();

    if (crError || !changeRequest) {
      console.error("[trigger-jenkins] Error fetching change request:", crError);
      throw new Error("Solicitud de cambio no encontrada");
    }

    console.log("[trigger-jenkins] Change request loaded:", {
      id: changeRequest.id,
      request_number: changeRequest.request_number,
      project_code: changeRequest.project?.code,
      environment: changeRequest.environment,
      status: changeRequest.status
    });

    // Validaciones de negocio
    // 1. Verificar que el proyecto sea PECUNPAY
    if (changeRequest.project?.code !== "PECUNPAY") {
      console.log("[trigger-jenkins] Project is not PECUNPAY, skipping Jenkins");
      return new Response(
        JSON.stringify({ 
          success: false, 
          error: "Esta solicitud no usa despliegue automático en Jenkins (solo disponible para Pecunpay).",
          skipped: true
        }),
        { status: 200, headers: { "Content-Type": "application/json", ...corsHeaders } }
      );
    }

    // 2. Verificar que el entorno sea "Producción Chile"
    if (changeRequest.environment !== "Producción Chile") {
      console.log("[trigger-jenkins] Environment is not Producción Chile, skipping Jenkins");
      return new Response(
        JSON.stringify({ 
          success: false, 
          error: "Esta solicitud no usa despliegue automático en Jenkins (solo disponible para Producción Chile).",
          skipped: true
        }),
        { status: 200, headers: { "Content-Type": "application/json", ...corsHeaders } }
      );
    }

    // 3. Verificar que la solicitud esté en estado "aprobada"
    if (changeRequest.status !== "aprobada") {
      console.log("[trigger-jenkins] Request not approved, current status:", changeRequest.status);
      return new Response(
        JSON.stringify({ 
          success: false, 
          error: `La solicitud debe estar en estado "Aprobada" para disparar el despliegue. Estado actual: ${changeRequest.status}`
        }),
        { status: 400, headers: { "Content-Type": "application/json", ...corsHeaders } }
      );
    }

    // Obtener credenciales de Jenkins
    const jenkinsBaseUrl = Deno.env.get("JENKINS_BASE_URL");
    const jenkinsUser = Deno.env.get("JENKINS_USER");
    const jenkinsToken = Deno.env.get("JENKINS_API_TOKEN");

    if (!jenkinsBaseUrl || !jenkinsUser || !jenkinsToken) {
      console.error("[trigger-jenkins] Missing Jenkins credentials");
      
      // Guardar error en deployment_runs
      const { data: deploymentRun } = await supabase
        .from("deployment_runs")
        .insert({
          change_request_id: changeRequestId,
          project_id: changeRequest.project?.id,
          jenkins_job_name: JENKINS_JOB_NAME,
          status: "ERROR",
          triggered_by: user.id,
          error_message: "Configuración de Jenkins incompleta. Contacta al administrador.",
          parameters: { note: "Missing JENKINS_BASE_URL, JENKINS_USER or JENKINS_API_TOKEN" }
        })
        .select()
        .single();

      return new Response(
        JSON.stringify({ 
          success: false, 
          error: "Configuración de Jenkins incompleta. Contacta al administrador.",
          deploymentRun
        }),
        { status: 500, headers: { "Content-Type": "application/json", ...corsHeaders } }
      );
    }

    // Construir parámetros para Jenkins
    const jenkinsParams = {
      CHANGE_ID: `CC-${changeRequest.request_number}`,
      RELEASE_TAG: changeRequest.version_tag,
      SKIP_SWAGGER: "true",
      FORCE_RESTART: "false",
      IMG_OVERRIDE: ""
    };

    console.log("[trigger-jenkins] Triggering Jenkins with params:", jenkinsParams);

    // Llamar a Jenkins
    const jenkinsResult = await triggerJenkinsDeployment(
      jenkinsBaseUrl,
      jenkinsUser,
      jenkinsToken,
      jenkinsParams
    );

    // Registrar en deployment_runs
    const deploymentRunData = {
      change_request_id: changeRequestId,
      project_id: changeRequest.project?.id,
      jenkins_job_name: JENKINS_JOB_NAME,
      status: jenkinsResult.success ? "DISPARADO" : "ERROR",
      triggered_by: user.id,
      error_message: jenkinsResult.error || null,
      parameters: jenkinsParams
    };

    const { data: deploymentRun, error: insertError } = await supabase
      .from("deployment_runs")
      .insert(deploymentRunData)
      .select()
      .single();

    if (insertError) {
      console.error("[trigger-jenkins] Error inserting deployment_run:", insertError);
    }

    // Registrar en audit_logs
    await supabase.from("audit_logs").insert({
      user_id: user.id,
      action: "trigger_jenkins_deployment",
      entity_type: "change_request",
      entity_id: changeRequestId,
      details: {
        jenkins_job: JENKINS_JOB_NAME,
        parameters: jenkinsParams,
        result: jenkinsResult.success ? "DISPARADO" : "ERROR",
        deployment_run_id: deploymentRun?.id
      }
    });

    // Actualizar change_request con estado de despliegue
    await supabase
      .from("change_requests")
      .update({
        deployment_attempted_at: new Date().toISOString(),
        deployment_status: jenkinsResult.success ? "disparado" : "error",
      })
      .eq("id", changeRequestId);

    if (jenkinsResult.success) {
      console.log("[trigger-jenkins] Deployment triggered successfully");
      return new Response(
        JSON.stringify({
          success: true,
          message: "Despliegue en Jenkins disparado correctamente.",
          deploymentRun
        }),
        { status: 200, headers: { "Content-Type": "application/json", ...corsHeaders } }
      );
    } else {
      console.error("[trigger-jenkins] Deployment failed:", jenkinsResult.error);
      return new Response(
        JSON.stringify({
          success: false,
          error: jenkinsResult.error,
          deploymentRun
        }),
        { status: 200, headers: { "Content-Type": "application/json", ...corsHeaders } }
      );
    }

  } catch (error: any) {
    console.error("[trigger-jenkins] Error:", error);
    return new Response(
      JSON.stringify({ success: false, error: error.message }),
      { status: 500, headers: { "Content-Type": "application/json", ...getCorsHeaders(req) } }
    );
  }
};

serve(handler);

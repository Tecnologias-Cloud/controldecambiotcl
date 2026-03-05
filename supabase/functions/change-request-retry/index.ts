import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { getCorsHeaders, handleCorsPreflightRequest } from "../_shared/cors.ts";

Deno.serve(async (req) => {
  const corsResponse = handleCorsPreflightRequest(req);
  if (corsResponse) return corsResponse;

  const corsHeaders = getCorsHeaders(req);

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    // Get auth header for user identification
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(
        JSON.stringify({ ok: false, error: "No authorization header" }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Verify the user
    const { data: { user }, error: authError } = await supabase.auth.getUser(
      authHeader.replace("Bearer ", "")
    );

    if (authError || !user) {
      return new Response(
        JSON.stringify({ ok: false, error: "Invalid token" }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const { change_request_id, reason } = await req.json();

    if (!change_request_id) {
      return new Response(
        JSON.stringify({ ok: false, error: "change_request_id is required" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Fetch the current request
    const { data: currentRequest, error: fetchError } = await supabase
      .from("change_requests")
      .select("*, projects(code, name)")
      .eq("id", change_request_id)
      .single();

    if (fetchError || !currentRequest) {
      return new Response(
        JSON.stringify({ ok: false, error: "Request not found" }),
        { status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Only allow retry for failed requests (ejecutada_error)
    if (currentRequest.status !== "ejecutada_error") {
      return new Response(
        JSON.stringify({ ok: false, error: "Solo se pueden reintentar solicitudes con estado ejecutada_error" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Check authorization: admin, gestor, or requester
    const { data: userRoles } = await supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", user.id);

    const roles = userRoles?.map(r => r.role) || [];
    const isAdminOrGestor = roles.includes("admin") || roles.includes("gestor");
    const isRequester = currentRequest.requester_id === user.id;

    if (!isAdminOrGestor && !isRequester) {
      return new Response(
        JSON.stringify({ ok: false, error: "No tienes permisos para reintentar esta solicitud" }),
        { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Reset the request to 'aprobada' status so Jenkins can pick it up again
    const { data: updatedRequest, error: updateError } = await supabase
      .from("change_requests")
      .update({
        status: "aprobada",
        jenkins_status: null,
        jenkins_job: null,
        jenkins_build: null,
        jenkins_url: null,
        jenkins_message: `Reintento solicitado por ${user.email}${reason ? `: ${reason}` : ""}`,
        jenkins_updated_at: null,
        deployment_status: null,
        deployment_attempted_at: null,
      })
      .eq("id", change_request_id)
      .select()
      .single();

    if (updateError) {
      console.error("Error updating request:", updateError);
      return new Response(
        JSON.stringify({ ok: false, error: "Error al actualizar solicitud" }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Log the retry action
    await supabase.from("audit_logs").insert({
      user_id: user.id,
      entity_type: "change_request",
      entity_id: change_request_id,
      action: "retry_deployment",
      details: {
        reason: reason || "Sin motivo especificado",
        previous_status: "ejecutada_error",
        new_status: "aprobada",
      },
    });

    console.log(`Change request ${change_request_id} reset to aprobada for retry by ${user.email}`);

    return new Response(
      JSON.stringify({ ok: true, request: updatedRequest }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (error: unknown) {
    console.error("Error in change-request-retry:", error);
    const message = error instanceof Error ? error.message : "Unknown error";
    return new Response(
      JSON.stringify({ ok: false, error: message }),
      { status: 500, headers: { ...getCorsHeaders(req), "Content-Type": "application/json" } }
    );
  }
});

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

    const { request_id, reason } = await req.json();

    if (!request_id) {
      return new Response(
        JSON.stringify({ ok: false, error: "request_id is required" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Fetch the current request
    const { data: currentRequest, error: fetchError } = await supabase
      .from("qa_deploy_requests")
      .select("*")
      .eq("id", request_id)
      .single();

    if (fetchError || !currentRequest) {
      return new Response(
        JSON.stringify({ ok: false, error: "Request not found" }),
        { status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Only allow retry for failed requests
    if (currentRequest.status !== "EXEC_FAIL") {
      return new Response(
        JSON.stringify({ ok: false, error: "Solo se pueden reintentar solicitudes con estado EXEC_FAIL" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Reset the request to APPROVED status so Jenkins can pick it up again
    const { data: updatedRequest, error: updateError } = await supabase
      .from("qa_deploy_requests")
      .update({
        status: "APPROVED",
        jenkins_status: null,
        jenkins_job: null,
        jenkins_build: null,
        jenkins_url: null,
        jenkins_message: `Reintento solicitado por ${user.email}${reason ? `: ${reason}` : ""}`,
        locked_by: null,
        locked_at: null,
      })
      .eq("id", request_id)
      .select()
      .single();

    if (updateError) {
      console.error("Error updating request:", updateError);
      return new Response(
        JSON.stringify({ ok: false, error: "Error al actualizar solicitud" }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    console.log(`QA request ${request_id} reset to APPROVED for retry by ${user.email}`);

    return new Response(
      JSON.stringify({ ok: true, request: updatedRequest }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (error: unknown) {
    console.error("Error in qa-retry:", error);
    const message = error instanceof Error ? error.message : "Unknown error";
    return new Response(
      JSON.stringify({ ok: false, error: message }),
      { status: 500, headers: { ...getCorsHeaders(req), "Content-Type": "application/json" } }
    );
  }
});

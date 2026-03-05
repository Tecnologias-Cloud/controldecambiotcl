import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { getCorsHeaders, handleCorsPreflightRequest } from "../_shared/cors.ts";
import { isAuthorizedForQARequest } from "../_shared/qa-authorization.ts";

Deno.serve(async (req) => {
  const corsResponse = handleCorsPreflightRequest(req);
  if (corsResponse) return corsResponse;

  const corsHeaders = getCorsHeaders(req);

  try {
    // Get auth token from request
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(
        JSON.stringify({ ok: false, error: "Missing authorization header" }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Create Supabase clients
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

    // Auth client to verify user
    const supabaseAuth = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    });

    const { data: { user }, error: userError } = await supabaseAuth.auth.getUser();
    if (userError || !user) {
      return new Response(
        JSON.stringify({ ok: false, error: "Unauthorized" }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Service role client for DB operations
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    // Parse request body
    const body = await req.json();
    const { request_id, approver, comment } = body;

    if (!request_id) {
      return new Response(
        JSON.stringify({ ok: false, error: "Missing required field: request_id" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Get current request
    const { data: request, error: fetchError } = await supabase
      .from("qa_deploy_requests")
      .select("*")
      .eq("id", request_id)
      .single();

    if (fetchError || !request) {
      return new Response(
        JSON.stringify({ ok: false, error: "Request not found" }),
        { status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Authorization check: user must be admin, gestor, or in approvers list
    const authzResult = await isAuthorizedForQARequest(
      supabase,
      user.id,
      user.email || "",
      request.approvers || []
    );

    if (!authzResult.authorized) {
      return new Response(
        JSON.stringify({ ok: false, error: authzResult.reason }),
        { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Check if already processed
    if (!["PENDING_APPROVAL", "APPROVED"].includes(request.status)) {
      return new Response(
        JSON.stringify({ ok: false, error: `Cannot reject request in status: ${request.status}` }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const approverEmail = approver || user.email;

    // Update request to REJECTED
    const { data: updatedRequest, error: updateError } = await supabase
      .from("qa_deploy_requests")
      .update({
        status: "REJECTED",
        jenkins_message: `Rechazado por ${approverEmail}: ${comment || "Sin motivo"}`,
      })
      .eq("id", request_id)
      .select()
      .single();

    if (updateError) {
      console.error("Error updating request:", updateError);
      return new Response(
        JSON.stringify({ ok: false, error: updateError.message }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    console.log(`Request ${request_id} rejected by ${approverEmail}`);
    return new Response(
      JSON.stringify({
        ok: true,
        request: updatedRequest,
      }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (error) {
    console.error("Unexpected error:", error);
    return new Response(
      JSON.stringify({ ok: false, error: "Internal server error" }),
      { status: 500, headers: { ...getCorsHeaders(req), "Content-Type": "application/json" } }
    );
  }
});

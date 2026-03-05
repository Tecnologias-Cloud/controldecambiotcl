import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { getCorsHeaders, handleCorsPreflightRequest } from "../_shared/cors.ts";

Deno.serve(async (req) => {
  const corsResponse = handleCorsPreflightRequest(req);
  if (corsResponse) return corsResponse;

  const corsHeaders = getCorsHeaders(req);

  try {
    // Validate API key for Jenkins QA endpoints
    const apiKey = req.headers.get("x-api-key");
    const expectedApiKey = Deno.env.get("QA_JENKINS_API_TOKEN");

    if (!expectedApiKey) {
      console.error("QA_JENKINS_API_TOKEN not configured");
      return new Response(
        JSON.stringify({ ok: false, error: "Server configuration error" }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (apiKey !== expectedApiKey) {
      return new Response(
        JSON.stringify({ ok: false, error: "Unauthorized" }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Create Supabase client with service role
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    // Parse query params
    const url = new URL(req.url);
    const region = url.searchParams.get("region"); // QA_ES or QA_CL

    // Build query: find APPROVED requests not locked
    let query = supabase
      .from("qa_deploy_requests")
      .select("*")
      .eq("status", "APPROVED")
      .is("locked_by", null)
      .order("created_at", { ascending: true })
      .limit(1);

    if (region) {
      query = query.eq("project_region", region);
    }

    const { data: requests, error: fetchError } = await query;

    if (fetchError) {
      console.error("Error fetching requests:", fetchError);
      return new Response(
        JSON.stringify({ ok: false, error: fetchError.message }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (!requests || requests.length === 0) {
      // No pending work
      return new Response(
        JSON.stringify({ ok: true, request: null }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const request = requests[0];

    // Lock the request
    const { data: lockedRequest, error: lockError } = await supabase
      .from("qa_deploy_requests")
      .update({
        status: "DEPLOYING",
        locked_by: "jenkins",
        locked_at: new Date().toISOString(),
      })
      .eq("id", request.id)
      .is("locked_by", null) // Ensure no race condition
      .select()
      .single();

    if (lockError || !lockedRequest) {
      // Race condition: another process grabbed it
      console.log("Request already locked, trying again...");
      return new Response(
        JSON.stringify({ ok: true, request: null }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    console.log(`Locked request ${lockedRequest.id} for deployment`);
    
    // Return minimal payload for Jenkins
    return new Response(
      JSON.stringify({
        ok: true,
        request: {
          id: lockedRequest.id,
          project_code: lockedRequest.project_code,
          project_region: lockedRequest.project_region,
          jenkins_job: lockedRequest.jenkins_job,
          version_tag: lockedRequest.version_tag,
          notes: lockedRequest.notes,
          batch_id: lockedRequest.batch_id,
        },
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

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { getCorsHeaders, handleCorsPreflightRequest } from "../_shared/cors.ts";

const VALID_STATUSES = ["SUCCESS", "FAILURE", "RUNNING"];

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

    // Parse request body
    const body = await req.json();
    const { id, jenkins_status, jenkins_job, jenkins_build, jenkins_url, jenkins_message } = body;

    if (!id) {
      return new Response(
        JSON.stringify({ ok: false, error: "Missing required field: id" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (jenkins_status && !VALID_STATUSES.includes(jenkins_status)) {
      return new Response(
        JSON.stringify({ ok: false, error: `Invalid jenkins_status. Must be one of: ${VALID_STATUSES.join(", ")}` }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Create Supabase client with service role
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    // Determine final status based on jenkins_status
    let finalStatus: string | undefined;
    if (jenkins_status === "SUCCESS") {
      finalStatus = "EXEC_OK";
    } else if (jenkins_status === "FAILURE") {
      finalStatus = "EXEC_FAIL";
    }

    // Build update object
    const updateData: Record<string, unknown> = {
      jenkins_status,
    };

    if (jenkins_job) updateData.jenkins_job = jenkins_job;
    if (jenkins_build) updateData.jenkins_build = jenkins_build;
    if (jenkins_url) updateData.jenkins_url = jenkins_url;
    if (jenkins_message) updateData.jenkins_message = jenkins_message;
    
    if (finalStatus) {
      updateData.status = finalStatus;
      // Clear lock when done
      updateData.locked_by = null;
      updateData.locked_at = null;
    }

    // Update request
    const { data: updatedRequest, error: updateError } = await supabase
      .from("qa_deploy_requests")
      .update(updateData)
      .eq("id", id)
      .select()
      .single();

    if (updateError) {
      console.error("Error updating request:", updateError);
      return new Response(
        JSON.stringify({ ok: false, error: updateError.message }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (!updatedRequest) {
      return new Response(
        JSON.stringify({ ok: false, error: "Request not found" }),
        { status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    console.log(`Request ${id} marked as ${jenkins_status}. Final status: ${updatedRequest.status}`);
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

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { getCorsHeaders, handleCorsPreflightRequest } from "../_shared/cors.ts";
import { isAuthorizedForQARequest } from "../_shared/qa-authorization.ts";

interface Approval {
  approver: string;
  comment?: string;
  approved_at: string;
}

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
    if (request.status !== "PENDING_APPROVAL") {
      return new Response(
        JSON.stringify({ ok: false, error: `Request already in status: ${request.status}` }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Add approval (avoid duplicates)
    const currentApprovals: Approval[] = request.approvals || [];
    const approverEmail = approver || user.email;
    
    const alreadyApproved = currentApprovals.some(
      (a: Approval) => a.approver === approverEmail
    );

    if (alreadyApproved) {
      return new Response(
        JSON.stringify({ ok: false, error: "Already approved by this user" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const newApproval: Approval = {
      approver: approverEmail,
      comment,
      approved_at: new Date().toISOString(),
    };

    const updatedApprovals = [...currentApprovals, newApproval];
    
    // Determine new status
    const newStatus = updatedApprovals.length >= request.approvals_required
      ? "APPROVED"
      : "PENDING_APPROVAL";

    // Update request
    const { data: updatedRequest, error: updateError } = await supabase
      .from("qa_deploy_requests")
      .update({
        approvals: updatedApprovals,
        status: newStatus,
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

    console.log(`Request ${request_id} approved by ${approverEmail}. New status: ${newStatus}`);
    return new Response(
      JSON.stringify({
        ok: true,
        request: updatedRequest,
        new_status: newStatus,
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

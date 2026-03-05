import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { getCorsHeaders, handleCorsPreflightRequest } from "../_shared/cors.ts";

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
    const { created_by, version_tag, notes, projects } = body;

    if (!version_tag || !projects || !Array.isArray(projects) || projects.length === 0) {
      return new Response(
        JSON.stringify({ ok: false, error: "Missing required fields: version_tag, projects" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Ensure version exists (upsert if not)
    const { error: versionError } = await supabase
      .from("qa_versions")
      .upsert(
        { tag: version_tag, source: "manual", is_active: true },
        { onConflict: "tag" }
      );

    if (versionError) {
      console.error("Error upserting version:", versionError);
    }

    // Get project details for each selected project
    const { data: projectsData, error: projectsError } = await supabase
      .from("qa_projects")
      .select("*")
      .in("project_code", projects)
      .eq("is_active", true);

    if (projectsError) {
      console.error("Error fetching projects:", projectsError);
      return new Response(
        JSON.stringify({ ok: false, error: "Error fetching projects" }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (!projectsData || projectsData.length === 0) {
      return new Response(
        JSON.stringify({ ok: false, error: "No valid projects found" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Generate batch_id
    const batchId = crypto.randomUUID();

    // Create deploy requests for each project
    const requestsToInsert = projectsData.map((project) => ({
      batch_id: batchId,
      created_by: created_by || user.email,
      env: "qa",
      version_tag,
      project_code: project.project_code,
      project_region: project.project_region,
      notes,
      approvers: project.approvers,
      approvals_required: project.approvals_required,
      jenkins_job: project.jenkins_job,
      status: "PENDING_APPROVAL",
    }));

    const { data: insertedRequests, error: insertError } = await supabase
      .from("qa_deploy_requests")
      .insert(requestsToInsert)
      .select();

    if (insertError) {
      console.error("Error inserting requests:", insertError);
      return new Response(
        JSON.stringify({ ok: false, error: insertError.message }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    console.log(`Created ${insertedRequests?.length} QA deploy requests for batch ${batchId}`);
    return new Response(
      JSON.stringify({
        ok: true,
        batch_id: batchId,
        created_count: insertedRequests?.length || 0,
        requests: insertedRequests,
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

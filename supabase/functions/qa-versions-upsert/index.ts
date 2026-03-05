import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { getCorsHeaders, handleCorsPreflightRequest } from "../_shared/cors.ts";

const TAG_REGEX = /^API-\d+\.\d+\.\d+$/;

Deno.serve(async (req) => {
  const corsResponse = handleCorsPreflightRequest(req);
  if (corsResponse) return corsResponse;

  const corsHeaders = getCorsHeaders(req);

  try {
    // 1) Validate API key
    const apiKey = req.headers.get("x-api-key");
    const expectedApiKey = Deno.env.get("QA_JENKINS_API_TOKEN");

    if (!expectedApiKey) {
      console.error("QA_JENKINS_API_TOKEN not configured");
      return new Response(
        JSON.stringify({ ok: false, error: "server_config_error" }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (!apiKey || apiKey !== expectedApiKey) {
      return new Response(
        JSON.stringify({ ok: false, error: "unauthorized" }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // 2) Parse and validate input
    const body = await req.json();
    const { tag, source = "harbor", notes } = body;

    if (!tag) {
      return new Response(
        JSON.stringify({ ok: false, error: "invalid_tag", tag: tag ?? null }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (!TAG_REGEX.test(tag)) {
      return new Response(
        JSON.stringify({ ok: false, error: "invalid_tag", tag }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // 3) Create Supabase client with service role
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    // Check if tag exists first to determine action
    const { data: existing, error: selectError } = await supabase
      .from("qa_versions")
      .select("id")
      .eq("tag", tag)
      .maybeSingle();

    if (selectError) {
      console.error("Error checking existing version:", selectError);
      return new Response(
        JSON.stringify({
          ok: false,
          error: "db_error",
          message: selectError.message,
          code: selectError.code,
          details: selectError.details,
          hint: selectError.hint,
        }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const action = existing ? "updated" : "inserted";

    // Perform upsert
    const { data, error } = await supabase
      .from("qa_versions")
      .upsert(
        {
          tag,
          source,
          notes,
          detected_at: new Date().toISOString(),
          is_active: true,
        },
        { onConflict: "tag" }
      )
      .select("id")
      .single();

    if (error) {
      console.error("Error upserting version:", error);
      return new Response(
        JSON.stringify({
          ok: false,
          error: "db_error",
          message: error.message,
          code: error.code,
          details: error.details,
          hint: error.hint,
        }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    console.log(`Version ${action}: ${tag}`);
    return new Response(
      JSON.stringify({ ok: true, tag, id: data.id, action }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (error) {
    console.error("Unexpected error:", error);
    return new Response(
      JSON.stringify({
        ok: false,
        error: "unexpected_error",
        message: error instanceof Error ? error.message : String(error),
      }),
      { status: 500, headers: { ...getCorsHeaders(req), "Content-Type": "application/json" } }
    );
  }
});

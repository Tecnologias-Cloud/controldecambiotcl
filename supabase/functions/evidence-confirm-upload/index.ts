import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { getCorsHeaders, handleCorsPreflightRequest } from "../_shared/cors.ts";

interface ConfirmUploadRequest {
  change_id: string;
  gate: "gate_1" | "gate_2";
  category: string;
  filename: string;
  gcs_object_path: string | null;
  link_url?: string | null;
  content_type: string;
  size_bytes: number;
  comment?: string | null;
  is_not_applicable?: boolean;
}

serve(async (req) => {
  const corsResponse = handleCorsPreflightRequest(req);
  if (corsResponse) return corsResponse;

  const corsHeaders = getCorsHeaders(req);

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    // Get auth token from header
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return new Response(
        JSON.stringify({ error: "Unauthorized" }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const token = authHeader.replace("Bearer ", "");
    const { data: userData, error: userError } = await supabase.auth.getUser(token);

    if (userError || !userData.user) {
      return new Response(
        JSON.stringify({ error: "Invalid token" }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const body: ConfirmUploadRequest = await req.json();
    const { 
      change_id, 
      gate, 
      category, 
      filename, 
      gcs_object_path, 
      link_url,
      content_type, 
      size_bytes, 
      comment,
      is_not_applicable = false
    } = body;

    if (!change_id || !gate || !category || !filename) {
      return new Response(
        JSON.stringify({ error: "Missing required fields" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Get user profile for name
    const { data: profile } = await supabase
      .from("profiles")
      .select("full_name")
      .eq("id", userData.user.id)
      .single();

    // Insert evidence record
    const { data: insertData, error: insertError } = await supabase
      .from("evidence_files")
      .insert({
        change_id,
        gate,
        category,
        filename,
        gcs_object_path: gcs_object_path || null,
        link_url: link_url || null,
        content_type,
        size_bytes,
        uploaded_by: userData.user.id,
        uploaded_by_name: profile?.full_name || userData.user.email,
        comment: comment || null,
        is_not_applicable,
      })
      .select()
      .single();

    if (insertError) {
      console.error("Insert error:", insertError);
      return new Response(
        JSON.stringify({ error: insertError.message }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    return new Response(
      JSON.stringify({ ok: true, evidence: insertData }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (error: unknown) {
    console.error("Error in evidence-confirm-upload:", error);
    const message = error instanceof Error ? error.message : "Unknown error";
    return new Response(
      JSON.stringify({ error: message }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});

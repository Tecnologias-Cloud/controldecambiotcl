 import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
 import { getCorsHeaders, handleCorsPreflightRequest } from "../_shared/cors.ts";
 
 interface ReleaseNoteItem {
   type?: string;
   [key: string]: unknown;
 }
 
 interface ReleaseNotes {
   items?: ReleaseNoteItem[];
   [key: string]: unknown;
 }
 
 interface RawJson {
   release_notes?: ReleaseNotes;
   [key: string]: unknown;
 }
 
 Deno.serve(async (req) => {
   const corsResponse = handleCorsPreflightRequest(req);
   if (corsResponse) return corsResponse;
 
   const corsHeaders = getCorsHeaders(req);
 
   // Only allow POST
   if (req.method !== "POST") {
     return new Response(
       JSON.stringify({ ok: false, error: "method_not_allowed" }),
       { status: 405, headers: { ...corsHeaders, "Content-Type": "application/json" } }
     );
   }
 
   try {
     // 1) Validate API key
     const apiKey = req.headers.get("x-api-key");
     const expectedApiKey = Deno.env.get("RELEASE_CATALOG_API_TOKEN");
 
     if (!expectedApiKey) {
       console.error("[release-catalog-sync] RELEASE_CATALOG_API_TOKEN not configured");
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
     let body;
     try {
       body = await req.json();
     } catch {
       return new Response(
         JSON.stringify({ ok: false, error: "bad_request", details: "Invalid JSON body" }),
         { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
       );
     }
 
     const { tag, date, summary, raw_json } = body;
 
     // Validate required fields
     if (!tag || typeof tag !== "string" || tag.trim() === "") {
       return new Response(
         JSON.stringify({ ok: false, error: "bad_request", details: "tag is required and must be a non-empty string" }),
         { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
       );
     }
 
     if (!raw_json || typeof raw_json !== "object") {
       return new Response(
         JSON.stringify({ ok: false, error: "bad_request", details: "raw_json is required and must be a JSON object" }),
         { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
       );
     }
 
     // 3) Calculate has_security_fixes
     const typedRawJson = raw_json as RawJson;
     const items = typedRawJson?.release_notes?.items || [];
     const hasSecurityFixes = items.some(
       (item: ReleaseNoteItem) => 
         typeof item.type === "string" && item.type.toLowerCase() === "security"
     );
 
     // 4) Create Supabase client with service role
     const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
     const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
     const supabase = createClient(supabaseUrl, supabaseServiceKey);
 
     // 5) Upsert into release_catalog
     const { error } = await supabase
       .from("release_catalog")
       .upsert(
         {
           tag: tag.trim(),
           date: date || null,
           summary: summary || null,
           has_security_fixes: hasSecurityFixes,
           raw_json,
           updated_at: new Date().toISOString(),
         },
         { onConflict: "tag" }
       );
 
     if (error) {
       console.error("[release-catalog-sync] Database error:", error);
       return new Response(
         JSON.stringify({
           ok: false,
           error: "db_error",
           details: error.message,
         }),
         { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
       );
     }
 
     console.log(`[release-catalog-sync] Synced release: ${tag}`);
     return new Response(
       JSON.stringify({ ok: true, tag: tag.trim() }),
       { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
     );
   } catch (error) {
     console.error("[release-catalog-sync] Unexpected error:", error);
     return new Response(
       JSON.stringify({
         ok: false,
         error: "unexpected_error",
         details: error instanceof Error ? error.message : String(error),
       }),
       { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
     );
   }
 });
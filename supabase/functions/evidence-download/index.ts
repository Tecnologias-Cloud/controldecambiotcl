import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { getCorsHeaders, handleCorsPreflightRequest } from "../_shared/cors.ts";

interface DownloadRequest {
  gcs_object_path: string;
}

serve(async (req) => {
  const corsResponse = handleCorsPreflightRequest(req);
  if (corsResponse) return corsResponse;

  const corsHeaders = getCorsHeaders(req);

  try {
    // Authentication check
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return new Response(
        JSON.stringify({ error: "Unauthorized" }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const serviceAccountJson = Deno.env.get("GCS_SERVICE_ACCOUNT_JSON");
    const bucketName = Deno.env.get("GCS_BUCKET_NAME");

    if (!serviceAccountJson || !bucketName) {
      return new Response(
        JSON.stringify({ error: "GCS credentials not configured" }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    // Verify user token
    const token = authHeader.replace("Bearer ", "");
    const { data: userData, error: userError } = await supabase.auth.getUser(token);

    if (userError || !userData.user) {
      return new Response(
        JSON.stringify({ error: "Invalid token" }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const { gcs_object_path }: DownloadRequest = await req.json();

    if (!gcs_object_path) {
      return new Response(
        JSON.stringify({ error: "Missing gcs_object_path" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Validate path format to prevent path traversal
    if (!gcs_object_path.startsWith("evidence/")) {
      return new Response(
        JSON.stringify({ error: "Invalid object path" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Check if user has access to this evidence file
    const { data: evidence, error: evidenceError } = await supabase
      .from("evidence_files")
      .select("change_id")
      .eq("gcs_object_path", gcs_object_path)
      .single();

    if (evidenceError || !evidence) {
      return new Response(
        JSON.stringify({ error: "Evidence file not found" }),
        { status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Verify user has access to the change request
    const { data: changeRequest, error: crError } = await supabase
      .from("change_requests")
      .select("requester_id")
      .eq("id", evidence.change_id)
      .single();

    if (crError || !changeRequest) {
      return new Response(
        JSON.stringify({ error: "Change request not found" }),
        { status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Check authorization - admin, gestor, aprobador, or requester can download
    const { data: userRoles } = await supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", userData.user.id);

    const isAdmin = userRoles?.some((r) => r.role === "admin");
    const isGestor = userRoles?.some((r) => r.role === "gestor");
    const isAprobador = userRoles?.some((r) => r.role === "aprobador");
    const isRequester = changeRequest.requester_id === userData.user.id;

    if (!isAdmin && !isGestor && !isAprobador && !isRequester) {
      return new Response(
        JSON.stringify({ error: "Unauthorized to download this evidence" }),
        { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const serviceAccount = JSON.parse(serviceAccountJson);

    // Generate signed URL for download (GET)
    const expiresAt = Math.floor(Date.now() / 1000) + 3600; // 1 hour
    const signedUrl = await generateSignedUrl(
      serviceAccount,
      bucketName,
      gcs_object_path,
      "GET",
      expiresAt
    );

    return new Response(
      JSON.stringify({
        ok: true,
        signed_url: signedUrl,
        expires_at: expiresAt,
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (error: unknown) {
    console.error("Error in evidence-download:", error);
    const message = error instanceof Error ? error.message : "Unknown error";
    return new Response(
      JSON.stringify({ error: message }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});

async function generateSignedUrl(
  serviceAccount: any,
  bucket: string,
  objectPath: string,
  method: string,
  expires: number
): Promise<string> {
  const host = `${bucket}.storage.googleapis.com`;
  const canonicalUri = `/${encodeURIComponent(objectPath).replace(/%2F/g, "/")}`;
  const datetime = new Date().toISOString().replace(/[-:]/g, "").split(".")[0] + "Z";
  const datestamp = datetime.substring(0, 8);
  const credentialScope = `${datestamp}/auto/storage/goog4_request`;
  const credential = `${serviceAccount.client_email}/${credentialScope}`;

  const queryParams: Record<string, string> = {
    "X-Goog-Algorithm": "GOOG4-RSA-SHA256",
    "X-Goog-Credential": credential,
    "X-Goog-Date": datetime,
    "X-Goog-Expires": "3600",
    "X-Goog-SignedHeaders": "host",
  };

  const canonicalQueryString = Object.keys(queryParams)
    .sort()
    .map((k) => `${encodeURIComponent(k)}=${encodeURIComponent(queryParams[k])}`)
    .join("&");

  const canonicalHeaders = `host:${host}\n`;
  const signedHeaders = "host";

  const canonicalRequest = [
    method,
    canonicalUri,
    canonicalQueryString,
    canonicalHeaders,
    signedHeaders,
    "UNSIGNED-PAYLOAD",
  ].join("\n");

  const hashedCanonicalRequest = await sha256Hex(canonicalRequest);

  const stringToSign = [
    "GOOG4-RSA-SHA256",
    datetime,
    credentialScope,
    hashedCanonicalRequest,
  ].join("\n");

  const signature = await signRsa256(stringToSign, serviceAccount.private_key);

  return `https://${host}${canonicalUri}?${canonicalQueryString}&X-Goog-Signature=${signature}`;
}

async function sha256Hex(message: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(message);
  const hashBuffer = await crypto.subtle.digest("SHA-256", data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function signRsa256(message: string, privateKeyPem: string): Promise<string> {
  const pemContents = privateKeyPem
    .replace("-----BEGIN PRIVATE KEY-----", "")
    .replace("-----END PRIVATE KEY-----", "")
    .replace(/\s/g, "");

  const binaryKey = Uint8Array.from(atob(pemContents), (c) => c.charCodeAt(0));

  const cryptoKey = await crypto.subtle.importKey(
    "pkcs8",
    binaryKey,
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["sign"]
  );

  const encoder = new TextEncoder();
  const signatureBuffer = await crypto.subtle.sign(
    "RSASSA-PKCS1-v1_5",
    cryptoKey,
    encoder.encode(message)
  );

  const signatureArray = Array.from(new Uint8Array(signatureBuffer));
  const base64 = btoa(String.fromCharCode(...signatureArray));
  return base64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

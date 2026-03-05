import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { getCorsHeaders, handleCorsPreflightRequest } from "../_shared/cors.ts";

interface InitUploadRequest {
  change_id: string;
  gate: "gate_1" | "gate_2";
  filename: string;
  content_type: string;
}

// UUID validation regex
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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

    const { change_id, gate, filename, content_type }: InitUploadRequest = await req.json();

    // Input validation
    if (!change_id || !gate || !filename || !content_type) {
      return new Response(
        JSON.stringify({ error: "Missing required fields" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Validate change_id is a valid UUID
    if (!UUID_REGEX.test(change_id)) {
      return new Response(
        JSON.stringify({ error: "Invalid change_id format" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Validate gate enum
    if (gate !== "gate_1" && gate !== "gate_2") {
      return new Response(
        JSON.stringify({ error: "Invalid gate value" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Validate filename length
    if (filename.length > 255) {
      return new Response(
        JSON.stringify({ error: "Filename too long (max 255 characters)" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Verify user has access to change request
    const { data: changeRequest, error: crError } = await supabase
      .from("change_requests")
      .select("id, requester_id")
      .eq("id", change_id)
      .single();

    if (crError || !changeRequest) {
      return new Response(
        JSON.stringify({ error: "Change request not found" }),
        { status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Check authorization - admin, gestor, or requester can upload
    const { data: userRoles } = await supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", userData.user.id);

    const isAdmin = userRoles?.some((r) => r.role === "admin");
    const isGestor = userRoles?.some((r) => r.role === "gestor");
    const isRequester = changeRequest.requester_id === userData.user.id;

    if (!isAdmin && !isGestor && !isRequester) {
      return new Response(
        JSON.stringify({ error: "Unauthorized to upload evidence for this request" }),
        { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Parse service account
    const serviceAccount = JSON.parse(serviceAccountJson);

    // Generate unique object path
    const timestamp = Date.now();
    const sanitizedFilename = filename.replace(/[^a-zA-Z0-9._-]/g, "_");
    const objectPath = `evidence/${change_id}/${gate}/${timestamp}_${sanitizedFilename}`;

    // Create JWT for GCS
    const jwt = await createGcsJwt(serviceAccount);

    // Get access token
    const tokenResponse = await fetch(
      "https://oauth2.googleapis.com/token",
      {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
          assertion: jwt,
        }),
      }
    );

    if (!tokenResponse.ok) {
      const error = await tokenResponse.text();
      console.error("Token error:", error);
      return new Response(
        JSON.stringify({ error: "Failed to get GCS access token" }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const { access_token } = await tokenResponse.json();

    // Generate signed URL for upload (PUT)
    const expiresAt = Math.floor(Date.now() / 1000) + 3600; // 1 hour
    const signedUrl = await generateSignedUrl(
      serviceAccount,
      bucketName,
      objectPath,
      "PUT",
      content_type,
      expiresAt
    );

    return new Response(
      JSON.stringify({
        ok: true,
        signed_url: signedUrl,
        object_path: objectPath,
        expires_at: expiresAt,
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (error: unknown) {
    console.error("Error in evidence-init-upload:", error);
    const message = error instanceof Error ? error.message : "Unknown error";
    return new Response(
      JSON.stringify({ error: message }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});

async function createGcsJwt(serviceAccount: any): Promise<string> {
  const header = { alg: "RS256", typ: "JWT" };
  const now = Math.floor(Date.now() / 1000);
  const payload = {
    iss: serviceAccount.client_email,
    scope: "https://www.googleapis.com/auth/devstorage.read_write",
    aud: "https://oauth2.googleapis.com/token",
    iat: now,
    exp: now + 3600,
  };

  const encodedHeader = base64urlEncode(JSON.stringify(header));
  const encodedPayload = base64urlEncode(JSON.stringify(payload));
  const signatureInput = `${encodedHeader}.${encodedPayload}`;

  const signature = await signRsa256(signatureInput, serviceAccount.private_key);
  return `${signatureInput}.${signature}`;
}

async function generateSignedUrl(
  serviceAccount: any,
  bucket: string,
  objectPath: string,
  method: string,
  contentType: string,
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
    "X-Goog-SignedHeaders": "content-type;host",
  };

  const canonicalQueryString = Object.keys(queryParams)
    .sort()
    .map((k) => `${encodeURIComponent(k)}=${encodeURIComponent(queryParams[k])}`)
    .join("&");

  const canonicalHeaders = `content-type:${contentType}\nhost:${host}\n`;
  const signedHeaders = "content-type;host";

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

function base64urlEncode(str: string): string {
  const encoder = new TextEncoder();
  const data = encoder.encode(str);
  const base64 = btoa(String.fromCharCode(...data));
  return base64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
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

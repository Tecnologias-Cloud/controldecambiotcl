import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import { getCorsHeaders, handleCorsPreflightRequest } from "../_shared/cors.ts";
import { encode as base64UrlEncode } from "https://deno.land/std@0.168.0/encoding/base64url.ts";

const MAX_CLUSTER_HOURS = 3;
const MAX_CLUSTER_MINUTES = MAX_CLUSTER_HOURS * 60;

const DATAPROC_ENDPOINTS: Record<string, string> = {
  "qa_cl_ppp": "https://southamerica-west1-onst-npro-mps-pry-opsc-02.cloudfunctions.net/start-dataproc-cluster-qa",
  "qa_es_mig": "https://europe-southwest1-onst-npro-mps-esp-01.cloudfunctions.net/start-dataproc-cluster-qa",
  "qa_es_pcp": "https://europe-southwest1-onst-npro-mps-esp-01.cloudfunctions.net/start-dataproc-cluster-qa",
};

/** Map cluster codes to their SA secret name */
const CLUSTER_SA_SECRET: Record<string, string> = {
  "qa_cl_ppp": "GCP_DATAPROC_SA_JSON",
  "qa_es_mig": "GCP_DATAPROC_SA_JSON_ES",
  "qa_es_pcp": "GCP_DATAPROC_SA_JSON_ES",
};

interface ServiceAccountKey {
  client_email: string;
  private_key: string;
}

interface DataprocPayload {
  codigo_cluster: string;
  cluster_name: string;
  project_id: string;
  region: string;
  tipo_operacion: "start_with_autostop" | "stop";
  modo_inicio?: "inmediato" | "programado";
  inicio_solicitado: string;
  fin_solicitado: string;
}

interface VentanaReal {
  inicio: string;
  fin: string;
  duracion_minutos: number;
}

interface DataprocStatus {
  estado: string;
  mensaje: string;
  ventana_real?: VentanaReal;
  http_response_code?: number;
  http_response_body?: unknown;
  ultimo_intento?: string;
}

async function importPrivateKey(pem: string): Promise<CryptoKey> {
  const pemContents = pem
    .replace(/-----BEGIN PRIVATE KEY-----/, "")
    .replace(/-----END PRIVATE KEY-----/, "")
    .replace(/\n/g, "");
  const binaryDer = Uint8Array.from(atob(pemContents), c => c.charCodeAt(0));
  return crypto.subtle.importKey(
    "pkcs8",
    binaryDer,
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["sign"]
  );
}

async function createSignedJWT(sa: ServiceAccountKey, targetAudience: string): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const header = { alg: "RS256", typ: "JWT" };
  const payload = {
    iss: sa.client_email,
    sub: sa.client_email,
    aud: "https://oauth2.googleapis.com/token",
    iat: now,
    exp: now + 3600,
    target_audience: targetAudience,
  };

  const enc = new TextEncoder();
  const encodedHeader = base64UrlEncode(enc.encode(JSON.stringify(header)));
  const encodedPayload = base64UrlEncode(enc.encode(JSON.stringify(payload)));
  const signingInput = `${encodedHeader}.${encodedPayload}`;

  const privateKey = await importPrivateKey(sa.private_key);
  const signature = await crypto.subtle.sign(
    "RSASSA-PKCS1-v1_5",
    privateKey,
    enc.encode(signingInput)
  );

  return `${signingInput}.${base64UrlEncode(new Uint8Array(signature))}`;
}

async function getGCPIdToken(sa: ServiceAccountKey, targetAudience: string): Promise<string> {
  const jwt = await createSignedJWT(sa, targetAudience);
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: `grant_type=urn:ietf:params:oauth:grant-type:jwt-bearer&assertion=${jwt}`,
  });

  if (!response.ok) {
    const errorText = await response.text();
    console.error("Token exchange error:", response.status, errorText);
    throw new Error(`Token error: ${response.status} - ${errorText}`);
  }
  const data = await response.json();
  console.log("Token exchange successful, got id_token:", !!data.id_token);
  return data.id_token;
}

/** For "inmediato": ventana = now → now + MAX */
function calculateVentanaInmediato(): VentanaReal {
  const now = new Date();
  const fin = new Date(now.getTime() + MAX_CLUSTER_MINUTES * 60000);
  return {
    inicio: now.toISOString(),
    fin: fin.toISOString(),
    duracion_minutos: MAX_CLUSTER_MINUTES,
  };
}

/** For "programado": validate and cap at MAX_CLUSTER_HOURS */
function calculateVentanaProgramado(inicio: string, fin: string): { ok: true; ventana: VentanaReal } | { ok: false; error: string } {
  if (!inicio) return { ok: false, error: "Se requiere fecha/hora de inicio" };

  const inicioDate = new Date(inicio);
  if (isNaN(inicioDate.getTime())) return { ok: false, error: "Fecha/hora de inicio inválida" };

  let finDate: Date;
  if (fin) {
    finDate = new Date(fin);
    if (isNaN(finDate.getTime())) return { ok: false, error: "Fecha/hora de fin inválida" };
    if (finDate <= inicioDate) return { ok: false, error: "Fin debe ser posterior al inicio" };
    // Cap at MAX_CLUSTER_HOURS
    if ((finDate.getTime() - inicioDate.getTime()) / 60000 > MAX_CLUSTER_MINUTES) {
      finDate = new Date(inicioDate.getTime() + MAX_CLUSTER_MINUTES * 60000);
    }
  } else {
    finDate = new Date(inicioDate.getTime() + MAX_CLUSTER_MINUTES * 60000);
  }

  return {
    ok: true,
    ventana: {
      inicio: inicioDate.toISOString(),
      fin: finDate.toISOString(),
      duracion_minutos: Math.round((finDate.getTime() - inicioDate.getTime()) / 60000),
    },
  };
}

serve(async (req) => {
  const corsResponse = handleCorsPreflightRequest(req);
  if (corsResponse) return corsResponse;
  const corsHeaders = getCorsHeaders(req);

  try {
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    // SA JSON will be loaded after we know the cluster code (see below)

    // Auth check — supports user JWT, Supabase role tokens (anon/service_role), or X-Internal-Key
    const authHeader = req.headers.get("Authorization");
    let userId: string | null = null;
    let isInternal = false;

    /**
     * Decode a JWT payload without verification to check the role claim.
     * Used to identify anon/service_role tokens from pg_cron/pg_net.
     */
    function getJwtRole(token: string): string | null {
      try {
        const parts = token.split(".");
        if (parts.length !== 3) return null;
        const payload = JSON.parse(atob(parts[1]));
        return payload.role || null;
      } catch {
        return null;
      }
    }

    if (authHeader) {
      const token = authHeader.replace("Bearer ", "");
      const role = getJwtRole(token);

      if (role === "service_role" || role === "anon") {
        // Internal call from pg_cron/pg_net using a Supabase key
        isInternal = true;
        console.log("[dataproc-hook] Authenticated via Supabase", role, "key (internal/cron)");
      } else {
        // Try user JWT auth
        try {
          const { data: { user } } = await supabase.auth.getUser(token);
          if (user) {
            userId = user.id;
            console.log("[dataproc-hook] Authenticated as user:", userId);
          }
        } catch (authErr) {
          console.warn("[dataproc-hook] auth.getUser failed:", String(authErr));
        }
      }
    }

    // Fallback: X-Internal-Key header
    if (!isInternal && !userId) {
      const internalKey = req.headers.get("X-Internal-Key");
      if (internalKey && Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")?.startsWith(internalKey)) {
        isInternal = true;
        console.log("[dataproc-hook] Authenticated via X-Internal-Key");
      }
    }
    
    if (!userId && !isInternal) {
      console.warn("[dataproc-hook] Auth failed - no valid credentials provided");
      return new Response(JSON.stringify({ ok: false, error: "Unauthorized" }), {
        status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
    }

    const { request_id } = await req.json();
    if (!request_id) {
      return new Response(JSON.stringify({ ok: false, error: "request_id required" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
    }

    const { data: request } = await supabase
      .from("change_requests")
      .select("id, tipo_solicitud, dataproc_payload, environment")
      .eq("id", request_id)
      .single();

    if (!request || request.tipo_solicitud !== "DATAPROC") {
      return new Response(JSON.stringify({ ok: false, error: "Invalid request" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
    }

    const payload = request.dataproc_payload as DataprocPayload;
    if (!payload || payload.tipo_operacion !== "start_with_autostop") {
      return new Response(JSON.stringify({ ok: false, error: "Invalid operation" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
    }

    const modoInicio = payload.modo_inicio || "inmediato"; // backward compat
    let ventana: VentanaReal;

    if (modoInicio === "inmediato") {
      // Immediate: start now, run for MAX hours
      ventana = calculateVentanaInmediato();
    } else {
      // Programado: check if it's time yet
      const inicioDate = new Date(payload.inicio_solicitado);
      const now = new Date();

      if (now < inicioDate) {
        // Not yet time — mark as pending and return
        console.log(`Programado: not yet time. Now=${now.toISOString()}, Start=${inicioDate.toISOString()}`);
        const pendingStatus: DataprocStatus = {
          estado: "programado_pendiente",
          mensaje: `Programado para ${inicioDate.toISOString()}. Se ejecutará automáticamente.`,
        };
        await supabase.from("change_requests").update({
          dataproc_payload: { ...payload, dataproc_status: pendingStatus }
        }).eq("id", request_id);

        return new Response(JSON.stringify({ ok: true, dataproc_status: pendingStatus }), {
          status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" }
        });
      }

      // Time has arrived — calculate ventana and proceed
      const ventanaResult = calculateVentanaProgramado(payload.inicio_solicitado, payload.fin_solicitado);
      if (!ventanaResult.ok) {
        await supabase.from("change_requests").update({
          dataproc_payload: { ...payload, dataproc_status: { estado: "error", mensaje: ventanaResult.error } }
        }).eq("id", request_id);
        return new Response(JSON.stringify({ ok: false, error: ventanaResult.error }), {
          status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" }
        });
      }
      ventana = ventanaResult.ventana;
    }

    const endpoint = DATAPROC_ENDPOINTS[payload.codigo_cluster];
    if (!endpoint) {
      return new Response(JSON.stringify({ ok: false, error: "No endpoint for cluster" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
    }

    // Load the correct SA JSON based on cluster code
    const saSecretName = CLUSTER_SA_SECRET[payload.codigo_cluster] || "GCP_DATAPROC_SA_JSON";
    const gcpSaJson = Deno.env.get(saSecretName);
    if (!gcpSaJson) {
      return new Response(JSON.stringify({ ok: false, error: `${saSecretName} not configured` }), {
        status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
    }

    let sa: ServiceAccountKey;
    try { sa = JSON.parse(gcpSaJson); } catch {
      return new Response(JSON.stringify({ ok: false, error: `Invalid SA JSON in ${saSecretName}` }), {
        status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
    }

    // Update to in-progress
    await supabase.from("change_requests").update({
      dataproc_payload: { ...payload, ventana_real: ventana, dataproc_status: { estado: "en_proceso", mensaje: "Obteniendo token..." } }
    }).eq("id", request_id);

    // Get GCP ID token (OIDC) for Cloud Function authentication
    const idToken = await getGCPIdToken(sa, endpoint);

    // Call Cloud Function
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Authorization": `Bearer ${idToken}` },
      body: JSON.stringify({
        project_id: payload.project_id,
        region: payload.region,
        cluster_name: payload.cluster_name,
        operation: payload.tipo_operacion,
        inicio_solicitado: ventana.inicio,
        fin_solicitado: ventana.fin,
        max_minutes: MAX_CLUSTER_MINUTES,
      }),
    });

    const responseText = await response.text();
    let responseBody: unknown;
    try { responseBody = JSON.parse(responseText); } catch { responseBody = responseText; }

    const finalStatus: DataprocStatus = response.ok
      ? { estado: "encendido_solicitado", mensaje: "Clúster solicitado", ventana_real: ventana, http_response_code: response.status, http_response_body: responseBody, ultimo_intento: new Date().toISOString() }
      : { estado: "error", mensaje: `Error ${response.status}`, ventana_real: ventana, http_response_code: response.status, http_response_body: responseBody, ultimo_intento: new Date().toISOString() };

    await supabase.from("change_requests").update({
      dataproc_payload: { ...payload, ventana_real: ventana, dataproc_status: finalStatus }
    }).eq("id", request_id);

    await supabase.from("audit_logs").insert({
      user_id: userId,
      action: response.ok ? "dataproc_start_requested" : "dataproc_start_failed",
      entity_type: "change_request",
      entity_id: request_id,
      details: { cluster: payload.cluster_name, modo_inicio: modoInicio, status: response.status, success: response.ok },
    });

    return new Response(JSON.stringify({ ok: response.ok, dataproc_status: finalStatus }), {
      status: response.ok ? 200 : 502, headers: { ...corsHeaders, "Content-Type": "application/json" }
    });

  } catch (error) {
    console.error("Error:", error);
    return new Response(JSON.stringify({ ok: false, error: String(error) }), {
      status: 500, headers: { ...getCorsHeaders(req), "Content-Type": "application/json" }
    });
  }
});

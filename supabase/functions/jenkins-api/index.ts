import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { getCorsHeaders, handleCorsPreflightRequest } from "../_shared/cors.ts";

// Valid jenkins_status values (added SEEN)
const VALID_JENKINS_STATUSES = ['PENDING', 'SEEN', 'TRIGGERED', 'RUNNING', 'SUCCESS', 'FAILED'];

serve(async (req) => {
  const corsResponse = handleCorsPreflightRequest(req);
  if (corsResponse) return corsResponse;

  const corsHeaders = getCorsHeaders(req);

  const url = new URL(req.url);
  const path = url.pathname.replace('/jenkins-api', '');
  
  console.log(`[jenkins-api] ${req.method} ${path}`);

  // Validate Bearer Token
  const authHeader = req.headers.get('Authorization');
  const expectedToken = Deno.env.get('JENKINS_API_TOKEN');
  
  if (!expectedToken) {
    console.error('[jenkins-api] JENKINS_API_TOKEN not configured');
    return new Response(
      JSON.stringify({ error: 'Server configuration error' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    console.warn('[jenkins-api] Missing or invalid Authorization header');
    return new Response(
      JSON.stringify({ error: 'Unauthorized - Missing Bearer token' }),
      { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }

  const providedToken = authHeader.substring(7); // Remove 'Bearer ' prefix
  if (providedToken !== expectedToken) {
    console.warn('[jenkins-api] Invalid token provided');
    return new Response(
      JSON.stringify({ error: 'Unauthorized - Invalid token' }),
      { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }

  // Create Supabase client with service role for database operations
  const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
  const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const supabase = createClient(supabaseUrl, supabaseServiceKey);

  try {
    // Route: GET /next - Get next pending approved request
    if (req.method === 'GET' && (path === '/next' || path === '')) {
      return await handleGetNext(url, supabase, corsHeaders);
    }

    // Route: POST /mark-seen - Mark request as seen by Jenkins
    if (req.method === 'POST' && path === '/mark-seen') {
      return await handleMarkSeen(req, supabase, corsHeaders);
    }

    // Route: POST /mark-triggered - Update Jenkins status
    if (req.method === 'POST' && path === '/mark-triggered') {
      return await handleMarkTriggered(req, supabase, corsHeaders);
    }

    // 404 for unknown routes
    return new Response(
      JSON.stringify({ error: 'Not found' }),
      { status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );

  } catch (error) {
    console.error('[jenkins-api] Unexpected error:', error);
    return new Response(
      JSON.stringify({ error: 'Internal server error' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});

async function handleGetNext(url: URL, supabase: any, corsHeaders: Record<string, string>) {
  const projectFilter = url.searchParams.get('project');
  const envFilter = url.searchParams.get('env');

  console.log(`[jenkins-api] GET /next - project: ${projectFilter}, env: ${envFilter}`);

  // First, get approved requests
  let approvedQuery = supabase
    .from('change_requests')
    .select(`
      id,
      request_number,
      version_tag,
      status,
      jenkins_status,
      scheduled_at,
      created_at,
      environment,
      last_polled_at,
      is_fast_track,
      projects!inner (
        id,
        code,
        name
      )
    `)
    .eq('status', 'aprobada')
    .or('jenkins_status.is.null,jenkins_status.eq.PENDING,jenkins_status.eq.SEEN')
    .or('scheduled_at.is.null,scheduled_at.lte.now()')
    .order('scheduled_at', { ascending: true, nullsFirst: true })
    .order('created_at', { ascending: true })
    .limit(1);

  // Apply optional filters
  if (projectFilter) {
    approvedQuery = approvedQuery.eq('projects.code', projectFilter.toUpperCase());
  }
  if (envFilter) {
    approvedQuery = approvedQuery.ilike('environment', `%${envFilter}%`);
  }

  const { data: approvedData, error: approvedError } = await approvedQuery;

  if (approvedError) {
    console.error('[jenkins-api] Database error (approved query):', approvedError);
    return new Response(
      JSON.stringify({ error: 'Database error', details: approvedError.message }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }

  // If we found an approved request, return it
  if (approvedData && approvedData.length > 0) {
    const request = approvedData[0];
    const projectCode = request.projects?.code || 'UNKNOWN';
    
    const response = {
      id: request.request_number,
      uuid: request.id,
      change_id: `CC-${projectCode}-${request.request_number}`,
      release_tag: request.version_tag,
      status: request.status.toUpperCase(),
      jenkins_status: request.jenkins_status || 'PENDING',
      scheduled_at: request.scheduled_at,
      environment: request.environment,
      project: projectCode,
      last_polled_at: request.last_polled_at,
      is_fast_track: request.is_fast_track || false
    };

    console.log('[jenkins-api] Returning approved request:', response);
    return new Response(
      JSON.stringify(response),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }

  // If no approved requests, check for fast_track requests in en_aprobacion with no approvers
  console.log('[jenkins-api] No approved requests, checking for fast_track without approvers...');
  
  let fastTrackQuery = supabase
    .from('change_requests')
    .select(`
      id,
      request_number,
      version_tag,
      status,
      jenkins_status,
      scheduled_at,
      created_at,
      environment,
      last_polled_at,
      is_fast_track,
      projects!inner (
        id,
        code,
        name
      )
    `)
    .eq('status', 'en_aprobacion')
    .eq('is_fast_track', true)
    .or('jenkins_status.is.null,jenkins_status.eq.PENDING,jenkins_status.eq.SEEN')
    .or('scheduled_at.is.null,scheduled_at.lte.now()')
    .order('scheduled_at', { ascending: true, nullsFirst: true })
    .order('created_at', { ascending: true })
    .limit(10); // Get a few to check approvers

  // Apply optional filters
  if (projectFilter) {
    fastTrackQuery = fastTrackQuery.eq('projects.code', projectFilter.toUpperCase());
  }
  if (envFilter) {
    fastTrackQuery = fastTrackQuery.ilike('environment', `%${envFilter}%`);
  }

  const { data: fastTrackData, error: fastTrackError } = await fastTrackQuery;

  if (fastTrackError) {
    console.error('[jenkins-api] Database error (fast_track query):', fastTrackError);
    return new Response(
      JSON.stringify({ error: 'Database error', details: fastTrackError.message }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }

  // Check each fast_track request to see if it has no approvers
  if (fastTrackData && fastTrackData.length > 0) {
    for (const request of fastTrackData) {
      // Count approvers for this request
      const { count, error: countError } = await supabase
        .from('change_request_approvers')
        .select('*', { count: 'exact', head: true })
        .eq('change_request_id', request.id);

      if (countError) {
        console.error('[jenkins-api] Error counting approvers:', countError);
        continue;
      }

      console.log(`[jenkins-api] Fast track request ${request.request_number} has ${count} approvers`);

      // If no approvers, this request can be returned
      if (count === 0) {
        const projectCode = request.projects?.code || 'UNKNOWN';
        
        const response = {
          id: request.request_number,
          uuid: request.id,
          change_id: `CC-${projectCode}-${request.request_number}`,
          release_tag: request.version_tag,
          status: request.status.toUpperCase(),
          jenkins_status: request.jenkins_status || 'PENDING',
          scheduled_at: request.scheduled_at,
          environment: request.environment,
          project: projectCode,
          last_polled_at: request.last_polled_at,
          is_fast_track: true,
          fast_track_no_approvers: true
        };

        console.log('[jenkins-api] Returning fast_track request (no approvers):', response);
        return new Response(
          JSON.stringify(response),
          { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }
    }
  }

  console.log('[jenkins-api] No pending requests found');
  return new Response(
    JSON.stringify(null),
    { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
  );
}

async function handleMarkSeen(req: Request, supabase: any, corsHeaders: Record<string, string>) {
  let body;
  try {
    body = await req.json();
  } catch {
    return new Response(
      JSON.stringify({ error: 'Invalid JSON body' }),
      { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }

  console.log('[jenkins-api] POST /mark-seen - body:', body);

  const { id, uuid } = body;

  // Validate required field
  if (!id && !uuid) {
    return new Response(
      JSON.stringify({ error: 'Missing required field: id (request_number) or uuid' }),
      { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }

  const now = new Date().toISOString();
  const updateData = {
    jenkins_status: 'SEEN',
    last_polled_at: now,
    jenkins_updated_at: now
  };

  // Update by uuid or request_number
  let query;
  if (uuid) {
    query = supabase
      .from('change_requests')
      .update(updateData)
      .eq('id', uuid);
  } else {
    query = supabase
      .from('change_requests')
      .update(updateData)
      .eq('request_number', id);
  }

  const { data, error } = await query.select('id, request_number, jenkins_status, last_polled_at');

  if (error) {
    console.error('[jenkins-api] Update error:', error);
    return new Response(
      JSON.stringify({ error: 'Database error', details: error.message }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }

  if (!data || data.length === 0) {
    return new Response(
      JSON.stringify({ error: 'Change request not found' }),
      { status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }

  console.log('[jenkins-api] Marked as SEEN:', data[0]);

  // Log to audit_logs
  await supabase.from('audit_logs').insert({
    action: 'jenkins_mark_seen',
    entity_type: 'change_request',
    entity_id: data[0].id,
    details: {
      jenkins_status: 'SEEN',
      last_polled_at: now,
      updated_via: 'jenkins-api'
    }
  });

  return new Response(
    JSON.stringify({ ok: true, data: data[0] }),
    { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
  );
}

async function handleMarkTriggered(req: Request, supabase: any, corsHeaders: Record<string, string>) {
  let body;
  try {
    body = await req.json();
  } catch {
    return new Response(
      JSON.stringify({ error: 'Invalid JSON body' }),
      { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }

  console.log('[jenkins-api] POST /mark-triggered - body:', body);

  // Validate required fields
  const { id, uuid, jenkins_status, jenkins_job, jenkins_build, jenkins_url, message } = body;

  // Support both request_number (id) and uuid
  if (!id && !uuid) {
    return new Response(
      JSON.stringify({ error: 'Missing required field: id or uuid' }),
      { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }

  if (!jenkins_status) {
    return new Response(
      JSON.stringify({ error: 'Missing required field: jenkins_status' }),
      { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }

  if (!VALID_JENKINS_STATUSES.includes(jenkins_status)) {
    return new Response(
      JSON.stringify({ 
        error: `Invalid jenkins_status. Must be one of: ${VALID_JENKINS_STATUSES.join(', ')}` 
      }),
      { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }

  // Build update object
  const updateData: Record<string, any> = {
    jenkins_status,
    jenkins_updated_at: new Date().toISOString()
  };

  if (jenkins_job !== undefined) updateData.jenkins_job = jenkins_job;
  if (jenkins_build !== undefined) updateData.jenkins_build = jenkins_build;
  if (jenkins_url !== undefined) updateData.jenkins_url = jenkins_url;
  if (message !== undefined) updateData.jenkins_message = message;

  // Update by uuid or request_number
  let query;
  if (uuid) {
    query = supabase
      .from('change_requests')
      .update(updateData)
      .eq('id', uuid);
  } else {
    query = supabase
      .from('change_requests')
      .update(updateData)
      .eq('request_number', id);
  }

  const { data, error } = await query.select('id, request_number, jenkins_status');

  if (error) {
    console.error('[jenkins-api] Update error:', error);
    return new Response(
      JSON.stringify({ error: 'Database error', details: error.message }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }

  if (!data || data.length === 0) {
    return new Response(
      JSON.stringify({ error: 'Change request not found' }),
      { status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }

  console.log('[jenkins-api] Updated request:', data[0]);

  // Log to audit_logs
  await supabase.from('audit_logs').insert({
    action: 'jenkins_status_update',
    entity_type: 'change_request',
    entity_id: data[0].id,
    details: {
      jenkins_status,
      jenkins_job,
      jenkins_build,
      jenkins_url,
      message,
      updated_via: 'jenkins-api'
    }
  });

  return new Response(
    JSON.stringify({ ok: true, updated: data[0] }),
    { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
  );
}

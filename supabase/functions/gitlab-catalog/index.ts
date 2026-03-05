 import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
 import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
 import { getCorsHeaders, handleCorsPreflightRequest } from "../_shared/cors.ts";
 
 // Diagnostic logging helper - NEVER logs secrets
 function logDiagnostic(message: string, data?: Record<string, unknown>) {
   const safeData = data ? JSON.stringify(data) : '';
   console.log(`[gitlab-catalog] ${message}${safeData ? ': ' + safeData : ''}`);
 }
 
 interface CatalogRelease {
   version: string;
   release_date: string;
   summary: string;
   release_notes: {
     items: Array<{
       api: string;
       change: string;
       ticket: string;
       type: string;
     }>;
   };
 }
 
 interface CatalogIndex {
   versions: string[];
   last_updated: string;
 }
 
 // Simple in-memory cache
 const cache = new Map<string, { data: unknown; timestamp: number }>();
 const CACHE_TTL_MS = 60000; // 60 seconds
 
 function getCached<T>(key: string): T | null {
   const entry = cache.get(key);
   if (entry && Date.now() - entry.timestamp < CACHE_TTL_MS) {
     return entry.data as T;
   }
   cache.delete(key);
   return null;
 }
 
 function setCache(key: string, data: unknown): void {
   cache.set(key, { data, timestamp: Date.now() });
 }
 
 async function getProjectId(baseUrl: string, projectPath: string, token: string): Promise<number | null> {
   const cacheKey = `project_id_${projectPath}`;
   const cached = getCached<number>(cacheKey);
   if (cached) return cached;
 
   try {
     const encodedPath = encodeURIComponent(projectPath);
     const url = `${baseUrl}/api/v4/projects/${encodedPath}`;
     logDiagnostic('Fetching project ID', { url, projectPath });
     
     const response = await fetch(url, {
       headers: { 'PRIVATE-TOKEN': token },
     });
 
     if (!response.ok) {
       const errorText = await response.text();
       logDiagnostic('Failed to get project ID', { 
         status: response.status, 
         statusText: response.statusText,
         error: errorText.substring(0, 200)
       });
       return null;
     }
 
     const project = await response.json();
     logDiagnostic('Project ID resolved', { projectId: project.id });
     setCache(cacheKey, project.id);
     return project.id;
   } catch (error) {
     const errorMessage = error instanceof Error ? error.message : String(error);
     if (errorMessage.includes('dns error') || errorMessage.includes('ENOTFOUND') || errorMessage.includes('Name or service not known')) {
       logDiagnostic('DNS/Network error - GitLab server not reachable from this environment', { 
         errorType: 'NETWORK_UNREACHABLE',
         hint: 'GitLab server may be internal-only'
       });
     } else {
       logDiagnostic('Error getting project ID', { error: errorMessage });
     }
     return null;
   }
 }
 
 async function readFileFromGitLab(
   baseUrl: string,
   projectId: number,
   filePath: string,
   token: string,
   ref: string = 'main'
 ): Promise<string | null> {
   const cacheKey = `file_${projectId}_${filePath}_${ref}`;
   const cached = getCached<string>(cacheKey);
   if (cached) return cached;
 
   try {
     const encodedPath = encodeURIComponent(filePath);
     const url = `${baseUrl}/api/v4/projects/${projectId}/repository/files/${encodedPath}/raw?ref=${ref}`;
     logDiagnostic('Fetching file from GitLab', { projectId, filePath, ref });
 
     const response = await fetch(url, {
       headers: { 'PRIVATE-TOKEN': token },
     });
 
     if (!response.ok) {
       if (response.status === 404) {
         logDiagnostic('File not found in GitLab', { filePath, status: 404 });
         return null;
       }
       logDiagnostic('Failed to read file', { filePath, status: response.status });
       return null;
     }
 
     const content = await response.text();
     logDiagnostic('File fetched successfully', { filePath, contentLength: content.length });
     setCache(cacheKey, content);
     return content;
   } catch (error) {
     const errorMessage = error instanceof Error ? error.message : String(error);
     if (errorMessage.includes('dns error') || errorMessage.includes('ENOTFOUND') || errorMessage.includes('Name or service not known')) {
       logDiagnostic('DNS/Network error reading file', { 
         filePath,
         errorType: 'NETWORK_UNREACHABLE'
       });
     } else {
       logDiagnostic('Error reading file', { filePath, error: errorMessage });
     }
     return null;
   }
 }
 
 serve(async (req) => {
   const corsResponse = handleCorsPreflightRequest(req);
   if (corsResponse) return corsResponse;
 
   const corsHeaders = getCorsHeaders(req);
 
   try {
     // Verify user is authenticated
     const authHeader = req.headers.get('Authorization');
     if (!authHeader) {
       return new Response(
         JSON.stringify({ success: false, error: 'unauthorized' }),
         { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
       );
     }
 
     const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
     const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
     const supabase = createClient(supabaseUrl, supabaseAnonKey, {
       global: { headers: { Authorization: authHeader } }
     });
 
     const { data: { user }, error: userError } = await supabase.auth.getUser();
     if (userError || !user) {
       return new Response(
         JSON.stringify({ success: false, error: 'unauthorized' }),
         { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
       );
     }
 
     // Get GitLab config
     const GITLAB_BASE_URL = Deno.env.get('GITLAB_BASE_URL');
     const GITLAB_CATALOG_PROJECT_PATH = Deno.env.get('GITLAB_CATALOG_PROJECT_PATH');
     const GITLAB_TOKEN = Deno.env.get('GITLAB_TOKEN');
 
     // Diagnostic logging (never log the token!)
     logDiagnostic('Configuration check', {
       GITLAB_BASE_URL: GITLAB_BASE_URL || 'NOT_SET',
       GITLAB_CATALOG_PROJECT_PATH: GITLAB_CATALOG_PROJECT_PATH || 'NOT_SET',
       GITLAB_TOKEN_SET: !!GITLAB_TOKEN
     });
 
     if (!GITLAB_BASE_URL || !GITLAB_CATALOG_PROJECT_PATH || !GITLAB_TOKEN) {
       logDiagnostic('Missing configuration', {
         missingBaseUrl: !GITLAB_BASE_URL,
         missingProjectPath: !GITLAB_CATALOG_PROJECT_PATH,
         missingToken: !GITLAB_TOKEN
       });
       return new Response(
         JSON.stringify({ 
           success: false, 
           error: 'missing_config',
           message: 'GitLab catalog configuration not set'
         }),
         { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
       );
     }
 
     const url = new URL(req.url);
     const action = url.searchParams.get('action');
     const tag = url.searchParams.get('tag');
 
     logDiagnostic('Request received', { action, tag });
 
     // Get project ID first
     const projectId = await getProjectId(GITLAB_BASE_URL, GITLAB_CATALOG_PROJECT_PATH, GITLAB_TOKEN);
     if (!projectId) {
       logDiagnostic('Could not resolve project ID - check network connectivity to GitLab');
       return new Response(
         JSON.stringify({ 
           success: false, 
           error: 'project_not_found',
           message: 'Could not find GitLab catalog project. This may be due to network restrictions (GitLab server not reachable from cloud environment).'
         }),
         { status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
       );
     }
 
     // Handle different actions
     if (action === 'index') {
       // Get catalog index
       const content = await readFileFromGitLab(GITLAB_BASE_URL, projectId, 'catalog/index.json', GITLAB_TOKEN);
       if (!content) {
         return new Response(
           JSON.stringify({ success: false, error: 'index_not_found' }),
           { status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
         );
       }
 
       try {
         const indexData = JSON.parse(content) as CatalogIndex;
         return new Response(
           JSON.stringify({ success: true, data: indexData }),
           { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
         );
       } catch {
         return new Response(
           JSON.stringify({ success: false, error: 'invalid_json' }),
           { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
         );
       }
     }
 
     if (action === 'release' && tag) {
       // Get specific release
       const filePath = `catalog/releases/${tag}.json`;
       logDiagnostic('Fetching release', { tag, filePath });
       const content = await readFileFromGitLab(GITLAB_BASE_URL, projectId, filePath, GITLAB_TOKEN);
       
       if (!content) {
         return new Response(
           JSON.stringify({ 
             success: false, 
             error: 'release_not_found',
             message: `No release notes found for tag ${tag}`
           }),
           { status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
         );
       }
 
       try {
         const releaseData = JSON.parse(content) as CatalogRelease;
         return new Response(
           JSON.stringify({ success: true, data: releaseData }),
           { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
         );
       } catch {
         return new Response(
           JSON.stringify({ success: false, error: 'invalid_json' }),
           { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
         );
       }
     }
 
     if (action === 'batch') {
       // Batch fetch multiple releases
       const body = await req.json();
       const tags: string[] = body.tags || [];
       
       if (tags.length === 0) {
         return new Response(
           JSON.stringify({ success: true, data: {} }),
           { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
         );
       }
 
       // Limit concurrent requests to 5
       const results: Record<string, CatalogRelease | null> = {};
       const chunks: string[][] = [];
       for (let i = 0; i < tags.length; i += 5) {
         chunks.push(tags.slice(i, i + 5));
       }
 
       for (const chunk of chunks) {
         const promises = chunk.map(async (t) => {
           const filePath = `catalog/releases/${t}.json`;
           const content = await readFileFromGitLab(GITLAB_BASE_URL, projectId, filePath, GITLAB_TOKEN);
           if (content) {
             try {
               results[t] = JSON.parse(content) as CatalogRelease;
             } catch {
               results[t] = null;
             }
           } else {
             results[t] = null;
           }
         });
         await Promise.all(promises);
       }
 
       return new Response(
         JSON.stringify({ success: true, data: results }),
         { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
       );
     }
 
     return new Response(
       JSON.stringify({ success: false, error: 'invalid_action' }),
       { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
     );
 
   } catch (error) {
     console.error('[gitlab-catalog] Error:', error);
     return new Response(
       JSON.stringify({ success: false, error: 'internal_error' }),
       { status: 500, headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' } }
     );
   }
 });
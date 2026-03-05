import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { getCorsHeaders, handleCorsPreflightRequest } from "../_shared/cors.ts";

interface GitLabCommit {
  id: string;
  short_id: string;
  title: string;
  message: string;
  author_name: string;
  authored_date: string;
}

interface GitLabTag {
  name: string;
  target: string;
  commit: {
    id: string;
    short_id: string;
    title: string;
    created_at: string;
  };
}

serve(async (req) => {
  const corsResponse = handleCorsPreflightRequest(req);
  if (corsResponse) return corsResponse;

  const corsHeaders = getCorsHeaders(req);

  try {
    // Verify user is authenticated
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      console.log('[gitlab-info] No authorization header');
      return new Response(
        JSON.stringify({ success: false, error: 'unauthorized', message: 'No autorizado' }),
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
      console.error('[gitlab-info] Auth error:', userError);
      return new Response(
        JSON.stringify({ success: false, error: 'unauthorized', message: 'No autorizado' }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    console.log(`[gitlab-info] User ${user.id} requesting GitLab info`);

    // Check GitLab configuration from secrets
    const GITLAB_BASE_URL = Deno.env.get('GITLAB_BASE_URL');
    const GITLAB_PROJECT_ID = Deno.env.get('GITLAB_PROJECT_ID');
    const GITLAB_TOKEN = Deno.env.get('GITLAB_TOKEN');

    // Validate all required secrets are configured
    const missingSecrets: string[] = [];
    if (!GITLAB_BASE_URL) missingSecrets.push('GITLAB_BASE_URL');
    if (!GITLAB_PROJECT_ID) missingSecrets.push('GITLAB_PROJECT_ID');
    if (!GITLAB_TOKEN) missingSecrets.push('GITLAB_TOKEN');

    if (missingSecrets.length > 0) {
      console.error(`[gitlab-info] Missing GitLab secrets: ${missingSecrets.join(', ')}`);
      return new Response(
        JSON.stringify({ 
          success: false, 
          error: 'missing_gitlab_config',
          message: 'Faltan variables de configuración de GitLab en los secrets.',
          details: `Secrets faltantes: ${missingSecrets.join(', ')}`
        }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const { branchQa = 'qa', branchProd = 'main' } = await req.json();

    // TypeScript narrowing: at this point all secrets are validated
    const gitlabBaseUrl = GITLAB_BASE_URL!;
    const gitlabProjectId = GITLAB_PROJECT_ID!;
    const gitlabToken = GITLAB_TOKEN!;

    console.log(`[gitlab-info] Fetching GitLab info for project ${gitlabProjectId}`);
    console.log(`[gitlab-info] GitLab base URL: ${gitlabBaseUrl}`);
    console.log(`[gitlab-info] QA branch: ${branchQa}, Prod branch: ${branchProd}`);

    const apiBase = `${gitlabBaseUrl}/api/v4/projects/${encodeURIComponent(gitlabProjectId)}`;
    const headers: Record<string, string> = {
      'PRIVATE-TOKEN': gitlabToken,
      'Content-Type': 'application/json',
    };

    // Helper function to make GitLab API calls with error handling
    const fetchGitLab = async (endpoint: string, description: string) => {
      const url = `${apiBase}${endpoint}`;
      console.log(`[gitlab-info] Fetching ${description}: ${url.replace(gitlabToken, '[TOKEN]')}`);
      
      try {
        const response = await fetch(url, { headers });
        
        if (!response.ok) {
          const statusCode = response.status;
          let errorBody = '';
          try {
            errorBody = await response.text();
          } catch {
            errorBody = 'No se pudo leer el cuerpo del error';
          }
          
          console.error(`[gitlab-info] GitLab API error for ${description}: status=${statusCode}, body=${errorBody.substring(0, 200)}`);
          
          return { 
            ok: false, 
            status: statusCode, 
            error: errorBody,
            data: null 
          };
        }
        
        const data = await response.json();
        return { ok: true, status: response.status, error: null, data };
      } catch (fetchError) {
        console.error(`[gitlab-info] Network error fetching ${description}:`, fetchError);
        return { 
          ok: false, 
          status: 0, 
          error: fetchError instanceof Error ? fetchError.message : 'Error de red desconocido',
          data: null 
        };
      }
    };

    // Fetch tags
    const tagsResult = await fetchGitLab('/repository/tags?per_page=20', 'tags');
    
    if (!tagsResult.ok) {
      // If we can't reach GitLab at all, return a clear error
      if (tagsResult.status === 0) {
        return new Response(
          JSON.stringify({ 
            success: false, 
            error: 'gitlab_unreachable',
            message: 'No se pudo conectar con GitLab. El servidor puede no ser accesible desde esta ubicación.',
            details: tagsResult.error
          }),
          { status: 502, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }
      
      // Handle specific GitLab errors
      if (tagsResult.status === 401 || tagsResult.status === 403) {
        return new Response(
          JSON.stringify({ 
            success: false, 
            error: 'gitlab_auth_failed',
            message: 'Error de autenticación con GitLab. Verifique el token de acceso.',
            status: tagsResult.status
          }),
          { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }
      
      if (tagsResult.status === 404) {
        return new Response(
          JSON.stringify({ 
            success: false, 
            error: 'gitlab_project_not_found',
            message: 'Proyecto de GitLab no encontrado. Verifique el ID del proyecto.',
            status: tagsResult.status
          }),
          { status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }
      
      return new Response(
        JSON.stringify({ 
          success: false, 
          error: 'gitlab_request_failed',
          message: 'No se pudo obtener información desde GitLab.',
          status: tagsResult.status,
          details: tagsResult.error?.substring(0, 200)
        }),
        { status: 502, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const tags: GitLabTag[] = tagsResult.data || [];
    console.log(`[gitlab-info] Found ${tags.length} tags`);

    let latestQaTag = null;
    let latestProdTag = null;

    // Find latest tags (assuming naming convention like v1.0.0-qa, v1.0.0)
    latestQaTag = tags.find(t => t.name.includes('qa') || t.name.includes('QA')) || tags[0];
    latestProdTag = tags.find(t => !t.name.includes('qa') && !t.name.includes('QA')) || null;

    // If no tags, try to get latest commit from QA branch
    if (!latestQaTag) {
      const qaBranchResult = await fetchGitLab(`/repository/branches/${encodeURIComponent(branchQa)}`, 'QA branch');
      if (qaBranchResult.ok && qaBranchResult.data) {
        const qaBranch = qaBranchResult.data;
        latestQaTag = {
          name: `${branchQa}-${qaBranch.commit.short_id}`,
          target: qaBranch.commit.id,
          commit: {
            id: qaBranch.commit.id,
            short_id: qaBranch.commit.short_id,
            title: qaBranch.commit.title,
            created_at: qaBranch.commit.created_at,
          }
        };
      }
    }

    // Get latest commit from prod branch for comparison
    let prodCommitId = null;
    const prodBranchResult = await fetchGitLab(`/repository/branches/${encodeURIComponent(branchProd)}`, 'Prod branch');
    if (prodBranchResult.ok && prodBranchResult.data) {
      const prodBranch = prodBranchResult.data;
      prodCommitId = prodBranch.commit.id;
      if (!latestProdTag) {
        latestProdTag = {
          name: `${branchProd}-${prodBranch.commit.short_id}`,
          target: prodBranch.commit.id,
          commit: {
            id: prodBranch.commit.id,
            short_id: prodBranch.commit.short_id,
            title: prodBranch.commit.title,
            created_at: prodBranch.commit.created_at,
          }
        };
      }
    }

    // Fetch commits between prod and qa (commits in QA not in prod)
    let commits: GitLabCommit[] = [];
    
    // Get recent commits from QA branch
    const commitsResult = await fetchGitLab(
      `/repository/commits?ref_name=${encodeURIComponent(branchQa)}&per_page=30`,
      'commits'
    );

    if (commitsResult.ok && commitsResult.data) {
      const allCommits = commitsResult.data;
      console.log(`[gitlab-info] Found ${allCommits.length} commits on ${branchQa}`);
      
      // If we have prod commit, filter commits that are after prod
      if (prodCommitId) {
        const prodIndex = allCommits.findIndex((c: GitLabCommit) => c.id === prodCommitId);
        if (prodIndex > 0) {
          commits = allCommits.slice(0, prodIndex);
        } else {
          // If prod commit not found in recent history, show all
          commits = allCommits.slice(0, 15);
        }
      } else {
        commits = allCommits.slice(0, 15);
      }
    }

    // Generate changelog from commits
    const changelog = commits.map(c => `• ${c.title} (${c.author_name})`).join('\n');

    const result = {
      success: true,
      latest_qa_tag: latestQaTag?.name || null,
      latest_prod_tag: latestProdTag?.name || null,
      commits: commits.map(c => ({
        hash: c.short_id,
        message: c.title,
        author: c.author_name,
        date: c.authored_date,
      })),
      changelog,
      tags_available: tags.slice(0, 10).map(t => t.name),
    };

    console.log(`[gitlab-info] Success: ${commits.length} commits, QA tag: ${result.latest_qa_tag}, Prod tag: ${result.latest_prod_tag}`);

    return new Response(JSON.stringify(result), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });

  } catch (error) {
    console.error('[gitlab-info] Unexpected error:', error);
    return new Response(
      JSON.stringify({ 
        success: false, 
        error: 'internal_error',
        message: error instanceof Error ? error.message : 'Error interno del servidor'
      }),
      { status: 500, headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' } }
    );
  }
});

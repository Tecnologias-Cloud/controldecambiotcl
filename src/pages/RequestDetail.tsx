import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { 
  ArrowLeft, 
  Loader2, 
  CheckCircle2, 
  XCircle, 
  Clock,
  FileText,
  GitBranch,
  AlertTriangle,
  Users,
  History,
  ExternalLink,
  Zap,
  Mail,
  MessageSquare,
  RefreshCw,
  RefreshCcw,
  Send,
  ListTodo,
  AlertCircle,
  Server,
  Flag,
  ShieldCheck
} from "lucide-react";
import JenkinsDeploymentSection from "@/components/JenkinsDeploymentSection";
import EvidencePanel from "@/components/evidence/EvidencePanel";
import EvidenceChecklist from "@/components/evidence/EvidenceChecklist";
import RequestProgressDashboard from "@/components/RequestProgressDashboard";
import DataprocInfoCard from "@/components/dataproc/DataprocInfoCard";
import DataprocStatusSection from "@/components/dataproc/DataprocStatusSection";
import { DataprocPayload } from "@/components/dataproc/DataprocFields";
import { useEvidenceStatus } from "@/hooks/useEvidenceStatus";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { format } from "date-fns";
import { es } from "date-fns/locale";

interface ChangeRequest {
  id: string;
  request_number: number;
  environment: string;
  version_tag: string;
  external_ticket_system: string | null;
  external_ticket_id: string | null;
  target_date: string;
  git_repo_url: string | null;
  branch_source: string | null;
  branch_target: string | null;
  summary: string;
  description: string | null;
  // Legacy fields (kept for backward compatibility)
  risks_considerations: string | null;
  rollback_plan: string | null;
  // New structured fields
  risks_selected: string[] | null;
  risks_other: string | null;
  rollback_strategies: string[] | null;
  rollback_other: string | null;
  rollback_details: string | null;
  // QA fields
  qa_approved: boolean;
  qa_approved_by: string | null;
  qa_approved_date: string | null;
  status: string;
  deployment_status: string | null;
  created_at: string;
  namespaces: string | null;
  namespace_selected: string | null;
  endpoints_affected: string | null;
  deploy_changes: string | null;
  requester_id: string;
  project_id: string;
  scheduled_at: string | null;
  // Fast track fields
  is_fast_track: boolean;
  fast_track_reason: string | null;
  fast_track_type: string | null;
  fast_track_confirmed: boolean;
  // Notification tracking fields
  email_notifications_sent: boolean;
  email_notifications_at: string | null;
  email_notifications_error: string | null;
  teams_notification_sent: boolean;
  teams_notification_at: string | null;
  teams_notification_error: string | null;
  clickup_notification_sent: boolean;
  clickup_notification_at: string | null;
  clickup_notification_error: string | null;
  clickup_task_id: string | null;
  // Jenkins fields (read from DB, updated by Jenkins polling)
  jenkins_status: string | null;
  jenkins_job: string | null;
  jenkins_build: number | null;
  jenkins_url: string | null;
  jenkins_message: string | null;
  jenkins_updated_at: string | null;
  // Dataproc fields
  tipo_solicitud: string | null;
  dataproc_payload: any | null;  // JSON from DB, cast to DataprocPayload when needed
}

interface Project {
  name: string;
  code: string;
}

interface Requester {
  full_name: string;
  email: string;
}

interface Approver {
  id: string;
  user_id: string | null;
  external_email: string | null;
  status: string;
  comment: string | null;
  responded_at: string | null;
  user?: {
    full_name: string;
    email: string;
  };
}

interface AuditLog {
  id: string;
  action: string;
  created_at: string;
  details: any;
  user_id: string | null;
}

interface AuditLogWithUser extends AuditLog {
  userName?: string;
}

const statusConfig: Record<string, { label: string; color: string; icon: any }> = {
  borrador: { label: "Borrador", color: "bg-secondary", icon: FileText },
  en_aprobacion: { label: "En Aprobación", color: "bg-warning", icon: Clock },
  aprobada: { label: "Aprobada", color: "bg-success", icon: CheckCircle2 },
  rechazada: { label: "Rechazada", color: "bg-destructive", icon: XCircle },
  ejecutada_ok: { label: "Ejecutada OK", color: "bg-success", icon: CheckCircle2 },
  ejecutada_error: { label: "Ejecutada Error", color: "bg-destructive", icon: AlertTriangle },
};

const approvalStatusConfig: Record<string, { label: string; variant: "default" | "secondary" | "destructive" | "outline" }> = {
  pendiente: { label: "Pendiente", variant: "outline" },
  aprobada: { label: "Aprobada", variant: "default" },
  rechazada: { label: "Rechazada", variant: "destructive" },
};

export default function RequestDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user, isAdmin } = useAuth();
  const [request, setRequest] = useState<ChangeRequest | null>(null);
  const [project, setProject] = useState<Project | null>(null);
  const [requester, setRequester] = useState<Requester | null>(null);
  const [approvers, setApprovers] = useState<Approver[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogWithUser[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [showApprovalDialog, setShowApprovalDialog] = useState(false);
  const [approvalAction, setApprovalAction] = useState<"aprobar" | "rechazar">("aprobar");
  const [approvalComment, setApprovalComment] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isResendingEmail, setIsResendingEmail] = useState(false);
  const [isResendingClickUp, setIsResendingClickUp] = useState(false);
  const [showRetryDialog, setShowRetryDialog] = useState(false);
  const [retryReason, setRetryReason] = useState("");
  const [isRetrying, setIsRetrying] = useState(false);
  const [isRequestingApproval, setIsRequestingApproval] = useState(false);
  const [showEvidenceBlockDialog, setShowEvidenceBlockDialog] = useState(false);

  // Evidence status hook
  const evidenceStatus = useEvidenceStatus(id);

  const canApprove = approvers.some(
    a => a.user_id === user?.id && a.status === "pendiente"
  );

  // Check if user can resend notifications (admin or requester)
  const canResendNotifications = isAdmin || request?.requester_id === user?.id;

  // Check if user can retry failed deployments (admin, gestor, or requester)
  const canRetryDeployment = request?.status === "ejecutada_error" && canResendNotifications;

  // Check if this is a production environment
  const isProductionEnv = request?.environment?.toLowerCase().includes('producción') || 
                          request?.environment?.toLowerCase().includes('produccion');

  // Check if user can request PROD approval (owner or admin, draft status, production env)
  const canRequestProdApproval = 
    request?.status === "borrador" && 
    isProductionEnv && 
    (isAdmin || request?.requester_id === user?.id);

  // Handler for requesting PROD approval with evidence validation
  const handleRequestProdApproval = async () => {
    if (!request || !id) return;

    // Check if evidence is complete
    if (!evidenceStatus.isComplete) {
      setShowEvidenceBlockDialog(true);
      return;
    }

    // Check minimum approvers
    if (approvers.length < 1) {
      toast.error("Se requiere al menos 1 aprobador para enviar a aprobación");
      return;
    }

    setIsRequestingApproval(true);

    try {
      // Update status to en_aprobacion
      const { error: updateError } = await supabase
        .from("change_requests")
        .update({ status: "en_aprobacion" })
        .eq("id", id);

      if (updateError) throw updateError;

      // Log audit
      await supabase.from("audit_logs").insert({
        user_id: user?.id,
        action: "envio_a_aprobacion",
        entity_type: "change_request",
        entity_id: id,
        details: { 
          from_detail_page: true,
          evidence_complete: true,
        },
      });

      // Send notifications
      try {
        const { data: notifyResult, error: notifyError } = await supabase.functions.invoke('notify-approvers', {
          body: { changeRequestId: id },
        });
        
        if (!notifyError && notifyResult) {
          const msgs: string[] = [];
          if (notifyResult.emailResults?.success) msgs.push("Correos enviados");
          if (notifyResult.teamsResult?.success) msgs.push("Teams notificado");
          if (msgs.length > 0) {
            toast.success("Notificaciones enviadas", { description: msgs.join(", ") });
          }
        }

        if (request.external_ticket_system === "ClickUp") {
          await supabase.functions.invoke('notify-clickup', {
            body: { changeRequestId: id, tipoEvento: 'nueva_solicitud' },
          });
        }
      } catch (notifyErr) {
        console.error("Notification error:", notifyErr);
      }

      toast.success("Solicitud enviada a aprobación", {
        description: "Los aprobadores han sido notificados",
      });

      fetchAllData();
    } catch (error: any) {
      console.error("Error requesting approval:", error);
      toast.error("Error al enviar a aprobación", { description: error.message });
    } finally {
      setIsRequestingApproval(false);
    }
  };

  const handleRetryDeployment = async () => {
    if (!request) return;

    setIsRetrying(true);

    try {
      const { data: { session } } = await supabase.auth.getSession();

      const response = await supabase.functions.invoke("change-request-retry", {
        body: {
          change_request_id: request.id,
          reason: retryReason,
        },
        headers: session?.access_token
          ? { Authorization: `Bearer ${session.access_token}` }
          : undefined,
      });

      if (response.error) {
        throw new Error(response.error.message);
      }

      if (!response.data?.ok) {
        throw new Error(response.data?.error || "Error al reintentar");
      }

      toast.success("Reintento solicitado", {
        description: "La solicitud ha sido restablecida para re-ejecución por Jenkins",
      });

      setShowRetryDialog(false);
      setRetryReason("");
      fetchAllData();
    } catch (error: any) {
      console.error("Error retrying request:", error);
      toast.error("Error", {
        description: error.message || "No se pudo reintentar la solicitud",
      });
    } finally {
      setIsRetrying(false);
    }
  };

  useEffect(() => {
    if (id) {
      fetchAllData();
    }
  }, [id]);

  const fetchAllData = async () => {
    setIsLoading(true);
    setLoadError(null);
    
    try {
      // Fetch change request - simple query without joins
      const { data: requestData, error: requestError } = await supabase
        .from("change_requests")
        .select("*")
        .eq("id", id)
        .maybeSingle();
      
      if (requestError) {
        console.error("Error fetching request:", requestError);
        if (requestError.code === "PGRST116" || requestError.message.includes("permission")) {
          setLoadError("No tienes permiso para ver esta solicitud. Contacta al administrador.");
        } else {
          setLoadError("Error al cargar la solicitud: " + requestError.message);
        }
        setIsLoading(false);
        return;
      }

      if (!requestData) {
        setLoadError(null);
        setRequest(null);
        setIsLoading(false);
        return;
      }

      setRequest(requestData as ChangeRequest);

      // Fetch project data
      if (requestData.project_id) {
        const { data: projectData } = await supabase
          .from("projects")
          .select("name, code")
          .eq("id", requestData.project_id)
          .maybeSingle();
        
        if (projectData) {
          setProject(projectData);
        }
      }

      // Fetch requester data
      if (requestData.requester_id) {
        const { data: requesterData } = await supabase
          .from("profiles")
          .select("full_name, email")
          .eq("id", requestData.requester_id)
          .maybeSingle();
        
        if (requesterData) {
          setRequester(requesterData);
        }
      }

      // Fetch approvers
      await fetchApprovers();
      
      // Fetch audit logs
      await fetchAuditLogs();

    } catch (err: any) {
      console.error("Unexpected error:", err);
      setLoadError("Error inesperado al cargar los datos.");
    } finally {
      setIsLoading(false);
    }
  };

  const fetchApprovers = async () => {
    // Use security definer function that masks external emails for non-admins
    const { data: approversData, error: approversError } = await supabase
      .rpc("get_change_request_approvers", { _change_request_id: id });
    
    if (approversError) {
      console.error("Error fetching approvers:", approversError);
      return;
    }

    if (!approversData || approversData.length === 0) {
      setApprovers([]);
      return;
    }

    // Fetch user profiles for approvers that have user_id
    const userIds = approversData
      .filter((a: any) => a.user_id)
      .map((a: any) => a.user_id);

    let usersMap: Record<string, { full_name: string; email: string }> = {};
    
    if (userIds.length > 0) {
      const { data: usersData } = await supabase
        .from("profiles")
        .select("id, full_name, email")
        .in("id", userIds);
      
      if (usersData) {
        usersMap = usersData.reduce((acc, u) => {
          acc[u.id] = { full_name: u.full_name, email: u.email };
          return acc;
        }, {} as Record<string, { full_name: string; email: string }>);
      }
    }

    // Combine data
    const enrichedApprovers = approversData.map((a: any) => ({
      ...a,
      user: a.user_id ? usersMap[a.user_id] : undefined,
    }));

    setApprovers(enrichedApprovers);
  };

  const fetchAuditLogs = async () => {
    const { data: logsData, error: logsError } = await supabase
      .from("audit_logs")
      .select("*")
      .eq("entity_id", id)
      .order("created_at", { ascending: false });
    
    if (logsError) {
      console.error("Error fetching audit logs:", logsError);
      return;
    }

    if (!logsData || logsData.length === 0) {
      setAuditLogs([]);
      return;
    }

    // Fetch user names for logs
    const userIds = logsData
      .filter(l => l.user_id)
      .map(l => l.user_id);

    let usersMap: Record<string, string> = {};
    
    if (userIds.length > 0) {
      const { data: usersData } = await supabase
        .from("profiles")
        .select("id, full_name")
        .in("id", userIds);
      
      if (usersData) {
        usersMap = usersData.reduce((acc, u) => {
          acc[u.id] = u.full_name;
          return acc;
        }, {} as Record<string, string>);
      }
    }

    const enrichedLogs = logsData.map(l => ({
      ...l,
      userName: l.user_id ? usersMap[l.user_id] : undefined,
    }));

    setAuditLogs(enrichedLogs);
  };

  const handleApproval = async () => {
    setIsSubmitting(true);
    
    try {
      // Update approver status
      await supabase
        .from("change_request_approvers")
        .update({
          status: approvalAction === "aprobar" ? "aprobada" : "rechazada",
          comment: approvalComment || null,
          responded_at: new Date().toISOString(),
        })
        .eq("change_request_id", id)
        .eq("user_id", user?.id);

      // Log audit
      await supabase.from("audit_logs").insert({
        user_id: user?.id,
        action: approvalAction === "aprobar" ? "aprobacion" : "rechazo",
        entity_type: "change_request",
        entity_id: id,
        details: { comment: approvalComment },
      });

      // Check if all approvers have approved
      const { data: allApprovers } = await supabase
        .from("change_request_approvers")
        .select("status")
        .eq("change_request_id", id);

      if (allApprovers) {
        const allApproved = allApprovers.every(a => a.status === "aprobada");
        const anyRejected = allApprovers.some(a => a.status === "rechazada");

        if (anyRejected) {
          await supabase
            .from("change_requests")
            .update({ status: "rechazada" })
            .eq("id", id);
        } else if (allApproved) {
          await supabase
            .from("change_requests")
            .update({ status: "aprobada" })
            .eq("id", id);
          
          // Check if this is a production environment
          const isProductionEnv = request?.environment?.toLowerCase().includes('producción') || 
                                   request?.environment?.toLowerCase().includes('produccion');
          
          // Send ClickUp notification for approved production request ONLY if ticket system is ClickUp
          if (isProductionEnv && request?.external_ticket_system === "ClickUp") {
            try {
              console.log(`[RequestDetail] Sending ClickUp notification for approved request ${id}`);
              const { data: clickupResult, error: clickupError } = await supabase.functions.invoke('notify-clickup', {
                body: { changeRequestId: id, tipoEvento: 'aprobada' },
              });
              
              if (clickupError) {
                console.error("[RequestDetail] ClickUp notification error:", clickupError);
              } else {
                console.log("[RequestDetail] ClickUp notification sent:", clickupResult);
              }
            } catch (clickupErr) {
              console.error("[RequestDetail] Failed to send ClickUp notification:", clickupErr);
            }
          }
          
          // Call Dataproc hook for DATAPROC type requests
          if (request?.tipo_solicitud === "DATAPROC" && request?.dataproc_payload) {
            try {
              console.log(`[RequestDetail] Triggering Dataproc hook for approved request ${id}`);
              const { data: dataprocResult, error: dataprocError } = await supabase.functions.invoke('dataproc-hook', {
                body: { 
                  request_id: id,
                  tipo_solicitud: "DATAPROC",
                  dataproc_payload: request.dataproc_payload,
                },
              });
              
              if (dataprocError) {
                console.error("[RequestDetail] Dataproc hook error:", dataprocError);
                toast.error("Error al invocar Dataproc hook", { description: dataprocError.message });
              } else {
                console.log("[RequestDetail] Dataproc hook triggered:", dataprocResult);
                toast.success("Hook Dataproc invocado correctamente");
              }
            } catch (dataprocErr: any) {
              console.error("[RequestDetail] Failed to trigger Dataproc hook:", dataprocErr);
            }
          }
          
          // Jenkins ahora usa modelo de polling - no se llama directamente desde Lovable
          // Jenkins consultará /functions/v1/jenkins-api/next cada 2 minutos
          console.log(`[RequestDetail] Request ${id} approved. Jenkins will pick it up via polling.`);
        }
      }

      toast.success(
        approvalAction === "aprobar" 
          ? "Solicitud aprobada" 
          : "Solicitud rechazada"
      );
      
      setShowApprovalDialog(false);
      fetchAllData();

    } catch (error: any) {
      toast.error("Error al procesar", { description: error.message });
    } finally {
      setIsSubmitting(false);
    }
  };

  // Resend email notifications to approvers
  const handleResendEmails = async () => {
    if (!id) return;
    setIsResendingEmail(true);
    
    try {
      const { data, error } = await supabase.functions.invoke('notify-approvers', {
        body: { changeRequestId: id, isResend: true },
      });
      
      if (error) {
        console.error("[RequestDetail] Resend emails error:", error);
        toast.error("No se pudieron reenviar los correos. Revisa el detalle de notificaciones para más información.");
      } else {
        console.log("[RequestDetail] Emails resent successfully:", data);
        toast.success("Correos reenviados a los aprobadores.");
        fetchAllData(); // Refresh to show updated notification status
      }
    } catch (err: any) {
      console.error("[RequestDetail] Failed to resend emails:", err);
      toast.error("No se pudieron reenviar los correos. Revisa el detalle de notificaciones para más información.");
    } finally {
      setIsResendingEmail(false);
    }
  };

  // Resend ClickUp notification (now uses API instead of email)
  const handleResendClickUp = async () => {
    if (!id) return;
    setIsResendingClickUp(true);
    
    try {
      const { data, error } = await supabase.functions.invoke('notify-clickup', {
        body: { changeRequestId: id, tipoEvento: 'nueva_solicitud', isResend: true },
      });
      
      if (error) {
        console.error("[RequestDetail] Resend ClickUp error:", error);
        const errorBody = error.message || '';
        if (errorBody.includes('clickup_api_token_not_configured')) {
          toast.error("No está configurado el token de API de ClickUp (CLICKUP_API_TOKEN).");
        } else if (errorBody.includes('clickup_list_id_not_configured')) {
          toast.error("No está configurado el ID de lista de ClickUp (CLICKUP_LIST_ID).");
        } else {
          toast.error("No se pudo crear el ticket en ClickUp. Revisa el detalle de notificaciones.");
        }
      } else if (data && !data.success) {
        console.error("[RequestDetail] ClickUp API failed:", data);
        toast.error(data.errorMessage || "No se pudo crear el ticket en ClickUp.");
        fetchAllData();
      } else {
        console.log("[RequestDetail] ClickUp task created:", data);
        toast.success("Ticket creado en ClickUp correctamente.");
        fetchAllData();
      }
    } catch (err: any) {
      console.error("[RequestDetail] Failed to create ClickUp task:", err);
      toast.error("No se pudo crear el ticket en ClickUp. Revisa el detalle de notificaciones.");
    } finally {
      setIsResendingClickUp(false);
    }
  };

  // Resend all notifications
  const handleResendAll = async () => {
    await Promise.all([
      handleResendEmails(),
      request?.external_ticket_system === 'ClickUp' ? handleResendClickUp() : Promise.resolve(),
    ]);
  };

  const getTicketLink = () => {
    if (!request?.external_ticket_id) return null;
    if (request.external_ticket_system === "ClickUp") {
      // Support both ticket IDs and full URLs
      const ticketId = request.external_ticket_id;
      if (ticketId.startsWith("http")) {
        return ticketId;
      }
      return `https://app.clickup.com/t/${ticketId}`;
    }
    if (request.external_ticket_system === "Jira" && request.external_ticket_id.includes("-")) {
      // Jira tickets typically have format PROJECT-123, but we don't know the base URL
      return null;
    }
    if (request.external_ticket_system === "GitHub Issues" && request.external_ticket_id.startsWith("http")) {
      return request.external_ticket_id;
    }
    return null;
  };

  // Notification status helper
  const NotificationStatus = ({ 
    sent, 
    sentAt, 
    error, 
    label, 
    icon: Icon,
    taskId,
    taskUrl
  }: { 
    sent: boolean; 
    sentAt: string | null; 
    error: string | null; 
    label: string;
    icon: any;
    taskId?: string | null;
    taskUrl?: string | null;
  }) => {
    const hasError = error && error.length > 0;
    const hasAttempted = sentAt !== null;
    
    // Truncate error message if too long
    const truncateError = (errorText: string, maxLength: number = 200) => {
      if (errorText.length <= maxLength) return errorText;
      return errorText.substring(0, maxLength) + "…";
    };

    // Parse error to show friendly message
    const formatError = (errorText: string) => {
      try {
        const parsed = JSON.parse(errorText);
        if (parsed.statusCode && parsed.message) {
          return `HTTP ${parsed.statusCode} – ${parsed.message}`;
        }
        return truncateError(errorText);
      } catch {
        return truncateError(errorText);
      }
    };

    // Determine status
    const getStatus = () => {
      if (sent) return { icon: CheckCircle2, text: "Enviado correctamente", className: "text-success" };
      if (hasError) return { icon: AlertCircle, text: "Error al enviar", className: "text-destructive" };
      if (hasAttempted) return { icon: XCircle, text: "Falló el envío", className: "text-destructive" };
      return { icon: XCircle, text: "Aún no se ha enviado", className: "text-muted-foreground" };
    };

    const status = getStatus();
    const StatusIconComponent = status.icon;
    
    // Build ClickUp task URL if we have taskId but no direct URL
    const clickupUrl = taskUrl || (taskId ? `https://app.clickup.com/t/${taskId}` : null);
    
    return (
      <div className="py-3 border-b last:border-b-0">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Icon className="h-4 w-4 text-muted-foreground" />
            <span className="text-sm font-medium">{label}</span>
          </div>
          <div className="flex items-center gap-2">
            <StatusIconComponent className={`h-4 w-4 ${status.className}`} />
            <span className={`text-sm ${status.className}`}>{status.text}</span>
          </div>
        </div>
        {/* Show last attempt timestamp */}
        {sentAt && (
          <div className="mt-1 ml-6 text-xs text-muted-foreground">
            Último intento: {format(new Date(sentAt), "dd/MM/yyyy HH:mm:ss")}
          </div>
        )}
        {/* Show ClickUp task link if available */}
        {sent && taskId && clickupUrl && (
          <div className="mt-1 ml-6 text-xs">
            <a 
              href={clickupUrl} 
              target="_blank" 
              rel="noopener noreferrer"
              className="text-primary hover:underline inline-flex items-center gap-1"
            >
              Ver tarea en ClickUp (ID: {taskId})
              <ExternalLink className="h-3 w-3" />
            </a>
          </div>
        )}
        {/* Show error details */}
        {hasError && (
          <div className="mt-2 ml-6 text-xs text-destructive bg-destructive/10 p-2 rounded">
            <span className="font-medium">Detalle: </span>
            {formatError(error)}
          </div>
        )}
      </div>
    );
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="text-center py-12">
        <AlertCircle className="h-12 w-12 mx-auto mb-4 text-destructive" />
        <p className="text-destructive mb-4">{loadError}</p>
        <Button variant="outline" onClick={() => navigate(-1)}>
          Volver
        </Button>
      </div>
    );
  }

  if (!request) {
    return (
      <div className="text-center py-12">
        <FileText className="h-12 w-12 mx-auto mb-4 text-muted-foreground" />
        <p className="text-muted-foreground">Solicitud no encontrada</p>
        <Button variant="outline" className="mt-4" onClick={() => navigate(-1)}>
          Volver
        </Button>
      </div>
    );
  }

  const status = statusConfig[request.status] || statusConfig.borrador;
  const StatusIcon = status.icon;
  const ticketLink = getTicketLink();

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex items-center gap-4">
        <Button variant="ghost" size="icon" onClick={() => navigate(-1)}>
          <ArrowLeft className="h-4 w-4" />
        </Button>
          <div className="flex-1">
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-bold text-foreground">
              Solicitud #{request.request_number}
            </h1>
            <Badge className={`${status.color} text-white gap-1`}>
              <StatusIcon className="h-3 w-3" />
              {status.label}
            </Badge>
            {request.is_fast_track && (
              <Badge variant="outline" className="text-warning border-warning gap-1">
                <Zap className="h-3 w-3" />
                FAST TRACK
              </Badge>
            )}
          </div>
          <p className="text-muted-foreground">{request.summary}</p>
        </div>
        
        {canApprove && request.status === "en_aprobacion" && (
          <div className="flex gap-2">
            <Button 
              variant="outline"
              onClick={() => {
                setApprovalAction("rechazar");
                setShowApprovalDialog(true);
              }}
            >
              <XCircle className="mr-2 h-4 w-4" />
              Rechazar
            </Button>
            <Button 
              onClick={() => {
                setApprovalAction("aprobar");
                setShowApprovalDialog(true);
              }}
              className="gradient-primary"
            >
              <CheckCircle2 className="mr-2 h-4 w-4" />
              Aprobar
            </Button>
          </div>
        )}

        {/* Request PROD Approval Button (for drafts with complete evidence) */}
        {canRequestProdApproval && (
          <Button 
            onClick={handleRequestProdApproval}
            disabled={isRequestingApproval}
            className="gradient-primary"
          >
            {isRequestingApproval ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <ShieldCheck className="mr-2 h-4 w-4" />
            )}
            Solicitar Aprobación PROD
          </Button>
        )}

        {/* Retry Button for failed deployments */}
        {canRetryDeployment && (
          <Button 
            variant="outline" 
            onClick={() => setShowRetryDialog(true)}
            className="border-warning text-warning hover:bg-warning/10"
          >
            <RefreshCcw className="mr-2 h-4 w-4" />
            Reintentar Ejecución
          </Button>
        )}
      </div>

      <Tabs defaultValue="progress">
        <TabsList className="flex-wrap">
          <TabsTrigger value="progress">
            <Flag className="h-4 w-4 mr-1" />
            Progreso
          </TabsTrigger>
          <TabsTrigger value="details">Detalles</TabsTrigger>
          <TabsTrigger value="approvers">Aprobadores ({approvers.length})</TabsTrigger>
          <TabsTrigger value="evidence">
            <FileText className="h-4 w-4 mr-1" />
            Evidencias
          </TabsTrigger>
          <TabsTrigger value="notifications">Notificaciones</TabsTrigger>
          {/* Show Dataproc tab for DATAPROC requests, Jenkins for others */}
          {request.tipo_solicitud === "DATAPROC" ? (
            <TabsTrigger value="dataproc">
              <Server className="h-4 w-4 mr-1" />
              Dataproc
            </TabsTrigger>
          ) : (
            <TabsTrigger value="jenkins">
              <Server className="h-4 w-4 mr-1" />
              Jenkins
            </TabsTrigger>
          )}
          <TabsTrigger value="history">Histórico</TabsTrigger>
        </TabsList>

        <TabsContent value="progress" className="mt-6">
          <RequestProgressDashboard request={request} approvers={approvers} />
        </TabsContent>

        <TabsContent value="details" className="space-y-6 mt-6">
          {/* Dataproc Info - Only shown for DATAPROC type */}
          {request.tipo_solicitud === "DATAPROC" && request.dataproc_payload && (
            <DataprocInfoCard payload={request.dataproc_payload as DataprocPayload} />
          )}

          {/* General Info */}
          <Card className="shadow-card">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <FileText className="h-5 w-5" />
                Datos Generales
              </CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <dt className="text-sm text-muted-foreground">Proyecto</dt>
                  <dd className="font-medium">{project?.name || "—"} ({project?.code || "—"})</dd>
                </div>
                <div>
                  <dt className="text-sm text-muted-foreground">Entorno</dt>
                  <dd className="font-medium">{request.environment}</dd>
                </div>
                <div>
                  <dt className="text-sm text-muted-foreground">Versión / Tag</dt>
                  <dd className="font-mono font-medium">{request.version_tag}</dd>
                </div>
                <div>
                  <dt className="text-sm text-muted-foreground">Fecha Objetivo</dt>
                  <dd className="font-medium">
                    {format(new Date(request.target_date), "dd MMMM yyyy", { locale: es })}
                  </dd>
                </div>
                <div>
                  <dt className="text-sm text-muted-foreground">Solicitante</dt>
                  <dd className="font-medium">{requester?.full_name || "—"}</dd>
                </div>
                {(request.namespace_selected || request.namespaces) && (
                  <div className="md:col-span-2">
                    <dt className="text-sm text-muted-foreground">Namespace Afectado</dt>
                    <dd className="font-medium font-mono">{request.namespace_selected || request.namespaces}</dd>
                  </div>
                )}
                {request.endpoints_affected && (
                  <div className="md:col-span-2">
                    <dt className="text-sm text-muted-foreground">Endpoints Afectados</dt>
                    <dd className="font-mono text-sm whitespace-pre-wrap">{request.endpoints_affected}</dd>
                  </div>
                )}
                {request.deploy_changes && (
                  <div className="md:col-span-2">
                    <dt className="text-sm text-muted-foreground">Cambios en Deploy/Values</dt>
                    <dd className="text-sm whitespace-pre-wrap bg-muted p-2 rounded">{request.deploy_changes}</dd>
                  </div>
                )}
                <div>
                  <dt className="text-sm text-muted-foreground">Ticket Externo</dt>
                  <dd className="font-medium">
                    {ticketLink ? (
                      <a 
                        href={ticketLink} 
                        target="_blank" 
                        rel="noopener noreferrer"
                        className="text-primary hover:underline inline-flex items-center gap-1"
                      >
                        {request.external_ticket_id}
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    ) : (
                      request.external_ticket_id || "—"
                    )}
                  </dd>
                </div>
              </dl>
            </CardContent>
          </Card>

          {/* Fast Track Info */}
          {request.is_fast_track && (
            <Card className="shadow-card border-warning/50">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-warning">
                  <Zap className="h-5 w-5" />
                  Información Fast Track
                </CardTitle>
                <CardDescription>
                  Esta solicitud fue enviada usando el modo de despliegue rápido
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="bg-warning/10 border border-warning/30 rounded-lg p-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <dt className="text-sm text-muted-foreground">Tipo de motivo</dt>
                      <dd className="font-medium capitalize">
                        {request.fast_track_type?.replace(/_/g, ' ') || '—'}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-sm text-muted-foreground">Confirmación</dt>
                      <dd>
                        <Badge variant={request.fast_track_confirmed ? "default" : "destructive"}>
                          {request.fast_track_confirmed ? "Responsabilidad aceptada" : "No confirmado"}
                        </Badge>
                      </dd>
                    </div>
                  </div>
                  {request.fast_track_reason && (
                    <div className="mt-4">
                      <dt className="text-sm text-muted-foreground mb-1">Motivo detallado</dt>
                      <dd className="text-sm bg-background p-3 rounded-lg">
                        {request.fast_track_reason}
                      </dd>
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          )}

          {/* Technical Details */}
          <Card className="shadow-card">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <GitBranch className="h-5 w-5" />
                Detalle Técnico
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {request.git_repo_url && (
                <div>
                  <dt className="text-sm text-muted-foreground">Repositorio</dt>
                  <dd className="font-mono text-sm">{request.git_repo_url}</dd>
                </div>
              )}
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <dt className="text-sm text-muted-foreground">Rama Origen</dt>
                  <dd className="font-mono">{request.branch_source || "—"}</dd>
                </div>
                <div>
                  <dt className="text-sm text-muted-foreground">Rama Destino</dt>
                  <dd className="font-mono">{request.branch_target || "—"}</dd>
                </div>
              </div>
              {request.description && (
                <div>
                  <dt className="text-sm text-muted-foreground mb-1">Descripción</dt>
                  <dd className="text-sm whitespace-pre-wrap bg-muted p-3 rounded-lg">
                    {request.description}
                  </dd>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Risk Management */}
          <Card className="shadow-card">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <AlertTriangle className="h-5 w-5" />
                Gestión de Riesgos
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-6">
              {/* Risks Section */}
              <div>
                <dt className="text-sm text-muted-foreground mb-2 font-medium">Riesgos y Consideraciones</dt>
                {request.risks_selected && request.risks_selected.length > 0 ? (
                  <div className="space-y-2">
                    <ul className="space-y-1">
                      {(request.risks_selected as string[]).filter(r => r !== "Otro").map((risk, index) => (
                        <li key={index} className="flex items-start gap-2 text-sm">
                          <span className="text-primary mt-1">•</span>
                          <span>{risk}</span>
                        </li>
                      ))}
                    </ul>
                    {request.risks_other && (
                      <div className="mt-2 p-3 bg-muted rounded-lg">
                        <p className="text-xs text-muted-foreground mb-1">Otro riesgo:</p>
                        <p className="text-sm">{request.risks_other}</p>
                      </div>
                    )}
                  </div>
                ) : request.risks_considerations ? (
                  <div>
                    <div className="text-sm whitespace-pre-wrap bg-muted p-3 rounded-lg">
                      {request.risks_considerations}
                    </div>
                    <p className="text-xs text-muted-foreground mt-2 italic">
                      (Riesgos registrados en versión anterior del formulario)
                    </p>
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground">No se han identificado riesgos</p>
                )}
              </div>
              
              {/* Rollback Section */}
              <div>
                <dt className="text-sm text-muted-foreground mb-2 font-medium">Plan de Rollback</dt>
                {request.rollback_strategies && request.rollback_strategies.length > 0 ? (
                  <div className="space-y-2">
                    <ul className="space-y-1">
                      {(request.rollback_strategies as string[]).filter(r => r !== "Otro").map((strategy, index) => (
                        <li key={index} className="flex items-start gap-2 text-sm">
                          <span className="text-primary mt-1">•</span>
                          <span>{strategy}</span>
                        </li>
                      ))}
                    </ul>
                    {request.rollback_other && (
                      <div className="mt-2 p-3 bg-muted rounded-lg">
                        <p className="text-xs text-muted-foreground mb-1">Otro plan de rollback:</p>
                        <p className="text-sm">{request.rollback_other}</p>
                      </div>
                    )}
                    {request.rollback_details && (
                      <div className="mt-3 p-3 bg-muted rounded-lg border-l-2 border-primary">
                        <p className="text-xs text-muted-foreground mb-1 font-medium">Detalle del plan:</p>
                        <p className="text-sm whitespace-pre-wrap">{request.rollback_details}</p>
                      </div>
                    )}
                  </div>
                ) : request.rollback_plan ? (
                  <div>
                    <div className="text-sm whitespace-pre-wrap bg-muted p-3 rounded-lg">
                      {request.rollback_plan}
                    </div>
                    <p className="text-xs text-muted-foreground mt-2 italic">
                      (Plan de rollback registrado en versión anterior del formulario)
                    </p>
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground">No especificado</p>
                )}
              </div>

              {/* QA Status */}
              <div className="flex items-center gap-4 pt-2 border-t">
                <Badge variant={request.qa_approved ? "default" : "secondary"}>
                  {request.qa_approved ? "QA Aprobado" : "QA Pendiente"}
                </Badge>
                {request.qa_approved && request.qa_approved_by && (
                  <span className="text-sm text-muted-foreground">
                    por {request.qa_approved_by}
                    {request.qa_approved_date && ` el ${format(new Date(request.qa_approved_date), "dd/MM/yyyy")}`}
                  </span>
                )}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="approvers" className="mt-6">
          <Card className="shadow-card">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Users className="h-5 w-5" />
                Aprobadores
              </CardTitle>
              <CardDescription>
                Estado de las aprobaciones requeridas
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Aprobador</TableHead>
                    <TableHead>Estado</TableHead>
                    <TableHead>Comentario</TableHead>
                    <TableHead>Fecha</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {approvers.map((approver) => (
                    <TableRow key={approver.id}>
                      <TableCell>
                        {approver.user?.full_name || approver.external_email}
                        {approver.external_email && !approver.user && (
                          <span className="text-xs text-muted-foreground ml-1">(externo)</span>
                        )}
                      </TableCell>
                      <TableCell>
                        <Badge variant={approvalStatusConfig[approver.status]?.variant}>
                          {approvalStatusConfig[approver.status]?.label}
                        </Badge>
                      </TableCell>
                      <TableCell className="max-w-xs truncate">
                        {approver.comment || "—"}
                      </TableCell>
                      <TableCell>
                        {approver.responded_at 
                          ? format(new Date(approver.responded_at), "dd/MM/yyyy HH:mm")
                          : "—"}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="evidence" className="mt-6">
          <EvidencePanel changeId={id!} requesterId={request.requester_id} />
        </TabsContent>

        <TabsContent value="notifications" className="mt-6">
          <Card className="shadow-card">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Mail className="h-5 w-5" />
                Estado de Notificaciones
              </CardTitle>
              <CardDescription>
                Seguimiento del envío de notificaciones automáticas
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-1">
                <NotificationStatus
                  sent={request.email_notifications_sent}
                  sentAt={request.email_notifications_at}
                  error={request.email_notifications_error}
                  label="Correo a aprobadores"
                  icon={Mail}
                />
                <NotificationStatus
                  sent={request.teams_notification_sent}
                  sentAt={request.teams_notification_at}
                  error={request.teams_notification_error}
                  label="Notificación Teams"
                  icon={MessageSquare}
                />
                <NotificationStatus
                  sent={request.clickup_notification_sent}
                  sentAt={request.clickup_notification_at}
                  error={request.clickup_notification_error}
                  label="Ticket ClickUp"
                  icon={ListTodo}
                  taskId={request.clickup_task_id}
                />
              </div>
              
              {/* Summary */}
              <div className="mt-4 pt-4 border-t">
                <p className="text-sm text-muted-foreground">
                  {request.email_notifications_sent && request.teams_notification_sent && request.clickup_notification_sent
                    ? "✅ Todas las notificaciones fueron enviadas correctamente."
                    : request.email_notifications_sent || request.teams_notification_sent || request.clickup_notification_sent
                    ? "⚠️ Algunas notificaciones no fueron enviadas. Revisa los detalles arriba."
                    : "ℹ️ Las notificaciones se envían cuando la solicitud pasa a estado 'En Aprobación' para entornos de producción."}
                </p>
              </div>

              {/* Resend Buttons */}
              {canResendNotifications && (
                <div className="mt-6 pt-4 border-t">
                  <p className="text-sm font-medium mb-3">Reenviar notificaciones</p>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={handleResendEmails}
                      disabled={isResendingEmail}
                    >
                      {isResendingEmail ? (
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      ) : (
                        <Send className="mr-2 h-4 w-4" />
                      )}
                      Reenviar correos a aprobadores
                    </Button>
                    
                    {request.external_ticket_system === 'ClickUp' && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={handleResendClickUp}
                        disabled={isResendingClickUp}
                      >
                        {isResendingClickUp ? (
                          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        ) : (
                          <Send className="mr-2 h-4 w-4" />
                        )}
                        Reenviar notificación a ClickUp
                      </Button>
                    )}
                    
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={handleResendAll}
                      disabled={isResendingEmail || isResendingClickUp}
                    >
                      {(isResendingEmail || isResendingClickUp) ? (
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      ) : (
                        <RefreshCw className="mr-2 h-4 w-4" />
                      )}
                      Reenviar todo
                    </Button>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Dataproc Tab - Only for DATAPROC requests */}
        {request.tipo_solicitud === "DATAPROC" && request.dataproc_payload && (
          <TabsContent value="dataproc" className="mt-6">
            <DataprocStatusSection
              requestNumber={request.request_number}
              environment={request.environment}
              requestStatus={request.status}
              payload={request.dataproc_payload as DataprocPayload & { 
                dataproc_status?: any;
                ventana_real?: any;
              }}
            />
          </TabsContent>
        )}

        {/* Jenkins Tab - Only for non-DATAPROC requests */}
        {request.tipo_solicitud !== "DATAPROC" && (
          <TabsContent value="jenkins" className="mt-6">
            <JenkinsDeploymentSection
              changeRequestId={id!}
              requestNumber={request.request_number}
              projectCode={project?.code || null}
              environment={request.environment}
              requestStatus={request.status}
              versionTag={request.version_tag}
              scheduledAt={request.scheduled_at}
              jenkinsStatus={request.jenkins_status}
              jenkinsJob={request.jenkins_job}
              jenkinsBuild={request.jenkins_build}
              jenkinsUrl={request.jenkins_url}
              jenkinsMessage={request.jenkins_message}
              jenkinsUpdatedAt={request.jenkins_updated_at}
              isFastTrack={request.is_fast_track}
              approversCount={approvers.length}
            />
          </TabsContent>
        )}

        <TabsContent value="history" className="mt-6">
          <Card className="shadow-card">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <History className="h-5 w-5" />
                Historial de Auditoría
              </CardTitle>
            </CardHeader>
            <CardContent>
              {auditLogs.length === 0 ? (
                <p className="text-center text-muted-foreground py-8">
                  No hay registros de auditoría
                </p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Fecha</TableHead>
                      <TableHead>Usuario</TableHead>
                      <TableHead>Acción</TableHead>
                      <TableHead>Detalles</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {auditLogs.map((log) => (
                      <TableRow key={log.id}>
                        <TableCell>
                          {format(new Date(log.created_at), "dd/MM/yyyy HH:mm")}
                        </TableCell>
                        <TableCell>{log.userName || "Sistema"}</TableCell>
                        <TableCell className="capitalize">{log.action.replace(/_/g, " ")}</TableCell>
                        <TableCell className="text-sm text-muted-foreground">
                          {log.details?.comment || "—"}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Approval Dialog */}
      <Dialog open={showApprovalDialog} onOpenChange={setShowApprovalDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {approvalAction === "aprobar" ? "Aprobar Solicitud" : "Rechazar Solicitud"}
            </DialogTitle>
            <DialogDescription>
              {approvalAction === "aprobar" 
                ? "Confirma que apruebas esta solicitud de cambio"
                : "Indica el motivo del rechazo"}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Textarea
                placeholder={approvalAction === "aprobar" ? "Comentario (opcional)" : "Motivo del rechazo"}
                value={approvalComment}
                onChange={(e) => setApprovalComment(e.target.value)}
                rows={3}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowApprovalDialog(false)}>
              Cancelar
            </Button>
            <Button 
              onClick={handleApproval}
              disabled={isSubmitting}
              variant={approvalAction === "aprobar" ? "default" : "destructive"}
            >
              {isSubmitting ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : approvalAction === "aprobar" ? (
                <CheckCircle2 className="mr-2 h-4 w-4" />
              ) : (
                <XCircle className="mr-2 h-4 w-4" />
              )}
              {approvalAction === "aprobar" ? "Aprobar" : "Rechazar"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Retry Dialog */}
      <Dialog open={showRetryDialog} onOpenChange={setShowRetryDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reintentar Ejecución</DialogTitle>
            <DialogDescription>
              ¿Está seguro que desea reintentar la ejecución de esta solicitud? 
              La solicitud volverá a estado "Aprobada" y Jenkins la ejecutará nuevamente.
            </DialogDescription>
          </DialogHeader>
          <div className="py-4 space-y-4">
            <div className="p-3 bg-muted rounded-md">
              <p className="text-sm">
                <strong>Solicitud:</strong> #{request?.request_number}
              </p>
              <p className="text-sm">
                <strong>Versión:</strong> {request?.version_tag}
              </p>
              <p className="text-sm">
                <strong>Entorno:</strong> {request?.environment}
              </p>
            </div>
            <Textarea
              placeholder="Motivo del reintento (opcional)"
              value={retryReason}
              onChange={(e) => setRetryReason(e.target.value)}
              rows={2}
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => { setShowRetryDialog(false); setRetryReason(""); }}>
              Cancelar
            </Button>
            <Button
              onClick={handleRetryDeployment}
              disabled={isRetrying}
              className="bg-warning text-warning-foreground hover:bg-warning/90"
            >
              {isRetrying ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <>
                  <RefreshCcw className="h-4 w-4 mr-2" />
                  Confirmar Reintento
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Evidence Block Dialog */}
      <Dialog open={showEvidenceBlockDialog} onOpenChange={setShowEvidenceBlockDialog}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-orange-600">
              <AlertCircle className="h-5 w-5" />
              Evidencias Incompletas
            </DialogTitle>
            <DialogDescription>
              No puedes solicitar aprobación de producción hasta completar todas las evidencias obligatorias.
            </DialogDescription>
          </DialogHeader>
          <div className="py-4">
            <EvidenceChecklist evidenceStatus={evidenceStatus} />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowEvidenceBlockDialog(false)}>
              Cerrar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

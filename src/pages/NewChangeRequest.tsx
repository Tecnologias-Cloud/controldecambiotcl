import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { 
  Save, 
  Send, 
  Loader2, 
  Info, 
  GitBranch, 
  AlertTriangle,
  Users,
  Plus,
  X,
  Zap,
  GitCommit,
  RefreshCw,
  Calendar,
  Clock,
  Server
} from "lucide-react";
import DataprocFields, { buildDataprocPayload, DataprocOperationType, DataprocStartMode, DataprocPayload } from "@/components/dataproc/DataprocFields";
import { format } from "date-fns";
import { Calendar as CalendarComponent } from "@/components/ui/calendar";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { RiskCheckboxList, RISK_OPTIONS, ROLLBACK_OPTIONS } from "@/components/RiskManagement/RiskCheckboxList";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";

// Environment groups
const ENVIRONMENT_GROUPS = {
  QA: ["QA Chile", "QA España"],
  Producción: ["Producción Chile", "Producción España"],
};

const ALL_ENVIRONMENTS = [...ENVIRONMENT_GROUPS.QA, ...ENVIRONMENT_GROUPS.Producción];

// Helper to check if environment is QA
const isQAEnvironment = (env: string) => ENVIRONMENT_GROUPS.QA.includes(env);
const isProductionEnvironment = (env: string) => ENVIRONMENT_GROUPS.Producción.includes(env);

const changeRequestSchema = z.object({
  projectId: z.string().min(1, "Seleccione un proyecto"),
  environment: z.string().min(1, "Seleccione un entorno"),
  versionTag: z.string().min(1, "La versión es requerida").max(50),
  externalTicketSystem: z.string().optional(),
  externalTicketId: z.string().optional(),
  targetDate: z.string().optional(), // Now optional - defaults to today
  branchSource: z.string().optional(),
  branchTarget: z.string().optional(),
  summary: z.string().min(5, "El resumen debe tener al menos 5 caracteres").max(200),
  description: z.string().optional(),
  // Namespace
  namespaceSelected: z.string().optional(),
  namespaceManual: z.string().optional(),
  // New technical fields
  endpointsAffected: z.string().optional(),
  deployChanges: z.string().optional(),
  // Structured risks fields
  risksSelected: z.array(z.string()).default([]),
  risksOther: z.string().optional(),
  // Structured rollback fields
  rollbackStrategies: z.array(z.string()).default([]),
  rollbackOther: z.string().optional(),
  rollbackDetails: z.string().optional(),
  // QA fields
  qaApproved: z.boolean().default(false),
  qaApprovedBy: z.string().optional(),
  qaApprovedDate: z.string().optional(),
  // Legacy namespaces field (kept for compatibility)
  namespaces: z.string().optional(),
  // Fast Track fields
  isFastTrack: z.boolean().default(false),
  fastTrackReason: z.string().optional(),
  fastTrackType: z.string().optional(),
  fastTrackConfirmed: z.boolean().default(false),
  // Production scheduling fields
  scheduledDate: z.date().optional(),
  scheduledTime: z.string().optional(),
});

type ChangeRequestFormData = z.infer<typeof changeRequestSchema>;

interface Project {
  id: string;
  name: string;
  code: string;
  git_repo_url: string | null;
  default_branch_qa: string | null;
  default_branch_prod: string | null;
  default_environment: string | null;
}

interface Approver {
  userId?: string;
  email?: string;
  name: string;
  isExternal: boolean;
}

interface AvailableApprover {
  id: string;
  full_name: string;
  can_be_approver: boolean;
}

interface GitLabCommit {
  hash: string;
  message: string;
  author: string;
  date: string;
}

interface GitLabInfo {
  success: boolean;
  latest_qa_tag: string | null;
  latest_prod_tag: string | null;
  commits: GitLabCommit[];
  changelog: string;
  tags_available: string[];
  error?: string;
}

interface QAVersion {
  id: number;
  tag: string;
  source: string;
  detected_at: string;
}

interface NamespaceOption {
  id: string;
  namespace: string;
}

const ticketSystems = [
  { value: "ClickUp", label: "ClickUp" },
  { value: "Jira", label: "Jira" },
  { value: "GitHub Issues", label: "GitHub Issues" },
  { value: "Otro", label: "Otro" },
];

const fastTrackTypes = [
  { value: "urgencia_operativa", label: "Urgencia operativa" },
  { value: "ventana_controlada", label: "Ventana controlada con cliente" },
  { value: "hotfix_critico", label: "Hotfix crítico" },
  { value: "rollback_emergencia", label: "Rollback de emergencia" },
  { value: "otro", label: "Otro motivo" },
];

export default function NewChangeRequest() {
  const navigate = useNavigate();
  const { user, isAdmin, isGestor } = useAuth();
  const [projects, setProjects] = useState<Project[]>([]);
  const [availableApprovers, setAvailableApprovers] = useState<AvailableApprover[]>([]);
  const [selectedProject, setSelectedProject] = useState<Project | null>(null);
  const [approvers, setApprovers] = useState<Approver[]>([]);
  const [externalEmail, setExternalEmail] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  
  // Namespace state
  const [availableNamespaces, setAvailableNamespaces] = useState<NamespaceOption[]>([]);
  const [showManualNamespace, setShowManualNamespace] = useState(false);
  
  // GitLab state
  const [isLoadingGitLab, setIsLoadingGitLab] = useState(false);
  const [gitLabInfo, setGitLabInfo] = useState<GitLabInfo | null>(null);

  // QA Versions state
  const [qaVersions, setQaVersions] = useState<QAVersion[]>([]);
  const [isLoadingVersions, setIsLoadingVersions] = useState(false);

  // Request type state (CAMBIO or DATAPROC)
  const [tipoSolicitud, setTipoSolicitud] = useState<"CAMBIO" | "DATAPROC">("CAMBIO");
  
  // Dataproc state
  const [dataprocCluster, setDataprocCluster] = useState("");
  const [dataprocOperation, setDataprocOperation] = useState<DataprocOperationType>("start_with_autostop");
  const [dataprocStartMode, setDataprocStartMode] = useState<DataprocStartMode>("inmediato");
  const [dataprocStartDateTime, setDataprocStartDateTime] = useState("");
  const [dataprocEndDateTime, setDataprocEndDateTime] = useState("");

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    formState: { errors },
  } = useForm<ChangeRequestFormData>({
    resolver: zodResolver(changeRequestSchema),
    defaultValues: {
      qaApproved: false,
      isFastTrack: false,
      fastTrackConfirmed: false,
      externalTicketSystem: "ClickUp",
      risksSelected: [],
      rollbackStrategies: [],
    },
  });

  const qaApproved = watch("qaApproved");
  const isFastTrack = watch("isFastTrack");
  const fastTrackConfirmed = watch("fastTrackConfirmed");
  const externalTicketSystem = watch("externalTicketSystem");
  const selectedEnvironment = watch("environment");
  const namespaceSelected = watch("namespaceSelected");
  const scheduledDate = watch("scheduledDate");
  const scheduledTime = watch("scheduledTime");

  // Derived state for QA/Production logic
  const isQA = isQAEnvironment(selectedEnvironment || "");
  const isProduction = isProductionEnvironment(selectedEnvironment || "");

  // Check if user can use fast track
  const canUseFastTrack = isAdmin || isGestor;

  // Helper to validate scheduled time when date is today
  const validateScheduledTime = (time: string, date: Date): boolean => {
    if (!time || !date) return true;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const selectedDateOnly = new Date(date);
    selectedDateOnly.setHours(0, 0, 0, 0);
    
    if (selectedDateOnly.getTime() !== today.getTime()) return true;
    
    const [hours, minutes] = time.split(':').map(Number);
    const now = new Date();
    const selectedTime = new Date();
    selectedTime.setHours(hours, minutes, 0, 0);
    
    return selectedTime >= now;
  };

  // Build scheduled_at ISO string from date and time
  const buildScheduledAt = (date: Date | undefined, time: string | undefined): string | null => {
    if (!date || !time) return null;
    
    const [hours, minutes] = time.split(':').map(Number);
    const scheduledDateTime = new Date(date);
    scheduledDateTime.setHours(hours, minutes, 0, 0);
    
    // Get timezone offset in format +/-HH:MM
    const offset = -scheduledDateTime.getTimezoneOffset();
    const offsetHours = Math.floor(Math.abs(offset) / 60);
    const offsetMinutes = Math.abs(offset) % 60;
    const offsetSign = offset >= 0 ? '+' : '-';
    const offsetString = `${offsetSign}${String(offsetHours).padStart(2, '0')}:${String(offsetMinutes).padStart(2, '0')}`;
    
    // Format: 2025-12-20T23:30:00-03:00
    const year = scheduledDateTime.getFullYear();
    const month = String(scheduledDateTime.getMonth() + 1).padStart(2, '0');
    const day = String(scheduledDateTime.getDate()).padStart(2, '0');
    const hour = String(hours).padStart(2, '0');
    const minute = String(minutes).padStart(2, '0');
    
    return `${year}-${month}-${day}T${hour}:${minute}:00${offsetString}`;
  };

  useEffect(() => {
    fetchProjects();
    fetchAvailableApprovers();
    fetchQaVersions();
    // Set default target date to today
    setValue("targetDate", format(new Date(), "yyyy-MM-dd"));
  }, []);

  // Fetch namespaces when project or environment changes
  useEffect(() => {
    if (selectedProject && selectedEnvironment) {
      fetchNamespaces(selectedProject.id, selectedEnvironment);
    } else {
      setAvailableNamespaces([]);
      setShowManualNamespace(false);
    }
  }, [selectedProject?.id, selectedEnvironment]);

  // Auto-select namespace if only one available
  useEffect(() => {
    if (availableNamespaces.length === 1) {
      setValue("namespaceSelected", availableNamespaces[0].namespace);
      setShowManualNamespace(false);
    } else if (availableNamespaces.length === 0 && selectedProject && selectedEnvironment) {
      // No configured namespaces, show manual input
      setShowManualNamespace(true);
    }
  }, [availableNamespaces, selectedProject, selectedEnvironment, setValue]);

  const fetchProjects = async () => {
    const { data } = await supabase
      .from("projects")
      .select("*")
      .eq("is_active", true);
    if (data) setProjects(data);
  };

  const fetchAvailableApprovers = async () => {
    const { data, error } = await supabase.rpc('get_available_approvers');
    if (error) {
      console.error('Error fetching approvers:', error);
      return;
    }
    if (data) setAvailableApprovers(data);
  };

  const fetchNamespaces = async (projectId: string, environment: string) => {
    const { data, error } = await supabase
      .from("project_environment_namespaces")
      .select("id, namespace")
      .eq("project_id", projectId)
      .eq("environment", environment);
    
    if (error) {
      console.error('Error fetching namespaces:', error);
      setAvailableNamespaces([]);
      return;
    }
    
    setAvailableNamespaces(data || []);
    setValue("namespaceSelected", "");
    setShowManualNamespace(false);
  };

  const fetchQaVersions = async () => {
    setIsLoadingVersions(true);
    const { data, error } = await supabase
      .from("qa_versions")
      .select("id, tag, source, detected_at")
      .eq("is_active", true)
      .order("detected_at", { ascending: false })
      .limit(50);
    
    if (error) {
      console.error('Error fetching QA versions:', error);
    } else {
      setQaVersions(data || []);
    }
    setIsLoadingVersions(false);
  };

  const handleProjectChange = (projectId: string) => {
    const project = projects.find(p => p.id === projectId);
    if (project) {
      setSelectedProject(project);
      setValue("projectId", projectId);
      setValue("branchSource", project.default_branch_qa || "qa");
      setValue("branchTarget", project.default_branch_prod || "main");
      // Reset environment and namespace when project changes
      setValue("environment", "");
      setValue("namespaceSelected", "");
      setValue("namespaceManual", "");
      setGitLabInfo(null);
    }
  };

  const handleEnvironmentChange = (env: string) => {
    setValue("environment", env);
    setValue("namespaceSelected", "");
    setValue("namespaceManual", "");
  };

  const handleNamespaceChange = (value: string) => {
    if (value === "_manual_") {
      setShowManualNamespace(true);
      setValue("namespaceSelected", "");
    } else {
      setShowManualNamespace(false);
      setValue("namespaceSelected", value);
      setValue("namespaceManual", "");
    }
  };

  const fetchGitLabInfo = async () => {
    if (!selectedProject) {
      toast.error("Seleccione un proyecto primero");
      return;
    }

    setIsLoadingGitLab(true);
    try {
      const { data, error } = await supabase.functions.invoke('gitlab-info', {
        body: {
          branchQa: selectedProject.default_branch_qa || 'qa',
          branchProd: selectedProject.default_branch_prod || 'main',
        },
      });

      if (error) {
        console.error('GitLab invoke error:', error);
        toast.error("Error al conectar con GitLab", { 
          description: "Puedes continuar indicando la versión manualmente." 
        });
        return;
      }

      if (data.success) {
        setGitLabInfo(data);
        
        if (data.latest_qa_tag) {
          setValue("versionTag", data.latest_qa_tag);
        }
        
        if (data.changelog) {
          const currentDesc = watch("description") || "";
          const newDesc = currentDesc 
            ? `${currentDesc}\n\n--- Cambios incluidos ---\n${data.changelog}`
            : `Cambios incluidos:\n${data.changelog}`;
          setValue("description", newDesc);
        }
        
        toast.success("Información de GitLab cargada");
      } else {
        const errorType = data.error;
        const errorMessage = data.message || "Error desconocido";
        
        console.error('GitLab error:', errorType, errorMessage);
        toast.error("Error al obtener información de GitLab", {
          description: errorMessage + ". Puedes continuar indicando la versión manualmente."
        });
      }
    } catch (error: any) {
      console.error('GitLab unexpected error:', error);
      toast.error("Error al conectar con GitLab", { 
        description: "Puedes continuar indicando la versión manualmente." 
      });
    } finally {
      setIsLoadingGitLab(false);
    }
  };

  const addApprover = (approver: AvailableApprover) => {
    if (approvers.some(a => a.userId === approver.id)) return;
    setApprovers([...approvers, {
      userId: approver.id,
      name: approver.full_name,
      isExternal: false,
    }]);
  };

  const addExternalApprover = () => {
    if (!externalEmail || !externalEmail.includes("@")) {
      toast.error("Ingrese un email válido");
      return;
    }
    if (approvers.some(a => a.email === externalEmail)) {
      toast.error("Este aprobador ya fue agregado");
      return;
    }
    setApprovers([...approvers, {
      email: externalEmail,
      name: externalEmail.split("@")[0],
      isExternal: true,
    }]);
    setExternalEmail("");
  };

  const removeApprover = (approverToRemove: Approver) => {
    if (approverToRemove.isExternal) {
      setApprovers(approvers.filter(a => a.email !== approverToRemove.email));
    } else {
      setApprovers(approvers.filter(a => a.userId !== approverToRemove.userId));
    }
  };

  const MIN_APPROVERS_REQUIRED = 1;

  // Validation based on environment
  const validateForm = (formData: ChangeRequestFormData): string | null => {
    const env = formData.environment;
    const isProd = isProductionEnvironment(env);
    
    // For Production: risks and rollback are mandatory
    if (isProd) {
      const hasRisks = (formData.risksSelected && formData.risksSelected.length > 0) || 
                       (formData.risksOther && formData.risksOther.trim().length > 0);
      if (!hasRisks) {
        return "Para entorno de Producción, debe indicar al menos un riesgo o consideración";
      }
      
      if (!formData.rollbackDetails || formData.rollbackDetails.trim().length < 10) {
        return "Para entorno de Producción, el detalle del plan de rollback es obligatorio (mínimo 10 caracteres)";
      }
    }
    
    // For QA: rollback details required but can be simpler
    if (isQAEnvironment(env)) {
      if (!formData.rollbackDetails || formData.rollbackDetails.trim().length < 5) {
        return "El plan de rollback es obligatorio (mínimo 5 caracteres)";
      }
    }
    
    return null;
  };

  const saveRequest = async (sendToApproval: boolean) => {
    const formData = watch();
    
    // Dataproc-specific validation
    if (tipoSolicitud === "DATAPROC") {
      if (!dataprocCluster) {
        toast.error("Debe seleccionar un clúster Dataproc");
        return;
      }
      if (dataprocOperation === "start_with_autostop" && dataprocStartMode === "programado") {
        if (!dataprocStartDateTime) {
          toast.error("Debe indicar la fecha/hora de inicio");
          return;
        }
        if (!dataprocEndDateTime) {
          toast.error("Debe indicar la fecha/hora de fin");
          return;
        }
        if (new Date(dataprocEndDateTime) <= new Date(dataprocStartDateTime)) {
          toast.error("La fecha/hora de fin debe ser posterior al inicio");
          return;
        }
      }
    } else {
      // Custom validation for CAMBIO type
      const validationError = validateForm(formData);
      if (validationError && sendToApproval) {
        toast.error(validationError);
        return;
      }
    }
    
    // Validation for approvers (both CAMBIO and DATAPROC need at least 1 approver)
    if (!formData.isFastTrack && sendToApproval && approvers.length < MIN_APPROVERS_REQUIRED) {
      toast.error(`Debes añadir al menos ${MIN_APPROVERS_REQUIRED} aprobador(es) para enviar a aprobación`);
      return;
    }

    // Validation for DATAPROC: need at least one project to use as placeholder
    if (tipoSolicitud === "DATAPROC" && projects.length === 0) {
      toast.error("Error: No hay proyectos disponibles. Contacte al administrador.");
      return;
    }

    // Validation for fast track
    if (formData.isFastTrack) {
      if (!canUseFastTrack) {
        toast.error("No tiene permisos para usar el modo de despliegue rápido");
        return;
      }
      if (!formData.fastTrackReason || formData.fastTrackReason.length < 10) {
        toast.error("Debe indicar el motivo del despliegue rápido (mínimo 10 caracteres)");
        return;
      }
      if (!formData.fastTrackType) {
        toast.error("Debe seleccionar el tipo de motivo para fast track");
        return;
      }
      if (!formData.fastTrackConfirmed) {
        toast.error("Debe confirmar la responsabilidad del despliegue rápido");
        return;
      }
    }

    if (sendToApproval) {
      setIsSubmitting(true);
    } else {
      setIsSaving(true);
    }

    // Determine the final namespace value
    const finalNamespace = showManualNamespace 
      ? formData.namespaceManual 
      : formData.namespaceSelected;

    // Build Dataproc payload if applicable
    const dataprocPayloadData = tipoSolicitud === "DATAPROC" 
      ? buildDataprocPayload(dataprocCluster, dataprocOperation, dataprocStartMode, dataprocStartDateTime, dataprocEndDateTime)
      : null;

    // Helper to map Dataproc cluster code to environment
    const getDataprocEnvironment = (clusterCode: string): string => {
      if (clusterCode === "qa_cl_ppp") return "QA Chile";
      if (clusterCode === "qa_es_mig" || clusterCode === "qa_es_pcp") return "QA España";
      if (clusterCode === "prd_cl") return "Producción Chile";
      if (clusterCode === "prd_es") return "Producción España";
      return "QA Chile"; // Default fallback
    };

    try {
      // Type assertion needed because new fields may not be in generated types yet
      const insertData = {
        project_id: tipoSolicitud === "DATAPROC" ? projects[0]?.id : formData.projectId, // DATAPROC uses first project as placeholder
        requester_id: user?.id,
        environment: tipoSolicitud === "DATAPROC" 
          ? getDataprocEnvironment(dataprocCluster)
          : formData.environment,
        version_tag: tipoSolicitud === "DATAPROC" ? "DATAPROC-OP" : formData.versionTag,
        external_ticket_system: formData.externalTicketSystem || null,
        external_ticket_id: formData.externalTicketId || null,
        target_date: formData.targetDate,
        git_repo_url: tipoSolicitud === "DATAPROC" ? null : selectedProject?.git_repo_url,
        branch_source: tipoSolicitud === "DATAPROC" ? null : formData.branchSource,
        branch_target: tipoSolicitud === "DATAPROC" ? null : formData.branchTarget,
        summary: tipoSolicitud === "DATAPROC" 
          ? `Operación Dataproc: ${dataprocOperation === "start_with_autostop" ? "Encender" : "Apagar"} ${dataprocCluster}`
          : formData.summary,
        description: formData.description,
        // Namespace
        namespace_selected: tipoSolicitud === "DATAPROC" ? null : (finalNamespace || null),
        namespaces: formData.namespaces || null,
        // New technical fields
        endpoints_affected: tipoSolicitud === "DATAPROC" ? null : (formData.endpointsAffected || null),
        deploy_changes: tipoSolicitud === "DATAPROC" ? null : (formData.deployChanges || null),
        // Structured risks fields
        risks_selected: tipoSolicitud === "DATAPROC" ? [] : formData.risksSelected,
        risks_other: tipoSolicitud === "DATAPROC" ? null : (formData.risksOther || null),
        // Structured rollback fields
        rollback_strategies: tipoSolicitud === "DATAPROC" ? [] : formData.rollbackStrategies,
        rollback_other: tipoSolicitud === "DATAPROC" ? null : (formData.rollbackOther || null),
        rollback_details: tipoSolicitud === "DATAPROC" ? null : (formData.rollbackDetails || null),
        // QA fields
        qa_approved: tipoSolicitud === "DATAPROC" ? false : formData.qaApproved,
        qa_approved_by: tipoSolicitud === "DATAPROC" ? null : formData.qaApprovedBy,
        qa_approved_date: tipoSolicitud === "DATAPROC" ? null : (formData.qaApprovedDate || null),
        status: sendToApproval ? "en_aprobacion" : "borrador",
        // Fast track fields
        is_fast_track: formData.isFastTrack,
        fast_track_reason: formData.isFastTrack ? formData.fastTrackReason : null,
        fast_track_type: formData.isFastTrack ? formData.fastTrackType : null,
        fast_track_confirmed: formData.isFastTrack ? formData.fastTrackConfirmed : false,
        // Production scheduling
        scheduled_at: isProductionEnvironment(formData.environment) 
          ? buildScheduledAt(formData.scheduledDate, formData.scheduledTime) 
          : null,
        // NEW: Dataproc fields
        tipo_solicitud: tipoSolicitud,
        dataproc_payload: dataprocPayloadData,
      } as any;

      const { data: request, error: requestError } = await supabase
        .from("change_requests")
        .insert(insertData)
        .select()
        .single();

      if (requestError) throw requestError;

      if (approvers.length > 0 && request) {
        const approversData = approvers.map(a => ({
          change_request_id: request.id,
          user_id: a.userId || null,
          external_email: a.isExternal ? a.email : null,
        }));

        const { error: approversError } = await supabase
          .from("change_request_approvers")
          .insert(approversData);

        if (approversError) throw approversError;
      }

      await supabase.from("audit_logs").insert({
        user_id: user?.id,
        action: sendToApproval 
          ? (formData.isFastTrack ? "envio_fast_track" : "envio_a_aprobacion")
          : "creacion_borrador",
        entity_type: "change_request",
        entity_id: request?.id,
        details: { 
          version_tag: formData.versionTag,
          environment: formData.environment,
          is_fast_track: formData.isFastTrack,
          fast_track_type: formData.fastTrackType,
        },
      });

      const isProdEnv = isProductionEnvironment(formData.environment);
      let notificationMessages: string[] = [];
      let notificationErrors: string[] = [];

      if (sendToApproval && request) {
        try {
          const { data: notifyResult, error: notifyError } = await supabase.functions.invoke('notify-approvers', {
            body: { changeRequestId: request.id },
          });
          
          if (notifyError) {
            notificationErrors.push("Error al enviar correos/Teams");
          } else {
            if (notifyResult?.emailResults?.success) notificationMessages.push("Correos enviados");
            if (notifyResult?.teamsResult?.success) notificationMessages.push("Teams notificado");
          }

          if (formData.externalTicketSystem === "ClickUp") {
            const { data: clickupResult, error: clickupError } = await supabase.functions.invoke('notify-clickup', {
              body: { changeRequestId: request.id, tipoEvento: 'nueva_solicitud' },
            });
            
            if (!clickupError && clickupResult?.success) {
              notificationMessages.push("ClickUp notificado");
            }
          }
        } catch (notifyErr) {
          notificationErrors.push("Error inesperado en notificaciones");
        }
      }

      if (sendToApproval) {
        if (formData.isFastTrack) {
          toast.success("Solicitud fast track enviada");
        } else if (notificationMessages.length > 0) {
          toast.success("Solicitud enviada a aprobación", {
            description: `Notificaciones: ${notificationMessages.join(", ")}.`,
          });
        } else {
          toast.success("Solicitud enviada a aprobación");
        }
      } else {
        toast.success("Borrador guardado");
      }
      
      navigate("/mis-solicitudes");

    } catch (error: any) {
      toast.error("Error al guardar", { description: error.message });
    } finally {
      setIsSubmitting(false);
      setIsSaving(false);
    }
  };

  const minApproversRequired = isFastTrack ? 0 : MIN_APPROVERS_REQUIRED;

  return (
    <div className="max-w-4xl mx-auto space-y-6 animate-fade-in">
      <div>
        <h1 className="text-2xl font-bold text-foreground">Nueva Solicitud de Cambio</h1>
        <p className="text-muted-foreground">
          {isQA 
            ? "Solicitud de cambio hacia entorno QA" 
            : isProduction 
              ? "Solicitud de cambio hacia entorno de Producción" 
              : "Complete el formulario para solicitar un cambio"}
        </p>
      </div>

      <form onSubmit={handleSubmit(() => saveRequest(true))} className="space-y-6">
        {/* Modo de Despliegue */}
        {canUseFastTrack && (
          <Card className="shadow-card border-2 border-dashed">
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-warning/10">
                    <Zap className="h-5 w-5 text-warning" />
                  </div>
                  <div>
                    <CardTitle className="text-base">Modo de Despliegue</CardTitle>
                    <CardDescription>Seleccione el tipo de flujo para esta solicitud</CardDescription>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <span className={`text-sm ${!isFastTrack ? 'font-medium' : 'text-muted-foreground'}`}>
                    Flujo normal
                  </span>
                  <Switch
                    checked={isFastTrack}
                    onCheckedChange={(checked) => setValue("isFastTrack", checked)}
                  />
                  <span className={`text-sm ${isFastTrack ? 'font-medium text-warning' : 'text-muted-foreground'}`}>
                    Fast Track
                  </span>
                </div>
              </div>
            </CardHeader>
            
            {isFastTrack && (
              <CardContent className="space-y-4 border-t pt-4">
                <div className="bg-warning/10 border border-warning/30 rounded-lg p-4">
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="h-5 w-5 text-warning shrink-0 mt-0.5" />
                    <div className="text-sm">
                      <p className="font-medium text-warning">Modo de despliegue rápido activado</p>
                      <p className="text-muted-foreground mt-1">
                        Este modo permite enviar la solicitud sin los aprobadores requeridos.
                        Se requiere justificación y confirmación de responsabilidad.
                      </p>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>Tipo de motivo *</Label>
                    <Select onValueChange={(v) => setValue("fastTrackType", v)}>
                      <SelectTrigger>
                        <SelectValue placeholder="Seleccionar motivo" />
                      </SelectTrigger>
                      <SelectContent>
                        {fastTrackTypes.map(type => (
                          <SelectItem key={type.value} value={type.value}>
                            {type.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="space-y-2">
                  <Label>Motivo detallado del despliegue rápido *</Label>
                  <Textarea
                    placeholder="Explique por qué se requiere un despliegue rápido..."
                    rows={3}
                    {...register("fastTrackReason")}
                  />
                </div>

                <div className="flex items-start space-x-3 p-3 bg-muted rounded-lg">
                  <Checkbox
                    id="fastTrackConfirmed"
                    checked={fastTrackConfirmed}
                    onCheckedChange={(checked) => setValue("fastTrackConfirmed", checked as boolean)}
                  />
                  <Label htmlFor="fastTrackConfirmed" className="text-sm cursor-pointer leading-relaxed">
                    <span className="font-medium">Confirmación de responsabilidad:</span> Acepto que este cambio 
                    se despliega por vía rápida y asumo responsabilidad según el procedimiento interno.
                  </Label>
                </div>
              </CardContent>
            )}
          </Card>
        )}

        {/* Tipo de Solicitud Selector */}
        <Card className="shadow-card">
          <CardHeader>
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10">
                <Info className="h-5 w-5 text-primary" />
              </div>
              <div>
                <CardTitle>Tipo de Solicitud</CardTitle>
                <CardDescription>Seleccione el tipo de operación que desea realizar</CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div
                className={`p-4 rounded-lg border-2 cursor-pointer transition-all ${
                  tipoSolicitud === "CAMBIO"
                    ? "border-primary bg-primary/5"
                    : "border-muted hover:border-muted-foreground/30"
                }`}
                onClick={() => setTipoSolicitud("CAMBIO")}
              >
                <div className="flex items-center gap-3">
                  <GitBranch className="h-5 w-5 text-primary" />
                  <div>
                    <p className="font-medium">Solicitud de Cambio</p>
                    <p className="text-sm text-muted-foreground">Despliegue de versión (QA/Producción)</p>
                  </div>
                </div>
              </div>
              <div
                className={`p-4 rounded-lg border-2 cursor-pointer transition-all ${
                  tipoSolicitud === "DATAPROC"
                    ? "border-primary bg-primary/5"
                    : "border-muted hover:border-muted-foreground/30"
                }`}
                onClick={() => setTipoSolicitud("DATAPROC")}
              >
                <div className="flex items-center gap-3">
                  <Server className="h-5 w-5 text-primary" />
                  <div>
                    <p className="font-medium">Operación Dataproc</p>
                    <p className="text-sm text-muted-foreground">Encendido/apagado de clústeres GCP</p>
                  </div>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Dataproc Fields - Only shown when tipoSolicitud is DATAPROC */}
        {tipoSolicitud === "DATAPROC" && (
          <Card className="shadow-card border-primary/20">
            <CardHeader>
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10">
                  <Server className="h-5 w-5 text-primary" />
                </div>
                <div>
                  <CardTitle>Configuración Dataproc</CardTitle>
                  <CardDescription>Configure los parámetros de la operación de clúster</CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <DataprocFields
                clusterCode={dataprocCluster}
                operationType={dataprocOperation}
                startMode={dataprocStartMode}
                startDateTime={dataprocStartDateTime}
                endDateTime={dataprocEndDateTime}
                onClusterChange={setDataprocCluster}
                onOperationTypeChange={setDataprocOperation}
                onStartModeChange={setDataprocStartMode}
                onStartDateTimeChange={setDataprocStartDateTime}
                onEndDateTimeChange={setDataprocEndDateTime}
              />
            </CardContent>
          </Card>
        )}

        {/* Datos Generales - Only shown when tipoSolicitud is CAMBIO */}
        {tipoSolicitud === "CAMBIO" && (
        <Card className="shadow-card">
          <CardHeader>
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10">
                <Info className="h-5 w-5 text-primary" />
              </div>
              <div>
                <CardTitle>Datos Generales</CardTitle>
                <CardDescription>Información básica de la solicitud</CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Proyecto *</Label>
                <Select onValueChange={handleProjectChange}>
                  <SelectTrigger className={errors.projectId ? "border-destructive" : ""}>
                    <SelectValue placeholder="Seleccionar proyecto" />
                  </SelectTrigger>
                  <SelectContent>
                    {projects.map(project => (
                      <SelectItem key={project.id} value={project.id}>
                        {project.name} ({project.code})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {errors.projectId && <p className="text-sm text-destructive">{errors.projectId.message}</p>}
              </div>

              <div className="space-y-2">
                <Label>Entorno Destino *</Label>
                <Select onValueChange={handleEnvironmentChange} value={selectedEnvironment}>
                  <SelectTrigger className={errors.environment ? "border-destructive" : ""}>
                    <SelectValue placeholder="Seleccionar entorno" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      <SelectLabel className="text-primary font-semibold">QA</SelectLabel>
                      {ENVIRONMENT_GROUPS.QA.map(env => (
                        <SelectItem key={env} value={env}>{env}</SelectItem>
                      ))}
                    </SelectGroup>
                    <SelectGroup>
                      <SelectLabel className="text-destructive font-semibold">Producción</SelectLabel>
                      {ENVIRONMENT_GROUPS.Producción.map(env => (
                        <SelectItem key={env} value={env}>{env}</SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>
                {errors.environment && <p className="text-sm text-destructive">{errors.environment.message}</p>}
                {isQA && (
                  <p className="text-xs text-primary">Entorno de pruebas seleccionado</p>
                )}
                {isProduction && (
                  <p className="text-xs text-destructive font-medium">⚠️ Entorno de producción - Mayor rigor requerido</p>
                )}
              </div>

              {/* Namespace selector */}
              {selectedProject && selectedEnvironment && (
                <div className="space-y-2">
                  <Label>Namespace afectado *</Label>
                  {availableNamespaces.length > 0 ? (
                    <>
                      <Select 
                        onValueChange={handleNamespaceChange} 
                        value={showManualNamespace ? "_manual_" : namespaceSelected}
                      >
                        <SelectTrigger>
                          <SelectValue placeholder="Seleccionar namespace" />
                        </SelectTrigger>
                        <SelectContent>
                          {availableNamespaces.map(ns => (
                            <SelectItem key={ns.id} value={ns.namespace}>
                              {ns.namespace}
                            </SelectItem>
                          ))}
                          <SelectItem value="_manual_">Otro (especificar manualmente)</SelectItem>
                        </SelectContent>
                      </Select>
                      {showManualNamespace && (
                        <Input
                          placeholder="Nombre del namespace"
                          {...register("namespaceManual")}
                          className="mt-2"
                        />
                      )}
                    </>
                  ) : (
                    <>
                      <Input
                        placeholder="Nombre del namespace"
                        {...register("namespaceManual")}
                      />
                      <p className="text-xs text-muted-foreground">
                        No hay namespaces configurados para esta combinación proyecto/entorno
                      </p>
                    </>
                  )}
                </div>
              )}

              <div className="space-y-2">
                <Label>Versión / Tag *</Label>
                {qaVersions.length > 0 ? (
                  <Select 
                    onValueChange={(v) => setValue("versionTag", v)}
                    value={watch("versionTag") || ""}
                  >
                    <SelectTrigger className={errors.versionTag ? "border-destructive" : ""}>
                      <SelectValue placeholder={isLoadingVersions ? "Cargando versiones..." : "Seleccionar versión"} />
                    </SelectTrigger>
                    <SelectContent>
                      {qaVersions.map(version => (
                        <SelectItem key={version.id} value={version.tag}>
                          {version.tag}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ) : (
                  <Input
                    placeholder="API-0.8.42"
                    {...register("versionTag")}
                    className={errors.versionTag ? "border-destructive" : ""}
                  />
                )}
                {errors.versionTag && <p className="text-sm text-destructive">{errors.versionTag.message}</p>}
                {qaVersions.length === 0 && !isLoadingVersions && (
                  <p className="text-xs text-muted-foreground">
                    No hay versiones en el catálogo. Ingrese manualmente.
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <Label>Sistema de Tickets</Label>
                <Select 
                  value={externalTicketSystem} 
                  onValueChange={(v) => setValue("externalTicketSystem", v)}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Seleccionar sistema" />
                  </SelectTrigger>
                  <SelectContent>
                    {ticketSystems.map(sys => (
                      <SelectItem key={sys.value} value={sys.value}>{sys.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label>ID de Ticket</Label>
                <Input
                  placeholder={externalTicketSystem === "ClickUp" ? "abc123xyz o URL" : "TASK-123"}
                  {...register("externalTicketId")}
                />
              </div>
            </div>
          </CardContent>
        </Card>
        )}

        {/* Detalle Técnico - Only for CAMBIO type */}
        {tipoSolicitud === "CAMBIO" && (
        <Card className="shadow-card">
          <CardHeader>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-accent/10">
                  <GitBranch className="h-5 w-5 text-accent" />
                </div>
                <div>
                  <CardTitle>Detalle Técnico</CardTitle>
                  <CardDescription>Información del repositorio y descripción del cambio</CardDescription>
                </div>
              </div>
              
              {selectedProject && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={fetchGitLabInfo}
                  disabled={isLoadingGitLab}
                  className="gap-2"
                >
                  {isLoadingGitLab ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Cargando...
                    </>
                  ) : (
                    <>
                      <RefreshCw className="h-4 w-4" />
                      Cargar desde GitLab
                    </>
                  )}
                </Button>
              )}
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            {selectedProject?.git_repo_url && (
              <div className="p-3 bg-muted rounded-lg">
                <Label className="text-xs text-muted-foreground">Repositorio</Label>
                <p className="font-mono text-sm">{selectedProject.git_repo_url}</p>
              </div>
            )}

            {gitLabInfo && gitLabInfo.success && (
              <div className="border rounded-lg p-4 space-y-3 bg-muted/50">
                <div className="flex items-center gap-2 text-sm font-medium">
                  <GitCommit className="h-4 w-4 text-primary" />
                  Información de GitLab
                </div>
                
                <div className="grid grid-cols-2 gap-4 text-sm">
                  <div>
                    <span className="text-muted-foreground">Tag QA sugerida:</span>
                    <Badge variant="secondary" className="ml-2">{gitLabInfo.latest_qa_tag || 'N/A'}</Badge>
                  </div>
                  <div>
                    <span className="text-muted-foreground">Última tag PROD:</span>
                    <Badge variant="outline" className="ml-2">{gitLabInfo.latest_prod_tag || 'N/A'}</Badge>
                  </div>
                </div>

                {gitLabInfo.commits.length > 0 && (
                  <div className="space-y-2">
                    <Label className="text-xs text-muted-foreground">
                      Commits incluidos ({gitLabInfo.commits.length})
                    </Label>
                    <div className="max-h-40 overflow-y-auto space-y-1 text-xs">
                      {gitLabInfo.commits.map((commit, idx) => (
                        <div key={idx} className="flex items-start gap-2 p-2 bg-background rounded">
                          <code className="text-primary shrink-0">{commit.hash}</code>
                          <span className="text-foreground flex-1">{commit.message}</span>
                          <span className="text-muted-foreground shrink-0">{commit.author}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Rama Origen</Label>
                <Input {...register("branchSource")} placeholder="qa" />
              </div>
              <div className="space-y-2">
                <Label>Rama Destino</Label>
                <Input {...register("branchTarget")} placeholder="main" />
              </div>
            </div>

            <div className="space-y-2">
              <Label>Resumen del Cambio *</Label>
              <Input
                placeholder="Breve descripción del cambio"
                {...register("summary")}
                className={errors.summary ? "border-destructive" : ""}
              />
              {errors.summary && <p className="text-sm text-destructive">{errors.summary.message}</p>}
            </div>

            <div className="space-y-2">
              <Label>Descripción Detallada</Label>
              <Textarea
                placeholder="Describa detalladamente las mejoras o cambios incluidos..."
                rows={4}
                {...register("description")}
              />
            </div>

            {/* New technical fields */}
            <div className="space-y-2">
              <Label>Endpoints principales afectados (opcional)</Label>
              <Textarea
                placeholder="Ej: /api/v1/users, /api/v1/payments&#10;Uno por línea o separados por comas"
                rows={2}
                {...register("endpointsAffected")}
              />
            </div>

            <div className="space-y-2">
              <Label>Otros cambios en charts/values o en el despliegue (opcional)</Label>
              <Textarea
                placeholder="Describa cambios en values.yaml, charts Helm u otras configuraciones del deploy..."
                rows={3}
                {...register("deployChanges")}
              />
            </div>
          </CardContent>
        </Card>
        )}

        {/* Gestión de Riesgos - Only for CAMBIO type */}
        {tipoSolicitud === "CAMBIO" && (
        <Card className="shadow-card">
          <CardHeader>
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-warning/10">
                <AlertTriangle className="h-5 w-5 text-warning" />
              </div>
              <div>
                <CardTitle>Gestión de Riesgos</CardTitle>
                <CardDescription>
                  {isProduction 
                    ? "Evaluación de riesgos y plan de contingencia (obligatorio para Producción)"
                    : "Evaluación de riesgos y plan de contingencia"}
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-6">
            {/* Risks Section */}
            <div className="space-y-3">
              <Label className="text-base font-medium">
                Riesgos y Consideraciones {isProduction && <span className="text-destructive">*</span>}
              </Label>
              {isQA && (
                <p className="text-xs text-muted-foreground">
                  Para entornos QA esta sección no es obligatoria, pero se recomienda completarla.
                </p>
              )}
              {isProduction && (
                <p className="text-xs text-destructive">
                  Para entornos de Producción, debe indicar al menos un riesgo o escribir en "Otros riesgos".
                </p>
              )}
              <div className="border rounded-lg p-4 space-y-3">
                <RiskCheckboxList
                  selectedOptions={watch("risksSelected") || []}
                  onOptionsChange={(options) => setValue("risksSelected", options)}
                  otherText={watch("risksOther") || ""}
                  onOtherTextChange={(text) => setValue("risksOther", text)}
                  options={RISK_OPTIONS}
                  otherLabel="Otros riesgos / comentarios"
                  otherPlaceholder="Describa riesgos adicionales específicos de este cambio..."
                />
              </div>
            </div>

            {/* Rollback Section */}
            <div className="space-y-3">
              <Label className="text-base font-medium">Plan de Rollback *</Label>
              <p className="text-xs text-muted-foreground">
                {isProduction 
                  ? "El plan de rollback es crítico para cambios en producción. Debe ser detallado."
                  : "Indique cómo revertir el cambio si fuese necesario."}
              </p>
              <div className="border rounded-lg p-4 space-y-4">
                <RiskCheckboxList
                  selectedOptions={watch("rollbackStrategies") || []}
                  onOptionsChange={(options) => setValue("rollbackStrategies", options)}
                  otherText={watch("rollbackOther") || ""}
                  onOtherTextChange={(text) => setValue("rollbackOther", text)}
                  options={ROLLBACK_OPTIONS}
                  otherLabel="Otro plan de rollback"
                  otherPlaceholder="Describa el plan de rollback alternativo..."
                />
                
                <div className="pt-4 border-t">
                  <Label className="text-sm">
                    Detalle del plan de rollback {isProduction && <span className="text-destructive">*</span>}
                  </Label>
                  <p className="text-xs text-muted-foreground mb-2">
                    {isProduction 
                      ? "Describa los pasos concretos para ejecutar el rollback (obligatorio)"
                      : "Describa los pasos para revertir el cambio"}
                  </p>
                  <Textarea
                    placeholder="Pasos detallados para revertir el cambio..."
                    rows={3}
                    {...register("rollbackDetails")}
                  />
                </div>
              </div>
            </div>

            {/* QA Section */}
            <div className="border rounded-lg p-4 space-y-4">
              <div className="flex items-center space-x-2">
                <Checkbox
                  id="qaApproved"
                  checked={qaApproved}
                  onCheckedChange={(checked) => setValue("qaApproved", checked as boolean)}
                />
                <Label htmlFor="qaApproved" className="cursor-pointer">
                  QA ejecutado y aprobado
                </Label>
              </div>

              {qaApproved && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pl-6">
                  <div className="space-y-2">
                    <Label>Aprobado por</Label>
                    <Input {...register("qaApprovedBy")} placeholder="Nombre del QA" />
                  </div>
                  <div className="space-y-2">
                    <Label>Fecha de aprobación</Label>
                    <Input type="date" {...register("qaApprovedDate")} />
                  </div>
                </div>
              )}
            </div>
          </CardContent>
        </Card>
        )}

        {/* Programación del despliegue en Producción - Only for CAMBIO type */}
        {tipoSolicitud === "CAMBIO" && isProduction && (
          <Card className="shadow-card">
            <CardHeader>
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10">
                  <Calendar className="h-5 w-5 text-primary" />
                </div>
                <div>
                  <CardTitle>Programación del despliegue en Producción</CardTitle>
                  <CardDescription>
                    Defina cuándo desea que se ejecute el despliegue (opcional)
                  </CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Fecha de despliegue en Producción</Label>
                  <Popover>
                    <PopoverTrigger asChild>
                      <Button
                        variant="outline"
                        className={cn(
                          "w-full justify-start text-left font-normal",
                          !scheduledDate && "text-muted-foreground"
                        )}
                      >
                        <Calendar className="mr-2 h-4 w-4" />
                        {scheduledDate ? format(scheduledDate, "PPP") : "Selecciona el día del despliegue"}
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-auto p-0" align="start">
                      <CalendarComponent
                        mode="single"
                        selected={scheduledDate}
                        onSelect={(date) => setValue("scheduledDate", date)}
                        disabled={(date) => {
                          const today = new Date();
                          today.setHours(0, 0, 0, 0);
                          return date < today;
                        }}
                        initialFocus
                        className={cn("p-3 pointer-events-auto")}
                      />
                    </PopoverContent>
                  </Popover>
                </div>

                <div className="space-y-2">
                  <Label>Hora de despliegue en Producción</Label>
                  <div className="relative">
                    <Clock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input
                      type="time"
                      placeholder="Selecciona la hora del despliegue"
                      className="pl-10"
                      value={scheduledTime || ""}
                      onChange={(e) => {
                        const time = e.target.value;
                        if (scheduledDate && !validateScheduledTime(time, scheduledDate)) {
                          toast.error("La hora seleccionada ya ha pasado");
                          return;
                        }
                        setValue("scheduledTime", time);
                      }}
                    />
                  </div>
                  {scheduledDate && scheduledTime && !validateScheduledTime(scheduledTime, scheduledDate) && (
                    <p className="text-sm text-destructive">La hora seleccionada ya ha pasado</p>
                  )}
                </div>
              </div>

              <div className="bg-muted/50 border rounded-lg p-3">
                <p className="text-sm text-muted-foreground flex items-start gap-2">
                  <Info className="h-4 w-4 shrink-0 mt-0.5" />
                  Si no defines fecha y hora, el despliegue se ejecutará en cuanto la solicitud sea aprobada 
                  y el orquestador de Jenkins la lea.
                </p>
              </div>

              {scheduledDate && scheduledTime && (
                <div className="bg-primary/5 border border-primary/20 rounded-lg p-3">
                  <p className="text-sm font-medium text-foreground">
                    Despliegue programado para: {format(scheduledDate, "PPP")} a las {scheduledTime}
                  </p>
                </div>
              )}
            </CardContent>
          </Card>
        )}

        {/* Aprobadores */}
        <Card className="shadow-card">
          <CardHeader>
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-success/10">
                <Users className="h-5 w-5 text-success" />
              </div>
              <div>
                <CardTitle className="flex items-center gap-2">
                  Aprobadores
                  {isFastTrack && (
                    <Badge variant="outline" className="text-warning border-warning">
                      Opcional en Fast Track
                    </Badge>
                  )}
                </CardTitle>
                <CardDescription>
                  {isFastTrack 
                    ? "Los aprobadores son opcionales en modo fast track" 
                    : `Seleccione mínimo ${MIN_APPROVERS_REQUIRED} aprobador(es) para la solicitud`}
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap gap-2">
              {approvers.map((approver, index) => (
                <Badge key={approver.userId || approver.email || index} variant="secondary" className="gap-1 py-1.5">
                  {approver.name}
                  {approver.isExternal && <span className="text-xs">(externo)</span>}
                  <button
                    type="button"
                    onClick={() => removeApprover(approver)}
                    className="ml-1 hover:text-destructive"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </Badge>
              ))}
            </div>

            {!isFastTrack && approvers.length < MIN_APPROVERS_REQUIRED && (
              <p className="text-sm text-warning flex items-center gap-1">
                <AlertTriangle className="h-4 w-4" />
                Faltan {MIN_APPROVERS_REQUIRED - approvers.length} aprobador(es) para enviar a aprobación
              </p>
            )}

            <div className="space-y-2">
              <Label>Agregar aprobador interno</Label>
              <Select onValueChange={(id) => {
                const approver = availableApprovers.find(p => p.id === id);
                if (approver) addApprover(approver);
              }}>
                <SelectTrigger>
                  <SelectValue placeholder="Seleccionar usuario" />
                </SelectTrigger>
                <SelectContent>
                  {availableApprovers
                    .filter(p => !approvers.some(a => a.userId === p.id))
                    .map(approver => (
                      <SelectItem key={approver.id} value={approver.id}>
                        {approver.full_name}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>Agregar aprobador externo</Label>
              <div className="flex gap-2">
                <Input
                  type="email"
                  placeholder="email@externo.com"
                  value={externalEmail}
                  onChange={(e) => setExternalEmail(e.target.value)}
                />
                <Button type="button" variant="outline" onClick={addExternalApprover}>
                  <Plus className="h-4 w-4" />
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Actions */}
        <div className="flex justify-end gap-3">
          <Button
            type="button"
            variant="outline"
            disabled={isSaving || isSubmitting}
            onClick={() => saveRequest(false)}
          >
            {isSaving ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Guardando...
              </>
            ) : (
              <>
                <Save className="mr-2 h-4 w-4" />
                Guardar Borrador
              </>
            )}
          </Button>
          <Button
            type={tipoSolicitud === "DATAPROC" ? "button" : "submit"}
            onClick={tipoSolicitud === "DATAPROC" ? () => saveRequest(true) : undefined}
            disabled={isSaving || isSubmitting || (tipoSolicitud === "CAMBIO" && !isFastTrack && approvers.length < minApproversRequired)}
            className={isFastTrack ? "bg-warning hover:bg-warning/90 text-warning-foreground" : "gradient-primary"}
          >
            {isSubmitting ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Enviando...
              </>
            ) : isFastTrack ? (
              <>
                <Zap className="mr-2 h-4 w-4" />
                Enviar Fast Track
              </>
            ) : tipoSolicitud === "DATAPROC" ? (
              <>
                <Server className="mr-2 h-4 w-4" />
                Enviar Solicitud Dataproc
              </>
            ) : (
              <>
                <Send className="mr-2 h-4 w-4" />
                Enviar a Aprobación
              </>
            )}
          </Button>
        </div>
      </form>
    </div>
  );
}

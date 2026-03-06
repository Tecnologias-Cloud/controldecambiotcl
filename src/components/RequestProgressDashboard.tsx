import { 
  CheckCircle2, 
  XCircle, 
  Clock, 
  AlertCircle,
  FileText,
  Users,
  Mail,
  MessageSquare,
  ListTodo,
  Server,
  Flag,
  ArrowRight,
  Cloud,
  Zap
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { format } from "date-fns";
import { es } from "date-fns/locale";

interface Approver {
  id: string;
  status: string;
  user?: {
    full_name: string;
  };
  external_email?: string | null;
}

interface DataprocStatus {
  estado: "pendiente" | "en_proceso" | "encendido_solicitado" | "error" | "apagado";
  mensaje: string;
}

interface DataprocPayload {
  codigo_cluster?: string;
  cluster_name?: string;
  dataproc_status?: DataprocStatus;
}

interface RequestProgressDashboardProps {
  request: {
    status: string;
    created_at: string;
    environment: string;
    email_notifications_sent: boolean;
    email_notifications_at: string | null;
    email_notifications_error: string | null;
    teams_notification_sent: boolean;
    teams_notification_at: string | null;
    teams_notification_error: string | null;
    clickup_notification_sent: boolean;
    clickup_notification_at: string | null;
    clickup_notification_error: string | null;
    jenkins_status: string | null;
    jenkins_updated_at: string | null;
    jenkins_job: string | null;
    scheduled_at: string | null;
    is_fast_track?: boolean;
    tipo_solicitud?: string | null;
    dataproc_payload?: DataprocPayload | null;
  };
  approvers: Approver[];
}

type StepStatus = "completed" | "in_progress" | "pending" | "failed" | "skipped";

interface ProcessStep {
  id: string;
  label: string;
  icon: any;
  status: StepStatus;
  description?: string;
  timestamp?: string | null;
  subItems?: {
    label: string;
    status: StepStatus;
    description?: string;
  }[];
}

const statusStyles: Record<StepStatus, { bg: string; icon: any; iconColor: string; textColor: string }> = {
  completed: { 
    bg: "bg-success/10", 
    icon: CheckCircle2, 
    iconColor: "text-success", 
    textColor: "text-foreground" 
  },
  in_progress: { 
    bg: "bg-warning/10", 
    icon: Clock, 
    iconColor: "text-warning", 
    textColor: "text-foreground" 
  },
  pending: { 
    bg: "bg-muted", 
    icon: Clock, 
    iconColor: "text-muted-foreground", 
    textColor: "text-muted-foreground" 
  },
  failed: { 
    bg: "bg-destructive/10", 
    icon: XCircle, 
    iconColor: "text-destructive", 
    textColor: "text-foreground" 
  },
  skipped: { 
    bg: "bg-muted/50", 
    icon: ArrowRight, 
    iconColor: "text-muted-foreground", 
    textColor: "text-muted-foreground" 
  },
};

function getApproverStatus(status: string): StepStatus {
  if (status === "aprobada") return "completed";
  if (status === "rechazada") return "failed";
  return "pending";
}

function getJenkinsStepStatus(jenkinsStatus: string | null, requestStatus: string): StepStatus {
  if (!jenkinsStatus || jenkinsStatus === "PENDING") {
    if (requestStatus === "aprobada") return "in_progress";
    return "pending";
  }
  if (jenkinsStatus === "SUCCESS") return "completed";
  if (jenkinsStatus === "FAILURE" || jenkinsStatus === "ERROR") return "failed";
  if (jenkinsStatus === "RUNNING" || jenkinsStatus === "BUILDING") return "in_progress";
  return "pending";
}

function getDataprocStepStatus(dataprocStatus: DataprocStatus | undefined, requestStatus: string): StepStatus {
  if (!dataprocStatus || dataprocStatus.estado === "pendiente") {
    if (requestStatus === "aprobada") return "in_progress";
    return "pending";
  }
  if (dataprocStatus.estado === "encendido_solicitado") return "completed";
  if (dataprocStatus.estado === "error") return "failed";
  if (dataprocStatus.estado === "en_proceso") return "in_progress";
  return "pending";
}

function getNotificationStatus(sent: boolean, error: string | null): StepStatus {
  if (sent) return "completed";
  if (error) return "failed";
  return "pending";
}

export default function RequestProgressDashboard({ request, approvers }: RequestProgressDashboardProps) {
  const isProductionEnv = request.environment?.toLowerCase().includes('producción') || 
                          request.environment?.toLowerCase().includes('produccion');
  
  // Build process steps
  const steps: ProcessStep[] = [];

  // Step 1: Request Created
  steps.push({
    id: "created",
    label: "Solicitud Creada",
    icon: FileText,
    status: "completed",
    description: "La solicitud fue registrada correctamente",
    timestamp: request.created_at,
  });

  // Step 2: Approvers Assigned (optional - if no approvers and fast-track, show as completed)
  const hasApprovers = approvers.length > 0;
  const isFastTrack = request.is_fast_track === true;
  
  let approversStatus: StepStatus;
  let approversDescription: string;
  
  if (hasApprovers) {
    approversStatus = "completed";
    approversDescription = `${approvers.length} aprobador${approvers.length > 1 ? 'es' : ''} asignado${approvers.length > 1 ? 's' : ''}`;
  } else if (request.status === "borrador") {
    approversStatus = "pending";
    approversDescription = "Pendiente de asignar aprobadores";
  } else if (isFastTrack) {
    // Fast-track without approvers = skipped (not needed)
    approversStatus = "skipped";
    approversDescription = "Aprobación rápida (sin aprobadores)";
  } else {
    approversStatus = "skipped";
    approversDescription = "Sin aprobadores (opcional)";
  }
  
  steps.push({
    id: "approvers_assigned",
    label: "Aprobadores Asignados",
    icon: Users,
    status: approversStatus,
    description: approversDescription,
    subItems: approvers.map(a => ({
      label: a.user?.full_name || a.external_email || "Aprobador",
      status: getApproverStatus(a.status),
      description: a.status === "aprobada" ? "Aprobado" : a.status === "rechazada" ? "Rechazado" : "Pendiente",
    })),
  });

  // Step 3: Notifications (only for production)
  if (isProductionEnv && request.status !== "borrador") {
    const emailStatus = getNotificationStatus(request.email_notifications_sent, request.email_notifications_error);
    const teamsStatus = getNotificationStatus(request.teams_notification_sent, request.teams_notification_error);
    const clickupStatus = getNotificationStatus(request.clickup_notification_sent, request.clickup_notification_error);
    
    const allSent = emailStatus === "completed" && teamsStatus === "completed" && clickupStatus === "completed";
    const anyFailed = emailStatus === "failed" || teamsStatus === "failed" || clickupStatus === "failed";
    const anySent = emailStatus === "completed" || teamsStatus === "completed" || clickupStatus === "completed";

    steps.push({
      id: "notifications",
      label: "Notificaciones Enviadas",
      icon: Mail,
      status: allSent ? "completed" : anyFailed ? "failed" : anySent ? "in_progress" : "pending",
      description: allSent 
        ? "Todas las notificaciones enviadas"
        : anyFailed 
        ? "Algunas notificaciones fallaron"
        : "Pendiente de enviar notificaciones",
      subItems: [
        {
          label: "Correo a Aprobadores",
          status: emailStatus,
          description: request.email_notifications_sent 
            ? "Enviado" 
            : request.email_notifications_error 
            ? "Error al enviar" 
            : "Pendiente",
        },
        {
          label: "Notificación Teams",
          status: teamsStatus,
          description: request.teams_notification_sent 
            ? "Enviado" 
            : request.teams_notification_error 
            ? "Error al enviar" 
            : "Pendiente",
        },
        {
          label: "Ticket ClickUp",
          status: clickupStatus,
          description: request.clickup_notification_sent 
            ? "Creado" 
            : request.clickup_notification_error 
            ? "Error al crear" 
            : "Pendiente",
        },
      ],
    });
  }

  // Step 4: Approvals (only show if has approvers, or show as completed for fast-track)
  const approvedCount = approvers.filter(a => a.status === "aprobada").length;
  const rejectedCount = approvers.filter(a => a.status === "rechazada").length;
  const pendingCount = approvers.filter(a => a.status === "pendiente").length;
  
  let approvalStatus: StepStatus = "pending";
  let approvalDescription = "Esperando aprobaciones";
  
  if (rejectedCount > 0) {
    approvalStatus = "failed";
    approvalDescription = `${rejectedCount} rechazo${rejectedCount > 1 ? 's' : ''}`;
  } else if (approvedCount > 0 && pendingCount === 0) {
    approvalStatus = "completed";
    approvalDescription = "Todas las aprobaciones completadas";
  } else if (approvedCount > 0) {
    approvalStatus = "in_progress";
    approvalDescription = `${approvedCount}/${approvers.length} aprobaciones`;
  } else if (request.status === "borrador") {
    approvalStatus = "pending";
    approvalDescription = "La solicitud debe enviarse a aprobación";
  }

  // Show approval step only if there are approvers
  // For fast-track without approvers, this step is not needed (already handled in step 2)
  if (hasApprovers) {
    steps.push({
      id: "approvals",
      label: "Proceso de Aprobación",
      icon: CheckCircle2,
      status: approvalStatus,
      description: approvalDescription,
    });
  }

  // Step 5: Execution (Jenkins or Dataproc depending on request type)
  const isDataprocRequest = request.tipo_solicitud === "DATAPROC";
  
  if (isDataprocRequest) {
    // Dataproc automation step
    const dataprocStatus = request.dataproc_payload?.dataproc_status;
    const dataprocStepStatus = getDataprocStepStatus(dataprocStatus, request.status);
    
    let dataprocLabel = "Automatización Dataproc";
    let dataprocDescription = "Pendiente de ejecución";
    
    if (dataprocStatus) {
      switch (dataprocStatus.estado) {
        case "encendido_solicitado":
          dataprocLabel = "Encendido Solicitado";
          dataprocDescription = dataprocStatus.mensaje || "El clúster está siendo encendido";
          break;
        case "en_proceso":
          dataprocLabel = "Encendido en Progreso";
          dataprocDescription = dataprocStatus.mensaje || "Enviando solicitud a GCP...";
          break;
        case "error":
          dataprocLabel = "Error en Automatización";
          dataprocDescription = dataprocStatus.mensaje || "Error al procesar la solicitud";
          break;
        case "apagado":
          dataprocLabel = "Clúster Apagado";
          dataprocDescription = "El clúster ha sido apagado";
          break;
        default:
          dataprocDescription = "Esperando aprobación para ejecutar";
      }
    } else if (request.status === "aprobada") {
      dataprocDescription = "Esperando ejecución automática";
    }
    
    steps.push({
      id: "dataproc",
      label: dataprocLabel,
      icon: Cloud,
      status: dataprocStepStatus,
      description: dataprocDescription,
      subItems: request.dataproc_payload?.cluster_name ? [
        {
          label: `Clúster: ${request.dataproc_payload.cluster_name}`,
          status: dataprocStepStatus,
          description: dataprocStatus?.estado || "Pendiente",
        },
      ] : undefined,
    });
  } else {
    // Jenkins deployment step (original logic)
    const jenkinsStatus = getJenkinsStepStatus(request.jenkins_status, request.status);
    const jenkinsLabel = request.jenkins_status === "SUCCESS" 
      ? "Despliegue Completado"
      : request.jenkins_status === "RUNNING" || request.jenkins_status === "BUILDING"
      ? "Despliegue en Progreso"
      : request.jenkins_status === "FAILURE" || request.jenkins_status === "ERROR"
      ? "Despliegue Fallido"
      : "Despliegue Jenkins";

    let jenkinsDescription = "Pendiente de ejecución";
    if (request.jenkins_status === "SUCCESS") {
      jenkinsDescription = "El despliegue se ejecutó correctamente";
    } else if (request.jenkins_status === "RUNNING" || request.jenkins_status === "BUILDING") {
      jenkinsDescription = "El despliegue está en ejecución";
    } else if (request.jenkins_status === "FAILURE" || request.jenkins_status === "ERROR") {
      jenkinsDescription = "El despliegue falló";
    } else if (request.scheduled_at) {
      jenkinsDescription = `Programado para ${format(new Date(request.scheduled_at), "dd/MM/yyyy HH:mm", { locale: es })}`;
    } else if (request.status === "aprobada") {
      jenkinsDescription = "Esperando a ser recogido por Jenkins";
    }

    steps.push({
      id: "jenkins",
      label: jenkinsLabel,
      icon: Server,
      status: jenkinsStatus,
      description: jenkinsDescription,
      timestamp: request.jenkins_updated_at,
      subItems: request.jenkins_job ? [
        {
          label: `Job: ${request.jenkins_job}`,
          status: jenkinsStatus,
          description: request.jenkins_status || "Pendiente",
        },
      ] : undefined,
    });
  }

  // Step 6: Final Status
  let finalStatus: StepStatus = "pending";
  let finalDescription = "Proceso en curso";
  
  if (request.status === "ejecutada_ok") {
    finalStatus = "completed";
    finalDescription = "Solicitud ejecutada exitosamente";
  } else if (request.status === "ejecutada_error") {
    finalStatus = "failed";
    finalDescription = "La ejecución tuvo errores";
  } else if (request.status === "rechazada") {
    finalStatus = "failed";
    finalDescription = "Solicitud rechazada";
  } else if (isDataprocRequest) {
    // For Dataproc, check dataproc_status instead of jenkins_status
    const dataprocStatus = request.dataproc_payload?.dataproc_status;
    if (dataprocStatus?.estado === "encendido_solicitado") {
      finalStatus = "completed";
      finalDescription = "Encendido del clúster solicitado exitosamente";
    } else if (dataprocStatus?.estado === "error") {
      finalStatus = "failed";
      finalDescription = "Error en la automatización Dataproc";
    }
  } else if (request.jenkins_status === "SUCCESS") {
    // If Jenkins succeeded, the process is complete regardless of approval status
    finalStatus = "completed";
    finalDescription = isFastTrack ? "Aprobación rápida completada" : "Proceso completado";
  } else if (request.jenkins_status === "FAILURE" || request.jenkins_status === "ERROR") {
    finalStatus = "failed";
    finalDescription = "El despliegue falló";
  }

  steps.push({
    id: "final",
    label: "Estado Final",
    icon: Flag,
    status: finalStatus,
    description: finalDescription,
  });

  // Calculate overall progress (skipped steps count as completed for progress)
  const completedSteps = steps.filter(s => s.status === "completed" || s.status === "skipped").length;
  const progressPercentage = Math.round((completedSteps / steps.length) * 100);

  return (
    <Card className="shadow-card">
      <CardHeader>
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Flag className="h-5 w-5" />
              Progreso de la Solicitud
            </CardTitle>
            <CardDescription>
              Seguimiento de cada etapa del proceso
            </CardDescription>
          </div>
          <div className="text-right">
            <div className="text-2xl font-bold text-primary">{progressPercentage}%</div>
            <div className="text-xs text-muted-foreground">Completado</div>
          </div>
        </div>
        {/* Progress bar */}
        <div className="mt-4 h-2 bg-muted rounded-full overflow-hidden">
          <div 
            className="h-full bg-primary transition-all duration-500 ease-out rounded-full"
            style={{ width: `${progressPercentage}%` }}
          />
        </div>
      </CardHeader>
      <CardContent>
        <div className="space-y-1">
          {steps.map((step, index) => {
            const styles = statusStyles[step.status];
            const StatusIcon = styles.icon;
            const StepIcon = step.icon;
            const isLast = index === steps.length - 1;

            return (
              <div key={step.id} className="relative">
                {/* Connector line */}
                {!isLast && (
                  <div 
                    className={cn(
                      "absolute left-5 top-12 w-0.5 h-full -translate-x-1/2",
                      step.status === "completed" ? "bg-success/50" : "bg-border"
                    )}
                    style={{ height: 'calc(100% - 2rem)' }}
                  />
                )}
                
                <div className={cn(
                  "relative p-4 rounded-lg transition-all",
                  styles.bg
                )}>
                  <div className="flex items-start gap-4">
                    {/* Step icon with status indicator */}
                    <div className="relative flex-shrink-0">
                      <div className={cn(
                        "w-10 h-10 rounded-full flex items-center justify-center",
                        step.status === "completed" ? "bg-success" :
                        step.status === "in_progress" ? "bg-warning" :
                        step.status === "failed" ? "bg-destructive" :
                        "bg-muted-foreground/20"
                      )}>
                        <StepIcon className={cn(
                          "h-5 w-5",
                          step.status === "completed" || step.status === "in_progress" || step.status === "failed"
                            ? "text-white"
                            : "text-muted-foreground"
                        )} />
                      </div>
                      {/* Status badge */}
                      <div className={cn(
                        "absolute -bottom-1 -right-1 w-5 h-5 rounded-full flex items-center justify-center border-2 border-background",
                        step.status === "completed" ? "bg-success" :
                        step.status === "in_progress" ? "bg-warning" :
                        step.status === "failed" ? "bg-destructive" :
                        "bg-muted"
                      )}>
                        <StatusIcon className="h-3 w-3 text-white" />
                      </div>
                    </div>

                    {/* Step content */}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <h4 className={cn("font-semibold", styles.textColor)}>
                          {step.label}
                        </h4>
                        <Badge variant={
                          step.status === "completed" ? "default" :
                          step.status === "in_progress" ? "secondary" :
                          step.status === "failed" ? "destructive" :
                          "outline"
                        } className="flex-shrink-0">
                          {step.status === "completed" ? "Completado" :
                           step.status === "in_progress" ? "En Progreso" :
                           step.status === "failed" ? "Fallido" :
                           step.status === "skipped" ? "Omitido" :
                           "Pendiente"}
                        </Badge>
                      </div>
                      <p className="text-sm text-muted-foreground mt-1">
                        {step.description}
                      </p>
                      {step.timestamp && (
                        <p className="text-xs text-muted-foreground mt-1">
                          {format(new Date(step.timestamp), "dd/MM/yyyy HH:mm", { locale: es })}
                        </p>
                      )}

                      {/* Sub-items */}
                      {step.subItems && step.subItems.length > 0 && (
                        <div className="mt-3 space-y-2 pl-2 border-l-2 border-border/50">
                          {step.subItems.map((item, itemIndex) => {
                            const itemStyles = statusStyles[item.status];
                            const ItemIcon = itemStyles.icon;
                            return (
                              <div key={itemIndex} className="flex items-center gap-2 py-1">
                                <ItemIcon className={cn("h-4 w-4 flex-shrink-0", itemStyles.iconColor)} />
                                <span className={cn("text-sm", itemStyles.textColor)}>{item.label}</span>
                                <span className="text-xs text-muted-foreground">— {item.description}</span>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Summary cards */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-6 pt-6 border-t">
          <div className="text-center p-3 bg-muted/50 rounded-lg">
            <div className="text-2xl font-bold text-success">
              {steps.filter(s => s.status === "completed").length}
            </div>
            <div className="text-xs text-muted-foreground">Completados</div>
          </div>
          <div className="text-center p-3 bg-muted/50 rounded-lg">
            <div className="text-2xl font-bold text-warning">
              {steps.filter(s => s.status === "in_progress").length}
            </div>
            <div className="text-xs text-muted-foreground">En Progreso</div>
          </div>
          <div className="text-center p-3 bg-muted/50 rounded-lg">
            <div className="text-2xl font-bold text-muted-foreground">
              {steps.filter(s => s.status === "pending").length}
            </div>
            <div className="text-xs text-muted-foreground">Pendientes</div>
          </div>
          <div className="text-center p-3 bg-muted/50 rounded-lg">
            <div className="text-2xl font-bold text-destructive">
              {steps.filter(s => s.status === "failed").length}
            </div>
            <div className="text-xs text-muted-foreground">Fallidos</div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

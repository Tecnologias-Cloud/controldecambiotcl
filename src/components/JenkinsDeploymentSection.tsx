import { 
  ExternalLink, 
  Server,
  Clock,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Loader2,
  Calendar,
  Play,
  Zap
} from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { format } from "date-fns";
import { es } from "date-fns/locale";

interface JenkinsDeploymentSectionProps {
  changeRequestId: string;
  requestNumber: number;
  projectCode: string | null;
  environment: string;
  requestStatus: string;
  versionTag: string;
  scheduledAt: string | null;
  // Jenkins fields from change_requests table
  jenkinsStatus: string | null;
  jenkinsJob: string | null;
  jenkinsBuild: number | null;
  jenkinsUrl: string | null;
  jenkinsMessage: string | null;
  jenkinsUpdatedAt: string | null;
  // Jenkins job configured for this project/environment (from projects table)
  configuredJenkinsJob?: string | null;
  // Fast Track fields
  isFastTrack?: boolean;
  approversCount?: number;
}

const jenkinsStatusConfig: Record<string, { label: string; variant: "default" | "secondary" | "destructive" | "outline"; icon: any }> = {
  PENDING: { label: "Pendiente", variant: "outline", icon: Clock },
  TRIGGERED: { label: "Disparado", variant: "secondary", icon: Loader2 },
  RUNNING: { label: "En ejecución", variant: "secondary", icon: Loader2 },
  SUCCESS: { label: "Exitoso", variant: "default", icon: CheckCircle2 },
  FAILED: { label: "Fallido", variant: "destructive", icon: XCircle },
};

// Define supported environments for Jenkins
const JENKINS_QA_ENVIRONMENTS = ["QA Chile", "QA España"];
const JENKINS_PROD_ENVIRONMENTS = ["Producción Chile", "Producción España"];
const ALL_JENKINS_ENVIRONMENTS = [...JENKINS_QA_ENVIRONMENTS, ...JENKINS_PROD_ENVIRONMENTS];

// Helper functions
const isQAEnvironment = (env: string) => JENKINS_QA_ENVIRONMENTS.includes(env);
const isProductionEnvironment = (env: string) => JENKINS_PROD_ENVIRONMENTS.includes(env);

export default function JenkinsDeploymentSection({
  changeRequestId,
  requestNumber,
  projectCode,
  environment,
  requestStatus,
  versionTag,
  scheduledAt,
  jenkinsStatus,
  jenkinsJob,
  jenkinsBuild,
  jenkinsUrl,
  jenkinsMessage,
  jenkinsUpdatedAt,
  configuredJenkinsJob,
  isFastTrack = false,
  approversCount = 0
}: JenkinsDeploymentSectionProps) {
  // Check if Jenkins is applicable for this project/environment
  const isJenkinsApplicable = ALL_JENKINS_ENVIRONMENTS.includes(environment);
  const isQA = isQAEnvironment(environment);
  const isProduction = isProductionEnvironment(environment);
  
  // Fast Track logic: if fast_track=true AND no approvers, it can deploy without waiting for approval
  const isFastTrackNoApprovers = isFastTrack && approversCount === 0;
  
  // For production, we need the request to be approved OR be a fast track with no approvers
  const canDeployProduction = isProduction && (requestStatus === "aprobada" || isFastTrackNoApprovers);
  const isWaitingForApproval = isProduction && requestStatus !== "aprobada" && !isFastTrackNoApprovers;

  // If Jenkins is not applicable for this environment
  if (!isJenkinsApplicable) {
    return (
      <Card className="shadow-card">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Server className="h-5 w-5" />
            Orquestación Jenkins
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-muted-foreground text-sm">
            Esta solicitud no usa despliegue automático en Jenkins para este proyecto/entorno.
          </p>
          <p className="text-muted-foreground text-xs mt-1">
            Entornos soportados: {ALL_JENKINS_ENVIRONMENTS.join(", ")}
          </p>
        </CardContent>
      </Card>
    );
  }

  const statusInfo = jenkinsStatus ? jenkinsStatusConfig[jenkinsStatus] || jenkinsStatusConfig.PENDING : jenkinsStatusConfig.PENDING;
  const StatusIcon = statusInfo.icon;
  const changeId = `CC-${requestNumber}`;

  const buildJenkinsUrl = () => {
    if (jenkinsJob && jenkinsBuild) {
      return `/job/${jenkinsJob}/${jenkinsBuild}/`;
    }
    return null;
  };

  const jenkinsLink = buildJenkinsUrl();
  const displayJob = jenkinsJob || configuredJenkinsJob;

  return (
    <Card className="shadow-card">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Server className="h-5 w-5" />
          Orquestación Jenkins {isQA ? "(QA)" : "(Producción)"}
        </CardTitle>
        <CardDescription>
          {isQA 
            ? "Despliegue en entorno de pruebas"
            : "Jenkins consulta Supabase para obtener solicitudes aprobadas"}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* For QA environments */}
        {isQA && (
          <div className="bg-primary/10 border border-primary/30 rounded-lg p-4">
            <div className="flex items-start gap-2">
              <Play className="h-5 w-5 text-primary shrink-0 mt-0.5" />
              <div className="text-sm">
                <p className="font-medium text-primary">Entorno QA - Despliegue disponible</p>
                <p className="text-muted-foreground mt-1">
                  Esta solicitud puede ejecutar despliegues en Jenkins QA para este proyecto y entorno.
                </p>
                {displayJob && (
                  <p className="text-xs mt-2">
                    Job configurado: <code className="bg-muted px-1 rounded">{displayJob}</code>
                  </p>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Fast Track with no approvers - can deploy immediately */}
        {isProduction && isFastTrackNoApprovers && (
          <div className="bg-success/10 border border-success/30 rounded-lg p-4">
            <div className="flex items-start gap-2">
              <Zap className="h-5 w-5 text-success shrink-0 mt-0.5" />
              <div className="text-sm">
                <p className="font-medium text-success">FAST TRACK habilitado</p>
                <p className="text-muted-foreground mt-1">
                  Esta solicitud no requiere aprobadores. Jenkins puede ejecutar el despliegue automáticamente cuando detecte esta solicitud.
                </p>
                {displayJob && (
                  <p className="text-xs mt-2">
                    Job configurado: <code className="bg-muted px-1 rounded">{displayJob}</code>
                  </p>
                )}
              </div>
            </div>
          </div>
        )}

        {/* For Production environments waiting for approval (NOT fast track without approvers) */}
        {isWaitingForApproval && (
          <div className="bg-warning/10 border border-warning/30 rounded-lg p-4">
            <div className="flex items-start gap-2">
              <AlertTriangle className="h-5 w-5 text-warning shrink-0 mt-0.5" />
              <div className="text-sm">
                <p className="font-medium text-warning">Pendiente de aprobación</p>
                <p className="text-muted-foreground mt-1">
                  Para habilitar el despliegue automático en Jenkins Producción, primero la solicitud debe estar aprobada.
                </p>
                <p className="text-xs mt-2 text-muted-foreground">
                  Estado actual: <span className="font-medium">{requestStatus}</span>
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Status and details panel - shown when Jenkins is active or for approved production requests */}
        {(jenkinsStatus || canDeployProduction || isQA) && (
          <div className="bg-muted/50 rounded-lg p-4 space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium">Estado Jenkins</span>
              <Badge variant={statusInfo.variant} className="gap-1">
                <StatusIcon className={`h-3 w-3 ${jenkinsStatus === 'RUNNING' || jenkinsStatus === 'TRIGGERED' ? 'animate-spin' : ''}`} />
                {statusInfo.label}
              </Badge>
            </div>

            <div className="grid grid-cols-2 gap-3 text-sm">
              <div>
                <span className="text-muted-foreground">Change ID:</span>
                <p className="font-mono font-medium">{changeId}</p>
              </div>
              <div>
                <span className="text-muted-foreground">Release Tag:</span>
                <p className="font-mono font-medium">{versionTag}</p>
              </div>
              <div>
                <span className="text-muted-foreground">Estado solicitud:</span>
                <p className="font-medium capitalize">{requestStatus.replace(/_/g, ' ')}</p>
              </div>
              <div>
                <span className="text-muted-foreground">Entorno:</span>
                <p className="font-medium">{environment}</p>
              </div>
              {scheduledAt && (
                <div className="col-span-2">
                  <span className="text-muted-foreground">Programado para:</span>
                  <p className="font-medium flex items-center gap-1">
                    <Calendar className="h-3 w-3" />
                    {format(new Date(scheduledAt), "dd/MM/yyyy HH:mm", { locale: es })}
                  </p>
                </div>
              )}
            </div>

            {displayJob && (
              <div className="pt-2 border-t border-border/50">
                <div className="grid grid-cols-2 gap-3 text-sm">
                  <div>
                    <span className="text-muted-foreground">Jenkins Job:</span>
                    <p className="font-mono text-xs break-all">{displayJob}</p>
                  </div>
                  {jenkinsBuild && (
                    <div>
                      <span className="text-muted-foreground">Build #:</span>
                      <p className="font-mono font-medium">{jenkinsBuild}</p>
                    </div>
                  )}
                </div>
              </div>
            )}

            {jenkinsMessage && (
              <div className="pt-2 border-t border-border/50">
                <span className="text-sm text-muted-foreground">Mensaje:</span>
                <p className="text-sm mt-1 bg-background rounded p-2 font-mono text-xs">
                  {jenkinsMessage}
                </p>
              </div>
            )}

            {jenkinsLink && (
              <div className="pt-2">
                <Button 
                  variant="outline" 
                  size="sm"
                  className="w-full gap-2"
                  onClick={() => {
                    navigator.clipboard.writeText(jenkinsLink);
                    alert(`Ruta del build copiada:\n${jenkinsLink}\n\nAbre tu Jenkins interno y navega a esta ruta.`);
                  }}
                >
                  <ExternalLink className="h-4 w-4" />
                  Ver Build en Jenkins
                </Button>
                <p className="text-xs text-muted-foreground text-center mt-1">
                  Ruta: {jenkinsLink}
                </p>
              </div>
            )}
          </div>
        )}

        {/* Last update timestamp */}
        <div className="bg-muted/30 rounded-lg p-3">
          <div className="flex items-center gap-2 text-sm">
            <Clock className="h-4 w-4 text-muted-foreground" />
            <span className="text-muted-foreground">Última actualización de Jenkins:</span>
          </div>
          {jenkinsUpdatedAt ? (
            <p className="text-sm font-medium mt-1 ml-6">
              {format(new Date(jenkinsUpdatedAt), "dd/MM/yyyy HH:mm:ss", { locale: es })}
            </p>
          ) : (
            <p className="text-sm text-muted-foreground mt-1 ml-6">
              Jenkins aún no ha consultado esta solicitud
            </p>
          )}
        </div>

        {/* Info note */}
        <div className="text-xs text-muted-foreground bg-muted/20 rounded p-2">
          <AlertTriangle className="h-3 w-3 inline mr-1" />
          Los despliegues son ejecutados por Jenkins en red privada. 
          Lovable solo muestra el estado reportado por Jenkins.
        </div>
      </CardContent>
    </Card>
  );
}

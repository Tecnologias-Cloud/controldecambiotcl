import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { 
  Server, 
  Clock, 
  CheckCircle2, 
  AlertCircle, 
  Loader2,
  Cloud,
  Timer,
  Zap,
  CalendarClock
} from "lucide-react";
import { format } from "date-fns";
import { es } from "date-fns/locale";
import { DATAPROC_CLUSTERS, DataprocPayload, DataprocStartMode } from "./DataprocFields";

interface DataprocStatus {
  estado: "pendiente" | "en_proceso" | "encendido_solicitado" | "error" | "apagado" | "programado_pendiente";
  mensaje: string;
  ventana_real?: {
    inicio: string;
    fin: string;
    duracion_minutos: number;
  };
  http_response_code?: number;
  http_response_body?: unknown;
  ultimo_intento?: string;
}

interface DataprocStatusSectionProps {
  requestNumber: number;
  environment: string;
  requestStatus: string;
  payload: DataprocPayload & { 
    dataproc_status?: DataprocStatus;
    ventana_real?: {
      inicio: string;
      fin: string;
      duracion_minutos: number;
    };
    modo_inicio?: DataprocStartMode;
  };
}

const statusConfig: Record<string, { 
  label: string; 
  color: string; 
  icon: React.ElementType;
  bgColor: string;
}> = {
  pendiente: { 
    label: "Pendiente", 
    color: "text-muted-foreground", 
    icon: Clock,
    bgColor: "bg-muted" 
  },
  en_proceso: { 
    label: "En Proceso", 
    color: "text-blue-600", 
    icon: Loader2,
    bgColor: "bg-blue-50 dark:bg-blue-950" 
  },
  encendido_solicitado: { 
    label: "Encendido Solicitado", 
    color: "text-green-600", 
    icon: CheckCircle2,
    bgColor: "bg-green-50 dark:bg-green-950" 
  },
  error: { 
    label: "Error", 
    color: "text-destructive", 
    icon: AlertCircle,
    bgColor: "bg-destructive/10" 
  },
  apagado: { 
    label: "Apagado", 
    color: "text-muted-foreground", 
    icon: Server,
    bgColor: "bg-muted" 
  },
  programado_pendiente: { 
    label: "Programado", 
    color: "text-amber-600", 
    icon: Clock,
    bgColor: "bg-amber-50 dark:bg-amber-950" 
  },
};

export default function DataprocStatusSection({ 
  requestNumber,
  environment,
  requestStatus,
  payload 
}: DataprocStatusSectionProps) {
  const cluster = DATAPROC_CLUSTERS.find(c => c.code === payload.codigo_cluster);
  const dataprocStatus = payload.dataproc_status;
  const ventanaReal = payload.ventana_real || dataprocStatus?.ventana_real;
  const modoInicio = payload.modo_inicio || "inmediato";
  
  const currentStatus = dataprocStatus?.estado || "pendiente";
  const statusInfo = statusConfig[currentStatus] || statusConfig.pendiente;
  const StatusIcon = statusInfo.icon;

  const formatDateTime = (isoString: string) => {
    if (!isoString) return "—";
    try {
      return format(new Date(isoString), "dd/MM/yyyy HH:mm", { locale: es });
    } catch {
      return isoString;
    }
  };

  // Determine if automation should have triggered
  const shouldHaveTriggered = requestStatus === "aprobada" || 
                               requestStatus === "ejecutada_ok" || 
                               requestStatus === "ejecutada_error";

  return (
    <Card className="shadow-card">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Cloud className="h-5 w-5 text-primary" />
          Automatización Dataproc (GCP)
        </CardTitle>
        <CardDescription>
          Control de encendido/apagado de clúster Dataproc
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {/* Status Alert */}
        {requestStatus === "aprobada" && currentStatus === "pendiente" && (
          <Alert className="border-blue-200 bg-blue-50 dark:bg-blue-950">
            <Zap className="h-4 w-4 text-blue-600" />
            <AlertTitle className="text-blue-600">Automatización en Cola</AlertTitle>
            <AlertDescription>
              La solicitud fue aprobada. La automatización se ejecutará automáticamente 
              cuando el trigger de base de datos la procese.
            </AlertDescription>
          </Alert>
        )}

        {currentStatus === "programado_pendiente" && (
          <Alert className="border-amber-200 bg-amber-50 dark:bg-amber-950">
            <CalendarClock className="h-4 w-4 text-amber-600" />
            <AlertTitle className="text-amber-600">Inicio Programado</AlertTitle>
            <AlertDescription>
              {dataprocStatus?.mensaje || "El clúster se encenderá automáticamente en la fecha/hora programada."}
            </AlertDescription>
          </Alert>
        )}

        {currentStatus === "en_proceso" && (
          <Alert className="border-blue-200 bg-blue-50 dark:bg-blue-950">
            <Loader2 className="h-4 w-4 text-blue-600 animate-spin" />
            <AlertTitle className="text-blue-600">Procesando</AlertTitle>
            <AlertDescription>
              {dataprocStatus?.mensaje || "Enviando solicitud al Cloud Function de GCP..."}
            </AlertDescription>
          </Alert>
        )}

        {currentStatus === "encendido_solicitado" && (
          <Alert className="border-green-200 bg-green-50 dark:bg-green-950">
            <CheckCircle2 className="h-4 w-4 text-green-600" />
            <AlertTitle className="text-green-600">Encendido Solicitado</AlertTitle>
            <AlertDescription>
              {dataprocStatus?.mensaje || "El clúster está siendo encendido por GCP."}
              {dataprocStatus?.http_response_code && (
                <span className="ml-2 text-xs opacity-75">
                  (HTTP {dataprocStatus.http_response_code})
                </span>
              )}
            </AlertDescription>
          </Alert>
        )}

        {currentStatus === "error" && (
          <Alert variant="destructive">
            <AlertCircle className="h-4 w-4" />
            <AlertTitle>Error en Automatización</AlertTitle>
            <AlertDescription>
              {dataprocStatus?.mensaje || "Ocurrió un error al procesar la solicitud."}
              {dataprocStatus?.http_response_code && (
                <span className="ml-2 text-xs opacity-75">
                  (HTTP {dataprocStatus.http_response_code})
                </span>
              )}
            </AlertDescription>
          </Alert>
        )}

        {/* Main Status Card */}
        <div className={`rounded-lg p-4 ${statusInfo.bgColor}`}>
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <StatusIcon className={`h-5 w-5 ${statusInfo.color} ${currentStatus === "en_proceso" ? "animate-spin" : ""}`} />
              <span className={`font-medium ${statusInfo.color}`}>{statusInfo.label}</span>
            </div>
            <div className="flex items-center gap-2">
              <Badge variant="secondary" className="text-xs">
                {modoInicio === "inmediato" ? "⚡ Inmediato" : "📅 Programado"}
              </Badge>
              <Badge variant="outline">CC-{requestNumber}</Badge>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 text-sm">
            <div>
              <p className="text-muted-foreground">Clúster</p>
              <p className="font-medium">{cluster?.label || payload.codigo_cluster}</p>
            </div>
            <div>
              <p className="text-muted-foreground">Entorno</p>
              <p className="font-medium">{environment}</p>
            </div>
            <div>
              <p className="text-muted-foreground">Proyecto GCP</p>
              <p className="font-mono text-xs">{payload.project_id}</p>
            </div>
            <div>
              <p className="text-muted-foreground">Región</p>
              <p className="font-medium">{payload.region}</p>
            </div>
          </div>
        </div>

        {/* Ventana Real (calculated window) */}
        {ventanaReal && (
          <div className="rounded-lg border p-4">
            <div className="flex items-center gap-2 mb-3">
              <Timer className="h-4 w-4 text-primary" />
              <span className="font-medium">Ventana de Uso Calculada</span>
            </div>
            <div className="grid grid-cols-3 gap-4 text-sm">
              <div>
                <p className="text-muted-foreground">Inicio</p>
                <p className="font-medium">{formatDateTime(ventanaReal.inicio)}</p>
              </div>
              <div>
                <p className="text-muted-foreground">Fin (auto-apagado)</p>
                <p className="font-medium">{formatDateTime(ventanaReal.fin)}</p>
              </div>
              <div>
                <p className="text-muted-foreground">Duración</p>
                <p className="font-medium">{ventanaReal.duracion_minutos} minutos</p>
              </div>
            </div>
            <p className="text-xs text-muted-foreground mt-2">
              * El clúster se apagará automáticamente al cumplirse la ventana
            </p>
          </div>
        )}

        {/* Last Attempt Info */}
        {dataprocStatus?.ultimo_intento && (
          <div className="text-xs text-muted-foreground flex items-center gap-1">
            <Clock className="h-3 w-3" />
            Último intento: {formatDateTime(dataprocStatus.ultimo_intento)}
          </div>
        )}

        {/* Info about automation flow */}
        {!shouldHaveTriggered && (
          <div className="text-sm text-muted-foreground p-3 bg-muted/50 rounded-lg">
            <p className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4" />
              La automatización Dataproc se ejecuta automáticamente cuando la solicitud 
              pasa a estado "Aprobada".
            </p>
          </div>
        )}

        {/* Technical Details (collapsed by default for errors) */}
        {currentStatus === "error" && dataprocStatus?.http_response_body && (
          <details className="text-xs">
            <summary className="cursor-pointer text-muted-foreground hover:text-foreground">
              Ver detalles técnicos del error
            </summary>
            <pre className="mt-2 p-2 bg-muted rounded overflow-x-auto">
              {JSON.stringify(dataprocStatus.http_response_body, null, 2)}
            </pre>
          </details>
        )}
      </CardContent>
    </Card>
  );
}

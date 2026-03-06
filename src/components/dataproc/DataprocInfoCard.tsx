import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Server, Clock, Power, PowerOff } from "lucide-react";
import { format } from "date-fns";
import { es } from "date-fns/locale";
import { DATAPROC_CLUSTERS, DataprocPayload, DataprocStartMode } from "./DataprocFields";

interface DataprocInfoCardProps {
  payload: DataprocPayload & { modo_inicio?: DataprocStartMode };
}

export default function DataprocInfoCard({ payload }: DataprocInfoCardProps) {
  const cluster = DATAPROC_CLUSTERS.find(c => c.code === payload.codigo_cluster);
  const modoInicio = payload.modo_inicio || "inmediato";
  const formatDateTime = (isoString: string) => {
    if (!isoString) return "—";
    try {
      return format(new Date(isoString), "dd/MM/yyyy HH:mm", { locale: es });
    } catch {
      return isoString;
    }
  };

  const isStartOperation = payload.tipo_operacion === "start_with_autostop";

  return (
    <Card className="border-primary/20 bg-primary/5">
      <CardHeader className="pb-3">
        <CardTitle className="text-lg flex items-center gap-2">
          <Server className="h-5 w-5 text-primary" />
          Operación Dataproc
          <Badge variant={isStartOperation ? "default" : "secondary"} className="ml-auto">
            {isStartOperation ? (
              <>
                <Power className="h-3 w-3 mr-1" />
                Encender
              </>
            ) : (
              <>
                <PowerOff className="h-3 w-3 mr-1" />
                Apagar
              </>
            )}
          </Badge>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
          <div>
            <p className="text-muted-foreground">Entorno / Clúster</p>
            <p className="font-medium">{cluster?.label || payload.codigo_cluster}</p>
          </div>
          <div>
            <p className="text-muted-foreground">Nombre del clúster GCP</p>
            <p className="font-mono text-xs bg-muted px-2 py-1 rounded">{payload.cluster_name}</p>
          </div>
          <div>
            <p className="text-muted-foreground">Proyecto GCP</p>
            <p className="font-medium">{payload.project_id}</p>
          </div>
          <div>
            <p className="text-muted-foreground">Región</p>
            <p className="font-medium">{payload.region}</p>
          </div>
        </div>

        {isStartOperation && (
          <div className="border-t pt-3 mt-3">
            <div className="flex items-center gap-2 mb-2">
              <Clock className="h-4 w-4 text-muted-foreground" />
              <span className="text-sm font-medium">
                {modoInicio === "inmediato" ? "Inicio inmediato" : "Ventana de uso solicitada"}
              </span>
              <Badge variant="secondary" className="text-xs">
                {modoInicio === "inmediato" ? "⚡ Inmediato" : "📅 Programado"}
              </Badge>
            </div>
            {modoInicio === "inmediato" ? (
              <p className="text-sm text-muted-foreground">
                El clúster se encenderá inmediatamente al aprobarse la solicitud y se apagará automáticamente después de máximo 3 horas.
              </p>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-4 text-sm">
                  <div>
                    <p className="text-muted-foreground">Inicio</p>
                    <p className="font-medium">{formatDateTime(payload.inicio_solicitado)}</p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">Fin</p>
                    <p className="font-medium">{formatDateTime(payload.fin_solicitado)}</p>
                  </div>
                </div>
                <p className="text-xs text-muted-foreground mt-2 italic">
                  * El clúster se apagará automáticamente después de máximo 3 horas
                </p>
              </>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Info, Server, Zap, CalendarClock } from "lucide-react";

// Cluster configuration with internal codes and GCP details
export const DATAPROC_CLUSTERS = [
  {
    code: "qa_cl_ppp",
    label: "QA - Chile - PagoPlux",
    cluster_name: "nk-qa-clp-dataproc-cluster-ppp",
    project_id: "onst-npro-mps-pry-opsc-02",
    region: "southamerica-west1",
  },
  {
    code: "qa_es_mig",
    label: "QA - España - MIG",
    cluster_name: "onst-npro-mps-esp-clsr-mig-cargafin2",
    project_id: "onst-npro-mps-esp-01",
    region: "europe-southwest1",
  },
  {
    code: "qa_es_pcp",
    label: "QA - España - PCP final",
    cluster_name: "onst-npro-mps-esp-clsr-spk-pcp-final",
    project_id: "onst-npro-mps-esp-01",
    region: "europe-southwest1",
  },
  {
    code: "prd_cl",
    label: "PRODUCCIÓN - Chile - PagoPlux",
    cluster_name: "nk-ppci-clp-dataproc-cluster-rocky9",
    project_id: "onst-npro-mps-pry-opsc-02",
    region: "southamerica-west1",
  },
  {
    code: "prd_es",
    label: "PRODUCCIÓN - España - PCP final",
    cluster_name: "prod-esp-dataproc-cluster-rocky9-pcpfin2",
    project_id: "onst-npro-mps-esp-01",
    region: "europe-southwest1",
  },
];

export type DataprocOperationType = "start_with_autostop" | "stop";
export type DataprocStartMode = "inmediato" | "programado";

const MAX_HOURS = 3;

export interface DataprocPayload {
  codigo_cluster: string;
  cluster_name: string;
  project_id: string;
  region: string;
  tipo_operacion: DataprocOperationType;
  modo_inicio: DataprocStartMode;
  inicio_solicitado: string;
  fin_solicitado: string;
}

interface DataprocFieldsProps {
  clusterCode: string;
  operationType: DataprocOperationType;
  startMode: DataprocStartMode;
  startDateTime: string;
  endDateTime: string;
  onClusterChange: (code: string) => void;
  onOperationTypeChange: (type: DataprocOperationType) => void;
  onStartModeChange: (mode: DataprocStartMode) => void;
  onStartDateTimeChange: (datetime: string) => void;
  onEndDateTimeChange: (datetime: string) => void;
  errors?: {
    cluster?: string;
    operationType?: string;
    startDateTime?: string;
    endDateTime?: string;
  };
}

export default function DataprocFields({
  clusterCode,
  operationType,
  startMode,
  startDateTime,
  endDateTime,
  onClusterChange,
  onOperationTypeChange,
  onStartModeChange,
  onStartDateTimeChange,
  onEndDateTimeChange,
  errors,
}: DataprocFieldsProps) {
  const selectedCluster = DATAPROC_CLUSTERS.find(c => c.code === clusterCode);

  // Validate end > start (only for programado)
  const isDateRangeValid = startMode === "inmediato" || !startDateTime || !endDateTime || new Date(endDateTime) > new Date(startDateTime);

  // Check if duration exceeds max hours (for programado)
  const getDurationWarning = (): string | null => {
    if (startMode !== "programado" || !startDateTime || !endDateTime) return null;
    const start = new Date(startDateTime);
    const end = new Date(endDateTime);
    const diffMs = end.getTime() - start.getTime();
    const diffHours = diffMs / (1000 * 60 * 60);
    if (diffHours > MAX_HOURS) {
      return `La duración excede ${MAX_HOURS} horas. El clúster se apagará automáticamente a las ${MAX_HOURS} horas del inicio.`;
    }
    return null;
  };

  const durationWarning = getDurationWarning();

  return (
    <div className="space-y-6">
      {/* Cluster selector */}
      <div className="space-y-2">
        <Label htmlFor="cluster" className="flex items-center gap-2">
          <Server className="h-4 w-4" />
          Clúster / Entorno <span className="text-destructive">*</span>
        </Label>
        <Select value={clusterCode} onValueChange={onClusterChange}>
          <SelectTrigger className={errors?.cluster ? "border-destructive" : ""}>
            <SelectValue placeholder="Selecciona un clúster" />
          </SelectTrigger>
          <SelectContent>
            {DATAPROC_CLUSTERS.map(cluster => (
              <SelectItem key={cluster.code} value={cluster.code}>
                {cluster.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {errors?.cluster && <p className="text-sm text-destructive">{errors.cluster}</p>}
        
        {selectedCluster && (
          <div className="text-xs text-muted-foreground mt-1 p-2 bg-muted rounded">
            <p><strong>Nombre GCP:</strong> {selectedCluster.cluster_name}</p>
            <p><strong>Proyecto:</strong> {selectedCluster.project_id}</p>
            <p><strong>Región:</strong> {selectedCluster.region}</p>
          </div>
        )}
      </div>

      {/* Operation type */}
      <div className="space-y-2">
        <Label className="flex items-center gap-2">
          Tipo de operación <span className="text-destructive">*</span>
        </Label>
        <RadioGroup
          value={operationType}
          onValueChange={(v) => onOperationTypeChange(v as DataprocOperationType)}
          className="flex flex-col space-y-2"
        >
          <div className="flex items-center space-x-2">
            <RadioGroupItem value="start_with_autostop" id="start_with_autostop" />
            <Label htmlFor="start_with_autostop" className="cursor-pointer font-normal">
              Encender clúster (con apagado automático)
            </Label>
          </div>
          <div className="flex items-center space-x-2">
            <RadioGroupItem value="stop" id="stop" />
            <Label htmlFor="stop" className="cursor-pointer font-normal">
              Apagar clúster ahora
            </Label>
          </div>
        </RadioGroup>
        {errors?.operationType && <p className="text-sm text-destructive">{errors.operationType}</p>}
      </div>

      {/* Start mode + Time window - only for start operation */}
      {operationType === "start_with_autostop" && (
        <div className="space-y-4">
          {/* Start mode selector */}
          <div className="space-y-2">
            <Label className="text-base font-medium">Modo de inicio</Label>
            <RadioGroup
              value={startMode}
              onValueChange={(v) => onStartModeChange(v as DataprocStartMode)}
              className="grid grid-cols-1 md:grid-cols-2 gap-3"
            >
              <label
                htmlFor="modo_inmediato"
                className={`flex items-start gap-3 p-4 rounded-lg border-2 cursor-pointer transition-colors ${
                  startMode === "inmediato"
                    ? "border-primary bg-primary/5"
                    : "border-border hover:border-primary/40"
                }`}
              >
                <RadioGroupItem value="inmediato" id="modo_inmediato" className="mt-0.5" />
                <div>
                  <div className="flex items-center gap-2 font-medium">
                    <Zap className="h-4 w-4 text-primary" />
                    Inicio inmediato
                  </div>
                  <p className="text-xs text-muted-foreground mt-1">
                    El clúster se enciende inmediatamente al aprobarse la solicitud. 
                    Se apaga automáticamente después de {MAX_HOURS} horas.
                  </p>
                </div>
              </label>

              <label
                htmlFor="modo_programado"
                className={`flex items-start gap-3 p-4 rounded-lg border-2 cursor-pointer transition-colors ${
                  startMode === "programado"
                    ? "border-primary bg-primary/5"
                    : "border-border hover:border-primary/40"
                }`}
              >
                <RadioGroupItem value="programado" id="modo_programado" className="mt-0.5" />
                <div>
                  <div className="flex items-center gap-2 font-medium">
                    <CalendarClock className="h-4 w-4 text-primary" />
                    Inicio programado
                  </div>
                  <p className="text-xs text-muted-foreground mt-1">
                    El clúster se enciende en la fecha/hora que indiques. 
                    Se apaga automáticamente según la ventana (máx. {MAX_HOURS}h).
                  </p>
                </div>
              </label>
            </RadioGroup>
          </div>

          {/* Info alert */}
          <Alert>
            <Info className="h-4 w-4" />
            <AlertDescription>
              {startMode === "inmediato" 
                ? `El clúster se encenderá al ser aprobada la solicitud y se apagará automáticamente después de ${MAX_HOURS} horas.`
                : `El clúster se mantendrá encendido como máximo ${MAX_HOURS} horas. Si la ventana solicitada excede ese límite, se truncará automáticamente.`
              }
            </AlertDescription>
          </Alert>

          {/* Time window - only for programado */}
          {startMode === "programado" && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="startDateTime">
                  Fecha/hora inicio <span className="text-destructive">*</span>
                </Label>
                <Input
                  type="datetime-local"
                  id="startDateTime"
                  value={startDateTime}
                  onChange={(e) => onStartDateTimeChange(e.target.value)}
                  className={errors?.startDateTime ? "border-destructive" : ""}
                />
                {errors?.startDateTime && <p className="text-sm text-destructive">{errors.startDateTime}</p>}
              </div>

              <div className="space-y-2">
                <Label htmlFor="endDateTime">
                  Fecha/hora fin (auto-apagado) <span className="text-destructive">*</span>
                </Label>
                <Input
                  type="datetime-local"
                  id="endDateTime"
                  value={endDateTime}
                  onChange={(e) => onEndDateTimeChange(e.target.value)}
                  className={errors?.endDateTime || !isDateRangeValid ? "border-destructive" : ""}
                />
                {errors?.endDateTime && <p className="text-sm text-destructive">{errors.endDateTime}</p>}
                {!isDateRangeValid && !errors?.endDateTime && (
                  <p className="text-sm text-destructive">La fecha/hora de fin debe ser posterior al inicio</p>
                )}
              </div>
            </div>
          )}

          {/* Duration warning */}
          {durationWarning && (
            <Alert className="border-amber-200 bg-amber-50 dark:bg-amber-950">
              <Info className="h-4 w-4 text-amber-600" />
              <AlertDescription className="text-amber-800 dark:text-amber-200">
                {durationWarning}
              </AlertDescription>
            </Alert>
          )}
        </div>
      )}
    </div>
  );
}

// Helper function to build the payload
export function buildDataprocPayload(
  clusterCode: string,
  operationType: DataprocOperationType,
  startMode: DataprocStartMode,
  startDateTime: string,
  endDateTime: string
): DataprocPayload | null {
  const cluster = DATAPROC_CLUSTERS.find(c => c.code === clusterCode);
  if (!cluster) return null;

  return {
    codigo_cluster: clusterCode,
    cluster_name: cluster.cluster_name,
    project_id: cluster.project_id,
    region: cluster.region,
    tipo_operacion: operationType,
    modo_inicio: startMode,
    inicio_solicitado: startDateTime ? new Date(startDateTime).toISOString() : "",
    fin_solicitado: endDateTime ? new Date(endDateTime).toISOString() : "",
  };
}

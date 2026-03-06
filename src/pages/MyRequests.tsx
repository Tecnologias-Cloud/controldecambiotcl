import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { 
  Eye, 
  Loader2,
  FileText,
  Clock,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Plus,
  Zap,
  Filter,
  Trash2,
  Server,
  GitBranch
} from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { format } from "date-fns";
import { es } from "date-fns/locale";
import { toast } from "sonner";
import { DATAPROC_CLUSTERS } from "@/components/dataproc/DataprocFields";

interface ChangeRequest {
  id: string;
  request_number: number;
  version_tag: string;
  target_date: string;
  status: string;
  summary: string;
  created_at: string;
  is_fast_track: boolean;
  environment: string;
  tipo_solicitud: string | null;
  dataproc_payload: any | null;
  project: {
    name: string;
    code: string;
  };
}

const statusConfig: Record<string, { label: string; variant: "default" | "secondary" | "destructive" | "outline"; icon: any }> = {
  borrador: { label: "Borrador", variant: "secondary", icon: FileText },
  en_aprobacion: { label: "En Aprobación", variant: "default", icon: Clock },
  aprobada: { label: "Aprobada", variant: "default", icon: CheckCircle2 },
  rechazada: { label: "Rechazada", variant: "destructive", icon: XCircle },
  ejecutada_ok: { label: "Ejecutada OK", variant: "default", icon: CheckCircle2 },
  ejecutada_error: { label: "Ejecutada Error", variant: "destructive", icon: AlertCircle },
};

const environmentBadgeConfig: Record<string, { variant: "default" | "secondary" | "destructive" | "outline"; className?: string }> = {
  "QA Chile": { variant: "outline", className: "border-primary text-primary" },
  "QA España": { variant: "outline", className: "border-primary text-primary" },
  "Producción Chile": { variant: "destructive" },
  "Producción España": { variant: "destructive" },
};

export default function MyRequests() {
  const navigate = useNavigate();
  const { user, isAdmin, isGestor } = useAuth();
  const [requests, setRequests] = useState<ChangeRequest[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [environmentFilter, setEnvironmentFilter] = useState<string>("all");
  const [requestTypeFilter, setRequestTypeFilter] = useState<string>("cambios");
  const [deletingId, setDeletingId] = useState<string | null>(null);

  useEffect(() => {
    if (user) {
      fetchRequests();
    }
  }, [user, statusFilter, environmentFilter, requestTypeFilter]);

  const handleDeleteRequest = async (requestId: string) => {
    setDeletingId(requestId);
    try {
      const { error } = await supabase
        .from("change_requests")
        .delete()
        .eq("id", requestId);

      if (error) throw error;

      // Remove from local state immediately for instant UI feedback
      setRequests(prev => prev.filter(r => r.id !== requestId));
      toast.success("Solicitud eliminada correctamente");
    } catch (error: any) {
      toast.error("Error al eliminar la solicitud: " + error.message);
    } finally {
      setDeletingId(null);
    }
  };

  const fetchRequests = async () => {
    setIsLoading(true);
    
    let query = supabase
      .from("change_requests")
      .select(`
        id,
        request_number,
        version_tag,
        target_date,
        status,
        summary,
        created_at,
        is_fast_track,
        environment,
        tipo_solicitud,
        dataproc_payload,
        project:projects(name, code)
      `)
      .order("created_at", { ascending: false });

    // Admins and gestores see all requests; regular users see only their own
    if (!isAdmin && !isGestor) {
      query = query.eq("requester_id", user?.id);
    }

    // Filter by request type (CAMBIO vs DATAPROC)
    if (requestTypeFilter === "cambios") {
      query = query.or("tipo_solicitud.is.null,tipo_solicitud.eq.CAMBIO");
    } else if (requestTypeFilter === "dataproc") {
      query = query.eq("tipo_solicitud", "DATAPROC");
    }

    if (statusFilter !== "all") {
      query = query.eq("status", statusFilter as any);
    }

    // Environment filter
    if (environmentFilter === "qa") {
      query = query.or("environment.eq.QA Chile,environment.eq.QA España");
    } else if (environmentFilter === "prod") {
      query = query.or("environment.eq.Producción Chile,environment.eq.Producción España");
    } else if (environmentFilter !== "all") {
      query = query.eq("environment", environmentFilter);
    }

    const { data } = await query;
    
    if (data) {
      setRequests(data as any);
    }
    
    setIsLoading(false);
  };

  // Helper to get cluster name from dataproc_payload
  const getClusterLabel = (payload: any): string => {
    if (!payload?.codigo_cluster) return "—";
    const cluster = DATAPROC_CLUSTERS.find(c => c.code === payload.codigo_cluster);
    return cluster?.label || payload.codigo_cluster;
  };

  const StatusBadge = ({ status }: { status: string }) => {
    const config = statusConfig[status] || statusConfig.borrador;
    const Icon = config.icon;
    return (
      <Badge variant={config.variant} className="gap-1">
        <Icon className="h-3 w-3" />
        {config.label}
      </Badge>
    );
  };

  const EnvironmentBadge = ({ environment }: { environment: string }) => {
    const config = environmentBadgeConfig[environment] || { variant: "outline" as const };
    return (
      <Badge variant={config.variant} className={config.className}>
        {environment}
      </Badge>
    );
  };

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-foreground">
            {isAdmin || isGestor ? "Todas las Solicitudes" : "Mis Solicitudes"}
          </h1>
          <p className="text-muted-foreground">
            {isAdmin || isGestor 
              ? "Vista global de todas las solicitudes de cambio" 
              : "Gestiona tus solicitudes de cambio"}
          </p>
        </div>
        <Button onClick={() => navigate("/nueva-solicitud")} className="gradient-primary">
          <Plus className="mr-2 h-4 w-4" />
          Nueva Solicitud
        </Button>
      </div>

      <Card className="shadow-card">
        <CardHeader>
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div>
              <CardTitle>Listado de Solicitudes</CardTitle>
              <CardDescription>
                {requests.length} solicitud(es) encontrada(s)
              </CardDescription>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              {/* Environment filter toggle */}
              <div className="flex items-center gap-2">
                <Filter className="h-4 w-4 text-muted-foreground" />
                <ToggleGroup 
                  type="single" 
                  value={environmentFilter}
                  onValueChange={(value) => value && setEnvironmentFilter(value)}
                  className="justify-start"
                >
                  <ToggleGroupItem value="all" aria-label="Todos">
                    Todos
                  </ToggleGroupItem>
                  <ToggleGroupItem value="qa" aria-label="Solo QA" className="text-primary">
                    QA
                  </ToggleGroupItem>
                  <ToggleGroupItem value="prod" aria-label="Solo Producción" className="text-destructive">
                    Prod
                  </ToggleGroupItem>
                </ToggleGroup>
              </div>
              
              {/* Status filter */}
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="w-48">
                  <SelectValue placeholder="Filtrar por estado" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todos los estados</SelectItem>
                  <SelectItem value="borrador">Borrador</SelectItem>
                  <SelectItem value="en_aprobacion">En Aprobación</SelectItem>
                  <SelectItem value="aprobada">Aprobada</SelectItem>
                  <SelectItem value="rechazada">Rechazada</SelectItem>
                  <SelectItem value="ejecutada_ok">Ejecutada OK</SelectItem>
                  <SelectItem value="ejecutada_error">Ejecutada Error</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {/* Tabs for request type */}
          <Tabs value={requestTypeFilter} onValueChange={setRequestTypeFilter} className="mb-4">
            <TabsList>
              <TabsTrigger value="cambios" className="gap-2">
                <GitBranch className="h-4 w-4" />
                Cambios
              </TabsTrigger>
              <TabsTrigger value="dataproc" className="gap-2">
                <Server className="h-4 w-4" />
                Dataproc
              </TabsTrigger>
            </TabsList>
          </Tabs>

          {isLoading ? (
            <div className="flex items-center justify-center h-32">
              <Loader2 className="h-8 w-8 animate-spin text-primary" />
            </div>
          ) : requests.length === 0 ? (
            <div className="text-center py-12 text-muted-foreground">
              <FileText className="h-12 w-12 mx-auto mb-4 opacity-50" />
              <p>
                {requestTypeFilter === "dataproc" 
                  ? "No tienes solicitudes Dataproc" 
                  : "No tienes solicitudes de cambio"}
              </p>
              <Button 
                variant="outline" 
                className="mt-4"
                onClick={() => navigate("/nueva-solicitud")}
              >
                {requestTypeFilter === "dataproc" 
                  ? "Crear solicitud Dataproc" 
                  : "Crear tu primera solicitud"}
              </Button>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>ID</TableHead>
                  {requestTypeFilter === "dataproc" ? (
                    <TableHead>Clúster</TableHead>
                  ) : (
                    <TableHead>Proyecto</TableHead>
                  )}
                  <TableHead>Entorno</TableHead>
                  {requestTypeFilter !== "dataproc" && <TableHead>Versión</TableHead>}
                  <TableHead>Resumen</TableHead>
                  <TableHead>Fecha Objetivo</TableHead>
                  <TableHead>Estado</TableHead>
                  <TableHead className="text-right">Acciones</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {requests.map((request) => (
                  <TableRow key={request.id}>
                    <TableCell className="font-mono text-sm">
                      <div className="flex items-center gap-2">
                        #{request.request_number}
                        {request.is_fast_track && (
                          <Badge variant="outline" className="text-warning border-warning gap-1">
                            <Zap className="h-3 w-3" />
                            Fast
                          </Badge>
                        )}
                        {request.tipo_solicitud === "DATAPROC" && (
                          <Badge variant="outline" className="gap-1">
                            <Server className="h-3 w-3" />
                          </Badge>
                        )}
                      </div>
                    </TableCell>
                    {/* Show Cluster for Dataproc, Project for Cambios */}
                    <TableCell>
                      {requestTypeFilter === "dataproc" ? (
                        <span className="text-sm font-medium">
                          {getClusterLabel(request.dataproc_payload)}
                        </span>
                      ) : (
                        <Badge variant="outline">{request.project?.code}</Badge>
                      )}
                    </TableCell>
                    <TableCell>
                      <EnvironmentBadge environment={request.environment} />
                    </TableCell>
                    {requestTypeFilter !== "dataproc" && (
                      <TableCell className="font-mono">{request.version_tag}</TableCell>
                    )}
                    <TableCell className="max-w-xs truncate">{request.summary}</TableCell>
                    <TableCell>
                      {format(new Date(request.target_date), "dd MMM yyyy", { locale: es })}
                    </TableCell>
                    <TableCell>
                      <StatusBadge status={request.status} />
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-1">
                        <Button 
                          variant="ghost" 
                          size="sm"
                          onClick={() => navigate(`/solicitud/${request.id}`)}
                        >
                          <Eye className="h-4 w-4 mr-1" />
                          Ver
                        </Button>
                        {(request.status === "rechazada" || request.status === "en_aprobacion") && (
                          <AlertDialog>
                            <AlertDialogTrigger asChild>
                              <Button 
                                variant="ghost" 
                                size="sm"
                                className="text-destructive hover:text-destructive"
                                disabled={deletingId === request.id}
                              >
                                {deletingId === request.id ? (
                                  <Loader2 className="h-4 w-4 animate-spin" />
                                ) : (
                                  <Trash2 className="h-4 w-4" />
                                )}
                              </Button>
                            </AlertDialogTrigger>
                            <AlertDialogContent>
                              <AlertDialogHeader>
                                <AlertDialogTitle>¿Eliminar solicitud?</AlertDialogTitle>
                                <AlertDialogDescription>
                                  Esta acción eliminará permanentemente la solicitud #{request.request_number}. 
                                  Esta acción no se puede deshacer.
                                </AlertDialogDescription>
                              </AlertDialogHeader>
                              <AlertDialogFooter>
                                <AlertDialogCancel>Cancelar</AlertDialogCancel>
                                <AlertDialogAction
                                  onClick={() => handleDeleteRequest(request.id)}
                                  className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                                >
                                  Eliminar
                                </AlertDialogAction>
                              </AlertDialogFooter>
                            </AlertDialogContent>
                          </AlertDialog>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

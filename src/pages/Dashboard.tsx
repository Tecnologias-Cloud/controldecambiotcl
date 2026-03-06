import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { 
  Clock, 
  CheckCircle2, 
  XCircle, 
  Eye, 
  AlertCircle,
  FileText,
  ArrowRight,
  Loader2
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
import { format } from "date-fns";
import { es } from "date-fns/locale";

interface ChangeRequest {
  id: string;
  request_number: number;
  version_tag: string;
  target_date: string;
  status: string;
  created_at: string;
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

export default function Dashboard() {
  const navigate = useNavigate();
  const { user, roles } = useAuth();
  const [pendingRequests, setPendingRequests] = useState<ChangeRequest[]>([]);
  const [historyRequests, setHistoryRequests] = useState<ChangeRequest[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    if (user) {
      fetchRequests();
    }
  }, [user]);

  const fetchRequests = async () => {
    setIsLoading(true);
    
    // Fetch pending requests (where user is approver)
    const { data: pendingData, error: pendingError } = await supabase
      .from("change_requests")
      .select(`
        id,
        request_number,
        version_tag,
        target_date,
        status,
        created_at,
        project:projects(name, code)
      `)
      .eq("status", "en_aprobacion")
      .order("created_at", { ascending: false })
      .limit(10);

    if (pendingError) {
      console.error("Error fetching pending requests:", pendingError);
    }

    // Fetch history
    const { data: historyData, error: historyError } = await supabase
      .from("change_requests")
      .select(`
        id,
        request_number,
        version_tag,
        target_date,
        status,
        created_at,
        project:projects(name, code)
      `)
      .in("status", ["aprobada", "rechazada", "ejecutada_ok", "ejecutada_error"])
      .order("created_at", { ascending: false })
      .limit(10);

    if (historyError) {
      console.error("Error fetching history:", historyError);
    }

    if (pendingData) {
      setPendingRequests(pendingData as any);
    }
    if (historyData) {
      setHistoryRequests(historyData as any);
    }
    
    setIsLoading(false);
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

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-fade-in">
      <div>
        <h1 className="text-2xl font-bold text-foreground">Dashboard Producción</h1>
        <p className="text-muted-foreground">Resumen de solicitudes de paso a producción</p>
      </div>

      {/* Quick Stats */}
      <div className="grid gap-4 md:grid-cols-3">
        <Card className="shadow-card">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Pendientes de Aprobar
            </CardTitle>
            <Clock className="h-4 w-4 text-warning" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{pendingRequests.length}</div>
          </CardContent>
        </Card>
        
        <Card className="shadow-card">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Aprobadas Hoy
            </CardTitle>
            <CheckCircle2 className="h-4 w-4 text-success" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {historyRequests.filter(r => 
                r.status === "aprobada" && 
                new Date(r.created_at).toDateString() === new Date().toDateString()
              ).length}
            </div>
          </CardContent>
        </Card>

        <Card className="shadow-card">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Total Histórico
            </CardTitle>
            <FileText className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{historyRequests.length}</div>
          </CardContent>
        </Card>
      </div>

      {/* Pending Approvals */}
      <Card className="shadow-card">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Clock className="h-5 w-5 text-warning" />
            Solicitudes Pendientes de Aprobar
          </CardTitle>
          <CardDescription>
            Solicitudes que requieren tu aprobación
          </CardDescription>
        </CardHeader>
        <CardContent>
          {pendingRequests.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              No hay solicitudes pendientes de aprobación
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>ID</TableHead>
                  <TableHead>Proyecto</TableHead>
                  <TableHead>Versión</TableHead>
                  <TableHead>Fecha Objetivo</TableHead>
                  <TableHead>Estado</TableHead>
                  <TableHead className="text-right">Acciones</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {pendingRequests.map((request) => (
                  <TableRow key={request.id}>
                    <TableCell className="font-mono text-sm">
                      #{request.request_number}
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline">{request.project?.code}</Badge>
                    </TableCell>
                    <TableCell className="font-mono">{request.version_tag}</TableCell>
                    <TableCell>
                      {format(new Date(request.target_date), "dd MMM yyyy", { locale: es })}
                    </TableCell>
                    <TableCell>
                      <StatusBadge status={request.status} />
                    </TableCell>
                    <TableCell className="text-right">
                      <Button 
                        variant="ghost" 
                        size="sm"
                        onClick={() => navigate(`/solicitud/${request.id}`)}
                      >
                        <Eye className="h-4 w-4 mr-1" />
                        Ver
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* History */}
      <Card className="shadow-card">
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2">
                <CheckCircle2 className="h-5 w-5 text-success" />
                Historial de Pasos a Producción
              </CardTitle>
              <CardDescription>
                Últimas solicitudes procesadas
              </CardDescription>
            </div>
            <Button variant="outline" size="sm" onClick={() => navigate("/mis-solicitudes")}>
              Ver Todas
              <ArrowRight className="h-4 w-4 ml-1" />
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {historyRequests.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              No hay historial de solicitudes
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>ID</TableHead>
                  <TableHead>Proyecto</TableHead>
                  <TableHead>Versión</TableHead>
                  <TableHead>Fecha</TableHead>
                  <TableHead>Estado</TableHead>
                  <TableHead className="text-right">Acciones</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {historyRequests.map((request) => (
                  <TableRow key={request.id}>
                    <TableCell className="font-mono text-sm">
                      #{request.request_number}
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline">{request.project?.code}</Badge>
                    </TableCell>
                    <TableCell className="font-mono">{request.version_tag}</TableCell>
                    <TableCell>
                      {format(new Date(request.created_at), "dd MMM yyyy", { locale: es })}
                    </TableCell>
                    <TableCell>
                      <StatusBadge status={request.status} />
                    </TableCell>
                    <TableCell className="text-right">
                      <Button 
                        variant="ghost" 
                        size="sm"
                        onClick={() => navigate(`/solicitud/${request.id}`)}
                      >
                        <Eye className="h-4 w-4 mr-1" />
                        Ver
                      </Button>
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

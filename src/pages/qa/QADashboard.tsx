import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Loader2, Clock, CheckCircle, XCircle, Rocket, Eye, RefreshCw, ExternalLink } from "lucide-react";
import { format } from "date-fns";
import { es } from "date-fns/locale";

interface QARequest {
  id: number;
  batch_id: string;
  version_tag: string;
  project_code: string;
  project_region: string;
  status: string;
  jenkins_url: string | null;
  jenkins_build: number | null;
  created_at: string;
}

interface Stats {
  pending: number;
  approved: number;
  deploying: number;
  execOk: number;
  execFail: number;
}

const statusConfig: Record<string, { label: string; variant: "default" | "secondary" | "destructive" | "outline"; icon: any }> = {
  PENDING_APPROVAL: { label: "Pendiente", variant: "secondary", icon: Clock },
  APPROVED: { label: "Aprobada", variant: "default", icon: CheckCircle },
  REJECTED: { label: "Rechazada", variant: "destructive", icon: XCircle },
  QUEUED: { label: "En Cola", variant: "outline", icon: Clock },
  DEPLOYING: { label: "Desplegando", variant: "default", icon: Rocket },
  EXEC_OK: { label: "Ejecutada OK", variant: "default", icon: CheckCircle },
  EXEC_FAIL: { label: "Ejecutada Error", variant: "destructive", icon: XCircle },
};

export default function QADashboard() {
  const navigate = useNavigate();
  const [requests, setRequests] = useState<QARequest[]>([]);
  const [stats, setStats] = useState<Stats>({ pending: 0, approved: 0, deploying: 0, execOk: 0, execFail: 0 });
  const [isLoading, setIsLoading] = useState(true);

  const fetchData = async () => {
    setIsLoading(true);

    // Fetch all requests
    const { data, error } = await supabase
      .from("qa_deploy_requests")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(50);

    if (error) {
      console.error("Error fetching requests:", error);
    } else {
      setRequests(data || []);

      // Calculate stats
      const newStats = {
        pending: data?.filter((r) => r.status === "PENDING_APPROVAL").length || 0,
        approved: data?.filter((r) => r.status === "APPROVED").length || 0,
        deploying: data?.filter((r) => ["QUEUED", "DEPLOYING"].includes(r.status)).length || 0,
        execOk: data?.filter((r) => r.status === "EXEC_OK").length || 0,
        execFail: data?.filter((r) => r.status === "EXEC_FAIL").length || 0,
      };
      setStats(newStats);
    }

    setIsLoading(false);
  };

  useEffect(() => {
    fetchData();
    // Refresh every 30 seconds
    const interval = setInterval(fetchData, 30000);
    return () => clearInterval(interval);
  }, []);

  const StatusBadge = ({ status }: { status: string }) => {
    const config = statusConfig[status] || statusConfig.PENDING_APPROVAL;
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
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Dashboard QA</h1>
          <p className="text-muted-foreground">Resumen de despliegues Gate #1 QA</p>
        </div>
        <Button variant="outline" size="sm" onClick={fetchData}>
          <RefreshCw className="h-4 w-4 mr-2" />
          Refrescar
        </Button>
      </div>

      {/* KPIs */}
      <div className="grid gap-4 md:grid-cols-5">
        <Card className="shadow-card">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Pendientes</CardTitle>
            <Clock className="h-4 w-4 text-warning" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.pending}</div>
          </CardContent>
        </Card>

        <Card className="shadow-card">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Aprobadas</CardTitle>
            <CheckCircle className="h-4 w-4 text-success" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.approved}</div>
          </CardContent>
        </Card>

        <Card className="shadow-card">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Desplegando</CardTitle>
            <Rocket className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.deploying}</div>
          </CardContent>
        </Card>

        <Card className="shadow-card">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Ejecutadas OK</CardTitle>
            <CheckCircle className="h-4 w-4 text-success" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.execOk}</div>
          </CardContent>
        </Card>

        <Card className="shadow-card">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Ejecutadas Error</CardTitle>
            <XCircle className="h-4 w-4 text-destructive" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.execFail}</div>
          </CardContent>
        </Card>
      </div>

      {/* Recent Requests */}
      <Card className="shadow-card">
        <CardHeader>
          <CardTitle>Últimas Solicitudes QA</CardTitle>
          <CardDescription>Estado de los despliegues recientes</CardDescription>
        </CardHeader>
        <CardContent>
          {requests.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              No hay solicitudes QA registradas
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>ID</TableHead>
                  <TableHead>Versión</TableHead>
                  <TableHead>Proyecto</TableHead>
                  <TableHead>Región</TableHead>
                  <TableHead>Fecha</TableHead>
                  <TableHead>Estado</TableHead>
                  <TableHead>Jenkins</TableHead>
                  <TableHead className="text-right">Acciones</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {requests.slice(0, 20).map((request) => (
                  <TableRow key={request.id}>
                    <TableCell className="font-mono text-sm">#{request.id}</TableCell>
                    <TableCell>
                      <Badge variant="outline" className="font-mono">
                        {request.version_tag}
                      </Badge>
                    </TableCell>
                    <TableCell>{request.project_code}</TableCell>
                    <TableCell>
                      <Badge variant="secondary">{request.project_region}</Badge>
                    </TableCell>
                    <TableCell>
                      {format(new Date(request.created_at), "dd MMM HH:mm", { locale: es })}
                    </TableCell>
                    <TableCell>
                      <StatusBadge status={request.status} />
                    </TableCell>
                    <TableCell>
                      {request.jenkins_url ? (
                        <a
                          href={request.jenkins_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-primary hover:underline inline-flex items-center gap-1"
                        >
                          #{request.jenkins_build}
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      ) : (
                        <span className="text-muted-foreground">-</span>
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => navigate(`/qa/solicitud/${request.id}`)}
                      >
                        <Eye className="h-4 w-4" />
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

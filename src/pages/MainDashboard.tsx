import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { 
  ArrowRight, 
  TestTube2, 
  Rocket, 
  CheckCircle2, 
  Clock, 
  XCircle,
  AlertCircle,
  Loader2,
  FileCheck,
  Package
} from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/utils";

interface QAStats {
  pending: number;
  approved: number;
  deployed: number;
  failed: number;
}

interface ProdStats {
  pending: number;
  approved: number;
  executed_ok: number;
  executed_error: number;
}

interface RecentActivity {
  id: string | number;
  type: 'qa' | 'prod';
  project: string;
  version: string;
  status: string;
  date: string;
}

export default function MainDashboard() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [qaStats, setQaStats] = useState<QAStats>({ pending: 0, approved: 0, deployed: 0, failed: 0 });
  const [prodStats, setProdStats] = useState<ProdStats>({ pending: 0, approved: 0, executed_ok: 0, executed_error: 0 });
  const [recentActivity, setRecentActivity] = useState<RecentActivity[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    if (user) {
      fetchStats();
    }
  }, [user]);

  const fetchStats = async () => {
    setIsLoading(true);

    // Fetch QA stats
    const { data: qaData } = await supabase
      .from("qa_deploy_requests")
      .select("status");

    if (qaData) {
      setQaStats({
        pending: qaData.filter(r => r.status === 'PENDING_APPROVAL').length,
        approved: qaData.filter(r => r.status === 'APPROVED').length,
        deployed: qaData.filter(r => r.status === 'EXEC_OK').length,
        failed: qaData.filter(r => r.status === 'EXEC_FAIL').length,
      });
    }

    // Fetch Production stats
    const { data: prodData } = await supabase
      .from("change_requests")
      .select("status");

    if (prodData) {
      setProdStats({
        pending: prodData.filter(r => r.status === 'en_aprobacion').length,
        approved: prodData.filter(r => r.status === 'aprobada').length,
        executed_ok: prodData.filter(r => r.status === 'ejecutada_ok').length,
        executed_error: prodData.filter(r => r.status === 'ejecutada_error').length,
      });
    }

    // Fetch recent activity from both sources
    const activities: RecentActivity[] = [];

    const { data: recentQA } = await supabase
      .from("qa_deploy_requests")
      .select("id, project_code, version_tag, status, created_at")
      .order("created_at", { ascending: false })
      .limit(5);

    if (recentQA) {
      recentQA.forEach(item => {
        activities.push({
          id: item.id,
          type: 'qa',
          project: item.project_code,
          version: item.version_tag,
          status: item.status,
          date: item.created_at
        });
      });
    }

    const { data: recentProd } = await supabase
      .from("change_requests")
      .select("id, version_tag, status, created_at, project:projects(code)")
      .order("created_at", { ascending: false })
      .limit(5);

    if (recentProd) {
      recentProd.forEach((item: any) => {
        activities.push({
          id: item.id,
          type: 'prod',
          project: item.project?.code || 'N/A',
          version: item.version_tag,
          status: item.status,
          date: item.created_at
        });
      });
    }

    // Sort by date and take latest 8
    activities.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
    setRecentActivity(activities.slice(0, 8));

    setIsLoading(false);
  };

  const getStatusIcon = (status: string) => {
    if (status.includes('PENDING') || status === 'en_aprobacion' || status === 'borrador') {
      return <Clock className="h-4 w-4 text-warning" />;
    }
    if (status.includes('OK') || status === 'aprobada' || status === 'ejecutada_ok' || status === 'APPROVED') {
      return <CheckCircle2 className="h-4 w-4 text-success" />;
    }
    if (status.includes('FAIL') || status === 'rechazada' || status === 'ejecutada_error') {
      return <XCircle className="h-4 w-4 text-destructive" />;
    }
    return <AlertCircle className="h-4 w-4 text-muted-foreground" />;
  };

  const getStatusLabel = (status: string) => {
    const labels: Record<string, string> = {
      'PENDING_APPROVAL': 'Pendiente QA',
      'APPROVED': 'Aprobado QA',
      'EXEC_OK': 'Desplegado QA',
      'EXEC_FAIL': 'Error QA',
      'borrador': 'Borrador',
      'en_aprobacion': 'En Aprobación',
      'aprobada': 'Aprobada',
      'rechazada': 'Rechazada',
      'ejecutada_ok': 'Ejecutada OK',
      'ejecutada_error': 'Error Ejecución',
    };
    return labels[status] || status;
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  const qaTotal = qaStats.pending + qaStats.approved + qaStats.deployed + qaStats.failed;
  const qaProgress = qaTotal > 0 ? ((qaStats.deployed + qaStats.approved) / qaTotal) * 100 : 0;
  
  const prodTotal = prodStats.pending + prodStats.approved + prodStats.executed_ok + prodStats.executed_error;
  const prodProgress = prodTotal > 0 ? ((prodStats.executed_ok + prodStats.approved) / prodTotal) * 100 : 0;

  return (
    <div className="space-y-6 animate-fade-in">
      <div>
        <h1 className="text-2xl font-bold text-foreground">Panel de Control</h1>
        <p className="text-muted-foreground">Flujo de despliegue QA → Producción</p>
      </div>

      {/* Flow Pipeline */}
      <div className="grid gap-4 lg:grid-cols-3">
        {/* Gate #1 - QA */}
        <Card className="shadow-card border-l-4 border-l-blue-500">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <CardTitle className="flex items-center gap-2 text-lg">
                <TestTube2 className="h-5 w-5 text-blue-500" />
                Gate #1 - QA
              </CardTitle>
              <Button variant="ghost" size="sm" onClick={() => navigate("/qa/dashboard")}>
                Ver más
                <ArrowRight className="h-4 w-4 ml-1" />
              </Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="text-center p-3 bg-muted/50 rounded-lg">
                <div className="text-2xl font-bold text-warning">{qaStats.pending}</div>
                <div className="text-xs text-muted-foreground">Pendientes</div>
              </div>
              <div className="text-center p-3 bg-muted/50 rounded-lg">
                <div className="text-2xl font-bold text-blue-500">{qaStats.approved}</div>
                <div className="text-xs text-muted-foreground">Aprobados</div>
              </div>
              <div className="text-center p-3 bg-muted/50 rounded-lg">
                <div className="text-2xl font-bold text-success">{qaStats.deployed}</div>
                <div className="text-xs text-muted-foreground">Desplegados</div>
              </div>
              <div className="text-center p-3 bg-muted/50 rounded-lg">
                <div className="text-2xl font-bold text-destructive">{qaStats.failed}</div>
                <div className="text-xs text-muted-foreground">Fallidos</div>
              </div>
            </div>
            <div className="space-y-1">
              <div className="flex justify-between text-xs">
                <span className="text-muted-foreground">Progreso</span>
                <span className="font-medium">{qaProgress.toFixed(0)}%</span>
              </div>
              <Progress value={qaProgress} className="h-2" />
            </div>
          </CardContent>
        </Card>

        {/* Evidencias - Bridge */}
        <Card className="shadow-card border-l-4 border-l-amber-500">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <CardTitle className="flex items-center gap-2 text-lg">
                <FileCheck className="h-5 w-5 text-amber-500" />
                Evidencias
              </CardTitle>
              <Button variant="ghost" size="sm" onClick={() => navigate("/evidencias")}>
                Ver más
                <ArrowRight className="h-4 w-4 ml-1" />
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            <div className="flex flex-col items-center justify-center py-4 space-y-3">
              <div className="flex items-center gap-2 text-muted-foreground">
                <TestTube2 className="h-5 w-5 text-blue-500" />
                <ArrowRight className="h-4 w-4" />
                <FileCheck className="h-5 w-5 text-amber-500" />
                <ArrowRight className="h-4 w-4" />
                <Rocket className="h-5 w-5 text-green-500" />
              </div>
              <p className="text-sm text-center text-muted-foreground">
                Las evidencias se recopilan tras completar QA y antes de solicitar paso a producción
              </p>
              <Badge variant="outline" className="text-amber-600 border-amber-300">
                Categorías: Funcional, Técnica, Rollback, Security
              </Badge>
            </div>
          </CardContent>
        </Card>

        {/* Gate #2 - Production */}
        <Card className="shadow-card border-l-4 border-l-green-500">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <CardTitle className="flex items-center gap-2 text-lg">
                <Rocket className="h-5 w-5 text-green-500" />
                Gate #2 - Producción
              </CardTitle>
              <Button variant="ghost" size="sm" onClick={() => navigate("/prod/dashboard")}>
                Ver más
                <ArrowRight className="h-4 w-4 ml-1" />
              </Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="text-center p-3 bg-muted/50 rounded-lg">
                <div className="text-2xl font-bold text-warning">{prodStats.pending}</div>
                <div className="text-xs text-muted-foreground">Pendientes</div>
              </div>
              <div className="text-center p-3 bg-muted/50 rounded-lg">
                <div className="text-2xl font-bold text-blue-500">{prodStats.approved}</div>
                <div className="text-xs text-muted-foreground">Aprobadas</div>
              </div>
              <div className="text-center p-3 bg-muted/50 rounded-lg">
                <div className="text-2xl font-bold text-success">{prodStats.executed_ok}</div>
                <div className="text-xs text-muted-foreground">Ejecutadas OK</div>
              </div>
              <div className="text-center p-3 bg-muted/50 rounded-lg">
                <div className="text-2xl font-bold text-destructive">{prodStats.executed_error}</div>
                <div className="text-xs text-muted-foreground">Con Error</div>
              </div>
            </div>
            <div className="space-y-1">
              <div className="flex justify-between text-xs">
                <span className="text-muted-foreground">Progreso</span>
                <span className="font-medium">{prodProgress.toFixed(0)}%</span>
              </div>
              <Progress value={prodProgress} className="h-2" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Recent Activity */}
      <Card className="shadow-card">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Package className="h-5 w-5 text-primary" />
            Actividad Reciente
          </CardTitle>
          <CardDescription>
            Últimos movimientos en QA y Producción
          </CardDescription>
        </CardHeader>
        <CardContent>
          {recentActivity.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              No hay actividad reciente
            </div>
          ) : (
            <div className="space-y-3">
              {recentActivity.map((activity, idx) => (
                <div 
                  key={`${activity.type}-${activity.id}`}
                  className={cn(
                    "flex items-center justify-between p-3 rounded-lg border",
                    activity.type === 'qa' ? "border-blue-200 bg-blue-50/50" : "border-green-200 bg-green-50/50"
                  )}
                >
                  <div className="flex items-center gap-3">
                    {activity.type === 'qa' ? (
                      <TestTube2 className="h-5 w-5 text-blue-500" />
                    ) : (
                      <Rocket className="h-5 w-5 text-green-500" />
                    )}
                    <div>
                      <div className="font-medium text-sm">
                        <Badge variant="outline" className="mr-2">{activity.project}</Badge>
                        <span className="font-mono text-xs">{activity.version}</span>
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {new Date(activity.date).toLocaleDateString('es-ES', { 
                          day: '2-digit', 
                          month: 'short', 
                          hour: '2-digit', 
                          minute: '2-digit' 
                        })}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {getStatusIcon(activity.status)}
                    <span className="text-sm">{getStatusLabel(activity.status)}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Loader2, CheckCircle, XCircle, Eye, RefreshCw, Clock } from "lucide-react";
import { format } from "date-fns";
import { es } from "date-fns/locale";
import { useToast } from "@/hooks/use-toast";

interface QARequest {
  id: number;
  batch_id: string;
  version_tag: string;
  project_code: string;
  project_region: string;
  notes: string | null;
  status: string;
  approvals: unknown;
  approvals_required: number;
  created_at: string;
  created_by: string | null;
}

const statusConfig: Record<string, { label: string; variant: "default" | "secondary" | "destructive" | "outline"; icon: any }> = {
  PENDING_APPROVAL: { label: "Pendiente", variant: "secondary", icon: Clock },
  APPROVED: { label: "Aprobada", variant: "default", icon: CheckCircle },
  REJECTED: { label: "Rechazada", variant: "destructive", icon: XCircle },
  DEPLOYING: { label: "Desplegando", variant: "default", icon: Loader2 },
  EXEC_OK: { label: "Ejecutada OK", variant: "default", icon: CheckCircle },
  EXEC_FAIL: { label: "Ejecutada Error", variant: "destructive", icon: XCircle },
};

export default function QAApprovals() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { toast } = useToast();

  const [requests, setRequests] = useState<QARequest[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [actionDialog, setActionDialog] = useState<{ open: boolean; type: "approve" | "reject"; request: QARequest | null }>({
    open: false,
    type: "approve",
    request: null,
  });
  const [comment, setComment] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const fetchRequests = async () => {
    setIsLoading(true);
    const { data, error } = await supabase
      .from("qa_deploy_requests")
      .select("*")
      .eq("status", "PENDING_APPROVAL")
      .order("created_at", { ascending: false });

    if (error) {
      console.error("Error fetching requests:", error);
    } else {
      setRequests(data || []);
    }
    setIsLoading(false);
  };

  useEffect(() => {
    fetchRequests();
  }, []);

  const handleAction = async () => {
    if (!actionDialog.request) return;

    setIsSubmitting(true);

    try {
      const { data: { session } } = await supabase.auth.getSession();
      const endpoint = actionDialog.type === "approve" ? "qa-approve" : "qa-reject";

      const response = await supabase.functions.invoke(endpoint, {
        body: {
          request_id: actionDialog.request.id,
          approver: user?.email,
          comment,
        },
        headers: session?.access_token 
          ? { Authorization: `Bearer ${session.access_token}` }
          : undefined,
      });

      if (response.error) {
        throw new Error(response.error.message);
      }

      if (!response.data?.ok) {
        throw new Error(response.data?.error || "Error al procesar acción");
      }

      toast({
        title: actionDialog.type === "approve" ? "Aprobada" : "Rechazada",
        description: `Solicitud ${actionDialog.type === "approve" ? "aprobada" : "rechazada"} correctamente`,
      });

      setActionDialog({ open: false, type: "approve", request: null });
      setComment("");
      fetchRequests();
    } catch (error: any) {
      console.error("Error processing action:", error);
      toast({
        title: "Error",
        description: error.message || "No se pudo procesar la acción",
        variant: "destructive",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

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
          <h1 className="text-2xl font-bold text-foreground">Bandeja de Aprobación QA</h1>
          <p className="text-muted-foreground">Solicitudes pendientes de aprobación</p>
        </div>
        <Button variant="outline" size="sm" onClick={fetchRequests}>
          <RefreshCw className="h-4 w-4 mr-2" />
          Refrescar
        </Button>
      </div>

      <Card className="shadow-card">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Clock className="h-5 w-5 text-warning" />
            Solicitudes Pendientes
          </CardTitle>
          <CardDescription>
            Solicitudes que requieren tu aprobación para Gate #1 QA
          </CardDescription>
        </CardHeader>
        <CardContent>
          {requests.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              No hay solicitudes pendientes de aprobación
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>ID</TableHead>
                  <TableHead>Versión</TableHead>
                  <TableHead>Proyecto</TableHead>
                  <TableHead>Región</TableHead>
                  <TableHead>Creado</TableHead>
                  <TableHead>Estado</TableHead>
                  <TableHead className="text-right">Acciones</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {requests.map((request) => (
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
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-2">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => navigate(`/qa/solicitud/${request.id}`)}
                        >
                          <Eye className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="default"
                          size="sm"
                          onClick={() => setActionDialog({ open: true, type: "approve", request })}
                        >
                          <CheckCircle className="h-4 w-4 mr-1" />
                          Aprobar
                        </Button>
                        <Button
                          variant="destructive"
                          size="sm"
                          onClick={() => setActionDialog({ open: true, type: "reject", request })}
                        >
                          <XCircle className="h-4 w-4 mr-1" />
                          Rechazar
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* Action Dialog */}
      <Dialog open={actionDialog.open} onOpenChange={(open) => setActionDialog({ ...actionDialog, open })}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {actionDialog.type === "approve" ? "Aprobar Solicitud" : "Rechazar Solicitud"}
            </DialogTitle>
            <DialogDescription>
              {actionDialog.request && (
                <>
                  Solicitud #{actionDialog.request.id} - {actionDialog.request.version_tag} → {actionDialog.request.project_code}
                </>
              )}
            </DialogDescription>
          </DialogHeader>
          <div className="py-4">
            <Textarea
              placeholder={actionDialog.type === "approve" ? "Comentario (opcional)" : "Motivo del rechazo"}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              rows={3}
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setActionDialog({ open: false, type: "approve", request: null })}>
              Cancelar
            </Button>
            <Button
              variant={actionDialog.type === "approve" ? "default" : "destructive"}
              onClick={handleAction}
              disabled={isSubmitting}
            >
              {isSubmitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : actionDialog.type === "approve" ? (
                "Aprobar"
              ) : (
                "Rechazar"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

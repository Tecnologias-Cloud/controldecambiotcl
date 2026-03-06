import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Loader2, ArrowLeft, CheckCircle, XCircle, Clock, Rocket, ExternalLink, User, RefreshCcw } from "lucide-react";
import { format } from "date-fns";
import { es } from "date-fns/locale";
import { useToast } from "@/hooks/use-toast";

interface Approval {
  approver: string;
  comment?: string;
  approved_at: string;
}

interface QARequest {
  id: number;
  batch_id: string;
  version_tag: string;
  project_code: string;
  project_region: string;
  notes: string | null;
  status: string;
  approvers: unknown;
  approvals: unknown;
  approvals_required: number;
  created_at: string;
  created_by: string | null;
  jenkins_job: string | null;
  jenkins_build: number | null;
  jenkins_url: string | null;
  jenkins_status: string | null;
  jenkins_message: string | null;
  locked_by: string | null;
  locked_at: string | null;
}

const statusConfig: Record<string, { label: string; variant: "default" | "secondary" | "destructive" | "outline"; icon: any; color: string }> = {
  PENDING_APPROVAL: { label: "Pendiente Aprobación", variant: "secondary", icon: Clock, color: "text-warning" },
  APPROVED: { label: "Aprobada", variant: "default", icon: CheckCircle, color: "text-success" },
  REJECTED: { label: "Rechazada", variant: "destructive", icon: XCircle, color: "text-destructive" },
  QUEUED: { label: "En Cola", variant: "outline", icon: Clock, color: "text-muted-foreground" },
  DEPLOYING: { label: "Desplegando", variant: "default", icon: Rocket, color: "text-primary" },
  EXEC_OK: { label: "Ejecutada OK", variant: "default", icon: CheckCircle, color: "text-success" },
  EXEC_FAIL: { label: "Ejecutada Error", variant: "destructive", icon: XCircle, color: "text-destructive" },
};

export default function QARequestDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { toast } = useToast();

  const [request, setRequest] = useState<QARequest | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [actionDialog, setActionDialog] = useState<{ open: boolean; type: "approve" | "reject" | "retry" }>({
    open: false,
    type: "approve",
  });
  const [comment, setComment] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [retryDialog, setRetryDialog] = useState(false);
  const [retryReason, setRetryReason] = useState("");

  const fetchRequest = async () => {
    if (!id) return;

    setIsLoading(true);
    const { data, error } = await supabase
      .from("qa_deploy_requests")
      .select("*")
      .eq("id", parseInt(id))
      .single();

    if (error) {
      console.error("Error fetching request:", error);
    } else {
      setRequest(data);
    }
    setIsLoading(false);
  };

  useEffect(() => {
    fetchRequest();
  }, [id]);

  const handleAction = async () => {
    if (!request) return;

    setIsSubmitting(true);

    try {
      const { data: { session } } = await supabase.auth.getSession();
      const endpoint = actionDialog.type === "approve" ? "qa-approve" : "qa-reject";

      const response = await supabase.functions.invoke(endpoint, {
        body: {
          request_id: request.id,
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

      setActionDialog({ open: false, type: "approve" });
      setComment("");
      fetchRequest();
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

  const handleRetry = async () => {
    if (!request) return;

    setIsSubmitting(true);

    try {
      const { data: { session } } = await supabase.auth.getSession();

      const response = await supabase.functions.invoke("qa-retry", {
        body: {
          request_id: request.id,
          reason: retryReason,
        },
        headers: session?.access_token
          ? { Authorization: `Bearer ${session.access_token}` }
          : undefined,
      });

      if (response.error) {
        throw new Error(response.error.message);
      }

      if (!response.data?.ok) {
        throw new Error(response.data?.error || "Error al reintentar");
      }

      toast({
        title: "Reintento solicitado",
        description: "La solicitud ha sido restablecida para re-ejecución por Jenkins",
      });

      setRetryDialog(false);
      setRetryReason("");
      fetchRequest();
    } catch (error: any) {
      console.error("Error retrying request:", error);
      toast({
        title: "Error",
        description: error.message || "No se pudo reintentar la solicitud",
        variant: "destructive",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!request) {
    return (
      <div className="text-center py-12">
        <p className="text-muted-foreground">Solicitud no encontrada</p>
        <Button variant="outline" className="mt-4" onClick={() => navigate("/qa/dashboard")}>
          Volver al Dashboard
        </Button>
      </div>
    );
  }

  const statusInfo = statusConfig[request.status] || statusConfig.PENDING_APPROVAL;
  const StatusIcon = statusInfo.icon;
  const canApprove = request.status === "PENDING_APPROVAL";
  const canRetry = request.status === "EXEC_FAIL";

  return (
    <div className="space-y-6 animate-fade-in max-w-4xl mx-auto">
      {/* Header */}
      <div className="flex items-center gap-4">
        <Button variant="ghost" size="icon" onClick={() => navigate(-1)}>
          <ArrowLeft className="h-4 w-4" />
        </Button>
        <div className="flex-1">
          <h1 className="text-2xl font-bold text-foreground">
            Solicitud QA #{request.id}
          </h1>
          <p className="text-muted-foreground">
            {request.version_tag} → {request.project_code}
          </p>
        </div>
        <Badge variant={statusInfo.variant} className="gap-1 text-sm px-3 py-1">
          <StatusIcon className="h-4 w-4" />
          {statusInfo.label}
        </Badge>
      </div>

      {/* Actions */}
      {canApprove && (
        <div className="flex gap-3">
          <Button onClick={() => setActionDialog({ open: true, type: "approve" })}>
            <CheckCircle className="h-4 w-4 mr-2" />
            Aprobar
          </Button>
          <Button variant="destructive" onClick={() => setActionDialog({ open: true, type: "reject" })}>
            <XCircle className="h-4 w-4 mr-2" />
            Rechazar
          </Button>
        </div>
      )}

      {/* Retry Action for failed requests */}
      {canRetry && (
        <div className="flex gap-3">
          <Button variant="outline" onClick={() => setRetryDialog(true)} className="border-warning text-warning hover:bg-warning/10">
            <RefreshCcw className="h-4 w-4 mr-2" />
            Reintentar Ejecución
          </Button>
        </div>
      )}

      <div className="grid md:grid-cols-2 gap-6">
        {/* General Info */}
        <Card className="shadow-card">
          <CardHeader>
            <CardTitle>Información General</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <p className="text-sm text-muted-foreground">Versión</p>
                <p className="font-mono font-medium">{request.version_tag}</p>
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Proyecto</p>
                <p className="font-medium">{request.project_code}</p>
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Región</p>
                <Badge variant="secondary">{request.project_region}</Badge>
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Creado</p>
                <p className="text-sm">
                  {format(new Date(request.created_at), "dd MMM yyyy HH:mm", { locale: es })}
                </p>
              </div>
              <div className="col-span-2">
                <p className="text-sm text-muted-foreground">Creado por</p>
                <p className="text-sm">{request.created_by || "-"}</p>
              </div>
            </div>
            {request.notes && (
              <div>
                <p className="text-sm text-muted-foreground">Notas</p>
                <p className="text-sm mt-1 p-3 bg-muted rounded-md">{request.notes}</p>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Approvals */}
        <Card className="shadow-card">
          <CardHeader>
            <CardTitle>Aprobaciones</CardTitle>
          <CardDescription>
            {Array.isArray(request.approvals) ? request.approvals.length : 0} de {request.approvals_required} requeridas
          </CardDescription>
          </CardHeader>
          <CardContent>
            {request.approvals && Array.isArray(request.approvals) && request.approvals.length > 0 ? (
              <div className="space-y-3">
                {(request.approvals as Approval[]).map((approval, idx) => (
                  <div key={idx} className="flex items-start gap-3 p-3 bg-muted rounded-md">
                    <User className="h-4 w-4 mt-1 text-success" />
                    <div className="flex-1">
                      <p className="font-medium text-sm">{approval.approver}</p>
                      {approval.comment && (
                        <p className="text-sm text-muted-foreground mt-1">{approval.comment}</p>
                      )}
                      <p className="text-xs text-muted-foreground mt-1">
                        {format(new Date(approval.approved_at), "dd MMM yyyy HH:mm", { locale: es })}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-muted-foreground text-sm">Sin aprobaciones aún</p>
            )}
          </CardContent>
        </Card>

        {/* Jenkins Info */}
        <Card className="shadow-card md:col-span-2">
          <CardHeader>
            <CardTitle>Jenkins</CardTitle>
            <CardDescription>Estado del despliegue</CardDescription>
          </CardHeader>
          <CardContent>
            {request.jenkins_job || request.jenkins_build ? (
              <div className="grid md:grid-cols-4 gap-4">
                <div>
                  <p className="text-sm text-muted-foreground">Job</p>
                  <p className="font-mono text-sm">{request.jenkins_job || "-"}</p>
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Build</p>
                  <p className="font-mono text-sm">{request.jenkins_build || "-"}</p>
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Estado Jenkins</p>
                  <Badge variant={request.jenkins_status === "SUCCESS" ? "default" : request.jenkins_status === "FAILURE" ? "destructive" : "secondary"}>
                    {request.jenkins_status || "Pendiente"}
                  </Badge>
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">URL</p>
                  {request.jenkins_url ? (
                    <a
                      href={request.jenkins_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-primary hover:underline inline-flex items-center gap-1 text-sm"
                    >
                      Ver Build
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  ) : (
                    <span className="text-muted-foreground text-sm">-</span>
                  )}
                </div>
                {request.jenkins_message && (
                  <div className="md:col-span-4">
                    <p className="text-sm text-muted-foreground">Mensaje</p>
                    <p className="text-sm mt-1 p-3 bg-muted rounded-md">{request.jenkins_message}</p>
                  </div>
                )}
              </div>
            ) : (
              <p className="text-muted-foreground text-sm">
                Jenkins tomará esta solicitud cuando esté aprobada y en cola.
              </p>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Action Dialog */}
      <Dialog open={actionDialog.open} onOpenChange={(open) => setActionDialog({ ...actionDialog, open })}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {actionDialog.type === "approve" ? "Aprobar Solicitud" : "Rechazar Solicitud"}
            </DialogTitle>
            <DialogDescription>
              Solicitud #{request.id} - {request.version_tag} → {request.project_code}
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
            <Button variant="outline" onClick={() => setActionDialog({ open: false, type: "approve" })}>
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

      {/* Retry Dialog */}
      <Dialog open={retryDialog} onOpenChange={setRetryDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reintentar Ejecución</DialogTitle>
            <DialogDescription>
              ¿Está seguro que desea reintentar la ejecución de esta solicitud? 
              La solicitud volverá a estado "Aprobada" y Jenkins la ejecutará nuevamente.
            </DialogDescription>
          </DialogHeader>
          <div className="py-4 space-y-4">
            <div className="p-3 bg-muted rounded-md">
              <p className="text-sm">
                <strong>Solicitud:</strong> #{request.id}
              </p>
              <p className="text-sm">
                <strong>Versión:</strong> {request.version_tag}
              </p>
              <p className="text-sm">
                <strong>Proyecto:</strong> {request.project_code} ({request.project_region})
              </p>
            </div>
            <Textarea
              placeholder="Motivo del reintento (opcional)"
              value={retryReason}
              onChange={(e) => setRetryReason(e.target.value)}
              rows={2}
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => { setRetryDialog(false); setRetryReason(""); }}>
              Cancelar
            </Button>
            <Button
              onClick={handleRetry}
              disabled={isSubmitting}
              className="bg-warning text-warning-foreground hover:bg-warning/90"
            >
              {isSubmitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <>
                  <RefreshCcw className="h-4 w-4 mr-2" />
                  Confirmar Reintento
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

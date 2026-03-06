import { useState } from "react";
import { Download, FileText, Link as LinkIcon, Loader2, Trash2, ExternalLink, Ban } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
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
import { EvidenceFile, REQUIRED_EVIDENCE_CATEGORIES } from "@/hooks/useEvidenceStatus";

interface EvidenceListProps {
  evidence: EvidenceFile[];
  canDelete: boolean;
  onDelete: () => void;
}

const categoryColors: Record<string, string> = {
  funcional: "bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-300",
  tecnica: "bg-purple-100 text-purple-800 dark:bg-purple-900 dark:text-purple-300",
  rollback: "bg-orange-100 text-orange-800 dark:bg-orange-900 dark:text-orange-300",
  security: "bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-300",
  // Legacy categories
  Pruebas: "bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-300",
  Documentación: "bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-300",
  Rollback: "bg-orange-100 text-orange-800 dark:bg-orange-900 dark:text-orange-300",
  Seguridad: "bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-300",
  Logs: "bg-gray-100 text-gray-800 dark:bg-gray-700 dark:text-gray-300",
  Otros: "bg-purple-100 text-purple-800 dark:bg-purple-900 dark:text-purple-300",
};

function formatFileSize(bytes: number): string {
  if (bytes === 0) return "—";
  const k = 1024;
  const sizes = ["Bytes", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
}

function getCategoryLabel(category: string): string {
  const found = REQUIRED_EVIDENCE_CATEGORIES.find(c => c.key === category);
  return found?.label || category;
}

export default function EvidenceList({ evidence, canDelete, onDelete }: EvidenceListProps) {
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const handleDownload = async (file: EvidenceFile) => {
    // If it's a link, just open it
    if (file.link_url) {
      window.open(file.link_url, "_blank");
      return;
    }

    if (!file.gcs_object_path) {
      toast.error("No hay archivo para descargar");
      return;
    }

    setDownloadingId(file.id);

    try {
      const { data: { session } } = await supabase.auth.getSession();

      const response = await supabase.functions.invoke("evidence-download", {
        body: { gcs_object_path: file.gcs_object_path },
        headers: session?.access_token
          ? { Authorization: `Bearer ${session.access_token}` }
          : undefined,
      });

      if (response.error || !response.data?.ok) {
        throw new Error(response.data?.error || "Error al obtener enlace de descarga");
      }

      window.open(response.data.signed_url, "_blank");
    } catch (error: unknown) {
      console.error("Download error:", error);
      const message = error instanceof Error ? error.message : "Error desconocido";
      toast.error("Error al descargar", { description: message });
    } finally {
      setDownloadingId(null);
    }
  };

  const handleDelete = async (file: EvidenceFile) => {
    setDeletingId(file.id);

    try {
      const { error } = await supabase
        .from("evidence_files")
        .delete()
        .eq("id", file.id);

      if (error) {
        throw error;
      }

      toast.success("Evidencia eliminada");
      onDelete();
    } catch (error: unknown) {
      console.error("Delete error:", error);
      const message = error instanceof Error ? error.message : "Error desconocido";
      toast.error("Error al eliminar", { description: message });
    } finally {
      setDeletingId(null);
    }
  };

  if (evidence.length === 0) {
    return (
      <div className="text-center py-8 text-muted-foreground">
        <FileText className="h-12 w-12 mx-auto mb-2 opacity-50" />
        <p>No hay evidencias cargadas</p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {evidence.map((file) => (
        <div
          key={file.id}
          className="flex items-center justify-between p-3 border rounded-lg bg-card hover:bg-accent/50 transition-colors"
        >
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 mb-1 flex-wrap">
              <Badge className={categoryColors[file.category] || "bg-gray-100"}>
                {getCategoryLabel(file.category)}
              </Badge>
              {file.is_not_applicable && (
                <Badge variant="secondary" className="gap-1">
                  <Ban className="h-3 w-3" />
                  N/A
                </Badge>
              )}
              {file.link_url ? (
                <div className="flex items-center gap-1 text-sm font-medium text-primary truncate">
                  <LinkIcon className="h-3 w-3 flex-shrink-0" />
                  <span className="truncate">{file.link_url}</span>
                </div>
              ) : file.gcs_object_path ? (
                <span className="text-sm font-medium truncate">{file.filename}</span>
              ) : (
                <span className="text-sm text-muted-foreground italic">Sin archivo</span>
              )}
            </div>
            <div className="text-xs text-muted-foreground">
              {file.size_bytes > 0 && `${formatFileSize(file.size_bytes)} • `}
              {file.uploaded_by_name || "Usuario"} •{" "}
              {format(new Date(file.created_at), "dd MMM yyyy HH:mm", { locale: es })}
            </div>
            {file.comment && (
              <p className="text-xs text-muted-foreground mt-1 italic">"{file.comment}"</p>
            )}
          </div>
          
          <div className="flex items-center gap-1">
            {/* Download/Open button */}
            {!file.is_not_applicable && (file.link_url || file.gcs_object_path) && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => handleDownload(file)}
                disabled={downloadingId === file.id}
              >
                {downloadingId === file.id ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : file.link_url ? (
                  <ExternalLink className="h-4 w-4" />
                ) : (
                  <Download className="h-4 w-4" />
                )}
              </Button>
            )}

            {/* Delete button (admin only) */}
            {canDelete && (
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-destructive hover:text-destructive hover:bg-destructive/10"
                    disabled={deletingId === file.id}
                  >
                    {deletingId === file.id ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Trash2 className="h-4 w-4" />
                    )}
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>¿Eliminar evidencia?</AlertDialogTitle>
                    <AlertDialogDescription>
                      Esta acción no se puede deshacer. Se eliminará permanentemente esta evidencia.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Cancelar</AlertDialogCancel>
                    <AlertDialogAction
                      onClick={() => handleDelete(file)}
                      className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                    >
                      Eliminar
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

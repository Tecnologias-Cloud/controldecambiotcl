import { useState } from "react";
import { Upload, Link, Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { REQUIRED_EVIDENCE_CATEGORIES, EvidenceCategory } from "@/hooks/useEvidenceStatus";

interface EvidenceUploadFormProps {
  changeId: string;
  onUploadComplete: () => void;
  canUpload: boolean;
}

type Gate = "gate_1" | "gate_2";

const LEGACY_CATEGORIES = [
  "Pruebas",
  "Documentación", 
  "Rollback",
  "Seguridad",
  "Logs",
  "Otros",
];

function formatFileSize(bytes: number): string {
  if (bytes === 0) return "0 Bytes";
  const k = 1024;
  const sizes = ["Bytes", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
}

export default function EvidenceUploadForm({ changeId, onUploadComplete, canUpload }: EvidenceUploadFormProps) {
  const [isUploading, setIsUploading] = useState(false);
  const [selectedGate, setSelectedGate] = useState<Gate>("gate_2");
  const [selectedCategory, setSelectedCategory] = useState<string>("");
  const [comment, setComment] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [linkUrl, setLinkUrl] = useState("");
  const [isNotApplicable, setIsNotApplicable] = useState(false);
  const [uploadType, setUploadType] = useState<"file" | "link">("file");

  // Get categories based on selected gate
  const getCategories = () => {
    if (selectedGate === "gate_2") {
      return REQUIRED_EVIDENCE_CATEGORIES.map(c => ({ value: c.key, label: c.label }));
    }
    return LEGACY_CATEGORIES.map(c => ({ value: c, label: c }));
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 50 * 1024 * 1024) {
        toast.error("El archivo es demasiado grande", {
          description: "El tamaño máximo permitido es 50MB",
        });
        return;
      }
      setSelectedFile(file);
      setIsNotApplicable(false);
    }
  };

  const resetForm = () => {
    setSelectedFile(null);
    setSelectedCategory("");
    setComment("");
    setLinkUrl("");
    setIsNotApplicable(false);
    const fileInput = document.getElementById("evidence-file-input") as HTMLInputElement;
    if (fileInput) fileInput.value = "";
  };

  const handleUploadFile = async () => {
    if (!selectedFile || !selectedCategory) {
      toast.error("Faltan campos", {
        description: "Selecciona un archivo y una categoría",
      });
      return;
    }

    setIsUploading(true);

    try {
      const { data: { session } } = await supabase.auth.getSession();
      const authHeaders = session?.access_token
        ? { Authorization: `Bearer ${session.access_token}` }
        : {};

      // Step 1: Get signed URL for upload
      const initResponse = await supabase.functions.invoke("evidence-init-upload", {
        body: {
          change_id: changeId,
          gate: selectedGate,
          filename: selectedFile.name,
          content_type: selectedFile.type || "application/octet-stream",
        },
        headers: authHeaders,
      });

      if (initResponse.error || !initResponse.data?.ok) {
        throw new Error(initResponse.data?.error || "Error al iniciar la carga");
      }

      const { signed_url, object_path } = initResponse.data;

      // Step 2: Upload file to GCS
      const uploadResponse = await fetch(signed_url, {
        method: "PUT",
        headers: {
          "Content-Type": selectedFile.type || "application/octet-stream",
        },
        body: selectedFile,
      });

      if (!uploadResponse.ok) {
        throw new Error("Error al subir el archivo a GCS");
      }

      // Step 3: Confirm upload and save metadata
      const confirmResponse = await supabase.functions.invoke("evidence-confirm-upload", {
        body: {
          change_id: changeId,
          gate: selectedGate,
          category: selectedCategory,
          filename: selectedFile.name,
          gcs_object_path: object_path,
          content_type: selectedFile.type || "application/octet-stream",
          size_bytes: selectedFile.size,
          comment: comment || null,
          is_not_applicable: false,
        },
        headers: authHeaders,
      });

      if (confirmResponse.error || !confirmResponse.data?.ok) {
        throw new Error(confirmResponse.data?.error || "Error al confirmar la carga");
      }

      toast.success("Evidencia cargada", {
        description: `${selectedFile.name} se ha subido correctamente`,
      });

      resetForm();
      onUploadComplete();
    } catch (error: unknown) {
      console.error("Upload error:", error);
      const message = error instanceof Error ? error.message : "Error desconocido";
      toast.error("Error al cargar", { description: message });
    } finally {
      setIsUploading(false);
    }
  };

  const handleUploadLink = async () => {
    if (!linkUrl || !selectedCategory) {
      toast.error("Faltan campos", {
        description: "Ingresa una URL y selecciona una categoría",
      });
      return;
    }

    // Basic URL validation
    try {
      new URL(linkUrl);
    } catch {
      toast.error("URL inválida", {
        description: "Ingresa una URL válida (ej: https://...)",
      });
      return;
    }

    setIsUploading(true);

    try {
      const { data: { session } } = await supabase.auth.getSession();
      const authHeaders = session?.access_token
        ? { Authorization: `Bearer ${session.access_token}` }
        : {};

      const confirmResponse = await supabase.functions.invoke("evidence-confirm-upload", {
        body: {
          change_id: changeId,
          gate: selectedGate,
          category: selectedCategory,
          filename: linkUrl,
          gcs_object_path: null,
          link_url: linkUrl,
          content_type: "text/uri-list",
          size_bytes: 0,
          comment: comment || null,
          is_not_applicable: false,
        },
        headers: authHeaders,
      });

      if (confirmResponse.error || !confirmResponse.data?.ok) {
        throw new Error(confirmResponse.data?.error || "Error al guardar el enlace");
      }

      toast.success("Enlace guardado", {
        description: "La URL se ha registrado como evidencia",
      });

      resetForm();
      onUploadComplete();
    } catch (error: unknown) {
      console.error("Link save error:", error);
      const message = error instanceof Error ? error.message : "Error desconocido";
      toast.error("Error al guardar", { description: message });
    } finally {
      setIsUploading(false);
    }
  };

  const handleMarkNotApplicable = async () => {
    if (!selectedCategory) {
      toast.error("Selecciona una categoría", {
        description: "Indica qué categoría no aplica",
      });
      return;
    }

    setIsUploading(true);

    try {
      const { data: { session } } = await supabase.auth.getSession();
      const authHeaders = session?.access_token
        ? { Authorization: `Bearer ${session.access_token}` }
        : {};

      const confirmResponse = await supabase.functions.invoke("evidence-confirm-upload", {
        body: {
          change_id: changeId,
          gate: selectedGate,
          category: selectedCategory,
          filename: `${selectedCategory}_no_aplica`,
          gcs_object_path: null,
          link_url: null,
          content_type: "application/x-not-applicable",
          size_bytes: 0,
          comment: comment || "No aplica para esta solicitud",
          is_not_applicable: true,
        },
        headers: authHeaders,
      });

      if (confirmResponse.error || !confirmResponse.data?.ok) {
        throw new Error(confirmResponse.data?.error || "Error al marcar como N/A");
      }

      toast.success("Marcado como N/A", {
        description: `La categoría "${selectedCategory}" fue marcada como no aplicable`,
      });

      resetForm();
      onUploadComplete();
    } catch (error: unknown) {
      console.error("N/A marking error:", error);
      const message = error instanceof Error ? error.message : "Error desconocido";
      toast.error("Error", { description: message });
    } finally {
      setIsUploading(false);
    }
  };

  if (!canUpload) {
    return (
      <div className="p-4 border rounded-lg bg-muted/30 text-center text-muted-foreground">
        <p className="text-sm">No tienes permisos para subir evidencias en esta solicitud.</p>
      </div>
    );
  }

  return (
    <div className="p-4 border rounded-lg bg-muted/30 space-y-4">
      <h4 className="font-medium">Subir Evidencia</h4>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="space-y-2">
          <Label>Gate</Label>
          <Select
            value={selectedGate}
            onValueChange={(v) => {
              setSelectedGate(v as Gate);
              setSelectedCategory("");
            }}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="gate_1">Gate #1 - Pre-QA</SelectItem>
              <SelectItem value="gate_2">Gate #2 - Pre-Producción</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-2">
          <Label>Categoría</Label>
          <Select value={selectedCategory} onValueChange={setSelectedCategory}>
            <SelectTrigger>
              <SelectValue placeholder="Seleccionar categoría" />
            </SelectTrigger>
            <SelectContent>
              {getCategories().map((cat) => (
                <SelectItem key={cat.value} value={cat.value}>
                  {cat.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <Tabs value={uploadType} onValueChange={(v) => setUploadType(v as "file" | "link")}>
        <TabsList className="grid w-full grid-cols-2">
          <TabsTrigger value="file">
            <Upload className="h-4 w-4 mr-1" />
            Archivo
          </TabsTrigger>
          <TabsTrigger value="link">
            <Link className="h-4 w-4 mr-1" />
            Enlace URL
          </TabsTrigger>
        </TabsList>

        <TabsContent value="file" className="space-y-3 mt-3">
          <div className="space-y-2">
            <Label>Archivo</Label>
            <input
              id="evidence-file-input"
              type="file"
              onChange={handleFileSelect}
              className="block w-full text-sm text-muted-foreground file:mr-4 file:py-2 file:px-4 file:rounded-md file:border-0 file:text-sm file:font-medium file:bg-primary file:text-primary-foreground hover:file:bg-primary/90 cursor-pointer"
            />
            {selectedFile && (
              <p className="text-xs text-muted-foreground">
                {selectedFile.name} ({formatFileSize(selectedFile.size)})
              </p>
            )}
          </div>
        </TabsContent>

        <TabsContent value="link" className="space-y-3 mt-3">
          <div className="space-y-2">
            <Label>URL del enlace</Label>
            <Input
              type="url"
              value={linkUrl}
              onChange={(e) => setLinkUrl(e.target.value)}
              placeholder="https://..."
            />
          </div>
        </TabsContent>
      </Tabs>

      <div className="space-y-2">
        <Label>Comentario (opcional)</Label>
        <Textarea
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          placeholder="Descripción o notas sobre esta evidencia..."
          rows={2}
        />
      </div>

      {selectedGate === "gate_2" && selectedCategory && (
        <div className="flex items-center space-x-2 p-2 bg-orange-50 dark:bg-orange-950/20 rounded border border-orange-200 dark:border-orange-800">
          <Checkbox
            id="not-applicable"
            checked={isNotApplicable}
            onCheckedChange={(checked) => setIsNotApplicable(checked === true)}
          />
          <label
            htmlFor="not-applicable"
            className="text-sm font-medium leading-none cursor-pointer"
          >
            Marcar como "No aplica" para esta categoría
          </label>
        </div>
      )}

      <div className="flex gap-2">
        {isNotApplicable ? (
          <Button
            onClick={handleMarkNotApplicable}
            disabled={!selectedCategory || isUploading}
            variant="outline"
            className="flex-1"
          >
            {isUploading ? (
              <>
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                Guardando...
              </>
            ) : (
              "Marcar como N/A"
            )}
          </Button>
        ) : (
          <Button
            onClick={uploadType === "file" ? handleUploadFile : handleUploadLink}
            disabled={
              (uploadType === "file" && !selectedFile) ||
              (uploadType === "link" && !linkUrl) ||
              !selectedCategory ||
              isUploading
            }
            className="flex-1"
          >
            {isUploading ? (
              <>
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                {uploadType === "file" ? "Subiendo..." : "Guardando..."}
              </>
            ) : (
              <>
                {uploadType === "file" ? (
                  <Upload className="h-4 w-4 mr-2" />
                ) : (
                  <Link className="h-4 w-4 mr-2" />
                )}
                {uploadType === "file" ? "Subir Evidencia" : "Guardar Enlace"}
              </>
            )}
          </Button>
        )}
      </div>
    </div>
  );
}

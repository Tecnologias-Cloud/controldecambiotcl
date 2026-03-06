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
import { REQUIRED_EVIDENCE_CATEGORIES } from "@/hooks/useVersionEvidenceStatus";

interface VersionEvidenceUploadFormProps {
  projectCode: string;
  versionTag: string;
  onUploadComplete: () => void;
  canUpload: boolean;
}

function formatFileSize(bytes: number): string {
  if (bytes === 0) return "0 Bytes";
  const k = 1024;
  const sizes = ["Bytes", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
}

export default function VersionEvidenceUploadForm({ 
  projectCode, 
  versionTag, 
  onUploadComplete, 
  canUpload 
}: VersionEvidenceUploadFormProps) {
  const [isUploading, setIsUploading] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState<string>("");
  const [comment, setComment] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [linkUrl, setLinkUrl] = useState("");
  const [isNotApplicable, setIsNotApplicable] = useState(false);
  const [uploadType, setUploadType] = useState<"file" | "link">("file");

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
    const fileInput = document.getElementById("version-evidence-file-input") as HTMLInputElement;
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
      if (!session) throw new Error("No hay sesión activa");

      const authHeaders = { Authorization: `Bearer ${session.access_token}` };

      // Step 1: Get signed URL for upload
      const initResponse = await supabase.functions.invoke("evidence-init-upload", {
        body: {
          change_id: `${projectCode}_${versionTag}`, // Use project+version as identifier
          gate: "gate_1",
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

      // Step 3: Save metadata to version_evidence table
      const { data: profile } = await supabase
        .from("profiles")
        .select("full_name")
        .eq("id", session.user.id)
        .single();

      const { error: insertError } = await supabase
        .from("version_evidence")
        .insert({
          project_code: projectCode,
          version_tag: versionTag,
          gate: "gate_1",
          category: selectedCategory,
          filename: selectedFile.name,
          gcs_object_path: object_path,
          content_type: selectedFile.type || "application/octet-stream",
          size_bytes: selectedFile.size,
          uploaded_by: session.user.id,
          uploaded_by_name: profile?.full_name || session.user.email,
          comment: comment || null,
          is_not_applicable: false,
        });

      if (insertError) throw insertError;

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
      if (!session) throw new Error("No hay sesión activa");

      const { data: profile } = await supabase
        .from("profiles")
        .select("full_name")
        .eq("id", session.user.id)
        .single();

      const { error: insertError } = await supabase
        .from("version_evidence")
        .insert({
          project_code: projectCode,
          version_tag: versionTag,
          gate: "gate_1",
          category: selectedCategory,
          filename: linkUrl,
          gcs_object_path: null,
          link_url: linkUrl,
          content_type: "text/uri-list",
          size_bytes: 0,
          uploaded_by: session.user.id,
          uploaded_by_name: profile?.full_name || session.user.email,
          comment: comment || null,
          is_not_applicable: false,
        });

      if (insertError) throw insertError;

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
      if (!session) throw new Error("No hay sesión activa");

      const { data: profile } = await supabase
        .from("profiles")
        .select("full_name")
        .eq("id", session.user.id)
        .single();

      const { error: insertError } = await supabase
        .from("version_evidence")
        .insert({
          project_code: projectCode,
          version_tag: versionTag,
          gate: "gate_1",
          category: selectedCategory,
          filename: `${selectedCategory}_no_aplica`,
          gcs_object_path: null,
          link_url: null,
          content_type: "application/x-not-applicable",
          size_bytes: 0,
          uploaded_by: session.user.id,
          uploaded_by_name: profile?.full_name || session.user.email,
          comment: comment || "No aplica para esta versión",
          is_not_applicable: true,
        });

      if (insertError) throw insertError;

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
        <p className="text-sm">No tienes permisos para subir evidencias. Solo admin y gestor pueden hacerlo.</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <Label>Categoría</Label>
        <Select value={selectedCategory} onValueChange={setSelectedCategory}>
          <SelectTrigger>
            <SelectValue placeholder="Seleccionar categoría" />
          </SelectTrigger>
          <SelectContent>
            {REQUIRED_EVIDENCE_CATEGORIES.map((cat) => (
              <SelectItem key={cat.key} value={cat.key}>
                {cat.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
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
              id="version-evidence-file-input"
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

      {selectedCategory && (
        <div className="flex items-center space-x-2 p-2 bg-orange-50 dark:bg-orange-950/20 rounded border border-orange-200 dark:border-orange-800">
          <Checkbox
            id="version-not-applicable"
            checked={isNotApplicable}
            onCheckedChange={(checked) => setIsNotApplicable(checked === true)}
          />
          <label
            htmlFor="version-not-applicable"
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

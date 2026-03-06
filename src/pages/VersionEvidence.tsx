import { useState, useEffect, useCallback } from "react";
import { FileCheck, Package, Filter, RefreshCw } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import VersionEvidenceUploadForm from "@/components/evidence/VersionEvidenceUploadForm";
import VersionEvidenceList from "@/components/evidence/VersionEvidenceList";
import VersionEvidenceChecklist from "@/components/evidence/VersionEvidenceChecklist";
import { useVersionEvidenceStatus, REQUIRED_EVIDENCE_CATEGORIES } from "@/hooks/useVersionEvidenceStatus";
import { useAuth } from "@/contexts/AuthContext";

interface QAVersion {
  id: number;
  tag: string;
  detected_at: string;
  source: string;
  notes: string | null;
  is_active: boolean;
}

interface Project {
  id: string;
  code: string;
  name: string;
}

export default function VersionEvidence() {
  const { isAdmin, isGestor } = useAuth();
  const [projects, setProjects] = useState<Project[]>([]);
  const [versions, setVersions] = useState<QAVersion[]>([]);
  const [selectedProject, setSelectedProject] = useState<string>("");
  const [selectedVersion, setSelectedVersion] = useState<string>("");
  const [isLoadingProjects, setIsLoadingProjects] = useState(true);
  const [isLoadingVersions, setIsLoadingVersions] = useState(false);

  const canUpload = isAdmin || isGestor;

  // Fetch evidence status for selected project+version
  const evidenceStatus = useVersionEvidenceStatus(
    selectedProject || undefined,
    selectedVersion || undefined
  );

  // Load projects on mount
  useEffect(() => {
    async function fetchProjects() {
      setIsLoadingProjects(true);
      try {
        const { data, error } = await supabase
          .from("projects")
          .select("id, code, name")
          .eq("is_active", true)
          .order("name");

        if (error) throw error;
        setProjects(data || []);
      } catch (error) {
        console.error("Error fetching projects:", error);
        toast.error("Error al cargar proyectos");
      } finally {
        setIsLoadingProjects(false);
      }
    }
    fetchProjects();
  }, []);

  // Load versions when project changes
  useEffect(() => {
    if (!selectedProject) {
      setVersions([]);
      setSelectedVersion("");
      return;
    }

    async function fetchVersions() {
      setIsLoadingVersions(true);
      try {
        const { data, error } = await supabase
          .from("qa_versions")
          .select("*")
          .eq("is_active", true)
          .order("detected_at", { ascending: false });

        if (error) throw error;
        setVersions(data || []);
      } catch (error) {
        console.error("Error fetching versions:", error);
        toast.error("Error al cargar versiones");
      } finally {
        setIsLoadingVersions(false);
      }
    }
    fetchVersions();
  }, [selectedProject]);

  const selectedProjectData = projects.find(p => p.code === selectedProject);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-foreground flex items-center gap-2">
            <FileCheck className="h-6 w-6 text-primary" />
            Evidencias por Versión
          </h1>
          <p className="text-muted-foreground mt-1">
            Carga evidencias de QA aprobado para versiones que pasarán a producción
          </p>
        </div>
      </div>

      {/* Filters */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-lg flex items-center gap-2">
            <Filter className="h-4 w-4" />
            Seleccionar Proyecto y Versión
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <label className="text-sm font-medium">Proyecto</label>
              {isLoadingProjects ? (
                <Skeleton className="h-10 w-full" />
              ) : (
                <Select 
                  value={selectedProject} 
                  onValueChange={(v) => {
                    setSelectedProject(v);
                    setSelectedVersion("");
                  }}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Seleccionar proyecto..." />
                  </SelectTrigger>
                  <SelectContent>
                    {projects.map((p) => (
                      <SelectItem key={p.id} value={p.code}>
                        {p.name} ({p.code})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium">Versión/Tag</label>
              {isLoadingVersions ? (
                <Skeleton className="h-10 w-full" />
              ) : (
                <Select 
                  value={selectedVersion} 
                  onValueChange={setSelectedVersion}
                  disabled={!selectedProject}
                >
                  <SelectTrigger>
                    <SelectValue placeholder={selectedProject ? "Seleccionar versión..." : "Primero selecciona un proyecto"} />
                  </SelectTrigger>
                  <SelectContent>
                    {versions.map((v) => (
                      <SelectItem key={v.id} value={v.tag}>
                        <div className="flex items-center gap-2">
                          <Package className="h-3 w-3" />
                          {v.tag}
                        </div>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Main content - only show when project and version selected */}
      {selectedProject && selectedVersion ? (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left: Upload Form and List */}
          <div className="lg:col-span-2 space-y-6">
            {/* Upload Form */}
            <Card>
              <CardHeader>
                <CardTitle>Cargar Evidencia</CardTitle>
                <CardDescription>
                  Proyecto: <span className="font-medium">{selectedProjectData?.name}</span> • 
                  Versión: <span className="font-medium">{selectedVersion}</span>
                </CardDescription>
              </CardHeader>
              <CardContent>
                <VersionEvidenceUploadForm
                  projectCode={selectedProject}
                  versionTag={selectedVersion}
                  onUploadComplete={evidenceStatus.refetch}
                  canUpload={canUpload}
                />
              </CardContent>
            </Card>

            {/* Evidence List */}
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle>Evidencias Cargadas</CardTitle>
                  <Button 
                    variant="ghost" 
                    size="sm" 
                    onClick={evidenceStatus.refetch}
                    disabled={evidenceStatus.isLoading}
                  >
                    <RefreshCw className={`h-4 w-4 ${evidenceStatus.isLoading ? 'animate-spin' : ''}`} />
                  </Button>
                </div>
              </CardHeader>
              <CardContent>
                <VersionEvidenceList
                  evidence={evidenceStatus.evidence}
                  isLoading={evidenceStatus.isLoading}
                  canDelete={isAdmin}
                  onDelete={evidenceStatus.refetch}
                />
              </CardContent>
            </Card>
          </div>

          {/* Right: Checklist Status */}
          <div className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center justify-between">
                  Estado de Evidencias
                  {evidenceStatus.isComplete ? (
                    <Badge className="bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-300">
                      Completo
                    </Badge>
                  ) : (
                    <Badge variant="secondary">
                      Pendiente
                    </Badge>
                  )}
                </CardTitle>
                <CardDescription>
                  Categorías requeridas para producción
                </CardDescription>
              </CardHeader>
              <CardContent>
                <VersionEvidenceChecklist evidenceStatus={evidenceStatus} />
              </CardContent>
            </Card>

            {/* Info card */}
            <Card className="bg-muted/30">
              <CardContent className="pt-6">
                <h4 className="font-medium mb-2">¿Cómo funciona?</h4>
                <ul className="text-sm text-muted-foreground space-y-2">
                  <li>• Carga evidencias una vez completado QA</li>
                  <li>• Las evidencias quedan disponibles por versión</li>
                  <li>• Al crear solicitud PROD, se vinculan automáticamente</li>
                  <li>• Puedes agregar más evidencias en la solicitud</li>
                </ul>
              </CardContent>
            </Card>
          </div>
        </div>
      ) : (
        <Card className="border-dashed">
          <CardContent className="py-12 text-center">
            <Package className="h-12 w-12 mx-auto text-muted-foreground/50 mb-4" />
            <h3 className="font-medium text-lg mb-2">Selecciona un proyecto y versión</h3>
            <p className="text-muted-foreground max-w-md mx-auto">
              Para cargar o ver evidencias, primero selecciona el proyecto y la versión del catálogo QA que deseas documentar.
            </p>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

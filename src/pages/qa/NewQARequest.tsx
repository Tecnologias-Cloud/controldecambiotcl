import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Loader2, Send, ArrowLeft } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

interface QAVersion {
  id: number;
  tag: string;
}

interface QAProject {
  id: number;
  project_code: string;
  project_name: string;
  project_region: string;
}

export default function NewQARequest() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { user } = useAuth();
  const { toast } = useToast();

  const [versions, setVersions] = useState<QAVersion[]>([]);
  const [projects, setProjects] = useState<QAProject[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Form state
  const [selectedTag, setSelectedTag] = useState(searchParams.get("tag") || "");
  const [selectedProjects, setSelectedProjects] = useState<string[]>([]);
  const [notes, setNotes] = useState("");

  useEffect(() => {
    const fetchData = async () => {
      setIsLoading(true);
      
      // Fetch versions
      const { data: versionsData } = await supabase
        .from("qa_versions")
        .select("id, tag")
        .eq("is_active", true)
        .order("detected_at", { ascending: false });

      // Fetch projects
      const { data: projectsData } = await supabase
        .from("qa_projects")
        .select("id, project_code, project_name, project_region")
        .eq("is_active", true)
        .order("project_region", { ascending: true });

      setVersions(versionsData || []);
      setProjects(projectsData || []);
      setIsLoading(false);
    };

    fetchData();
  }, []);

  const toggleProject = (projectCode: string) => {
    setSelectedProjects((prev) =>
      prev.includes(projectCode)
        ? prev.filter((p) => p !== projectCode)
        : [...prev, projectCode]
    );
  };

  const selectAllByRegion = (region: string) => {
    const regionProjects = projects
      .filter((p) => p.project_region === region)
      .map((p) => p.project_code);
    
    const allSelected = regionProjects.every((p) => selectedProjects.includes(p));
    
    if (allSelected) {
      setSelectedProjects((prev) => prev.filter((p) => !regionProjects.includes(p)));
    } else {
      setSelectedProjects((prev) => [...new Set([...prev, ...regionProjects])]);
    }
  };

  const handleSubmit = async () => {
    if (!selectedTag) {
      toast({ title: "Error", description: "Selecciona una versión", variant: "destructive" });
      return;
    }
    if (selectedProjects.length === 0) {
      toast({ title: "Error", description: "Selecciona al menos un proyecto", variant: "destructive" });
      return;
    }

    setIsSubmitting(true);

    try {
      const { data: { session } } = await supabase.auth.getSession();
      
      const response = await supabase.functions.invoke("qa-requests-create-batch", {
        body: {
          created_by: user?.email,
          version_tag: selectedTag,
          notes,
          projects: selectedProjects,
        },
        headers: session?.access_token 
          ? { Authorization: `Bearer ${session.access_token}` }
          : undefined,
      });

      if (response.error) {
        throw new Error(response.error.message);
      }

      if (!response.data?.ok) {
        throw new Error(response.data?.error || "Error al crear solicitud");
      }

      toast({
        title: "Solicitud creada",
        description: `Se crearon ${response.data.created_count} solicitudes QA`,
      });

      navigate("/qa/aprobaciones");
    } catch (error: any) {
      console.error("Error creating request:", error);
      toast({
        title: "Error",
        description: error.message || "No se pudo crear la solicitud",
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

  const projectsByRegion = {
    QA_ES: projects.filter((p) => p.project_region === "QA_ES"),
    QA_CL: projects.filter((p) => p.project_region === "QA_CL"),
  };

  return (
    <div className="space-y-6 animate-fade-in max-w-3xl mx-auto">
      <div className="flex items-center gap-4">
        <Button variant="ghost" size="icon" onClick={() => navigate("/qa/catalogo")}>
          <ArrowLeft className="h-4 w-4" />
        </Button>
        <div>
          <h1 className="text-2xl font-bold text-foreground">Nueva Solicitud QA</h1>
          <p className="text-muted-foreground">Crear solicitud de despliegue QA</p>
        </div>
      </div>

      <Card className="shadow-card">
        <CardHeader>
          <CardTitle>Datos de la Solicitud</CardTitle>
          <CardDescription>
            Selecciona la versión y los proyectos destino
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          {/* Version selector */}
          <div className="space-y-2">
            <Label htmlFor="version">Versión (Tag)</Label>
            <Select value={selectedTag} onValueChange={setSelectedTag}>
              <SelectTrigger>
                <SelectValue placeholder="Selecciona una versión" />
              </SelectTrigger>
              <SelectContent>
                {versions.map((v) => (
                  <SelectItem key={v.id} value={v.tag}>
                    {v.tag}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Projects selector */}
          <div className="space-y-4">
            <Label>Proyectos Destino</Label>
            
            {/* QA España */}
            <div className="border rounded-lg p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-medium text-sm">QA España</span>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => selectAllByRegion("QA_ES")}
                >
                  {projectsByRegion.QA_ES.every((p) => selectedProjects.includes(p.project_code))
                    ? "Deseleccionar todos"
                    : "Seleccionar todos"}
                </Button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {projectsByRegion.QA_ES.map((project) => (
                  <div key={project.id} className="flex items-center space-x-2">
                    <Checkbox
                      id={project.project_code}
                      checked={selectedProjects.includes(project.project_code)}
                      onCheckedChange={() => toggleProject(project.project_code)}
                    />
                    <Label htmlFor={project.project_code} className="text-sm cursor-pointer">
                      {project.project_name}
                    </Label>
                  </div>
                ))}
              </div>
            </div>

            {/* QA Chile */}
            <div className="border rounded-lg p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-medium text-sm">QA Chile</span>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => selectAllByRegion("QA_CL")}
                >
                  {projectsByRegion.QA_CL.every((p) => selectedProjects.includes(p.project_code))
                    ? "Deseleccionar todos"
                    : "Seleccionar todos"}
                </Button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {projectsByRegion.QA_CL.map((project) => (
                  <div key={project.id} className="flex items-center space-x-2">
                    <Checkbox
                      id={project.project_code}
                      checked={selectedProjects.includes(project.project_code)}
                      onCheckedChange={() => toggleProject(project.project_code)}
                    />
                    <Label htmlFor={project.project_code} className="text-sm cursor-pointer">
                      {project.project_name}
                    </Label>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Notes */}
          <div className="space-y-2">
            <Label htmlFor="notes">Notas (opcional)</Label>
            <Textarea
              id="notes"
              placeholder="Incidencias que resuelve, cambios especiales, etc."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={3}
            />
          </div>

          {/* Submit */}
          <div className="flex justify-end gap-3">
            <Button variant="outline" onClick={() => navigate("/qa/catalogo")}>
              Cancelar
            </Button>
            <Button onClick={handleSubmit} disabled={isSubmitting}>
              {isSubmitting ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  Creando...
                </>
              ) : (
                <>
                  <Send className="h-4 w-4 mr-2" />
                  Crear Solicitud ({selectedProjects.length} proyectos)
                </>
              )}
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

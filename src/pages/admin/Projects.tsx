import { useEffect, useState } from "react";
import { 
  Plus, 
  Loader2, 
  FolderKanban,
  Edit,
  X,
  Trash2
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

interface Project {
  id: string;
  name: string;
  code: string;
  git_repo_url: string | null;
  default_branch_qa: string | null;
  default_branch_prod: string | null;
  jenkins_job_prod: string | null;
  jenkins_job_qa: string | null;
  default_environment: string | null;
  is_active: boolean;
}

interface ProjectNamespace {
  id: string;
  environment: string;
  namespace: string;
}

const ENVIRONMENTS = [
  "Producción España",
  "Producción Chile",
  "QA España",
  "QA Chile",
];

export default function ProjectsAdmin() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [showDialog, setShowDialog] = useState(false);
  const [editingProject, setEditingProject] = useState<Project | null>(null);
  const [formData, setFormData] = useState({
    name: "",
    code: "",
    git_repo_url: "",
    default_branch_qa: "qa",
    default_branch_prod: "main",
    jenkins_job_prod: "",
    jenkins_job_qa: "",
    default_environment: "Producción España",
    is_active: true,
  });
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Namespace management
  const [namespaces, setNamespaces] = useState<ProjectNamespace[]>([]);
  const [newNamespace, setNewNamespace] = useState({ environment: "", namespace: "" });

  useEffect(() => {
    fetchProjects();
  }, []);

  const fetchProjects = async () => {
    setIsLoading(true);
    
    const { data } = await supabase
      .from("projects")
      .select("*")
      .order("name");

    if (data) setProjects(data);
    setIsLoading(false);
  };

  const fetchNamespaces = async (projectId: string) => {
    const { data } = await supabase
      .from("project_environment_namespaces")
      .select("*")
      .eq("project_id", projectId)
      .order("environment");

    if (data) setNamespaces(data);
  };

  const openCreateDialog = () => {
    setEditingProject(null);
    setFormData({
      name: "",
      code: "",
      git_repo_url: "",
      default_branch_qa: "qa",
      default_branch_prod: "main",
      jenkins_job_prod: "",
      jenkins_job_qa: "",
      default_environment: "Producción España",
      is_active: true,
    });
    setNamespaces([]);
    setNewNamespace({ environment: "", namespace: "" });
    setShowDialog(true);
  };

  const openEditDialog = async (project: Project) => {
    setEditingProject(project);
    setFormData({
      name: project.name,
      code: project.code,
      git_repo_url: project.git_repo_url || "",
      default_branch_qa: project.default_branch_qa || "qa",
      default_branch_prod: project.default_branch_prod || "main",
      jenkins_job_prod: project.jenkins_job_prod || "",
      jenkins_job_qa: project.jenkins_job_qa || "",
      default_environment: project.default_environment || "Producción España",
      is_active: project.is_active,
    });
    setNewNamespace({ environment: "", namespace: "" });
    await fetchNamespaces(project.id);
    setShowDialog(true);
  };

  const addNamespace = async () => {
    if (!newNamespace.environment || !newNamespace.namespace) {
      toast.error("Selecciona un entorno e ingresa el namespace");
      return;
    }

    if (editingProject) {
      // Save to DB immediately when editing
      const { data, error } = await supabase
        .from("project_environment_namespaces")
        .insert({
          project_id: editingProject.id,
          environment: newNamespace.environment,
          namespace: newNamespace.namespace.trim(),
        })
        .select()
        .single();

      if (error) {
        toast.error("Error al agregar namespace", { description: error.message });
        return;
      }

      setNamespaces([...namespaces, data]);
    } else {
      // Add to local state for new project
      setNamespaces([
        ...namespaces,
        {
          id: crypto.randomUUID(),
          environment: newNamespace.environment,
          namespace: newNamespace.namespace.trim(),
        },
      ]);
    }

    setNewNamespace({ environment: "", namespace: "" });
    toast.success("Namespace agregado");
  };

  const removeNamespace = async (ns: ProjectNamespace) => {
    if (editingProject) {
      // Delete from DB
      const { error } = await supabase
        .from("project_environment_namespaces")
        .delete()
        .eq("id", ns.id);

      if (error) {
        toast.error("Error al eliminar namespace");
        return;
      }
    }

    setNamespaces(namespaces.filter((n) => n.id !== ns.id));
    toast.success("Namespace eliminado");
  };

  const handleSave = async () => {
    if (!formData.name || !formData.code) {
      toast.error("Nombre y código son requeridos");
      return;
    }

    setIsSubmitting(true);
    
    try {
      if (editingProject) {
        await supabase
          .from("projects")
          .update({
            name: formData.name,
            code: formData.code.toUpperCase(),
            git_repo_url: formData.git_repo_url || null,
            default_branch_qa: formData.default_branch_qa,
            default_branch_prod: formData.default_branch_prod,
            jenkins_job_prod: formData.jenkins_job_prod || null,
            jenkins_job_qa: formData.jenkins_job_qa || null,
            default_environment: formData.default_environment,
            is_active: formData.is_active,
          })
          .eq("id", editingProject.id);
        
        toast.success("Proyecto actualizado");
      } else {
        // Create new project
        const { data: newProject, error: createError } = await supabase
          .from("projects")
          .insert({
            name: formData.name,
            code: formData.code.toUpperCase(),
            git_repo_url: formData.git_repo_url || null,
            default_branch_qa: formData.default_branch_qa,
            default_branch_prod: formData.default_branch_prod,
            jenkins_job_prod: formData.jenkins_job_prod || null,
            jenkins_job_qa: formData.jenkins_job_qa || null,
            default_environment: formData.default_environment,
            is_active: formData.is_active,
          })
          .select()
          .single();

        if (createError) throw createError;

        // Save namespaces for new project
        if (namespaces.length > 0 && newProject) {
          await supabase.from("project_environment_namespaces").insert(
            namespaces.map((ns) => ({
              project_id: newProject.id,
              environment: ns.environment,
              namespace: ns.namespace,
            }))
          );
        }
        
        toast.success("Proyecto creado");
      }

      setShowDialog(false);
      fetchProjects();

    } catch (error: any) {
      toast.error("Error al guardar", { description: error.message });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Proyectos</h1>
          <p className="text-muted-foreground">Administra los proyectos del sistema</p>
        </div>
        <Button onClick={openCreateDialog} className="gradient-primary">
          <Plus className="mr-2 h-4 w-4" />
          Nuevo Proyecto
        </Button>
      </div>

      <Card className="shadow-card">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <FolderKanban className="h-5 w-5" />
            Listado de Proyectos
          </CardTitle>
          <CardDescription>
            {projects.length} proyecto(s) registrado(s)
          </CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="flex items-center justify-center h-32">
              <Loader2 className="h-8 w-8 animate-spin text-primary" />
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Nombre</TableHead>
                  <TableHead>Código</TableHead>
                  <TableHead>Repositorio</TableHead>
                  <TableHead>Jenkins Prod</TableHead>
                  <TableHead>Estado</TableHead>
                  <TableHead className="text-right">Acciones</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {projects.map((project) => (
                  <TableRow key={project.id}>
                    <TableCell className="font-medium">{project.name}</TableCell>
                    <TableCell>
                      <Badge variant="outline">{project.code}</Badge>
                    </TableCell>
                    <TableCell className="font-mono text-sm max-w-xs truncate">
                      {project.git_repo_url || "—"}
                    </TableCell>
                    <TableCell className="font-mono text-sm">
                      {project.jenkins_job_prod || "—"}
                    </TableCell>
                    <TableCell>
                      <Badge variant={project.is_active ? "default" : "secondary"}>
                        {project.is_active ? "Activo" : "Inactivo"}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <Button 
                        variant="ghost" 
                        size="sm"
                        onClick={() => openEditDialog(project)}
                      >
                        <Edit className="h-4 w-4" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* Create/Edit Dialog */}
      <Dialog open={showDialog} onOpenChange={setShowDialog}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>
              {editingProject ? "Editar Proyecto" : "Nuevo Proyecto"}
            </DialogTitle>
            <DialogDescription>
              {editingProject ? "Modifica los datos del proyecto" : "Crea un nuevo proyecto"}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 max-h-[65vh] overflow-y-auto pr-2">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Nombre *</Label>
                <Input
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  placeholder="Pecunpay"
                />
              </div>
              <div className="space-y-2">
                <Label>Código *</Label>
                <Input
                  value={formData.code}
                  onChange={(e) => setFormData({ ...formData, code: e.target.value.toUpperCase() })}
                  placeholder="PECUNPAY"
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label>URL Repositorio Git</Label>
              <Input
                value={formData.git_repo_url}
                onChange={(e) => setFormData({ ...formData, git_repo_url: e.target.value })}
                placeholder="https://gitlab.com/company/project"
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Rama QA</Label>
                <Input
                  value={formData.default_branch_qa}
                  onChange={(e) => setFormData({ ...formData, default_branch_qa: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label>Rama Producción</Label>
                <Input
                  value={formData.default_branch_prod}
                  onChange={(e) => setFormData({ ...formData, default_branch_prod: e.target.value })}
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Job Jenkins Prod</Label>
                <Input
                  value={formData.jenkins_job_prod}
                  onChange={(e) => setFormData({ ...formData, jenkins_job_prod: e.target.value })}
                  placeholder="PROJECT-PROD-DEPLOY"
                />
              </div>
              <div className="space-y-2">
                <Label>Job Jenkins QA</Label>
                <Input
                  value={formData.jenkins_job_qa}
                  onChange={(e) => setFormData({ ...formData, jenkins_job_qa: e.target.value })}
                  placeholder="PROJECT-QA-DEPLOY"
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label>Entorno por Defecto</Label>
              <Select
                value={formData.default_environment}
                onValueChange={(value) => setFormData({ ...formData, default_environment: value })}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {ENVIRONMENTS.map((env) => (
                    <SelectItem key={env} value={env}>
                      {env}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Namespaces Section */}
            <div className="space-y-3 pt-4 border-t">
              <Label className="text-base font-semibold">Namespaces por Entorno</Label>
              <p className="text-sm text-muted-foreground">
                Define los namespaces Kubernetes disponibles para cada entorno
              </p>

              {/* Existing namespaces */}
              {namespaces.length > 0 && (
                <div className="space-y-2">
                  {namespaces.map((ns) => (
                    <div
                      key={ns.id}
                      className="flex items-center justify-between bg-muted/50 rounded-md px-3 py-2"
                    >
                      <div className="flex items-center gap-3">
                        <Badge variant="outline" className="text-xs">
                          {ns.environment}
                        </Badge>
                        <span className="font-mono text-sm">{ns.namespace}</span>
                      </div>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-7 w-7 p-0 text-destructive hover:text-destructive"
                        onClick={() => removeNamespace(ns)}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  ))}
                </div>
              )}

              {/* Add new namespace */}
              <div className="flex items-end gap-2">
                <div className="flex-1 space-y-1">
                  <Label className="text-xs">Entorno</Label>
                  <Select
                    value={newNamespace.environment}
                    onValueChange={(value) =>
                      setNewNamespace({ ...newNamespace, environment: value })
                    }
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Seleccionar entorno" />
                    </SelectTrigger>
                    <SelectContent>
                      {ENVIRONMENTS.map((env) => (
                        <SelectItem key={env} value={env}>
                          {env}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex-[2] space-y-1">
                  <Label className="text-xs">Namespace</Label>
                  <Input
                    value={newNamespace.namespace}
                    onChange={(e) =>
                      setNewNamespace({ ...newNamespace, namespace: e.target.value })
                    }
                    placeholder="ccc-proyecto-apis-prod"
                  />
                </div>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={addNamespace}
                  className="h-9"
                >
                  <Plus className="h-4 w-4 mr-1" />
                  Agregar
                </Button>
              </div>
            </div>

            <div className="flex items-center space-x-2 pt-2">
              <Checkbox
                id="is_active"
                checked={formData.is_active}
                onCheckedChange={(checked) => 
                  setFormData({ ...formData, is_active: checked as boolean })
                }
              />
              <Label htmlFor="is_active">Proyecto activo</Label>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowDialog(false)}>
              Cancelar
            </Button>
            <Button onClick={handleSave} disabled={isSubmitting}>
              {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {editingProject ? "Guardar" : "Crear"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

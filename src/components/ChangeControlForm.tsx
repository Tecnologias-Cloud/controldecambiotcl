import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { 
  FileText, 
  User, 
  Calendar, 
  Building2, 
  AlertTriangle, 
  CheckCircle2,
  Clock,
  Send
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { FormSection } from "./FormSection";
import { PriorityBadge } from "./PriorityBadge";

const changeControlSchema = z.object({
  // Requester Information
  requesterName: z.string().min(2, "El nombre debe tener al menos 2 caracteres").max(100),
  requesterEmail: z.string().email("Correo electrónico inválido").max(255),
  department: z.string().min(1, "Seleccione un departamento"),
  requestDate: z.string().min(1, "La fecha es requerida"),
  
  // Change Details
  changeTitle: z.string().min(5, "El título debe tener al menos 5 caracteres").max(200),
  changeType: z.string().min(1, "Seleccione un tipo de cambio"),
  priority: z.string().min(1, "Seleccione una prioridad"),
  description: z.string().min(20, "La descripción debe tener al menos 20 caracteres").max(2000),
  
  // Impact Assessment
  affectedSystems: z.string().min(5, "Especifique los sistemas afectados").max(500),
  riskLevel: z.string().min(1, "Seleccione un nivel de riesgo"),
  rollbackPlan: z.string().min(10, "El plan de rollback es requerido").max(1000),
  
  // Implementation
  proposedDate: z.string().min(1, "La fecha propuesta es requerida"),
  estimatedDuration: z.string().min(1, "Especifique la duración estimada"),
  additionalNotes: z.string().max(1000).optional(),
});

type ChangeControlFormData = z.infer<typeof changeControlSchema>;

export function ChangeControlForm() {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [selectedPriority, setSelectedPriority] = useState<string>("");

  const {
    register,
    handleSubmit,
    setValue,
    reset,
    formState: { errors },
  } = useForm<ChangeControlFormData>({
    resolver: zodResolver(changeControlSchema),
    defaultValues: {
      requestDate: new Date().toISOString().split('T')[0],
    },
  });

  const onSubmit = async (data: ChangeControlFormData) => {
    setIsSubmitting(true);
    
    // Simulate API call
    await new Promise(resolve => setTimeout(resolve, 1500));
    
    console.log("Form submitted:", data);
    toast.success("Solicitud de cambio enviada", {
      description: "Su solicitud ha sido registrada exitosamente y está pendiente de aprobación.",
    });
    
    reset();
    setSelectedPriority("");
    setIsSubmitting(false);
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
      {/* Requester Information */}
      <FormSection 
        icon={User} 
        title="Información del Solicitante"
        description="Datos del responsable de la solicitud"
      >
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-2">
            <Label htmlFor="requesterName">Nombre Completo *</Label>
            <Input
              id="requesterName"
              placeholder="Juan Pérez García"
              {...register("requesterName")}
              className={errors.requesterName ? "border-destructive" : ""}
            />
            {errors.requesterName && (
              <p className="text-sm text-destructive">{errors.requesterName.message}</p>
            )}
          </div>
          
          <div className="space-y-2">
            <Label htmlFor="requesterEmail">Correo Electrónico *</Label>
            <Input
              id="requesterEmail"
              type="email"
              placeholder="juan.perez@empresa.com"
              {...register("requesterEmail")}
              className={errors.requesterEmail ? "border-destructive" : ""}
            />
            {errors.requesterEmail && (
              <p className="text-sm text-destructive">{errors.requesterEmail.message}</p>
            )}
          </div>
          
          <div className="space-y-2">
            <Label htmlFor="department">Departamento *</Label>
            <Select onValueChange={(value) => setValue("department", value)}>
              <SelectTrigger className={errors.department ? "border-destructive" : ""}>
                <SelectValue placeholder="Seleccionar departamento" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ti">Tecnología de la Información</SelectItem>
                <SelectItem value="finanzas">Finanzas</SelectItem>
                <SelectItem value="operaciones">Operaciones</SelectItem>
                <SelectItem value="rrhh">Recursos Humanos</SelectItem>
                <SelectItem value="legal">Legal</SelectItem>
                <SelectItem value="marketing">Marketing</SelectItem>
                <SelectItem value="ventas">Ventas</SelectItem>
              </SelectContent>
            </Select>
            {errors.department && (
              <p className="text-sm text-destructive">{errors.department.message}</p>
            )}
          </div>
          
          <div className="space-y-2">
            <Label htmlFor="requestDate">Fecha de Solicitud *</Label>
            <Input
              id="requestDate"
              type="date"
              {...register("requestDate")}
              className={errors.requestDate ? "border-destructive" : ""}
            />
            {errors.requestDate && (
              <p className="text-sm text-requestDate">{errors.requestDate.message}</p>
            )}
          </div>
        </div>
      </FormSection>

      {/* Change Details */}
      <FormSection 
        icon={FileText} 
        title="Detalles del Cambio"
        description="Información específica sobre el cambio propuesto"
      >
        <div className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="changeTitle">Título del Cambio *</Label>
            <Input
              id="changeTitle"
              placeholder="Actualización del sistema de facturación"
              {...register("changeTitle")}
              className={errors.changeTitle ? "border-destructive" : ""}
            />
            {errors.changeTitle && (
              <p className="text-sm text-destructive">{errors.changeTitle.message}</p>
            )}
          </div>
          
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="changeType">Tipo de Cambio *</Label>
              <Select onValueChange={(value) => setValue("changeType", value)}>
                <SelectTrigger className={errors.changeType ? "border-destructive" : ""}>
                  <SelectValue placeholder="Seleccionar tipo" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="software">Software / Aplicación</SelectItem>
                  <SelectItem value="hardware">Hardware / Infraestructura</SelectItem>
                  <SelectItem value="proceso">Proceso / Procedimiento</SelectItem>
                  <SelectItem value="red">Red / Comunicaciones</SelectItem>
                  <SelectItem value="seguridad">Seguridad</SelectItem>
                  <SelectItem value="base-datos">Base de Datos</SelectItem>
                  <SelectItem value="otro">Otro</SelectItem>
                </SelectContent>
              </Select>
              {errors.changeType && (
                <p className="text-sm text-destructive">{errors.changeType.message}</p>
              )}
            </div>
            
            <div className="space-y-2">
              <Label htmlFor="priority">Prioridad *</Label>
              <Select 
                onValueChange={(value) => {
                  setValue("priority", value);
                  setSelectedPriority(value);
                }}
              >
                <SelectTrigger className={errors.priority ? "border-destructive" : ""}>
                  <SelectValue placeholder="Seleccionar prioridad" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="baja">Baja</SelectItem>
                  <SelectItem value="media">Media</SelectItem>
                  <SelectItem value="alta">Alta</SelectItem>
                  <SelectItem value="critica">Crítica</SelectItem>
                </SelectContent>
              </Select>
              {errors.priority && (
                <p className="text-sm text-destructive">{errors.priority.message}</p>
              )}
              {selectedPriority && (
                <div className="pt-1">
                  <PriorityBadge priority={selectedPriority} />
                </div>
              )}
            </div>
          </div>
          
          <div className="space-y-2">
            <Label htmlFor="description">Descripción Detallada *</Label>
            <Textarea
              id="description"
              placeholder="Describa detalladamente el cambio propuesto, incluyendo el motivo, beneficios esperados y cualquier información relevante..."
              rows={4}
              {...register("description")}
              className={errors.description ? "border-destructive" : ""}
            />
            {errors.description && (
              <p className="text-sm text-destructive">{errors.description.message}</p>
            )}
          </div>
        </div>
      </FormSection>

      {/* Impact Assessment */}
      <FormSection 
        icon={AlertTriangle} 
        title="Evaluación de Impacto"
        description="Análisis de riesgos y sistemas afectados"
      >
        <div className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="affectedSystems">Sistemas Afectados *</Label>
            <Textarea
              id="affectedSystems"
              placeholder="Liste los sistemas, aplicaciones o áreas que serán afectados por este cambio..."
              rows={2}
              {...register("affectedSystems")}
              className={errors.affectedSystems ? "border-destructive" : ""}
            />
            {errors.affectedSystems && (
              <p className="text-sm text-destructive">{errors.affectedSystems.message}</p>
            )}
          </div>
          
          <div className="space-y-2">
            <Label htmlFor="riskLevel">Nivel de Riesgo *</Label>
            <Select onValueChange={(value) => setValue("riskLevel", value)}>
              <SelectTrigger className={errors.riskLevel ? "border-destructive" : ""}>
                <SelectValue placeholder="Seleccionar nivel de riesgo" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="bajo">Bajo - Impacto mínimo</SelectItem>
                <SelectItem value="medio">Medio - Impacto moderado</SelectItem>
                <SelectItem value="alto">Alto - Impacto significativo</SelectItem>
                <SelectItem value="critico">Crítico - Impacto severo</SelectItem>
              </SelectContent>
            </Select>
            {errors.riskLevel && (
              <p className="text-sm text-destructive">{errors.riskLevel.message}</p>
            )}
          </div>
          
          <div className="space-y-2">
            <Label htmlFor="rollbackPlan">Plan de Rollback *</Label>
            <Textarea
              id="rollbackPlan"
              placeholder="Describa el procedimiento para revertir el cambio en caso de que sea necesario..."
              rows={3}
              {...register("rollbackPlan")}
              className={errors.rollbackPlan ? "border-destructive" : ""}
            />
            {errors.rollbackPlan && (
              <p className="text-sm text-destructive">{errors.rollbackPlan.message}</p>
            )}
          </div>
        </div>
      </FormSection>

      {/* Implementation */}
      <FormSection 
        icon={Clock} 
        title="Implementación"
        description="Planificación y cronograma del cambio"
      >
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-2">
            <Label htmlFor="proposedDate">Fecha Propuesta de Implementación *</Label>
            <Input
              id="proposedDate"
              type="date"
              {...register("proposedDate")}
              className={errors.proposedDate ? "border-destructive" : ""}
            />
            {errors.proposedDate && (
              <p className="text-sm text-destructive">{errors.proposedDate.message}</p>
            )}
          </div>
          
          <div className="space-y-2">
            <Label htmlFor="estimatedDuration">Duración Estimada *</Label>
            <Select onValueChange={(value) => setValue("estimatedDuration", value)}>
              <SelectTrigger className={errors.estimatedDuration ? "border-destructive" : ""}>
                <SelectValue placeholder="Seleccionar duración" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="1h">Menos de 1 hora</SelectItem>
                <SelectItem value="2-4h">2 - 4 horas</SelectItem>
                <SelectItem value="4-8h">4 - 8 horas</SelectItem>
                <SelectItem value="1d">1 día</SelectItem>
                <SelectItem value="2-3d">2 - 3 días</SelectItem>
                <SelectItem value="1s">1 semana</SelectItem>
                <SelectItem value="mas">Más de 1 semana</SelectItem>
              </SelectContent>
            </Select>
            {errors.estimatedDuration && (
              <p className="text-sm text-destructive">{errors.estimatedDuration.message}</p>
            )}
          </div>
        </div>
        
        <div className="space-y-2 mt-4">
          <Label htmlFor="additionalNotes">Notas Adicionales</Label>
          <Textarea
            id="additionalNotes"
            placeholder="Cualquier información adicional que considere relevante..."
            rows={3}
            {...register("additionalNotes")}
          />
        </div>
      </FormSection>

      {/* Submit Section */}
      <Card className="shadow-card border-2 border-primary/20 bg-primary/5">
        <CardContent className="pt-6">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-3 text-muted-foreground">
              <CheckCircle2 className="h-5 w-5 text-primary" />
              <span className="text-sm">
                Al enviar, su solicitud será revisada por el comité de control de cambios.
              </span>
            </div>
            <Button 
              type="submit" 
              size="lg" 
              disabled={isSubmitting}
              className="w-full sm:w-auto min-w-[200px] gradient-primary"
            >
              {isSubmitting ? (
                <>
                  <span className="animate-spin mr-2">⏳</span>
                  Enviando...
                </>
              ) : (
                <>
                  <Send className="mr-2 h-4 w-4" />
                  Enviar Solicitud
                </>
              )}
            </Button>
          </div>
        </CardContent>
      </Card>
    </form>
  );
}

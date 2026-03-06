import { useState, useEffect } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { toast } from "sonner";
import { User, Mail, Shield, Calendar, CheckCircle } from "lucide-react";

const roleLabels: Record<string, string> = {
  admin: "Administrador",
  gestor: "Gestor",
  aprobador: "Aprobador",
  solicitante: "Solicitante",
};

export default function Profile() {
  const { profile, roles, user, isAdmin } = useAuth();
  const [fullName, setFullName] = useState(profile?.full_name || "");
  const [canBeApprover, setCanBeApprover] = useState(profile?.can_be_approver || false);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    if (profile) {
      setFullName(profile.full_name || "");
      setCanBeApprover(profile.can_be_approver || false);
    }
  }, [profile]);

  const handleUpdateProfile = async () => {
    if (!user) return;
    
    setIsLoading(true);
    
    try {
      // Only update full_name and can_be_approver (for admins)
      // Never try to update email or id
      const updateData: { full_name: string; can_be_approver?: boolean } = { 
        full_name: fullName 
      };
      
      // Only admins can change their own can_be_approver status
      if (isAdmin) {
        updateData.can_be_approver = canBeApprover;
      }

      const { error } = await supabase
        .from("profiles")
        .update(updateData)
        .eq("id", user.id);

      if (error) {
        console.error("Error updating profile:", error);
        if (error.code === '42501') {
          toast.error("No tienes permisos para actualizar este campo");
        } else {
          toast.error("No se pudo actualizar el perfil", { 
            description: "Por favor, intenta nuevamente o contacta al administrador." 
          });
        }
      } else {
        toast.success("Perfil actualizado correctamente");
      }
    } catch (err) {
      console.error("Unexpected error updating profile:", err);
      toast.error("Error inesperado al actualizar el perfil");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="container max-w-2xl py-8">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <User className="h-5 w-5" />
            Mi Perfil
          </CardTitle>
          <CardDescription>
            Gestiona tu información personal
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="space-y-2">
            <Label htmlFor="fullName">Nombre completo</Label>
            <Input
              id="fullName"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Tu nombre completo"
            />
          </div>

          <div className="space-y-2">
            <Label className="flex items-center gap-2">
              <Mail className="h-4 w-4" />
              Correo electrónico
            </Label>
            <Input value={profile?.email || ""} disabled className="bg-muted" />
            <p className="text-xs text-muted-foreground">
              El correo no puede ser modificado
            </p>
          </div>

          <div className="space-y-2">
            <Label className="flex items-center gap-2">
              <Shield className="h-4 w-4" />
              Roles asignados
            </Label>
            <div className="flex flex-wrap gap-2">
              {roles.map((role) => (
                <Badge key={role} variant="secondary">
                  {roleLabels[role] || role}
                </Badge>
              ))}
            </div>
          </div>

          {/* Can be approver toggle - visible to admins */}
          {isAdmin && (
            <div className="flex items-center justify-between border rounded-lg p-4">
              <div className="space-y-0.5">
                <Label className="flex items-center gap-2">
                  <CheckCircle className="h-4 w-4" />
                  Puede ser aprobador
                </Label>
                <p className="text-xs text-muted-foreground">
                  Permitir que este usuario aparezca como opción de aprobador en las solicitudes
                </p>
              </div>
              <Switch
                checked={canBeApprover}
                onCheckedChange={setCanBeApprover}
              />
            </div>
          )}

          {!isAdmin && profile?.can_be_approver && (
            <div className="flex items-center gap-2 text-sm text-muted-foreground border rounded-lg p-4">
              <CheckCircle className="h-4 w-4 text-success" />
              <span>Puedes ser seleccionado como aprobador en las solicitudes</span>
            </div>
          )}

          <div className="space-y-2">
            <Label className="flex items-center gap-2">
              <Calendar className="h-4 w-4" />
              Estado de la cuenta
            </Label>
            <Badge variant={profile?.is_active ? "default" : "destructive"}>
              {profile?.is_active ? "Activo" : "Inactivo"}
            </Badge>
          </div>

          <Button onClick={handleUpdateProfile} disabled={isLoading}>
            {isLoading ? "Guardando..." : "Guardar cambios"}
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}

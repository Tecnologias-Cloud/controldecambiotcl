import { useEffect, useState } from "react";
import { 
  Loader2, 
  Users as UsersIcon,
  Edit,
  Check,
  X,
  KeyRound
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

interface User {
  id: string;
  full_name: string;
  email: string;
  is_active: boolean;
  can_be_approver: boolean;
  roles: string[];
}

const roleLabels: Record<string, string> = {
  admin: "Admin",
  gestor: "Gestor",
  aprobador: "Aprobador",
  solicitante: "Solicitante",
};

export default function UsersAdmin() {
  const [users, setUsers] = useState<User[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [showDialog, setShowDialog] = useState(false);
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [formData, setFormData] = useState({
    full_name: "",
    email: "",
    role: "solicitante",
    can_be_approver: false,
    is_active: true,
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [resettingPasswordFor, setResettingPasswordFor] = useState<string | null>(null);

  useEffect(() => {
    fetchUsers();
  }, []);

  const fetchUsers = async () => {
    setIsLoading(true);
    
    // Admins use the base profiles table to see full emails
    // The RLS policy ensures only admins can access all profiles
    const { data: profiles, error } = await supabase
      .from("profiles")
      .select("*")
      .order("full_name");

    if (error) {
      console.error("Error fetching profiles:", error);
      toast.error("Error al cargar usuarios", { description: error.message });
      setIsLoading(false);
      return;
    }

    if (profiles && profiles.length > 0) {
      // Fetch roles for each user
      const usersWithRoles = await Promise.all(
        profiles.map(async (profile) => {
          const { data: roles } = await supabase
            .from("user_roles")
            .select("role")
            .eq("user_id", profile.id);
          
          return {
            ...profile,
            roles: roles?.map(r => r.role) || [],
          };
        })
      );
      setUsers(usersWithRoles);
    } else {
      console.log("No profiles found - check RLS policies or if profiles exist");
      setUsers([]);
    }
    
    setIsLoading(false);
  };

  const openEditDialog = (user: User) => {
    setEditingUser(user);
    setFormData({
      full_name: user.full_name,
      email: user.email,
      role: user.roles[0] || "solicitante",
      can_be_approver: user.can_be_approver,
      is_active: user.is_active,
    });
    setShowDialog(true);
  };

  const handleSave = async () => {
    if (!editingUser) return;
    
    setIsSubmitting(true);
    
    try {
      // Update profile - only update the fields we need
      // Do NOT try to update email or id
      const { error: profileError } = await supabase
        .from("profiles")
        .update({
          full_name: formData.full_name,
          can_be_approver: formData.can_be_approver,
          is_active: formData.is_active,
        })
        .eq("id", editingUser.id);

      if (profileError) {
        console.error("Error updating profile:", profileError);
        if (profileError.code === '42501') {
          toast.error("No tienes permisos para actualizar este usuario");
          return;
        }
        throw profileError;
      }

      // Update role (delete existing and insert new)
      const { error: deleteRoleError } = await supabase
        .from("user_roles")
        .delete()
        .eq("user_id", editingUser.id);
      
      if (deleteRoleError) {
        console.error("Error deleting old roles:", deleteRoleError);
        // Continue anyway, role insert might still work
      }

      const { error: insertRoleError } = await supabase
        .from("user_roles")
        .insert({
          user_id: editingUser.id,
          role: formData.role as any,
        });

      if (insertRoleError) {
        console.error("Error inserting new role:", insertRoleError);
        toast.error("Error al actualizar el rol", { description: insertRoleError.message });
        // Don't return, profile was still updated
      }

      toast.success("Usuario actualizado correctamente");
      setShowDialog(false);
      fetchUsers();

    } catch (error: any) {
      console.error("Error saving user:", error);
      toast.error("No se pudo actualizar el usuario", { 
        description: "Por favor, intenta nuevamente o contacta al administrador." 
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResetPassword = async (user: User) => {
    setResettingPasswordFor(user.id);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(user.email, {
        redirectTo: `${window.location.origin}/auth`,
      });
      
      if (error) {
        throw error;
      }
      
      toast.success("Email enviado", { 
        description: `Se envió un email de reseteo de contraseña a ${user.email}` 
      });
    } catch (error: any) {
      console.error("Error sending reset password email:", error);
      toast.error("Error al enviar email", { 
        description: error.message || "No se pudo enviar el email de reseteo" 
      });
    } finally {
      setResettingPasswordFor(null);
    }
  };

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Usuarios</h1>
          <p className="text-muted-foreground">Administra los usuarios del sistema</p>
        </div>
      </div>

      <Card className="shadow-card">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <UsersIcon className="h-5 w-5" />
            Listado de Usuarios
          </CardTitle>
          <CardDescription>
            {users.length} usuario(s) registrado(s)
          </CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="flex items-center justify-center h-32">
              <Loader2 className="h-8 w-8 animate-spin text-primary" />
            </div>
          ) : users.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              <p>No se encontraron usuarios.</p>
              <p className="text-sm mt-2">Verifica que tu usuario esté registrado en la tabla profiles y que tengas permisos de admin.</p>
            </div>
          ) : users.length > 0 ? (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Nombre</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead>Rol</TableHead>
                  <TableHead>Puede Aprobar</TableHead>
                  <TableHead>Estado</TableHead>
                  <TableHead className="text-right">Acciones</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {users.map((user) => (
                  <TableRow key={user.id}>
                    <TableCell className="font-medium">{user.full_name}</TableCell>
                    <TableCell>{user.email}</TableCell>
                    <TableCell>
                      <div className="flex gap-1">
                        {user.roles.map(role => (
                          <Badge key={role} variant="secondary">
                            {roleLabels[role] || role}
                          </Badge>
                        ))}
                      </div>
                    </TableCell>
                    <TableCell>
                      {user.can_be_approver ? (
                        <Check className="h-4 w-4 text-success" />
                      ) : (
                        <X className="h-4 w-4 text-muted-foreground" />
                      )}
                    </TableCell>
                    <TableCell>
                      <Badge variant={user.is_active ? "default" : "secondary"}>
                        {user.is_active ? "Activo" : "Inactivo"}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-1">
                        <Button 
                          variant="ghost" 
                          size="sm"
                          onClick={() => handleResetPassword(user)}
                          disabled={resettingPasswordFor === user.id}
                          title="Enviar email de reseteo de contraseña"
                        >
                          {resettingPasswordFor === user.id ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <KeyRound className="h-4 w-4" />
                          )}
                        </Button>
                        <Button 
                          variant="ghost" 
                          size="sm"
                          onClick={() => openEditDialog(user)}
                        >
                          <Edit className="h-4 w-4" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : null}
        </CardContent>
      </Card>

      {/* Edit Dialog */}
      <Dialog open={showDialog} onOpenChange={setShowDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Editar Usuario</DialogTitle>
            <DialogDescription>
              Modifica los datos del usuario
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Nombre Completo</Label>
              <Input
                value={formData.full_name}
                onChange={(e) => setFormData({ ...formData, full_name: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label>Email</Label>
              <Input value={formData.email} disabled />
            </div>
            <div className="space-y-2">
              <Label>Rol</Label>
              <Select 
                value={formData.role} 
                onValueChange={(v) => setFormData({ ...formData, role: v })}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="admin">Admin</SelectItem>
                  <SelectItem value="gestor">Gestor</SelectItem>
                  <SelectItem value="aprobador">Aprobador</SelectItem>
                  <SelectItem value="solicitante">Solicitante</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="flex items-center space-x-2">
              <Checkbox
                id="can_be_approver"
                checked={formData.can_be_approver}
                onCheckedChange={(checked) => 
                  setFormData({ ...formData, can_be_approver: checked as boolean })
                }
              />
              <Label htmlFor="can_be_approver">Puede ser aprobador</Label>
            </div>
            <div className="flex items-center space-x-2">
              <Checkbox
                id="is_active"
                checked={formData.is_active}
                onCheckedChange={(checked) => 
                  setFormData({ ...formData, is_active: checked as boolean })
                }
              />
              <Label htmlFor="is_active">Usuario activo</Label>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowDialog(false)}>
              Cancelar
            </Button>
            <Button onClick={handleSave} disabled={isSubmitting}>
              {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Guardar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

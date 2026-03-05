 import { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";
 
 interface AuthorizationResult {
   authorized: boolean;
   reason?: string;
 }
 
 /**
  * Check if a user is authorized to approve/reject a QA deploy request.
  * User must be either:
  * 1. An admin or gestor role
  * 2. In the approvers list for the specific request
  */
 export async function isAuthorizedForQARequest(
   supabase: SupabaseClient,
   userId: string,
   userEmail: string,
   requestApprovers: string[]
 ): Promise<AuthorizationResult> {
   // Check if user has admin or gestor role
   const { data: userRoles, error: rolesError } = await supabase
     .from("user_roles")
     .select("role")
     .eq("user_id", userId);
 
   if (rolesError) {
     console.error("Error fetching user roles:", rolesError);
     return { authorized: false, reason: "Error verifying user roles" };
   }
 
   const isAdminOrGestor = userRoles?.some(
     (r: { role: string }) => r.role === "admin" || r.role === "gestor"
   );
 
   if (isAdminOrGestor) {
     return { authorized: true };
   }
 
   // Check if user email is in the approvers list
   const approverEmails = requestApprovers || [];
   const isApprover = approverEmails.includes(userEmail);
 
   if (isApprover) {
     return { authorized: true };
   }
 
   return { 
     authorized: false, 
     reason: "You are not authorized to approve/reject this request" 
   };
 }
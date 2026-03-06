export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "13.0.5"
  }
  public: {
    Tables: {
      audit_logs: {
        Row: {
          action: string
          created_at: string | null
          details: Json | null
          entity_id: string | null
          entity_type: string
          id: string
          user_id: string | null
        }
        Insert: {
          action: string
          created_at?: string | null
          details?: Json | null
          entity_id?: string | null
          entity_type: string
          id?: string
          user_id?: string | null
        }
        Update: {
          action?: string
          created_at?: string | null
          details?: Json | null
          entity_id?: string | null
          entity_type?: string
          id?: string
          user_id?: string | null
        }
        Relationships: []
      }
      change_request_approvers: {
        Row: {
          change_request_id: string
          comment: string | null
          created_at: string | null
          external_email: string | null
          id: string
          responded_at: string | null
          status: Database["public"]["Enums"]["approval_status"] | null
          user_id: string | null
        }
        Insert: {
          change_request_id: string
          comment?: string | null
          created_at?: string | null
          external_email?: string | null
          id?: string
          responded_at?: string | null
          status?: Database["public"]["Enums"]["approval_status"] | null
          user_id?: string | null
        }
        Update: {
          change_request_id?: string
          comment?: string | null
          created_at?: string | null
          external_email?: string | null
          id?: string
          responded_at?: string | null
          status?: Database["public"]["Enums"]["approval_status"] | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "change_request_approvers_change_request_id_fkey"
            columns: ["change_request_id"]
            isOneToOne: false
            referencedRelation: "change_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      change_requests: {
        Row: {
          branch_source: string | null
          branch_target: string | null
          clickup_notification_at: string | null
          clickup_notification_error: string | null
          clickup_notification_sent: boolean | null
          clickup_task_id: string | null
          created_at: string | null
          dataproc_payload: Json | null
          deploy_changes: string | null
          deployment_attempted_at: string | null
          deployment_status: string | null
          description: string | null
          email_notifications_at: string | null
          email_notifications_error: string | null
          email_notifications_sent: boolean | null
          endpoints_affected: string | null
          environment: string
          external_ticket_id: string | null
          external_ticket_system: string | null
          fast_track_confirmed: boolean | null
          fast_track_reason: string | null
          fast_track_type: string | null
          git_repo_url: string | null
          id: string
          is_fast_track: boolean | null
          jenkins_build: number | null
          jenkins_job: string | null
          jenkins_message: string | null
          jenkins_status: string | null
          jenkins_updated_at: string | null
          jenkins_url: string | null
          last_polled_at: string | null
          namespace_selected: string | null
          namespaces: string | null
          project_id: string
          qa_approved: boolean | null
          qa_approved_by: string | null
          qa_approved_date: string | null
          request_number: number
          requester_id: string | null
          risks_considerations: string | null
          risks_other: string | null
          risks_selected: Json | null
          rollback_details: string | null
          rollback_other: string | null
          rollback_plan: string | null
          rollback_strategies: Json | null
          scheduled_at: string | null
          status: Database["public"]["Enums"]["change_request_status"] | null
          summary: string
          target_date: string
          teams_notification_at: string | null
          teams_notification_error: string | null
          teams_notification_sent: boolean | null
          tipo_solicitud: string | null
          updated_at: string | null
          version_tag: string
        }
        Insert: {
          branch_source?: string | null
          branch_target?: string | null
          clickup_notification_at?: string | null
          clickup_notification_error?: string | null
          clickup_notification_sent?: boolean | null
          clickup_task_id?: string | null
          created_at?: string | null
          dataproc_payload?: Json | null
          deploy_changes?: string | null
          deployment_attempted_at?: string | null
          deployment_status?: string | null
          description?: string | null
          email_notifications_at?: string | null
          email_notifications_error?: string | null
          email_notifications_sent?: boolean | null
          endpoints_affected?: string | null
          environment: string
          external_ticket_id?: string | null
          external_ticket_system?: string | null
          fast_track_confirmed?: boolean | null
          fast_track_reason?: string | null
          fast_track_type?: string | null
          git_repo_url?: string | null
          id?: string
          is_fast_track?: boolean | null
          jenkins_build?: number | null
          jenkins_job?: string | null
          jenkins_message?: string | null
          jenkins_status?: string | null
          jenkins_updated_at?: string | null
          jenkins_url?: string | null
          last_polled_at?: string | null
          namespace_selected?: string | null
          namespaces?: string | null
          project_id: string
          qa_approved?: boolean | null
          qa_approved_by?: string | null
          qa_approved_date?: string | null
          request_number?: number
          requester_id?: string | null
          risks_considerations?: string | null
          risks_other?: string | null
          risks_selected?: Json | null
          rollback_details?: string | null
          rollback_other?: string | null
          rollback_plan?: string | null
          rollback_strategies?: Json | null
          scheduled_at?: string | null
          status?: Database["public"]["Enums"]["change_request_status"] | null
          summary: string
          target_date: string
          teams_notification_at?: string | null
          teams_notification_error?: string | null
          teams_notification_sent?: boolean | null
          tipo_solicitud?: string | null
          updated_at?: string | null
          version_tag: string
        }
        Update: {
          branch_source?: string | null
          branch_target?: string | null
          clickup_notification_at?: string | null
          clickup_notification_error?: string | null
          clickup_notification_sent?: boolean | null
          clickup_task_id?: string | null
          created_at?: string | null
          dataproc_payload?: Json | null
          deploy_changes?: string | null
          deployment_attempted_at?: string | null
          deployment_status?: string | null
          description?: string | null
          email_notifications_at?: string | null
          email_notifications_error?: string | null
          email_notifications_sent?: boolean | null
          endpoints_affected?: string | null
          environment?: string
          external_ticket_id?: string | null
          external_ticket_system?: string | null
          fast_track_confirmed?: boolean | null
          fast_track_reason?: string | null
          fast_track_type?: string | null
          git_repo_url?: string | null
          id?: string
          is_fast_track?: boolean | null
          jenkins_build?: number | null
          jenkins_job?: string | null
          jenkins_message?: string | null
          jenkins_status?: string | null
          jenkins_updated_at?: string | null
          jenkins_url?: string | null
          last_polled_at?: string | null
          namespace_selected?: string | null
          namespaces?: string | null
          project_id?: string
          qa_approved?: boolean | null
          qa_approved_by?: string | null
          qa_approved_date?: string | null
          request_number?: number
          requester_id?: string | null
          risks_considerations?: string | null
          risks_other?: string | null
          risks_selected?: Json | null
          rollback_details?: string | null
          rollback_other?: string | null
          rollback_plan?: string | null
          rollback_strategies?: Json | null
          scheduled_at?: string | null
          status?: Database["public"]["Enums"]["change_request_status"] | null
          summary?: string
          target_date?: string
          teams_notification_at?: string | null
          teams_notification_error?: string | null
          teams_notification_sent?: boolean | null
          tipo_solicitud?: string | null
          updated_at?: string | null
          version_tag?: string
        }
        Relationships: [
          {
            foreignKeyName: "change_requests_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      deployment_runs: {
        Row: {
          change_request_id: string
          created_at: string
          error_message: string | null
          id: string
          jenkins_job_name: string
          parameters: Json | null
          project_id: string
          status: string
          triggered_at: string
          triggered_by: string | null
        }
        Insert: {
          change_request_id: string
          created_at?: string
          error_message?: string | null
          id?: string
          jenkins_job_name: string
          parameters?: Json | null
          project_id: string
          status?: string
          triggered_at?: string
          triggered_by?: string | null
        }
        Update: {
          change_request_id?: string
          created_at?: string
          error_message?: string | null
          id?: string
          jenkins_job_name?: string
          parameters?: Json | null
          project_id?: string
          status?: string
          triggered_at?: string
          triggered_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "deployment_runs_change_request_id_fkey"
            columns: ["change_request_id"]
            isOneToOne: false
            referencedRelation: "change_requests"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deployment_runs_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      evidence_files: {
        Row: {
          category: string
          change_id: string
          checksum: string | null
          comment: string | null
          content_type: string
          created_at: string
          filename: string
          gate: string
          gcs_object_path: string
          id: string
          is_not_applicable: boolean
          link_url: string | null
          size_bytes: number
          uploaded_by: string
          uploaded_by_name: string | null
        }
        Insert: {
          category: string
          change_id: string
          checksum?: string | null
          comment?: string | null
          content_type: string
          created_at?: string
          filename: string
          gate: string
          gcs_object_path: string
          id?: string
          is_not_applicable?: boolean
          link_url?: string | null
          size_bytes: number
          uploaded_by: string
          uploaded_by_name?: string | null
        }
        Update: {
          category?: string
          change_id?: string
          checksum?: string | null
          comment?: string | null
          content_type?: string
          created_at?: string
          filename?: string
          gate?: string
          gcs_object_path?: string
          id?: string
          is_not_applicable?: boolean
          link_url?: string | null
          size_bytes?: number
          uploaded_by?: string
          uploaded_by_name?: string | null
        }
        Relationships: []
      }
      profiles: {
        Row: {
          can_be_approver: boolean | null
          created_at: string | null
          email: string
          full_name: string
          id: string
          is_active: boolean | null
          updated_at: string | null
        }
        Insert: {
          can_be_approver?: boolean | null
          created_at?: string | null
          email: string
          full_name: string
          id: string
          is_active?: boolean | null
          updated_at?: string | null
        }
        Update: {
          can_be_approver?: boolean | null
          created_at?: string | null
          email?: string
          full_name?: string
          id?: string
          is_active?: boolean | null
          updated_at?: string | null
        }
        Relationships: []
      }
      project_environment_namespaces: {
        Row: {
          created_at: string
          environment: string
          id: string
          namespace: string
          project_id: string
        }
        Insert: {
          created_at?: string
          environment: string
          id?: string
          namespace: string
          project_id: string
        }
        Update: {
          created_at?: string
          environment?: string
          id?: string
          namespace?: string
          project_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_environment_namespaces_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      project_members: {
        Row: {
          id: string
          project_id: string
          user_id: string
        }
        Insert: {
          id?: string
          project_id: string
          user_id: string
        }
        Update: {
          id?: string
          project_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_members_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      projects: {
        Row: {
          code: string
          created_at: string | null
          default_branch_prod: string | null
          default_branch_qa: string | null
          default_environment: string | null
          git_repo_url: string | null
          id: string
          is_active: boolean | null
          jenkins_job_prod: string | null
          jenkins_job_prod_chile: string | null
          jenkins_job_prod_espana: string | null
          jenkins_job_qa: string | null
          jenkins_job_qa_chile: string | null
          jenkins_job_qa_espana: string | null
          name: string
          updated_at: string | null
        }
        Insert: {
          code: string
          created_at?: string | null
          default_branch_prod?: string | null
          default_branch_qa?: string | null
          default_environment?: string | null
          git_repo_url?: string | null
          id?: string
          is_active?: boolean | null
          jenkins_job_prod?: string | null
          jenkins_job_prod_chile?: string | null
          jenkins_job_prod_espana?: string | null
          jenkins_job_qa?: string | null
          jenkins_job_qa_chile?: string | null
          jenkins_job_qa_espana?: string | null
          name: string
          updated_at?: string | null
        }
        Update: {
          code?: string
          created_at?: string | null
          default_branch_prod?: string | null
          default_branch_qa?: string | null
          default_environment?: string | null
          git_repo_url?: string | null
          id?: string
          is_active?: boolean | null
          jenkins_job_prod?: string | null
          jenkins_job_prod_chile?: string | null
          jenkins_job_prod_espana?: string | null
          jenkins_job_qa?: string | null
          jenkins_job_qa_chile?: string | null
          jenkins_job_qa_espana?: string | null
          name?: string
          updated_at?: string | null
        }
        Relationships: []
      }
      qa_deploy_requests: {
        Row: {
          approvals: Json
          approvals_required: number
          approvers: Json
          batch_id: string
          created_at: string
          created_by: string | null
          env: string
          id: number
          jenkins_build: number | null
          jenkins_job: string | null
          jenkins_message: string | null
          jenkins_status: string | null
          jenkins_url: string | null
          locked_at: string | null
          locked_by: string | null
          notes: string | null
          project_code: string
          project_region: string
          status: string
          version_tag: string
        }
        Insert: {
          approvals?: Json
          approvals_required?: number
          approvers?: Json
          batch_id?: string
          created_at?: string
          created_by?: string | null
          env?: string
          id?: number
          jenkins_build?: number | null
          jenkins_job?: string | null
          jenkins_message?: string | null
          jenkins_status?: string | null
          jenkins_url?: string | null
          locked_at?: string | null
          locked_by?: string | null
          notes?: string | null
          project_code: string
          project_region: string
          status?: string
          version_tag: string
        }
        Update: {
          approvals?: Json
          approvals_required?: number
          approvers?: Json
          batch_id?: string
          created_at?: string
          created_by?: string | null
          env?: string
          id?: number
          jenkins_build?: number | null
          jenkins_job?: string | null
          jenkins_message?: string | null
          jenkins_status?: string | null
          jenkins_url?: string | null
          locked_at?: string | null
          locked_by?: string | null
          notes?: string | null
          project_code?: string
          project_region?: string
          status?: string
          version_tag?: string
        }
        Relationships: []
      }
      qa_projects: {
        Row: {
          approvals_required: number
          approvers: Json
          id: number
          is_active: boolean
          jenkins_job: string
          project_code: string
          project_name: string
          project_region: string
        }
        Insert: {
          approvals_required?: number
          approvers?: Json
          id?: number
          is_active?: boolean
          jenkins_job: string
          project_code: string
          project_name: string
          project_region: string
        }
        Update: {
          approvals_required?: number
          approvers?: Json
          id?: number
          is_active?: boolean
          jenkins_job?: string
          project_code?: string
          project_name?: string
          project_region?: string
        }
        Relationships: []
      }
      qa_versions: {
        Row: {
          detected_at: string
          id: number
          is_active: boolean
          notes: string | null
          source: string
          tag: string
        }
        Insert: {
          detected_at?: string
          id?: number
          is_active?: boolean
          notes?: string | null
          source?: string
          tag: string
        }
        Update: {
          detected_at?: string
          id?: number
          is_active?: boolean
          notes?: string | null
          source?: string
          tag?: string
        }
        Relationships: []
      }
      release_catalog: {
        Row: {
          date: string | null
          has_security_fixes: boolean | null
          raw_json: Json
          summary: string | null
          tag: string
          updated_at: string | null
        }
        Insert: {
          date?: string | null
          has_security_fixes?: boolean | null
          raw_json: Json
          summary?: string | null
          tag: string
          updated_at?: string | null
        }
        Update: {
          date?: string | null
          has_security_fixes?: boolean | null
          raw_json?: Json
          summary?: string | null
          tag?: string
          updated_at?: string | null
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      version_evidence: {
        Row: {
          category: string
          checksum: string | null
          comment: string | null
          content_type: string
          created_at: string
          filename: string
          gate: string
          gcs_object_path: string | null
          id: string
          is_not_applicable: boolean
          link_url: string | null
          project_code: string
          size_bytes: number
          uploaded_by: string
          uploaded_by_name: string | null
          version_tag: string
        }
        Insert: {
          category: string
          checksum?: string | null
          comment?: string | null
          content_type?: string
          created_at?: string
          filename: string
          gate?: string
          gcs_object_path?: string | null
          id?: string
          is_not_applicable?: boolean
          link_url?: string | null
          project_code: string
          size_bytes?: number
          uploaded_by: string
          uploaded_by_name?: string | null
          version_tag: string
        }
        Update: {
          category?: string
          checksum?: string | null
          comment?: string | null
          content_type?: string
          created_at?: string
          filename?: string
          gate?: string
          gcs_object_path?: string | null
          id?: string
          is_not_applicable?: boolean
          link_url?: string | null
          project_code?: string
          size_bytes?: number
          uploaded_by?: string
          uploaded_by_name?: string | null
          version_tag?: string
        }
        Relationships: []
      }
    }
    Views: {
      profiles_secure: {
        Row: {
          can_be_approver: boolean | null
          created_at: string | null
          email: string | null
          full_name: string | null
          id: string | null
          is_active: boolean | null
          updated_at: string | null
        }
        Insert: {
          can_be_approver?: boolean | null
          created_at?: string | null
          email?: never
          full_name?: string | null
          id?: string | null
          is_active?: boolean | null
          updated_at?: string | null
        }
        Update: {
          can_be_approver?: boolean | null
          created_at?: string | null
          email?: never
          full_name?: string | null
          id?: string | null
          is_active?: boolean | null
          updated_at?: string | null
        }
        Relationships: []
      }
    }
    Functions: {
      check_programmed_dataproc_requests: { Args: never; Returns: undefined }
      get_approver_profiles_for_request: {
        Args: { _change_request_id: string }
        Returns: {
          full_name: string
          id: string
        }[]
      }
      get_available_approvers: {
        Args: never
        Returns: {
          can_be_approver: boolean
          full_name: string
          id: string
        }[]
      }
      get_change_request_approvers: {
        Args: { _change_request_id: string }
        Returns: {
          change_request_id: string
          comment: string
          created_at: string
          external_email: string
          id: string
          responded_at: string
          status: Database["public"]["Enums"]["approval_status"]
          user_id: string
        }[]
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_admin: { Args: { _user_id: string }; Returns: boolean }
      is_change_request_approver: {
        Args: { _change_request_id: string; _user_id: string }
        Returns: boolean
      }
      is_change_request_requester: {
        Args: { _change_request_id: string; _user_id: string }
        Returns: boolean
      }
    }
    Enums: {
      app_role: "admin" | "gestor" | "aprobador" | "solicitante"
      approval_status: "pendiente" | "aprobada" | "rechazada"
      change_request_status:
        | "borrador"
        | "en_aprobacion"
        | "aprobada"
        | "rechazada"
        | "ejecutada_ok"
        | "ejecutada_error"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["admin", "gestor", "aprobador", "solicitante"],
      approval_status: ["pendiente", "aprobada", "rechazada"],
      change_request_status: [
        "borrador",
        "en_aprobacion",
        "aprobada",
        "rechazada",
        "ejecutada_ok",
        "ejecutada_error",
      ],
    },
  },
} as const

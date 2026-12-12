export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  public: {
    Tables: {
      agent_profiles: {
        Row: {
          created_at: string
          display_alias: string
          id: string
          membership_id: string
          org_id: string
          updated_at: string
          version: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          display_alias: string
          id?: string
          membership_id: string
          org_id: string
          updated_at?: string
          version?: number
        }
        Update: {
          created_at?: string
          display_alias?: string
          id?: string
          membership_id?: string
          org_id?: string
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "agent_profiles_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agent_profiles_org_id_membership_id_fkey"
            columns: ["org_id", "membership_id"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["org_id", "id"]
          },
        ]
      }
      borrower_private: {
        Row: {
          borrower_id: string
          created_at: string
          encrypted_details: string
          id: string
          org_id: string
          updated_at: string
          version: number
        }
        ComputedFields: never
        Insert: {
          borrower_id: string
          created_at?: string
          encrypted_details: string
          id?: string
          org_id: string
          updated_at?: string
          version?: number
        }
        Update: {
          borrower_id?: string
          created_at?: string
          encrypted_details?: string
          id?: string
          org_id?: string
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "borrower_private_org_id_borrower_id_fkey"
            columns: ["org_id", "borrower_id"]
            isOneToOne: false
            referencedRelation: "borrowers"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "borrower_private_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      borrowers: {
        Row: {
          created_at: string
          id: string
          org_id: string
          portal_member_id: string | null
          source_key: string
          updated_at: string
          version: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          org_id: string
          portal_member_id?: string | null
          source_key: string
          updated_at?: string
          version?: number
        }
        Update: {
          created_at?: string
          id?: string
          org_id?: string
          portal_member_id?: string | null
          source_key?: string
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "borrowers_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "borrowers_org_id_portal_member_id_fkey"
            columns: ["org_id", "portal_member_id"]
            isOneToOne: true
            referencedRelation: "memberships"
            referencedColumns: ["org_id", "id"]
          },
        ]
      }
      branches: {
        Row: {
          code: string
          created_at: string
          id: string
          org_id: string
          updated_at: string
          version: number
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          id?: string
          org_id: string
          updated_at?: string
          version?: number
        }
        Update: {
          code?: string
          created_at?: string
          id?: string
          org_id?: string
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "branches_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      case_history: {
        Row: {
          case_id: string
          created_at: string
          event_type: string
          id: string
          org_id: string
          source_version: number
          updated_at: string
          version: number
        }
        ComputedFields: never
        Insert: {
          case_id: string
          created_at?: string
          event_type: string
          id?: string
          org_id: string
          source_version: number
          updated_at?: string
          version?: number
        }
        Update: {
          case_id?: string
          created_at?: string
          event_type?: string
          id?: string
          org_id?: string
          source_version?: number
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "case_history_org_id_case_id_fkey"
            columns: ["org_id", "case_id"]
            isOneToOne: false
            referencedRelation: "case_directory"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "case_history_org_id_case_id_fkey"
            columns: ["org_id", "case_id"]
            isOneToOne: false
            referencedRelation: "cases"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "case_history_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      cases: {
        Row: {
          account_id: string
          assigned_member_id: string | null
          created_at: string
          id: string
          org_id: string
          status: string
          updated_at: string
          version: number
        }
        ComputedFields: never
        Insert: {
          account_id: string
          assigned_member_id?: string | null
          created_at?: string
          id?: string
          org_id: string
          status?: string
          updated_at?: string
          version?: number
        }
        Update: {
          account_id?: string
          assigned_member_id?: string | null
          created_at?: string
          id?: string
          org_id?: string
          status?: string
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "cases_org_id_account_id_fkey"
            columns: ["org_id", "account_id"]
            isOneToOne: false
            referencedRelation: "loan_accounts"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "cases_org_id_assigned_member_id_fkey"
            columns: ["org_id", "assigned_member_id"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "cases_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      intake_batches: {
        Row: {
          actor_id: string
          branch_id: string
          created_at: string
          file_digest: string
          id: string
          import_key: string
          org_id: string
          portfolio_id: string
          request_digest: string
          summary: NonNullable<Json>
          updated_at: string
          version: number
        }
        ComputedFields: never
        Insert: {
          actor_id: string
          branch_id: string
          created_at?: string
          file_digest: string
          id?: string
          import_key: string
          org_id: string
          portfolio_id: string
          request_digest: string
          summary?: NonNullable<Json>
          updated_at?: string
          version?: number
        }
        Update: {
          actor_id?: string
          branch_id?: string
          created_at?: string
          file_digest?: string
          id?: string
          import_key?: string
          org_id?: string
          portfolio_id?: string
          request_digest?: string
          summary?: NonNullable<Json>
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "intake_batches_org_id_actor_id_fkey"
            columns: ["org_id", "actor_id"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "intake_batches_org_id_branch_id_fkey"
            columns: ["org_id", "branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "intake_batches_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "intake_batches_org_id_portfolio_id_fkey"
            columns: ["org_id", "portfolio_id"]
            isOneToOne: false
            referencedRelation: "portfolios"
            referencedColumns: ["org_id", "id"]
          },
        ]
      }
      intake_rows: {
        Row: {
          batch_id: string
          case_id: string | null
          created_at: string
          disposition: string
          id: string
          org_id: string
          row_no: number
          updated_at: string
          version: number
        }
        ComputedFields: never
        Insert: {
          batch_id: string
          case_id?: string | null
          created_at?: string
          disposition: string
          id?: string
          org_id: string
          row_no: number
          updated_at?: string
          version?: number
        }
        Update: {
          batch_id?: string
          case_id?: string | null
          created_at?: string
          disposition?: string
          id?: string
          org_id?: string
          row_no?: number
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "intake_rows_org_id_batch_id_fkey"
            columns: ["org_id", "batch_id"]
            isOneToOne: false
            referencedRelation: "intake_batches"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "intake_rows_org_id_case_id_fkey"
            columns: ["org_id", "case_id"]
            isOneToOne: false
            referencedRelation: "case_directory"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "intake_rows_org_id_case_id_fkey"
            columns: ["org_id", "case_id"]
            isOneToOne: false
            referencedRelation: "cases"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "intake_rows_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      loan_accounts: {
        Row: {
          account_ref: string
          borrower_id: string
          branch_id: string
          created_at: string
          currency: string
          dpd: number
          id: string
          opening_due_minor: number
          org_id: string
          portfolio_id: string
          source_version: number
          updated_at: string
          version: number
        }
        ComputedFields: never
        Insert: {
          account_ref: string
          borrower_id: string
          branch_id: string
          created_at?: string
          currency: string
          dpd: number
          id?: string
          opening_due_minor: number
          org_id: string
          portfolio_id: string
          source_version: number
          updated_at?: string
          version?: number
        }
        Update: {
          account_ref?: string
          borrower_id?: string
          branch_id?: string
          created_at?: string
          currency?: string
          dpd?: number
          id?: string
          opening_due_minor?: number
          org_id?: string
          portfolio_id?: string
          source_version?: number
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "loan_accounts_org_id_borrower_id_fkey"
            columns: ["org_id", "borrower_id"]
            isOneToOne: false
            referencedRelation: "borrowers"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "loan_accounts_org_id_branch_id_fkey"
            columns: ["org_id", "branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "loan_accounts_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "loan_accounts_org_id_portfolio_id_fkey"
            columns: ["org_id", "portfolio_id"]
            isOneToOne: false
            referencedRelation: "portfolios"
            referencedColumns: ["org_id", "id"]
          },
        ]
      }
      membership_scopes: {
        Row: {
          branch_id: string
          created_at: string
          id: string
          membership_id: string
          org_id: string
          portfolio_id: string
          updated_at: string
          version: number
        }
        ComputedFields: never
        Insert: {
          branch_id: string
          created_at?: string
          id?: string
          membership_id: string
          org_id: string
          portfolio_id: string
          updated_at?: string
          version?: number
        }
        Update: {
          branch_id?: string
          created_at?: string
          id?: string
          membership_id?: string
          org_id?: string
          portfolio_id?: string
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "membership_scopes_org_id_branch_id_fkey"
            columns: ["org_id", "branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "membership_scopes_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "membership_scopes_org_id_membership_id_fkey"
            columns: ["org_id", "membership_id"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "membership_scopes_org_id_portfolio_id_fkey"
            columns: ["org_id", "portfolio_id"]
            isOneToOne: false
            referencedRelation: "portfolios"
            referencedColumns: ["org_id", "id"]
          },
        ]
      }
      memberships: {
        Row: {
          active: boolean
          created_at: string
          id: string
          org_id: string
          role: string
          updated_at: string
          user_id: string
          version: number
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          id?: string
          org_id: string
          role: string
          updated_at?: string
          user_id: string
          version?: number
        }
        Update: {
          active?: boolean
          created_at?: string
          id?: string
          org_id?: string
          role?: string
          updated_at?: string
          user_id?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "memberships_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      organizations: {
        Row: {
          created_at: string
          id: string
          name: string
          updated_at: string
          version: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          name: string
          updated_at?: string
          version?: number
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          updated_at?: string
          version?: number
        }
        Relationships: []
      }
      portfolios: {
        Row: {
          code: string
          created_at: string
          id: string
          org_id: string
          updated_at: string
          version: number
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          id?: string
          org_id: string
          updated_at?: string
          version?: number
        }
        Update: {
          code?: string
          created_at?: string
          id?: string
          org_id?: string
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "portfolios_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      case_directory: {
        Row: {
          created_at: string
          currency: string
          dpd: number
          id: string
          opening_due_minor: number
          org_id: string
          source_version: number
          status: string
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "cases_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      import_cases: {
        Args: {
          p_branch: string
          p_file_digest: string
          p_key: string
          p_org: string
          p_portfolio: string
          p_rows: Json
        }
        Returns: string
      }
    }
    Enums: {
      [_ in never]: never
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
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
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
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
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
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
    keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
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
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const

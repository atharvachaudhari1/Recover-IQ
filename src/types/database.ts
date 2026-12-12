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
      activities: {
        Row: {
          accepted_at: string
          accuracy_m: number | null
          actor_id: string
          case_id: string
          id: string
          kind: string
          language: string
          latitude_cell: number | null
          longitude_cell: number | null
          observed_at: string
          org_id: string
          original_words: string
          redacted_at: string | null
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string
          accuracy_m?: number | null
          actor_id: string
          case_id: string
          id?: string
          kind: string
          language: string
          latitude_cell?: number | null
          longitude_cell?: number | null
          observed_at: string
          org_id: string
          original_words: string
          redacted_at?: string | null
        }
        Update: {
          accepted_at?: string
          accuracy_m?: number | null
          actor_id?: string
          case_id?: string
          id?: string
          kind?: string
          language?: string
          latitude_cell?: number | null
          longitude_cell?: number | null
          observed_at?: string
          org_id?: string
          original_words?: string
          redacted_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "activities_org_id_actor_id_fkey"
            columns: ["org_id", "actor_id"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "activities_org_id_case_id_fkey"
            columns: ["org_id", "case_id"]
            isOneToOne: false
            referencedRelation: "case_directory"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "activities_org_id_case_id_fkey"
            columns: ["org_id", "case_id"]
            isOneToOne: false
            referencedRelation: "cases"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "activities_org_id_case_id_fkey"
            columns: ["org_id", "case_id"]
            isOneToOne: false
            referencedRelation: "ranked_cases"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "activities_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      agent_profiles: {
        Row: {
          available_from: string | null
          available_until: string | null
          created_at: string
          display_alias: string
          id: string
          languages: string[]
          location_cell: string | null
          location_valid_until: string | null
          max_dpd: number
          max_effort: number
          max_risk: number
          membership_id: string
          min_dpd: number
          org_id: string
          performance: number | null
          performance_sample: number
          performance_valid_until: string | null
          pins: string[]
          skills: string[]
          updated_at: string
          version: number
        }
        ComputedFields: never
        Insert: {
          available_from?: string | null
          available_until?: string | null
          created_at?: string
          display_alias: string
          id?: string
          languages?: string[]
          location_cell?: string | null
          location_valid_until?: string | null
          max_dpd?: number
          max_effort?: number
          max_risk?: number
          membership_id: string
          min_dpd?: number
          org_id: string
          performance?: number | null
          performance_sample?: number
          performance_valid_until?: string | null
          pins?: string[]
          skills?: string[]
          updated_at?: string
          version?: number
        }
        Update: {
          available_from?: string | null
          available_until?: string | null
          created_at?: string
          display_alias?: string
          id?: string
          languages?: string[]
          location_cell?: string | null
          location_valid_until?: string | null
          max_dpd?: number
          max_effort?: number
          max_risk?: number
          membership_id?: string
          min_dpd?: number
          org_id?: string
          performance?: number | null
          performance_sample?: number
          performance_valid_until?: string | null
          pins?: string[]
          skills?: string[]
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
      assignments: {
        Row: {
          agent_id: string
          assigned_by: string | null
          case_id: string
          decision: NonNullable<Json>
          effort: number
          ended_at: string | null
          id: string
          org_id: string
          override_reason: string | null
          reason: string
          started_at: string
        }
        ComputedFields: never
        Insert: {
          agent_id: string
          assigned_by?: string | null
          case_id: string
          decision?: NonNullable<Json>
          effort: number
          ended_at?: string | null
          id?: string
          org_id: string
          override_reason?: string | null
          reason: string
          started_at?: string
        }
        Update: {
          agent_id?: string
          assigned_by?: string | null
          case_id?: string
          decision?: NonNullable<Json>
          effort?: number
          ended_at?: string | null
          id?: string
          org_id?: string
          override_reason?: string | null
          reason?: string
          started_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "assignments_org_id_agent_id_fkey"
            columns: ["org_id", "agent_id"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "assignments_org_id_assigned_by_fkey"
            columns: ["org_id", "assigned_by"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "assignments_org_id_case_id_fkey"
            columns: ["org_id", "case_id"]
            isOneToOne: false
            referencedRelation: "case_directory"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "assignments_org_id_case_id_fkey"
            columns: ["org_id", "case_id"]
            isOneToOne: false
            referencedRelation: "cases"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "assignments_org_id_case_id_fkey"
            columns: ["org_id", "case_id"]
            isOneToOne: false
            referencedRelation: "ranked_cases"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "assignments_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_events: {
        Row: {
          action: string
          actor_id: string | null
          case_id: string | null
          hash: string
          occurred_at: string
          org_id: string
          outcome: string
          policy_id: string | null
          prev_hash: string
          seq: number
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          case_id?: string | null
          hash: string
          occurred_at: string
          org_id: string
          outcome: string
          policy_id?: string | null
          prev_hash: string
          seq: number
        }
        Update: {
          action?: string
          actor_id?: string | null
          case_id?: string | null
          hash?: string
          occurred_at?: string
          org_id?: string
          outcome?: string
          policy_id?: string | null
          prev_hash?: string
          seq?: number
        }
        Relationships: [
          {
            foreignKeyName: "audit_events_org_id_actor_id_fkey"
            columns: ["org_id", "actor_id"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "audit_events_org_id_case_id_fkey"
            columns: ["org_id", "case_id"]
            isOneToOne: false
            referencedRelation: "case_directory"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "audit_events_org_id_case_id_fkey"
            columns: ["org_id", "case_id"]
            isOneToOne: false
            referencedRelation: "cases"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "audit_events_org_id_case_id_fkey"
            columns: ["org_id", "case_id"]
            isOneToOne: false
            referencedRelation: "ranked_cases"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "audit_events_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "audit_events_org_id_policy_id_fkey"
            columns: ["org_id", "policy_id"]
            isOneToOne: false
            referencedRelation: "policy_versions"
            referencedColumns: ["org_id", "id"]
          },
        ]
      }
      audit_heads: {
        Row: {
          hash: string
          org_id: string
          seq: number
        }
        ComputedFields: never
        Insert: {
          hash?: string
          org_id: string
          seq?: number
        }
        Update: {
          hash?: string
          org_id?: string
          seq?: number
        }
        Relationships: [
          {
            foreignKeyName: "audit_heads_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: true
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      borrower_geo: {
        Row: {
          borrower_id: string
          city_name: string
          org_id: string
          sentiment_permitted: boolean
          state_name: string
          verified_at: string
        }
        ComputedFields: never
        Insert: {
          borrower_id: string
          city_name: string
          org_id: string
          sentiment_permitted?: boolean
          state_name: string
          verified_at?: string
        }
        Update: {
          borrower_id?: string
          city_name?: string
          org_id?: string
          sentiment_permitted?: boolean
          state_name?: string
          verified_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "borrower_geo_org_id_borrower_id_fkey"
            columns: ["org_id", "borrower_id"]
            isOneToOne: true
            referencedRelation: "borrowers"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "borrower_geo_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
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
            foreignKeyName: "case_history_org_id_case_id_fkey"
            columns: ["org_id", "case_id"]
            isOneToOne: false
            referencedRelation: "ranked_cases"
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
      case_inputs: {
        Row: {
          case_id: string
          effort: number
          failed_promises: number | null
          hold_reason: string | null
          language: string | null
          location_cell: string | null
          location_valid_until: string | null
          measured_at: string
          missed_emi_count: number | null
          missed_emi_minor: number | null
          org_id: string
          pin: string | null
          repayment_gap: number | null
          required_skills: string[]
          verified_behavior: number | null
          workflow_dispute_hold: boolean
        }
        ComputedFields: never
        Insert: {
          case_id: string
          effort?: number
          failed_promises?: number | null
          hold_reason?: string | null
          language?: string | null
          location_cell?: string | null
          location_valid_until?: string | null
          measured_at?: string
          missed_emi_count?: number | null
          missed_emi_minor?: number | null
          org_id: string
          pin?: string | null
          repayment_gap?: number | null
          required_skills?: string[]
          verified_behavior?: number | null
          workflow_dispute_hold?: boolean
        }
        Update: {
          case_id?: string
          effort?: number
          failed_promises?: number | null
          hold_reason?: string | null
          language?: string | null
          location_cell?: string | null
          location_valid_until?: string | null
          measured_at?: string
          missed_emi_count?: number | null
          missed_emi_minor?: number | null
          org_id?: string
          pin?: string | null
          repayment_gap?: number | null
          required_skills?: string[]
          verified_behavior?: number | null
          workflow_dispute_hold?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "case_inputs_org_id_case_id_fkey"
            columns: ["org_id", "case_id"]
            isOneToOne: false
            referencedRelation: "case_directory"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "case_inputs_org_id_case_id_fkey"
            columns: ["org_id", "case_id"]
            isOneToOne: false
            referencedRelation: "cases"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "case_inputs_org_id_case_id_fkey"
            columns: ["org_id", "case_id"]
            isOneToOne: false
            referencedRelation: "ranked_cases"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "case_inputs_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      case_updates: {
        Row: {
          case_id: string
          org_id: string
          revision: number
        }
        ComputedFields: never
        Insert: {
          case_id: string
          org_id: string
          revision?: number
        }
        Update: {
          case_id?: string
          org_id?: string
          revision?: number
        }
        Relationships: [
          {
            foreignKeyName: "case_updates_org_id_case_id_fkey"
            columns: ["org_id", "case_id"]
            isOneToOne: false
            referencedRelation: "case_directory"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "case_updates_org_id_case_id_fkey"
            columns: ["org_id", "case_id"]
            isOneToOne: false
            referencedRelation: "cases"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "case_updates_org_id_case_id_fkey"
            columns: ["org_id", "case_id"]
            isOneToOne: false
            referencedRelation: "ranked_cases"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "case_updates_org_id_fkey"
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
          confirmed_net_minor: number
          created_at: string
          id: string
          org_id: string
          paid_at: string | null
          status: string
          updated_at: string
          version: number
        }
        ComputedFields: never
        Insert: {
          account_id: string
          confirmed_net_minor?: number
          created_at?: string
          id?: string
          org_id: string
          paid_at?: string | null
          status?: string
          updated_at?: string
          version?: number
        }
        Update: {
          account_id?: string
          confirmed_net_minor?: number
          created_at?: string
          id?: string
          org_id?: string
          paid_at?: string | null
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
            foreignKeyName: "cases_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      contact_preferences: {
        Row: {
          borrower_id: string
          channel: string
          expires_at: string
          org_id: string
          permitted: boolean
          purpose: string
          recorded_at: string
        }
        ComputedFields: never
        Insert: {
          borrower_id: string
          channel: string
          expires_at: string
          org_id: string
          permitted: boolean
          purpose: string
          recorded_at?: string
        }
        Update: {
          borrower_id?: string
          channel?: string
          expires_at?: string
          org_id?: string
          permitted?: boolean
          purpose?: string
          recorded_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "contact_preferences_org_id_borrower_id_fkey"
            columns: ["org_id", "borrower_id"]
            isOneToOne: false
            referencedRelation: "borrowers"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "contact_preferences_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      cost_entries: {
        Row: {
          actor_id: string
          amount_minor: number
          case_id: string
          category: string
          currency: string
          id: string
          mode: string
          operation_id: string
          org_id: string
          recorded_at: string
        }
        ComputedFields: never
        Insert: {
          actor_id: string
          amount_minor: number
          case_id: string
          category: string
          currency?: string
          id?: string
          mode?: string
          operation_id: string
          org_id: string
          recorded_at?: string
        }
        Update: {
          actor_id?: string
          amount_minor?: number
          case_id?: string
          category?: string
          currency?: string
          id?: string
          mode?: string
          operation_id?: string
          org_id?: string
          recorded_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "cost_entries_org_id_actor_id_fkey"
            columns: ["org_id", "actor_id"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "cost_entries_org_id_case_id_fkey"
            columns: ["org_id", "case_id"]
            isOneToOne: false
            referencedRelation: "case_directory"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "cost_entries_org_id_case_id_fkey"
            columns: ["org_id", "case_id"]
            isOneToOne: false
            referencedRelation: "cases"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "cost_entries_org_id_case_id_fkey"
            columns: ["org_id", "case_id"]
            isOneToOne: false
            referencedRelation: "ranked_cases"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "cost_entries_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      delivery_receipts: {
        Row: {
          actor_id: string
          created_at: string
          operation_id: string
          org_id: string
          request_hash: string
          result: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          actor_id: string
          created_at?: string
          operation_id: string
          org_id: string
          request_hash: string
          result: NonNullable<Json>
        }
        Update: {
          actor_id?: string
          created_at?: string
          operation_id?: string
          org_id?: string
          request_hash?: string
          result?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "delivery_receipts_org_id_actor_id_fkey"
            columns: ["org_id", "actor_id"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "delivery_receipts_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      disputes: {
        Row: {
          actor_id: string
          case_id: string
          category: string
          id: string
          opened_at: string
          org_id: string
          owner_id: string | null
          resolution: string | null
          resolved_at: string | null
          resolved_by: string | null
          state: string
          summary: string
        }
        ComputedFields: never
        Insert: {
          actor_id: string
          case_id: string
          category: string
          id?: string
          opened_at?: string
          org_id: string
          owner_id?: string | null
          resolution?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          state?: string
          summary: string
        }
        Update: {
          actor_id?: string
          case_id?: string
          category?: string
          id?: string
          opened_at?: string
          org_id?: string
          owner_id?: string | null
          resolution?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          state?: string
          summary?: string
        }
        Relationships: [
          {
            foreignKeyName: "disputes_org_id_actor_id_fkey"
            columns: ["org_id", "actor_id"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "disputes_org_id_case_id_fkey"
            columns: ["org_id", "case_id"]
            isOneToOne: false
            referencedRelation: "case_directory"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "disputes_org_id_case_id_fkey"
            columns: ["org_id", "case_id"]
            isOneToOne: false
            referencedRelation: "cases"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "disputes_org_id_case_id_fkey"
            columns: ["org_id", "case_id"]
            isOneToOne: false
            referencedRelation: "ranked_cases"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "disputes_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "disputes_org_id_owner_id_fkey"
            columns: ["org_id", "owner_id"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "disputes_org_id_resolved_by_fkey"
            columns: ["org_id", "resolved_by"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["org_id", "id"]
          },
        ]
      }
      field_leases: {
        Row: {
          actor_id: string
          assignment_id: string
          case_id: string
          case_version: number
          expires_at: string
          id: string
          issued_at: string
          org_id: string
        }
        ComputedFields: never
        Insert: {
          actor_id: string
          assignment_id: string
          case_id: string
          case_version: number
          expires_at: string
          id?: string
          issued_at: string
          org_id: string
        }
        Update: {
          actor_id?: string
          assignment_id?: string
          case_id?: string
          case_version?: number
          expires_at?: string
          id?: string
          issued_at?: string
          org_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "field_leases_org_id_actor_id_fkey"
            columns: ["org_id", "actor_id"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "field_leases_org_id_case_id_actor_id_assignment_id_fkey"
            columns: ["org_id", "case_id", "actor_id", "assignment_id"]
            isOneToOne: false
            referencedRelation: "assignments"
            referencedColumns: ["org_id", "case_id", "agent_id", "id"]
          },
          {
            foreignKeyName: "field_leases_org_id_case_id_fkey"
            columns: ["org_id", "case_id"]
            isOneToOne: false
            referencedRelation: "case_directory"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "field_leases_org_id_case_id_fkey"
            columns: ["org_id", "case_id"]
            isOneToOne: false
            referencedRelation: "cases"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "field_leases_org_id_case_id_fkey"
            columns: ["org_id", "case_id"]
            isOneToOne: false
            referencedRelation: "ranked_cases"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "field_leases_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      field_visit_reviews: {
        Row: {
          activity_id: string
          case_id: string
          org_id: string
          outcome: string
          reviewed_at: string
          reviewer_id: string
        }
        ComputedFields: never
        Insert: {
          activity_id: string
          case_id: string
          org_id: string
          outcome: string
          reviewed_at?: string
          reviewer_id: string
        }
        Update: {
          activity_id?: string
          case_id?: string
          org_id?: string
          outcome?: string
          reviewed_at?: string
          reviewer_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "field_visit_reviews_org_id_case_id_activity_id_fkey"
            columns: ["org_id", "case_id", "activity_id"]
            isOneToOne: false
            referencedRelation: "activities"
            referencedColumns: ["org_id", "case_id", "id"]
          },
          {
            foreignKeyName: "field_visit_reviews_org_id_reviewer_id_fkey"
            columns: ["org_id", "reviewer_id"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["org_id", "id"]
          },
        ]
      }
      gateway_checkouts: {
        Row: {
          case_id: string
          checkout_url: string | null
          intent_id: string
          kind: string
          org_id: string
          provider_id: string | null
        }
        ComputedFields: never
        Insert: {
          case_id: string
          checkout_url?: string | null
          intent_id: string
          kind: string
          org_id: string
          provider_id?: string | null
        }
        Update: {
          case_id?: string
          checkout_url?: string | null
          intent_id?: string
          kind?: string
          org_id?: string
          provider_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "gateway_checkouts_org_id_case_id_intent_id_fkey"
            columns: ["org_id", "case_id", "intent_id"]
            isOneToOne: false
            referencedRelation: "payment_intents"
            referencedColumns: ["org_id", "case_id", "id"]
          },
        ]
      }
      hardship_requests: {
        Row: {
          approved_option: string | null
          case_id: string
          circumstance: string
          filed_by: string
          id: string
          language: string
          op: string
          org_id: string
          original_words: string
          reviewed_at: string | null
          reviewer: string | null
          state: string
          submitted_at: string
          suggested_option: string
        }
        ComputedFields: never
        Insert: {
          approved_option?: string | null
          case_id: string
          circumstance: string
          filed_by: string
          id?: string
          language: string
          op: string
          org_id: string
          original_words: string
          reviewed_at?: string | null
          reviewer?: string | null
          state?: string
          submitted_at?: string
          suggested_option: string
        }
        Update: {
          approved_option?: string | null
          case_id?: string
          circumstance?: string
          filed_by?: string
          id?: string
          language?: string
          op?: string
          org_id?: string
          original_words?: string
          reviewed_at?: string | null
          reviewer?: string | null
          state?: string
          submitted_at?: string
          suggested_option?: string
        }
        Relationships: [
          {
            foreignKeyName: "hardship_requests_org_id_case_id_fkey"
            columns: ["org_id", "case_id"]
            isOneToOne: false
            referencedRelation: "case_directory"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "hardship_requests_org_id_case_id_fkey"
            columns: ["org_id", "case_id"]
            isOneToOne: false
            referencedRelation: "cases"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "hardship_requests_org_id_case_id_fkey"
            columns: ["org_id", "case_id"]
            isOneToOne: false
            referencedRelation: "ranked_cases"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "hardship_requests_org_id_filed_by_fkey"
            columns: ["org_id", "filed_by"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "hardship_requests_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hardship_requests_org_id_reviewer_fkey"
            columns: ["org_id", "reviewer"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["org_id", "id"]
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
            foreignKeyName: "intake_rows_org_id_case_id_fkey"
            columns: ["org_id", "case_id"]
            isOneToOne: false
            referencedRelation: "ranked_cases"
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
      note_reviews: {
        Row: {
          activity_id: string
          case_id: string
          id: string
          label: string
          org_id: string
          reviewed_at: string
          reviewer: string
        }
        ComputedFields: never
        Insert: {
          activity_id: string
          case_id: string
          id?: string
          label: string
          org_id: string
          reviewed_at?: string
          reviewer: string
        }
        Update: {
          activity_id?: string
          case_id?: string
          id?: string
          label?: string
          org_id?: string
          reviewed_at?: string
          reviewer?: string
        }
        Relationships: [
          {
            foreignKeyName: "note_reviews_org_id_case_id_activity_id_fkey"
            columns: ["org_id", "case_id", "activity_id"]
            isOneToOne: false
            referencedRelation: "activities"
            referencedColumns: ["org_id", "case_id", "id"]
          },
          {
            foreignKeyName: "note_reviews_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "note_reviews_org_id_reviewer_fkey"
            columns: ["org_id", "reviewer"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["org_id", "id"]
          },
        ]
      }
      operation_receipts: {
        Row: {
          action_id: string
          actor_id: string
          created_at: string
          operation_id: string
          org_id: string
          request_hash: string
        }
        ComputedFields: never
        Insert: {
          action_id: string
          actor_id: string
          created_at?: string
          operation_id: string
          org_id: string
          request_hash: string
        }
        Update: {
          action_id?: string
          actor_id?: string
          created_at?: string
          operation_id?: string
          org_id?: string
          request_hash?: string
        }
        Relationships: [
          {
            foreignKeyName: "operation_receipts_org_id_action_id_fkey"
            columns: ["org_id", "action_id"]
            isOneToOne: false
            referencedRelation: "recovery_actions"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "operation_receipts_org_id_actor_id_fkey"
            columns: ["org_id", "actor_id"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "operation_receipts_org_id_fkey"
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
      outbox_jobs: {
        Row: {
          action_id: string
          attempts: number
          claim_id: string | null
          claimed_at: string | null
          created_at: string
          delivery_status: string | null
          id: string
          next_attempt_at: string | null
          org_id: string
          processed_at: string | null
          provider_reference: string | null
          reason: string | null
          state: string
          transport: string | null
        }
        ComputedFields: never
        Insert: {
          action_id: string
          attempts?: number
          claim_id?: string | null
          claimed_at?: string | null
          created_at?: string
          delivery_status?: string | null
          id?: string
          next_attempt_at?: string | null
          org_id: string
          processed_at?: string | null
          provider_reference?: string | null
          reason?: string | null
          state?: string
          transport?: string | null
        }
        Update: {
          action_id?: string
          attempts?: number
          claim_id?: string | null
          claimed_at?: string | null
          created_at?: string
          delivery_status?: string | null
          id?: string
          next_attempt_at?: string | null
          org_id?: string
          processed_at?: string | null
          provider_reference?: string | null
          reason?: string | null
          state?: string
          transport?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "outbox_jobs_org_id_action_id_fkey"
            columns: ["org_id", "action_id"]
            isOneToOne: true
            referencedRelation: "recovery_actions"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "outbox_jobs_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      payment_events: {
        Row: {
          body_hash: string
          case_id: string
          effective_at: string
          id: string
          intent_id: string
          kind: string
          org_id: string
          outcome: string
          provider_event_id: string
          received_at: string
        }
        ComputedFields: never
        Insert: {
          body_hash: string
          case_id: string
          effective_at: string
          id?: string
          intent_id: string
          kind: string
          org_id: string
          outcome?: string
          provider_event_id: string
          received_at?: string
        }
        Update: {
          body_hash?: string
          case_id?: string
          effective_at?: string
          id?: string
          intent_id?: string
          kind?: string
          org_id?: string
          outcome?: string
          provider_event_id?: string
          received_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "payment_events_org_id_case_id_intent_id_fkey"
            columns: ["org_id", "case_id", "intent_id"]
            isOneToOne: false
            referencedRelation: "payment_intents"
            referencedColumns: ["org_id", "case_id", "id"]
          },
          {
            foreignKeyName: "payment_events_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      payment_intents: {
        Row: {
          actor_id: string
          amount_minor: number
          case_id: string
          created_at: string
          currency: string
          expires_at: string
          id: string
          mode: string
          operation_id: string
          org_id: string
          state: string
        }
        ComputedFields: never
        Insert: {
          actor_id: string
          amount_minor: number
          case_id: string
          created_at: string
          currency?: string
          expires_at: string
          id?: string
          mode?: string
          operation_id: string
          org_id: string
          state?: string
        }
        Update: {
          actor_id?: string
          amount_minor?: number
          case_id?: string
          created_at?: string
          currency?: string
          expires_at?: string
          id?: string
          mode?: string
          operation_id?: string
          org_id?: string
          state?: string
        }
        Relationships: [
          {
            foreignKeyName: "payment_intents_org_id_actor_id_fkey"
            columns: ["org_id", "actor_id"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "payment_intents_org_id_case_id_fkey"
            columns: ["org_id", "case_id"]
            isOneToOne: false
            referencedRelation: "case_directory"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "payment_intents_org_id_case_id_fkey"
            columns: ["org_id", "case_id"]
            isOneToOne: false
            referencedRelation: "cases"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "payment_intents_org_id_case_id_fkey"
            columns: ["org_id", "case_id"]
            isOneToOne: false
            referencedRelation: "ranked_cases"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "payment_intents_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      payment_postings: {
        Row: {
          amount_minor: number
          case_id: string
          currency: string
          effective_at: string
          event_id: string
          financial_id: string
          id: string
          intent_id: string
          org_id: string
          reverses: string | null
        }
        ComputedFields: never
        Insert: {
          amount_minor: number
          case_id: string
          currency?: string
          effective_at: string
          event_id: string
          financial_id: string
          id?: string
          intent_id: string
          org_id: string
          reverses?: string | null
        }
        Update: {
          amount_minor?: number
          case_id?: string
          currency?: string
          effective_at?: string
          event_id?: string
          financial_id?: string
          id?: string
          intent_id?: string
          org_id?: string
          reverses?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "payment_postings_org_id_case_id_event_id_fkey"
            columns: ["org_id", "case_id", "event_id"]
            isOneToOne: false
            referencedRelation: "payment_events"
            referencedColumns: ["org_id", "case_id", "id"]
          },
          {
            foreignKeyName: "payment_postings_org_id_case_id_intent_id_fkey"
            columns: ["org_id", "case_id", "intent_id"]
            isOneToOne: false
            referencedRelation: "payment_intents"
            referencedColumns: ["org_id", "case_id", "id"]
          },
          {
            foreignKeyName: "payment_postings_org_id_case_id_reverses_fkey"
            columns: ["org_id", "case_id", "reverses"]
            isOneToOne: false
            referencedRelation: "payment_postings"
            referencedColumns: ["org_id", "case_id", "id"]
          },
          {
            foreignKeyName: "payment_postings_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      policy_evaluations: {
        Row: {
          actor_id: string
          baseline_id: string | null
          created_at: string
          org_id: string
          proposal_id: string
          summary: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          actor_id: string
          baseline_id?: string | null
          created_at?: string
          org_id: string
          proposal_id: string
          summary: NonNullable<Json>
        }
        Update: {
          actor_id?: string
          baseline_id?: string | null
          created_at?: string
          org_id?: string
          proposal_id?: string
          summary?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "policy_evaluations_org_id_actor_id_fkey"
            columns: ["org_id", "actor_id"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "policy_evaluations_org_id_baseline_id_fkey"
            columns: ["org_id", "baseline_id"]
            isOneToOne: false
            referencedRelation: "policy_versions"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "policy_evaluations_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "policy_evaluations_org_id_proposal_id_fkey"
            columns: ["org_id", "proposal_id"]
            isOneToOne: false
            referencedRelation: "policy_versions"
            referencedColumns: ["org_id", "id"]
          },
        ]
      }
      policy_versions: {
        Row: {
          activated_at: string | null
          approved_by: string | null
          base_id: string | null
          branch_id: string
          config: NonNullable<Json>
          created_at: string
          expires_at: string
          id: string
          org_id: string
          portfolio_id: string
          proposed_by: string
          state: string
        }
        ComputedFields: never
        Insert: {
          activated_at?: string | null
          approved_by?: string | null
          base_id?: string | null
          branch_id: string
          config: NonNullable<Json>
          created_at?: string
          expires_at: string
          id?: string
          org_id: string
          portfolio_id: string
          proposed_by: string
          state?: string
        }
        Update: {
          activated_at?: string | null
          approved_by?: string | null
          base_id?: string | null
          branch_id?: string
          config?: NonNullable<Json>
          created_at?: string
          expires_at?: string
          id?: string
          org_id?: string
          portfolio_id?: string
          proposed_by?: string
          state?: string
        }
        Relationships: [
          {
            foreignKeyName: "policy_versions_org_id_approved_by_fkey"
            columns: ["org_id", "approved_by"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "policy_versions_org_id_branch_id_fkey"
            columns: ["org_id", "branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "policy_versions_org_id_branch_id_portfolio_id_base_id_fkey"
            columns: ["org_id", "branch_id", "portfolio_id", "base_id"]
            isOneToOne: false
            referencedRelation: "policy_versions"
            referencedColumns: ["org_id", "branch_id", "portfolio_id", "id"]
          },
          {
            foreignKeyName: "policy_versions_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "policy_versions_org_id_portfolio_id_fkey"
            columns: ["org_id", "portfolio_id"]
            isOneToOne: false
            referencedRelation: "portfolios"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "policy_versions_org_id_proposed_by_fkey"
            columns: ["org_id", "proposed_by"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["org_id", "id"]
          },
        ]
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
      promises: {
        Row: {
          actor_id: string
          amount_minor: number
          case_id: string
          changed_at: string | null
          created_at: string
          due_at: string
          due_on: string
          id: string
          org_id: string
          policy_id: string
          state: string
          timezone: string
        }
        ComputedFields: never
        Insert: {
          actor_id: string
          amount_minor: number
          case_id: string
          changed_at?: string | null
          created_at?: string
          due_at: string
          due_on: string
          id?: string
          org_id: string
          policy_id: string
          state?: string
          timezone: string
        }
        Update: {
          actor_id?: string
          amount_minor?: number
          case_id?: string
          changed_at?: string | null
          created_at?: string
          due_at?: string
          due_on?: string
          id?: string
          org_id?: string
          policy_id?: string
          state?: string
          timezone?: string
        }
        Relationships: [
          {
            foreignKeyName: "promises_org_id_actor_id_fkey"
            columns: ["org_id", "actor_id"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "promises_org_id_case_id_fkey"
            columns: ["org_id", "case_id"]
            isOneToOne: false
            referencedRelation: "case_directory"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "promises_org_id_case_id_fkey"
            columns: ["org_id", "case_id"]
            isOneToOne: false
            referencedRelation: "cases"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "promises_org_id_case_id_fkey"
            columns: ["org_id", "case_id"]
            isOneToOne: false
            referencedRelation: "ranked_cases"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "promises_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "promises_org_id_policy_id_fkey"
            columns: ["org_id", "policy_id"]
            isOneToOne: false
            referencedRelation: "policy_versions"
            referencedColumns: ["org_id", "id"]
          },
        ]
      }
      receipts: {
        Row: {
          amount_minor: number
          case_id: string
          currency: string
          id: string
          issued_at: string
          mode: string
          org_id: string
          posting_id: string
        }
        ComputedFields: never
        Insert: {
          amount_minor: number
          case_id: string
          currency?: string
          id?: string
          issued_at?: string
          mode?: string
          org_id: string
          posting_id: string
        }
        Update: {
          amount_minor?: number
          case_id?: string
          currency?: string
          id?: string
          issued_at?: string
          mode?: string
          org_id?: string
          posting_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "receipts_org_id_case_id_fkey"
            columns: ["org_id", "case_id"]
            isOneToOne: false
            referencedRelation: "case_directory"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "receipts_org_id_case_id_fkey"
            columns: ["org_id", "case_id"]
            isOneToOne: false
            referencedRelation: "cases"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "receipts_org_id_case_id_fkey"
            columns: ["org_id", "case_id"]
            isOneToOne: false
            referencedRelation: "ranked_cases"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "receipts_org_id_case_id_posting_id_fkey"
            columns: ["org_id", "case_id", "posting_id"]
            isOneToOne: false
            referencedRelation: "payment_postings"
            referencedColumns: ["org_id", "case_id", "id"]
          },
          {
            foreignKeyName: "receipts_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      recovery_actions: {
        Row: {
          actor_id: string
          case_id: string
          case_version: number
          channel: string
          created_at: string
          decision: string
          dispatched_at: string | null
          id: string
          org_id: string
          policy_id: string | null
          purpose: string
          reason: string
          reserved_until: string | null
          template: string
        }
        ComputedFields: never
        Insert: {
          actor_id: string
          case_id: string
          case_version: number
          channel: string
          created_at?: string
          decision: string
          dispatched_at?: string | null
          id?: string
          org_id: string
          policy_id?: string | null
          purpose: string
          reason: string
          reserved_until?: string | null
          template: string
        }
        Update: {
          actor_id?: string
          case_id?: string
          case_version?: number
          channel?: string
          created_at?: string
          decision?: string
          dispatched_at?: string | null
          id?: string
          org_id?: string
          policy_id?: string | null
          purpose?: string
          reason?: string
          reserved_until?: string | null
          template?: string
        }
        Relationships: [
          {
            foreignKeyName: "recovery_actions_org_id_actor_id_fkey"
            columns: ["org_id", "actor_id"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "recovery_actions_org_id_case_id_fkey"
            columns: ["org_id", "case_id"]
            isOneToOne: false
            referencedRelation: "case_directory"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "recovery_actions_org_id_case_id_fkey"
            columns: ["org_id", "case_id"]
            isOneToOne: false
            referencedRelation: "cases"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "recovery_actions_org_id_case_id_fkey"
            columns: ["org_id", "case_id"]
            isOneToOne: false
            referencedRelation: "ranked_cases"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "recovery_actions_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recovery_actions_org_id_policy_id_fkey"
            columns: ["org_id", "policy_id"]
            isOneToOne: false
            referencedRelation: "policy_versions"
            referencedColumns: ["org_id", "id"]
          },
        ]
      }
      risk_scores: {
        Row: {
          band: string
          case_id: string
          case_version: number
          default_reason: string
          defaulted: boolean | null
          factors: NonNullable<Json>
          id: string
          input_hash: string
          lane: string
          org_id: string
          policy_id: string
          score: number
          scored_at: string
          source_version: number
        }
        ComputedFields: never
        Insert: {
          band: string
          case_id: string
          case_version: number
          default_reason: string
          defaulted?: boolean | null
          factors: NonNullable<Json>
          id?: string
          input_hash: string
          lane: string
          org_id: string
          policy_id: string
          score: number
          scored_at?: string
          source_version: number
        }
        Update: {
          band?: string
          case_id?: string
          case_version?: number
          default_reason?: string
          defaulted?: boolean | null
          factors?: NonNullable<Json>
          id?: string
          input_hash?: string
          lane?: string
          org_id?: string
          policy_id?: string
          score?: number
          scored_at?: string
          source_version?: number
        }
        Relationships: [
          {
            foreignKeyName: "risk_scores_org_id_case_id_fkey"
            columns: ["org_id", "case_id"]
            isOneToOne: false
            referencedRelation: "case_directory"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "risk_scores_org_id_case_id_fkey"
            columns: ["org_id", "case_id"]
            isOneToOne: false
            referencedRelation: "cases"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "risk_scores_org_id_case_id_fkey"
            columns: ["org_id", "case_id"]
            isOneToOne: false
            referencedRelation: "ranked_cases"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "risk_scores_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "risk_scores_org_id_policy_id_fkey"
            columns: ["org_id", "policy_id"]
            isOneToOne: false
            referencedRelation: "policy_versions"
            referencedColumns: ["org_id", "id"]
          },
        ]
      }
      strategy_runs: {
        Row: {
          actor_id: string
          assumptions: NonNullable<Json>
          branch_id: string
          created_at: string
          id: string
          mode: string
          org_id: string
          policy_id: string
          portfolio_id: string
          results: NonNullable<Json>
          seed: number
          snapshot: NonNullable<Json>
          snapshot_hash: string
        }
        ComputedFields: never
        Insert: {
          actor_id: string
          assumptions: NonNullable<Json>
          branch_id: string
          created_at?: string
          id?: string
          mode?: string
          org_id: string
          policy_id: string
          portfolio_id: string
          results: NonNullable<Json>
          seed: number
          snapshot: NonNullable<Json>
          snapshot_hash: string
        }
        Update: {
          actor_id?: string
          assumptions?: NonNullable<Json>
          branch_id?: string
          created_at?: string
          id?: string
          mode?: string
          org_id?: string
          policy_id?: string
          portfolio_id?: string
          results?: NonNullable<Json>
          seed?: number
          snapshot?: NonNullable<Json>
          snapshot_hash?: string
        }
        Relationships: [
          {
            foreignKeyName: "strategy_runs_org_id_actor_id_fkey"
            columns: ["org_id", "actor_id"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "strategy_runs_org_id_branch_id_portfolio_id_policy_id_fkey"
            columns: ["org_id", "branch_id", "portfolio_id", "policy_id"]
            isOneToOne: false
            referencedRelation: "policy_versions"
            referencedColumns: ["org_id", "branch_id", "portfolio_id", "id"]
          },
          {
            foreignKeyName: "strategy_runs_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      work_items: {
        Row: {
          case_id: string
          created_at: string
          dispute_id: string | null
          id: string
          org_id: string
          owner_id: string | null
          promise_id: string | null
          reason: string
          resolved_at: string | null
        }
        ComputedFields: never
        Insert: {
          case_id: string
          created_at?: string
          dispute_id?: string | null
          id?: string
          org_id: string
          owner_id?: string | null
          promise_id?: string | null
          reason: string
          resolved_at?: string | null
        }
        Update: {
          case_id?: string
          created_at?: string
          dispute_id?: string | null
          id?: string
          org_id?: string
          owner_id?: string | null
          promise_id?: string | null
          reason?: string
          resolved_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "work_items_org_id_case_id_dispute_id_fkey"
            columns: ["org_id", "case_id", "dispute_id"]
            isOneToOne: false
            referencedRelation: "disputes"
            referencedColumns: ["org_id", "case_id", "id"]
          },
          {
            foreignKeyName: "work_items_org_id_case_id_fkey"
            columns: ["org_id", "case_id"]
            isOneToOne: false
            referencedRelation: "case_directory"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "work_items_org_id_case_id_fkey"
            columns: ["org_id", "case_id"]
            isOneToOne: false
            referencedRelation: "cases"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "work_items_org_id_case_id_fkey"
            columns: ["org_id", "case_id"]
            isOneToOne: false
            referencedRelation: "ranked_cases"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "work_items_org_id_case_id_promise_id_fkey"
            columns: ["org_id", "case_id", "promise_id"]
            isOneToOne: false
            referencedRelation: "promises"
            referencedColumns: ["org_id", "case_id", "id"]
          },
          {
            foreignKeyName: "work_items_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "work_items_org_id_owner_id_fkey"
            columns: ["org_id", "owner_id"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["org_id", "id"]
          },
        ]
      }
    }
    Views: {
      case_directory: {
        Row: {
          confirmed_net_minor: number
          created_at: string
          currency: string
          dpd: number
          due_minor: number | null
          id: string
          opening_due_minor: number
          org_id: string
          paid_at: string | null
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
      ranked_cases: {
        Row: {
          assessment_id: string | null
          band: string | null
          case_version: number
          created_at: string
          currency: string
          defaulted: boolean | null
          dpd: number
          id: string
          lane: string | null
          opening_due_minor: number
          org_id: string
          policy_id: string | null
          score: number | null
          scored_at: string | null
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
      accept_test_gateway_event: {
        Args: {
          p_account: string
          p_amount: number
          p_checkout: string
          p_digest: string
          p_effective: string
          p_event: string
          p_financial: string
          p_kind: string
          p_org: string
          p_reverses: string
        }
        Returns: Json
      }
      allocation_candidates: {
        Args: { p_case: string }
        Returns: {
          agent_id: string
          alias: string
          capacity: number
          ranking: number
          reasons: Json
          workload: number
        }[]
      }
      approve_policy: { Args: { p_id: string }; Returns: Json }
      assign_case: {
        Args: {
          p_case: string
          p_override?: string
          p_reason?: string
          p_version: number
        }
        Returns: Json
      }
      bind_test_checkout: {
        Args: { p_intent: string; p_provider_id: string; p_url: string }
        Returns: boolean
      }
      capture_hosted_demo_payment: {
        Args: { p_intent: string; p_org: string }
        Returns: Json
      }
      claim_contact_job: {
        Args: {
          p_disabled?: string[]
          p_job: string
          p_sandbox_org: string
          p_whatsapp: boolean
        }
        Returns: Json
      }
      compare_audit_checkpoint: {
        Args: { p_hash: string; p_org: string; p_seq: number }
        Returns: Json
      }
      create_payment_intent: {
        Args: { p_amount: number; p_case: string; p_operation: string }
        Returns: Json
      }
      demo_checkpoint_head: { Args: { p_org: string }; Returns: Json }
      evaluate_learning: {
        Args: {
          p_branch: string
          p_config: Json
          p_org: string
          p_portfolio: string
        }
        Returns: Json
      }
      expire_contact_claim: {
        Args: { p_job: string; p_org: string }
        Returns: undefined
      }
      field_performance: {
        Args: { p_org: string }
        Returns: {
          active_assignments: number
          agent_id: string
          alias: string
          calls: number
          notes: number
          rank: number
          visits: number
        }[]
      }
      file_support_request: {
        Args: {
          p_case: string
          p_circumstance: string
          p_language: string
          p_op: string
          p_words: string
        }
        Returns: Json
      }
      finish_contact_job: {
        Args: {
          p_claim: string
          p_job: string
          p_ref?: string
          p_state: string
        }
        Returns: string
      }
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
      individual_mood: { Args: { p_case: string }; Returns: Json }
      issue_field_lease: { Args: { p_case: string }; Returns: Json }
      operations_summary: {
        Args: { p_branch?: string; p_org: string; p_portfolio?: string }
        Returns: Json
      }
      pending_contact_jobs: { Args: { p_org: string }; Returns: string[] }
      propose_learning: {
        Args: {
          p_branch: string
          p_config: Json
          p_expires: string
          p_org: string
          p_portfolio: string
        }
        Returns: string
      }
      propose_policy: {
        Args: {
          p_branch: string
          p_config: Json
          p_expires: string
          p_org: string
          p_portfolio: string
        }
        Returns: string
      }
      propose_rollback: {
        Args: { p_expires: string; p_version: string }
        Returns: string
      }
      record_contact_delivery: {
        Args: { p_org: string; p_ref: string; p_status: string }
        Returns: boolean
      }
      record_sandbox_cost: {
        Args: {
          p_amount: number
          p_case: string
          p_category: string
          p_operation: string
        }
        Returns: Json
      }
      regional_mood: { Args: { p_days?: number; p_org: string }; Returns: Json }
      replay_strategy_simulation: { Args: { p_run: string }; Returns: Json }
      request_recovery_action: {
        Args: {
          p_case: string
          p_channel: string
          p_operation: string
          p_purpose: string
          p_template: string
          p_version: number
        }
        Returns: Json
      }
      rescore_demo_case: {
        Args: { p_case: string; p_org: string }
        Returns: boolean
      }
      reserve_test_checkout: {
        Args: {
          p_amount: number
          p_case: string
          p_kind: string
          p_operation: string
          p_org: string
          p_subject: string
        }
        Returns: Json
      }
      resolve_dispute: {
        Args: { p_dispute: string; p_resolution: string }
        Returns: Json
      }
      review_field_visit: {
        Args: { p_activity: string; p_outcome: string }
        Returns: string
      }
      review_repayment_mood: {
        Args: { p_activity: string; p_label: string }
        Returns: string
      }
      review_support_request: {
        Args: { p_approve: boolean; p_id: string }
        Returns: Json
      }
      run_demo_maintenance: { Args: { p_org: string }; Returns: Json }
      run_strategy_simulation: {
        Args: {
          p_assumptions: Json
          p_branch: string
          p_org: string
          p_portfolio: string
          p_seed: number
        }
        Returns: string
      }
      submit_borrower_request: {
        Args: {
          p_body: Json
          p_case: string
          p_kind: string
          p_operation: string
        }
        Returns: Json
      }
      submit_field_activity: {
        Args: {
          p_accuracy?: number
          p_case: string
          p_kind: string
          p_language: string
          p_latitude?: number
          p_lease: string
          p_longitude?: number
          p_observed_at: string
          p_operation: string
          p_words: string
        }
        Returns: Json
      }
      support_status: { Args: { p_case: string }; Returns: Json }
      verify_audit: { Args: { p_org: string }; Returns: Json }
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

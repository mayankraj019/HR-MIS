/**
 * Database schema definitions for Enterprise HR MIS (PostgreSQL 16+ on Supabase)
 * Fully reconciled with Phase 1A Security and Schema Remediation Migration.
 */

import { UserRole } from "./roles";

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type AttendanceType = "MORNING_CHECKIN" | "EVENING_CHECKOUT" | "FIELD_LOCATION";
export type AttendanceStatus = "PRESENT" | "LATE" | "HALF_DAY" | "ABSENT" | "ON_LEAVE" | "ON_TOUR";
export type ApprovalStatus = "DRAFT" | "SUBMITTED" | "APPROVED" | "REJECTED" | "CANCELLED";
export type LeaveTransactionType = "ALLOCATION" | "DEBIT" | "CREDIT" | "EXPIRY";
export type SystemAuditAction = "INSERT" | "UPDATE" | "DELETE";

export interface Database {
  public: {
    Tables: {
      account_requests: {
        Row: {
          id: string;
          user_id: string | null;
          employee_code: string;
          full_name: string;
          official_email: string;
          phone_number: string;
          requested_role: UserRole;
          district_id: string | null;
          status: "PENDING" | "APPROVED" | "REJECTED";
          reviewed_by: string | null;
          reviewed_at: string | null;
          rejection_reason: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id?: string | null;
          employee_code?: string;
          full_name?: string;
          official_email: string;
          phone_number?: string;
          requested_role?: UserRole;
          district_id?: string | null;
          status?: "PENDING" | "APPROVED" | "REJECTED";
          reviewed_by?: string | null;
          reviewed_at?: string | null;
          rejection_reason?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string | null;
          employee_code?: string;
          full_name?: string;
          official_email?: string;
          phone_number?: string;
          requested_role?: UserRole;
          district_id?: string | null;
          status?: "PENDING" | "APPROVED" | "REJECTED";
          reviewed_by?: string | null;
          reviewed_at?: string | null;
          rejection_reason?: string | null;
          created_at?: string;
          updated_at?: string;
        };
      };
      geographic_districts: {
        Row: {
          id: string;
          state_name: string;
          district_name: string;
          district_code: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          state_name?: string;
          district_name: string;
          district_code: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          state_name?: string;
          district_name?: string;
          district_code?: string;
          created_at?: string;
        };
      };
      geographic_blocks: {
        Row: {
          id: string;
          district_id: string;
          block_name: string;
          block_code: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          district_id: string;
          block_name: string;
          block_code: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          district_id?: string;
          block_name?: string;
          block_code?: string;
          created_at?: string;
        };
      };
      geographic_villages: {
        Row: {
          id: string;
          block_id: string;
          village_name: string;
          census_code: string | null;
          latitude: number | null;
          longitude: number | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          block_id: string;
          village_name: string;
          census_code?: string | null;
          latitude?: number | null;
          longitude?: number | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          block_id?: string;
          village_name?: string;
          census_code?: string | null;
          latitude?: number | null;
          longitude?: number | null;
          created_at?: string;
        };
      };
      projects: {
        Row: {
          id: string;
          project_code: string;
          project_name: string;
          donor_agency: string;
          start_date: string;
          end_date: string;
          status: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          project_code: string;
          project_name: string;
          donor_agency: string;
          start_date: string;
          end_date: string;
          status?: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          project_code?: string;
          project_name?: string;
          donor_agency?: string;
          start_date?: string;
          end_date?: string;
          status?: string;
          created_at?: string;
        };
      };
      employees: {
        Row: {
          id: string;
          user_id: string | null;
          employee_code: string;
          full_name: string;
          official_email: string;
          phone_number: string;
          designation: string;
          primary_role: UserRole;
          reporting_manager_id: string | null;
          home_district_id: string | null;
          is_active: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id?: string | null;
          employee_code: string;
          full_name: string;
          official_email: string;
          phone_number: string;
          designation: string;
          primary_role?: UserRole;
          reporting_manager_id?: string | null;
          home_district_id?: string | null;
          is_active?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string | null;
          employee_code?: string;
          full_name?: string;
          official_email?: string;
          phone_number?: string;
          designation?: string;
          primary_role?: UserRole;
          reporting_manager_id?: string | null;
          home_district_id?: string | null;
          is_active?: boolean;
          created_at?: string;
          updated_at?: string;
        };
      };
      employee_project_mappings: {
        Row: {
          id: string;
          employee_id: string;
          project_id: string;
          role_in_project: string;
          assigned_at: string;
        };
        Insert: {
          id?: string;
          employee_id: string;
          project_id: string;
          role_in_project?: string;
          assigned_at?: string;
        };
        Update: {
          id?: string;
          employee_id?: string;
          project_id?: string;
          role_in_project?: string;
          assigned_at?: string;
        };
      };
      employee_geography_mappings: {
        Row: {
          id: string;
          employee_id: string;
          district_id: string;
          block_id: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          employee_id: string;
          district_id: string;
          block_id?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          employee_id?: string;
          district_id?: string;
          block_id?: string | null;
          created_at?: string;
        };
      };
      attendance_records: {
        Row: {
          id: string;
          employee_id: string;
          attendance_date: string;
          attendance_type: AttendanceType;
          status: AttendanceStatus;
          check_in_time: string;
          latitude: number;
          longitude: number;
          accuracy_radius_meters: number;
          is_mock_location: boolean;
          device_id: string;
          network_status_at_capture: string;
          client_mutation_id: string | null;
          server_received_at: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          employee_id: string;
          attendance_date: string;
          attendance_type: AttendanceType;
          status?: AttendanceStatus;
          check_in_time?: string;
          latitude: number;
          longitude: number;
          accuracy_radius_meters?: number;
          is_mock_location?: boolean;
          device_id?: string;
          network_status_at_capture?: string;
          client_mutation_id?: string | null;
          server_received_at?: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          employee_id?: string;
          attendance_date?: string;
          attendance_type?: AttendanceType;
          status?: AttendanceStatus;
          check_in_time?: string;
          latitude?: number;
          longitude?: number;
          accuracy_radius_meters?: number;
          is_mock_location?: boolean;
          device_id?: string;
          network_status_at_capture?: string;
          client_mutation_id?: string | null;
          server_received_at?: string;
          created_at?: string;
        };
      };
      field_visits: {
        Row: {
          id: string;
          employee_id: string;
          project_id: string;
          visit_date: string;
          district_id: string;
          block_id: string;
          village_id: string | null;
          purpose: string;
          activity_undertaken: string;
          persons_met: string;
          outcome: string;
          latitude: number;
          longitude: number;
          photo_storage_path: string | null;
          client_mutation_id: string | null;
          server_received_at: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          employee_id: string;
          project_id: string;
          visit_date: string;
          district_id: string;
          block_id: string;
          village_id?: string | null;
          purpose: string;
          activity_undertaken: string;
          persons_met: string;
          outcome: string;
          latitude: number;
          longitude: number;
          photo_storage_path?: string | null;
          client_mutation_id?: string | null;
          server_received_at?: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          employee_id?: string;
          project_id?: string;
          visit_date?: string;
          district_id?: string;
          block_id?: string;
          village_id?: string | null;
          purpose?: string;
          activity_undertaken?: string;
          persons_met?: string;
          outcome?: string;
          latitude?: number;
          longitude?: number;
          photo_storage_path?: string | null;
          client_mutation_id?: string | null;
          server_received_at?: string;
          created_at?: string;
        };
      };
      daily_activities: {
        Row: {
          id: string;
          employee_id: string;
          project_id: string;
          activity_date: string;
          activity_type: string;
          duration_hours: number;
          location_description: string;
          quantifiable_output: string;
          latitude: number | null;
          longitude: number | null;
          photo_storage_path: string | null;
          client_mutation_id: string | null;
          server_received_at: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          employee_id: string;
          project_id: string;
          activity_date: string;
          activity_type: string;
          duration_hours: number;
          location_description: string;
          quantifiable_output: string;
          latitude?: number | null;
          longitude?: number | null;
          photo_storage_path?: string | null;
          client_mutation_id?: string | null;
          server_received_at?: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          employee_id?: string;
          project_id?: string;
          activity_date?: string;
          activity_type?: string;
          duration_hours?: number;
          location_description?: string;
          quantifiable_output?: string;
          latitude?: number | null;
          longitude?: number | null;
          photo_storage_path?: string | null;
          client_mutation_id?: string | null;
          server_received_at?: string;
          created_at?: string;
        };
      };
      tour_plans: {
        Row: {
          id: string;
          employee_id: string;
          purpose: string;
          destination: string;
          start_date: string;
          end_date: string;
          planned_activities: string;
          approval_status: ApprovalStatus;
          approved_by_id: string | null;
          rejection_reason: string | null;
          client_mutation_id: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          employee_id: string;
          purpose: string;
          destination: string;
          start_date: string;
          end_date: string;
          planned_activities: string;
          approval_status?: ApprovalStatus;
          approved_by_id?: string | null;
          rejection_reason?: string | null;
          client_mutation_id?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          employee_id?: string;
          purpose?: string;
          destination?: string;
          start_date?: string;
          end_date?: string;
          planned_activities?: string;
          approval_status?: ApprovalStatus;
          approved_by_id?: string | null;
          rejection_reason?: string | null;
          client_mutation_id?: string | null;
          created_at?: string;
        };
      };
      tour_reports: {
        Row: {
          id: string;
          tour_plan_id: string;
          employee_id: string;
          actual_places_visited: string;
          actual_activities_summary: string;
          outcomes: string;
          total_expenses_claimed: number;
          expense_receipt_storage_path: string | null;
          latitude: number | null;
          longitude: number | null;
          client_mutation_id: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          tour_plan_id: string;
          employee_id: string;
          actual_places_visited: string;
          actual_activities_summary: string;
          outcomes: string;
          total_expenses_claimed?: number;
          expense_receipt_storage_path?: string | null;
          latitude?: number | null;
          longitude?: number | null;
          client_mutation_id?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          tour_plan_id?: string;
          employee_id?: string;
          actual_places_visited?: string;
          actual_activities_summary?: string;
          outcomes?: string;
          total_expenses_claimed?: number;
          expense_receipt_storage_path?: string | null;
          latitude?: number | null;
          longitude?: number | null;
          client_mutation_id?: string | null;
          created_at?: string;
        };
      };
      leave_types: {
        Row: {
          id: string;
          code: string;
          name: string;
          annual_quota: number;
          carry_forward_allowed: boolean;
        };
        Insert: {
          id?: string;
          code: string;
          name: string;
          annual_quota?: number;
          carry_forward_allowed?: boolean;
        };
        Update: {
          id?: string;
          code?: string;
          name?: string;
          annual_quota?: number;
          carry_forward_allowed?: boolean;
        };
      };
      leave_requests: {
        Row: {
          id: string;
          employee_id: string;
          leave_type_id: string;
          start_date: string;
          end_date: string;
          total_days: number;
          reason: string;
          approval_status: ApprovalStatus;
          approved_by_id: string | null;
          rejection_reason: string | null;
          client_mutation_id: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          employee_id: string;
          leave_type_id: string;
          start_date: string;
          end_date: string;
          total_days: number;
          reason: string;
          approval_status?: ApprovalStatus;
          approved_by_id?: string | null;
          rejection_reason?: string | null;
          client_mutation_id?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          employee_id?: string;
          leave_type_id?: string;
          start_date?: string;
          end_date?: string;
          total_days?: number;
          reason?: string;
          approval_status?: ApprovalStatus;
          approved_by_id?: string | null;
          rejection_reason?: string | null;
          client_mutation_id?: string | null;
          created_at?: string;
        };
      };
      leave_ledger: {
        Row: {
          id: string;
          employee_id: string;
          leave_type_id: string;
          transaction_type: LeaveTransactionType;
          days: number;
          reference_id: string | null;
          notes: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          employee_id: string;
          leave_type_id: string;
          transaction_type: LeaveTransactionType;
          days: number;
          reference_id?: string | null;
          notes?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          employee_id?: string;
          leave_type_id?: string;
          transaction_type?: LeaveTransactionType;
          days?: number;
          reference_id?: string | null;
          notes?: string | null;
          created_at?: string;
        };
      };
      system_activity_logs: {
        Row: {
          id: string;
          table_name: string;
          record_id: string;
          action: SystemAuditAction;
          old_data: Json | null;
          new_data: Json | null;
          performed_by_user_id: string | null;
          ip_address: string | null;
          user_agent: string | null;
          performed_at: string;
        };
        Insert: {
          id?: string;
          table_name: string;
          record_id: string;
          action: SystemAuditAction;
          old_data?: Json | null;
          new_data?: Json | null;
          performed_by_user_id?: string | null;
          ip_address?: string | null;
          user_agent?: string | null;
          performed_at?: string;
        };
        Update: {
          id?: string;
          table_name?: string;
          record_id?: string;
          action?: SystemAuditAction;
          old_data?: Json | null;
          new_data?: Json | null;
          performed_by_user_id?: string | null;
          ip_address?: string | null;
          user_agent?: string | null;
          performed_at?: string;
        };
      };
      unrecognized_role_quarantine: {
        Row: {
          id: string;
          employee_id: string;
          unrecognized_role: string;
          quarantined_at: string;
          resolved_by_user_id: string | null;
          resolution_notes: string | null;
        };
        Insert: {
          id?: string;
          employee_id: string;
          unrecognized_role: string;
          quarantined_at?: string;
          resolved_by_user_id?: string | null;
          resolution_notes?: string | null;
        };
        Update: {
          id?: string;
          employee_id?: string;
          unrecognized_role?: string;
          quarantined_at?: string;
          resolved_by_user_id?: string | null;
          resolution_notes?: string | null;
        };
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      get_auth_employee_id: {
        Args: Record<PropertyKey, never>;
        Returns: string | null;
      };
      get_auth_user_role: {
        Args: Record<PropertyKey, never>;
        Returns: UserRole | null;
      };
      is_super_admin: {
        Args: Record<PropertyKey, never>;
        Returns: boolean;
      };
      is_mis_manager: {
        Args: Record<PropertyKey, never>;
        Returns: boolean;
      };
      get_auth_user_project_ids: {
        Args: Record<PropertyKey, never>;
        Returns: string[];
      };
      get_auth_user_district_ids: {
        Args: Record<PropertyKey, never>;
        Returns: string[];
      };
      get_auth_user_block_ids: {
        Args: Record<PropertyKey, never>;
        Returns: string[];
      };
    };
    Enums: {
      user_role: UserRole;
      attendance_type: AttendanceType;
      attendance_status: AttendanceStatus;
      approval_status: ApprovalStatus;
      leave_transaction_type: LeaveTransactionType;
      system_audit_action: SystemAuditAction;
    };
  };
}

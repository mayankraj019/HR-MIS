/**
 * Database schema definitions for Enterprise HR MIS (PostgreSQL 16+ on Supabase)
 * Fully reconciled with Phase 2 Data Foundation Integrity & Audit Hardening Migration.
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
export type WorkLocationType = "OFFICE" | "FIELD";
export type ApprovalStatus = "DRAFT" | "SUBMITTED" | "APPROVED" | "REJECTED" | "CANCELLED";
export type LeaveTransactionType = "ALLOCATION" | "DEBIT" | "CREDIT" | "EXPIRY";
export type SystemAuditAction = "INSERT" | "UPDATE" | "DELETE";

export type TrainingStatus = "SCHEDULED" | "IN_PROGRESS" | "COMPLETED" | "CANCELLED";
export type TrainingNominationStatus = "NOMINATED" | "APPROVED" | "REJECTED" | "ATTENDED" | "WITHDRAWN";
export type TaskPriority = "LOW" | "MEDIUM" | "HIGH" | "URGENT";
export type TaskStatus = "PENDING" | "IN_PROGRESS" | "COMPLETED" | "OVERDUE" | "CANCELLED";
export type CommunityInstitutionType = "SHG" | "FPO" | "VO" | "FARMER_CLUB" | "CLUSTER";
export type DocumentClassificationTier = "TIER_1_PUBLIC" | "TIER_2_INTERNAL" | "TIER_3_CONFIDENTIAL" | "TIER_4_HIGHLY_RESTRICTED";
export type DocumentType =
  | "APPOINTMENT_LETTER"
  | "IDENTITY_PROOF"
  | "ACADEMIC_CREDENTIAL"
  | "CONTRACT"
  | "APPRAISAL_LETTER"
  | "EXIT_CLEARANCE"
  | "DISCIPLINARY"
  | "OTHER";

export type EmploymentType = "REGULAR" | "CONTRACTUAL" | "CONSULTANT" | "INTERN" | "PROBATIONARY";
export type Gender = "MALE" | "FEMALE" | "OTHER" | "PREFER_NOT_TO_SAY";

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
          updated_at: string;
        };
        Insert: {
          id?: string;
          state_name?: string;
          district_name: string;
          district_code: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          state_name?: string;
          district_name?: string;
          district_code?: string;
          created_at?: string;
          updated_at?: string;
        };
      };
      geographic_blocks: {
        Row: {
          id: string;
          district_id: string;
          block_name: string;
          block_code: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          district_id: string;
          block_name: string;
          block_code: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          district_id?: string;
          block_name?: string;
          block_code?: string;
          created_at?: string;
          updated_at?: string;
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
          updated_at: string;
        };
        Insert: {
          id?: string;
          block_id: string;
          village_name: string;
          census_code?: string | null;
          latitude?: number | null;
          longitude?: number | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          block_id?: string;
          village_name?: string;
          census_code?: string | null;
          latitude?: number | null;
          longitude?: number | null;
          created_at?: string;
          updated_at?: string;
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
          created_by: string | null;
          updated_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          project_code: string;
          project_name: string;
          donor_agency: string;
          start_date: string;
          end_date: string;
          status?: string;
          created_by?: string | null;
          updated_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          project_code?: string;
          project_name?: string;
          donor_agency?: string;
          start_date?: string;
          end_date?: string;
          status?: string;
          created_by?: string | null;
          updated_by?: string | null;
          created_at?: string;
          updated_at?: string;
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
          department: string | null;
          joining_date: string | null;
          base_location: string | null;
          emergency_contact_name: string | null;
          emergency_contact_phone: string | null;
          blood_group: string | null;
          primary_role: UserRole;
          reporting_manager_id: string | null;
          home_district_id: string | null;
          home_block_id: string | null;
          employment_type: EmploymentType;
          qualification: string | null;
          personal_email: string | null;
          date_of_birth: string | null;
          gender: Gender | null;
          is_active: boolean;
          created_by: string | null;
          updated_by: string | null;
          deactivated_at: string | null;
          deactivated_by: string | null;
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
          department?: string | null;
          joining_date?: string | null;
          base_location?: string | null;
          emergency_contact_name?: string | null;
          emergency_contact_phone?: string | null;
          blood_group?: string | null;
          primary_role?: UserRole;
          reporting_manager_id?: string | null;
          home_district_id?: string | null;
          home_block_id?: string | null;
          employment_type?: EmploymentType;
          qualification?: string | null;
          personal_email?: string | null;
          date_of_birth?: string | null;
          gender?: Gender | null;
          is_active?: boolean;
          created_by?: string | null;
          updated_by?: string | null;
          deactivated_at?: string | null;
          deactivated_by?: string | null;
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
          department?: string | null;
          joining_date?: string | null;
          base_location?: string | null;
          emergency_contact_name?: string | null;
          emergency_contact_phone?: string | null;
          blood_group?: string | null;
          primary_role?: UserRole;
          reporting_manager_id?: string | null;
          home_district_id?: string | null;
          home_block_id?: string | null;
          employment_type?: EmploymentType;
          qualification?: string | null;
          personal_email?: string | null;
          date_of_birth?: string | null;
          gender?: Gender | null;
          is_active?: boolean;
          created_by?: string | null;
          updated_by?: string | null;
          deactivated_at?: string | null;
          deactivated_by?: string | null;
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
          is_active: boolean;
          assigned_by_id: string | null;
          assigned_at: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          employee_id: string;
          project_id: string;
          role_in_project?: string;
          is_active?: boolean;
          assigned_by_id?: string | null;
          assigned_at?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          employee_id?: string;
          project_id?: string;
          role_in_project?: string;
          is_active?: boolean;
          assigned_by_id?: string | null;
          assigned_at?: string;
          created_at?: string;
          updated_at?: string;
        };
      };
      employee_geography_mappings: {
        Row: {
          id: string;
          employee_id: string;
          district_id: string;
          block_id: string | null;
          is_active: boolean;
          assigned_by_id: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          employee_id: string;
          district_id: string;
          block_id?: string | null;
          is_active?: boolean;
          assigned_by_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          employee_id?: string;
          district_id?: string;
          block_id?: string | null;
          is_active?: boolean;
          assigned_by_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
      };
      attendance_records: {
        Row: {
          id: string;
          employee_id: string;
          attendance_date: string;
          attendance_type: AttendanceType;
          status: AttendanceStatus;
          work_location_type: WorkLocationType;
          is_within_geofence: boolean;
          distance_from_office_meters: number | null;
          check_in_time: string;
          check_out_time: string | null;
          check_out_latitude: number | null;
          check_out_longitude: number | null;
          check_out_accuracy_meters: number | null;
          total_hours: number | null;
          is_regularised: boolean;
          regularised_by_id: string | null;
          regularised_at: string | null;
          regularisation_reason: string | null;
          latitude: number;
          longitude: number;
          accuracy_radius_meters: number;
          is_mock_location: boolean;
          device_id: string;
          network_status_at_capture: string;
          verification_notes: string | null;
          client_mutation_id: string | null;
          server_received_at: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          employee_id: string;
          attendance_date: string;
          attendance_type: AttendanceType;
          status?: AttendanceStatus;
          work_location_type?: WorkLocationType;
          is_within_geofence?: boolean;
          distance_from_office_meters?: number | null;
          check_in_time?: string;
          check_out_time?: string | null;
          check_out_latitude?: number | null;
          check_out_longitude?: number | null;
          check_out_accuracy_meters?: number | null;
          total_hours?: number | null;
          is_regularised?: boolean;
          regularised_by_id?: string | null;
          regularised_at?: string | null;
          regularisation_reason?: string | null;
          latitude: number;
          longitude: number;
          accuracy_radius_meters?: number;
          is_mock_location?: boolean;
          device_id?: string;
          network_status_at_capture?: string;
          verification_notes?: string | null;
          client_mutation_id?: string | null;
          server_received_at?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          employee_id?: string;
          attendance_date?: string;
          attendance_type?: AttendanceType;
          status?: AttendanceStatus;
          work_location_type?: WorkLocationType;
          is_within_geofence?: boolean;
          distance_from_office_meters?: number | null;
          check_in_time?: string;
          check_out_time?: string | null;
          check_out_latitude?: number | null;
          check_out_longitude?: number | null;
          check_out_accuracy_meters?: number | null;
          total_hours?: number | null;
          is_regularised?: boolean;
          regularised_by_id?: string | null;
          regularised_at?: string | null;
          regularisation_reason?: string | null;
          latitude?: number;
          longitude?: number;
          accuracy_radius_meters?: number;
          is_mock_location?: boolean;
          device_id?: string;
          network_status_at_capture?: string;
          verification_notes?: string | null;
          client_mutation_id?: string | null;
          server_received_at?: string;
          created_at?: string;
          updated_at?: string;
        };
      };
      attendance_regularisations: {
        Row: {
          id: string;
          attendance_record_id: string | null;
          employee_id: string;
          attendance_date: string;
          work_location_type: WorkLocationType;
          requested_check_in: string | null;
          requested_check_out: string | null;
          reason: string;
          approval_status: ApprovalStatus;
          approved_by_id: string | null;
          reviewed_at: string | null;
          rejection_reason: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          attendance_record_id?: string | null;
          employee_id: string;
          attendance_date: string;
          work_location_type?: WorkLocationType;
          requested_check_in?: string | null;
          requested_check_out?: string | null;
          reason: string;
          approval_status?: ApprovalStatus;
          approved_by_id?: string | null;
          reviewed_at?: string | null;
          rejection_reason?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          attendance_record_id?: string | null;
          employee_id?: string;
          attendance_date?: string;
          work_location_type?: WorkLocationType;
          requested_check_in?: string | null;
          requested_check_out?: string | null;
          reason?: string;
          approval_status?: ApprovalStatus;
          approved_by_id?: string | null;
          reviewed_at?: string | null;
          rejection_reason?: string | null;
          created_at?: string;
          updated_at?: string;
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
          approval_status: ApprovalStatus;
          reviewed_by_id: string | null;
          reviewed_at: string | null;
          review_remarks: string | null;
          is_archived: boolean;
          archived_at: string | null;
          archived_by_id: string | null;
          created_by: string | null;
          client_mutation_id: string | null;
          server_received_at: string;
          created_at: string;
          updated_at: string;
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
          approval_status?: ApprovalStatus;
          reviewed_by_id?: string | null;
          reviewed_at?: string | null;
          review_remarks?: string | null;
          is_archived?: boolean;
          archived_at?: string | null;
          archived_by_id?: string | null;
          created_by?: string | null;
          client_mutation_id?: string | null;
          server_received_at?: string;
          created_at?: string;
          updated_at?: string;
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
          approval_status?: ApprovalStatus;
          reviewed_by_id?: string | null;
          reviewed_at?: string | null;
          review_remarks?: string | null;
          is_archived?: boolean;
          archived_at?: string | null;
          archived_by_id?: string | null;
          created_by?: string | null;
          client_mutation_id?: string | null;
          server_received_at?: string;
          created_at?: string;
          updated_at?: string;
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
          is_late_submission: boolean;
          approval_status: ApprovalStatus;
          reviewed_by_id: string | null;
          reviewed_at: string | null;
          review_remarks: string | null;
          is_archived: boolean;
          archived_at: string | null;
          archived_by_id: string | null;
          created_by: string | null;
          client_mutation_id: string | null;
          server_received_at: string;
          created_at: string;
          updated_at: string;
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
          is_late_submission?: boolean;
          approval_status?: ApprovalStatus;
          reviewed_by_id?: string | null;
          reviewed_at?: string | null;
          review_remarks?: string | null;
          is_archived?: boolean;
          archived_at?: string | null;
          archived_by_id?: string | null;
          created_by?: string | null;
          client_mutation_id?: string | null;
          server_received_at?: string;
          created_at?: string;
          updated_at?: string;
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
          is_late_submission?: boolean;
          approval_status?: ApprovalStatus;
          reviewed_by_id?: string | null;
          reviewed_at?: string | null;
          review_remarks?: string | null;
          is_archived?: boolean;
          archived_at?: string | null;
          archived_by_id?: string | null;
          created_by?: string | null;
          client_mutation_id?: string | null;
          server_received_at?: string;
          created_at?: string;
          updated_at?: string;
        };
      };
      tour_plans: {
        Row: {
          id: string;
          employee_id: string;
          project_id: string | null;
          purpose: string;
          destination: string;
          start_date: string;
          end_date: string;
          planned_activities: string;
          estimated_budget: number;
          approval_status: ApprovalStatus;
          approved_by_id: string | null;
          reviewed_at: string | null;
          rejection_reason: string | null;
          created_by: string | null;
          client_mutation_id: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          employee_id: string;
          project_id?: string | null;
          purpose: string;
          destination: string;
          start_date: string;
          end_date: string;
          planned_activities: string;
          estimated_budget?: number;
          approval_status?: ApprovalStatus;
          approved_by_id?: string | null;
          reviewed_at?: string | null;
          rejection_reason?: string | null;
          created_by?: string | null;
          client_mutation_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          employee_id?: string;
          project_id?: string | null;
          purpose?: string;
          destination?: string;
          start_date?: string;
          end_date?: string;
          planned_activities?: string;
          estimated_budget?: number;
          approval_status?: ApprovalStatus;
          approved_by_id?: string | null;
          reviewed_at?: string | null;
          rejection_reason?: string | null;
          created_by?: string | null;
          client_mutation_id?: string | null;
          created_at?: string;
          updated_at?: string;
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
          approval_status: ApprovalStatus;
          approved_by_id: string | null;
          reviewed_at: string | null;
          rejection_reason: string | null;
          created_by: string | null;
          latitude: number | null;
          longitude: number | null;
          client_mutation_id: string | null;
          created_at: string;
          updated_at: string;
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
          approval_status?: ApprovalStatus;
          approved_by_id?: string | null;
          reviewed_at?: string | null;
          rejection_reason?: string | null;
          created_by?: string | null;
          latitude?: number | null;
          longitude?: number | null;
          client_mutation_id?: string | null;
          created_at?: string;
          updated_at?: string;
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
          approval_status?: ApprovalStatus;
          approved_by_id?: string | null;
          reviewed_at?: string | null;
          rejection_reason?: string | null;
          created_by?: string | null;
          latitude?: number | null;
          longitude?: number | null;
          client_mutation_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
      };
      leave_types: {
        Row: {
          id: string;
          code: string;
          name: string;
          annual_quota: number;
          carry_forward_allowed: boolean;
          is_active: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          code: string;
          name: string;
          annual_quota?: number;
          carry_forward_allowed?: boolean;
          is_active?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          code?: string;
          name?: string;
          annual_quota?: number;
          carry_forward_allowed?: boolean;
          is_active?: boolean;
          created_at?: string;
          updated_at?: string;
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
          reviewed_at: string | null;
          rejection_reason: string | null;
          created_by: string | null;
          client_mutation_id: string | null;
          created_at: string;
          updated_at: string;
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
          reviewed_at?: string | null;
          rejection_reason?: string | null;
          created_by?: string | null;
          client_mutation_id?: string | null;
          created_at?: string;
          updated_at?: string;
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
          reviewed_at?: string | null;
          rejection_reason?: string | null;
          created_by?: string | null;
          client_mutation_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
      };
      leave_ledger: {
        Row: {
          id: string;
          employee_id: string;
          leave_type_id: string;
          transaction_type: LeaveTransactionType;
          days: number;
          balance_after: number | null;
          reference_id: string | null;
          notes: string | null;
          created_by: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          employee_id: string;
          leave_type_id: string;
          transaction_type: LeaveTransactionType;
          days: number;
          balance_after?: number | null;
          reference_id?: string | null;
          notes?: string | null;
          created_by?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          employee_id?: string;
          leave_type_id?: string;
          transaction_type?: LeaveTransactionType;
          days?: number;
          balance_after?: number | null;
          reference_id?: string | null;
          notes?: string | null;
          created_by?: string | null;
          created_at?: string;
        };
      };
      trainings: {
        Row: {
          id: string;
          title: string;
          description: string | null;
          project_id: string | null;
          organizer: string;
          trainer_name: string | null;
          venue: string;
          start_date: string;
          end_date: string;
          status: TrainingStatus;
          training_category: string | null;
          max_participants: number | null;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          title: string;
          description?: string | null;
          project_id?: string | null;
          organizer: string;
          trainer_name?: string | null;
          venue: string;
          start_date: string;
          end_date: string;
          status?: TrainingStatus;
          training_category?: string | null;
          max_participants?: number | null;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          title?: string;
          description?: string | null;
          project_id?: string | null;
          organizer?: string;
          trainer_name?: string | null;
          venue?: string;
          start_date?: string;
          end_date?: string;
          status?: TrainingStatus;
          training_category?: string | null;
          max_participants?: number | null;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
      };
      training_nominations: {
        Row: {
          id: string;
          training_id: string;
          employee_id: string;
          nominated_by_id: string | null;
          justification: string | null;
          status: TrainingNominationStatus;
          reviewed_by_id: string | null;
          reviewed_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          training_id: string;
          employee_id: string;
          nominated_by_id?: string | null;
          justification?: string | null;
          status?: TrainingNominationStatus;
          reviewed_by_id?: string | null;
          reviewed_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          training_id?: string;
          employee_id?: string;
          nominated_by_id?: string | null;
          justification?: string | null;
          status?: TrainingNominationStatus;
          reviewed_by_id?: string | null;
          reviewed_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
      };
      training_participations: {
        Row: {
          id: string;
          training_id: string;
          employee_id: string;
          attendance_status: "PRESENT" | "ABSENT" | "PARTIAL";
          completion_grade: string | null;
          feedback: string | null;
          certificate_storage_path: string | null;
          verified_by_id: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          training_id: string;
          employee_id: string;
          attendance_status?: "PRESENT" | "ABSENT" | "PARTIAL";
          completion_grade?: string | null;
          feedback?: string | null;
          certificate_storage_path?: string | null;
          verified_by_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          training_id?: string;
          employee_id?: string;
          attendance_status?: "PRESENT" | "ABSENT" | "PARTIAL";
          completion_grade?: string | null;
          feedback?: string | null;
          certificate_storage_path?: string | null;
          verified_by_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
      };
      assigned_tasks: {
        Row: {
          id: string;
          employee_id: string;
          assigned_by_id: string;
          project_id: string | null;
          title: string;
          description: string | null;
          priority: TaskPriority;
          status: TaskStatus;
          due_date: string;
          completed_at: string | null;
          completion_notes: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          employee_id: string;
          assigned_by_id: string;
          project_id?: string | null;
          title: string;
          description?: string | null;
          priority?: TaskPriority;
          status?: TaskStatus;
          due_date: string;
          completed_at?: string | null;
          completion_notes?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          employee_id?: string;
          assigned_by_id?: string;
          project_id?: string | null;
          title?: string;
          description?: string | null;
          priority?: TaskPriority;
          status?: TaskStatus;
          due_date?: string;
          completed_at?: string | null;
          completion_notes?: string | null;
          created_at?: string;
          updated_at?: string;
        };
      };
      community_institutions: {
        Row: {
          id: string;
          project_id: string;
          district_id: string;
          block_id: string | null;
          village_id: string | null;
          institution_type: CommunityInstitutionType;
          institution_name: string;
          registration_code: string;
          formation_date: string | null;
          total_members: number;
          is_active: boolean;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          project_id: string;
          district_id: string;
          block_id?: string | null;
          village_id?: string | null;
          institution_type: CommunityInstitutionType;
          institution_name: string;
          registration_code: string;
          formation_date?: string | null;
          total_members?: number;
          is_active?: boolean;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          project_id?: string;
          district_id?: string;
          block_id?: string | null;
          village_id?: string | null;
          institution_type?: CommunityInstitutionType;
          institution_name?: string;
          registration_code?: string;
          formation_date?: string | null;
          total_members?: number;
          is_active?: boolean;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
      };
      employee_documents: {
        Row: {
          id: string;
          employee_id: string;
          document_type: DocumentType;
          document_title: string;
          file_storage_path: string;
          file_size_bytes: number;
          mime_type: string;
          classification_tier: DocumentClassificationTier;
          uploaded_by_user_id: string;
          is_archived: boolean;
          archived_at: string | null;
          archived_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          employee_id: string;
          document_type: DocumentType;
          document_title: string;
          file_storage_path: string;
          file_size_bytes: number;
          mime_type: string;
          classification_tier?: DocumentClassificationTier;
          uploaded_by_user_id: string;
          is_archived?: boolean;
          archived_at?: string | null;
          archived_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          employee_id?: string;
          document_type?: DocumentType;
          document_title?: string;
          file_storage_path?: string;
          file_size_bytes?: number;
          mime_type?: string;
          classification_tier?: DocumentClassificationTier;
          uploaded_by_user_id?: string;
          is_archived?: boolean;
          archived_at?: string | null;
          archived_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
      };
      system_configurations: {
        Row: {
          id: string;
          config_key: string;
          config_value: Json;
          description: string | null;
          is_sensitive: boolean;
          updated_by_user_id: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          config_key: string;
          config_value: Json;
          description?: string | null;
          is_sensitive?: boolean;
          updated_by_user_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          config_key?: string;
          config_value?: Json;
          description?: string | null;
          is_sensitive?: boolean;
          updated_by_user_id?: string | null;
          created_at?: string;
          updated_at?: string;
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
      training_status: TrainingStatus;
      training_nomination_status: TrainingNominationStatus;
      task_priority: TaskPriority;
      task_status: TaskStatus;
      community_institution_type: CommunityInstitutionType;
      document_classification_tier: DocumentClassificationTier;
      document_type: DocumentType;
      employment_type: EmploymentType;
      gender: Gender;
    };
  };
}

/**
 * Employee Master domain types for BAIF HR MIS (Swayamshree Project 2.0)
 * Reconciled with SRS v1.0, Blueprint, and Phase 5 Specifications.
 */

import { Database, EmploymentType, Gender } from "./database";
import { UserRole } from "./roles";

export type EmployeeRow = Database["public"]["Tables"]["employees"]["Row"];
export type EmployeeInsert = Database["public"]["Tables"]["employees"]["Insert"];
export type EmployeeUpdate = Database["public"]["Tables"]["employees"]["Update"];

export type EmployeeDocumentRow = Database["public"]["Tables"]["employee_documents"]["Row"];
export type EmployeeProjectMappingRow = Database["public"]["Tables"]["employee_project_mappings"]["Row"];
export type EmployeeGeographyMappingRow = Database["public"]["Tables"]["employee_geography_mappings"]["Row"];
export type SystemActivityLogRow = Database["public"]["Tables"]["system_activity_logs"]["Row"];

export interface ReportingManagerSummary {
  id: string;
  employee_code: string;
  full_name: string;
  designation: string;
  official_email: string;
  phone_number: string;
  primary_role: UserRole;
}

export interface GeographicDistrictSummary {
  id: string;
  district_name: string;
  district_code: string;
  state_name: string;
}

export interface GeographicBlockSummary {
  id: string;
  district_id: string;
  block_name: string;
  block_code: string;
}

export interface ProjectSummary {
  id: string;
  project_code: string;
  project_name: string;
  status: string;
}

/**
 * Full hydrated employee profile with associated relations
 */
export interface HydratedEmployeeProfile extends EmployeeRow {
  reporting_manager?: ReportingManagerSummary | null;
  home_district?: GeographicDistrictSummary | null;
  home_block?: GeographicBlockSummary | null;
  project_mappings?: Array<{
    id: string;
    project_id: string;
    role_in_project: string;
    is_active: boolean;
    project?: ProjectSummary | null;
  }>;
  geography_mappings?: Array<{
    id: string;
    district_id: string;
    block_id: string | null;
    is_active: boolean;
    district?: GeographicDistrictSummary | null;
    block?: GeographicBlockSummary | null;
  }>;
  documents?: EmployeeDocumentRow[];
  direct_reports_count?: number;
}

/**
 * Filter and search parameters for Employee List
 */
export interface EmployeeListFilterParams {
  searchQuery?: string;
  roleFilter?: string;
  statusFilter?: "ALL" | "ACTIVE" | "INACTIVE";
  departmentFilter?: string;
  districtFilter?: string;
  employmentTypeFilter?: string;
  projectFilter?: string;
  page?: number;
  pageSize?: number;
  sortBy?: "full_name" | "employee_code" | "joining_date" | "created_at" | "designation";
  sortOrder?: "asc" | "desc";
}

/**
 * Payload for creating a new Employee Master profile
 */
export interface CreateEmployeePayload {
  employee_code: string;
  full_name: string;
  official_email: string;
  phone_number: string;
  designation: string;
  department?: string | null;
  primary_role: UserRole;
  joining_date?: string | null;
  employment_type?: EmploymentType;
  qualification?: string | null;
  reporting_manager_id?: string | null;
  home_district_id?: string | null;
  home_block_id?: string | null;
  base_location?: string | null;
  personal_email?: string | null;
  emergency_contact_name?: string | null;
  emergency_contact_phone?: string | null;
  blood_group?: string | null;
  date_of_birth?: string | null;
  gender?: Gender | null;
  initial_project_id?: string | null;
  link_user_id?: string | null;
}

/**
 * Payload for updating an existing Employee Master profile
 */
export interface UpdateEmployeePayload {
  full_name?: string;
  official_email?: string;
  phone_number?: string;
  designation?: string;
  department?: string | null;
  primary_role?: UserRole;
  joining_date?: string | null;
  employment_type?: EmploymentType;
  qualification?: string | null;
  reporting_manager_id?: string | null;
  home_district_id?: string | null;
  home_block_id?: string | null;
  base_location?: string | null;
  personal_email?: string | null;
  emergency_contact_name?: string | null;
  emergency_contact_phone?: string | null;
  blood_group?: string | null;
  date_of_birth?: string | null;
  gender?: Gender | null;
}

/**
 * PII-Masked view helper for MIS Managers and analytical reporting
 */
export function maskEmployeePII(employee: EmployeeRow): EmployeeRow {
  return {
    ...employee,
    personal_email: employee.personal_email ? "[MASKED FOR ANALYTICS]" : null,
    emergency_contact_name: employee.emergency_contact_name ? "[MASKED]" : null,
    emergency_contact_phone: employee.emergency_contact_phone ? "******" + employee.emergency_contact_phone.slice(-4) : null,
    phone_number: employee.phone_number ? "******" + employee.phone_number.slice(-4) : employee.phone_number,
  };
}

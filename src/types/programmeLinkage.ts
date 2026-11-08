/**
 * Domain types for Programme Linkage, Community Institutions & Beneficiary Mapping
 * Reconciled with Migration 20261108000001_phase11_programme_and_beneficiary_linkage.sql
 *
 * NOTE: Strictly conforms to rural data protection policies.
 * No sensitive personal identifiers (Aadhaar, PAN, Bank Details, Religion, Caste, Health data)
 * are stored or collected.
 */

import { CommunityInstitutionType } from "./database";
import { UserRole } from "./roles";

export type BeneficiaryCategory =
  | "LIVELIHOODS"
  | "AGRICULTURE"
  | "LIVESTOCK"
  | "WATERSHED"
  | "WOMEN_EMPOWERMENT"
  | "SKILL_DEVELOPMENT";

export type BeneficiaryGender = "FEMALE" | "MALE" | "OTHER";

export type ActivityLinkageType = "FIELD_VISIT" | "DAILY_ACTIVITY" | "TRAINING";

export type EngagementType =
  | "DIRECT_INTERACTION"
  | "TRAINING_PARTICIPATION"
  | "FARM_INPUT_DISTRIBUTION"
  | "SHG_MEETING"
  | "ADVISORY_SUPPORT";

export interface BeneficiaryRecord {
  id: string;
  beneficiary_code: string;
  full_name: string;
  project_id: string;
  district_id: string;
  block_id: string;
  village_id: string | null;
  community_institution_id: string | null;
  contact_phone: string | null;
  gender: BeneficiaryGender | null;
  category: BeneficiaryCategory;
  is_active: boolean;
  created_by_id: string | null;
  created_at: string;
  updated_at: string;

  // Joined display attributes
  project_name?: string;
  project_code?: string;
  district_name?: string;
  block_name?: string;
  village_name?: string;
  institution_name?: string;
  institution_type?: CommunityInstitutionType;
}

export interface CommunityInstitutionRecord {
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

  // Joined display attributes
  project_name?: string;
  project_code?: string;
  district_name?: string;
  block_name?: string;
  village_name?: string;
}

export interface ActivityBeneficiaryLinkageRecord {
  id: string;
  activity_type: ActivityLinkageType;
  field_visit_id: string | null;
  daily_activity_id: string | null;
  training_id: string | null;
  beneficiary_id: string;
  engagement_type: EngagementType;
  notes: string | null;
  recorded_by_id: string;
  created_at: string;

  // Joined attributes
  beneficiary_code?: string;
  beneficiary_name?: string;
  category?: BeneficiaryCategory;
  activity_title?: string;
  activity_date?: string;
  recorder_name?: string;
}

export interface EmployeeProjectMappingWithDetails {
  id: string;
  employee_id: string;
  project_id: string;
  role_in_project: string;
  assigned_at: string;

  employee_code?: string;
  employee_name?: string;
  role?: UserRole;
  project_code?: string;
  project_name?: string;
  status?: string;
}

export interface EmployeeGeographyMappingWithDetails {
  id: string;
  employee_id: string;
  district_id: string;
  block_id: string | null;
  created_at: string;

  employee_code?: string;
  employee_name?: string;
  role?: UserRole;
  district_name?: string;
  block_name?: string;
}

export interface ProgrammeLinkageSummaryReport {
  project_id: string;
  project_code: string;
  project_name: string;
  total_assigned_staff: number;
  covered_districts_count: number;
  community_institutions_count: {
    shg: number;
    fpo: number;
    vo: number;
    farmer_club: number;
    cluster: number;
    total: number;
  };
  total_beneficiaries_count: number;
  beneficiaries_by_category: Record<BeneficiaryCategory, number>;
  total_activity_linkages_count: number;
  field_visits_count: number;
  daily_activities_count: number;
  trainings_count: number;
}

/**
 * BAIF Swayamshree Project 2.0 (SSP 2.0) HR MIS
 * Phase 14: HR Compliance Monitoring Types
 */

import { UserRole } from "./roles";

export type SubmissionType =
  | "ATTENDANCE"
  | "DAILY_ACTIVITY"
  | "WORK_PLAN"
  | "TOUR_REPORT"
  | "OTHER";

export type RuleFrequency = "DAILY" | "WEEKLY" | "MONTHLY" | "EVENT_DRIVEN";

export type RuleStatus = "DRAFT" | "APPROVED" | "ACTIVE" | "RETIRED";

export type ComplianceClassification =
  | "COMPLIANT"
  | "MISSING"
  | "INCOMPLETE"
  | "OVERDUE"
  | "EXEMPT"
  | "NOT_APPLICABLE"
  | "PENDING_EVALUATION";

export type ExemptionType =
  | "APPROVED_LEAVE"
  | "OFFICIAL_TOUR"
  | "MEDICAL_EMERGENCY"
  | "ADMINISTRATIVE_EXEMPTION"
  | "OTHER";

export type ExemptionStatus = "ACTIVE" | "REVOKED";

export interface ComplianceRuleRecord {
  id: string;
  rule_code: string;
  title: string;
  description?: string | null;
  submission_type: SubmissionType;
  frequency: RuleFrequency;
  target_role?: UserRole | null;
  target_project_id?: string | null;
  target_district_id?: string | null;
  target_block_id?: string | null;
  deadline_time: string;
  deadline_days_after_period: number;
  grace_period_hours: number;
  status: RuleStatus;
  version: number;
  effective_from: string;
  effective_to?: string | null;
  created_by_id?: string | null;
  approved_by_id?: string | null;
  approved_at?: string | null;
  client_mutation_id?: string | null;
  created_at: string;
  updated_at: string;
  creator?: {
    id: string;
    full_name: string;
    employee_code: string;
  } | null;
  approver?: {
    id: string;
    full_name: string;
    employee_code: string;
  } | null;
}

export interface ComplianceExemptionRecord {
  id: string;
  employee_id: string;
  rule_id?: string | null;
  submission_type: SubmissionType | "ALL";
  start_date: string;
  end_date: string;
  reason: string;
  exemption_type: ExemptionType;
  approved_by_id: string;
  approved_at: string;
  status: ExemptionStatus;
  revoked_by_id?: string | null;
  revoked_at?: string | null;
  client_mutation_id?: string | null;
  created_at: string;
  updated_at: string;
  employee?: {
    id: string;
    full_name: string;
    employee_code: string;
    primary_role?: string;
  } | null;
  approver?: {
    id: string;
    full_name: string;
    employee_code: string;
  } | null;
}

export interface ComplianceEvaluationRecord {
  id: string;
  rule_id: string;
  employee_id: string;
  submission_type: SubmissionType;
  reporting_period_start: string;
  reporting_period_end: string;
  deadline_at: string;
  grace_until: string;
  classification: ComplianceClassification;
  source_record_id?: string | null;
  source_record_table?: string | null;
  explanation_reason: string;
  exemption_id?: string | null;
  evaluated_at: string;
  is_current: boolean;
  client_mutation_id?: string | null;
  created_at: string;
  updated_at: string;
  employee?: {
    id: string;
    full_name: string;
    employee_code: string;
    designation?: string;
    primary_role?: string;
    home_district_id?: string;
    home_block_id?: string;
  } | null;
  rule?: ComplianceRuleRecord | null;
  exemption?: ComplianceExemptionRecord | null;
}

export interface ComplianceSummary {
  totalApplicable: number;
  compliantCount: number;
  missingCount: number;
  incompleteCount: number;
  overdueCount: number;
  exemptCount: number;
  complianceRate: number; // percentage (0 - 100)
}

export interface ComplianceFilters {
  reporting_period_start?: string;
  reporting_period_end?: string;
  submission_type?: SubmissionType;
  classification?: ComplianceClassification;
  employee_id?: string;
  district_id?: string;
  block_id?: string;
  project_id?: string;
}

export interface CreateComplianceRulePayload {
  rule_code: string;
  title: string;
  description?: string;
  submission_type: SubmissionType;
  frequency: RuleFrequency;
  target_role?: UserRole;
  target_project_id?: string;
  target_district_id?: string;
  target_block_id?: string;
  deadline_time?: string;
  deadline_days_after_period?: number;
  grace_period_hours?: number;
  effective_from: string;
  effective_to?: string;
}

export interface CreateExemptionPayload {
  employee_id: string;
  rule_id?: string;
  submission_type: SubmissionType | "ALL";
  start_date: string;
  end_date: string;
  reason: string;
  exemption_type: ExemptionType;
}


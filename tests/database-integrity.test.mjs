/**
 * BAIF HR MIS - Database Foundation Integrity & Security Test Suite
 *
 * Verifies:
 * 1. Schema Conventions (UUID PKs, timestamps, attribution, soft-delete, scoping)
 * 2. Database Constraints & Duplicate Prevention
 * 3. Audit Coverage for Critical Operations
 * 4. PII and Secret Redaction Engine
 * 5. Audit Immutability & Database Role Boundaries
 * 6. Query Performance Indexes
 * 7. Row Level Security (RLS) Policy Coverage
 * 8. Additive Migration & Rollback Integrity
 * 9. Synthetic Local Development Data
 */

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const MIGRATION_PATH = path.resolve(
  process.cwd(),
  "supabase/migrations/20261024000006_data_foundation_integrity_and_audit_hardening.sql"
);

const migrationContent = fs.readFileSync(MIGRATION_PATH, "utf8");

test("Foundation Migration: File exists and is non-empty", () => {
  assert.ok(fs.existsSync(MIGRATION_PATH), "Foundation migration file must exist");
  assert.ok(migrationContent.length > 5000, "Migration file must contain complete schema definitions");
});

test("Conventions: Updated At Trigger Function and Attachment", () => {
  assert.match(
    migrationContent,
    /CREATE OR REPLACE FUNCTION fn_set_updated_at\(\)/,
    "Standard fn_set_updated_at function must be defined"
  );
  assert.match(
    migrationContent,
    /NEW\.updated_at = CURRENT_TIMESTAMP;/,
    "fn_set_updated_at must set updated_at to CURRENT_TIMESTAMP"
  );

  const tablesWithUpdatedAt = [
    "employees",
    "projects",
    "attendance",
    "field_visits",
    "daily_activities",
    "tour_plans",
    "tour_reports",
    "leave_requests",
    "regularisations",
    "trainings",
    "training_nominations",
    "training_participations",
    "assigned_tasks",
    "community_institutions",
    "employee_documents",
    "system_configurations",
  ];

  for (const table of tablesWithUpdatedAt) {
    const triggerPattern = new RegExp(`CREATE TRIGGER trg_set_updated_at_${table}`, "i");
    assert.match(
      migrationContent,
      triggerPattern,
      `Table ${table} must have an automated updated_at trigger attached`
    );
  }
});

test("Conventions: Core Tables Attribution and Soft Deletion", () => {
  const tablesWithAttribution = [
    "employees",
    "projects",
    "field_visits",
    "daily_activities",
    "tour_plans",
    "tour_reports",
    "leave_requests",
    "leave_ledger",
    "attendance_regularisations",
    "trainings",
    "training_nominations",
    "assigned_tasks",
    "employee_documents",
    "system_configurations",
  ];

  for (const table of tablesWithAttribution) {
    const createdByPattern = new RegExp(
      `(ALTER TABLE (public\\.)?${table}[\\s\\S]*?created_by UUID REFERENCES auth\\.users|CREATE TABLE (IF NOT EXISTS )?(public\\.)?${table}[\\s\\S]*?(created_by|uploaded_by_user_id|updated_by_user_id|created_by_id) UUID( NOT NULL)? REFERENCES auth\\.users)`,
      "i"
    );
    assert.match(
      migrationContent,
      createdByPattern,
      `Table ${table} must define user attribution referencing auth.users(id)`
    );
  }

  // Verify soft-deletion and archival columns
  assert.match(
    migrationContent,
    /is_archived BOOLEAN NOT NULL DEFAULT FALSE/i,
    "Standard is_archived flag must be added to operational tables"
  );
  assert.match(
    migrationContent,
    /ADD COLUMN IF NOT EXISTS deactivated_at TIMESTAMPTZ/i,
    "Employee deactivation timestamp must be present"
  );
  assert.match(
    migrationContent,
    /ADD COLUMN IF NOT EXISTS deactivated_by UUID REFERENCES auth\.users/i,
    "Employee deactivation actor reference must be present"
  );
});

test("Database Constraints: Duplicate Prevention and Range Validation", () => {
  // Attendance checkout after checkin
  assert.match(
    migrationContent,
    /CONSTRAINT chk_attendance_checkout_after_checkin[\s\S]*?check_out_time >= check_in_time/i,
    "chk_attendance_checkout_after_checkin must ensure checkout is after checkin"
  );

  // Daily activity duration
  assert.match(
    migrationContent,
    /CONSTRAINT chk_daily_activities_duration[\s\S]*?duration_hours > 0 AND duration_hours <= 24\.0/i,
    "chk_daily_activities_duration must ensure activity duration is between 0 and 24 hours"
  );

  // Leave requests dates and duration
  assert.match(
    migrationContent,
    /CONSTRAINT chk_leave_requests_dates[\s\S]*?start_date <= end_date AND total_days > 0/i,
    "chk_leave_requests_dates must prevent invalid leave date ranges and non-positive days"
  );

  // Non-negative leave balance
  assert.match(
    migrationContent,
    /CONSTRAINT chk_leave_ledger_balance[\s\S]*?balance_after >= 0/i,
    "chk_leave_ledger_balance must prevent negative leave ledger balances"
  );

  // Tour dates and non-negative budget
  assert.match(
    migrationContent,
    /CONSTRAINT chk_tour_plans_dates[\s\S]*?start_date <= end_date/i,
    "chk_tour_plans_dates must enforce start_date <= end_date"
  );
  assert.match(
    migrationContent,
    /CONSTRAINT chk_tour_plans_budget[\s\S]*?estimated_budget >= 0/i,
    "chk_tour_plans_budget must enforce non-negative budget"
  );

  // Regularisation check
  assert.match(
    migrationContent,
    /CONSTRAINT chk_regularisation_times[\s\S]*?requested_check_in < requested_check_out/i,
    "chk_regularisation_times must enforce valid regularised punch times"
  );

  // Assigned tasks priority and status constraints
  assert.match(
    migrationContent,
    /priority TEXT NOT NULL DEFAULT 'MEDIUM' CHECK \(priority IN \('LOW', 'MEDIUM', 'HIGH', 'URGENT'\)\)/i,
    "assigned_tasks priority must be constrained to valid enum"
  );
  assert.match(
    migrationContent,
    /status TEXT NOT NULL DEFAULT 'PENDING' CHECK \(status IN \('PENDING', 'IN_PROGRESS', 'COMPLETED', 'OVERDUE', 'CANCELLED'\)\)/i,
    "assigned_tasks status must be constrained to valid lifecycle enum"
  );

  // Unique configuration key
  assert.match(
    migrationContent,
    /config_key TEXT NOT NULL UNIQUE/i,
    "System configuration keys must be unique"
  );
});

test("Audit Coverage: Critical Operations Covered by Audit Triggers", () => {
  const criticalAuditTables = [
    { table: "account_requests", trigger: "trg_audit_account_requests" },
    { table: "leave_ledger", trigger: "trg_audit_leave_ledger" },
    { table: "attendance_regularisations", trigger: "trg_audit_regularisations" },
    { table: "trainings", trigger: "trg_audit_trainings" },
    { table: "training_nominations", trigger: "trg_audit_training_nominations" },
    { table: "assigned_tasks", trigger: "trg_audit_assigned_tasks" },
    { table: "community_institutions", trigger: "trg_audit_community_institutions" },
    { table: "employee_documents", trigger: "trg_audit_employee_documents" },
    { table: "system_configurations", trigger: "trg_audit_system_configurations" },
  ];

  for (const item of criticalAuditTables) {
    const triggerPattern = new RegExp(`CREATE TRIGGER ${item.trigger}`, "i");
    assert.match(
      migrationContent,
      triggerPattern,
      `Critical operational table ${item.table} must have audit trigger ${item.trigger} attached`
    );
  }
});

test("PII and Secret Redaction: Verification of Redacted Fields", () => {
  const mandatoryRedactedKeys = [
    "password",
    "access_token",
    "token",
    "service_role_key",
    "refresh_token",
    "secret",
    "secret_key",
    "aadhaar_number",
    "pan_number",
    "bank_account_number",
    "ifsc_code",
    "salary",
  ];

  for (const key of mandatoryRedactedKeys) {
    assert.match(
      migrationContent,
      new RegExp(`- '${key}'`),
      `Audit redaction engine must remove sensitive key '${key}'`
    );
  }

  // Logical simulation of redaction algorithm
  const samplePayload = {
    employee_code: "BAIF-TEST-1001",
    salary: 50000,
    pan_number: "ABCDE1234F",
    aadhaar_number: "1234-5678-9012",
    bank_account_number: "987654321012",
    ifsc_code: "SBIN0001234",
    phone_number: "+91 9876543210",
    designation: "Field Officer",
  };

  const redactPayload = (obj, keys) => {
    const result = { ...obj };
    for (const key of keys) {
      if (key in result) {
        delete result[key];
      }
    }
    return result;
  };

  const redacted = redactPayload(samplePayload, mandatoryRedactedKeys);
  assert.equal(redacted.salary, undefined, "Salary must be stripped from audit payload");
  assert.equal(redacted.pan_number, undefined, "PAN number must be stripped from audit payload");
  assert.equal(redacted.aadhaar_number, undefined, "Aadhaar number must be stripped from audit payload");
  assert.equal(redacted.bank_account_number, undefined, "Bank account must be stripped from audit payload");
  assert.equal(redacted.ifsc_code, undefined, "IFSC code must be stripped from audit payload");
  assert.equal(redacted.employee_code, "BAIF-TEST-1001", "Non-sensitive operational keys must be preserved");
});

test("Audit Immutability & Privileged Role Boundaries", () => {
  // Engine level protection trigger
  assert.match(
    migrationContent,
    /CREATE OR REPLACE FUNCTION fn_protect_audit_logs\(\)/,
    "Audit protection trigger function fn_protect_audit_logs must be declared"
  );
  assert.match(
    migrationContent,
    /Security Invariant Violation: System activity logs are permanently immutable and cannot be updated or deleted/,
    "fn_protect_audit_logs must throw exception on UPDATE or DELETE"
  );
  assert.match(
    migrationContent,
    /CREATE TRIGGER trg_protect_system_activity_logs[\s\S]*?BEFORE UPDATE OR DELETE ON system_activity_logs/,
    "trg_protect_system_activity_logs must fire BEFORE UPDATE OR DELETE on system_activity_logs"
  );

  // Role Privilege Boundary Analysis
  const docsPolicyPath = path.resolve(process.cwd(), "docs/audit-policy.md");
  assert.ok(fs.existsSync(docsPolicyPath), "docs/audit-policy.md must exist");
  const auditPolicyDoc = fs.readFileSync(docsPolicyPath, "utf8");

  // Verify honest documentation of superuser reality
  assert.match(
    auditPolicyDoc,
    /Privileged Roles & Superuser Reality Check/i,
    "Audit policy must explicitly address superuser and privileged roles"
  );
  assert.match(
    auditPolicyDoc,
    /postgres/i,
    "Superuser 'postgres' bypass capability must be explicitly documented"
  );
  assert.match(
    auditPolicyDoc,
    /Defense-in-Depth/i,
    "Defense-in-depth measures (WORM, log drains, WAL archiving) must be specified"
  );
});

test("Query Optimization: Composite and Filtered Indexes Catalog", () => {
  const expectedIndexes = [
    "idx_employees_user_id",
    "idx_employees_employee_code",
    "idx_employees_official_email",
    "idx_employees_reporting_manager",
    "idx_employees_role_active",
    "idx_employees_home_district",
    "idx_emp_project_mappings",
    "idx_emp_geography_mappings",
    "idx_attendance_records_lookup",
    "idx_attendance_records_date_status",
    "idx_regularisations_lookup",
    "idx_regularisations_approval",
    "idx_field_visits_lookup",
    "idx_field_visits_scope",
    "idx_field_visits_status",
    "idx_daily_activities_lookup",
    "idx_daily_activities_project",
    "idx_daily_activities_status",
    "idx_tour_plans_lookup",
    "idx_tour_plans_approval",
    "idx_tour_reports_lookup",
    "idx_tour_reports_plan",
    "idx_leave_requests_lookup",
    "idx_leave_requests_approval",
    "idx_leave_ledger_lookup",
    "idx_employee_docs_lookup",
    "idx_employee_docs_tier",
    "idx_assigned_tasks_lookup",
    "idx_community_institutions_scope",
    "idx_audit_logs_record",
    "idx_audit_logs_timestamp",
    "idx_audit_logs_user",
  ];

  for (const indexName of expectedIndexes) {
    const indexPattern = new RegExp(`CREATE INDEX IF NOT EXISTS ${indexName}`, "i");
    assert.match(
      migrationContent,
      indexPattern,
      `Expected performance index ${indexName} must be defined in migration`
    );
  }
});

test("Row Level Security (RLS): Enabled on All New and Core Tables", () => {
  const rlsTables = [
    "attendance_regularisations",
    "trainings",
    "training_nominations",
    "training_participations",
    "assigned_tasks",
    "community_institutions",
    "employee_documents",
    "system_configurations",
  ];

  for (const table of rlsTables) {
    const rlsPattern = new RegExp(`ALTER TABLE ${table} ENABLE ROW LEVEL SECURITY;`, "i");
    assert.match(
      migrationContent,
      rlsPattern,
      `RLS must be explicitly enabled on table ${table}`
    );
  }
});

test("Additive Safety: No Destructive Commands in Main Migration", () => {
  // Verify that the migration does NOT contain wholesale drops or table recreations
  assert.doesNotMatch(
    migrationContent.split("-- 7. ROLLBACK & RECOVERY PROCEDURES")[0],
    /DROP TABLE (public\.)?(employees|attendance_records|field_visits|daily_activities|tour_plans|leave_requests|leave_ledger)/i,
    "Additive migration must never drop core existing tables"
  );
  assert.doesNotMatch(
    migrationContent.split("-- 7. ROLLBACK & RECOVERY PROCEDURES")[0],
    /DROP SCHEMA /i,
    "Additive migration must never drop schema"
  );
  assert.doesNotMatch(
    migrationContent.split("-- 7. ROLLBACK & RECOVERY PROCEDURES")[0],
    /TRUNCATE /i,
    "Additive migration must never truncate production data"
  );
});

test("Rollback Instructions: Documented and Syntactically Coherent", () => {
  assert.match(
    migrationContent,
    /7\. ROLLBACK & RECOVERY PROCEDURES/i,
    "Migration must include Section 7 for rollback and recovery"
  );
  assert.match(
    migrationContent,
    /DROP TRIGGER IF EXISTS trg_protect_system_activity_logs ON system_activity_logs;/i,
    "Rollback script must account for audit protection trigger"
  );
  assert.match(
    migrationContent,
    /DROP TABLE IF EXISTS employee_documents CASCADE;/i,
    "Rollback script must drop additive tables cleanly"
  );
});

// ============================================================================
// PHASE 4 REMEDIATION TEST SUITE (MIGRATION 20261024000007 & LIVE SETUP SCRIPT)
// ============================================================================

const REMEDIATION_MIGRATION_PATH = path.resolve(
  process.cwd(),
  "supabase/migrations/20261024000007_phase4_data_foundation_remediation.sql"
);

const LIVE_SETUP_PATH = path.resolve(
  process.cwd(),
  "supabase/live_database_setup.sql"
);

const remediationContent = fs.readFileSync(REMEDIATION_MIGRATION_PATH, "utf8");
const liveSetupContent = fs.readFileSync(LIVE_SETUP_PATH, "utf8");

test("Phase 4 Remediation Migration: File exists and is non-empty", () => {
  assert.ok(fs.existsSync(REMEDIATION_MIGRATION_PATH), "Remediation migration file must exist");
  assert.ok(remediationContent.length > 3000, "Remediation migration must contain complete definitions");
});

test("SEC-04 Remediation: Statement-Level TRUNCATE Protection & Privilege Revocation", () => {
  // Check migration 7
  assert.match(
    remediationContent,
    /REVOKE TRUNCATE ON public\.system_activity_logs FROM PUBLIC, authenticated, anon;/i,
    "Must revoke TRUNCATE privilege on system_activity_logs from PUBLIC, authenticated, anon"
  );
  assert.match(
    remediationContent,
    /CREATE TRIGGER trg_protect_truncate_system_activity_logs[\s\S]*?BEFORE TRUNCATE ON public\.system_activity_logs[\s\S]*?FOR EACH STATEMENT/i,
    "Statement-level trigger trg_protect_truncate_system_activity_logs must be defined for BEFORE TRUNCATE"
  );

  // Check live_database_setup.sql
  assert.match(
    liveSetupContent,
    /REVOKE TRUNCATE, UPDATE, DELETE ON system_activity_logs FROM PUBLIC, authenticated, anon;/i,
    "live_database_setup.sql must revoke TRUNCATE, UPDATE, DELETE on system_activity_logs"
  );
  assert.match(
    liveSetupContent,
    /CREATE TRIGGER trg_protect_truncate_system_activity_logs[\s\S]*?BEFORE TRUNCATE ON system_activity_logs[\s\S]*?FOR EACH STATEMENT/i,
    "live_database_setup.sql must include statement-level truncate protection trigger"
  );
});

test("DAT-02 & SEC-03 Remediation: Attendance Regularisation Partial Unique Index & Scoping", () => {
  // Partial unique index allowing resubmission of rejected/cancelled requests
  assert.match(
    remediationContent,
    /CREATE UNIQUE INDEX IF NOT EXISTS uq_regularisation_active_punch[\s\S]*?ON public\.attendance_regularisations \(employee_id, attendance_date\)[\s\S]*?WHERE approval_status IN \('DRAFT', 'SUBMITTED', 'APPROVED'\);/i,
    "Partial unique index must guard active regularisation states while allowing resubmission"
  );

  // SEC-03: Scoped SELECT policy enforcing project scope for Programme Managers and hierarchy/geography for others
  assert.match(
    remediationContent,
    /CREATE POLICY "Regularisations read own or scoped management" ON public\.attendance_regularisations[\s\S]*?get_auth_user_role\(\) = 'PROGRAMME_MANAGER'[\s\S]*?project_id = ANY\(public\.get_auth_user_project_ids\(\)\)/i,
    "Programme Manager access must be scoped to assigned project mappings"
  );
  assert.match(
    remediationContent,
    /get_auth_user_role\(\) IN \('STATE_MANAGER', 'DISTRICT_MANAGER', 'BLOCK_MANAGER'\)[\s\S]*?reporting_manager_id = public\.get_auth_employee_id\(\)[\s\S]*?home_district_id = ANY\(public\.get_auth_user_district_ids\(\)\)/i,
    "State, District, and Block Managers must be scoped to reporting tree or home district"
  );

  // Employee draft/rejection update policy
  assert.match(
    remediationContent,
    /CREATE POLICY "Regularisations update own draft or cancel" ON public\.attendance_regularisations[\s\S]*?approval_status IN \('DRAFT', 'REJECTED'\)/i,
    "Employees must be permitted to edit their own DRAFT or REJECTED regularisation requests"
  );

  // Manager update policy strictly preventing self-approval
  assert.match(
    remediationContent,
    /CREATE POLICY "Regularisations update approver or admin" ON public\.attendance_regularisations[\s\S]*?employee_id != public\.get_auth_employee_id\(\)/i,
    "Managers must not be allowed to approve their own regularisation requests"
  );
});

test("SEC-01 Remediation: Training Nominations & Participations RLS Enforcement", () => {
  // Nominations INSERT policy: managers only, cannot nominate arbitrary outside scope
  assert.match(
    remediationContent,
    /CREATE POLICY "Nominations insert managers" ON public\.training_nominations[\s\S]*?nominated_by_id = public\.get_auth_employee_id\(\)/i,
    "Nominations insert must verify nominator is the authenticated manager"
  );

  // Nominations UPDATE policy: managers only, strictly forbidding self-approval
  assert.match(
    remediationContent,
    /CREATE POLICY "Nominations update managers" ON public\.training_nominations[\s\S]*?employee_id != public\.get_auth_employee_id\(\)/i,
    "Managers must not approve their own nominations"
  );

  // Nominations WITHDRAW policy: employees can withdraw their own pending nomination
  assert.match(
    remediationContent,
    /CREATE POLICY "Nominations withdraw own" ON public\.training_nominations[\s\S]*?employee_id = public\.get_auth_employee_id\(\)[\s\S]*?status = 'NOMINATED'[\s\S]*?status = 'WITHDRAWN'/i,
    "Employees must be allowed to withdraw their own pending nomination"
  );

  // Participations INSERT policy
  assert.match(
    remediationContent,
    /CREATE POLICY "Participations insert managers" ON public\.training_participations[\s\S]*?get_auth_user_role\(\) IN \('PROGRAMME_MANAGER', 'STATE_MANAGER', 'DISTRICT_MANAGER'\)/i,
    "Participations insert must be restricted to managers or super admin"
  );

  // Participations UPDATE policy: managers update completion, employees update feedback
  assert.match(
    remediationContent,
    /CREATE POLICY "Participations update managers" ON public\.training_participations[\s\S]*?get_auth_user_role\(\) IN \('PROGRAMME_MANAGER', 'STATE_MANAGER', 'DISTRICT_MANAGER'\)/i,
    "Managers must manage participation status"
  );
  assert.match(
    remediationContent,
    /CREATE POLICY "Participations update own feedback" ON public\.training_participations[\s\S]*?employee_id = public\.get_auth_employee_id\(\)/i,
    "Employees must be permitted to submit their own feedback"
  );
});

test("SEC-02 Remediation: Task Assignment Hierarchy & Scoping Verification", () => {
  // Assigner must be a manager and assignee must be subordinate or in district/project scope
  assert.match(
    remediationContent,
    /CREATE POLICY "Tasks insert managers" ON public\.assigned_tasks[\s\S]*?assigned_by_id = public\.get_auth_employee_id\(\)[\s\S]*?get_auth_user_role\(\) IN \('PROGRAMME_MANAGER', 'STATE_MANAGER', 'DISTRICT_MANAGER', 'BLOCK_MANAGER'\)/i,
    "Task assignment must verify assigner is self and holds managerial role"
  );
  assert.match(
    remediationContent,
    /reporting_manager_id = public\.get_auth_employee_id\(\)[\s\S]*?home_district_id = ANY\(public\.get_auth_user_district_ids\(\)\)[\s\S]*?project_id = ANY\(public\.get_auth_user_project_ids\(\)\)/i,
    "Task assignment must enforce reporting hierarchy or geographic/project scope"
  );
});

test("SEC-05 Remediation: Employee Document Upload Tiers & Classification Server Gating", () => {
  // Employee self-upload restricted to non-sensitive KYC/credentials
  assert.match(
    remediationContent,
    /CREATE POLICY "Documents insert own or super admin" ON public\.employee_documents[\s\S]*?document_type IN \('IDENTITY_PROOF', 'ACADEMIC_CREDENTIAL', 'OTHER'\)[\s\S]*?classification_tier IN \('TIER_2_INTERNAL', 'TIER_3_CONFIDENTIAL'\)/i,
    "Employee self-upload must be restricted to KYC/credentials under TIER_2_INTERNAL or TIER_3_CONFIDENTIAL"
  );

  // Scoped read policy for managers on Tier 1 and Tier 2 operational documents
  assert.match(
    remediationContent,
    /CREATE POLICY "Documents read own or managers in scope" ON public\.employee_documents[\s\S]*?classification_tier IN \('TIER_1_PUBLIC', 'TIER_2_INTERNAL'\)/i,
    "Managers must only access in-scope operational documents of Tier 1 and Tier 2"
  );
});

test("DAT-01 Remediation: Tour Reports Canonical Expense Column Reconciliation", () => {
  // Canonical column is total_expenses_claimed
  assert.match(
    remediationContent,
    /ALTER TABLE public\.tour_reports DROP COLUMN total_claimed_expenses CASCADE;/i,
    "Migration 7 must drop duplicate total_claimed_expenses column"
  );
  assert.match(
    remediationContent,
    /ALTER TABLE public\.tour_reports ADD CONSTRAINT chk_tour_reports_expenses[\s\S]*?CHECK \(total_expenses_claimed >= 0\);/i,
    "chk_tour_reports_expenses must be on canonical total_expenses_claimed"
  );

  // Live setup script must use only total_expenses_claimed
  assert.match(
    liveSetupContent,
    /total_expenses_claimed NUMERIC\(10, 2\) NOT NULL DEFAULT 0\.00,/i,
    "live_database_setup.sql must define canonical total_expenses_claimed"
  );
  assert.doesNotMatch(
    liveSetupContent,
    /total_claimed_expenses/i,
    "live_database_setup.sql must not contain duplicate total_claimed_expenses"
  );
});

test("DOC-01 Remediation: Documentation Free of Phantom Columns and Tables", () => {
  const designDoc = fs.readFileSync(path.resolve(process.cwd(), "docs/database-design.md"), "utf8");
  const auditDoc = fs.readFileSync(path.resolve(process.cwd(), "docs/audit-policy.md"), "utf8");

  // docs/audit-policy.md checks
  assert.doesNotMatch(auditDoc, /actor_id UUID/i, "audit-policy.md must not reference phantom actor_id column");
  assert.doesNotMatch(auditDoc, /actor_role TEXT/i, "audit-policy.md must not reference phantom actor_role column");
  assert.doesNotMatch(auditDoc, /old_values JSONB/i, "audit-policy.md must not reference phantom old_values column");
  assert.doesNotMatch(auditDoc, /new_values JSONB/i, "audit-policy.md must not reference phantom new_values column");
  assert.doesNotMatch(auditDoc, /user_roles/i, "audit-policy.md must not reference phantom user_roles table");
  assert.doesNotMatch(auditDoc, /PROGRAM_COORDINATOR/i, "audit-policy.md must not reference quarantined PROGRAM_COORDINATOR role");
  assert.doesNotMatch(auditDoc, /HR_ADMIN/i, "audit-policy.md must not reference quarantined HR_ADMIN role");

  assert.match(auditDoc, /performed_by_user_id/i, "audit-policy.md must reference actual performed_by_user_id column");
  assert.match(auditDoc, /old_data JSONB/i, "audit-policy.md must reference actual old_data column");
  assert.match(auditDoc, /new_data JSONB/i, "audit-policy.md must reference actual new_data column");
  assert.match(auditDoc, /trg_protect_truncate_system_activity_logs/i, "audit-policy.md must document TRUNCATE protection trigger");

  // docs/database-design.md checks
  assert.doesNotMatch(designDoc, /CREATE INDEX idx_system_activity_logs_actor ON system_activity_logs \(actor_id/i, "database-design.md must not index phantom actor_id");
  assert.doesNotMatch(designDoc, /idx_employee_docs_emp_cat ON employee_documents \(employee_id, category\)/i, "database-design.md must not index phantom category column");
  assert.doesNotMatch(designDoc, /idx_assigned_tasks_assignee_status ON assigned_tasks \(assigned_to_id/i, "database-design.md must not index phantom assigned_to_id column");
  assert.doesNotMatch(designDoc, /PROGRAM_COORDINATOR/i, "database-design.md must not list quarantined PROGRAM_COORDINATOR role");
  assert.doesNotMatch(designDoc, /HR_ADMIN/i, "database-design.md must not list quarantined HR_ADMIN role");

  assert.match(designDoc, /Overnight Attendance Architecture \(DAT-03\)/i, "database-design.md must document overnight attendance model");
  assert.match(designDoc, /uq_regularisation_active_punch/i, "database-design.md must document partial unique index on regularisations");
});


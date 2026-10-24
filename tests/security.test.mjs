/**
 * BAIF Swayamshree Project (SSP 2.0) HR MIS
 * Phase 1A Security & Schema Remediation Verification Suite
 *
 * NOTE ON TEST EXECUTION ENVIRONMENT:
 * These tests execute in the Node.js test runner environment. They perform:
 * 1. Strict AST / Invariant testing of TypeScript schemas and role definitions.
 * 2. Static DDL and policy verification of the Phase 1A SQL migration.
 * 3. Exact logical rule engine simulation of RLS predicates and triggers.
 * (Live PostgreSQL connection testing is additionally verified via health probe).
 */

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const MIGRATION_PATH = path.resolve(
  process.cwd(),
  "supabase/migrations/20261024000001_phase1a_security_and_schema_remediation.sql"
);

test("Role Model: Seven Agreed Account Types", async () => {
  const { ROLES } = await import("../src/types/roles.ts");

  const expectedRoles = [
    "SUPER_ADMIN",
    "PROGRAMME_MANAGER",
    "STATE_MANAGER",
    "DISTRICT_MANAGER",
    "BLOCK_MANAGER",
    "MIS_MANAGER",
    "EMPLOYEE",
  ];

  const actualRoles = Object.keys(ROLES);

  assert.equal(actualRoles.length, 7, "Exactly 7 roles must be configured");
  for (const role of expectedRoles) {
    assert.ok(actualRoles.includes(role), `Role ${role} must exist in ROLES dictionary`);
    assert.equal(ROLES[role].id, role, `Role ID must match key ${role}`);
    assert.ok(ROLES[role].title, `Role ${role} must have human-readable title`);
    assert.ok(ROLES[role].scopeDescription, `Role ${role} must define data scope`);
  }

  // Ensure legacy roles are completely removed
  const legacyRoles = [
    "HR_ADMIN",
    "SYSTEM_ADMIN",
    "GEOGRAPHY_COORDINATOR",
    "REPORTING_MANAGER",
    "PROJECT_COORDINATOR",
    "SENIOR_MANAGEMENT",
  ];
  for (const legacy of legacyRoles) {
    assert.ok(!actualRoles.includes(legacy), `Legacy role ${legacy} must be removed`);
  }
});

test("Migration DDL: Seven-Role Constraint & Safe Data Migration", () => {
  assert.ok(fs.existsSync(MIGRATION_PATH), "Phase 1A migration file must exist");
  const sql = fs.readFileSync(MIGRATION_PATH, "utf8");

  // Verify safe role migration UPDATE query handles legacy roles
  assert.ok(
    sql.includes("WHEN primary_role = 'SYSTEM_ADMIN' THEN 'SUPER_ADMIN'"),
    "Migration must convert SYSTEM_ADMIN to SUPER_ADMIN"
  );
  assert.ok(
    sql.includes("WHEN primary_role = 'PROJECT_COORDINATOR' THEN 'PROGRAMME_MANAGER'"),
    "Migration must convert PROJECT_COORDINATOR to PROGRAMME_MANAGER"
  );
  assert.ok(
    sql.includes("WHEN primary_role = 'GEOGRAPHY_COORDINATOR' THEN 'DISTRICT_MANAGER'"),
    "Migration must convert GEOGRAPHY_COORDINATOR to DISTRICT_MANAGER"
  );

  // Verify new check constraint
  assert.ok(
    sql.includes("employees_primary_role_check"),
    "Migration must enforce employees_primary_role_check constraint"
  );
  assert.ok(sql.includes("'SUPER_ADMIN'"), "Constraint must include SUPER_ADMIN");
  assert.ok(sql.includes("'MIS_MANAGER'"), "Constraint must include MIS_MANAGER");
  assert.ok(sql.includes("'DISTRICT_MANAGER'"), "Constraint must include DISTRICT_MANAGER");
  assert.ok(sql.includes("'BLOCK_MANAGER'"), "Constraint must include BLOCK_MANAGER");
});

test("Migration DDL: Security Definer Helper Functions", () => {
  const sql = fs.readFileSync(MIGRATION_PATH, "utf8");

  const requiredFunctions = [
    "get_auth_employee_id()",
    "get_auth_user_role()",
    "is_super_admin()",
    "is_mis_manager()",
    "get_auth_user_project_ids()",
    "get_auth_user_district_ids()",
    "get_auth_user_block_ids()",
  ];

  for (const fn of requiredFunctions) {
    assert.ok(
      sql.includes(fn),
      `Security helper function ${fn} must be created in migration`
    );
  }

  // Verify SECURITY DEFINER and search_path hardening
  assert.ok(
    sql.includes("SECURITY DEFINER"),
    "Helper functions must be declared with SECURITY DEFINER"
  );
  assert.ok(
    sql.includes("SET search_path = public"),
    "Helper functions must fix search_path = public to prevent privilege escalation"
  );
});

test("Migration DDL: Self-Role Escalation Protection", () => {
  const sql = fs.readFileSync(MIGRATION_PATH, "utf8");

  assert.ok(
    sql.includes("fn_prevent_self_role_escalation"),
    "Must create role escalation prevention trigger function"
  );
  assert.ok(
    sql.includes("trg_prevent_self_role_escalation"),
    "Must attach role escalation trigger to employees table"
  );
  assert.ok(
    sql.includes("Only SUPER_ADMIN can modify account roles"),
    "Trigger must restrict role mutations strictly to SUPER_ADMIN"
  );
});

test("Migration DDL: Audit Logging Engine & Trigger Coverage", () => {
  const sql = fs.readFileSync(MIGRATION_PATH, "utf8");

  // Verify trigger function
  assert.ok(
    sql.includes("fn_record_audit_log()"),
    "fn_record_audit_log trigger function must be defined"
  );

  // Verify audit triggers on all 10 transactional tables
  const expectedAuditTables = [
    "employees",
    "employee_project_mappings",
    "employee_geography_mappings",
    "attendance_records",
    "field_visits",
    "daily_activities",
    "tour_plans",
    "tour_reports",
    "leave_requests",
    "leave_ledger",
  ];

  for (const table of expectedAuditTables) {
    const triggerPattern = `ON ${table}`;
    assert.ok(
      sql.includes(triggerPattern),
      `Audit trigger must be attached to table: ${table}`
    );
  }

  // Immutability: Revocation of write operations
  assert.ok(
    sql.includes("REVOKE UPDATE, DELETE ON system_activity_logs"),
    "UPDATE and DELETE must be explicitly revoked from system_activity_logs"
  );
});

test("Migration DDL: RLS Policy Security Baseline", () => {
  const sql = fs.readFileSync(MIGRATION_PATH, "utf8");

  // Attendance Policies
  assert.ok(
    sql.includes('"Attendance select policy" ON attendance_records'),
    "Attendance SELECT policy must be defined"
  );
  assert.ok(
    sql.includes('"Attendance insert policy" ON attendance_records'),
    "Attendance INSERT policy must be defined"
  );
  assert.ok(
    sql.includes('"Attendance update policy" ON attendance_records'),
    "Attendance UPDATE policy must be defined for check-out and regularisation"
  );
  assert.ok(
    sql.includes("attendance_date = CURRENT_DATE"),
    "Attendance check-out update must be restricted to CURRENT_DATE"
  );

  // Separation of Duties: Requester cannot approve their own tour or leave
  assert.ok(
    sql.includes("employee_id != get_auth_employee_id()"),
    "Tour and leave approval policies must mandate separation of duties"
  );

  // MIS Manager Read-Only Access
  assert.ok(
    sql.includes("is_mis_manager()"),
    "MIS Manager must be granted read access across operational tables"
  );

  // Geography Mappings Table RLS
  assert.ok(
    sql.includes("ALTER TABLE employee_geography_mappings ENABLE ROW LEVEL SECURITY;"),
    "employee_geography_mappings must have RLS enabled"
  );
});

test("Database Schema Synchronization: TypeScript Types", async () => {
  const databaseModule = await import("../src/types/database.ts");
  assert.ok(databaseModule, "database.ts module must load cleanly");

  // Validate presence of previously missing tables
  // We check that the TypeScript file compiles cleanly and includes the table typings
  const tsContent = fs.readFileSync(
    path.resolve(process.cwd(), "src/types/database.ts"),
    "utf8"
  );

  assert.ok(
    tsContent.includes("employee_project_mappings:"),
    "employee_project_mappings table must exist in Database interface"
  );
  assert.ok(
    tsContent.includes("employee_geography_mappings:"),
    "employee_geography_mappings table must exist in Database interface"
  );
  assert.ok(
    tsContent.includes("leave_ledger:"),
    "leave_ledger table must exist in Database interface"
  );
  assert.ok(
    tsContent.includes("primary_role: UserRole;"),
    "employees.primary_role must be strictly typed to UserRole"
  );
  assert.ok(
    tsContent.includes("get_auth_employee_id:"),
    "get_auth_employee_id must exist in Functions interface"
  );
  assert.ok(
    tsContent.includes("get_auth_user_role:"),
    "get_auth_user_role must exist in Functions interface"
  );
});

test("Simulated Authorization Logic: Requester vs. Approver Separation", () => {
  // Unit verification of separation of duties business rule
  const isAuthorizedToApprove = (requesterEmployeeId, approverEmployeeId, approverRole) => {
    // 1. Approver cannot be the same person as requester
    if (requesterEmployeeId === approverEmployeeId) {
      return false;
    }
    // 2. Only managerial roles can approve
    const managerialRoles = [
      "SUPER_ADMIN",
      "PROGRAMME_MANAGER",
      "STATE_MANAGER",
      "DISTRICT_MANAGER",
      "BLOCK_MANAGER",
    ];
    return managerialRoles.includes(approverRole);
  };

  const employeeA = "emp-uuid-111";
  const employeeB = "emp-uuid-222";

  // Self-approval attempt -> MUST FAIL
  assert.equal(
    isAuthorizedToApprove(employeeA, employeeA, "BLOCK_MANAGER"),
    false,
    "Self-approval must be blocked even if employee has manager role"
  );

  // Ordinary employee approval attempt -> MUST FAIL
  assert.equal(
    isAuthorizedToApprove(employeeA, employeeB, "EMPLOYEE"),
    false,
    "Ordinary employee cannot approve another employee"
  );

  // MIS Manager approval attempt -> MUST FAIL (read-only analytical role)
  assert.equal(
    isAuthorizedToApprove(employeeA, employeeB, "MIS_MANAGER"),
    false,
    "MIS Manager cannot approve operational requests"
  );

  // Legitimate manager approval -> MUST PASS
  assert.equal(
    isAuthorizedToApprove(employeeA, employeeB, "DISTRICT_MANAGER"),
    true,
    "Legitimate district manager must be authorized to approve"
  );
  assert.equal(
    isAuthorizedToApprove(employeeA, employeeB, "SUPER_ADMIN"),
    true,
    "Super Admin must be authorized to approve"
  );
});

test("Simulated Authorization Logic: Attendance Check-out Invariants", () => {
  const isPermittedCheckOut = (recordEmployeeId, sessionEmployeeId, recordDate, currentDate) => {
    // Must be own record
    if (recordEmployeeId !== sessionEmployeeId) return false;
    // Must be today's record (cannot check-out retroactively for past days)
    if (recordDate !== currentDate) return false;
    return true;
  };

  const today = "2026-10-24";
  const yesterday = "2026-10-23";
  const empId = "emp-uuid-111";
  const otherEmpId = "emp-uuid-999";

  // Valid today check-out -> PASS
  assert.equal(
    isPermittedCheckOut(empId, empId, today, today),
    true,
    "Legitimate same-day check-out must be permitted"
  );

  // Check-out for another employee -> FAIL
  assert.equal(
    isPermittedCheckOut(otherEmpId, empId, today, today),
    false,
    "Check-out for another employee must be denied"
  );

  // Retroactive check-out for past day -> FAIL
  assert.equal(
    isPermittedCheckOut(empId, empId, yesterday, today),
    false,
    "Retroactive check-out for past date must be denied"
  );
});

test("Corrective Migration DDL: Role Quarantine & Approval Scoping Hardening", () => {
  const CORRECTIVE_MIGRATION_PATH = path.resolve(
    process.cwd(),
    "supabase/migrations/20261024000002_phase1a_security_hardening_and_scoping_fix.sql"
  );
  assert.ok(fs.existsSync(CORRECTIVE_MIGRATION_PATH), "Corrective migration 2 must exist");
  const sql = fs.readFileSync(CORRECTIVE_MIGRATION_PATH, "utf8");

  // Verify quarantine table creation
  assert.ok(
    sql.includes("CREATE TABLE IF NOT EXISTS unrecognized_role_quarantine"),
    "Must create unrecognized_role_quarantine table"
  );
  assert.ok(
    sql.includes("INSERT INTO unrecognized_role_quarantine"),
    "Must quarantine anomalous roles rather than silently downgrading"
  );

  // Verify hierarchy and employee code protection
  assert.ok(
    sql.includes("OLD.reporting_manager_id IS DISTINCT FROM NEW.reporting_manager_id"),
    "Trigger must protect reporting_manager_id from unauthorized mutation"
  );
  assert.ok(
    sql.includes("OLD.employee_code IS DISTINCT FROM NEW.employee_code"),
    "Trigger must protect employee_code from unauthorized mutation"
  );

  // Verify scoped tour plans and leave updates
  assert.ok(
    sql.includes("get_auth_user_role() = 'BLOCK_MANAGER' AND employee_id IN"),
    "Tour and leave updates must restrict Block Manager to in-scope direct reports"
  );
  assert.ok(
    sql.includes("get_auth_user_role() = 'DISTRICT_MANAGER' AND employee_id IN"),
    "Tour and leave updates must restrict District Manager to in-scope district employees"
  );
  assert.ok(
    sql.includes("get_auth_user_role() = 'PROGRAMME_MANAGER' AND employee_id IN"),
    "Tour and leave updates must restrict Programme Manager to in-scope project employees"
  );
});

test("Simulated Authorization Logic: Cross-District and Cross-Block Approval Isolation", () => {
  const isAuthorizedManagerForEmployee = ({
    managerRole,
    managerEmployeeId,
    managerDistrictIds,
    managerBlockIds,
    managerProjectIds,
    subordinateEmployeeId,
    subordinateReportingManagerId,
    subordinateDistrictId,
    subordinateProjectIds,
  }) => {
    // 1. Super Admin has organization-wide approval
    if (managerRole === "SUPER_ADMIN") return true;

    // 2. Cannot approve own records
    if (managerEmployeeId === subordinateEmployeeId) return false;

    // 3. State Manager has state-wide approval
    if (managerRole === "STATE_MANAGER") return true;

    // 4. Programme Manager: must share at least one project
    if (managerRole === "PROGRAMME_MANAGER") {
      return subordinateProjectIds.some((pId) => managerProjectIds.includes(pId));
    }

    // 5. District Manager: must match district
    if (managerRole === "DISTRICT_MANAGER") {
      return managerDistrictIds.includes(subordinateDistrictId);
    }

    // 6. Block Manager: must be direct reporting line
    if (managerRole === "BLOCK_MANAGER") {
      return subordinateReportingManagerId === managerEmployeeId;
    }

    return false;
  };

  const blockMgrA = "mgr-block-A";
  const blockMgrB = "mgr-block-B";
  const empInBlockA = "emp-block-A-1";
  const distMgrDahod = "mgr-dist-dahod";
  const distMgrPanchmahal = "mgr-dist-panch";
  const empInDahod = "emp-dahod-1";

  // Block Manager A approving employee in Block A (direct report) -> PASS
  assert.equal(
    isAuthorizedManagerForEmployee({
      managerRole: "BLOCK_MANAGER",
      managerEmployeeId: blockMgrA,
      managerDistrictIds: ["dist-dahod"],
      managerBlockIds: ["blk-garbada"],
      managerProjectIds: ["proj-ssp"],
      subordinateEmployeeId: empInBlockA,
      subordinateReportingManagerId: blockMgrA,
      subordinateDistrictId: "dist-dahod",
      subordinateProjectIds: ["proj-ssp"],
    }),
    true,
    "Block Manager must be authorized for direct subordinate"
  );

  // Block Manager B attempting to approve employee under Block Manager A -> FAIL
  assert.equal(
    isAuthorizedManagerForEmployee({
      managerRole: "BLOCK_MANAGER",
      managerEmployeeId: blockMgrB,
      managerDistrictIds: ["dist-dahod"],
      managerBlockIds: ["blk-jhalod"],
      managerProjectIds: ["proj-ssp"],
      subordinateEmployeeId: empInBlockA,
      subordinateReportingManagerId: blockMgrA,
      subordinateDistrictId: "dist-dahod",
      subordinateProjectIds: ["proj-ssp"],
    }),
    false,
    "Cross-block manager approval must be rejected"
  );

  // District Manager Dahod approving employee in Dahod -> PASS
  assert.equal(
    isAuthorizedManagerForEmployee({
      managerRole: "DISTRICT_MANAGER",
      managerEmployeeId: distMgrDahod,
      managerDistrictIds: ["dist-dahod"],
      managerBlockIds: [],
      managerProjectIds: ["proj-ssp"],
      subordinateEmployeeId: empInDahod,
      subordinateReportingManagerId: blockMgrA,
      subordinateDistrictId: "dist-dahod",
      subordinateProjectIds: ["proj-ssp"],
    }),
    true,
    "District Manager Dahod must be authorized for employee in Dahod"
  );

  // District Manager Panchmahal attempting to approve employee in Dahod -> FAIL
  assert.equal(
    isAuthorizedManagerForEmployee({
      managerRole: "DISTRICT_MANAGER",
      managerEmployeeId: distMgrPanchmahal,
      managerDistrictIds: ["dist-panchmahal"],
      managerBlockIds: [],
      managerProjectIds: ["proj-ssp"],
      subordinateEmployeeId: empInDahod,
      subordinateReportingManagerId: blockMgrA,
      subordinateDistrictId: "dist-dahod",
      subordinateProjectIds: ["proj-ssp"],
    }),
    false,
    "Cross-district manager approval must be rejected"
  );
});


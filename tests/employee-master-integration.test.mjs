/**
 * BAIF HR MIS - Employee Master Integration Test Suite (Prompt 5)
 *
 * Runs against an isolated, in-engine PostgreSQL 16/18 instance using @electric-sql/pglite.
 * Verifies all 21 testing requirements specified in Prompt 5:
 * - Real PostgreSQL DDL, check constraints, unique constraints, and triggers
 * - Anti-self reporting and cycle detection in hierarchy validation
 * - Field-level security triggers (immutable official fields for self-service)
 * - Hard-delete prevention triggers (soft-deactivation only)
 * - Record-level Row Level Security (RLS) scoping across all 7 agreed roles:
 *   SUPER_ADMIN, MIS_MANAGER, PROGRAMME_MANAGER, STATE_MANAGER, DISTRICT_MANAGER, BLOCK_MANAGER, EMPLOYEE
 * - Duplicate ID and email conflict rejection
 * - Account linkage without duplicate employee creation
 * - PII masking and audit log triggers
 */

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { maskEmployeePII } from "../src/types/employee.js";

let db;

// Fixed UUID fixtures for multi-role and multi-scope verification
const FIXTURES = {
  // Districts
  dist_dahod: "a0000000-0000-0000-0000-000000000001",
  dist_surat: "a0000000-0000-0000-0000-000000000002",

  // Blocks
  block_jhalod: "b0000000-0000-0000-0000-000000000001", // in Dahod
  block_garbada: "b0000000-0000-0000-0000-000000000002", // in Dahod
  block_mandvi: "b0000000-0000-0000-0000-000000000003", // in Surat

  // Projects
  proj_alpha: "c0000000-0000-0000-0000-000000000001",
  proj_beta: "c0000000-0000-0000-0000-000000000002",

  // Users & Employees
  super_admin: {
    user_id: "10000000-0000-0000-0000-000000000001",
    emp_id: "20000000-0000-0000-0000-000000000001",
    code: "BAIF-SA-001",
    role: "SUPER_ADMIN",
    email: "admin@baif.test",
  },
  state_mgr: {
    user_id: "10000000-0000-0000-0000-000000000002",
    emp_id: "20000000-0000-0000-0000-000000000002",
    code: "BAIF-SM-001",
    role: "STATE_MANAGER",
    email: "statemgr@baif.test",
  },
  prog_mgr_alpha: {
    user_id: "10000000-0000-0000-0000-000000000003",
    emp_id: "20000000-0000-0000-0000-000000000003",
    code: "BAIF-PM-001",
    role: "PROGRAMME_MANAGER",
    email: "progalpha@baif.test",
  },
  dist_mgr_dahod: {
    user_id: "10000000-0000-0000-0000-000000000004",
    emp_id: "20000000-0000-0000-0000-000000000004",
    code: "BAIF-DM-001",
    role: "DISTRICT_MANAGER",
    email: "distdahod@baif.test",
  },
  block_mgr_jhalod: {
    user_id: "10000000-0000-0000-0000-000000000005",
    emp_id: "20000000-0000-0000-0000-000000000005",
    code: "BAIF-BM-001",
    role: "BLOCK_MANAGER",
    email: "blockjhalod@baif.test",
  },
  mis_mgr: {
    user_id: "10000000-0000-0000-0000-000000000006",
    emp_id: "20000000-0000-0000-0000-000000000006",
    code: "BAIF-MIS-001",
    role: "MIS_MANAGER",
    email: "mismgr@baif.test",
  },
  emp_jhalod_alpha: {
    user_id: "10000000-0000-0000-0000-000000000007",
    emp_id: "20000000-0000-0000-0000-000000000007",
    code: "BAIF-FO-001",
    role: "EMPLOYEE",
    email: "emp.jhalod@baif.test",
  },
  emp_surat_beta: {
    user_id: "10000000-0000-0000-0000-000000000008",
    emp_id: "20000000-0000-0000-0000-000000000008",
    code: "BAIF-FO-002",
    role: "EMPLOYEE",
    email: "emp.surat@baif.test",
  },
};

/**
 * Helper to run query under a specific authenticated user session.
 */
async function runAs(userFixture, sqlQuery, params = []) {
  return await db.transaction(async (tx) => {
    await tx.query("SET LOCAL ROLE authenticated;");
    await tx.query("SET LOCAL search_path = public, auth;");
    await tx.query(`
      SELECT set_config('request.jwt.claim.sub', '${userFixture.user_id}', true),
             set_config('request.jwt.claim.role', 'authenticated', true),
             set_config('request.jwt.claim.email', '${userFixture.email}', true);
    `);
    return await tx.query(sqlQuery, params);
  });
}

test("0. Isolated PostgreSQL Engine Bootstrap & All 9 Migrations Execution", async () => {
  db = new PGlite();
  await db.waitReady;

  // 1. Supabase Auth Primitives
  await db.exec(`
    CREATE SCHEMA IF NOT EXISTS auth;
    DO $$ BEGIN
        IF NOT EXISTS (SELECT FROM pg_catalog.pg_roles WHERE rolname = 'authenticated') THEN
            CREATE ROLE authenticated;
        END IF;
        IF NOT EXISTS (SELECT FROM pg_catalog.pg_roles WHERE rolname = 'anon') THEN
            CREATE ROLE anon;
        END IF;
        IF NOT EXISTS (SELECT FROM pg_catalog.pg_roles WHERE rolname = 'service_role') THEN
            CREATE ROLE service_role;
        END IF;
    END $$;

    CREATE TABLE IF NOT EXISTS auth.users (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        email TEXT UNIQUE,
        created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
    );

    CREATE OR REPLACE FUNCTION auth.uid()
    RETURNS UUID
    LANGUAGE sql
    STABLE
    AS $$
        SELECT NULLIF(current_setting('request.jwt.claim.sub', true), '')::UUID;
    $$;

    CREATE OR REPLACE FUNCTION uuid_generate_v4()
    RETURNS UUID
    LANGUAGE sql
    AS $$
        SELECT gen_random_uuid();
    $$;
  `);

  // 2. Sequentially apply all migrations from supabase/migrations
  const migrationsDir = path.resolve(process.cwd(), "supabase/migrations");
  const files = fs.readdirSync(migrationsDir).filter((f) => f.endsWith(".sql")).sort();

  assert.ok(files.length >= 9, "Expected at least 9 total migrations including Phase 5 and Phase 6");

  for (const file of files) {
    let sql = fs.readFileSync(path.join(migrationsDir, file), "utf8");
    sql = sql.replace(/CREATE EXTENSION IF NOT EXISTS/g, "-- CREATE EXTENSION IF NOT EXISTS");
    await db.exec(sql);
  }

  // 3. Grant schema usage and configure search_path for Supabase roles
  await db.exec(`
    ALTER ROLE authenticated SET search_path = public, auth;
    ALTER ROLE anon SET search_path = public, auth;
    ALTER ROLE service_role SET search_path = public, auth;
    GRANT USAGE ON SCHEMA public, auth TO authenticated, anon, service_role;
    GRANT ALL ON ALL TABLES IN SCHEMA public TO authenticated, anon, service_role;
    GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO authenticated, anon, service_role;
    GRANT ALL ON ALL ROUTINES IN SCHEMA public TO authenticated, anon, service_role;
  `);
});

test("1. Seed Geographic Hierarchy, Projects & Base Multi-Role Employees", async () => {
  // Insert Districts
  await db.query(`
    INSERT INTO geographic_districts (id, state_name, district_name, district_code)
    VALUES
      ('${FIXTURES.dist_dahod}', 'Gujarat', 'Dahod', 'GJ-DAH'),
      ('${FIXTURES.dist_surat}', 'Gujarat', 'Surat', 'GJ-SUR')
    ON CONFLICT (district_code) DO NOTHING;
  `);

  // Insert Blocks
  await db.query(`
    INSERT INTO geographic_blocks (id, district_id, block_name, block_code)
    VALUES
      ('${FIXTURES.block_jhalod}', '${FIXTURES.dist_dahod}', 'Jhalod', 'GJ-DAH-JHA'),
      ('${FIXTURES.block_garbada}', '${FIXTURES.dist_dahod}', 'Garbada', 'GJ-DAH-GAR'),
      ('${FIXTURES.block_mandvi}', '${FIXTURES.dist_surat}', 'Mandvi', 'GJ-SUR-MAN')
    ON CONFLICT (block_code) DO NOTHING;
  `);

  // Insert Projects
  await db.query(`
    INSERT INTO projects (id, project_code, project_name, donor_agency, start_date, end_date, status)
    VALUES
      ('${FIXTURES.proj_alpha}', 'PRJ-ALPHA', 'Swayamshree Project 2.0 Alpha', 'BAIF Livelihoods', '2026-01-01', '2027-12-31', 'ACTIVE'),
      ('${FIXTURES.proj_beta}', 'PRJ-BETA', 'Tribal Dairy Programme Beta', 'BAIF Livelihoods', '2026-01-01', '2027-12-31', 'ACTIVE')
    ON CONFLICT (id) DO NOTHING;
  `);

  // Insert Users into auth.users
  const userFixtures = Object.values(FIXTURES).filter((f) => f.user_id);
  for (const u of userFixtures) {
    await db.query(
      `INSERT INTO auth.users (id, email) VALUES ($1, $2) ON CONFLICT (id) DO NOTHING;`,
      [u.user_id, u.email]
    );
  }

  // Insert Employees
  // 1. Super Admin
  await db.query(`
    INSERT INTO employees (id, user_id, employee_code, full_name, official_email, phone_number, designation, primary_role, is_active, employment_type)
    VALUES ('${FIXTURES.super_admin.emp_id}', '${FIXTURES.super_admin.user_id}', '${FIXTURES.super_admin.code}', 'Super Admin User', '${FIXTURES.super_admin.email}', '+91 98000 00001', 'Chief HR Administrator', 'SUPER_ADMIN', TRUE, 'REGULAR');
  `);

  // 2. State Manager (reports to Super Admin)
  await db.query(`
    INSERT INTO employees (id, user_id, employee_code, full_name, official_email, phone_number, designation, primary_role, reporting_manager_id, home_district_id, is_active, employment_type)
    VALUES ('${FIXTURES.state_mgr.emp_id}', '${FIXTURES.state_mgr.user_id}', '${FIXTURES.state_mgr.code}', 'State Lead', '${FIXTURES.state_mgr.email}', '+91 98000 00002', 'State Operations Head', 'STATE_MANAGER', '${FIXTURES.super_admin.emp_id}', '${FIXTURES.dist_dahod}', TRUE, 'REGULAR');
  `);

  // 3. Programme Manager (Project Alpha)
  await db.query(`
    INSERT INTO employees (id, user_id, employee_code, full_name, official_email, phone_number, designation, primary_role, reporting_manager_id, is_active, employment_type)
    VALUES ('${FIXTURES.prog_mgr_alpha.emp_id}', '${FIXTURES.prog_mgr_alpha.user_id}', '${FIXTURES.prog_mgr_alpha.code}', 'Programme Director Alpha', '${FIXTURES.prog_mgr_alpha.email}', '+91 98000 00003', 'Programme Director', 'PROGRAMME_MANAGER', '${FIXTURES.state_mgr.emp_id}', TRUE, 'REGULAR');
  `);
  await db.query(`
    INSERT INTO employee_project_mappings (employee_id, project_id, role_in_project)
    VALUES ('${FIXTURES.prog_mgr_alpha.emp_id}', '${FIXTURES.proj_alpha}', 'DIRECTOR');
  `);

  // 4. District Manager (Dahod)
  await db.query(`
    INSERT INTO employees (id, user_id, employee_code, full_name, official_email, phone_number, designation, primary_role, reporting_manager_id, home_district_id, is_active, employment_type)
    VALUES ('${FIXTURES.dist_mgr_dahod.emp_id}', '${FIXTURES.dist_mgr_dahod.user_id}', '${FIXTURES.dist_mgr_dahod.code}', 'District Manager Dahod', '${FIXTURES.dist_mgr_dahod.email}', '+91 98000 00004', 'District Programme Lead', 'DISTRICT_MANAGER', '${FIXTURES.prog_mgr_alpha.emp_id}', '${FIXTURES.dist_dahod}', TRUE, 'REGULAR');
  `);

  // 5. Block Manager (Jhalod)
  await db.query(`
    INSERT INTO employees (id, user_id, employee_code, full_name, official_email, phone_number, designation, primary_role, reporting_manager_id, home_district_id, home_block_id, is_active, employment_type)
    VALUES ('${FIXTURES.block_mgr_jhalod.emp_id}', '${FIXTURES.block_mgr_jhalod.user_id}', '${FIXTURES.block_mgr_jhalod.code}', 'Block Manager Jhalod', '${FIXTURES.block_mgr_jhalod.email}', '+91 98000 00005', 'Block Development Lead', 'BLOCK_MANAGER', '${FIXTURES.dist_mgr_dahod.emp_id}', '${FIXTURES.dist_dahod}', '${FIXTURES.block_jhalod}', TRUE, 'REGULAR');
  `);

  // 6. MIS Manager
  await db.query(`
    INSERT INTO employees (id, user_id, employee_code, full_name, official_email, phone_number, designation, primary_role, reporting_manager_id, is_active, employment_type)
    VALUES ('${FIXTURES.mis_mgr.emp_id}', '${FIXTURES.mis_mgr.user_id}', '${FIXTURES.mis_mgr.code}', 'State MIS Specialist', '${FIXTURES.mis_mgr.email}', '+91 98000 00006', 'M&E Specialist', 'MIS_MANAGER', '${FIXTURES.super_admin.emp_id}', TRUE, 'REGULAR');
  `);

  // 7. Field Employee 1 (Dahod / Jhalod / Project Alpha, reports to Block Manager)
  await db.query(`
    INSERT INTO employees (id, user_id, employee_code, full_name, official_email, phone_number, designation, primary_role, reporting_manager_id, home_district_id, home_block_id, is_active, employment_type)
    VALUES ('${FIXTURES.emp_jhalod_alpha.emp_id}', '${FIXTURES.emp_jhalod_alpha.user_id}', '${FIXTURES.emp_jhalod_alpha.code}', 'Field Officer Jhalod', '${FIXTURES.emp_jhalod_alpha.email}', '+91 98000 00007', 'Field Officer', 'EMPLOYEE', '${FIXTURES.block_mgr_jhalod.emp_id}', '${FIXTURES.dist_dahod}', '${FIXTURES.block_jhalod}', TRUE, 'CONTRACTUAL');
  `);
  await db.query(`
    INSERT INTO employee_project_mappings (employee_id, project_id, role_in_project)
    VALUES ('${FIXTURES.emp_jhalod_alpha.emp_id}', '${FIXTURES.proj_alpha}', 'FIELD_STAFF');
  `);

  // 8. Field Employee 2 (Surat / Mandvi / Project Beta, reports to State Manager)
  await db.query(`
    INSERT INTO employees (id, user_id, employee_code, full_name, official_email, phone_number, designation, primary_role, reporting_manager_id, home_district_id, home_block_id, is_active, employment_type)
    VALUES ('${FIXTURES.emp_surat_beta.emp_id}', '${FIXTURES.emp_surat_beta.user_id}', '${FIXTURES.emp_surat_beta.code}', 'Field Officer Surat', '${FIXTURES.emp_surat_beta.email}', '+91 98000 00008', 'Field Officer', 'EMPLOYEE', '${FIXTURES.state_mgr.emp_id}', '${FIXTURES.dist_surat}', '${FIXTURES.block_mandvi}', TRUE, 'REGULAR');
  `);
  await db.query(`
    INSERT INTO employee_project_mappings (employee_id, project_id, role_in_project)
    VALUES ('${FIXTURES.emp_surat_beta.emp_id}', '${FIXTURES.proj_beta}', 'FIELD_STAFF');
  `);
});

test("2. Required Fields & Schema Integrity (FR-003, AC-01)", async () => {
  // Verify columns exist on employees
  const cols = await db.query(`
    SELECT column_name, data_type, is_nullable
    FROM information_schema.columns
    WHERE table_name = 'employees'
    ORDER BY ordinal_position;
  `);

  const colMap = new Map(cols.rows.map((r) => [r.column_name, r]));

  // 11 Client Required Fields
  assert.ok(colMap.has("employee_code"), "Employee ID / code must exist");
  assert.ok(colMap.has("full_name"), "Name must exist");
  assert.ok(colMap.has("designation"), "Designation must exist");
  assert.ok(colMap.has("department"), "Department must exist");
  assert.ok(colMap.has("joining_date"), "Joining date must exist");
  assert.ok(colMap.has("employment_type"), "Employment type must exist");
  assert.ok(colMap.has("qualification"), "Qualification must exist");
  assert.ok(colMap.has("official_email"), "Official email must exist");
  assert.ok(colMap.has("phone_number"), "Phone number must exist");
  assert.ok(colMap.has("reporting_manager_id"), "Reporting manager must exist");
  assert.ok(colMap.has("home_district_id"), "Home district must exist");
  assert.ok(colMap.has("home_block_id"), "Home block must exist");
  assert.ok(colMap.has("personal_email"), "Personal email must exist");
});

test("3. Missing or Invalid Required Fields Rejection", async () => {
  // Test invalid employment_type
  await assert.rejects(
    async () => {
      await db.query(`
        INSERT INTO employees (employee_code, full_name, official_email, phone_number, designation, employment_type)
        VALUES ('TEST-ERR-1', 'Invalid Emp', 'err1@baif.test', '1234567890', 'Officer', 'FREELANCE');
      `);
    },
    /check constraint/i,
    "Invalid employment_type must be rejected by check constraint"
  );

  // Test missing full_name
  await assert.rejects(
    async () => {
      await db.query(`
        INSERT INTO employees (employee_code, official_email, phone_number, designation)
        VALUES ('TEST-ERR-2', 'err2@baif.test', '1234567890', 'Officer');
      `);
    },
    /null value in column "full_name"/i,
    "Missing full_name must be rejected by NOT NULL constraint"
  );
});

test("4. Duplicate Employee ID Rejection (AC-01 409 Conflict)", async () => {
  // Duplicate employee_code BAIF-SA-001
  await assert.rejects(
    async () => {
      await db.query(`
        INSERT INTO employees (employee_code, full_name, official_email, phone_number, designation)
        VALUES ('${FIXTURES.super_admin.code}', 'Duplicate Super Admin', 'dup@baif.test', '1234567890', 'Admin');
      `);
    },
    /duplicate key value violates unique constraint/i,
    "Duplicate employee_code must be strictly rejected by unique constraint"
  );

  // Duplicate official_email
  await assert.rejects(
    async () => {
      await db.query(`
        INSERT INTO employees (employee_code, full_name, official_email, phone_number, designation)
        VALUES ('UNIQUE-NEW-01', 'Duplicate Email', '${FIXTURES.super_admin.email}', '1234567890', 'Admin');
      `);
    },
    /duplicate key value violates unique constraint/i,
    "Duplicate official_email must be strictly rejected by unique constraint"
  );
});

test("5. Account Linkage Without Duplicate Employee Creation", async () => {
  // Step 1: Pre-provision an unlinked employee (user_id IS NULL)
  const unlinkedCode = "BAIF-PRE-999";
  const unlinkedRes = await db.query(`
    INSERT INTO employees (employee_code, full_name, official_email, phone_number, designation, primary_role, is_active)
    VALUES ('${unlinkedCode}', 'Unlinked Staff Member', 'unlinked@baif.test', '+91 98999 99999', 'Trainee Officer', 'EMPLOYEE', TRUE)
    RETURNING id, user_id;
  `);

  const empId = unlinkedRes.rows[0].id;
  assert.equal(unlinkedRes.rows[0].user_id, null, "Pre-provisioned record must have user_id NULL");

  // Step 2: User registers in auth.users
  const newAuthUid = "10000000-0000-0000-0000-000000000099";
  await db.query(`
    INSERT INTO auth.users (id, email) VALUES ('${newAuthUid}', 'unlinked@baif.test');
  `);

  // Step 3: Link auth account (executed by authorized Super Admin)
  await runAs(
    FIXTURES.super_admin,
    `UPDATE employees
     SET user_id = '${newAuthUid}', updated_at = CURRENT_TIMESTAMP
     WHERE id = '${empId}';`
  );

  // Verify exactly 1 record exists with this code and user_id is now populated
  const verifyRes = await db.query(`
    SELECT id, user_id, employee_code FROM employees WHERE employee_code = '${unlinkedCode}';
  `);

  assert.equal(verifyRes.rows.length, 1, "Exactly one employee record must exist");
  assert.equal(verifyRes.rows[0].user_id, newAuthUid, "user_id must be linked without duplication");
});

test("6. Reporting Hierarchy Validation: Self-Reporting Prohibited", async () => {
  await assert.rejects(
    async () => {
      await runAs(
        FIXTURES.super_admin,
        `UPDATE employees
         SET reporting_manager_id = id
         WHERE id = '${FIXTURES.emp_jhalod_alpha.emp_id}';`
      );
    },
    /Employee cannot report to themselves/i,
    "Self-reporting must be rejected by trigger"
  );
});

test("7. Reporting Hierarchy Validation: Ineligible Manager Role Prohibited", async () => {
  // An ordinary EMPLOYEE cannot be assigned as a reporting manager
  await assert.rejects(
    async () => {
      await runAs(
        FIXTURES.super_admin,
        `UPDATE employees
         SET reporting_manager_id = '${FIXTURES.emp_surat_beta.emp_id}'
         WHERE id = '${FIXTURES.emp_jhalod_alpha.emp_id}';`
      );
    },
    /Reporting manager must hold an eligible management role/i,
    "Assigning an ordinary EMPLOYEE as manager must be rejected"
  );
});

test("8. Reporting Hierarchy Validation: Circular Reporting Cycle Prohibited", async () => {
  // Block Manager reports to District Manager (Jhalod -> Dahod)
  // Attempting to make District Manager report to Block Manager (Dahod -> Jhalod) creates a cycle
  await assert.rejects(
    async () => {
      await runAs(
        FIXTURES.super_admin,
        `UPDATE employees
         SET reporting_manager_id = '${FIXTURES.block_mgr_jhalod.emp_id}'
         WHERE id = '${FIXTURES.dist_mgr_dahod.emp_id}';`
      );
    },
    /Circular reporting relationship detected/i,
    "Circular hierarchy cycles must be strictly detected and rejected"
  );
});

test("9. Field-Level Security: Self-Update of Official Attributes Blocked", async () => {
  // Authenticated as Field Officer Jhalod (ordinary employee)
  // Attempting to change designation or role
  await assert.rejects(
    async () => {
      await runAs(
        FIXTURES.emp_jhalod_alpha,
        `UPDATE employees SET designation = 'Director of Field Ops' WHERE id = '${FIXTURES.emp_jhalod_alpha.emp_id}';`
      );
    },
    /Designation cannot be modified through self-service/i,
    "Self-update of official designation must be rejected by trigger"
  );

  await assert.rejects(
    async () => {
      await runAs(
        FIXTURES.emp_jhalod_alpha,
        `UPDATE employees SET primary_role = 'SUPER_ADMIN' WHERE id = '${FIXTURES.emp_jhalod_alpha.emp_id}';`
      );
    },
    /Role cannot be modified through self-service/i,
    "Self-update of primary role must be rejected by trigger"
  );
});

test("10. Field-Level Security: Self-Update of Allowed Contact Fields Permitted", async () => {
  // Updating phone_number and personal_email for self succeeds
  const newPhone = "+91 99999 11111";
  const newEmail = "updated.personal@gmail.com";

  await runAs(
    FIXTURES.emp_jhalod_alpha,
    `UPDATE employees
     SET phone_number = '${newPhone}', personal_email = '${newEmail}', blood_group = 'AB+'
     WHERE id = '${FIXTURES.emp_jhalod_alpha.emp_id}';`
  );

  const res = await db.query(
    `SELECT phone_number, personal_email, blood_group FROM employees WHERE id = '${FIXTURES.emp_jhalod_alpha.emp_id}';`
  );

  assert.equal(res.rows[0].phone_number, newPhone);
  assert.equal(res.rows[0].personal_email, newEmail);
  assert.equal(res.rows[0].blood_group, "AB+");
});

test("11. Hard-Delete Prevention Trigger (Zero Data Loss Invariant)", async () => {
  // Even Super Admin cannot execute DELETE on employees
  await assert.rejects(
    async () => {
      await db.query(`DELETE FROM employees WHERE id = '${FIXTURES.emp_jhalod_alpha.emp_id}';`);
    },
    /Hard-deletion of employee records is strictly prohibited/i,
    "Hard-deletion must be blocked by trigger"
  );
});

test("12. Soft-Deactivation & Session Lockout Invariant", async () => {
  // Super Admin soft-deactivates Surat employee
  await runAs(
    FIXTURES.super_admin,
    `UPDATE employees
     SET is_active = FALSE, deactivated_at = CURRENT_TIMESTAMP
     WHERE id = '${FIXTURES.emp_surat_beta.emp_id}';`
  );

  const check = await db.query(
    `SELECT is_active FROM employees WHERE id = '${FIXTURES.emp_surat_beta.emp_id}';`
  );
  assert.equal(check.rows[0].is_active, false);

  // Reactivate
  await runAs(
    FIXTURES.super_admin,
    `UPDATE employees
     SET is_active = TRUE, deactivated_at = NULL
     WHERE id = '${FIXTURES.emp_surat_beta.emp_id}';`
  );

  const checkReactivated = await db.query(
    `SELECT is_active FROM employees WHERE id = '${FIXTURES.emp_surat_beta.emp_id}';`
  );
  assert.equal(checkReactivated.rows[0].is_active, true);
});

test("13. Scoped RLS: Super Admin Has Org-Wide Visibility", async () => {
  const res = await runAs(FIXTURES.super_admin, `SELECT COUNT(*)::INT as cnt FROM employees;`);
  assert.ok(res.rows[0].cnt >= 8, "Super Admin must see all employees org-wide");
});

test("14. Scoped RLS: MIS Manager Has Analytical View Across All Active Employees", async () => {
  const res = await runAs(
    FIXTURES.mis_mgr,
    `SELECT COUNT(*)::INT as cnt FROM employees WHERE is_active = TRUE;`
  );
  assert.ok(res.rows[0].cnt >= 8, "MIS Manager must have read access across all active employees");
});

test("15. Scoped RLS: Programme Manager Alpha Sees Only Project Alpha Staff", async () => {
  // Programme Manager Alpha should see Jhalod employee (mapped to Project Alpha)
  const resAlpha = await runAs(
    FIXTURES.prog_mgr_alpha,
    `SELECT id, full_name FROM employees WHERE id = '${FIXTURES.emp_jhalod_alpha.emp_id}';`
  );
  assert.equal(resAlpha.rows.length, 1, "Programme Manager Alpha must see staff in Project Alpha");

  // Programme Manager Alpha must NOT see Surat employee (mapped to Project Beta)
  const resBeta = await runAs(
    FIXTURES.prog_mgr_alpha,
    `SELECT id, full_name FROM employees WHERE id = '${FIXTURES.emp_surat_beta.emp_id}';`
  );
  assert.equal(resBeta.rows.length, 0, "Programme Manager Alpha must NOT see staff in Project Beta");
});

test("16. Scoped RLS: District Manager Dahod Sees Only Dahod Staff", async () => {
  // Dahod District Manager sees Jhalod employee (Dahod district)
  const resDahod = await runAs(
    FIXTURES.dist_mgr_dahod,
    `SELECT id, full_name FROM employees WHERE id = '${FIXTURES.emp_jhalod_alpha.emp_id}';`
  );
  assert.equal(resDahod.rows.length, 1, "District Manager Dahod must see employees in Dahod");

  // Dahod District Manager must NOT see Surat employee
  const resSurat = await runAs(
    FIXTURES.dist_mgr_dahod,
    `SELECT id, full_name FROM employees WHERE id = '${FIXTURES.emp_surat_beta.emp_id}';`
  );
  assert.equal(resSurat.rows.length, 0, "District Manager Dahod must NOT see employees in Surat");
});

test("17. Scoped RLS: Block Manager Jhalod Sees Only Jhalod Staff", async () => {
  // Jhalod Block Manager sees Jhalod employee
  const resJhalod = await runAs(
    FIXTURES.block_mgr_jhalod,
    `SELECT id, full_name FROM employees WHERE id = '${FIXTURES.emp_jhalod_alpha.emp_id}';`
  );
  assert.equal(resJhalod.rows.length, 1, "Block Manager Jhalod must see employees in Jhalod block");

  // Jhalod Block Manager must NOT see Surat employee
  const resSurat = await runAs(
    FIXTURES.block_mgr_jhalod,
    `SELECT id, full_name FROM employees WHERE id = '${FIXTURES.emp_surat_beta.emp_id}';`
  );
  assert.equal(resSurat.rows.length, 0, "Block Manager Jhalod must NOT see staff in Surat");
});

test("18. Scoped RLS: Ordinary Employee Sees ONLY Their Own Record", async () => {
  // Employee Jhalod querying for self returns 1 record
  const resSelf = await runAs(
    FIXTURES.emp_jhalod_alpha,
    `SELECT id, employee_code FROM employees WHERE id = '${FIXTURES.emp_jhalod_alpha.emp_id}';`
  );
  assert.equal(resSelf.rows.length, 1);
  assert.equal(resSelf.rows[0].id, FIXTURES.emp_jhalod_alpha.emp_id);

  // Employee Jhalod querying for peer (Employee Surat) returns ZERO records under RLS
  const resPeer = await runAs(
    FIXTURES.emp_jhalod_alpha,
    `SELECT id, employee_code FROM employees WHERE id = '${FIXTURES.emp_surat_beta.emp_id}';`
  );
  assert.equal(resPeer.rows.length, 0, "Employee must NOT be able to view peer records under RLS");

  // General select across all employees returns ONLY self (1 row)
  const resAll = await runAs(FIXTURES.emp_jhalod_alpha, `SELECT COUNT(*)::INT as cnt FROM employees;`);
  assert.equal(resAll.rows[0].cnt, 1, "Ordinary employee querying directory returns exactly 1 row (self)");
});

test("19. PII Redaction & Masking for MIS Analytics", () => {
  const unmaskedEmployee = {
    id: "test-emp-1",
    user_id: "test-user-1",
    employee_code: "BAIF-TEST-001",
    full_name: "Test User",
    official_email: "test.user@baif.org.in",
    phone_number: "+91 98765 43210",
    designation: "Field Officer",
    department: "Field Operations",
    joining_date: "2023-01-01",
    base_location: "Dahod",
    emergency_contact_name: "Confidential Spouse",
    emergency_contact_phone: "+91 98765 99999",
    blood_group: "O+",
    primary_role: "EMPLOYEE",
    reporting_manager_id: null,
    home_district_id: null,
    home_block_id: null,
    employment_type: "REGULAR",
    qualification: "B.Sc.",
    personal_email: "secret.personal@gmail.com",
    date_of_birth: "1990-01-01",
    gender: "MALE",
    is_active: true,
    created_by: null,
    updated_by: null,
    deactivated_at: null,
    deactivated_by: null,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };

  const masked = maskEmployeePII(unmaskedEmployee);

  assert.equal(masked.personal_email, "[MASKED FOR ANALYTICS]");
  assert.equal(masked.emergency_contact_name, "[MASKED]");
  assert.equal(masked.emergency_contact_phone, "******9999");
  assert.equal(masked.phone_number, "******3210");
  assert.equal(masked.full_name, "Test User"); // non-sensitive business field unmasked
});

test("20. Audit Logging Coverage for Employee Master Updates", async () => {
  // Update employee under Super Admin
  await runAs(
    FIXTURES.super_admin,
    `UPDATE employees SET designation = 'Senior Field Officer' WHERE id = '${FIXTURES.emp_jhalod_alpha.emp_id}';`
  );

  // Verify audit record was created in system_activity_logs
  const auditRes = await db.query(`
    SELECT table_name, action, record_id
    FROM system_activity_logs
    WHERE table_name = 'employees' AND record_id = '${FIXTURES.emp_jhalod_alpha.emp_id}'
    ORDER BY performed_at DESC
    LIMIT 1;
  `);

  assert.equal(auditRes.rows.length, 1, "Audit record must be logged on employee update");
  assert.equal(auditRes.rows[0].action, "UPDATE");
});

test("21. Cleanup and Close Engine", async () => {
  await db.close();
});

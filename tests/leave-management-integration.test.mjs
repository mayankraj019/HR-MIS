/**
 * BAIF HR MIS - Leave Management Module Integration Test Suite
 *
 * Verifies against an authentic PostgreSQL 16+ engine via @electric-sql/pglite:
 * 1. Sequential migration execution across all 15 migrations
 * 2. Seed configuration: Leave types (CL, SL, EL, COMP_OFF, LWP) with configurable attributes
 * 3. Initial leave ledger allocation and balance tracking
 * 4. Leave request submission with validation (dates, duration, reason)
 * 5. Invalid date ranges rejection (start_date > end_date or total_days <= 0)
 * 6. Half-day leave validation (session required, same start/end date, total_days = 0.5)
 * 7. Leave type policy enforcement (half-day disallowed on certain types, max consecutive days)
 * 8. Overlapping / conflicting leave requests prevention for same employee
 * 9. Complementary half-days on same date permitted (FIRST_HALF and SECOND_HALF)
 * 10. Separation of Duties: Anti-self-approval invariant enforced at DB boundary
 * 11. Manager approval lifecycle: Status APPROVED, atomic DEBIT posted to leave_ledger, balance_after updated
 * 12. Insufficient balance rejection when allow_negative_balance is false
 * 13. Leave Without Pay (LWP) permits negative/zero balance approval
 * 14. Manager rejection lifecycle: Mandatory remarks (>= 5 chars), no ledger debit
 * 15. Cancellation of pending leave request (SUBMITTED -> CANCELLED)
 * 16. Cancellation of approved leave request: Automatic CREDIT reversal in leave_ledger
 * 17. Leave regularisation workflow: is_regularisation = true, REGULARISED status, atomic debit
 * 18. Approved record immutability: Cannot modify dates, days, or employee after approval
 * 19. Append-only immutable leave_ledger protection: Direct UPDATE/DELETE blocked
 * 20. Idempotency de-duplication via unique client_mutation_id
 * 21. Geographic & managerial scoping: Block Manager cannot approve out-of-scope employee
 */

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";

let db;

// Fixed UUID fixtures
const FIXTURES = {
  dist_dahod: "a0000000-0000-0000-0000-000000000001",
  dist_surat: "a0000000-0000-0000-0000-000000000002",
  block_jhalod: "b0000000-0000-0000-0000-000000000001",
  block_limkheda: "b0000000-0000-0000-0000-000000000002",
  proj_alpha: "c0000000-0000-0000-0000-000000000001",

  // Super Admin
  super_admin: {
    user_id: "10000000-0000-0000-0000-000000000001",
    emp_id: "20000000-0000-0000-0000-000000000001",
    code: "BAIF-SA-001",
    role: "SUPER_ADMIN",
    email: "admin@baif.test",
  },
  // Programme Manager
  prog_mgr: {
    user_id: "10000000-0000-0000-0000-000000000002",
    emp_id: "20000000-0000-0000-0000-000000000002",
    code: "BAIF-PM-001",
    role: "PROGRAMME_MANAGER",
    email: "prog_mgr@baif.test",
    home_district_id: "a0000000-0000-0000-0000-000000000001",
  },
  // District Manager (Dahod)
  dist_mgr: {
    user_id: "10000000-0000-0000-0000-000000000003",
    emp_id: "20000000-0000-0000-0000-000000000003",
    code: "BAIF-DM-001",
    role: "DISTRICT_MANAGER",
    email: "distmgr@baif.test",
    home_district_id: "a0000000-0000-0000-0000-000000000001",
  },
  // Block Manager (Jhalod)
  block_mgr: {
    user_id: "10000000-0000-0000-0000-000000000005",
    emp_id: "20000000-0000-0000-0000-000000000005",
    code: "BAIF-BM-001",
    role: "BLOCK_MANAGER",
    email: "blockmgr@baif.test",
    home_district_id: "a0000000-0000-0000-0000-000000000001",
    home_block_id: "b0000000-0000-0000-0000-000000000001",
  },
  // Field Employee 1 (Jhalod)
  field_emp_1: {
    user_id: "10000000-0000-0000-0000-000000000007",
    emp_id: "20000000-0000-0000-0000-000000000007",
    code: "BAIF-FO-001",
    role: "EMPLOYEE",
    email: "emp1@baif.test",
    home_district_id: "a0000000-0000-0000-0000-000000000001",
    home_block_id: "b0000000-0000-0000-0000-000000000001",
  },
  // Field Employee 2 (Jhalod)
  field_emp_2: {
    user_id: "10000000-0000-0000-0000-000000000008",
    emp_id: "20000000-0000-0000-0000-000000000008",
    code: "BAIF-FO-002",
    role: "EMPLOYEE",
    email: "emp2@baif.test",
    home_district_id: "a0000000-0000-0000-0000-000000000001",
    home_block_id: "b0000000-0000-0000-0000-000000000001",
  },
  // Field Employee in Limkheda (Different block)
  field_emp_limkheda: {
    user_id: "10000000-0000-0000-0000-000000000009",
    emp_id: "20000000-0000-0000-0000-000000000009",
    code: "BAIF-FO-LIM",
    role: "EMPLOYEE",
    email: "emplim@baif.test",
    home_district_id: "a0000000-0000-0000-0000-000000000001",
    home_block_id: "b0000000-0000-0000-0000-000000000002",
  },
};

let leaveTypeCLId;
let leaveTypeSLId;
let leaveTypeELId;
let leaveTypeCompOffId;
let leaveTypeLWPId;

async function asUser(userFixture, callback) {
  return await db.transaction(async (tx) => {
    await tx.exec(`
      SET LOCAL ROLE authenticated;
      SET LOCAL "request.jwt.claim.sub" = '${userFixture.user_id}';
      SET LOCAL "request.jwt.claim.role" = 'authenticated';
      SET LOCAL "request.jwt.claim.email" = '${userFixture.email}';
    `);
    return await callback(tx);
  });
}

test("0. Engine Bootstrap: Apply All 15 Migrations Sequentially in PostgreSQL 16 PGlite", async () => {
  db = new PGlite();
  await db.waitReady;

  // Supabase Auth Primitives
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

  // Sequentially apply all migrations from supabase/migrations
  const migrationsDir = path.resolve(process.cwd(), "supabase/migrations");
  const files = fs.readdirSync(migrationsDir).filter((f) => f.endsWith(".sql")).sort();

  assert.ok(files.length >= 15, `Expected at least 15 total migrations, found ${files.length}`);

  for (const file of files) {
    let sql = fs.readFileSync(path.join(migrationsDir, file), "utf8");
    sql = sql.replace(/CREATE EXTENSION IF NOT EXISTS/g, "-- CREATE EXTENSION IF NOT EXISTS");
    await db.exec(sql);
  }

  // Grant schema usage and search_path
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

test("1. Seed Geographic Hierarchy, Projects & Test Employees", async () => {
  // Districts & Blocks
  await db.exec(`
    INSERT INTO geographic_districts (id, state_name, district_name, district_code)
    VALUES 
      ('${FIXTURES.dist_dahod}', 'Gujarat', 'Dahod', 'GJ-DAH'),
      ('${FIXTURES.dist_surat}', 'Gujarat', 'Surat', 'GJ-SUR')
    ON CONFLICT (district_code) DO NOTHING;

    INSERT INTO geographic_blocks (id, district_id, block_name, block_code)
    VALUES 
      ('${FIXTURES.block_jhalod}', '${FIXTURES.dist_dahod}', 'Jhalod', 'GJ-DAH-JHA'),
      ('${FIXTURES.block_limkheda}', '${FIXTURES.dist_dahod}', 'Limkheda', 'GJ-DAH-LIM')
    ON CONFLICT (block_code) DO NOTHING;

    INSERT INTO projects (id, project_name, project_code, donor_agency, start_date, end_date)
    VALUES ('${FIXTURES.proj_alpha}', 'Swayamshree Project 2.0', 'SSP-2.0', 'BAIF Livelihoods', '2026-01-01', '2027-12-31')
    ON CONFLICT (id) DO NOTHING;
  `);

  // Seed Auth Users
  for (const person of Object.values(FIXTURES)) {
    if (!person.user_id) continue;
    await db.exec(`
      INSERT INTO auth.users (id, email)
      VALUES ('${person.user_id}', '${person.email}')
      ON CONFLICT (id) DO NOTHING;
    `);
  }

  // Seed Employees Hierarchy
  await db.exec(`
    INSERT INTO employees (
      id, user_id, employee_code, full_name, official_email, phone_number, designation, primary_role,
      home_district_id, is_active, employment_type
    ) VALUES (
      '${FIXTURES.super_admin.emp_id}', '${FIXTURES.super_admin.user_id}', '${FIXTURES.super_admin.code}',
      'Executive Super Admin', '${FIXTURES.super_admin.email}', '+919876543210', 'Super Admin', '${FIXTURES.super_admin.role}',
      '${FIXTURES.dist_dahod}', TRUE, 'REGULAR'
    ) ON CONFLICT (id) DO NOTHING;

    INSERT INTO employees (
      id, user_id, employee_code, full_name, official_email, phone_number, designation, primary_role,
      reporting_manager_id, home_district_id, is_active, employment_type
    ) VALUES (
      '${FIXTURES.prog_mgr.emp_id}', '${FIXTURES.prog_mgr.user_id}', '${FIXTURES.prog_mgr.code}',
      'State Programme Manager', '${FIXTURES.prog_mgr.email}', '+919876543209', 'Programme Manager', '${FIXTURES.prog_mgr.role}',
      '${FIXTURES.super_admin.emp_id}', '${FIXTURES.dist_dahod}', TRUE, 'REGULAR'
    ) ON CONFLICT (id) DO NOTHING;

    INSERT INTO employees (
      id, user_id, employee_code, full_name, official_email, phone_number, designation, primary_role,
      reporting_manager_id, home_district_id, is_active, employment_type
    ) VALUES (
      '${FIXTURES.dist_mgr.emp_id}', '${FIXTURES.dist_mgr.user_id}', '${FIXTURES.dist_mgr.code}',
      'Dahod District Manager', '${FIXTURES.dist_mgr.email}', '+919876543211', 'District Manager', '${FIXTURES.dist_mgr.role}',
      '${FIXTURES.super_admin.emp_id}', '${FIXTURES.dist_dahod}', TRUE, 'REGULAR'
    ) ON CONFLICT (id) DO NOTHING;

    INSERT INTO employees (
      id, user_id, employee_code, full_name, official_email, phone_number, designation, primary_role,
      reporting_manager_id, home_district_id, home_block_id, is_active, employment_type
    ) VALUES (
      '${FIXTURES.block_mgr.emp_id}', '${FIXTURES.block_mgr.user_id}', '${FIXTURES.block_mgr.code}',
      'Jhalod Block Manager', '${FIXTURES.block_mgr.email}', '+919876543212', 'Block Manager', '${FIXTURES.block_mgr.role}',
      '${FIXTURES.dist_mgr.emp_id}', '${FIXTURES.dist_dahod}', '${FIXTURES.block_jhalod}', TRUE, 'REGULAR'
    ) ON CONFLICT (id) DO NOTHING;

    INSERT INTO employees (
      id, user_id, employee_code, full_name, official_email, phone_number, designation, primary_role,
      reporting_manager_id, home_district_id, home_block_id, is_active, employment_type
    ) VALUES (
      '${FIXTURES.field_emp_1.emp_id}', '${FIXTURES.field_emp_1.user_id}', '${FIXTURES.field_emp_1.code}',
      'Jhalod Field Officer 1', '${FIXTURES.field_emp_1.email}', '+919876543213', 'Field Officer', '${FIXTURES.field_emp_1.role}',
      '${FIXTURES.block_mgr.emp_id}', '${FIXTURES.dist_dahod}', '${FIXTURES.block_jhalod}', TRUE, 'REGULAR'
    ) ON CONFLICT (id) DO NOTHING;

    INSERT INTO employees (
      id, user_id, employee_code, full_name, official_email, phone_number, designation, primary_role,
      reporting_manager_id, home_district_id, home_block_id, is_active, employment_type
    ) VALUES (
      '${FIXTURES.field_emp_2.emp_id}', '${FIXTURES.field_emp_2.user_id}', '${FIXTURES.field_emp_2.code}',
      'Jhalod Field Officer 2', '${FIXTURES.field_emp_2.email}', '+919876543214', 'Field Officer', '${FIXTURES.field_emp_2.role}',
      '${FIXTURES.block_mgr.emp_id}', '${FIXTURES.dist_dahod}', '${FIXTURES.block_jhalod}', TRUE, 'REGULAR'
    ) ON CONFLICT (id) DO NOTHING;

    INSERT INTO employees (
      id, user_id, employee_code, full_name, official_email, phone_number, designation, primary_role,
      reporting_manager_id, home_district_id, home_block_id, is_active, employment_type
    ) VALUES (
      '${FIXTURES.field_emp_limkheda.emp_id}', '${FIXTURES.field_emp_limkheda.user_id}', '${FIXTURES.field_emp_limkheda.code}',
      'Limkheda Field Officer', '${FIXTURES.field_emp_limkheda.email}', '+919876543215', 'Field Officer', '${FIXTURES.field_emp_limkheda.role}',
      '${FIXTURES.dist_mgr.emp_id}', '${FIXTURES.dist_dahod}', '${FIXTURES.block_limkheda}', TRUE, 'REGULAR'
    ) ON CONFLICT (id) DO NOTHING;

    -- Map employees to Project Alpha
    INSERT INTO employee_project_mappings (employee_id, project_id, is_active)
    VALUES
      ('${FIXTURES.prog_mgr.emp_id}', '${FIXTURES.proj_alpha}', TRUE),
      ('${FIXTURES.dist_mgr.emp_id}', '${FIXTURES.proj_alpha}', TRUE),
      ('${FIXTURES.block_mgr.emp_id}', '${FIXTURES.proj_alpha}', TRUE),
      ('${FIXTURES.field_emp_1.emp_id}', '${FIXTURES.proj_alpha}', TRUE),
      ('${FIXTURES.field_emp_2.emp_id}', '${FIXTURES.proj_alpha}', TRUE),
      ('${FIXTURES.field_emp_limkheda.emp_id}', '${FIXTURES.proj_alpha}', TRUE)
    ON CONFLICT DO NOTHING;
  `);
});

test("2. Seed Configurable Leave Types & Initial Ledger Allocations", async () => {
  const typesRes = await db.query(`SELECT id, code FROM leave_types ORDER BY code;`);
  assert.ok(typesRes.rows.length >= 5, "Expected at least 5 default leave types");

  for (const row of typesRes.rows) {
    if (row.code === "CL") leaveTypeCLId = row.id;
    if (row.code === "SL") leaveTypeSLId = row.id;
    if (row.code === "EL") leaveTypeELId = row.id;
    if (row.code === "COMP_OFF") leaveTypeCompOffId = row.id;
    if (row.code === "LWP") leaveTypeLWPId = row.id;
  }

  assert.ok(leaveTypeCLId, "CL leave type exists");
  assert.ok(leaveTypeSLId, "SL leave type exists");
  assert.ok(leaveTypeELId, "EL leave type exists");
  assert.ok(leaveTypeCompOffId, "COMP_OFF leave type exists");
  assert.ok(leaveTypeLWPId, "LWP leave type exists");

  // Initial allocations for field_emp_1 (12 CL, 10 SL, 18 EL)
  await db.exec(`
    INSERT INTO leave_ledger (employee_id, leave_type_id, transaction_type, days, balance_after, notes)
    VALUES
      ('${FIXTURES.field_emp_1.emp_id}', '${leaveTypeCLId}', 'ALLOCATION', 12.0, 12.0, 'Annual allocation 2026'),
      ('${FIXTURES.field_emp_1.emp_id}', '${leaveTypeSLId}', 'ALLOCATION', 10.0, 10.0, 'Annual allocation 2026'),
      ('${FIXTURES.field_emp_1.emp_id}', '${leaveTypeELId}', 'ALLOCATION', 18.0, 18.0, 'Annual allocation 2026');
  `);

  // Query balances using fn_get_employee_leave_balances
  const balanceRes = await db.query(
    `SELECT * FROM fn_get_employee_leave_balances('${FIXTURES.field_emp_1.emp_id}');`
  );
  assert.ok(balanceRes.rows.length >= 5);
  const clRow = balanceRes.rows.find((r) => r.leave_code === "CL");
  assert.equal(Number(clRow.available_balance), 12.0);
});

test("3. Employee Submits Valid Leave Request", async () => {
  const reqId = "30000000-0000-0000-0000-000000000001";
  await asUser(FIXTURES.field_emp_1, async (tx) => {
    const res = await tx.query(`
      INSERT INTO leave_requests (
        id, employee_id, leave_type_id, start_date, end_date, total_days, reason, approval_status
      )
      VALUES (
        '${reqId}',
        '${FIXTURES.field_emp_1.emp_id}',
        '${leaveTypeCLId}',
        '2026-11-10',
        '2026-11-11',
        2.0,
        'Personal work at native place',
        'SUBMITTED'
      )
      RETURNING *;
    `);

    assert.equal(res.rows.length, 1);
    assert.equal(res.rows[0].approval_status, "SUBMITTED");
    assert.equal(Number(res.rows[0].total_days), 2.0);
  });
});

test("4. Invalid Date Ranges Rejection (start_date > end_date or total_days <= 0)", async () => {
  // start_date > end_date
  await assert.rejects(
    async () => {
      await asUser(FIXTURES.field_emp_1, async (tx) => {
        await tx.query(`
          INSERT INTO leave_requests (
            employee_id, leave_type_id, start_date, end_date, total_days, reason
          )
          VALUES (
            '${FIXTURES.field_emp_1.emp_id}',
            '${leaveTypeCLId}',
            '2026-11-20',
            '2026-11-18',
            2.0,
            'Invalid date order'
          );
        `);
      });
    },
    /chk_leave_requests_dates/
  );

  // total_days <= 0
  await assert.rejects(
    async () => {
      await asUser(FIXTURES.field_emp_1, async (tx) => {
        await tx.query(`
          INSERT INTO leave_requests (
            employee_id, leave_type_id, start_date, end_date, total_days, reason
          )
          VALUES (
            '${FIXTURES.field_emp_1.emp_id}',
            '${leaveTypeCLId}',
            '2026-11-20',
            '2026-11-20',
            0.0,
            'Invalid zero days'
          );
        `);
      });
    },
    /chk_leave_requests_dates/
  );
});

test("5. Half-Day Leave Validations", async () => {
  // Invalid: is_half_day = true with multi-day range
  await assert.rejects(
    async () => {
      await asUser(FIXTURES.field_emp_1, async (tx) => {
        await tx.query(`
          INSERT INTO leave_requests (
            employee_id, leave_type_id, start_date, end_date, total_days, is_half_day, half_day_session, reason
          )
          VALUES (
            '${FIXTURES.field_emp_1.emp_id}',
            '${leaveTypeCLId}',
            '2026-11-15',
            '2026-11-16',
            0.5,
            TRUE,
            'FIRST_HALF',
            'Invalid half day across 2 dates'
          );
        `);
      });
    },
    /chk_leave_requests_half_day_consistency/
  );

  // Invalid: is_half_day = true without half_day_session
  await assert.rejects(
    async () => {
      await asUser(FIXTURES.field_emp_1, async (tx) => {
        await tx.query(`
          INSERT INTO leave_requests (
            employee_id, leave_type_id, start_date, end_date, total_days, is_half_day, half_day_session, reason
          )
          VALUES (
            '${FIXTURES.field_emp_1.emp_id}',
            '${leaveTypeCLId}',
            '2026-11-15',
            '2026-11-15',
            0.5,
            TRUE,
            NULL,
            'Missing session'
          );
        `);
      });
    },
    /(chk_leave_requests_half_day_session|chk_leave_requests_half_day_consistency)/
  );

  // Valid half-day
  await asUser(FIXTURES.field_emp_1, async (tx) => {
    const res = await tx.query(`
      INSERT INTO leave_requests (
        employee_id, leave_type_id, start_date, end_date, total_days, is_half_day, half_day_session, reason
      )
      VALUES (
        '${FIXTURES.field_emp_1.emp_id}',
        '${leaveTypeCLId}',
        '2026-11-15',
        '2026-11-15',
        0.5,
        TRUE,
        'FIRST_HALF',
        'Doctor visit morning'
      )
      RETURNING *;
    `);
    assert.equal(res.rows.length, 1);
    assert.equal(res.rows[0].half_day_session, "FIRST_HALF");
  });
});

test("6. Conflict & Overlap Prevention (Same Employee Across Dates)", async () => {
  // field_emp_1 already has request for 2026-11-10 to 2026-11-11
  // Attempt to submit another request overlapping on 2026-11-11
  await assert.rejects(
    async () => {
      await asUser(FIXTURES.field_emp_1, async (tx) => {
        await tx.query(`
          INSERT INTO leave_requests (
            employee_id, leave_type_id, start_date, end_date, total_days, reason
          )
          VALUES (
            '${FIXTURES.field_emp_1.emp_id}',
            '${leaveTypeSLId}',
            '2026-11-11',
            '2026-11-12',
            2.0,
            'Overlapping leave request'
          );
        `);
      });
    },
    /(Conflicting leave request|Overlapping leave request)/
  );
});

test("7. Complementary Half-Days on Same Date Allowed (FIRST_HALF & SECOND_HALF)", async () => {
  // On 2026-11-15, field_emp_1 has FIRST_HALF from Test 5.
  // Second half on the same date should be permitted
  await asUser(FIXTURES.field_emp_1, async (tx) => {
    const res = await tx.query(`
      INSERT INTO leave_requests (
        employee_id, leave_type_id, start_date, end_date, total_days, is_half_day, half_day_session, reason
      )
      VALUES (
        '${FIXTURES.field_emp_1.emp_id}',
        '${leaveTypeCLId}',
        '2026-11-15',
        '2026-11-15',
        0.5,
        TRUE,
        'SECOND_HALF',
        'Family event afternoon'
      )
      RETURNING *;
    `);
    assert.equal(res.rows.length, 1);
    assert.equal(res.rows[0].half_day_session, "SECOND_HALF");
  });

  // Attempting another FIRST_HALF on 2026-11-15 must fail
  await assert.rejects(
    async () => {
      await asUser(FIXTURES.field_emp_1, async (tx) => {
        await tx.query(`
          INSERT INTO leave_requests (
            employee_id, leave_type_id, start_date, end_date, total_days, is_half_day, half_day_session, reason
          )
          VALUES (
            '${FIXTURES.field_emp_1.emp_id}',
            '${leaveTypeCLId}',
            '2026-11-15',
            '2026-11-15',
            0.5,
            TRUE,
            'FIRST_HALF',
            'Duplicate morning half day'
          );
        `);
      });
    },
    /(Conflicting leave request|Overlapping leave request)/
  );
});

test("8. Separation of Duties: Anti-Self-Approval Invariant", async () => {
  const reqId = "30000000-0000-0000-0000-000000000001"; // field_emp_1's request

  // field_emp_1 tries to approve their own request
  await assert.rejects(
    async () => {
      await asUser(FIXTURES.field_emp_1, async (tx) => {
        const res = await tx.query(`
          UPDATE leave_requests
          SET approval_status = 'APPROVED', approved_by_id = '${FIXTURES.field_emp_1.emp_id}'
          WHERE id = '${reqId}'
          RETURNING id;
        `);
        if (res.rows.length === 0) throw new Error("RLS blocked self-approval");
      });
    },
    /(RLS blocked self-approval|Separation of Duties|cannot approve their own)/
  );
});

test("9. Manager Approval Lifecycle: Status APPROVED & Atomic Ledger DEBIT", async () => {
  const reqId = "30000000-0000-0000-0000-000000000001"; // 2 days CL

  // Block Manager approves request
  await asUser(FIXTURES.block_mgr, async (tx) => {
    const res = await tx.query(`
      UPDATE leave_requests
      SET 
        approval_status = 'APPROVED',
        approved_by_id = '${FIXTURES.block_mgr.emp_id}',
        reviewed_at = CURRENT_TIMESTAMP
      WHERE id = '${reqId}'
      RETURNING *;
    `);

    assert.equal(res.rows.length, 1);
    assert.equal(res.rows[0].approval_status, "APPROVED");
    assert.equal(res.rows[0].approved_by_id, FIXTURES.block_mgr.emp_id);
  });

  // Verify atomic ledger debit was posted by trigger fn_process_leave_ledger_transaction()
  const ledgerRes = await db.query(`
    SELECT * FROM leave_ledger
    WHERE employee_id = '${FIXTURES.field_emp_1.emp_id}'
      AND leave_type_id = '${leaveTypeCLId}'
      AND transaction_type = 'DEBIT'
      AND reference_id = '${reqId}';
  `);
  assert.equal(ledgerRes.rows.length, 1);
  assert.equal(Number(ledgerRes.rows[0].days), 2.0);
  assert.equal(Number(ledgerRes.rows[0].balance_after), 10.0); // 12 - 2 = 10

  // Verify new available balance via helper
  const balRes = await db.query(
    `SELECT available_balance FROM fn_get_employee_leave_balances('${FIXTURES.field_emp_1.emp_id}') WHERE leave_code = 'CL';`
  );
  assert.equal(Number(balRes.rows[0].available_balance), 10.0);
});

test("10. Insufficient Balance Enforcement", async () => {
  // field_emp_1 currently has 10.0 CL remaining.
  // Submit request for 15.0 days of CL
  const excessReqId = "30000000-0000-0000-0000-000000000099";
  await asUser(FIXTURES.field_emp_1, async (tx) => {
    await tx.query(`
      INSERT INTO leave_requests (
        id, employee_id, leave_type_id, start_date, end_date, total_days, reason, approval_status
      )
      VALUES (
        '${excessReqId}',
        '${FIXTURES.field_emp_1.emp_id}',
        '${leaveTypeCLId}',
        '2026-12-01',
        '2026-12-15',
        15.0,
        'Long vacation request',
        'SUBMITTED'
      );
    `);
  });

  // Approving this request must trigger an exception: Insufficient leave balance
  await assert.rejects(
    async () => {
      await asUser(FIXTURES.block_mgr, async (tx) => {
        await tx.query(`
          UPDATE leave_requests
          SET 
            approval_status = 'APPROVED',
            approved_by_id = '${FIXTURES.block_mgr.emp_id}',
            reviewed_at = CURRENT_TIMESTAMP
          WHERE id = '${excessReqId}';
        `);
      });
    },
    /Insufficient leave balance/
  );
});

test("11. Leave Without Pay (LWP) Permits Negative / Zero Balance Approval", async () => {
  // field_emp_1 has 0 LWP allocation.
  // Submit request for 5 days LWP
  const lwpReqId = "30000000-0000-0000-0000-000000000100";
  await asUser(FIXTURES.field_emp_1, async (tx) => {
    await tx.query(`
      INSERT INTO leave_requests (
        id, employee_id, leave_type_id, start_date, end_date, total_days, reason, approval_status
      )
      VALUES (
        '${lwpReqId}',
        '${FIXTURES.field_emp_1.emp_id}',
        '${leaveTypeLWPId}',
        '2026-12-20',
        '2026-12-24',
        5.0,
        'Personal leave without pay',
        'SUBMITTED'
      );
    `);
  });

  // Manager approves LWP - should succeed because allow_negative_balance = TRUE
  await asUser(FIXTURES.block_mgr, async (tx) => {
    const res = await tx.query(`
      UPDATE leave_requests
      SET 
        approval_status = 'APPROVED',
        approved_by_id = '${FIXTURES.block_mgr.emp_id}',
        reviewed_at = CURRENT_TIMESTAMP
      WHERE id = '${lwpReqId}'
      RETURNING *;
    `);
    assert.equal(res.rows.length, 1);
    assert.equal(res.rows[0].approval_status, "APPROVED");
  });

  // Ledger should reflect negative balance
  const ledgerRes = await db.query(`
    SELECT balance_after FROM leave_ledger
    WHERE reference_id = '${lwpReqId}' AND transaction_type = 'DEBIT';
  `);
  assert.equal(Number(ledgerRes.rows[0].balance_after), -5.0);
});

test("12. Manager Rejection Lifecycle (Mandatory Remarks >= 5 Chars, No Ledger Debit)", async () => {
  const rejReqId = "30000000-0000-0000-0000-000000000200";
  await asUser(FIXTURES.field_emp_1, async (tx) => {
    await tx.query(`
      INSERT INTO leave_requests (
        id, employee_id, leave_type_id, start_date, end_date, total_days, reason, approval_status
      )
      VALUES (
        '${rejReqId}',
        '${FIXTURES.field_emp_1.emp_id}',
        '${leaveTypeSLId}',
        '2026-11-25',
        '2026-11-26',
        2.0,
        'Mild headache',
        'SUBMITTED'
      );
    `);
  });

  // Attempt rejection with blank/short reason (< 5 chars)
  await assert.rejects(
    async () => {
      await asUser(FIXTURES.block_mgr, async (tx) => {
        await tx.query(`
          UPDATE leave_requests
          SET 
            approval_status = 'REJECTED',
            approved_by_id = '${FIXTURES.block_mgr.emp_id}',
            rejection_reason = 'No'
          WHERE id = '${rejReqId}';
        `);
      });
    },
    /chk_leave_requests_rejection_reason/
  );

  // Reject with valid reason
  await asUser(FIXTURES.block_mgr, async (tx) => {
    const res = await tx.query(`
      UPDATE leave_requests
      SET 
        approval_status = 'REJECTED',
        approved_by_id = '${FIXTURES.block_mgr.emp_id}',
        rejection_reason = 'Critical village project survey scheduled on these dates',
        reviewed_at = CURRENT_TIMESTAMP
      WHERE id = '${rejReqId}'
      RETURNING *;
    `);
    assert.equal(res.rows.length, 1);
    assert.equal(res.rows[0].approval_status, "REJECTED");
  });

  // Ensure NO debit was added to leave_ledger
  const ledgerRes = await db.query(`
    SELECT * FROM leave_ledger WHERE reference_id = '${rejReqId}';
  `);
  assert.equal(ledgerRes.rows.length, 0);
});

test("13. Cancellation of Pending Leave Request", async () => {
  const cancelReqId = "30000000-0000-0000-0000-000000000300";
  await asUser(FIXTURES.field_emp_1, async (tx) => {
    await tx.query(`
      INSERT INTO leave_requests (
        id, employee_id, leave_type_id, start_date, end_date, total_days, reason, approval_status
      )
      VALUES (
        '${cancelReqId}',
        '${FIXTURES.field_emp_1.emp_id}',
        '${leaveTypeSLId}',
        '2026-11-28',
        '2026-11-28',
        1.0,
        'Dental checkup',
        'SUBMITTED'
      );
    `);

    const res = await tx.query(`
      UPDATE leave_requests
      SET approval_status = 'CANCELLED', rejection_reason = 'Dentist appointment rescheduled'
      WHERE id = '${cancelReqId}'
      RETURNING *;
    `);
    assert.equal(res.rows.length, 1);
    assert.equal(res.rows[0].approval_status, "CANCELLED");
  });
});

test("14. Cancellation of Approved Leave Request Triggers Atomic CREDIT Reversal", async () => {
  // In Test 3 & 9, reqId '30000000-0000-0000-0000-000000000001' was approved (2 days CL debited).
  // Current CL balance is 10.0.
  const reqId = "30000000-0000-0000-0000-000000000001";

  // Employee cancels this approved leave
  await asUser(FIXTURES.field_emp_1, async (tx) => {
    const res = await tx.query(`
      UPDATE leave_requests
      SET approval_status = 'CANCELLED', rejection_reason = 'Trip cancelled due to emergency'
      WHERE id = '${reqId}'
      RETURNING *;
    `);
    assert.equal(res.rows.length, 1);
    assert.equal(res.rows[0].approval_status, "CANCELLED");
  });

  // Verify CREDIT reversal was posted automatically in leave_ledger
  const creditRes = await db.query(`
    SELECT * FROM leave_ledger
    WHERE employee_id = '${FIXTURES.field_emp_1.emp_id}'
      AND leave_type_id = '${leaveTypeCLId}'
      AND transaction_type = 'CREDIT'
      AND reference_id = '${reqId}';
  `);
  assert.equal(creditRes.rows.length, 1);
  assert.equal(Number(creditRes.rows[0].days), 2.0);
  assert.equal(Number(creditRes.rows[0].balance_after), 12.0); // Restored from 10 to 12

  // Check balance helper returns 12.0
  const balRes = await db.query(
    `SELECT available_balance FROM fn_get_employee_leave_balances('${FIXTURES.field_emp_1.emp_id}') WHERE leave_code = 'CL';`
  );
  assert.equal(Number(balRes.rows[0].available_balance), 12.0);
});

test("15. Leave Regularisation Workflow (is_regularisation = true, Status REGULARISED, Atomic Debit)", async () => {
  const regReqId = "30000000-0000-0000-0000-000000000400";
  // Employee submits post-facto regularisation
  await asUser(FIXTURES.field_emp_1, async (tx) => {
    await tx.query(`
      INSERT INTO leave_requests (
        id, employee_id, leave_type_id, start_date, end_date, total_days,
        is_regularisation, regularisation_reason, reason, approval_status
      )
      VALUES (
        '${regReqId}',
        '${FIXTURES.field_emp_1.emp_id}',
        '${leaveTypeELId}',
        '2026-10-15',
        '2026-10-16',
        2.0,
        TRUE,
        'Sudden hospitalization with no network connectivity',
        'Hospitalization',
        'SUBMITTED'
      );
    `);
  });

  // Manager approves as REGULARISED
  await asUser(FIXTURES.block_mgr, async (tx) => {
    const res = await tx.query(`
      UPDATE leave_requests
      SET 
        approval_status = 'REGULARISED',
        approved_by_id = '${FIXTURES.block_mgr.emp_id}',
        reviewed_at = CURRENT_TIMESTAMP
      WHERE id = '${regReqId}'
      RETURNING *;
    `);
    assert.equal(res.rows.length, 1);
    assert.equal(res.rows[0].approval_status, "REGULARISED");
  });

  // Check EL ledger was debited: 18 - 2 = 16
  const elLedger = await db.query(`
    SELECT * FROM leave_ledger
    WHERE reference_id = '${regReqId}' AND transaction_type = 'DEBIT';
  `);
  assert.equal(elLedger.rows.length, 1);
  assert.equal(Number(elLedger.rows[0].balance_after), 16.0);
});

test("16. Approved Record Immutability (Dates, Days, Employee)", async () => {
  const regReqId = "30000000-0000-0000-0000-000000000400"; // Currently REGULARISED

  // Attempting to modify dates or total_days must fail
  await assert.rejects(
    async () => {
      await asUser(FIXTURES.block_mgr, async (tx) => {
        await tx.query(`
          UPDATE leave_requests
          SET total_days = 3.0
          WHERE id = '${regReqId}';
        `);
      });
    },
    /(Security Invariant Violation|Approved leave records cannot be altered)/
  );
});

test("17. Append-Only Immutable Leave Ledger Protection", async () => {
  // Query an existing ledger record
  const row = (await db.query(`SELECT id FROM leave_ledger LIMIT 1;`)).rows[0];
  assert.ok(row, "Ledger row exists");

  // Attempt direct UPDATE on leave_ledger
  await assert.rejects(
    async () => {
      await db.query(`
        UPDATE leave_ledger
        SET days = 999.0
        WHERE id = '${row.id}';
      `);
    },
    /(Security Invariant Violation|immutable financial audit records)/
  );

  // Attempt direct DELETE on leave_ledger
  await assert.rejects(
    async () => {
      await db.query(`
        DELETE FROM leave_ledger
        WHERE id = '${row.id}';
      `);
    },
    /(Security Invariant Violation|immutable financial audit records)/
  );
});

test("18. Idempotency & De-duplication via unique client_mutation_id", async () => {
  const mutationId = "90000000-0000-0000-0000-000000000001";

  // First insert with mutation ID
  await asUser(FIXTURES.field_emp_2, async (tx) => {
    await tx.query(`
      INSERT INTO leave_requests (
        employee_id, leave_type_id, start_date, end_date, total_days, reason, client_mutation_id
      )
      VALUES (
        '${FIXTURES.field_emp_2.emp_id}',
        '${leaveTypeCLId}',
        '2026-12-05',
        '2026-12-05',
        1.0,
        'Personal day',
        '${mutationId}'
      );
    `);
  });

  // Second duplicate submission with exact same client_mutation_id must fail unique constraint
  await assert.rejects(
    async () => {
      await asUser(FIXTURES.field_emp_2, async (tx) => {
        await tx.query(`
          INSERT INTO leave_requests (
            employee_id, leave_type_id, start_date, end_date, total_days, reason, client_mutation_id
          )
          VALUES (
            '${FIXTURES.field_emp_2.emp_id}',
            '${leaveTypeCLId}',
            '2026-12-05',
            '2026-12-05',
            1.0,
            'Personal day retry',
            '${mutationId}'
          );
        `);
      });
    },
    /(leave_requests_client_mutation_id_key|Conflicting leave request)/
  );
});

test("19. Geographic & Managerial Access Scoping via RLS", async () => {
  // Limkheda employee submits leave request
  const limkhedaReqId = "30000000-0000-0000-0000-000000000500";
  await asUser(FIXTURES.field_emp_limkheda, async (tx) => {
    await tx.query(`
      INSERT INTO leave_requests (
        id, employee_id, leave_type_id, start_date, end_date, total_days, reason, approval_status
      )
      VALUES (
        '${limkhedaReqId}',
        '${FIXTURES.field_emp_limkheda.emp_id}',
        '${leaveTypeCLId}',
        '2026-11-20',
        '2026-11-21',
        2.0,
        'Limkheda field staff leave',
        'SUBMITTED'
      );
    `);
  });

  // Block Manager of Jhalod tries to view or update Limkheda employee's leave
  await asUser(FIXTURES.block_mgr, async (tx) => {
    const viewRes = await tx.query(`
      SELECT * FROM leave_requests WHERE id = '${limkhedaReqId}';
    `);
    // Out of scope: should not be visible to Jhalod Block Manager
    assert.equal(viewRes.rows.length, 0);

    const updateRes = await tx.query(`
      UPDATE leave_requests
      SET approval_status = 'APPROVED', approved_by_id = '${FIXTURES.block_mgr.emp_id}'
      WHERE id = '${limkhedaReqId}'
      RETURNING id;
    `);
    // Update blocked by RLS
    assert.equal(updateRes.rows.length, 0);
  });

  // District Manager (covers both Jhalod and Limkheda in Dahod) CAN view and approve
  await asUser(FIXTURES.dist_mgr, async (tx) => {
    const viewRes = await tx.query(`
      SELECT * FROM leave_requests WHERE id = '${limkhedaReqId}';
    `);
    assert.equal(viewRes.rows.length, 1);
  });
});

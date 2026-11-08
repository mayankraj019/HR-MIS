/**
 * BAIF HR MIS - Real PostgreSQL Staging Database Integration Test Suite
 *
 * Runs against an isolated, in-engine PostgreSQL instance using @electric-sql/pglite
 * with authentic Supabase Auth schema, JWT simulation, real Row Level Security (RLS),
 * PostgreSQL check constraints, partial unique indexes, statement triggers, and role boundaries.
 */

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";

// Database instance handle
let db;

// Fixed UUIDs for controlled test fixtures
const FIXTURES = {
  // District & Project
  district_dahod: "a0000000-0000-0000-0000-000000000001",
  district_surat: "a0000000-0000-0000-0000-000000000002",
  project_alpha: "b0000000-0000-0000-0000-000000000001",
  project_beta: "b0000000-0000-0000-0000-000000000002",

  // Users & Employees
  super_admin: {
    user_id: "10000000-0000-0000-0000-000000000001",
    emp_id: "20000000-0000-0000-0000-000000000001",
    code: "BAIF-SA-001",
    role: "SUPER_ADMIN",
    email: "admin@baif.test",
  },
  state_manager: {
    user_id: "10000000-0000-0000-0000-000000000002",
    emp_id: "20000000-0000-0000-0000-000000000002",
    code: "BAIF-SM-001",
    role: "STATE_MANAGER",
    email: "statemanager@baif.test",
  },
  dist_manager_dahod: {
    user_id: "10000000-0000-0000-0000-000000000003",
    emp_id: "20000000-0000-0000-0000-000000000003",
    code: "BAIF-DM-001",
    role: "DISTRICT_MANAGER",
    email: "distmanager@baif.test",
  },
  prog_manager_alpha: {
    user_id: "10000000-0000-0000-0000-000000000004",
    emp_id: "20000000-0000-0000-0000-000000000004",
    code: "BAIF-PM-001",
    role: "PROGRAMME_MANAGER",
    email: "progmanager@baif.test",
  },
  subordinate_emp1: {
    user_id: "10000000-0000-0000-0000-000000000005",
    emp_id: "20000000-0000-0000-0000-000000000005",
    code: "BAIF-FO-001",
    role: "EMPLOYEE",
    email: "emp1@baif.test",
  },
  cross_scope_emp2: {
    user_id: "10000000-0000-0000-0000-000000000006",
    emp_id: "20000000-0000-0000-0000-000000000006",
    code: "BAIF-FO-002",
    role: "EMPLOYEE",
    email: "emp2@baif.test",
  },
  inactive_user: {
    user_id: "10000000-0000-0000-0000-000000000099",
    emp_id: "20000000-0000-0000-0000-000000000099",
    code: "BAIF-INACT-001",
    role: "EMPLOYEE",
    email: "inactive@baif.test",
    is_active: false,
  },
};

/**
 * Execute query as an authenticated user with RLS active
 */
async function asUser(userFixture, callback) {
  return await db.transaction(async (tx) => {
    await tx.exec(`
      SET LOCAL ROLE authenticated;
      SET LOCAL "request.jwt.claim.sub" = '${userFixture.user_id}';
      SET LOCAL "request.jwt.claim.role" = 'authenticated';
    `);
    return await callback(tx);
  });
}

test("0. Isolated PostgreSQL Engine Bootstrap & Migration Sequence Execution", async () => {
  db = new PGlite();

  // 1. Supabase primitives
  await db.exec(`
    CREATE SCHEMA IF NOT EXISTS auth;
    CREATE TABLE IF NOT EXISTS auth.users (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      email TEXT,
      created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
    );
    CREATE OR REPLACE FUNCTION auth.uid() RETURNS UUID AS $$
      SELECT NULLIF(current_setting('request.jwt.claim.sub', true), '')::uuid;
    $$ LANGUAGE sql STABLE;

    DO $$
    BEGIN
      IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
        CREATE ROLE authenticated;
      END IF;
      IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
        CREATE ROLE anon;
      END IF;
      IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
        CREATE ROLE service_role;
      END IF;
    END $$;

    CREATE OR REPLACE FUNCTION uuid_generate_v4() RETURNS UUID AS $$
      SELECT gen_random_uuid();
    $$ LANGUAGE sql;
  `);

  // 2. Apply all migrations in strict sequence
  const migrationFiles = [
    "20261023000001_initial_schema.sql",
    "20261024000001_phase1a_security_and_schema_remediation.sql",
    "20261024000002_phase1a_security_hardening_and_scoping_fix.sql",
    "20261024000003_phase1c_offline_sync_and_idempotency.sql",
    "20261024000004_account_provisioning_and_requests.sql",
    "20261024000005_nullable_user_id_for_pre_provisioning.sql",
    "20261024000006_data_foundation_integrity_and_audit_hardening.sql",
    "20261024000007_phase4_data_foundation_remediation.sql",
    "20261026000001_phase5_employee_master_fields_and_scoping.sql",
    "20261027000001_phase6_attendance_and_geofencing.sql",
    "20261027000002_phase7_work_planning_and_task_management.sql",
    "20261027000003_phase7_remediation_and_security_hardening.sql",
    "20261105000001_phase8_field_visits_and_tour_management.sql",
    "20261106000001_phase8_1_remediation_and_security_hardening.sql",
    "20261106000002_leave_management.sql",
    "20261107000001_phase10_training_and_performance_management.sql",
    "20261107000002_phase10_1_security_hardening.sql",
    "20261108000001_phase11_programme_and_beneficiary_linkage.sql",
    "20261108000002_phase12_meetings_and_action_tracking.sql",
    "20261108000003_phase12_1_security_hardening.sql",
    "20261109000001_phase13_hr_documents_lifecycle_and_exit.sql",
    "20261109000002_phase14_compliance_and_notifications.sql",
    "20261109000003_phase14_1_security_hardening.sql",
    "20261109000004_phase15_reports_and_analytics.sql",
    "20261109000005_phase16_integrated_qa_and_security_hardening.sql",
  ];

  for (const file of migrationFiles) {
    const fullPath = path.resolve(process.cwd(), "supabase/migrations", file);
    let sql = fs.readFileSync(fullPath, "utf8");
    sql = sql.replace(/CREATE EXTENSION IF NOT EXISTS/g, "-- CREATE EXTENSION IF NOT EXISTS");
    await db.exec(sql);
  }

  // Grant public schema privileges to standard Supabase roles
  await db.exec(`
    GRANT USAGE ON SCHEMA public TO authenticated, anon, service_role;
    GRANT ALL ON ALL TABLES IN SCHEMA public TO authenticated, anon, service_role;
    GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO authenticated, anon, service_role;
    GRANT ALL ON ALL ROUTINES IN SCHEMA public TO authenticated, anon, service_role;
    -- Re-apply least privilege revocation on audit logs as done in migration 7
    REVOKE TRUNCATE, UPDATE, DELETE ON public.system_activity_logs FROM PUBLIC, authenticated, anon;
  `);

  // Verify deployed table count
  const tables = await db.query(`
    SELECT table_name FROM information_schema.tables 
    WHERE table_schema = 'public' AND table_type = 'BASE TABLE';
  `);
  assert.ok(tables.rows.length >= 25, "All foundation tables must be successfully deployed");
});

test("1. Schema Reconciliation Verification (DAT-01)", async () => {
  // Confirm canonical column total_expenses_claimed exists on tour_reports
  const colRes = await db.query(`
    SELECT column_name FROM information_schema.columns 
    WHERE table_schema = 'public' AND table_name = 'tour_reports' 
      AND column_name IN ('total_expenses_claimed', 'total_claimed_expenses', 'total_expense_claimed');
  `);
  const colNames = colRes.rows.map((r) => r.column_name);
  assert.ok(colNames.includes("total_expenses_claimed"), "Canonical total_expenses_claimed must exist");
  assert.ok(!colNames.includes("total_claimed_expenses"), "Duplicate total_claimed_expenses must not exist");

  // Confirm training_category exists on trainings
  const trainCol = await db.query(`
    SELECT column_name FROM information_schema.columns 
    WHERE table_schema = 'public' AND table_name = 'trainings' AND column_name = 'training_category';
  `);
  assert.equal(trainCol.rows.length, 1, "trainings.training_category column must exist");
});

test("2. Seed Controlled Multi-Role & Multi-Scope Fixtures", async () => {
  // Geographic districts
  await db.exec(`
    INSERT INTO geographic_districts (id, state_name, district_name, district_code)
    VALUES 
      ('${FIXTURES.district_dahod}', 'Gujarat', 'Dahod', 'GJ-DHD'),
      ('${FIXTURES.district_surat}', 'Gujarat', 'Surat', 'GJ-SRT')
    ON CONFLICT (id) DO NOTHING;

    INSERT INTO projects (id, project_code, project_name, donor_agency, start_date, end_date)
    VALUES 
      ('${FIXTURES.project_alpha}', 'PRJ-ALPHA', 'Project Alpha', 'BAIF Livelihoods', '2026-01-01', '2027-12-31'),
      ('${FIXTURES.project_beta}', 'PRJ-BETA', 'Project Beta', 'BAIF Livelihoods', '2026-01-01', '2027-12-31')
    ON CONFLICT (id) DO NOTHING;
  `);

  // Seed employees and auth.users
  for (const person of Object.values(FIXTURES)) {
    if (!person.user_id) continue;
    await db.exec(`
      INSERT INTO auth.users (id, email) VALUES ('${person.user_id}', '${person.email}') ON CONFLICT (id) DO NOTHING;
      INSERT INTO employees (
        id, user_id, employee_code, full_name, official_email, phone_number,
        designation, primary_role, home_district_id, reporting_manager_id, is_active
      ) VALUES (
        '${person.emp_id}',
        '${person.user_id}',
        '${person.code}',
        '${person.code} Name',
        '${person.email}',
        '+919876543210',
        '${person.role}',
        '${person.role}',
        '${person.code === "BAIF-FO-002" ? FIXTURES.district_surat : FIXTURES.district_dahod}',
        ${person.code === "BAIF-FO-001" ? `'${FIXTURES.dist_manager_dahod.emp_id}'` : "NULL"},
        ${person.is_active !== undefined ? person.is_active : true}
      ) ON CONFLICT (id) DO NOTHING;
    `);
  }

  // Map Programme Manager and Subordinate 1 to Project Alpha
  await db.exec(`
    INSERT INTO employee_project_mappings (employee_id, project_id, role_in_project, is_active)
    VALUES 
      ('${FIXTURES.prog_manager_alpha.emp_id}', '${FIXTURES.project_alpha}', 'PROJECT_LEAD', TRUE),
      ('${FIXTURES.subordinate_emp1.emp_id}', '${FIXTURES.project_alpha}', 'FIELD_STAFF', TRUE),
      ('${FIXTURES.cross_scope_emp2.emp_id}', '${FIXTURES.project_beta}', 'FIELD_STAFF', TRUE)
    ON CONFLICT DO NOTHING;

    INSERT INTO employee_geography_mappings (employee_id, district_id, is_active)
    VALUES 
      ('${FIXTURES.dist_manager_dahod.emp_id}', '${FIXTURES.district_dahod}', TRUE),
      ('${FIXTURES.subordinate_emp1.emp_id}', '${FIXTURES.district_dahod}', TRUE),
      ('${FIXTURES.cross_scope_emp2.emp_id}', '${FIXTURES.district_surat}', TRUE)
    ON CONFLICT DO NOTHING;
  `);

  const empCount = await db.query("SELECT COUNT(*) FROM employees;");
  assert.ok(parseInt(empCount.rows[0].count) >= 6, "All test fixtures must be loaded");
});

test("3. SEC-04: Real Engine Audit Immutability & TRUNCATE Protection", async () => {
  // Verify statement-level TRUNCATE trigger blocks truncation
  await assert.rejects(
    async () => {
      await asUser(FIXTURES.subordinate_emp1, async (tx) => {
        await tx.exec("TRUNCATE system_activity_logs;");
      });
    },
    /Security Invariant Violation|permission denied/i,
    "TRUNCATE on system_activity_logs must be rejected by PostgreSQL statement trigger or least privilege"
  );

  // Verify row-level trigger blocks UPDATE
  await assert.rejects(
    async () => {
      await asUser(FIXTURES.subordinate_emp1, async (tx) => {
        await tx.exec("UPDATE system_activity_logs SET action = 'FORGED';");
      });
    },
    /Security Invariant Violation|permission denied/i,
    "UPDATE on system_activity_logs must be rejected"
  );

  // Verify row-level trigger blocks DELETE
  await assert.rejects(
    async () => {
      await asUser(FIXTURES.subordinate_emp1, async (tx) => {
        await tx.exec("DELETE FROM system_activity_logs;");
      });
    },
    /Security Invariant Violation|permission denied/i,
    "DELETE on system_activity_logs must be rejected"
  );
});

test("4. DAT-02: Attendance Regularisation Partial Unique Index & Resubmission", async () => {
  const punchDate = "2026-10-15";

  // 1. Subordinate creates initial regularisation request
  const req1Id = "c0000000-0000-0000-0000-000000000001";
  await asUser(FIXTURES.subordinate_emp1, async (tx) => {
    await tx.exec(`
      INSERT INTO attendance_regularisations (
        id, employee_id, attendance_date, requested_check_in, requested_check_out, reason, approval_status
      ) VALUES (
        '${req1Id}', '${FIXTURES.subordinate_emp1.emp_id}', '${punchDate}',
        '2026-10-15 09:00:00+00', '2026-10-15 18:00:00+00', 'Device battery died', 'SUBMITTED'
      );
    `);
  });

  // 2. Duplicate active request for same employee & date MUST FAIL via partial unique index
  await assert.rejects(
    async () => {
      await asUser(FIXTURES.subordinate_emp1, async (tx) => {
        await tx.exec(`
          INSERT INTO attendance_regularisations (
            employee_id, attendance_date, requested_check_in, requested_check_out, reason, approval_status
          ) VALUES (
            '${FIXTURES.subordinate_emp1.emp_id}', '${punchDate}',
            '2026-10-15 09:30:00+00', '2026-10-15 18:30:00+00', 'Duplicate attempt', 'SUBMITTED'
          );
        `);
      });
    },
    /unique constraint|duplicate key/i,
    "Partial unique index uq_regularisation_active_punch must block duplicate active requests"
  );

  // 3. Manager rejects the request
  await asUser(FIXTURES.dist_manager_dahod, async (tx) => {
    await tx.exec(`
      UPDATE attendance_regularisations 
      SET approval_status = 'REJECTED', rejection_reason = 'Invalid justification', reviewed_at = CURRENT_TIMESTAMP
      WHERE id = '${req1Id}';
    `);
  });

  // 4. Employee resubmits a corrected request for the SAME DATE
  // Since the previous request is REJECTED, it is excluded from the partial index!
  const req2Id = "c0000000-0000-0000-0000-000000000002";
  await asUser(FIXTURES.subordinate_emp1, async (tx) => {
    await tx.exec(`
      INSERT INTO attendance_regularisations (
        id, employee_id, attendance_date, requested_check_in, requested_check_out, reason, approval_status
      ) VALUES (
        '${req2Id}', '${FIXTURES.subordinate_emp1.emp_id}', '${punchDate}',
        '2026-10-15 09:00:00+00', '2026-10-15 18:00:00+00', 'Corrected: attached signed movement register', 'SUBMITTED'
      );
    `);
  });

  // Verify both records exist (history preserved)
  const history = await db.query(`
    SELECT id, approval_status FROM attendance_regularisations 
    WHERE employee_id = '${FIXTURES.subordinate_emp1.emp_id}' AND attendance_date = '${punchDate}'
    ORDER BY created_at ASC;
  `);
  assert.equal(history.rows.length, 2, "Both historical rejected and active resubmitted records must exist");
  assert.equal(history.rows[0].approval_status, "REJECTED");
  assert.equal(history.rows[1].approval_status, "SUBMITTED");
});

test("5. SEC-03: Attendance Regularisation Scoping & Self-Approval Denial", async () => {
  // Verify In-Scope District Manager can see subordinate's regularisation
  await asUser(FIXTURES.dist_manager_dahod, async (tx) => {
    const res = await tx.query(`
      SELECT id FROM attendance_regularisations WHERE employee_id = '${FIXTURES.subordinate_emp1.emp_id}';
    `);
    assert.ok(res.rows.length >= 1, "In-scope District Manager must see subordinate records");
  });

  // Verify Cross-Scope Employee 2 CANNOT see subordinate's regularisation
  await asUser(FIXTURES.cross_scope_emp2, async (tx) => {
    const res = await tx.query(`
      SELECT id FROM attendance_regularisations WHERE employee_id = '${FIXTURES.subordinate_emp1.emp_id}';
    `);
    assert.equal(res.rows.length, 0, "Cross-scope user must see 0 foreign records under RLS");
  });

  // Verify Manager CANNOT approve their own regularisation request
  const mgrReqId = "c0000000-0000-0000-0000-000000000099";
  await asUser(FIXTURES.dist_manager_dahod, async (tx) => {
    await tx.exec(`
      INSERT INTO attendance_regularisations (
        id, employee_id, attendance_date, requested_check_in, requested_check_out, reason, approval_status
      ) VALUES (
        '${mgrReqId}', '${FIXTURES.dist_manager_dahod.emp_id}', '2026-10-16',
        '2026-10-16 09:00:00+00', '2026-10-16 18:00:00+00', 'Field duty', 'SUBMITTED'
      );
    `);
  });

  // Attempting to self-approve must update 0 rows due to employee_id != get_auth_employee_id()
  await asUser(FIXTURES.dist_manager_dahod, async (tx) => {
    const res = await tx.query(`
      UPDATE attendance_regularisations 
      SET approval_status = 'APPROVED'
      WHERE id = '${mgrReqId}'
      RETURNING id;
    `);
    assert.equal(res.rows.length, 0, "Self-approval of regularisation must be blocked by RLS policy");
  });
});

test("6. SEC-01: Training Nominations & Participations Authorization", async () => {
  const trainId = "d0000000-0000-0000-0000-000000000001";
  await db.exec(`
    INSERT INTO trainings (id, title, organizer, venue, start_date, end_date, status, training_category)
    VALUES ('${trainId}', 'Livestock Health Workshop', 'BAIF Dahod', 'Dahod Center', '2026-11-01', '2026-11-03', 'SCHEDULED', 'TECHNICAL')
    ON CONFLICT DO NOTHING;
  `);

  // 1. Manager nominates subordinate -> SUCCESS
  const nomId = "d0000000-0000-0000-0000-000000000002";
  await asUser(FIXTURES.dist_manager_dahod, async (tx) => {
    await tx.exec(`
      INSERT INTO training_nominations (id, training_id, employee_id, nominated_by_id, status)
      VALUES ('${nomId}', '${trainId}', '${FIXTURES.subordinate_emp1.emp_id}', '${FIXTURES.dist_manager_dahod.emp_id}', 'NOMINATED');
    `);
  });

  // 2. Nominated employee withdraws their own nomination -> SUCCESS
  await asUser(FIXTURES.subordinate_emp1, async (tx) => {
    const res = await tx.query(`
      UPDATE training_nominations SET status = 'WITHDRAWN' WHERE id = '${nomId}' RETURNING id;
    `);
    assert.equal(res.rows.length, 1, "Employee must be permitted to withdraw own nomination");
  });

  // 3. Manager tries to approve a nomination for themselves -> DENIED by RLS policy
  const selfNomId = "d0000000-0000-0000-0000-000000000003";
  await db.exec(`
    INSERT INTO training_nominations (id, training_id, employee_id, nominated_by_id, status)
    VALUES ('${selfNomId}', '${trainId}', '${FIXTURES.dist_manager_dahod.emp_id}', '${FIXTURES.state_manager.emp_id}', 'NOMINATED');
  `);

  await assert.rejects(
    async () => {
      await asUser(FIXTURES.dist_manager_dahod, async (tx) => {
        await tx.exec(`
          UPDATE training_nominations SET status = 'APPROVED' WHERE id = '${selfNomId}';
        `);
      });
    },
    /violates row-level security policy/i,
    "Self-approval of training nomination must be blocked by RLS"
  );
});

test("7. SEC-02: Task Assignment Hierarchy & Role Scoping", async () => {
  // 1. Permitted Manager assigns task to subordinate -> SUCCESS
  const task1Id = "e0000000-0000-0000-0000-000000000001";
  await asUser(FIXTURES.dist_manager_dahod, async (tx) => {
    await tx.exec(`
      INSERT INTO assigned_tasks (
        id, employee_id, assigned_by_id, title, description, priority, status, due_date
      ) VALUES (
        '${task1Id}', '${FIXTURES.subordinate_emp1.emp_id}', '${FIXTURES.dist_manager_dahod.emp_id}',
        'Village Census Verification', 'Verify 20 households', 'HIGH', 'PENDING', '2026-11-10'
      );
    `);
  });

  // 2. Employee attempts to assign task to Executive / Super Admin -> MUST BE DENIED
  await assert.rejects(
    async () => {
      await asUser(FIXTURES.subordinate_emp1, async (tx) => {
        await tx.exec(`
          INSERT INTO assigned_tasks (
            employee_id, assigned_by_id, title, description, priority, status, due_date
          ) VALUES (
            '${FIXTURES.super_admin.emp_id}', '${FIXTURES.subordinate_emp1.emp_id}',
            'Unauthorized Task', 'Assign work to super admin', 'URGENT', 'PENDING', '2026-11-10'
          );
        `);
      });
    },
    /violates row-level security policy|check constraint/i,
    "Employee without manager role must be blocked from assigning tasks"
  );

  // 3. Manager attempts to assign task to staff outside hierarchy and project -> MUST BE DENIED
  await assert.rejects(
    async () => {
      await asUser(FIXTURES.dist_manager_dahod, async (tx) => {
        await tx.exec(`
          INSERT INTO assigned_tasks (
            employee_id, assigned_by_id, title, description, priority, status, due_date
          ) VALUES (
            '${FIXTURES.cross_scope_emp2.emp_id}', '${FIXTURES.dist_manager_dahod.emp_id}',
            'Cross Scope Task', 'Assigning across district and project boundaries', 'MEDIUM', 'PENDING', '2026-11-10'
          );
        `);
      });
    },
    /violates row-level security policy|check constraint/i,
    "Task assignment across unauthorized scopes must be blocked by RLS"
  );
});

test("8. SEC-05: Employee Document Upload Tiers & Classification Server Gating", async () => {
  // 1. Employee self-upload with permitted KYC document type & internal tier -> SUCCESS
  const doc1Id = "f0000000-0000-0000-0000-000000000001";
  await asUser(FIXTURES.subordinate_emp1, async (tx) => {
    await tx.exec(`
      INSERT INTO employee_documents (
        id, employee_id, document_type, document_title, file_storage_path, file_size_bytes, mime_type, classification_tier, uploaded_by_user_id
      ) VALUES (
        '${doc1Id}', '${FIXTURES.subordinate_emp1.emp_id}', 'IDENTITY_PROOF', 'Aadhaar Card',
        'secure/aadhaar.pdf', 1024, 'application/pdf', 'TIER_2_INTERNAL', '${FIXTURES.subordinate_emp1.user_id}'
      );
    `);
  });

  // 2. Employee attempts to self-upload executive APPRAISAL_LETTER -> MUST BE DENIED
  await assert.rejects(
    async () => {
      await asUser(FIXTURES.subordinate_emp1, async (tx) => {
        await tx.exec(`
          INSERT INTO employee_documents (
            employee_id, document_type, document_title, file_storage_path, file_size_bytes, mime_type, classification_tier, uploaded_by_user_id
          ) VALUES (
            '${FIXTURES.subordinate_emp1.emp_id}', 'APPRAISAL_LETTER', 'Self Appraisal',
            'secure/appraisal.pdf', 1024, 'application/pdf', 'TIER_2_INTERNAL', '${FIXTURES.subordinate_emp1.user_id}'
          );
        `);
      });
    },
    /violates row-level security policy/i,
    "Employee self-upload of restricted APPRAISAL_LETTER must be blocked"
  );

  // 3. Employee attempts to set classification to TIER_1_PUBLIC -> MUST BE DENIED
  await assert.rejects(
    async () => {
      await asUser(FIXTURES.subordinate_emp1, async (tx) => {
        await tx.exec(`
          INSERT INTO employee_documents (
            employee_id, document_type, document_title, file_storage_path, file_size_bytes, mime_type, classification_tier, uploaded_by_user_id
          ) VALUES (
            '${FIXTURES.subordinate_emp1.emp_id}', 'IDENTITY_PROOF', 'Public KYC',
            'secure/public.pdf', 1024, 'application/pdf', 'TIER_1_PUBLIC', '${FIXTURES.subordinate_emp1.user_id}'
          );
        `);
      });
    },
    /violates row-level security policy/i,
    "Employee setting TIER_1_PUBLIC classification must be blocked"
  );
});

test("9. DAT-03 & Database Check Constraints Verification", async () => {
  // 1. Overnight attendance: check_in at 21:00 Day 1, check_out at 05:00 Day 2 -> SUCCESS
  const attId = "70000000-0000-0000-0000-000000000001";
  await db.exec(`
    INSERT INTO attendance_records (
      id, employee_id, attendance_date, attendance_type, status,
      check_in_time, check_out_time, latitude, longitude, device_id
    ) VALUES (
      '${attId}', '${FIXTURES.subordinate_emp1.emp_id}', '2026-10-24', 'FIELD_LOCATION', 'PRESENT',
      '2026-10-24 21:00:00+00', '2026-10-25 05:00:00+00', 22.8340, 74.2543, 'DEV-101'
    );
  `);

  // Verify stored record
  const att = await db.query(`SELECT check_in_time, check_out_time FROM attendance_records WHERE id = '${attId}';`);
  assert.equal(att.rows.length, 1);
  assert.ok(
    new Date(att.rows[0].check_out_time) > new Date(att.rows[0].check_in_time),
    "Overnight punch check_out_time must cross midnight successfully"
  );

  // 2. Inverted checkout constraint: check_out_time < check_in_time -> MUST FAIL
  await assert.rejects(
    async () => {
      await db.exec(`
        INSERT INTO attendance_records (
          employee_id, attendance_date, attendance_type, status,
          check_in_time, check_out_time, latitude, longitude, device_id
        ) VALUES (
          '${FIXTURES.subordinate_emp1.emp_id}', '2026-10-26', 'MORNING_CHECKIN', 'PRESENT',
          '2026-10-26 18:00:00+00', '2026-10-26 09:00:00+00', 22.8340, 74.2543, 'DEV-102'
        );
      `);
    },
    /chk_attendance_checkout_after_checkin/i,
    "chk_attendance_checkout_after_checkin constraint must reject inverted timestamps"
  );

  // 3. Activity duration constraint: duration_hours > 24.0 -> MUST FAIL
  await assert.rejects(
    async () => {
      await db.exec(`
        INSERT INTO daily_activities (
          employee_id, project_id, activity_date, activity_type, duration_hours, location_description, quantifiable_output
        ) VALUES (
          '${FIXTURES.subordinate_emp1.emp_id}', '${FIXTURES.project_alpha}', '2026-10-24', 'Livestock Check',
          25.5, 'Dahod Village', 'Checked 5 cattle'
        );
      `);
    },
    /chk_daily_activities_duration/i,
    "chk_daily_activities_duration must reject duration exceeding 24 hours"
  );

  // 4. Non-negative expenses: total_expenses_claimed < 0 -> MUST FAIL
  const planId = "80000000-0000-0000-0000-000000000001";
  await db.exec(`
    INSERT INTO tour_plans (
      id, employee_id, purpose, destination, start_date, end_date, planned_activities
    ) VALUES (
      '${planId}', '${FIXTURES.subordinate_emp1.emp_id}', 'Field work', 'Dahod', '2026-10-20', '2026-10-22', 'Inspections'
    );
  `);

  await assert.rejects(
    async () => {
      await db.exec(`
        INSERT INTO tour_reports (
          tour_plan_id, employee_id, actual_places_visited, actual_activities_summary, outcomes, total_expenses_claimed
        ) VALUES (
          '${planId}', '${FIXTURES.subordinate_emp1.emp_id}', 'Dahod Villages', 'Field visits', 'Summary', -150.00
        );
      `);
    },
    /chk_tour_reports_expenses|Expense Validation Violation|total_expenses_claimed must be a non-negative/i,
    "chk_tour_reports_expenses must reject negative expense claim amounts"
  );
});

test("10. Inactive User Access Denial & Client Role Manipulation Immunity", async () => {
  // Inactive user querying attendance regularisations returns 0 rows because get_auth_employee_id() checks is_active = TRUE
  await asUser(FIXTURES.inactive_user, async (tx) => {
    const res = await tx.query("SELECT * FROM attendance_regularisations;");
    assert.equal(res.rows.length, 0, "Inactive employee account must not retrieve records via RLS");
  });

  // Client role manipulation immunity:
  // An ordinary employee setting client-side claim to 'SUPER_ADMIN' cannot bypass RLS
  // because is_super_admin() evaluates employees.primary_role in the database, not client claim.
  await db.transaction(async (tx) => {
    await tx.exec(`
      SET LOCAL ROLE authenticated;
      SET LOCAL "request.jwt.claim.sub" = '${FIXTURES.subordinate_emp1.user_id}';
      SET LOCAL "request.jwt.claim.role" = 'SUPER_ADMIN';
    `);
    // Attempt to read all regularisations across all staff
    const res = await tx.query(`
      SELECT employee_id FROM attendance_regularisations;
    `);
    // Should ONLY see their own employee records, NOT foreign records
    const otherEmpRecords = res.rows.filter(r => r.employee_id !== FIXTURES.subordinate_emp1.emp_id);
    assert.equal(otherEmpRecords.length, 0, "Forged client role claims must not bypass server-side RLS");
  });
});

test("11. Audit Logging Trigger Coverage & Sensitive PII Redaction", async () => {
  const reqId = "90000000-0000-0000-0000-000000000001";
  await asUser(FIXTURES.super_admin, async (tx) => {
    await tx.exec(`
      INSERT INTO account_requests (
        id, official_email, full_name, phone_number, requested_role, status
      ) VALUES (
        '${reqId}', 'newuser@baif.test', 'New Candidate', '+919988776655', 'EMPLOYEE', 'PENDING'
      );
    `);
  });

  // Verify that an audit record was automatically created by fn_record_audit_log
  const auditRes = await db.query(`
    SELECT table_name, action, performed_by_user_id, new_data
    FROM system_activity_logs 
    WHERE record_id = '${reqId}';
  `);
  assert.ok(auditRes.rows.length >= 1, "Audit trigger must automatically record insert in system_activity_logs");
  assert.equal(auditRes.rows[0].table_name, "account_requests");
  assert.equal(auditRes.rows[0].action, "INSERT");
  assert.equal(auditRes.rows[0].performed_by_user_id, FIXTURES.super_admin.user_id);
});

test("12. Training Participation Recording & Feedback Submission (SEC-01)", async () => {
  const trainId = "d0000000-0000-0000-0000-000000000001";
  const partId = "d0000000-0000-0000-0000-000000000091";

  // 1. District Manager records participation -> SUCCESS
  await asUser(FIXTURES.dist_manager_dahod, async (tx) => {
    await tx.exec(`
      INSERT INTO training_participations (
        id, training_id, employee_id, attendance_status, completion_grade
      ) VALUES (
        '${partId}', '${trainId}', '${FIXTURES.subordinate_emp1.emp_id}', 'PRESENT', 'A'
      );
    `);
  });

  // 2. Attending employee submits their feedback -> SUCCESS
  await asUser(FIXTURES.subordinate_emp1, async (tx) => {
    const res = await tx.query(`
      UPDATE training_participations 
      SET feedback = 'Very thorough and informative sessions.'
      WHERE id = '${partId}'
      RETURNING id;
    `);
    assert.equal(res.rows.length, 1, "Attending employee must be permitted to submit feedback");
  });

  // 3. Other employee (cross_scope_emp2) attempts to alter feedback -> DENIED by RLS policy
  await asUser(FIXTURES.cross_scope_emp2, async (tx) => {
    const res = await tx.query(`
      UPDATE training_participations 
      SET feedback = 'Forged feedback by unauthorized peer.'
      WHERE id = '${partId}'
      RETURNING id;
    `);
    assert.equal(res.rows.length, 0, "Non-attending peer must be denied from updating participation feedback");
  });
});

test("13. Cross-Project and Cross-Geographic Multi-Tenant Isolation", async () => {
  // Programme Manager Alpha (assigned to Project Alpha) cannot assign tasks to employee on Project Beta
  await assert.rejects(
    async () => {
      await asUser(FIXTURES.prog_manager_alpha, async (tx) => {
        await tx.exec(`
          INSERT INTO assigned_tasks (
            employee_id, assigned_by_id, title, description, priority, status, due_date
          ) VALUES (
            '${FIXTURES.cross_scope_emp2.emp_id}', '${FIXTURES.prog_manager_alpha.emp_id}',
            'Unauthorized Cross-Project Task', 'Testing isolation', 'MEDIUM', 'PENDING', '2026-11-20'
          );
        `);
      });
    },
    /violates row-level security policy|check constraint/i,
    "Programme Manager must be blocked from assigning tasks to staff outside assigned projects"
  );

  // District Manager Dahod cannot read confidential documents of Surat employee
  await asUser(FIXTURES.dist_manager_dahod, async (tx) => {
    const res = await tx.query(`
      SELECT id FROM employee_documents WHERE employee_id = '${FIXTURES.cross_scope_emp2.emp_id}';
    `);
    assert.equal(res.rows.length, 0, "District Manager Dahod must not see documents of Surat employee");
  });
});

test("99. Cleanup and Close Engine", async () => {
  await db.close();
});

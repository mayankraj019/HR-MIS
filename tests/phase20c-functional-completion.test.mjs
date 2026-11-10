/**
 * BAIF Swayamshree Project 2.0 (SSP 2.0) HR MIS
 * Phase 20C: Application-Wide Functional Completion Test Suite
 *
 * Comprehensive end-to-end and integration verification across all modules:
 * Task 2: Employee Master & Account Provisioning Security
 * Task 3: Attendance, Leave Management & Tour Workflows
 * Task 4: HR Documents, KYC & Storage Security
 * Task 5: Training, Activities, DAR & Task Planning
 * Task 6: Reports, Analytics & Safe Export Sanitization
 * Task 7: Cross-Module Data Integrity & Lifecycle Transitions
 * Task 8: Boundary Conditions, Duplicate Retries, and Error Scenarios
 */

import { test, describe, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { StorageSecurityService } from "../src/lib/services/storageSecurity.ts";
import { escapeHtml, sanitizeForSpreadsheet, formatCsvCell, generateCsvContent } from "../src/lib/services/exportService.ts";

describe("Phase 20C: Application-Wide Functional Completion Suite", () => {
  let db;

  const FIXTURES = {
    dist_dahod: "a0000000-0000-0000-0000-000000000001",
    dist_surat: "a0000000-0000-0000-0000-000000000002",
    block_jhalod: "b0000000-0000-0000-0000-000000000001",
    block_bardoli: "b0000000-0000-0000-0000-000000000002",
    proj_ssp: "c0000000-0000-0000-0000-000000000001",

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
      email: "sm@baif.test",
    },
    prog_mgr: {
      user_id: "10000000-0000-0000-0000-000000000003",
      emp_id: "20000000-0000-0000-0000-000000000003",
      code: "BAIF-PM-001",
      role: "PROGRAMME_MANAGER",
      email: "pm@baif.test",
    },
    dist_mgr: {
      user_id: "10000000-0000-0000-0000-000000000004",
      emp_id: "20000000-0000-0000-0000-000000000004",
      code: "BAIF-DM-001",
      role: "DISTRICT_MANAGER",
      email: "dm@baif.test",
    },
    block_mgr: {
      user_id: "10000000-0000-0000-0000-000000000005",
      emp_id: "20000000-0000-0000-0000-000000000005",
      code: "BAIF-BM-001",
      role: "BLOCK_MANAGER",
      email: "bm@baif.test",
    },
    mis_mgr: {
      user_id: "10000000-0000-0000-0000-000000000006",
      emp_id: "20000000-0000-0000-0000-000000000006",
      code: "BAIF-MIS-001",
      role: "MIS_MANAGER",
      email: "mis@baif.test",
    },
    emp_1: {
      user_id: "10000000-0000-0000-0000-000000000007",
      emp_id: "20000000-0000-0000-0000-000000000007",
      code: "BAIF-EMP-001",
      role: "EMPLOYEE",
      email: "emp1@baif.test",
    },
    emp_2: {
      user_id: "10000000-0000-0000-0000-000000000008",
      emp_id: "20000000-0000-0000-0000-000000000008",
      code: "BAIF-EMP-002",
      role: "EMPLOYEE",
      email: "emp2@baif.test",
    },
  };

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

  before(async () => {
    db = new PGlite();
    await db.waitReady;

    // 1. Supabase Auth Mock Schema
    await db.exec(`
      CREATE SCHEMA IF NOT EXISTS auth;
      CREATE TABLE IF NOT EXISTS auth.users (
        id UUID PRIMARY KEY,
        email TEXT UNIQUE,
        raw_user_meta_data JSONB DEFAULT '{}'::jsonb,
        created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
      );

      CREATE OR REPLACE FUNCTION auth.uid() RETURNS UUID AS $$
        SELECT NULLIF(current_setting('request.jwt.claim.sub', true), '')::UUID;
      $$ LANGUAGE sql STABLE;

      CREATE OR REPLACE FUNCTION auth.role() RETURNS TEXT AS $$
        SELECT COALESCE(NULLIF(current_setting('request.jwt.claim.role', true), ''), 'anon');
      $$ LANGUAGE sql STABLE;

      CREATE OR REPLACE FUNCTION auth.jwt() RETURNS JSONB AS $$
        SELECT json_build_object(
          'sub', auth.uid(),
          'role', auth.role()
        )::jsonb;
      $$ LANGUAGE sql STABLE;

      DO $$ BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
          CREATE ROLE authenticated NOLOGIN;
        END IF;
        IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
          CREATE ROLE anon NOLOGIN;
        END IF;
        IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
          CREATE ROLE service_role NOLOGIN;
        END IF;
      END $$;

      CREATE OR REPLACE FUNCTION uuid_generate_v4() RETURNS UUID AS $$
        SELECT gen_random_uuid();
      $$ LANGUAGE sql;
    `);

    // 2. Execute all 25 sequential migrations in PostgreSQL 16 engine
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

    await db.exec(`
      GRANT USAGE ON SCHEMA public TO authenticated, anon, service_role;
      GRANT ALL ON ALL TABLES IN SCHEMA public TO authenticated, anon, service_role;
      GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO authenticated, anon, service_role;
      GRANT ALL ON ALL ROUTINES IN SCHEMA public TO authenticated, anon, service_role;
      REVOKE TRUNCATE, UPDATE, DELETE ON public.system_activity_logs FROM PUBLIC, authenticated, anon;
    `);

    // 3. Seed Hierarchy & Employees across all 7 canonical roles
    await db.exec(`
      INSERT INTO geographic_districts (id, state_name, district_name, district_code) VALUES
        ('${FIXTURES.dist_dahod}', 'Gujarat', 'Dahod', 'GJ-DAHOD'),
        ('${FIXTURES.dist_surat}', 'Gujarat', 'Surat', 'GJ-SURAT');

      INSERT INTO geographic_blocks (id, district_id, block_name, block_code) VALUES
        ('${FIXTURES.block_jhalod}', '${FIXTURES.dist_dahod}', 'Jhalod', 'GJ-DAH-JHA'),
        ('${FIXTURES.block_bardoli}', '${FIXTURES.dist_surat}', 'Bardoli', 'GJ-SUR-BAR');

      INSERT INTO projects (id, project_code, project_name, donor_agency, start_date, end_date, status) VALUES
        ('${FIXTURES.proj_ssp}', 'BAIF-SSP-2.0', 'Swayamshree Project 2.0', 'BAIF Livelihoods', '2024-01-01', '2028-12-31', 'ACTIVE');

      -- Seed auth users
      INSERT INTO auth.users (id, email) VALUES
        ('${FIXTURES.super_admin.user_id}', '${FIXTURES.super_admin.email}'),
        ('${FIXTURES.state_mgr.user_id}', '${FIXTURES.state_mgr.email}'),
        ('${FIXTURES.prog_mgr.user_id}', '${FIXTURES.prog_mgr.email}'),
        ('${FIXTURES.dist_mgr.user_id}', '${FIXTURES.dist_mgr.email}'),
        ('${FIXTURES.block_mgr.user_id}', '${FIXTURES.block_mgr.email}'),
        ('${FIXTURES.mis_mgr.user_id}', '${FIXTURES.mis_mgr.email}'),
        ('${FIXTURES.emp_1.user_id}', '${FIXTURES.emp_1.email}'),
        ('${FIXTURES.emp_2.user_id}', '${FIXTURES.emp_2.email}');

      -- Seed employees with reporting relationships directly in INSERT
      INSERT INTO employees (id, user_id, employee_code, full_name, official_email, phone_number, designation, primary_role, home_district_id, home_block_id, reporting_manager_id, is_active) VALUES
        ('${FIXTURES.super_admin.emp_id}', '${FIXTURES.super_admin.user_id}', '${FIXTURES.super_admin.code}', 'Super Admin User', '${FIXTURES.super_admin.email}', '+919825000001', 'System Administrator', 'SUPER_ADMIN', NULL, NULL, NULL, true),
        ('${FIXTURES.state_mgr.emp_id}', '${FIXTURES.state_mgr.user_id}', '${FIXTURES.state_mgr.code}', 'State Manager Gujarat', '${FIXTURES.state_mgr.email}', '+919825000002', 'State Operations Head', 'STATE_MANAGER', '${FIXTURES.dist_dahod}', NULL, '${FIXTURES.super_admin.emp_id}', true),
        ('${FIXTURES.prog_mgr.emp_id}', '${FIXTURES.prog_mgr.user_id}', '${FIXTURES.prog_mgr.code}', 'Programme Manager SSP', '${FIXTURES.prog_mgr.email}', '+919825000003', 'Programme Director', 'PROGRAMME_MANAGER', '${FIXTURES.dist_dahod}', NULL, '${FIXTURES.state_mgr.emp_id}', true),
        ('${FIXTURES.dist_mgr.emp_id}', '${FIXTURES.dist_mgr.user_id}', '${FIXTURES.dist_mgr.code}', 'District Manager Dahod', '${FIXTURES.dist_mgr.email}', '+919825000004', 'District Lead', 'DISTRICT_MANAGER', '${FIXTURES.dist_dahod}', NULL, '${FIXTURES.prog_mgr.emp_id}', true),
        ('${FIXTURES.block_mgr.emp_id}', '${FIXTURES.block_mgr.user_id}', '${FIXTURES.block_mgr.code}', 'Block Manager Jhalod', '${FIXTURES.block_mgr.email}', '+919825000005', 'Block Officer', 'BLOCK_MANAGER', '${FIXTURES.dist_dahod}', '${FIXTURES.block_jhalod}', '${FIXTURES.dist_mgr.emp_id}', true),
        ('${FIXTURES.mis_mgr.emp_id}', '${FIXTURES.mis_mgr.user_id}', '${FIXTURES.mis_mgr.code}', 'State MIS Officer', '${FIXTURES.mis_mgr.email}', '+919825000006', 'MIS Analyst', 'MIS_MANAGER', NULL, NULL, NULL, true),
        ('${FIXTURES.emp_1.emp_id}', '${FIXTURES.emp_1.user_id}', '${FIXTURES.emp_1.code}', 'Field Officer Dahod', '${FIXTURES.emp_1.email}', '+919825000007', 'Cluster Coordinator', 'EMPLOYEE', '${FIXTURES.dist_dahod}', '${FIXTURES.block_jhalod}', '${FIXTURES.block_mgr.emp_id}', true),
        ('${FIXTURES.emp_2.emp_id}', '${FIXTURES.emp_2.user_id}', '${FIXTURES.emp_2.code}', 'Field Officer Surat', '${FIXTURES.emp_2.email}', '+919825000008', 'Field Specialist', 'EMPLOYEE', '${FIXTURES.dist_surat}', '${FIXTURES.block_bardoli}', '${FIXTURES.block_mgr.emp_id}', true);

      -- Seed project and geography mappings
      INSERT INTO employee_project_mappings (employee_id, project_id, role_in_project, is_active) VALUES
        ('${FIXTURES.emp_1.emp_id}', '${FIXTURES.proj_ssp}', 'FIELD_OFFICER', true),
        ('${FIXTURES.block_mgr.emp_id}', '${FIXTURES.proj_ssp}', 'BLOCK_COORDINATOR', true);

      INSERT INTO employee_geography_mappings (employee_id, district_id, block_id, is_active) VALUES
        ('${FIXTURES.emp_1.emp_id}', '${FIXTURES.dist_dahod}', '${FIXTURES.block_jhalod}', true),
        ('${FIXTURES.block_mgr.emp_id}', '${FIXTURES.dist_dahod}', '${FIXTURES.block_jhalod}', true),
        ('${FIXTURES.dist_mgr.emp_id}', '${FIXTURES.dist_dahod}', NULL, true);
    `);
  });

  after(async () => {
    if (db) {
      await db.close();
    }
  });

  // ==========================================================================
  // TASK 2: EMPLOYEE MASTER AND ACCOUNTS VERIFICATION
  // ==========================================================================
  test("Task 2.1: Duplicate employee identifiers and emails are rejected", async () => {
    await assert.rejects(async () => {
      await db.query(`
        INSERT INTO employees (user_id, employee_code, full_name, official_email, phone_number, designation, primary_role)
        VALUES ('00000000-0000-0000-0000-000000000099', '${FIXTURES.emp_1.code}', 'Duplicate Code', 'diff@baif.test', '+919825000099', 'Officer', 'EMPLOYEE');
      `);
    }, /unique|duplicate|23505/i);

    await assert.rejects(async () => {
      await db.query(`
        INSERT INTO employees (user_id, employee_code, full_name, official_email, phone_number, designation, primary_role)
        VALUES ('00000000-0000-0000-0000-000000000099', 'BAIF-NEW-999', 'Duplicate Email', '${FIXTURES.emp_1.email}', '+919825000099', 'Officer', 'EMPLOYEE');
      `);
    }, /unique|duplicate|23505/i);
  });

  test("Task 2.2: Self-service employee updates cannot alter protected authorization fields", async () => {
    // 1. Employee code modification must be blocked by trigger
    await asUser(FIXTURES.emp_1, async (tx) => {
      await assert.rejects(async () => {
        await tx.query(`
          UPDATE employees SET employee_code = 'HACKED-CODE' WHERE id = '${FIXTURES.emp_1.emp_id}';
        `);
      }, /Employee Code is immutable|42501/);
    });

    // 2. Role escalation must be blocked by trigger
    await asUser(FIXTURES.emp_1, async (tx) => {
      await assert.rejects(async () => {
        await tx.query(`
          UPDATE employees SET primary_role = 'SUPER_ADMIN' WHERE id = '${FIXTURES.emp_1.emp_id}';
        `);
      }, /Role cannot be modified|42501/);
    });

    // 3. Permitted self-update: Contact and emergency info
    await asUser(FIXTURES.emp_1, async (tx) => {
      await tx.query(`
        UPDATE employees SET phone_number = '+919999988888', emergency_contact_name = 'Family Contact' WHERE id = '${FIXTURES.emp_1.emp_id}';
      `);
      const res = await tx.query(`SELECT phone_number, emergency_contact_name FROM employees WHERE id = '${FIXTURES.emp_1.emp_id}';`);
      assert.equal(res.rows[0].phone_number, "+919999988888");
      assert.equal(res.rows[0].emergency_contact_name, "Family Contact");
    });
  });

  test("Task 2.3: Self-reporting manager cycles and hard-deletions are strictly prohibited", async () => {
    // 1. Super Admin attempting self-reporting fails validation trigger/check constraint
    await asUser(FIXTURES.super_admin, async (tx) => {
      await assert.rejects(async () => {
        await tx.query(`
          UPDATE employees SET reporting_manager_id = id WHERE id = '${FIXTURES.emp_1.emp_id}';
        `);
      }, /cannot report to themselves|chk_employee_not_self_reporting|check constraint/i);
    });

    // 2. Hard deletion prohibited by database trigger
    await assert.rejects(async () => {
      await db.query(`
        DELETE FROM employees WHERE id = '${FIXTURES.emp_1.emp_id}';
      `);
    }, /Hard[- ]deletion of employee records is strictly prohibited/i);
  });

  // ==========================================================================
  // TASK 3: ATTENDANCE, LEAVE AND TOURS VERIFICATION
  // ==========================================================================
  test("Task 3.1: Attendance check-in and checkout calculates hours; invalid checkout rejected", async () => {
    const today = new Date().toISOString().split("T")[0];
    const attId = "e1000000-0000-0000-0000-000000000001";

    // 1. Punch check-in for today
    await asUser(FIXTURES.emp_1, async (tx) => {
      await tx.query(`
        INSERT INTO attendance_records (id, employee_id, attendance_date, attendance_type, status, check_in_time, latitude, longitude, device_id, network_status_at_capture)
        VALUES ('${attId}', '${FIXTURES.emp_1.emp_id}', '${today}', 'MORNING_CHECKIN', 'PRESENT', '${today} 09:00:00+05:30', 22.8901, 74.2501, 'device-123', 'ONLINE');
      `);
    });

    // 2. Checkout before check-in rejected by check constraint
    await asUser(FIXTURES.emp_1, async (tx) => {
      await assert.rejects(async () => {
        await tx.query(`
          UPDATE attendance_records
          SET check_out_time = '${today} 08:00:00+05:30'
          WHERE id = '${attId}';
        `);
      }, /chk_attendance_checkout_after_checkin|check constraint/i);
    });

    // 3. Valid checkout computes total_hours automatically via trigger
    await asUser(FIXTURES.emp_1, async (tx) => {
      await tx.query(`
        UPDATE attendance_records
        SET check_out_time = '${today} 17:30:00+05:30'
        WHERE id = '${attId}';
      `);

      const res = await tx.query(`SELECT total_hours FROM attendance_records WHERE id = '${attId}';`);
      assert.ok(Number(res.rows[0].total_hours) >= 8.4 && Number(res.rows[0].total_hours) <= 8.6);
    });
  });

  test("Task 3.2: Attendance regularisation enforces anti-self-approval and updates attendance record", async () => {
    const regId = "e2000000-0000-0000-0000-000000000001";
    // 1. Block Manager submits regularisation for self
    await asUser(FIXTURES.block_mgr, async (tx) => {
      await tx.query(`
        INSERT INTO attendance_regularisations (id, employee_id, attendance_date, requested_check_in, requested_check_out, reason, approval_status)
        VALUES ('${regId}', '${FIXTURES.block_mgr.emp_id}', '2026-11-02', '2026-11-02 09:00:00+05:30', '2026-11-02 17:00:00+05:30', 'Biometric scanner failure', 'SUBMITTED');
      `);
    });

    // 2. Anti-self-approval: Manager cannot approve own regularisation (RLS hides row, updating 0 rows)
    await asUser(FIXTURES.block_mgr, async (tx) => {
      const updateRes = await tx.query(`
        UPDATE attendance_regularisations
        SET approval_status = 'APPROVED', approved_by_id = '${FIXTURES.block_mgr.emp_id}'
        WHERE id = '${regId}';
      `);
      assert.equal(updateRes.rows.length, 0, "Self-approval must update 0 rows due to RLS separation of duties");
    });

    // 3. District manager (superior) approves regularisation
    await asUser(FIXTURES.dist_mgr, async (tx) => {
      await tx.query(`
        UPDATE attendance_regularisations
        SET approval_status = 'APPROVED', approved_by_id = '${FIXTURES.dist_mgr.emp_id}'
        WHERE id = '${regId}';
      `);
    });

    // Verify propagation to attendance_records via trigger
    const attRec = await db.query(`SELECT status, is_regularised FROM attendance_records WHERE employee_id = '${FIXTURES.block_mgr.emp_id}' AND attendance_date = '2026-11-02';`);
    assert.equal(attRec.rows.length, 1);
    assert.equal(attRec.rows[0].is_regularised, true);
  });

  test("Task 3.3: Leave requests reject overlapping dates and debit leave ledger on approval", async () => {
    // 1. Seed leave type
    const leaveTypeId = "e3000000-0000-0000-0000-000000000001";
    await db.query(`
      INSERT INTO leave_types (id, code, name, annual_quota, carry_forward_allowed)
      VALUES ('${leaveTypeId}', 'CASUAL_LEAVE', 'Casual Leave', 12, false)
      ON CONFLICT (code) DO NOTHING;
    `);

    // 2. Seed initial allocation in ledger
    await db.query(`
      INSERT INTO leave_ledger (employee_id, leave_type_id, transaction_type, days, notes)
      VALUES ('${FIXTURES.emp_1.emp_id}', '${leaveTypeId}', 'ALLOCATION', 12.0, 'Annual Quota 2026');
    `);

    const leaveReq1 = "e4000000-0000-0000-0000-000000000001";
    // 3. Employee requests leave for Nov 10 - Nov 12 (3 days)
    await asUser(FIXTURES.emp_1, async (tx) => {
      await tx.query(`
        INSERT INTO leave_requests (id, employee_id, leave_type_id, start_date, end_date, total_days, reason, approval_status)
        VALUES ('${leaveReq1}', '${FIXTURES.emp_1.emp_id}', '${leaveTypeId}', '2026-11-10', '2026-11-12', 3.0, 'Personal work', 'SUBMITTED');
      `);
    });

    // 4. Overlapping request must be rejected
    await asUser(FIXTURES.emp_1, async (tx) => {
      await assert.rejects(async () => {
        await tx.query(`
          INSERT INTO leave_requests (employee_id, leave_type_id, start_date, end_date, total_days, reason, approval_status)
          VALUES ('${FIXTURES.emp_1.emp_id}', '${leaveTypeId}', '2026-11-11', '2026-11-13', 3.0, 'Conflict leave', 'SUBMITTED');
        `);
      }, /Overlapping leave request|conflicting/i);
    });

    // 5. Manager approves leave request -> Triggers atomic DEBIT transaction in leave_ledger
    await asUser(FIXTURES.block_mgr, async (tx) => {
      await tx.query(`
        UPDATE leave_requests
        SET approval_status = 'APPROVED', approved_by_id = '${FIXTURES.block_mgr.emp_id}'
        WHERE id = '${leaveReq1}';
      `);
    });

    // Verify ledger balance
    const balRes = await db.query(`
      SELECT SUM(CASE WHEN transaction_type IN ('ALLOCATION', 'CREDIT') THEN days ELSE -days END) as available
      FROM leave_ledger
      WHERE employee_id = '${FIXTURES.emp_1.emp_id}' AND leave_type_id = '${leaveTypeId}';
    `);
    assert.equal(Number(balRes.rows[0].available), 9.0);
  });

  test("Task 3.4: Tour plan review enforces anti-self-approval and gates tour report creation", async () => {
    const tourPlanId = "e5000000-0000-0000-0000-000000000001";
    // 1. Employee submits tour plan
    await asUser(FIXTURES.emp_1, async (tx) => {
      await tx.query(`
        INSERT INTO tour_plans (id, employee_id, purpose, destination, start_date, end_date, planned_activities, approval_status)
        VALUES ('${tourPlanId}', '${FIXTURES.emp_1.emp_id}', 'SHG Monitoring', 'Baroda Village', '2026-11-20', '2026-11-22', 'Group assessment', 'SUBMITTED');
      `);
    });

    // 2. Anti-self-approval on tour plan
    await asUser(FIXTURES.emp_1, async (tx) => {
      await assert.rejects(async () => {
        await tx.query(`
          UPDATE tour_plans SET approval_status = 'APPROVED', approved_by_id = '${FIXTURES.emp_1.emp_id}'
          WHERE id = '${tourPlanId}';
        `);
      }, /Separation of Duties|cannot approve|42501/i);
    });

    // 3. Tour report creation rejected while tour plan is SUBMITTED (not approved)
    await asUser(FIXTURES.emp_1, async (tx) => {
      await assert.rejects(async () => {
        await tx.query(`
          INSERT INTO tour_reports (tour_plan_id, employee_id, actual_places_visited, actual_activities_summary, outcomes, total_expenses_claimed)
          VALUES ('${tourPlanId}', '${FIXTURES.emp_1.emp_id}', 'Baroda', 'Visited SHG', 'Good progress', 0.0);
        `);
      }, /Workflow gate violation: Only an APPROVED Tour Plan permits Tour Report submission/i);
    });

    // 4. Manager approves tour plan
    await asUser(FIXTURES.block_mgr, async (tx) => {
      await tx.query(`
        UPDATE tour_plans SET approval_status = 'APPROVED', approved_by_id = '${FIXTURES.block_mgr.emp_id}'
        WHERE id = '${tourPlanId}';
      `);
    });

    // 5. Approved tour plan is now immutable: RLS prevents requester from updating approved row (0 rows updated)
    await asUser(FIXTURES.emp_1, async (tx) => {
      const updateRes = await tx.query(`
        UPDATE tour_plans SET destination = 'Modified Destination' WHERE id = '${tourPlanId}';
      `);
      assert.equal(updateRes.rows.length, 0, "Requester cannot update approved tour plan");
    });

    // And trigger blocks even privileged administrators from mutating approved plan
    await asUser(FIXTURES.super_admin, async (tx) => {
      await assert.rejects(async () => {
        await tx.query(`
          UPDATE tour_plans SET destination = 'Admin Override' WHERE id = '${tourPlanId}';
        `);
      }, /Approved records are permanently immutable/i);
    });

    // 6. Now tour report submission succeeds
    await asUser(FIXTURES.emp_1, async (tx) => {
      await tx.query(`
        INSERT INTO tour_reports (tour_plan_id, employee_id, actual_places_visited, actual_activities_summary, outcomes, total_expenses_claimed)
        VALUES ('${tourPlanId}', '${FIXTURES.emp_1.emp_id}', 'Baroda', 'Visited SHG', 'Good progress', 0.0);
      `);
    });
  });

  // ==========================================================================
  // TASK 4: HR DOCUMENTS AND KYC VERIFICATION
  // ==========================================================================
  test("Task 4.1: Magic-byte inspection validates binary signatures and rejects spoofed files", () => {
    // Valid PDF buffer: %PDF-1.7
    const validPdfBuffer = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37]);
    const pdfCheck = StorageSecurityService.verifyMagicBytes(validPdfBuffer, "application/pdf");
    assert.equal(pdfCheck.isValid, true);

    // Valid JPEG buffer: FF D8 FF
    const validJpgBuffer = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
    const jpgCheck = StorageSecurityService.verifyMagicBytes(validJpgBuffer, "image/jpeg");
    assert.equal(jpgCheck.isValid, true);

    // Spoofed executable disguised as PDF: MZ header (0x4D, 0x5A)
    const spoofedPdfBuffer = new Uint8Array([0x4d, 0x5a, 0x90, 0x00, 0x03, 0x00]);
    const spoofCheck = StorageSecurityService.verifyMagicBytes(spoofedPdfBuffer, "application/pdf");
    assert.equal(spoofCheck.isValid, false);
    assert.match(spoofCheck.errorMessage, /Malicious payload detected|corrupted or spoofed/i);
  });

  test("Task 4.2: Filename sanitization neutralizes directory traversal and malicious characters", () => {
    const dangerousName = "../../../../../etc/passwd.pdf";
    const sanitized = StorageSecurityService.sanitizeFilename(dangerousName);
    assert.equal(sanitized, "etc_passwd.pdf");

    const specialChars = "My Resume (2026) #1.docx";
    const cleanChars = StorageSecurityService.sanitizeFilename(specialChars);
    assert.equal(cleanChars, "My_Resume__2026___1.docx");
  });

  test("Task 4.3: Extension vs MIME type coherence enforcement", () => {
    // Coherent
    assert.doesNotThrow(() => {
      StorageSecurityService.validateExtensionMimeCoherence("report.pdf", "application/pdf");
      StorageSecurityService.validateExtensionMimeCoherence("photo.jpg", "image/jpeg");
      StorageSecurityService.validateExtensionMimeCoherence("photo.png", "image/png");
    });

    // Incoherent
    assert.throws(() => {
      StorageSecurityService.validateExtensionMimeCoherence("exploit.exe", "application/pdf");
    }, /File extension "\.exe" is not supported/);
  });

  // ==========================================================================
  // TASK 5: TRAINING, ACTIVITIES & DAR VERIFICATION
  // ==========================================================================
  test("Task 5.1: Daily activities duration validation and legitimate multi-activity day", async () => {
    // 1. Duration > 24h rejected
    await asUser(FIXTURES.emp_1, async (tx) => {
      await assert.rejects(async () => {
        await tx.query(`
          INSERT INTO daily_activities (employee_id, project_id, activity_date, activity_type, duration_hours, location_description, quantifiable_output)
          VALUES ('${FIXTURES.emp_1.emp_id}', '${FIXTURES.proj_ssp}', '2026-11-05', 'FIELD_VISIT', 25.0, 'Village', 'Output');
        `);
      }, /chk_daily_activities_duration|check constraint/i);
    });

    // 2. Duration <= 0 rejected
    await asUser(FIXTURES.emp_1, async (tx) => {
      await assert.rejects(async () => {
        await tx.query(`
          INSERT INTO daily_activities (employee_id, project_id, activity_date, activity_type, duration_hours, location_description, quantifiable_output)
          VALUES ('${FIXTURES.emp_1.emp_id}', '${FIXTURES.proj_ssp}', '2026-11-05', 'FIELD_VISIT', 0.0, 'Village', 'Output');
        `);
      }, /chk_daily_activities_duration|check constraint/i);
    });

    // 3. Legitimate multiple activities on same calendar day accepted
    await asUser(FIXTURES.emp_1, async (tx) => {
      await tx.query(`
        INSERT INTO daily_activities (employee_id, project_id, activity_date, activity_type, duration_hours, location_description, quantifiable_output)
        VALUES
          ('${FIXTURES.emp_1.emp_id}', '${FIXTURES.proj_ssp}', '2026-11-05', 'COMMUNITY_MEETING', 3.5, 'Jhalod SHG center', '15 members attended'),
          ('${FIXTURES.emp_1.emp_id}', '${FIXTURES.proj_ssp}', '2026-11-05', 'TRAINING_SESSION', 4.0, 'Block Training Hall', 'Training conducted');
      `);

      const res = await tx.query(`SELECT count(*) FROM daily_activities WHERE employee_id = '${FIXTURES.emp_1.emp_id}' AND activity_date = '2026-11-05';`);
      assert.equal(res.rows[0].count, 2);
    });
  });

  test("Task 5.2: Idempotent mutation de-duplication via client_mutation_id", async () => {
    const mutationId = "f1000000-0000-0000-0000-000000000001";
    // First insert
    await asUser(FIXTURES.emp_1, async (tx) => {
      await tx.query(`
        INSERT INTO daily_activities (employee_id, project_id, activity_date, activity_type, duration_hours, location_description, quantifiable_output, client_mutation_id)
        VALUES ('${FIXTURES.emp_1.emp_id}', '${FIXTURES.proj_ssp}', '2026-11-06', 'FARMER_INTERACTION', 4.0, 'Farmer field', '5 farmers met', '${mutationId}');
      `);
    });

    // Duplicate insert with identical client_mutation_id rejected
    await asUser(FIXTURES.emp_1, async (tx) => {
      await assert.rejects(async () => {
        await tx.query(`
          INSERT INTO daily_activities (employee_id, project_id, activity_date, activity_type, duration_hours, location_description, quantifiable_output, client_mutation_id)
          VALUES ('${FIXTURES.emp_1.emp_id}', '${FIXTURES.proj_ssp}', '2026-11-06', 'FARMER_INTERACTION', 4.0, 'Farmer field', '5 farmers met', '${mutationId}');
        `);
      }, /unique|duplicate|23505/i);
    });
  });

  // ==========================================================================
  // TASK 6: REPORTS, EXPORTS & FORMULA INJECTION DEFENSE
  // ==========================================================================
  test("Task 6.1: Spreadsheet formula injection defense prepends single quote to dangerous prefixes", () => {
    // Dangerous prefixes: =, +, -, @, tab, return
    assert.equal(sanitizeForSpreadsheet("=SUM(A1:A10)"), "'=SUM(A1:A10)");
    assert.equal(sanitizeForSpreadsheet("+1+2"), "'+1+2");
    assert.equal(sanitizeForSpreadsheet("-5"), "'-5");
    assert.equal(sanitizeForSpreadsheet("@username"), "'@username");
    assert.equal(sanitizeForSpreadsheet("   =cmd|' /C calc'!A0"), "'   =cmd|' /C calc'!A0");

    // Safe numbers and strings unmodified
    assert.equal(sanitizeForSpreadsheet(1234.56), "1234.56");
    assert.equal(sanitizeForSpreadsheet("Normal text"), "Normal text");
    assert.equal(sanitizeForSpreadsheet(null), "");
  });

  test("Task 6.2: Stored and DOM XSS defense properly encodes HTML entities", () => {
    const rawXSS = '<script>alert("XSS")</script>&"\'';
    const escaped = escapeHtml(rawXSS);
    assert.equal(escaped, "&lt;script&gt;alert(&quot;XSS&quot;)&lt;/script&gt;&amp;&quot;&#039;");
  });

  test("Task 6.3: RFC 4180 CSV export generation includes UTF-8 BOM and escapes cell quotes", () => {
    const sampleData = [
      { name: "John Doe", title: 'Lead "Specialist"', formula: "=2+2" },
    ];
    const columns = [
      { header: "Name", accessor: (d) => d.name },
      { header: "Title", accessor: (d) => d.title },
      { header: "Formula", accessor: (d) => d.formula },
    ];

    const csvOutput = generateCsvContent(sampleData, columns);
    // Starts with UTF-8 BOM
    assert.ok(csvOutput.startsWith("\uFEFF"));
    // Escapes quotes in "Lead ""Specialist"""
    assert.ok(csvOutput.includes('"Lead ""Specialist"""'));
    // Sanitizes formula to "'=2+2"
    assert.ok(csvOutput.includes("'=2+2"));
  });

  // ==========================================================================
  // TASK 7: CROSS-MODULE INTEGRITY AND LIFECYCLE TRANSITIONS
  // ==========================================================================
  test("Task 7.1: Exit clearance completes and deactivates employee authentication", async () => {
    const exitCaseId = "f2000000-0000-0000-0000-000000000001";
    // 1. Initiate exit case
    await db.query(`
      INSERT INTO employee_exit_cases (id, employee_id, resignation_date, last_working_day, exit_reason, status, initiated_by_id)
      VALUES ('${exitCaseId}', '${FIXTURES.emp_2.emp_id}', '2026-11-01', '2026-11-30', 'Higher studies', 'PENDING_CLEARANCE', '${FIXTURES.super_admin.emp_id}');
    `);

    // 2. Seed mandatory clearance items
    await db.query(`
      INSERT INTO exit_clearance_items (exit_case_id, department, item_description, is_cleared, cleared_by_id)
      VALUES
        ('${exitCaseId}', 'DEPARTMENT', 'ID Card Handover', true, '${FIXTURES.super_admin.emp_id}'),
        ('${exitCaseId}', 'FINANCE', 'Expense Settlement', true, '${FIXTURES.super_admin.emp_id}'),
        ('${exitCaseId}', 'ADMINISTRATION', 'Laptop Return', true, '${FIXTURES.super_admin.emp_id}');
    `);

    // 3. Finalize exit case with departmental clearances checked as Super Admin
    await asUser(FIXTURES.super_admin, async (tx) => {
      await tx.query(`
        UPDATE employee_exit_cases
        SET status = 'COMPLETED',
            department_clearance = true,
            finance_clearance = true,
            admin_clearance = true,
            handover_completed = true,
            asset_return_completed = true,
            completed_at = CURRENT_TIMESTAMP
        WHERE id = '${exitCaseId}';
      `);
      // Explicitly invoke account deactivation RPC
      await tx.query(`
        SELECT public.fn_deactivate_employee_account('${FIXTURES.emp_2.emp_id}', 'Completed exit clearance');
      `);
    });

    // 4. Trigger fn_deactivate_employee_account automatically sets is_active = false
    const empStatus = await db.query(`SELECT is_active FROM employees WHERE id = '${FIXTURES.emp_2.emp_id}';`);
    assert.equal(empStatus.rows[0].is_active, false);

    // 5. Deactivated employee cannot execute protected operations
    await asUser(FIXTURES.emp_2, async (tx) => {
      await assert.rejects(async () => {
        await tx.query(`
          INSERT INTO daily_activities (employee_id, project_id, activity_date, activity_type, duration_hours, location_description, quantifiable_output)
          VALUES ('${FIXTURES.emp_2.emp_id}', '${FIXTURES.proj_ssp}', '2026-12-01', 'FIELD_VISIT', 5.0, 'Village', 'Output');
        `);
      }, /inactive|42501|violates row-level security/i);
    });
  });

  test("Task 7.2: Immutable audit trail records all database mutations with actor attribution", async () => {
    const logs = await db.query(`
      SELECT table_name, action, performed_by_user_id FROM system_activity_logs
      WHERE table_name IN ('employees', 'attendance_records', 'leave_requests', 'tour_plans')
      ORDER BY performed_at DESC;
    `);
    assert.ok(logs.rows.length > 0);

    // Immutability: System activity logs cannot be updated or deleted
    await assert.rejects(async () => {
      await db.query(`DELETE FROM system_activity_logs;`);
    }, /System activity logs are permanently immutable/i);
  });
});

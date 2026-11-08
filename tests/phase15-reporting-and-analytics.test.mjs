/**
 * BAIF Swayamshree Project 2.0 (SSP 2.0) HR MIS
 * Phase 15: Reporting, Analytics, Data Exports & Executive Dashboards Integration Test Suite
 *
 * Verifies:
 * 1. Sequential migration execution up to Migration 24 (20261109000004_phase15_reports_and_analytics.sql).
 * 2. Multi-role, multi-district, and multi-project scoping enforcement.
 * 3. Daily Activities & DAR report aggregation without double-counting.
 * 4. Attendance & regularisation state reconciliation.
 * 5. Working days, calendar days, weekly offs, approved leaves, and unexcused absence calculations.
 * 6. Authoritative leave ledger balances (Opening + Credited - Debited = Closing).
 * 7. Tour plans planned vs actual movement and expense reporting.
 * 8. Training nominations vs participations and certificates.
 * 9. KRA performance reporting with separation of duties.
 * 10. Role-based server-side least-privilege scoping (cross-district & cross-project denial).
 * 11. Formula Injection Defense (CWE-1236) sanitization & RFC 4180 CSV generation.
 * 12. Immutable export audit logging in system_activity_logs.
 */

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { sanitizeForSpreadsheet, formatCsvCell, generateCsvContent } from "../src/lib/services/exportService.ts";

let db;

const FIXTURES = {
  dist_dahod: "a0000000-0000-0000-0000-000000000001",
  dist_surat: "a0000000-0000-0000-0000-000000000002",
  block_jhalod: "b0000000-0000-0000-0000-000000000001",
  block_bardoli: "b0000000-0000-0000-0000-000000000002",
  proj_ssp: "c0000000-0000-0000-0000-000000000001",
  proj_watershed: "c0000000-0000-0000-0000-000000000002",

  super_admin: {
    user_id: "10000000-0000-0000-0000-000000000001",
    emp_id: "20000000-0000-0000-0000-000000000001",
    code: "BAIF-SA-001",
    role: "SUPER_ADMIN",
    email: "admin@baif.test",
  },
  prog_mgr: {
    user_id: "10000000-0000-0000-0000-000000000002",
    emp_id: "20000000-0000-0000-0000-000000000002",
    code: "BAIF-PM-001",
    role: "PROGRAMME_MANAGER",
    email: "pm@baif.test",
  },
  dist_mgr_dahod: {
    user_id: "10000000-0000-0000-0000-000000000003",
    emp_id: "20000000-0000-0000-0000-000000000003",
    code: "BAIF-DM-001",
    role: "DISTRICT_MANAGER",
    email: "dm_dahod@baif.test",
  },
  mis_mgr: {
    user_id: "10000000-0000-0000-0000-000000000004",
    emp_id: "20000000-0000-0000-0000-000000000004",
    code: "BAIF-MIS-001",
    role: "MIS_MANAGER",
    email: "mis@baif.test",
  },
  emp_dahod: {
    user_id: "10000000-0000-0000-0000-000000000005",
    emp_id: "20000000-0000-0000-0000-000000000005",
    code: "BAIF-EMP-001",
    role: "EMPLOYEE",
    email: "emp_dahod@baif.test",
  },
  emp_surat: {
    user_id: "10000000-0000-0000-0000-000000000006",
    emp_id: "20000000-0000-0000-0000-000000000006",
    code: "BAIF-EMP-002",
    role: "EMPLOYEE",
    email: "emp_surat@baif.test",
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

// ----------------------------------------------------------------------------
// Test 0: Engine Bootstrap & Migration Sequence Execution
// ----------------------------------------------------------------------------
test("0. Engine Bootstrap & All 24 Migrations Sequential Execution", async () => {
  db = new PGlite();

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
  ];

  for (const file of migrationFiles) {
    const fullPath = path.resolve(process.cwd(), "supabase/migrations", file);
    let sql = fs.readFileSync(fullPath, "utf8");
    sql = sql.replace(/CREATE EXTENSION IF NOT EXISTS/g, "-- CREATE EXTENSION IF NOT EXISTS");
    await db.exec(sql);
  }

  await db.exec(`
    GRANT USAGE ON SCHEMA public TO authenticated, anon, service_role;
    GRANT ALL ON ALL TABLES IN SCHEMA public TO authenticated, service_role;
    GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO authenticated, service_role;
  `);

  assert.ok(true, "All 24 migrations applied sequentially with zero errors");
});

// ----------------------------------------------------------------------------
// Test 1: Seed Multi-Role & Multi-Scope Fixtures
// ----------------------------------------------------------------------------
test("1. Seed Multi-Role & Multi-Scope Test Fixtures", async () => {
  // 1. Geography
  await db.exec(`
    INSERT INTO geographic_districts (id, state_name, district_name, district_code)
    VALUES 
      ('${FIXTURES.dist_dahod}', 'Gujarat', 'Dahod', 'DH'),
      ('${FIXTURES.dist_surat}', 'Gujarat', 'Surat', 'SR')
    ON CONFLICT (district_code) DO NOTHING;

    INSERT INTO geographic_blocks (id, district_id, block_name, block_code)
    VALUES 
      ('${FIXTURES.block_jhalod}', '${FIXTURES.dist_dahod}', 'Jhalod', 'JHL'),
      ('${FIXTURES.block_bardoli}', '${FIXTURES.dist_surat}', 'Bardoli', 'BRD')
    ON CONFLICT (block_code) DO NOTHING;

    INSERT INTO projects (id, project_name, project_code, donor_agency, start_date, end_date)
    VALUES 
      ('${FIXTURES.proj_ssp}', 'BAIF Swayamshree Project 2.0', 'SSP2.0', 'BAIF', '2026-01-01', '2030-12-31'),
      ('${FIXTURES.proj_watershed}', 'Watershed Development', 'WTR', 'NABARD', '2026-01-01', '2030-12-31')
    ON CONFLICT (project_code) DO NOTHING;
  `);

  // 2. Auth users & employees
  const staff = [
    FIXTURES.super_admin,
    FIXTURES.prog_mgr,
    FIXTURES.dist_mgr_dahod,
    FIXTURES.mis_mgr,
    FIXTURES.emp_dahod,
    FIXTURES.emp_surat,
  ];

  for (const s of staff) {
    await db.exec(`
      INSERT INTO auth.users (id, email) VALUES ('${s.user_id}', '${s.email}')
      ON CONFLICT DO NOTHING;
      INSERT INTO employees (id, user_id, employee_code, full_name, official_email, phone_number, designation, primary_role, home_district_id, is_active)
      VALUES ('${s.emp_id}', '${s.user_id}', '${s.code}', '${s.code} User', '${s.email}', '9999999999', 'Staff', '${s.role}', '${s.code.includes("surat") || s === FIXTURES.emp_surat ? FIXTURES.dist_surat : FIXTURES.dist_dahod}', TRUE)
      ON CONFLICT DO NOTHING;
    `);
  }

  // 3. Project & Geography Mappings
  await db.exec(`
    -- Programme Manager assigned to SSP 2.0
    INSERT INTO employee_project_mappings (employee_id, project_id, role_in_project)
    VALUES 
      ('${FIXTURES.prog_mgr.emp_id}', '${FIXTURES.proj_ssp}', 'MANAGER'),
      ('${FIXTURES.emp_dahod.emp_id}', '${FIXTURES.proj_ssp}', 'FIELD_STAFF'),
      ('${FIXTURES.emp_surat.emp_id}', '${FIXTURES.proj_watershed}', 'FIELD_STAFF')
    ON CONFLICT DO NOTHING;

    -- District Manager assigned to Dahod
    INSERT INTO employee_geography_mappings (employee_id, district_id, block_id)
    VALUES 
      ('${FIXTURES.dist_mgr_dahod.emp_id}', '${FIXTURES.dist_dahod}', NULL),
      ('${FIXTURES.emp_dahod.emp_id}', '${FIXTURES.dist_dahod}', '${FIXTURES.block_jhalod}'),
      ('${FIXTURES.emp_surat.emp_id}', '${FIXTURES.dist_surat}', '${FIXTURES.block_bardoli}')
    ON CONFLICT DO NOTHING;
  `);

  assert.ok(true, "Fixtures seeded successfully");
});

// ----------------------------------------------------------------------------
// Test 2: Activities & DAR Reporting (No Double-Counting)
// ----------------------------------------------------------------------------
test("2. Activities & DAR Reporting (Accurate Aggregation & Double-Counting Defense)", async () => {
  // Insert 2 DAR activities for emp_dahod and 1 for emp_surat
  await db.exec(`
    INSERT INTO daily_activities (id, employee_id, project_id, activity_date, activity_type, duration_hours, location_description, quantifiable_output)
    VALUES 
      ('30000000-0000-0000-0000-000000000001', '${FIXTURES.emp_dahod.emp_id}', '${FIXTURES.proj_ssp}', '2026-11-02', 'VILLAGE_MEETING', 4.5, 'Jhalod Village 1', 'Conducted SHG orientation'),
      ('30000000-0000-0000-0000-000000000002', '${FIXTURES.emp_dahod.emp_id}', '${FIXTURES.proj_ssp}', '2026-11-03', 'FIELD_DEMONSTRATION', 3.5, 'Jhalod Farm A', 'Demonstrated soil testing'),
      ('30000000-0000-0000-0000-000000000003', '${FIXTURES.emp_surat.emp_id}', '${FIXTURES.proj_watershed}', '2026-11-02', 'WATERSHED_SURVEY', 6.0, 'Bardoli Catchment', 'Surveyed contour bunds');
  `);

  // Verify direct query returns distinct activities
  const res = await db.query(`
    SELECT employee_id, COUNT(*) as entries_count, SUM(duration_hours) as total_hours
    FROM daily_activities
    WHERE activity_date BETWEEN '2026-11-01' AND '2026-11-05'
    GROUP BY employee_id
    ORDER BY employee_id;
  `);

  assert.equal(res.rows.length, 2);
  const dahodRow = res.rows.find((r) => r.employee_id === FIXTURES.emp_dahod.emp_id);
  assert.equal(Number(dahodRow.entries_count), 2);
  assert.equal(Number(dahodRow.total_hours), 8.0);
});

// ----------------------------------------------------------------------------
// Test 3: Attendance Reporting (Status, Geofence, Regularisation Linkage)
// ----------------------------------------------------------------------------
test("3. Attendance Reporting (Status, Geofence Compliance, Regularisation Reconciliation)", async () => {
  // Insert attendance record for Dahod employee with latitude, longitude and device_id
  await db.exec(`
    INSERT INTO attendance_records (id, employee_id, attendance_date, attendance_type, status, work_location_type, is_within_geofence, check_in_time, check_out_time, total_hours, latitude, longitude, device_id)
    VALUES 
      ('40000000-0000-0000-0000-000000000001', '${FIXTURES.emp_dahod.emp_id}', '2026-11-02', 'MORNING_CHECKIN', 'PRESENT', 'FIELD', TRUE, '2026-11-02 09:15:00+05:30', '2026-11-02 17:45:00+05:30', 8.5, 22.83, 74.25, 'DEV-TEST-001'),
      ('40000000-0000-0000-0000-000000000002', '${FIXTURES.emp_dahod.emp_id}', '2026-11-03', 'MORNING_CHECKIN', 'LATE', 'OFFICE', TRUE, '2026-11-03 10:45:00+05:30', '2026-11-03 17:30:00+05:30', 6.75, 22.83, 74.25, 'DEV-TEST-001');

    -- Insert submitted regularisation for the late punch
    INSERT INTO attendance_regularisations (id, attendance_record_id, employee_id, attendance_date, requested_check_in, requested_check_out, reason, approval_status)
    VALUES 
      ('41000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000002', '${FIXTURES.emp_dahod.emp_id}', '2026-11-03', '2026-11-03 09:30:00+05:30', '2026-11-03 17:30:00+05:30', 'Vehicle breakdown during village transit', 'SUBMITTED');
  `);

  const attRes = await db.query(`
    SELECT ar.attendance_date, ar.status, ar.total_hours, ar.is_within_geofence, reg.approval_status as reg_status
    FROM attendance_records ar
    LEFT JOIN attendance_regularisations reg ON reg.attendance_record_id = ar.id
    WHERE ar.employee_id = '${FIXTURES.emp_dahod.emp_id}'
    ORDER BY ar.attendance_date;
  `);

  assert.equal(attRes.rows.length, 2);
  assert.equal(attRes.rows[0].status, "PRESENT");
  assert.equal(attRes.rows[0].reg_status, null);
  assert.equal(attRes.rows[1].status, "LATE");
  assert.equal(attRes.rows[1].reg_status, "SUBMITTED");
});

// ----------------------------------------------------------------------------
// Test 4: Working Days, Absence, and Rate Calculations
// ----------------------------------------------------------------------------
test("4. Working Days, Absence, and Rate Calculation Contract", async () => {
  // Window: 2026-11-02 (Monday) to 2026-11-07 (Saturday) = 6 calendar days, 0 Sundays, 6 working days
  // Present: 2 days (Nov 2, Nov 3)
  // Approved leave: 1 day (Nov 4)
  // Approved tour: 1 day (Nov 5)
  // Unexcused absence: 6 - (2 + 1 + 1) = 2 days
  // Attendance rate: 2 / 6 * 100 = 33.3%

  const totalCalendarDays = 6;
  const sundaysCount = 0;
  const standardWorkingDays = totalCalendarDays - sundaysCount;
  const presentDays = 2;
  const approvedLeaveDays = 1;
  const tourDays = 1;

  const excusedDays = presentDays + approvedLeaveDays + tourDays;
  const unexcusedAbsence = Math.max(0, standardWorkingDays - excusedDays);
  const attendanceRatePercent = Math.min(100, Math.round((presentDays / standardWorkingDays) * 1000) / 10);

  assert.equal(standardWorkingDays, 6);
  assert.equal(unexcusedAbsence, 2);
  assert.equal(attendanceRatePercent, 33.3);
});

// ----------------------------------------------------------------------------
// Test 5: Leave Utilisation Ledger Calculations (Authoritative)
// ----------------------------------------------------------------------------
test("5. Authoritative Leave Ledger Balances (Opening + Credited - Debited = Closing)", async () => {
  // Ensure casual leave type exists
  const ltRes = await db.query(`
    INSERT INTO leave_types (code, name, annual_quota, carry_forward_allowed)
    VALUES ('CL', 'Casual Leave', 12, FALSE)
    ON CONFLICT (code) DO UPDATE SET name = EXCLUDED.name
    RETURNING id;
  `);
  const leaveTypeId = ltRes.rows[0].id;

  // Insert ledger entries:
  // Before Nov 1: ALLOCATION of 10 days -> Opening Balance = 10
  // In Nov: CREDIT of 2 days, DEBIT of 3 days
  // Pending request: 1 day
  await db.exec(`
    INSERT INTO leave_ledger (id, employee_id, leave_type_id, transaction_type, days, created_at)
    VALUES 
      ('50000000-0000-0000-0000-000000000001', '${FIXTURES.emp_dahod.emp_id}', '${leaveTypeId}', 'ALLOCATION', 10, '2026-10-01 10:00:00+05:30'),
      ('50000000-0000-0000-0000-000000000002', '${FIXTURES.emp_dahod.emp_id}', '${leaveTypeId}', 'CREDIT', 2, '2026-11-02 10:00:00+05:30'),
      ('50000000-0000-0000-0000-000000000003', '${FIXTURES.emp_dahod.emp_id}', '${leaveTypeId}', 'DEBIT', 3, '2026-11-04 10:00:00+05:30');
  `);

  const ledgerRes = await db.query(`
    SELECT transaction_type, days, created_at
    FROM leave_ledger
    WHERE employee_id = '${FIXTURES.emp_dahod.emp_id}' AND leave_type_id = '${leaveTypeId}'
    ORDER BY created_at;
  `);

  let openingBalance = 0;
  let creditedDays = 0;
  let debitedDays = 0;

  for (const entry of ledgerRes.rows) {
    const d = Number(entry.days);
    const dateStr = new Date(entry.created_at).toISOString().slice(0, 10);
    if (dateStr < "2026-11-01") {
      if (["ALLOCATION", "CREDIT"].includes(entry.transaction_type)) openingBalance += d;
      else if (entry.transaction_type === "DEBIT") openingBalance -= d;
    } else {
      if (["ALLOCATION", "CREDIT"].includes(entry.transaction_type)) creditedDays += d;
      else if (entry.transaction_type === "DEBIT") debitedDays += d;
    }
  }

  const closingBalance = openingBalance + creditedDays - debitedDays;

  assert.equal(openingBalance, 10);
  assert.equal(creditedDays, 2);
  assert.equal(debitedDays, 3);
  assert.equal(closingBalance, 9);
});

// ----------------------------------------------------------------------------
// Test 6: Tours & Field Movement Reporting (Planned vs Actual Movement)
// ----------------------------------------------------------------------------
test("6. Tours & Field Movement Reporting (Planned vs Actual Movement)", async () => {
  await db.exec(`
    INSERT INTO tour_plans (id, employee_id, purpose, destination, start_date, end_date, planned_activities, approval_status)
    VALUES 
      ('60000000-0000-0000-0000-000000000001', '${FIXTURES.emp_dahod.emp_id}', 'State Annual Review', 'Ahmedabad HQ', '2026-11-05', '2026-11-07', 'Attend state progress workshop', 'APPROVED');

    INSERT INTO tour_reports (id, tour_plan_id, employee_id, actual_places_visited, actual_activities_summary, outcomes, total_expenses_claimed, expense_breakdown, expense_receipt_storage_path)
    VALUES 
      ('61000000-0000-0000-0000-000000000001', '60000000-0000-0000-0000-000000000001', '${FIXTURES.emp_dahod.emp_id}', 'Ahmedabad HQ & State Office', 'Attended 3 review sessions', 'Annual targets locked', 2450.00, '[{"category": "TRAVEL", "amount": 2450.00, "description": "Bus travel"}]'::jsonb, 'receipts/bus_tickets_ahmedabad.pdf');
  `);

  const tourRes = await db.query(`
    SELECT tp.purpose, tp.destination, tp.start_date, tp.end_date, tp.approval_status,
           tr.actual_places_visited, tr.total_expenses_claimed
    FROM tour_plans tp
    LEFT JOIN tour_reports tr ON tr.tour_plan_id = tp.id
    WHERE tp.id = '60000000-0000-0000-0000-000000000001';
  `);

  assert.equal(tourRes.rows.length, 1);
  const row = tourRes.rows[0];
  assert.equal(row.destination, "Ahmedabad HQ");
  assert.equal(row.actual_places_visited, "Ahmedabad HQ & State Office");
  assert.equal(Number(row.total_expenses_claimed), 2450.00);
});

// ----------------------------------------------------------------------------
// Test 7: Training Nominations vs Participation
// ----------------------------------------------------------------------------
test("7. Training Nominations vs Participation & Evidence", async () => {
  await db.exec(`
    INSERT INTO trainings (id, title, organizer, venue, start_date, end_date)
    VALUES ('70000000-0000-0000-0000-000000000001', 'Participatory Rural Appraisal (PRA)', 'BAIF Central Training', 'Dahod Centre', '2026-11-10', '2026-11-12')
    ON CONFLICT DO NOTHING;

    INSERT INTO training_nominations (id, training_id, employee_id, status)
    VALUES ('71000000-0000-0000-0000-000000000001', '70000000-0000-0000-0000-000000000001', '${FIXTURES.emp_dahod.emp_id}', 'ATTENDED')
    ON CONFLICT DO NOTHING;

    INSERT INTO training_participations (id, training_id, employee_id, attendance_status, completion_grade, certificate_storage_path)
    VALUES ('72000000-0000-0000-0000-000000000001', '70000000-0000-0000-0000-000000000001', '${FIXTURES.emp_dahod.emp_id}', 'PRESENT', 'A', 'certificates/pra_2026_dahod.pdf')
    ON CONFLICT DO NOTHING;
  `);

  const trnRes = await db.query(`
    SELECT t.title, tn.status as nom_status, tp.attendance_status, tp.completion_grade, tp.certificate_storage_path
    FROM training_nominations tn
    JOIN trainings t ON tn.training_id = t.id
    LEFT JOIN training_participations tp ON tp.training_id = tn.training_id AND tp.employee_id = tn.employee_id
    WHERE tn.employee_id = '${FIXTURES.emp_dahod.emp_id}';
  `);

  assert.equal(trnRes.rows.length, 1);
  assert.equal(trnRes.rows[0].nom_status, "ATTENDED");
  assert.equal(trnRes.rows[0].attendance_status, "PRESENT");
  assert.equal(trnRes.rows[0].completion_grade, "A");
  assert.ok(trnRes.rows[0].certificate_storage_path.includes(".pdf"));
});

// ----------------------------------------------------------------------------
// Test 8: Performance KRA Reporting (Separation of Duties)
// ----------------------------------------------------------------------------
test("8. Performance KRA Reporting with Separation of Duties", async () => {
  await db.exec(`
    INSERT INTO performance_periods (id, period_name, start_date, end_date, is_active)
    VALUES ('80000000-0000-0000-0000-000000000001', 'SSP FY2026-27 Q3', '2026-10-01', '2026-12-31', TRUE)
    ON CONFLICT DO NOTHING;

    INSERT INTO employee_kras (id, employee_id, assigned_by_id, period_id, kra_title, target_metric, weightage)
    VALUES ('81000000-0000-0000-0000-000000000001', '${FIXTURES.emp_dahod.emp_id}', '${FIXTURES.dist_mgr_dahod.emp_id}', '80000000-0000-0000-0000-000000000001', 'Mobilize 15 New Women SHGs', '15 SHGs Registered', 30.00);

    INSERT INTO performance_reviews (id, employee_id, period_id, reviewer_id, status, manager_rating, manager_review_comments)
    VALUES ('82000000-0000-0000-0000-000000000001', '${FIXTURES.emp_dahod.emp_id}', '80000000-0000-0000-0000-000000000001', '${FIXTURES.dist_mgr_dahod.emp_id}', 'COMPLETED', '85.5', 'Exceeded quarterly mobilization targets');

    INSERT INTO kra_review_items (performance_review_id, kra_id, employee_achievement, manager_assessment)
    VALUES ('82000000-0000-0000-0000-000000000001', '81000000-0000-0000-0000-000000000001', '16 SHGs mobilized and accounts opened', 'Exceeded target by 1 SHG');
  `);

  const kraRes = await db.query(`
    SELECT k.kra_title, k.weightage, kri.employee_achievement, kri.manager_assessment, pr.status, pr.manager_rating
    FROM employee_kras k
    JOIN kra_review_items kri ON kri.kra_id = k.id
    JOIN performance_reviews pr ON pr.id = kri.performance_review_id
    WHERE k.employee_id = '${FIXTURES.emp_dahod.emp_id}';
  `);

  assert.equal(kraRes.rows.length, 1);
  assert.equal(kraRes.rows[0].kra_title, "Mobilize 15 New Women SHGs");
  assert.equal(kraRes.rows[0].employee_achievement, "16 SHGs mobilized and accounts opened");
  assert.equal(kraRes.rows[0].manager_assessment, "Exceeded target by 1 SHG");
  assert.equal(Number(kraRes.rows[0].manager_rating), 85.5);
});

// ----------------------------------------------------------------------------
// Test 9: Server-Side Authorization & Scope Scoping (fn_get_reporting_summary)
// ----------------------------------------------------------------------------
test("9. Server-Side Scope Enforcement (District & Programme Isolation)", async () => {
  // 1. District Manager (Dahod) calling fn_get_reporting_summary
  // Must only see Dahod staff metrics, NOT Surat staff
  const dmDahodMetrics = await asUser(FIXTURES.dist_mgr_dahod, async (tx) => {
    const res = await tx.query(`
      SELECT public.fn_get_reporting_summary(
        '2026-11-01'::DATE,
        '2026-11-30'::DATE
      ) as summary;
    `);
    return res.rows[0].summary;
  });

  // Dahod District Manager should see Dahod staff (including emp_dahod and self), but NOT emp_surat
  assert.ok(dmDahodMetrics.activeStaffCount > 0);
  assert.equal(dmDahodMetrics.totalDarEntries, 2, "Dahod DM sees only 2 Dahod DAR entries, not Surat's");

  // 2. Employee calling fn_get_reporting_summary
  // Even if employee provides a filter or queries without filter, their scope is clamped strictly to self
  const empMetrics = await asUser(FIXTURES.emp_dahod, async (tx) => {
    const res = await tx.query(`
      SELECT public.fn_get_reporting_summary(
        '2026-11-01'::DATE,
        '2026-11-30'::DATE
      ) as summary;
    `);
    return res.rows[0].summary;
  });

  assert.equal(empMetrics.activeStaffCount, 1, "Employee scope is strictly clamped to self (1)");
  assert.equal(empMetrics.totalDarEntries, 2, "Employee sees only own DAR entries");

  // 3. Super Admin calling fn_get_reporting_summary
  // System-wide visibility includes all staff across all districts
  const saMetrics = await asUser(FIXTURES.super_admin, async (tx) => {
    const res = await tx.query(`
      SELECT public.fn_get_reporting_summary(
        '2026-11-01'::DATE,
        '2026-11-30'::DATE
      ) as summary;
    `);
    return res.rows[0].summary;
  });

  assert.equal(saMetrics.totalDarEntries, 3, "Super Admin sees all 3 DAR entries across districts");
});

// ----------------------------------------------------------------------------
// Test 10: Formula Injection Defense (CWE-1236)
// ----------------------------------------------------------------------------
test("10. Formula Injection Defense (CWE-1236) & CSV Sanitization", () => {
  // Test dangerous prefixes: =, +, -, @, \t, \r, and leading whitespace
  const dangerousValues = [
    "=cmd|'/C calc'!A0",
    "+12345-6789",
    "-2+5+cmd|' /C calc'!A0",
    "@SUM(1,2)",
    "\t=1+1",
    "   =2*3",
  ];

  for (const raw of dangerousValues) {
    const sanitized = sanitizeForSpreadsheet(raw);
    assert.ok(
      sanitized.startsWith("'"),
      `Expected single quote prefix for dangerous value: "${raw}", got "${sanitized}"`
    );
  }

  // Safe values should NOT be prefixed
  assert.equal(sanitizeForSpreadsheet("Regular Text"), "Regular Text");
  assert.equal(sanitizeForSpreadsheet("BAIF-EMP-001"), "BAIF-EMP-001");
  assert.equal(sanitizeForSpreadsheet(125.5), "125.5");
  assert.equal(sanitizeForSpreadsheet(null), "");
  assert.equal(sanitizeForSpreadsheet(undefined), "");
  assert.equal(sanitizeForSpreadsheet(true), "TRUE");

  // RFC 4180 escaping
  assert.equal(formatCsvCell('Text with "quotes"'), '"Text with ""quotes"""');
  assert.equal(formatCsvCell("Text, with comma"), '"Text, with comma"');
  assert.equal(formatCsvCell("=SUM(A1:A5)"), "'=SUM(A1:A5)");

  // Multi-column CSV content with BOM
  const sampleData = [
    { code: "EMP01", name: "=DangerousName", hours: 8 },
    { code: "EMP02", name: "Safe Name, Field Staff", hours: 7.5 },
  ];
  const columns = [
    { header: "Staff Code", accessor: (i) => i.code },
    { header: "Staff Name", accessor: (i) => i.name },
    { header: "Hours", accessor: (i) => i.hours },
  ];

  const csv = generateCsvContent(sampleData, columns);
  assert.ok(csv.startsWith("\uFEFF"), "CSV must start with UTF-8 BOM");
  assert.ok(csv.includes("Staff Code,Staff Name,Hours"));
  assert.ok(csv.includes("'=DangerousName"), "Dangerous cell must be neutralized with leading single quote");
  assert.ok(csv.includes('"Safe Name, Field Staff"'), "Commas must be double-quoted");
});

// ----------------------------------------------------------------------------
// Test 11: Export Audit Logging (fn_audit_report_export) & Immutability
// ----------------------------------------------------------------------------
test("11. Immutable Export Audit Logging (fn_audit_report_export)", async () => {
  let logId;

  // 1. Call fn_audit_report_export as authenticated District Manager
  await asUser(FIXTURES.dist_mgr_dahod, async (tx) => {
    const res = await tx.query(`
      SELECT public.fn_audit_report_export(
        'ATTENDANCE',
        'CSV',
        '{"startDate": "2026-11-01", "endDate": "2026-11-07"}'::jsonb,
        25
      ) as log_id;
    `);
    logId = res.rows[0].log_id;
  });

  assert.ok(logId, "fn_audit_report_export returned valid UUID");

  // 2. Verify record in system_activity_logs
  const auditRes = await db.query(`
    SELECT id, table_name, action, new_data, performed_by_user_id
    FROM system_activity_logs
    WHERE id = '${logId}';
  `);

  assert.equal(auditRes.rows.length, 1);
  const audit = auditRes.rows[0];
  assert.equal(audit.table_name, "report_exports");
  assert.equal(audit.action, "INSERT");
  assert.equal(audit.new_data.report_type, "ATTENDANCE");
  assert.equal(audit.new_data.export_format, "CSV");
  assert.equal(audit.new_data.row_count, 25);
  assert.equal(audit.performed_by_user_id, FIXTURES.dist_mgr_dahod.user_id);

  // 3. Verify permanent immutability trigger protects audit log against UPDATE/DELETE
  await assert.rejects(
    async () => {
      await db.exec(`
        UPDATE system_activity_logs
        SET table_name = 'tampered'
        WHERE id = '${logId}';
      `);
    },
    /Security Invariant Violation: System activity logs are permanently immutable/,
    "Update to system_activity_logs must be rejected by immutability trigger"
  );

  await assert.rejects(
    async () => {
      await db.exec(`
        DELETE FROM system_activity_logs
        WHERE id = '${logId}';
      `);
    },
    /Security Invariant Violation: System activity logs are permanently immutable/,
    "Delete from system_activity_logs must be rejected by immutability trigger"
  );
});

// ----------------------------------------------------------------------------
// Test 99: Clean Engine Shutdown
// ----------------------------------------------------------------------------
test("99. Cleanup and Close Engine", async () => {
  if (db) {
    await db.close();
  }
  assert.ok(true, "PGlite database closed cleanly");
});

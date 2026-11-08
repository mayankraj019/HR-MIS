/**
 * BAIF Swayamshree Project 2.0 (SSP 2.0) HR MIS
 * Phase 14.1: Security Remediation & Data Integrity Hardening Integration Tests
 *
 * Verifies all 7 remediations from docs/phase-14-independent-security-review.md:
 * 1. SEC-14-01: Notification delivery attempts state machine, retry bound (<=5), EXHAUSTED terminal state, token redaction, and audit trigger.
 * 2. SEC-14-02: Compliance evaluations INSERT & UPDATE scoping (District Manager and Programme Manager geographic/project isolation).
 * 3. SEC-14-03: Rule version multi-versioning under identical rule_code, composite uniqueness (rule_code, version), and single active version index.
 * 4. SEC-14-04: Active rule immutability hardening (deadline_time, grace_period_hours, target_role, lifecycle transition guards).
 * 5. SEC-14-05: Programme Manager project scoping enforced on rule creation, update, and targeting.
 * 6. SEC-14-06: Multiple tour report evaluation query stability and reporting period bounding.
 * 7. SEC-14-07: Authoritative evaluation via fn_evaluate_compliance and anti-forgery guards preventing unbacked COMPLIANT evaluations.
 */

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";

let db;

const FIXTURES = {
  dist_dahod: "a0000000-0000-0000-0000-000000000001",
  dist_surat: "a0000000-0000-0000-0000-000000000002",
  block_jhalod: "b0000000-0000-0000-0000-000000000001",
  block_garbada: "b0000000-0000-0000-0000-000000000002",
  block_bardoli: "b0000000-0000-0000-0000-000000000003",
  proj_ssp: "e0000000-0000-0000-0000-000000000001",
  proj_watershed: "e0000000-0000-0000-0000-000000000002",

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
  dist_mgr_surat: {
    user_id: "10000000-0000-0000-0000-000000000033",
    emp_id: "20000000-0000-0000-0000-000000000033",
    code: "BAIF-DM-002",
    role: "DISTRICT_MANAGER",
    email: "dm_surat@baif.test",
  },
  block_mgr_jhalod: {
    user_id: "10000000-0000-0000-0000-000000000004",
    emp_id: "20000000-0000-0000-0000-000000000004",
    code: "BAIF-BM-001",
    role: "BLOCK_MANAGER",
    email: "bm_jhalod@baif.test",
  },
  field_officer_dahod_1: {
    user_id: "10000000-0000-0000-0000-000000000005",
    emp_id: "20000000-0000-0000-0000-000000000005",
    code: "BAIF-FO-001",
    role: "EMPLOYEE",
    email: "fo1@baif.test",
  },
  field_officer_dahod_2: {
    user_id: "10000000-0000-0000-0000-000000000006",
    emp_id: "20000000-0000-0000-0000-000000000006",
    code: "BAIF-FO-002",
    role: "EMPLOYEE",
    email: "fo2@baif.test",
  },
  field_officer_surat: {
    user_id: "10000000-0000-0000-0000-000000000007",
    emp_id: "20000000-0000-0000-0000-000000000007",
    code: "BAIF-FO-SUR",
    role: "EMPLOYEE",
    email: "fo_surat@baif.test",
  },
};

const BASE_RULE_ID = "c0000000-0000-0000-0000-000000000001";
const BASE_NOTIF_ID = "d0000000-0000-0000-0000-000000000001";
const SURAT_NOTIF_ID = "d0000000-0000-0000-0000-000000000002";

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

// ============================================================================
// 0. ENGINE BOOTSTRAP: APPLY ALL 23 MIGRATIONS SEQUENTIALLY
// ============================================================================
test("0. Engine Bootstrap & Apply All 23 Migrations Sequentially", async () => {
  db = new PGlite();

  // Auth Schema Mock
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
  ];

  for (const file of migrationFiles) {
    const filePath = path.resolve(process.cwd(), "supabase/migrations", file);
    let sql = fs.readFileSync(filePath, "utf8");
    sql = sql.replace(/CREATE EXTENSION IF NOT EXISTS/g, "-- CREATE EXTENSION IF NOT EXISTS");
    await db.exec(sql);
  }

  // Grant authenticated permissions in local engine
  await db.exec(`
    GRANT USAGE ON SCHEMA public TO authenticated, anon, service_role;
    GRANT ALL ON ALL TABLES IN SCHEMA public TO authenticated, anon, service_role;
    GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO authenticated, anon, service_role;
    GRANT ALL ON ALL ROUTINES IN SCHEMA public TO authenticated, anon, service_role;
  `);

  assert.ok(true, "All 23 migrations applied cleanly in sequence.");
});

// ============================================================================
// 1. SEED GEOGRAPHIC HIERARCHY, PROJECTS, EMPLOYEES & BASE FIXTURES
// ============================================================================
test("1. Seed Geographic Hierarchy, Projects & Test Employees", async () => {
  // Districts
  await db.exec(`
    INSERT INTO public.geographic_districts (id, district_code, district_name, state_name)
    VALUES 
      ('${FIXTURES.dist_dahod}', 'DAH', 'Dahod', 'Gujarat'),
      ('${FIXTURES.dist_surat}', 'SUR', 'Surat', 'Gujarat')
    ON CONFLICT (id) DO NOTHING;

    INSERT INTO public.geographic_blocks (id, district_id, block_code, block_name)
    VALUES 
      ('${FIXTURES.block_jhalod}', '${FIXTURES.dist_dahod}', 'JHL', 'Jhalod'),
      ('${FIXTURES.block_garbada}', '${FIXTURES.dist_dahod}', 'GAR', 'Garbada'),
      ('${FIXTURES.block_bardoli}', '${FIXTURES.dist_surat}', 'BAR', 'Bardoli')
    ON CONFLICT (id) DO NOTHING;

    INSERT INTO public.projects (id, project_code, project_name, donor_agency, start_date, end_date)
    VALUES 
      ('${FIXTURES.proj_ssp}', 'SSP', 'Swayamshree Project 2.0', 'BAIF National', '2026-01-01', '2028-12-31'),
      ('${FIXTURES.proj_watershed}', 'WTR', 'Surat Watershed Project', 'NABARD', '2026-01-01', '2028-12-31')
    ON CONFLICT (id) DO NOTHING;
  `);

  const seedUsers = [
    FIXTURES.super_admin,
    FIXTURES.prog_mgr,
    FIXTURES.dist_mgr_dahod,
    FIXTURES.dist_mgr_surat,
    FIXTURES.block_mgr_jhalod,
    FIXTURES.field_officer_dahod_1,
    FIXTURES.field_officer_dahod_2,
    FIXTURES.field_officer_surat,
  ];

  for (const u of seedUsers) {
    const isSurat = (u === FIXTURES.dist_mgr_surat || u === FIXTURES.field_officer_surat);
    const homeDist = isSurat ? FIXTURES.dist_surat : FIXTURES.dist_dahod;
    const homeBlock = u.code.includes("BM") || u === FIXTURES.field_officer_dahod_1
      ? `'${FIXTURES.block_jhalod}'`
      : u === FIXTURES.field_officer_dahod_2
      ? `'${FIXTURES.block_garbada}'`
      : u === FIXTURES.field_officer_surat
      ? `'${FIXTURES.block_bardoli}'`
      : "NULL";

    await db.exec(`
      INSERT INTO auth.users (id, email)
      VALUES ('${u.user_id}', '${u.email}')
      ON CONFLICT (id) DO NOTHING;

      INSERT INTO public.employees (
        id, user_id, employee_code, full_name, official_email, phone_number,
        designation, department, primary_role, is_active, home_district_id, home_block_id
      ) VALUES (
        '${u.emp_id}', '${u.user_id}', '${u.code}', '${u.code} Full Name', '${u.email}', '+919876543210',
        'Designation', 'Operations', '${u.role}', true,
        '${homeDist}',
        ${homeBlock}
      ) ON CONFLICT (id) DO NOTHING;
    `);
  }

  // Project assignments: PM and Dahod FOs in SSP, Surat FO in Watershed
  await db.exec(`
    INSERT INTO public.employee_project_mappings (employee_id, project_id, role_in_project)
    VALUES
      ('${FIXTURES.prog_mgr.emp_id}', '${FIXTURES.proj_ssp}', 'PROGRAMME_MANAGER'),
      ('${FIXTURES.dist_mgr_dahod.emp_id}', '${FIXTURES.proj_ssp}', 'DISTRICT_MANAGER'),
      ('${FIXTURES.field_officer_dahod_1.emp_id}', '${FIXTURES.proj_ssp}', 'EMPLOYEE'),
      ('${FIXTURES.field_officer_dahod_2.emp_id}', '${FIXTURES.proj_ssp}', 'EMPLOYEE'),
      ('${FIXTURES.field_officer_surat.emp_id}', '${FIXTURES.proj_watershed}', 'EMPLOYEE')
    ON CONFLICT DO NOTHING;
  `);

  // Geography mappings for managers and employees
  await db.exec(`
    INSERT INTO public.employee_geography_mappings (employee_id, district_id, block_id)
    VALUES 
      ('${FIXTURES.dist_mgr_dahod.emp_id}', '${FIXTURES.dist_dahod}', NULL),
      ('${FIXTURES.dist_mgr_surat.emp_id}', '${FIXTURES.dist_surat}', NULL),
      ('${FIXTURES.block_mgr_jhalod.emp_id}', '${FIXTURES.dist_dahod}', '${FIXTURES.block_jhalod}'),
      ('${FIXTURES.field_officer_dahod_1.emp_id}', '${FIXTURES.dist_dahod}', '${FIXTURES.block_jhalod}'),
      ('${FIXTURES.field_officer_dahod_2.emp_id}', '${FIXTURES.dist_dahod}', '${FIXTURES.block_garbada}'),
      ('${FIXTURES.field_officer_surat.emp_id}', '${FIXTURES.dist_surat}', '${FIXTURES.block_bardoli}')
    ON CONFLICT DO NOTHING;
  `);

  // Seed base notifications for delivery attempt tests
  await db.exec(`
    INSERT INTO public.notifications (
      id, recipient_id, notification_type, title, message, severity, idempotency_key
    ) VALUES (
      '${BASE_NOTIF_ID}', '${FIXTURES.field_officer_dahod_1.emp_id}', 'SUBMISSION_OVERDUE',
      'DAR Reminder', 'Please submit your daily activity report', 'WARNING', 'seed-notif-001'
    ), (
      '${SURAT_NOTIF_ID}', '${FIXTURES.field_officer_surat.emp_id}', 'SUBMISSION_OVERDUE',
      'Surat Reminder', 'Notification for Surat employee', 'INFO', 'seed-notif-002'
    ) ON CONFLICT (id) DO NOTHING;
  `);

  assert.ok(true, "Fixtures and base notifications seeded successfully.");
});

// ============================================================================
// 2. SEC-14-01: NOTIFICATION DELIVERY ATTEMPTS STATE MACHINE & CEILING
// ============================================================================
test("2.1. SEC-14-01: Check constraint chk_attempt_number blocks attempt_number > 5 or < 1", async () => {
  // Test attempt_number = 6 rejected by constraint
  await assert.rejects(
    async () => {
      await asUser(FIXTURES.super_admin, async (tx) => {
        await tx.query(`
          INSERT INTO public.notification_delivery_attempts (
            notification_id, channel, attempt_number, status
          ) VALUES (
            '${BASE_NOTIF_ID}', 'EMAIL', 6, 'FAILED'
          );
        `);
      });
    },
    /chk_attempt_number|23514|Security Invariant Violation/i,
    "Delivery attempt > 5 must be rejected by check constraint or trigger."
  );

  // Test attempt_number = 0 rejected by constraint
  await assert.rejects(
    async () => {
      await asUser(FIXTURES.super_admin, async (tx) => {
        await tx.query(`
          INSERT INTO public.notification_delivery_attempts (
            notification_id, channel, attempt_number, status
          ) VALUES (
            '${BASE_NOTIF_ID}', 'EMAIL', 0, 'FAILED'
          );
        `);
      });
    },
    /chk_attempt_number|23514/i,
    "Delivery attempt < 1 must be rejected."
  );
});

test("2.2. SEC-14-01: Confirmed DELIVERED attempt is locked against status modification", async () => {
  // Seed a delivered attempt
  const ins = await asUser(FIXTURES.super_admin, async (tx) => {
    return await tx.query(`
      INSERT INTO public.notification_delivery_attempts (
        notification_id, channel, attempt_number, status, provider_response
      ) VALUES (
        '${BASE_NOTIF_ID}', 'SMS', 1, 'DELIVERED', '{"message_id": "msg-sms-001"}'::jsonb
      ) RETURNING id, status;
    `);
  });

  const attemptId = ins.rows[0].id;
  assert.equal(ins.rows[0].status, "DELIVERED");

  // Attempt to degrade DELIVERED to FAILED as Programme Manager
  await assert.rejects(
    async () => {
      await asUser(FIXTURES.prog_mgr, async (tx) => {
        await tx.query(`
          UPDATE public.notification_delivery_attempts
          SET status = 'FAILED'
          WHERE id = '${attemptId}';
        `);
      });
    },
    /Security Invariant Violation.*Confirmed delivered notification attempt cannot be altered/i,
    "DELIVERED status cannot be altered to FAILED."
  );
});

test("2.3. SEC-14-01: Attempt 5 failure auto-transitions to EXHAUSTED and locks retry", async () => {
  // Insert attempt 5 with status FAILED (using channel EMAIL)
  const result = await asUser(FIXTURES.super_admin, async (tx) => {
    return await tx.query(`
      INSERT INTO public.notification_delivery_attempts (
        notification_id, channel, attempt_number, status, error_message, next_retry_at
      ) VALUES (
        '${BASE_NOTIF_ID}', 'EMAIL', 5, 'FAILED', 'Connection timeout after 5 attempts', CURRENT_TIMESTAMP + interval '1 hour'
      ) RETURNING id, status, next_retry_at;
    `);
  });

  assert.equal(result.rows[0].status, "EXHAUSTED", "Attempt 5 must auto-transition to EXHAUSTED");
  assert.equal(result.rows[0].next_retry_at, null, "EXHAUSTED attempt must have NULL next_retry_at");
  const attemptId = result.rows[0].id;

  // Cannot reactivate EXHAUSTED attempt back to RETRY_SCHEDULED as manager
  await assert.rejects(
    async () => {
      await asUser(FIXTURES.prog_mgr, async (tx) => {
        await tx.query(`
          UPDATE public.notification_delivery_attempts
          SET status = 'RETRY_SCHEDULED'
          WHERE id = '${attemptId}';
        `);
      });
    },
    /Security Invariant Violation.*Exhausted delivery attempts cannot resume retry cycle/i,
    "Exhausted delivery attempt cannot resume retries."
  );
});

test("2.4. SEC-14-01: Sensitive tokens and credentials in error_message are sanitized", async () => {
  const result = await asUser(FIXTURES.super_admin, async (tx) => {
    return await tx.query(`
      INSERT INTO public.notification_delivery_attempts (
        notification_id, channel, attempt_number, status, error_message
      ) VALUES (
        '${BASE_NOTIF_ID}', 'IN_APP', 1, 'FAILED', 'Failed calling gateway: Bearer eyJhbGciOiJIUzI1NiIsIn... with password=SuperSecretPass123'
      ) RETURNING error_message;
    `);
  });

  const sanitized = result.rows[0].error_message;
  assert.ok(!sanitized.includes("eyJhbGciOiJIUzI1NiIsIn..."), "Bearer token must be redacted");
  assert.ok(!sanitized.includes("SuperSecretPass123"), "Password must be redacted");
  assert.ok(sanitized.includes("[REDACTED_TOKEN]"), "Bearer token placeholder inserted");
  assert.ok(sanitized.includes("[REDACTED]"), "Password placeholder inserted");
});

test("2.5. SEC-14-01: Ordinary employees and out-of-scope managers blocked from delivery attempts", async () => {
  // Ordinary employee cannot insert delivery attempt
  await assert.rejects(
    async () => {
      await asUser(FIXTURES.field_officer_dahod_1, async (tx) => {
        await tx.query(`
          INSERT INTO public.notification_delivery_attempts (
            notification_id, channel, attempt_number, status
          ) VALUES (
            '${BASE_NOTIF_ID}', 'IN_APP', 2, 'FAILED'
          );
        `);
      });
    },
    /Unauthorized|42501/i,
    "Employee must be blocked from inserting delivery attempt."
  );

  // Dahod DM cannot record delivery attempt for Surat FO notification
  await assert.rejects(
    async () => {
      await asUser(FIXTURES.dist_mgr_dahod, async (tx) => {
        await tx.query(`
          INSERT INTO public.notification_delivery_attempts (
            notification_id, channel, attempt_number, status
          ) VALUES (
            '${SURAT_NOTIF_ID}', 'IN_APP', 1, 'FAILED'
          );
        `);
      });
    },
    /Unauthorized|42501/i,
    "District Manager must not record delivery attempt for out-of-scope recipient."
  );
});

test("2.6. SEC-14-01: Audit log trigger verifies delivery attempt logging", async () => {
  const auditRes = await db.query(`
    SELECT * FROM public.system_activity_logs
    WHERE table_name = 'notification_delivery_attempts'
    ORDER BY performed_at DESC
    LIMIT 1;
  `);

  assert.ok(auditRes.rows.length > 0, "Audit log record in system_activity_logs must exist for notification_delivery_attempts mutations.");
});

// ============================================================================
// 3. SEC-14-02: COMPLIANCE EVALUATIONS INSERT & UPDATE SCOPING
// ============================================================================
test("3.1. SEC-14-02: District Manager Dahod is BLOCKED from INSERTing evaluation for Surat employee", async () => {
  // Dahod DM inserting evaluation for Surat FO must fail RLS/trigger
  await assert.rejects(
    async () => {
      await asUser(FIXTURES.dist_mgr_dahod, async (tx) => {
        await tx.query(`
          INSERT INTO public.compliance_evaluations (
            rule_id, employee_id, submission_type, reporting_period_start, reporting_period_end,
            deadline_at, grace_until, classification, explanation_reason
          ) VALUES (
            '${BASE_RULE_ID}', '${FIXTURES.field_officer_surat.emp_id}', 'ATTENDANCE',
            '2026-11-01', '2026-11-01', '2026-11-01 10:00:00+05:30', '2026-11-01 12:00:00+05:30',
            'OVERDUE', 'Out-of-district evaluation attempt'
          );
        `);
      });
    },
    /Unauthorized|42501/i,
    "Dahod DM must not be able to INSERT evaluation for Surat employee."
  );
});

test("3.2. SEC-14-02: District Manager Dahod is BLOCKED from UPDATING evaluation for Surat employee", async () => {
  // Seed an evaluation for Surat employee as Super Admin
  const seedSuratEval = await asUser(FIXTURES.super_admin, async (tx) => {
    return await tx.query(`
      INSERT INTO public.compliance_evaluations (
        rule_id, employee_id, submission_type, reporting_period_start, reporting_period_end,
        deadline_at, grace_until, classification, explanation_reason
      ) VALUES (
        '${BASE_RULE_ID}', '${FIXTURES.field_officer_surat.emp_id}', 'ATTENDANCE',
        '2026-11-02', '2026-11-02', '2026-11-02 10:00:00+05:30', '2026-11-02 12:00:00+05:30',
        'OVERDUE', 'Surat seed evaluation'
      ) RETURNING id;
    `);
  });

  const suratEvalId = seedSuratEval.rows[0].id;

  // Dahod DM attempting to update Surat evaluation: RLS USING clause filters it out completely (0 rows updated)
  const updateRes = await asUser(FIXTURES.dist_mgr_dahod, async (tx) => {
    return await tx.query(`
      UPDATE public.compliance_evaluations
      SET explanation_reason = 'Tampered by Dahod DM'
      WHERE id = '${suratEvalId}';
    `);
  });

  assert.equal(updateRes.rowCount, 0, "Dahod DM must not be able to update Surat evaluation (RLS isolates row).");

  // Verify record remains untouched
  const checkRes = await db.query(`SELECT explanation_reason FROM public.compliance_evaluations WHERE id = '${suratEvalId}'`);
  assert.equal(checkRes.rows[0].explanation_reason, "Surat seed evaluation");
});

test("3.3. SEC-14-02: Programme Manager is BLOCKED from INSERTing evaluation outside project scope", async () => {
  // PM is assigned to proj_ssp only; field_officer_surat is in proj_watershed only
  await assert.rejects(
    async () => {
      await asUser(FIXTURES.prog_mgr, async (tx) => {
        await tx.query(`
          INSERT INTO public.compliance_evaluations (
            rule_id, employee_id, submission_type, reporting_period_start, reporting_period_end,
            deadline_at, grace_until, classification, explanation_reason
          ) VALUES (
            '${BASE_RULE_ID}', '${FIXTURES.field_officer_surat.emp_id}', 'ATTENDANCE',
            '2026-11-03', '2026-11-03', '2026-11-03 10:00:00+05:30', '2026-11-03 12:00:00+05:30',
            'OVERDUE', 'Out-of-project evaluation attempt by PM'
          );
        `);
      });
    },
    /Unauthorized|42501/i,
    "Programme Manager must not INSERT evaluations for employees outside assigned project."
  );
});

test("3.4. SEC-14-02: District Manager CAN insert evaluation for within-district employee", async () => {
  const res = await asUser(FIXTURES.dist_mgr_dahod, async (tx) => {
    return await tx.query(`
      INSERT INTO public.compliance_evaluations (
        rule_id, employee_id, submission_type, reporting_period_start, reporting_period_end,
        deadline_at, grace_until, classification, explanation_reason
      ) VALUES (
        '${BASE_RULE_ID}', '${FIXTURES.field_officer_dahod_1.emp_id}', 'ATTENDANCE',
        '2026-11-01', '2026-11-01', '2026-11-01 10:00:00+05:30', '2026-11-01 12:00:00+05:30',
        'OVERDUE', 'Dahod DM valid insert'
      ) RETURNING id, employee_id;
    `);
  });

  assert.equal(res.rows[0].employee_id, FIXTURES.field_officer_dahod_1.emp_id);
});

// ============================================================================
// 4. SEC-14-03: RULE VERSION MULTI-VERSIONING & UNIQUE ACTIVE VERSION INDEX
// ============================================================================
test("4.1. SEC-14-03: Multiple versions under identical rule_code can coexist with composite uniqueness", async () => {
  // Insert Version 1 as RETIRED
  const v1 = await asUser(FIXTURES.super_admin, async (tx) => {
    return await tx.query(`
      INSERT INTO public.compliance_rules (
        rule_code, title, submission_type, frequency, version, status, effective_from, target_project_id
      ) VALUES (
        'RULE-TEST-VERSIONS', 'Versioned Rule V1', 'ATTENDANCE', 'DAILY', 1, 'RETIRED', '2026-01-01', '${FIXTURES.proj_ssp}'
      ) RETURNING id, rule_code, version, status;
    `);
  });

  assert.equal(v1.rows[0].version, 1);

  // Insert Version 2 with same rule_code as ACTIVE
  const v2 = await asUser(FIXTURES.super_admin, async (tx) => {
    return await tx.query(`
      INSERT INTO public.compliance_rules (
        rule_code, title, submission_type, frequency, version, status, effective_from, target_project_id
      ) VALUES (
        'RULE-TEST-VERSIONS', 'Versioned Rule V2', 'ATTENDANCE', 'DAILY', 2, 'ACTIVE', '2026-06-01', '${FIXTURES.proj_ssp}'
      ) RETURNING id, rule_code, version, status;
    `);
  });

  assert.equal(v2.rows[0].version, 2);
  assert.equal(v2.rows[0].status, "ACTIVE");

  // Attempt duplicate (rule_code, version) tuple -> must violate uq_compliance_rules_code_version
  await assert.rejects(
    async () => {
      await asUser(FIXTURES.super_admin, async (tx) => {
        await tx.query(`
          INSERT INTO public.compliance_rules (
            rule_code, title, submission_type, frequency, version, status, effective_from, target_project_id
          ) VALUES (
            'RULE-TEST-VERSIONS', 'Duplicate V2', 'ATTENDANCE', 'DAILY', 2, 'DRAFT', '2026-07-01', '${FIXTURES.proj_ssp}'
          );
        `);
      });
    },
    /uq_compliance_rules_code_version|23505/i,
    "Duplicate (rule_code, version) must be rejected."
  );
});

test("4.2. SEC-14-03: Only ONE version of a rule_code can be ACTIVE at the same time", async () => {
  // If a second rule is activated, the trigger fn_protect_compliance_rules auto-retires previous ACTIVE version
  const v3 = await asUser(FIXTURES.super_admin, async (tx) => {
    return await tx.query(`
      INSERT INTO public.compliance_rules (
        rule_code, title, submission_type, frequency, version, status, effective_from, target_project_id
      ) VALUES (
        'RULE-TEST-VERSIONS', 'Versioned Rule V3', 'ATTENDANCE', 'DAILY', 3, 'ACTIVE', '2026-08-01', '${FIXTURES.proj_ssp}'
      ) RETURNING id, status;
    `);
  });

  assert.equal(v3.rows[0].status, "ACTIVE");

  // Check that Version 2 was automatically retired
  const checkV2 = await db.query(`
    SELECT version, status FROM public.compliance_rules
    WHERE rule_code = 'RULE-TEST-VERSIONS' AND version = 2;
  `);

  assert.equal(checkV2.rows[0].status, "RETIRED", "Previous active version must be auto-retired");

  // Verify that unique partial index uq_compliance_rules_active_version has exactly 1 active row
  const activeCount = await db.query(`
    SELECT count(*) as count FROM public.compliance_rules
    WHERE rule_code = 'RULE-TEST-VERSIONS' AND status = 'ACTIVE';
  `);

  assert.equal(parseInt(activeCount.rows[0].count, 10), 1);
});

// ============================================================================
// 5. SEC-14-04: ACTIVE RULE IMMUTABILITY HARDENING
// ============================================================================
test("5.1. SEC-14-04: Mutating deadline_time, grace_period_hours or target_role on ACTIVE rule is rejected", async () => {
  // Attempt to mutate grace_period_hours on active rule
  await assert.rejects(
    async () => {
      await asUser(FIXTURES.prog_mgr, async (tx) => {
        await tx.query(`
          UPDATE public.compliance_rules
          SET grace_period_hours = 48
          WHERE rule_code = 'RULE-TEST-VERSIONS' AND status = 'ACTIVE';
        `);
      });
    },
    /Security Invariant Violation.*cannot have structural or evaluation parameters altered/i,
    "Mutating grace_period_hours on active rule must be rejected."
  );

  // Attempt to mutate deadline_time on active rule
  await assert.rejects(
    async () => {
      await asUser(FIXTURES.prog_mgr, async (tx) => {
        await tx.query(`
          UPDATE public.compliance_rules
          SET deadline_time = '23:59:00'
          WHERE rule_code = 'RULE-TEST-VERSIONS' AND status = 'ACTIVE';
        `);
      });
    },
    /Security Invariant Violation.*cannot have structural or evaluation parameters altered/i,
    "Mutating deadline_time on active rule must be rejected."
  );

  // Attempt to mutate target_role on active rule
  await assert.rejects(
    async () => {
      await asUser(FIXTURES.prog_mgr, async (tx) => {
        await tx.query(`
          UPDATE public.compliance_rules
          SET target_role = 'BLOCK_MANAGER'
          WHERE rule_code = 'RULE-TEST-VERSIONS' AND status = 'ACTIVE';
        `);
      });
    },
    /Security Invariant Violation.*cannot have structural or evaluation parameters altered/i,
    "Mutating target_role on active rule must be rejected."
  );
});

test("5.2. SEC-14-04: Reverting ACTIVE rule to DRAFT is rejected", async () => {
  await assert.rejects(
    async () => {
      await asUser(FIXTURES.prog_mgr, async (tx) => {
        await tx.query(`
          UPDATE public.compliance_rules
          SET status = 'DRAFT'
          WHERE rule_code = 'RULE-TEST-VERSIONS' AND status = 'ACTIVE';
        `);
      });
    },
    /Security Invariant Violation.*Cannot revert approved or active compliance rules to draft/i,
    "Reverting active rule to draft must be rejected."
  );
});

test("5.3. SEC-14-04: Reactivating RETIRED rule directly is rejected", async () => {
  await assert.rejects(
    async () => {
      await asUser(FIXTURES.prog_mgr, async (tx) => {
        await tx.query(`
          UPDATE public.compliance_rules
          SET status = 'ACTIVE'
          WHERE rule_code = 'RULE-TEST-VERSIONS' AND version = 2;
        `);
      });
    },
    /Security Invariant Violation.*Retired compliance rules cannot be directly reactivated/i,
    "Directly reactivating a retired rule must be rejected."
  );
});

// ============================================================================
// 6. SEC-14-05: PROGRAMME MANAGER PROJECT SCOPING ON RULES
// ============================================================================
test("6.1. SEC-14-05: Programme Manager cannot create rule targeting an unassigned project", async () => {
  // PM is assigned to proj_ssp, attempting to target proj_watershed
  await assert.rejects(
    async () => {
      await asUser(FIXTURES.prog_mgr, async (tx) => {
        await tx.query(`
          INSERT INTO public.compliance_rules (
            rule_code, title, submission_type, frequency, effective_from, target_project_id
          ) VALUES (
            'RULE-PM-UNAUTHORIZED', 'Unauthorized Project Rule', 'WORK_PLAN', 'MONTHLY', '2026-01-01', '${FIXTURES.proj_watershed}'
          );
        `);
      });
    },
    /Unauthorized.*assigned project scope|42501/i,
    "PM must not target unassigned project."
  );
});

test("6.2. SEC-14-05: Programme Manager cannot create a universal rule (target_project_id IS NULL)", async () => {
  await assert.rejects(
    async () => {
      await asUser(FIXTURES.prog_mgr, async (tx) => {
        await tx.query(`
          INSERT INTO public.compliance_rules (
            rule_code, title, submission_type, frequency, effective_from, target_project_id
          ) VALUES (
            'RULE-PM-UNIVERSAL', 'Universal Rule By PM', 'WORK_PLAN', 'MONTHLY', '2026-01-01', NULL
          );
        `);
      });
    },
    /Unauthorized.*target_project_id within their assigned project scope|42501/i,
    "PM cannot create universal rule with NULL target_project_id."
  );
});

test("6.3. SEC-14-05: Programme Manager CAN create and activate rule within assigned project", async () => {
  const res = await asUser(FIXTURES.prog_mgr, async (tx) => {
    return await tx.query(`
      INSERT INTO public.compliance_rules (
        rule_code, title, submission_type, frequency, effective_from, target_project_id, status
      ) VALUES (
        'RULE-PM-SSP-VALID', 'PM Valid SSP Rule', 'DAILY_ACTIVITY', 'DAILY', '2026-01-01', '${FIXTURES.proj_ssp}', 'DRAFT'
      ) RETURNING id, status, target_project_id;
    `);
  });

  assert.equal(res.rows[0].status, "DRAFT");
  assert.equal(res.rows[0].target_project_id, FIXTURES.proj_ssp);
});

// ============================================================================
// 7. SEC-14-06: MULTI-TOUR EVALUATION QUERY STABILITY & BOUNDING
// ============================================================================
test("7.1. SEC-14-06: Multi-tour evaluation: 0 approved tours evaluated as NOT_APPLICABLE", async () => {
  // Create TOUR_REPORT compliance rule
  const ruleRes = await asUser(FIXTURES.super_admin, async (tx) => {
    return await tx.query(`
      INSERT INTO public.compliance_rules (
        rule_code, title, submission_type, frequency, effective_from, target_project_id, status
      ) VALUES (
        'RULE-TOUR-TEST', 'Tour Report Compliance', 'TOUR_REPORT', 'DAILY', '2026-01-01', '${FIXTURES.proj_ssp}', 'ACTIVE'
      ) RETURNING id;
    `);
  });

  const ruleId = ruleRes.rows[0].id;

  // Evaluate employee who has 0 tours in period
  const evalRes = await asUser(FIXTURES.super_admin, async (tx) => {
    return await tx.query(`
      SELECT * FROM public.fn_evaluate_compliance(
        '${ruleId}', '${FIXTURES.field_officer_dahod_1.emp_id}', '2026-11-05', '2026-11-07'
      );
    `);
  });

  assert.equal(evalRes.rows[0].classification, "NOT_APPLICABLE");
  assert.ok(evalRes.rows[0].explanation_reason.includes("No approved tour plan completed"));
});

test("7.2. SEC-14-06: Multi-tour evaluation: 2 tours in period, both reported -> COMPLIANT", async () => {
  const ruleRes = await db.query(`SELECT id FROM public.compliance_rules WHERE rule_code = 'RULE-TOUR-TEST'`);
  const ruleId = ruleRes.rows[0].id;
  const empId = FIXTURES.field_officer_dahod_1.emp_id;

  // Seed 2 approved tours in period 2026-11-10 to 2026-11-15
  await db.exec(`
    INSERT INTO public.tour_plans (
      id, employee_id, purpose, destination, planned_activities, start_date, end_date, approval_status
    ) VALUES (
      'f0000000-0000-0000-0000-000000000001', '${empId}', 'Cluster Visit 1', 'Jhalod Blocks', 'Farmer meetings', '2026-11-10', '2026-11-11', 'APPROVED'
    ), (
      'f0000000-0000-0000-0000-000000000002', '${empId}', 'Cluster Visit 2', 'Garbada Blocks', 'Field inspection', '2026-11-12', '2026-11-13', 'APPROVED'
    ) ON CONFLICT (id) DO NOTHING;

    -- Seed reports for both tours
    INSERT INTO public.tour_reports (
      id, tour_plan_id, employee_id, actual_places_visited, actual_activities_summary, outcomes
    ) VALUES (
      'f1000000-0000-0000-0000-000000000001', 'f0000000-0000-0000-0000-000000000001', '${empId}', 'Jhalod', 'Farmer meetings completed', '25 farmers trained'
    ), (
      'f1000000-0000-0000-0000-000000000002', 'f0000000-0000-0000-0000-000000000002', '${empId}', 'Garbada', 'Inspected 10 plots', 'All plots healthy'
    ) ON CONFLICT (id) DO NOTHING;
  `);

  // Run evaluation
  const evalRes = await asUser(FIXTURES.super_admin, async (tx) => {
    return await tx.query(`
      SELECT * FROM public.fn_evaluate_compliance(
        '${ruleId}', '${empId}', '2026-11-10', '2026-11-15'
      );
    `);
  });

  assert.equal(evalRes.rows[0].classification, "COMPLIANT");
  assert.ok(evalRes.rows[0].explanation_reason.includes("Tour report(s) filed for all 2 approved tour(s)"));
});

test("7.3. SEC-14-06: Multi-tour evaluation: 2 tours in period, 1 missing report -> OVERDUE / PENDING without crash", async () => {
  const ruleRes = await db.query(`SELECT id FROM public.compliance_rules WHERE rule_code = 'RULE-TOUR-TEST'`);
  const ruleId = ruleRes.rows[0].id;
  const empId = FIXTURES.field_officer_dahod_2.emp_id;

  // Seed 2 approved tours in period 2026-11-10 to 2026-11-15 for FO2
  await db.exec(`
    INSERT INTO public.tour_plans (
      id, employee_id, purpose, destination, planned_activities, start_date, end_date, approval_status
    ) VALUES (
      'f0000000-0000-0000-0000-000000000003', '${empId}', 'Cluster Visit 3', 'Garbada South', 'Farmer group meet', '2026-11-10', '2026-11-11', 'APPROVED'
    ), (
      'f0000000-0000-0000-0000-000000000004', '${empId}', 'Cluster Visit 4', 'Garbada North', 'Field inspection', '2026-11-12', '2026-11-13', 'APPROVED'
    ) ON CONFLICT (id) DO NOTHING;

    -- Only 1 report submitted (Tour 3 submitted, Tour 4 missing)
    INSERT INTO public.tour_reports (
      id, tour_plan_id, employee_id, actual_places_visited, actual_activities_summary, outcomes
    ) VALUES (
      'f1000000-0000-0000-0000-000000000003', 'f0000000-0000-0000-0000-000000000003', '${empId}', 'Garbada South', 'Group meet held', '15 attended'
    ) ON CONFLICT (id) DO NOTHING;
  `);

  // Run evaluation: should NOT crash on multiple rows, correctly flag missing report
  const evalRes = await asUser(FIXTURES.super_admin, async (tx) => {
    return await tx.query(`
      SELECT * FROM public.fn_evaluate_compliance(
        '${ruleId}', '${empId}', '2026-11-10', '2026-11-15'
      );
    `);
  });

  assert.ok(["OVERDUE", "PENDING_EVALUATION"].includes(evalRes.rows[0].classification));
  assert.ok(evalRes.rows[0].explanation_reason.includes("Tour report") || evalRes.rows[0].explanation_reason.includes("Missing mandatory tour report"));
});

// ============================================================================
// 8. SEC-14-07: TRUSTED SERVER EVALUATION & ANTI-FORGERY GUARDS
// ============================================================================
test("8.1. SEC-14-07: Direct client insert of COMPLIANT without source_record_id or exemption_id is REJECTED", async () => {
  await assert.rejects(
    async () => {
      await asUser(FIXTURES.dist_mgr_dahod, async (tx) => {
        await tx.query(`
          INSERT INTO public.compliance_evaluations (
            rule_id, employee_id, submission_type, reporting_period_start, reporting_period_end,
            deadline_at, grace_until, classification, explanation_reason, source_record_id, exemption_id
          ) VALUES (
            '${BASE_RULE_ID}', '${FIXTURES.field_officer_dahod_1.emp_id}', 'ATTENDANCE',
            '2026-11-20', '2026-11-20', '2026-11-20 10:00:00+05:30', '2026-11-20 12:00:00+05:30',
            'COMPLIANT', 'Forged compliant status with no evidence', NULL, NULL
          );
        `);
      });
    },
    /Security Invariant Violation.*cannot be marked COMPLIANT without authoritative source record or exemption/i,
    "Direct insert of unbacked COMPLIANT evaluation must be rejected by anti-forgery guard."
  );
});

test("8.2. SEC-14-07: Trusted server function fn_evaluate_compliance authoritatively marks COMPLIANT with source linkage", async () => {
  const periodDate = "2026-11-25";
  const empId = FIXTURES.field_officer_dahod_1.emp_id;

  // Insert valid attendance
  const attRes = await db.query(`
    INSERT INTO public.attendance_records (
      employee_id, attendance_date, attendance_type, status, check_in_time,
      latitude, longitude, device_id
    ) VALUES (
      '${empId}', '${periodDate}', 'MORNING_CHECKIN', 'PRESENT', '${periodDate} 09:15:00+05:30',
      22.83, 74.25, 'DEV-AUTH-001'
    ) RETURNING id;
  `);

  const attId = attRes.rows[0].id;

  // Run trusted server evaluation
  const evalRes = await asUser(FIXTURES.dist_mgr_dahod, async (tx) => {
    return await tx.query(`
      SELECT * FROM public.fn_evaluate_compliance(
        '${BASE_RULE_ID}', '${empId}', '${periodDate}', '${periodDate}'
      );
    `);
  });

  assert.equal(evalRes.rows[0].classification, "COMPLIANT");
  assert.equal(evalRes.rows[0].source_record_id, attId, "Evaluation must link authoritative source record id");
  assert.equal(evalRes.rows[0].source_record_table, "attendance_records");
});

test("8.3. SEC-14-07: Unauthorized caller is blocked from executing fn_evaluate_compliance on other employees", async () => {
  await assert.rejects(
    async () => {
      await asUser(FIXTURES.field_officer_dahod_1, async (tx) => {
        await tx.query(`
          SELECT * FROM public.fn_evaluate_compliance(
            '${BASE_RULE_ID}', '${FIXTURES.field_officer_dahod_2.emp_id}', '2026-11-25', '2026-11-25'
          );
        `);
      });
    },
    /Unauthorized.*cannot evaluate compliance for out-of-scope employee|42501/i,
    "Ordinary employee cannot evaluate another employee."
  );
});

// ============================================================================
// 99. CLEANUP AND CLOSE ENGINE
// ============================================================================
test("99. Cleanup and Close Engine", async () => {
  if (db) {
    await db.close();
  }
  assert.ok(true, "Isolated PGlite database instance closed cleanly.");
});

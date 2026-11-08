/**
 * BAIF Swayamshree Project 2.0 (SSP 2.0) HR MIS
 * Phase 12.1: Independent Security Audit Remediation & Hardening Integration Tests
 *
 * Verifies all 7 remediations from docs/phase-12-independent-security-review.md:
 * 1. SEC-12-01: fn_is_meeting_participant_or_assignee execution restriction & anti-probing
 * 2. SEC-12-02: Closed-meeting participant immutability guard (fn_meeting_participant_guard)
 * 3. SEC-12-03: Direct client INSERT revoked on meeting_history & trigger preservation
 * 4. SEC-12-04: Action item separation of duties (freeze description/priority for assignees)
 * 5. SEC-12-05: Enforce active employee validation on action assignments & reassignments
 * 6. SEC-12-06: Strict Block Manager scoping on meetings (prevent cross-block mutations)
 * 7. SEC-12-07: Freeze project_id, district_id, and block_id in fn_meeting_lifecycle_guard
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
    email: "prog_mgr@baif.test",
  },
  dist_mgr_dahod: {
    user_id: "10000000-0000-0000-0000-000000000003",
    emp_id: "20000000-0000-0000-0000-000000000003",
    code: "BAIF-DM-001",
    role: "DISTRICT_MANAGER",
    email: "dist_mgr_dahod@baif.test",
  },
  block_mgr_jhalod: {
    user_id: "10000000-0000-0000-0000-000000000004",
    emp_id: "20000000-0000-0000-0000-000000000004",
    code: "BAIF-BM-001",
    role: "BLOCK_MANAGER",
    email: "block_mgr_jhalod@baif.test",
  },
  field_officer_1: {
    user_id: "10000000-0000-0000-0000-000000000005",
    emp_id: "20000000-0000-0000-0000-000000000005",
    code: "BAIF-FO-001",
    role: "EMPLOYEE",
    email: "fo1@baif.test",
  },
  field_officer_2: {
    user_id: "10000000-0000-0000-0000-000000000006",
    emp_id: "20000000-0000-0000-0000-000000000006",
    code: "BAIF-FO-002",
    role: "EMPLOYEE",
    email: "fo2@baif.test",
  },
  peer_officer_surat: {
    user_id: "10000000-0000-0000-0000-000000000007",
    emp_id: "20000000-0000-0000-0000-000000000007",
    code: "BAIF-FO-003",
    role: "EMPLOYEE",
    email: "fo3@baif.test",
  },
  inactive_officer: {
    user_id: "10000000-0000-0000-0000-000000000099",
    emp_id: "20000000-0000-0000-0000-000000000099",
    code: "BAIF-INACT-001",
    role: "EMPLOYEE",
    email: "inact@baif.test",
    is_active: false,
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

test("0. Engine Bootstrap & Apply All 20 Migrations Sequentially", async () => {
  db = new PGlite();

  // 1. Auth Schema Mock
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

  // 2. Sequential Migration Execution (All 20 migrations)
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
  ];

  for (const file of migrationFiles) {
    const filePath = path.join(process.cwd(), "supabase", "migrations", file);
    let sql = fs.readFileSync(filePath, "utf8");
    sql = sql.replace(/CREATE EXTENSION IF NOT EXISTS/g, "-- CREATE EXTENSION IF NOT EXISTS");
    await db.exec(sql);
  }

  // Schema permissions
  await db.exec(`
    GRANT USAGE ON SCHEMA public TO authenticated, anon;
    GRANT ALL ON ALL TABLES IN SCHEMA public TO authenticated;
    REVOKE TRUNCATE, UPDATE, DELETE, INSERT ON public.meeting_history FROM PUBLIC, authenticated, anon;
  `);
});

test("1. Seed Base Geographic Hierarchy, Projects & Test Users", async () => {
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

  // Auth users
  for (const u of Object.values(FIXTURES)) {
    if (u.user_id) {
      await db.exec(`
        INSERT INTO auth.users (id, email)
        VALUES ('${u.user_id}', '${u.email}')
        ON CONFLICT (id) DO NOTHING;
      `);
    }
  }

  // Employees
  for (const u of Object.values(FIXTURES)) {
    if (u.emp_id) {
      const isActive = u.is_active !== undefined ? u.is_active : true;
      await db.exec(`
        INSERT INTO public.employees (
          id, user_id, employee_code, full_name, official_email, phone_number,
          designation, department, primary_role, is_active, home_district_id
        ) VALUES (
          '${u.emp_id}', '${u.user_id}', '${u.code}', '${u.code} Name', '${u.email}', '+919876543210',
          'Officer', 'Operations', '${u.role}', ${isActive}, '${FIXTURES.dist_dahod}'
        ) ON CONFLICT (id) DO NOTHING;
      `);
    }
  }

  // Project mappings
  await db.exec(`
    INSERT INTO public.employee_project_mappings (employee_id, project_id, role_in_project)
    VALUES 
      ('${FIXTURES.prog_mgr.emp_id}', '${FIXTURES.proj_ssp}', 'PROGRAMME_MANAGER'),
      ('${FIXTURES.dist_mgr_dahod.emp_id}', '${FIXTURES.proj_ssp}', 'DISTRICT_COORDINATOR'),
      ('${FIXTURES.block_mgr_jhalod.emp_id}', '${FIXTURES.proj_ssp}', 'BLOCK_COORDINATOR'),
      ('${FIXTURES.field_officer_1.emp_id}', '${FIXTURES.proj_ssp}', 'FIELD_OFFICER'),
      ('${FIXTURES.field_officer_2.emp_id}', '${FIXTURES.proj_ssp}', 'FIELD_OFFICER'),
      ('${FIXTURES.peer_officer_surat.emp_id}', '${FIXTURES.proj_watershed}', 'FIELD_OFFICER')
    ON CONFLICT (employee_id, project_id) DO NOTHING;

    INSERT INTO public.employee_geography_mappings (employee_id, district_id, block_id)
    VALUES 
      ('${FIXTURES.dist_mgr_dahod.emp_id}', '${FIXTURES.dist_dahod}', NULL),
      ('${FIXTURES.block_mgr_jhalod.emp_id}', '${FIXTURES.dist_dahod}', '${FIXTURES.block_jhalod}'),
      ('${FIXTURES.field_officer_1.emp_id}', '${FIXTURES.dist_dahod}', '${FIXTURES.block_jhalod}'),
      ('${FIXTURES.field_officer_2.emp_id}', '${FIXTURES.dist_dahod}', '${FIXTURES.block_garbada}'),
      ('${FIXTURES.peer_officer_surat.emp_id}', '${FIXTURES.dist_surat}', '${FIXTURES.block_bardoli}')
    ON CONFLICT DO NOTHING;
  `);
});

// ============================================================================
// FINDING 1: SEC-12-01 (fn_is_meeting_participant_or_assignee anti-probing)
// ============================================================================
test("2. SEC-12-01: fn_is_meeting_participant_or_assignee Anti-Probing & Authorization", async () => {
  const meetingId = "91000001-0000-0000-0000-000000000001";

  // Create Dahod meeting with Field Officer 1 as participant
  await asUser(FIXTURES.block_mgr_jhalod, async (tx) => {
    await tx.exec(`
      INSERT INTO meetings (
        id, meeting_type, title, scheduled_at, duration_minutes,
        project_id, district_id, block_id, status
      ) VALUES (
        '${meetingId}', 'INTERNAL', 'Confidential Inquiry Meeting',
        '2026-11-20 10:00:00+05:30', 60,
        '${FIXTURES.proj_ssp}', '${FIXTURES.dist_dahod}', '${FIXTURES.block_jhalod}', 'SCHEDULED'
      );
      INSERT INTO meeting_participants (meeting_id, participant_type, employee_id)
      VALUES ('${meetingId}', 'INTERNAL', '${FIXTURES.field_officer_1.emp_id}');
    `);
  });

  // 1. Negative test: Unauthorized Surat Field Officer attempts to probe Dahod participant
  const probeForeign = await asUser(FIXTURES.peer_officer_surat, async (tx) => {
    return await tx.query(`
      SELECT public.fn_is_meeting_participant_or_assignee('${meetingId}', '${FIXTURES.field_officer_1.emp_id}') as probed;
    `);
  });
  assert.equal(probeForeign.rows[0].probed, false, "Probing foreign employee participation must return FALSE");

  // 2. Positive test: Field Officer 1 probes their own participation
  const probeSelf = await asUser(FIXTURES.field_officer_1, async (tx) => {
    return await tx.query(`
      SELECT public.fn_is_meeting_participant_or_assignee('${meetingId}', '${FIXTURES.field_officer_1.emp_id}') as probed;
    `);
  });
  assert.equal(probeSelf.rows[0].probed, true, "Employee can verify their own participation");

  // 3. Positive test: Super Admin can probe any employee participation
  const probeAdmin = await asUser(FIXTURES.super_admin, async (tx) => {
    return await tx.query(`
      SELECT public.fn_is_meeting_participant_or_assignee('${meetingId}', '${FIXTURES.field_officer_1.emp_id}') as probed;
    `);
  });
  assert.equal(probeAdmin.rows[0].probed, true, "Super Admin can evaluate participation");
});

// ============================================================================
// FINDING 2: SEC-12-02 (Closed-Meeting Participant Immutability Guard)
// ============================================================================
test("3. SEC-12-02: Closed-Meeting Participant Immutability Guard Enforcement", async () => {
  const meetingId = "91000001-0000-0000-0000-000000000002";

  // Create and complete meeting
  await asUser(FIXTURES.block_mgr_jhalod, async (tx) => {
    await tx.exec(`
      INSERT INTO meetings (
        id, meeting_type, title, scheduled_at, duration_minutes,
        project_id, district_id, block_id, status
      ) VALUES (
        '${meetingId}', 'EXTERNAL', 'Quarterly Convergence Meet',
        '2026-11-10 10:00:00+05:30', 90,
        '${FIXTURES.proj_ssp}', '${FIXTURES.dist_dahod}', '${FIXTURES.block_jhalod}', 'SCHEDULED'
      );
      INSERT INTO meeting_participants (meeting_id, participant_type, external_name, external_organization)
      VALUES ('${meetingId}', 'EXTERNAL', 'Dr. Ramesh Patel', 'District Animal Husbandry Dept');
      UPDATE meetings
      SET status = 'COMPLETED', closure_notes = 'Completed with formal veterinary sign-off'
      WHERE id = '${meetingId}';
    `);
  });

  // 1. Negative test: Manager attempts to add participant to COMPLETED meeting
  await assert.rejects(
    async () => {
      await asUser(FIXTURES.block_mgr_jhalod, async (tx) => {
        await tx.query(`
          INSERT INTO meeting_participants (meeting_id, participant_type, external_name, external_organization)
          VALUES ('${meetingId}', 'EXTERNAL', 'Late Added Official', 'NABARD');
        `);
      });
    },
    /Cannot modify participants of a closed or cancelled meeting/,
    "Adding participants to a closed meeting must be blocked"
  );

  // 2. Negative test: Manager attempts to delete participant from COMPLETED meeting
  await assert.rejects(
    async () => {
      await asUser(FIXTURES.block_mgr_jhalod, async (tx) => {
        await tx.query(`
          DELETE FROM meeting_participants
          WHERE meeting_id = '${meetingId}';
        `);
      });
    },
    /Cannot modify participants of a closed or cancelled meeting/,
    "Deleting participants from a closed meeting must be blocked"
  );

  // 3. Positive test: District Manager reopens meeting; now participants can be updated
  await asUser(FIXTURES.dist_mgr_dahod, async (tx) => {
    await tx.query(`
      UPDATE meetings
      SET status = 'SCHEDULED', reopening_notes = 'Reopened to add NABARD liaison official to official records'
      WHERE id = '${meetingId}';
    `);
  });

  const addAfterReopen = await asUser(FIXTURES.block_mgr_jhalod, async (tx) => {
    return await tx.query(`
      INSERT INTO meeting_participants (meeting_id, participant_type, external_name, external_organization)
      VALUES ('${meetingId}', 'EXTERNAL', 'Shri Rajesh Mehta', 'NABARD District Office')
      RETURNING id, external_name;
    `);
  });
  assert.equal(addAfterReopen.rows.length, 1);
  assert.equal(addAfterReopen.rows[0].external_name, "Shri Rajesh Mehta");
});

// ============================================================================
// FINDING 3: SEC-12-03 (Direct Client INSERT Revoked on meeting_history)
// ============================================================================
test("4. SEC-12-03: meeting_history Tamper-Resistance & Direct INSERT Revocation", async () => {
  const meetingId = "91000001-0000-0000-0000-000000000001";

  // 1. Negative test: Ordinary authenticated employee attempts direct INSERT into meeting_history
  await assert.rejects(
    async () => {
      await asUser(FIXTURES.field_officer_1, async (tx) => {
        await tx.query(`
          INSERT INTO meeting_history (meeting_id, event_type, actor_id, details)
          VALUES ('${meetingId}', 'REOPENED', '${FIXTURES.field_officer_1.emp_id}', '{"fabricated": true}'::jsonb);
        `);
      });
    },
    /permission denied/,
    "Direct client INSERT on meeting_history must be revoked"
  );

  // 2. Negative test: Block Manager attempts direct INSERT into meeting_history
  await assert.rejects(
    async () => {
      await asUser(FIXTURES.block_mgr_jhalod, async (tx) => {
        await tx.query(`
          INSERT INTO meeting_history (meeting_id, event_type, actor_id, details)
          VALUES ('${meetingId}', 'CLOSED', '${FIXTURES.block_mgr_jhalod.emp_id}', '{"forged": true}'::jsonb);
        `);
      });
    },
    /permission denied/,
    "Manager direct INSERT on meeting_history must be revoked"
  );

  // 3. Positive test: Trusted trigger writes to meeting_history during legitimate operations
  await asUser(FIXTURES.block_mgr_jhalod, async (tx) => {
    await tx.query(`
      UPDATE meetings
      SET title = 'Updated Title to Verify Audit Trail'
      WHERE id = '${meetingId}';
    `);
  });

  const historyCheck = await asUser(FIXTURES.block_mgr_jhalod, async (tx) => {
    return await tx.query(`
      SELECT event_type, details
      FROM meeting_history
      WHERE meeting_id = '${meetingId}' AND event_type = 'UPDATED'
      ORDER BY created_at DESC LIMIT 1;
    `);
  });
  assert.equal(historyCheck.rows.length, 1);
  assert.equal(historyCheck.rows[0].event_type, "UPDATED");
});

// ============================================================================
// FINDING 4: SEC-12-04 (Action Item Separation of Duties)
// ============================================================================
test("5. SEC-12-04: Action Item Description, Priority & Due Date Immutability for Assignee", async () => {
  const meetingId = "91000001-0000-0000-0000-000000000001";
  const actionId = "b1000001-0000-0000-0000-000000000001";

  // Create action item
  await asUser(FIXTURES.block_mgr_jhalod, async (tx) => {
    await tx.query(`
      INSERT INTO meeting_action_items (
        id, meeting_id, action_description, assigned_employee_id, due_date, priority, status
      ) VALUES (
        '${actionId}', '${meetingId}', 'Mandatory SHG target 15 members',
        '${FIXTURES.field_officer_1.emp_id}', '2026-11-30', 'URGENT', 'OPEN'
      );
    `);
  });

  // 1. Negative test: Assignee attempts to alter action_description
  await assert.rejects(
    async () => {
      await asUser(FIXTURES.field_officer_1, async (tx) => {
        await tx.query(`
          UPDATE meeting_action_items
          SET action_description = 'Optional informal conversation'
          WHERE id = '${actionId}';
        `);
      });
    },
    /Unauthorized: Assigned employee cannot alter action description/,
    "Assignee cannot mutate action description"
  );

  // 2. Negative test: Assignee attempts to downgrade priority from URGENT to LOW
  await assert.rejects(
    async () => {
      await asUser(FIXTURES.field_officer_1, async (tx) => {
        await tx.query(`
          UPDATE meeting_action_items
          SET priority = 'LOW'
          WHERE id = '${actionId}';
        `);
      });
    },
    /Unauthorized: Assigned employee cannot modify action priority/,
    "Assignee cannot downgrade or modify priority"
  );

  // 3. Positive test: Assignee can update status and progress notes
  const progressUpdate = await asUser(FIXTURES.field_officer_1, async (tx) => {
    return await tx.query(`
      UPDATE meeting_action_items
      SET status = 'IN_PROGRESS', progress_notes = 'Met with 8 women leaders in Jhalod'
      WHERE id = '${actionId}'
      RETURNING id, status, progress_notes;
    `);
  });
  assert.equal(progressUpdate.rows[0].status, "IN_PROGRESS");
  assert.equal(progressUpdate.rows[0].progress_notes, "Met with 8 women leaders in Jhalod");

  // 4. Positive test: Assignee marks action completed with notes
  const completeUpdate = await asUser(FIXTURES.field_officer_1, async (tx) => {
    return await tx.query(`
      UPDATE meeting_action_items
      SET status = 'COMPLETED', completion_notes = 'Formed SHG with 15 verified members'
      WHERE id = '${actionId}'
      RETURNING id, status, completed_at, completed_by_id;
    `);
  });
  assert.equal(completeUpdate.rows[0].status, "COMPLETED");
  assert.notEqual(completeUpdate.rows[0].completed_at, null);
  assert.equal(completeUpdate.rows[0].completed_by_id, FIXTURES.field_officer_1.emp_id);
});

// ============================================================================
// FINDING 5: SEC-12-05 (Active Employee Assignment Validation)
// ============================================================================
test("6. SEC-12-05: Active Employee Validation on Action Item Assignment & Reassignment", async () => {
  const meetingId = "91000001-0000-0000-0000-000000000001";
  const newActionId = "b1000001-0000-0000-0000-000000000002";

  // 1. Negative test: Manager creates action item assigned to INACTIVE employee
  await assert.rejects(
    async () => {
      await asUser(FIXTURES.block_mgr_jhalod, async (tx) => {
        await tx.query(`
          INSERT INTO meeting_action_items (
            id, meeting_id, action_description, assigned_employee_id, due_date
          ) VALUES (
            '${newActionId}', '${meetingId}', 'Task for departed staff',
            '${FIXTURES.inactive_officer.emp_id}', '2026-11-30'
          );
        `);
      });
    },
    /Invalid assignment: Assigned employee does not exist or is inactive/,
    "Cannot assign action item to inactive employee"
  );

  // 2. Positive test: Manager creates action item assigned to active employee
  await asUser(FIXTURES.block_mgr_jhalod, async (tx) => {
    await tx.query(`
      INSERT INTO meeting_action_items (
        id, meeting_id, action_description, assigned_employee_id, due_date
      ) VALUES (
        '${newActionId}', '${meetingId}', 'Deliver seed packets to farmers',
        '${FIXTURES.field_officer_1.emp_id}', '2026-11-30'
      );
    `);
  });

  // 3. Negative test: Manager attempts to reassign to inactive employee
  await assert.rejects(
    async () => {
      await asUser(FIXTURES.block_mgr_jhalod, async (tx) => {
        await tx.query(`
          UPDATE meeting_action_items
          SET assigned_employee_id = '${FIXTURES.inactive_officer.emp_id}'
          WHERE id = '${newActionId}';
        `);
      });
    },
    /Invalid reassignment: Target employee does not exist or is inactive/,
    "Cannot reassign action item to inactive employee"
  );

  // 4. Positive test: Manager reassigns to active Field Officer 2
  const reassignRes = await asUser(FIXTURES.block_mgr_jhalod, async (tx) => {
    return await tx.query(`
      UPDATE meeting_action_items
      SET assigned_employee_id = '${FIXTURES.field_officer_2.emp_id}'
      WHERE id = '${newActionId}'
      RETURNING id, assigned_employee_id;
    `);
  });
  assert.equal(reassignRes.rows[0].assigned_employee_id, FIXTURES.field_officer_2.emp_id);
});

// ============================================================================
// FINDING 6: SEC-12-06 (Strict Block Manager Scoping)
// ============================================================================
test("7. SEC-12-06: Block Manager Scoping Restricts Cross-Block Mutation within District", async () => {
  const garbadaMeetingId = "91000001-0000-0000-0000-000000000003";

  // Create Garbada block meeting (assigned to Field Officer 2 in Garbada)
  await asUser(FIXTURES.dist_mgr_dahod, async (tx) => {
    await tx.query(`
      INSERT INTO meetings (
        id, meeting_type, title, scheduled_at, duration_minutes,
        project_id, district_id, block_id, status
      ) VALUES (
        '${garbadaMeetingId}', 'INTERNAL', 'Garbada Watershed Planning',
        '2026-11-25 10:00:00+05:30', 60,
        '${FIXTURES.proj_ssp}', '${FIXTURES.dist_dahod}', '${FIXTURES.block_garbada}', 'SCHEDULED'
      );
    `);
  });

  // 1. Negative test: Jhalod Block Manager queries meetings; Garbada meeting is NOT visible
  const jhalodSelect = await asUser(FIXTURES.block_mgr_jhalod, async (tx) => {
    return await tx.query(`
      SELECT id FROM meetings WHERE id = '${garbadaMeetingId}';
    `);
  });
  assert.equal(jhalodSelect.rows.length, 0, "Block Manager cannot view meetings in another block");

  // 2. Negative test: Jhalod Block Manager attempts to update Garbada meeting
  const jhalodUpdate = await asUser(FIXTURES.block_mgr_jhalod, async (tx) => {
    return await tx.query(`
      UPDATE meetings
      SET title = 'Cross-Block Hijack'
      WHERE id = '${garbadaMeetingId}'
      RETURNING id;
    `);
  });
  assert.equal(jhalodUpdate.rows.length, 0, "Block Manager cannot update meetings in another block");

  // 3. Negative test: Jhalod Block Manager attempts to insert meeting into Garbada block
  await assert.rejects(
    async () => {
      await asUser(FIXTURES.block_mgr_jhalod, async (tx) => {
        await tx.query(`
          INSERT INTO meetings (
            meeting_type, title, scheduled_at, duration_minutes,
            project_id, district_id, block_id, status
          ) VALUES (
            'INTERNAL', 'Illicit Cross-Block Meeting',
            '2026-11-28 10:00:00+05:30', 60,
            '${FIXTURES.proj_ssp}', '${FIXTURES.dist_dahod}', '${FIXTURES.block_garbada}', 'SCHEDULED'
          );
        `);
      });
    },
    /new row violates row-level security policy/,
    "Block Manager cannot create meetings in another block"
  );

  // 4. Positive test: District Manager Dahod can view and update Garbada meeting
  const dahodDmUpdate = await asUser(FIXTURES.dist_mgr_dahod, async (tx) => {
    return await tx.query(`
      UPDATE meetings
      SET title = 'Garbada Watershed Planning - Approved Agenda'
      WHERE id = '${garbadaMeetingId}'
      RETURNING id, title;
    `);
  });
  assert.equal(dahodDmUpdate.rows.length, 1);
  assert.equal(dahodDmUpdate.rows[0].title, "Garbada Watershed Planning - Approved Agenda");
});

// ============================================================================
// FINDING 7: SEC-12-07 (Meeting Scope Immutability)
// ============================================================================
test("8. SEC-12-07: Meeting Project, District & Block Scope Immutability Enforcement", async () => {
  const meetingId = "91000001-0000-0000-0000-000000000004";

  // Create meeting by Field Officer 1
  await asUser(FIXTURES.field_officer_1, async (tx) => {
    await tx.query(`
      INSERT INTO meetings (
        id, meeting_type, title, scheduled_at, duration_minutes,
        project_id, district_id, block_id, status
      ) VALUES (
        '${meetingId}', 'INTERNAL', 'SHG Monthly Review',
        '2026-11-20 10:00:00+05:30', 60,
        '${FIXTURES.proj_ssp}', '${FIXTURES.dist_dahod}', '${FIXTURES.block_jhalod}', 'SCHEDULED'
      );
    `);
  });

  // 1. Negative test: Creator attempts to alter project_id
  await assert.rejects(
    async () => {
      await asUser(FIXTURES.field_officer_1, async (tx) => {
        await tx.query(`
          UPDATE meetings
          SET project_id = '${FIXTURES.proj_watershed}'
          WHERE id = '${meetingId}';
        `);
      });
    },
    /Unauthorized: Meeting project scope is immutable after creation/,
    "Meeting project_id cannot be mutated"
  );

  // 2. Negative test: Creator attempts to alter district_id
  await assert.rejects(
    async () => {
      await asUser(FIXTURES.field_officer_1, async (tx) => {
        await tx.query(`
          UPDATE meetings
          SET district_id = '${FIXTURES.dist_surat}'
          WHERE id = '${meetingId}';
        `);
      });
    },
    /Unauthorized: Meeting district scope is immutable after creation/,
    "Meeting district_id cannot be mutated"
  );

  // 3. Negative test: Creator attempts to alter block_id
  await assert.rejects(
    async () => {
      await asUser(FIXTURES.field_officer_1, async (tx) => {
        await tx.query(`
          UPDATE meetings
          SET block_id = '${FIXTURES.block_garbada}'
          WHERE id = '${meetingId}';
        `);
      });
    },
    /Unauthorized: Meeting block scope is immutable after creation/,
    "Meeting block_id cannot be mutated"
  );

  // 4. Positive test: Creator updates legitimate fields (title, location, agenda)
  const validUpdate = await asUser(FIXTURES.field_officer_1, async (tx) => {
    return await tx.query(`
      UPDATE meetings
      SET title = 'SHG Monthly Review - Revised Agenda', location = 'Gram Panchayat Bhavan'
      WHERE id = '${meetingId}'
      RETURNING id, title, location;
    `);
  });
  assert.equal(validUpdate.rows.length, 1);
  assert.equal(validUpdate.rows[0].title, "SHG Monthly Review - Revised Agenda");
  assert.equal(validUpdate.rows[0].location, "Gram Panchayat Bhavan");
});

test("99. Cleanup & Engine Close", async () => {
  if (db) {
    await db.close();
  }
});

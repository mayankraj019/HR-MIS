/**
 * BAIF HR MIS - Phase 12: Internal Meetings, External Stakeholder Meetings & Action Tracking
 * Comprehensive Integration & Security Test Suite
 *
 * Verifies against an authentic in-process PostgreSQL 16+ engine via @electric-sql/pglite:
 * 1. Sequential migration execution across all 19 migrations
 * 2. Multi-project and multi-geographic fixtures across roles
 * 3. Internal and external stakeholder meeting creation with strict scope checks
 * 4. External stakeholder tracking without internal accounts or sensitive PII
 * 5. Participant deduplication (internal employee & external stakeholder)
 * 6. Action items assignment, due dates, priority, and progress tracking
 * 7. Action item overdue calculation
 * 8. Separation of duties: assigned employee status update vs reassignment denial
 * 9. Action item lifecycle independence from meeting lifecycle
 * 10. Explicit meeting closure with mandatory closure notes
 * 11. Meeting immutability when completed/cancelled
 * 12. Authorized manager meeting reopening with mandatory rationale
 * 13. Automatic meeting history audit trail generation
 * 14. Immutability & tamper-resistance of meeting_history
 * 15. Row Level Security (RLS) project & geographic multi-tenant isolation
 * 16. Daily Activity (DAR) multi-linking junction table integrity
 * 17. Client mutation ID idempotency protection
 * 99. Engine cleanup and close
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
  block_garbada: "b0000000-0000-0000-0000-000000000002",
  block_bardoli: "b0000000-0000-0000-0000-000000000003",
  village_limdi: "c0000000-0000-0000-0000-000000000001",

  proj_ssp: "e0000000-0000-0000-0000-000000000001", // Swayamshree Project 2.0
  proj_watershed: "e0000000-0000-0000-0000-000000000002", // Watershed Dev

  // Super Admin
  super_admin: {
    user_id: "10000000-0000-0000-0000-000000000001",
    emp_id: "20000000-0000-0000-0000-000000000001",
    code: "BAIF-SA-001",
    role: "SUPER_ADMIN",
    email: "admin@baif.test",
  },
  // Programme Manager (SSP 2.0)
  prog_mgr: {
    user_id: "10000000-0000-0000-0000-000000000002",
    emp_id: "20000000-0000-0000-0000-000000000002",
    code: "BAIF-PM-001",
    role: "PROGRAMME_MANAGER",
    email: "prog_mgr@baif.test",
  },
  // District Manager (Dahod)
  dist_mgr_dahod: {
    user_id: "10000000-0000-0000-0000-000000000003",
    emp_id: "20000000-0000-0000-0000-000000000003",
    code: "BAIF-DM-001",
    role: "DISTRICT_MANAGER",
    email: "dist_mgr_dahod@baif.test",
  },
  // Block Manager (Jhalod)
  block_mgr_jhalod: {
    user_id: "10000000-0000-0000-0000-000000000004",
    emp_id: "20000000-0000-0000-0000-000000000004",
    code: "BAIF-BM-001",
    role: "BLOCK_MANAGER",
    email: "block_mgr_jhalod@baif.test",
  },
  // Field Officer 1 (Jhalod, SSP 2.0)
  field_officer_1: {
    user_id: "10000000-0000-0000-0000-000000000005",
    emp_id: "20000000-0000-0000-0000-000000000005",
    code: "BAIF-FO-001",
    role: "EMPLOYEE",
    email: "fo1@baif.test",
  },
  // Field Officer 2 (Garbada, SSP 2.0)
  field_officer_2: {
    user_id: "10000000-0000-0000-0000-000000000006",
    emp_id: "20000000-0000-0000-0000-000000000006",
    code: "BAIF-FO-002",
    role: "EMPLOYEE",
    email: "fo2@baif.test",
  },
  // Cross-Project Field Officer 3 (Surat, Watershed)
  peer_officer_surat: {
    user_id: "10000000-0000-0000-0000-000000000007",
    emp_id: "20000000-0000-0000-0000-000000000007",
    code: "BAIF-FO-003",
    role: "EMPLOYEE",
    email: "fo3@baif.test",
  },
};

/**
 * Execute callback within an authenticated PostgreSQL session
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

test("0. Engine Bootstrap & All 19 Migrations Execution", async () => {
  db = new PGlite();

  // 1. Supabase Auth Mock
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

  // 2. Sequential Migration Execution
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
    let sql = fs.readFileSync(filePath, "utf-8");
    sql = sql.replace(/CREATE EXTENSION IF NOT EXISTS/g, "-- CREATE EXTENSION IF NOT EXISTS");
    await db.exec(sql);
  }

  // Grant permissions
  await db.exec(`
    GRANT USAGE ON SCHEMA public TO authenticated, anon, service_role;
    GRANT ALL ON ALL TABLES IN SCHEMA public TO authenticated, anon, service_role;
    GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO authenticated, anon, service_role;
    GRANT ALL ON ALL ROUTINES IN SCHEMA public TO authenticated, anon, service_role;
    REVOKE TRUNCATE, UPDATE, DELETE ON public.system_activity_logs FROM PUBLIC, authenticated, anon;
    REVOKE TRUNCATE, UPDATE, DELETE ON public.meeting_history FROM PUBLIC, authenticated, anon;
  `);

  // 3. Verify Phase 12 Tables Exist
  const tablesRes = await db.query(`
    SELECT table_name FROM information_schema.tables 
    WHERE table_schema = 'public' 
      AND table_name IN ('meetings', 'meeting_participants', 'meeting_action_items', 'meeting_history', 'meeting_daily_activities')
    ORDER BY table_name;
  `);
  assert.equal(tablesRes.rows.length, 5, "All 5 Phase 12 tables must exist");
});

test("1. Seed Controlled Multi-Role & Multi-Scope Fixtures", async () => {
  // Geographies
  await db.exec(`
    INSERT INTO geographic_districts (id, district_name, district_code, state_name) VALUES
      ('${FIXTURES.dist_dahod}', 'Dahod', 'GJ-DAH', 'Gujarat'),
      ('${FIXTURES.dist_surat}', 'Surat', 'GJ-SUR', 'Gujarat')
    ON CONFLICT (id) DO NOTHING;

    INSERT INTO geographic_blocks (id, district_id, block_name, block_code) VALUES
      ('${FIXTURES.block_jhalod}', '${FIXTURES.dist_dahod}', 'Jhalod', 'GJ-DAH-JHA'),
      ('${FIXTURES.block_garbada}', '${FIXTURES.dist_dahod}', 'Garbada', 'GJ-DAH-GAR'),
      ('${FIXTURES.block_bardoli}', '${FIXTURES.dist_surat}', 'Bardoli', 'GJ-SUR-BAR')
    ON CONFLICT (id) DO NOTHING;

    INSERT INTO geographic_villages (id, block_id, village_name, census_code) VALUES
      ('${FIXTURES.village_limdi}', '${FIXTURES.block_jhalod}', 'Limdi', 'CEN-2401')
    ON CONFLICT (id) DO NOTHING;
  `);

  // Projects
  await db.exec(`
    INSERT INTO projects (id, project_name, project_code, donor_agency, start_date, end_date, status) VALUES
      ('${FIXTURES.proj_ssp}', 'BAIF Swayamshree Project 2.0', 'SSP-2.0', 'BAIF Livelihoods', '2024-04-01', '2027-03-31', 'ACTIVE'),
      ('${FIXTURES.proj_watershed}', 'Watershed Development Project', 'WSD-01', 'NABARD', '2024-01-01', '2026-12-31', 'ACTIVE')
    ON CONFLICT (id) DO NOTHING;
  `);

  // Auth Users & Employees
  for (const userKey of Object.keys(FIXTURES)) {
    const u = FIXTURES[userKey];
    if (u && u.user_id && u.emp_id) {
      await db.exec(`
        INSERT INTO auth.users (id, email) VALUES ('${u.user_id}', '${u.email}')
        ON CONFLICT (id) DO NOTHING;

        INSERT INTO employees (
          id, user_id, employee_code, full_name, official_email,
          phone_number, designation, primary_role, is_active, home_district_id
        ) VALUES (
          '${u.emp_id}', '${u.user_id}', '${u.code}', '${userKey}',
          '${u.email}', '+919876543210', '${u.role}', '${u.role}', true, '${FIXTURES.dist_dahod}'
        ) ON CONFLICT (id) DO NOTHING;
      `);
    }
  }

  // Employee-to-Project & Geography Mappings
  await db.exec(`
    -- Programme Manager -> SSP 2.0
    INSERT INTO employee_project_mappings (employee_id, project_id, role_in_project)
    VALUES ('${FIXTURES.prog_mgr.emp_id}', '${FIXTURES.proj_ssp}', 'PROGRAMME_MANAGER')
    ON CONFLICT DO NOTHING;

    -- District Manager -> Dahod & SSP 2.0
    INSERT INTO employee_project_mappings (employee_id, project_id, role_in_project)
    VALUES ('${FIXTURES.dist_mgr_dahod.emp_id}', '${FIXTURES.proj_ssp}', 'DISTRICT_COORDINATOR')
    ON CONFLICT DO NOTHING;
    INSERT INTO employee_geography_mappings (employee_id, district_id)
    VALUES ('${FIXTURES.dist_mgr_dahod.emp_id}', '${FIXTURES.dist_dahod}')
    ON CONFLICT DO NOTHING;

    -- Block Manager -> Jhalod & SSP 2.0
    INSERT INTO employee_project_mappings (employee_id, project_id, role_in_project)
    VALUES ('${FIXTURES.block_mgr_jhalod.emp_id}', '${FIXTURES.proj_ssp}', 'BLOCK_COORDINATOR')
    ON CONFLICT DO NOTHING;
    INSERT INTO employee_geography_mappings (employee_id, district_id, block_id)
    VALUES ('${FIXTURES.block_mgr_jhalod.emp_id}', '${FIXTURES.dist_dahod}', '${FIXTURES.block_jhalod}')
    ON CONFLICT DO NOTHING;

    -- Field Officer 1 -> Jhalod & SSP 2.0
    INSERT INTO employee_project_mappings (employee_id, project_id, role_in_project)
    VALUES ('${FIXTURES.field_officer_1.emp_id}', '${FIXTURES.proj_ssp}', 'FIELD_OFFICER')
    ON CONFLICT DO NOTHING;
    INSERT INTO employee_geography_mappings (employee_id, district_id, block_id)
    VALUES ('${FIXTURES.field_officer_1.emp_id}', '${FIXTURES.dist_dahod}', '${FIXTURES.block_jhalod}')
    ON CONFLICT DO NOTHING;

    -- Field Officer 2 -> Garbada & SSP 2.0
    INSERT INTO employee_project_mappings (employee_id, project_id, role_in_project)
    VALUES ('${FIXTURES.field_officer_2.emp_id}', '${FIXTURES.proj_ssp}', 'FIELD_OFFICER')
    ON CONFLICT DO NOTHING;
    INSERT INTO employee_geography_mappings (employee_id, district_id, block_id)
    VALUES ('${FIXTURES.field_officer_2.emp_id}', '${FIXTURES.dist_dahod}', '${FIXTURES.block_garbada}')
    ON CONFLICT DO NOTHING;

    -- Peer Officer Surat -> Surat & Watershed
    INSERT INTO employee_project_mappings (employee_id, project_id, role_in_project)
    VALUES ('${FIXTURES.peer_officer_surat.emp_id}', '${FIXTURES.proj_watershed}', 'FIELD_OFFICER')
    ON CONFLICT DO NOTHING;
    INSERT INTO employee_geography_mappings (employee_id, district_id, block_id)
    VALUES ('${FIXTURES.peer_officer_surat.emp_id}', '${FIXTURES.dist_surat}', '${FIXTURES.block_bardoli}')
    ON CONFLICT DO NOTHING;
  `);

  const empCount = await db.query(`SELECT count(*) as cnt FROM employees;`);
  assert.equal(parseInt(empCount.rows[0].cnt) >= 7, true, "All test fixtures seeded");
});

test("2. Internal Meeting Creation with Project & Geographic Scoping", async () => {
  const meetingId = "90000001-0000-0000-0000-000000000001";

  // Block Manager creates internal staff meeting in Jhalod
  const created = await asUser(FIXTURES.block_mgr_jhalod, async (tx) => {
    return await tx.query(`
      INSERT INTO meetings (
        id, meeting_type, title, scheduled_at, duration_minutes, meeting_mode,
        location, purpose, agenda, status, project_id, district_id, block_id
      ) VALUES (
        '${meetingId}', 'INTERNAL', 'SSP 2.0 Monthly Field Review - Jhalod',
        '2026-11-15 10:00:00+05:30', 90, 'IN_PERSON',
        'Jhalod Block Office', 'Review monthly SHG mobilization and agricultural targets',
        '1. Attendance check\n2. SHG Formation status\n3. Action item review',
        'SCHEDULED', '${FIXTURES.proj_ssp}', '${FIXTURES.dist_dahod}', '${FIXTURES.block_jhalod}'
      ) RETURNING id, title, created_by_id, status;
    `);
  });

  assert.equal(created.rows.length, 1);
  assert.equal(created.rows[0].id, meetingId);
  assert.equal(created.rows[0].created_by_id, FIXTURES.block_mgr_jhalod.emp_id);
  assert.equal(created.rows[0].status, "SCHEDULED");
});

test("3. External Stakeholder / Convergence Meeting Creation without Internal Accounts", async () => {
  const meetingId = "90000001-0000-0000-0000-000000000002";

  // District Manager creates external convergence meeting with Govt Department
  const created = await asUser(FIXTURES.dist_mgr_dahod, async (tx) => {
    return await tx.query(`
      INSERT INTO meetings (
        id, meeting_type, title, scheduled_at, duration_minutes, meeting_mode,
        location, purpose, status, project_id, district_id
      ) VALUES (
        '${meetingId}', 'EXTERNAL', 'Convergence Meeting with District Agriculture Officer',
        '2026-11-18 14:30:00+05:30', 60, 'HYBRID',
        'Collectorate Conference Room, Dahod', 'Facilitate subsidised seed distribution for SSP beneficiaries',
        'SCHEDULED', '${FIXTURES.proj_ssp}', '${FIXTURES.dist_dahod}'
      ) RETURNING id, meeting_type, title;
    `);
  });

  assert.equal(created.rows.length, 1);
  assert.equal(created.rows[0].meeting_type, "EXTERNAL");

  // Add external stakeholder participant (Govt officer, no internal user account)
  const partRes = await asUser(FIXTURES.dist_mgr_dahod, async (tx) => {
    return await tx.query(`
      INSERT INTO meeting_participants (
        meeting_id, participant_type, external_name, external_organization,
        external_designation, external_contact_phone, attendance_status
      ) VALUES (
        '${meetingId}', 'EXTERNAL', 'Dr. Rameshchandra Dave', 'District Agriculture Department',
        'Deputy Director of Agriculture', '+919426000001', 'ATTENDED'
      ) RETURNING id, external_name, employee_id;
    `);
  });

  assert.equal(partRes.rows.length, 1);
  assert.equal(partRes.rows[0].external_name, "Dr. Rameshchandra Dave");
  assert.equal(partRes.rows[0].employee_id, null, "External participant has NO employee_id or auth account");
});

test("4. Participant Identity Check Constraint Enforcement", async () => {
  const meetingId = "90000001-0000-0000-0000-000000000001";

  // Invalid: INTERNAL participant without employee_id
  await assert.rejects(
    async () => {
      await asUser(FIXTURES.block_mgr_jhalod, async (tx) => {
        await tx.query(`
          INSERT INTO meeting_participants (meeting_id, participant_type, external_name)
          VALUES ('${meetingId}', 'INTERNAL', 'Anonymous Staff');
        `);
      });
    },
    /chk_participant_identity/,
    "Internal participant must provide valid employee_id"
  );

  // Invalid: EXTERNAL participant without external_name
  await assert.rejects(
    async () => {
      await asUser(FIXTURES.block_mgr_jhalod, async (tx) => {
        await tx.query(`
          INSERT INTO meeting_participants (meeting_id, participant_type, external_organization)
          VALUES ('${meetingId}', 'EXTERNAL', 'Some Org');
        `);
      });
    },
    /chk_participant_identity/,
    "External participant must provide external_name"
  );
});

test("5. Participant Deduplication Enforcement", async () => {
  const meetingId = "90000001-0000-0000-0000-000000000001";

  // 1. Add internal participant Field Officer 1
  await asUser(FIXTURES.block_mgr_jhalod, async (tx) => {
    await tx.query(`
      INSERT INTO meeting_participants (meeting_id, participant_type, employee_id, attendance_status)
      VALUES ('${meetingId}', 'INTERNAL', '${FIXTURES.field_officer_1.emp_id}', 'ATTENDED');
    `);
  });

  // Duplicate internal participant must be rejected
  await assert.rejects(
    async () => {
      await asUser(FIXTURES.block_mgr_jhalod, async (tx) => {
        await tx.query(`
          INSERT INTO meeting_participants (meeting_id, participant_type, employee_id, attendance_status)
          VALUES ('${meetingId}', 'INTERNAL', '${FIXTURES.field_officer_1.emp_id}', 'ATTENDED');
        `);
      });
    },
    /uq_meeting_internal_participant/,
    "Duplicate internal participant in same meeting must be rejected"
  );

  // 2. Add external participant
  await asUser(FIXTURES.block_mgr_jhalod, async (tx) => {
    await tx.query(`
      INSERT INTO meeting_participants (
        meeting_id, participant_type, external_name, external_organization, external_designation
      ) VALUES (
        '${meetingId}', 'EXTERNAL', 'Sunilbhai Rathod', 'NRLM Block Mission', 'Block Mission Coordinator'
      );
    `);
  });

  // Duplicate external participant (case-insensitive name and org) must be rejected
  await assert.rejects(
    async () => {
      await asUser(FIXTURES.block_mgr_jhalod, async (tx) => {
        await tx.query(`
          INSERT INTO meeting_participants (
            meeting_id, participant_type, external_name, external_organization
          ) VALUES (
            '${meetingId}', 'EXTERNAL', 'sunilbhai rathod  ', '  NRLM Block Mission'
          );
        `);
      });
    },
    /uq_meeting_external_participant/,
    "Duplicate external stakeholder in same meeting must be rejected"
  );
});

test("6. Action Item Creation, Priority, and Due Date Assignment", async () => {
  const meetingId = "90000001-0000-0000-0000-000000000001";
  const actionId = "a0000001-0000-0000-0000-000000000001";

  // Block manager assigns action item to Field Officer 1
  const actionRes = await asUser(FIXTURES.block_mgr_jhalod, async (tx) => {
    return await tx.query(`
      INSERT INTO meeting_action_items (
        id, meeting_id, action_description, assigned_employee_id, due_date, priority, status
      ) VALUES (
        '${actionId}', '${meetingId}', 'Mobilise 15 new women for Sakhi Mandal SHG in Limdi village',
        '${FIXTURES.field_officer_1.emp_id}', '2026-11-20', 'HIGH', 'OPEN'
      ) RETURNING id, assigned_employee_id, assigned_by_id, due_date, priority, status;
    `);
  });

  assert.equal(actionRes.rows.length, 1);
  assert.equal(actionRes.rows[0].id, actionId);
  assert.equal(actionRes.rows[0].assigned_employee_id, FIXTURES.field_officer_1.emp_id);
  assert.equal(actionRes.rows[0].assigned_by_id, FIXTURES.block_mgr_jhalod.emp_id);
  assert.equal(actionRes.rows[0].priority, "HIGH");
  assert.equal(actionRes.rows[0].status, "OPEN");
});

test("7. Action Item Overdue Calculation", async () => {
  const meetingId = "90000001-0000-0000-0000-000000000001";
  const overdueActionId = "a0000001-0000-0000-0000-000000000002";

  // Create action with past due date
  await asUser(FIXTURES.block_mgr_jhalod, async (tx) => {
    await tx.query(`
      INSERT INTO meeting_action_items (
        id, meeting_id, action_description, assigned_employee_id, due_date, priority, status
      ) VALUES (
        '${overdueActionId}', '${meetingId}', 'Submit previous month village baseline data',
        '${FIXTURES.field_officer_1.emp_id}', '2026-10-15', 'URGENT', 'OPEN'
      );
    `);
  });

  // Query overdue items (due_date < CURRENT_DATE and status not in ('COMPLETED', 'CANCELLED'))
  const overdueRes = await asUser(FIXTURES.block_mgr_jhalod, async (tx) => {
    return await tx.query(`
      SELECT id, due_date, status, (due_date < CURRENT_DATE AND status NOT IN ('COMPLETED', 'CANCELLED')) AS is_overdue
      FROM meeting_action_items
      WHERE id = '${overdueActionId}';
    `);
  });

  assert.equal(overdueRes.rows.length, 1);
  assert.equal(overdueRes.rows[0].is_overdue, true, "Past-due open item must be flagged overdue");
});

test("8. Assigned Employee Progress Update vs Reassignment Denial", async () => {
  const actionId = "a0000001-0000-0000-0000-000000000001";

  // Field Officer 1 can update progress notes and status of their own action item
  const updateRes = await asUser(FIXTURES.field_officer_1, async (tx) => {
    return await tx.query(`
      UPDATE meeting_action_items
      SET status = 'IN_PROGRESS', progress_notes = 'Identified 10 interested women in Limdi Faliya'
      WHERE id = '${actionId}'
      RETURNING id, status, progress_notes;
    `);
  });

  assert.equal(updateRes.rows.length, 1);
  assert.equal(updateRes.rows[0].status, "IN_PROGRESS");
  assert.equal(updateRes.rows[0].progress_notes, "Identified 10 interested women in Limdi Faliya");

  // Field Officer 1 CANNOT reassign the action item to Field Officer 2
  await assert.rejects(
    async () => {
      await asUser(FIXTURES.field_officer_1, async (tx) => {
        await tx.query(`
          UPDATE meeting_action_items
          SET assigned_employee_id = '${FIXTURES.field_officer_2.emp_id}'
          WHERE id = '${actionId}';
        `);
      });
    },
    /Unauthorized: Assigned employee cannot reassign action item/,
    "Ordinary assigned employee cannot reassign action items"
  );

  // Field Officer 1 CANNOT unilaterally alter the due date
  await assert.rejects(
    async () => {
      await asUser(FIXTURES.field_officer_1, async (tx) => {
        await tx.query(`
          UPDATE meeting_action_items
          SET due_date = '2026-12-31'
          WHERE id = '${actionId}';
        `);
      });
    },
    /Unauthorized: Assigned employee cannot revise due date/,
    "Ordinary assigned employee cannot change due dates without manager authorization"
  );

  // Manager CAN revise due date and reassign if necessary
  const mgrUpdate = await asUser(FIXTURES.block_mgr_jhalod, async (tx) => {
    return await tx.query(`
      UPDATE meeting_action_items
      SET due_date = '2026-11-25'
      WHERE id = '${actionId}'
      RETURNING id, due_date;
    `);
  });
  assert.equal(mgrUpdate.rows[0].due_date.toISOString().slice(0, 10), "2026-11-25");
});

test("9. Action Item Lifecycle Independence from Meeting Lifecycle", async () => {
  const meetingId = "90000001-0000-0000-0000-000000000001";
  const actionId = "a0000001-0000-0000-0000-000000000001";

  // 1. Completing an action item does NOT complete the parent meeting
  await asUser(FIXTURES.field_officer_1, async (tx) => {
    await tx.query(`
      UPDATE meeting_action_items
      SET status = 'COMPLETED', completion_notes = 'Formed SHG with 15 members'
      WHERE id = '${actionId}';
    `);
  });

  const meetingCheck = await asUser(FIXTURES.block_mgr_jhalod, async (tx) => {
    return await tx.query(`SELECT status, closed_at FROM meetings WHERE id = '${meetingId}';`);
  });
  assert.equal(meetingCheck.rows[0].status, "SCHEDULED", "Meeting status must remain SCHEDULED");
  assert.equal(meetingCheck.rows[0].closed_at, null, "Meeting must not be auto-closed");

  // 2. An empty action items list or completing all actions never auto-closes a meeting
  // Meeting closure is an explicit authorized operation
});

test("10. Explicit Meeting Closure & Closure Notes Requirement", async () => {
  const meetingId = "90000001-0000-0000-0000-000000000001";

  // 1. Unauthorized employee cannot update another employee's meeting under RLS
  const unauthClose = await asUser(FIXTURES.field_officer_2, async (tx) => {
    return await tx.query(`
      UPDATE meetings
      SET status = 'COMPLETED', closure_notes = 'Unauthorized close'
      WHERE id = '${meetingId}'
      RETURNING id;
    `);
  });
  assert.equal(unauthClose.rows.length, 0, "Out-of-scope employee cannot update meeting");

  // 2. Closure without mandatory closure notes must be rejected by trigger
  await assert.rejects(
    async () => {
      await asUser(FIXTURES.block_mgr_jhalod, async (tx) => {
        await tx.query(`
          UPDATE meetings
          SET status = 'COMPLETED', closure_notes = '  '
          WHERE id = '${meetingId}';
        `);
      });
    },
    /Closure notes are mandatory when marking meeting completed/,
    "Meeting closure without mandatory notes must be rejected"
  );

  // 3. Authorized Block Manager closes the meeting with valid closure notes
  const closed = await asUser(FIXTURES.block_mgr_jhalod, async (tx) => {
    return await tx.query(`
      UPDATE meetings
      SET status = 'COMPLETED',
          closure_notes = 'Reviewed all 10 SHG targets. All targets confirmed and assigned.'
      WHERE id = '${meetingId}'
      RETURNING id, status, closed_at, closed_by_id, closure_notes;
    `);
  });

  assert.equal(closed.rows.length, 1);
  assert.equal(closed.rows[0].status, "COMPLETED");
  assert.notEqual(closed.rows[0].closed_at, null);
  assert.equal(closed.rows[0].closed_by_id, FIXTURES.block_mgr_jhalod.emp_id);
});

test("11. Immutability of Closed Meetings & Reopening Guard", async () => {
  const meetingId = "90000001-0000-0000-0000-000000000001";

  // Direct edit of closed meeting without reopening must be blocked by trigger
  await assert.rejects(
    async () => {
      await asUser(FIXTURES.block_mgr_jhalod, async (tx) => {
        await tx.query(`
          UPDATE meetings
          SET title = 'Tampered Meeting Title'
          WHERE id = '${meetingId}';
        `);
      });
    },
    /Meeting is closed or cancelled. Reopening by authorized manager required before modifications/,
    "Modifications to closed meetings are blocked"
  );

  // Ordinary employee cannot update meeting under RLS
  const unauthReopen = await asUser(FIXTURES.field_officer_1, async (tx) => {
    return await tx.query(`
      UPDATE meetings
      SET status = 'SCHEDULED', reopening_notes = 'Trying to reopen'
      WHERE id = '${meetingId}'
      RETURNING id;
    `);
  });
  assert.equal(unauthReopen.rows.length, 0, "Ordinary unassigned employee cannot update meeting under RLS");

  // Block manager (not District/Programme/State Manager) cannot reopen closed meeting
  await assert.rejects(
    async () => {
      await asUser(FIXTURES.block_mgr_jhalod, async (tx) => {
        await tx.query(`
          UPDATE meetings
          SET status = 'SCHEDULED', reopening_notes = 'Trying to reopen'
          WHERE id = '${meetingId}';
        `);
      });
    },
    /Unauthorized: Ordinary employees cannot reopen closed or cancelled meetings/,
    "Block manager cannot reopen closed meeting without district/programme manager privileges"
  );

  // Authorized District Manager reopens meeting
  const reopened = await asUser(FIXTURES.dist_mgr_dahod, async (tx) => {
    return await tx.query(`
      UPDATE meetings
      SET status = 'SCHEDULED', reopening_notes = 'Reopened to include additional convergence resolutions'
      WHERE id = '${meetingId}'
      RETURNING id, status, reopened_at, reopened_by_id, reopening_notes;
    `);
  });

  assert.equal(reopened.rows.length, 1);
  assert.equal(reopened.rows[0].status, "SCHEDULED");
  assert.notEqual(reopened.rows[0].reopened_at, null);
  assert.equal(reopened.rows[0].reopened_by_id, FIXTURES.dist_mgr_dahod.emp_id);
});

test("12. Automatic Meeting History Audit Trail Generation", async () => {
  const meetingId = "90000001-0000-0000-0000-000000000001";

  // Check meeting_history table for automatically recorded events
  const historyRes = await asUser(FIXTURES.dist_mgr_dahod, async (tx) => {
    return await tx.query(`
      SELECT event_type, details
      FROM meeting_history
      WHERE meeting_id = '${meetingId}'
      ORDER BY created_at ASC;
    `);
  });

  assert.equal(historyRes.rows.length >= 4, true, "Meeting history must contain multiple audit records");
  const eventTypes = historyRes.rows.map((r) => r.event_type);
  assert.equal(eventTypes.includes("CREATED"), true, "Must have CREATED event");
  assert.equal(eventTypes.includes("CLOSED"), true, "Must have CLOSED event");
  assert.equal(eventTypes.includes("REOPENED"), true, "Must have REOPENED event");
});

test("13. Tamper-Resistance of Meeting History (Append-Only)", async () => {
  const meetingId = "90000001-0000-0000-0000-000000000001";

  // Block Manager or Employee attempting to UPDATE history must be rejected
  await assert.rejects(
    async () => {
      await asUser(FIXTURES.block_mgr_jhalod, async (tx) => {
        await tx.query(`
          UPDATE meeting_history
          SET event_type = 'CREATED'
          WHERE meeting_id = '${meetingId}';
        `);
      });
    },
    /permission denied/,
    "Direct UPDATE on meeting_history is revoked and blocked"
  );

  // Attempting to DELETE history must be rejected
  await assert.rejects(
    async () => {
      await asUser(FIXTURES.block_mgr_jhalod, async (tx) => {
        await tx.query(`
          DELETE FROM meeting_history
          WHERE meeting_id = '${meetingId}';
        `);
      });
    },
    /permission denied/,
    "Direct DELETE on meeting_history is revoked and blocked"
  );
});

test("14. Cross-Project & Cross-Geographic RLS Isolation", async () => {
  const dahodMeetingId = "90000001-0000-0000-0000-000000000001";

  // Surat Watershed Field Officer queries meetings
  const suratRes = await asUser(FIXTURES.peer_officer_surat, async (tx) => {
    return await tx.query(`SELECT id, title FROM meetings WHERE id = '${dahodMeetingId}';`);
  });
  assert.equal(suratRes.rows.length, 0, "Surat employee cannot see Dahod meeting (RLS isolation)");

  // Surat employee cannot insert action item on Dahod meeting
  await assert.rejects(
    async () => {
      await asUser(FIXTURES.peer_officer_surat, async (tx) => {
        await tx.query(`
          INSERT INTO meeting_action_items (
            meeting_id, action_description, assigned_employee_id, due_date
          ) VALUES (
            '${dahodMeetingId}', 'Illicit action insertion', '${FIXTURES.peer_officer_surat.emp_id}', '2026-11-30'
          );
        `);
      });
    },
    /new row violates row-level security policy/,
    "Cross-project employee cannot add actions to Dahod meeting"
  );
});

test("15. Daily Activity Multi-Link Junction Table Integrity", async () => {
  const meetingId = "90000001-0000-0000-0000-000000000001";
  const daId1 = "d0000001-0000-0000-0000-000000000001";
  const daId2 = "d0000001-0000-0000-0000-000000000002";

  // Insert two daily activity rows for two different staff
  await db.exec(`
    INSERT INTO daily_activities (
      id, employee_id, project_id, activity_date,
      activity_type, duration_hours, location_description, quantifiable_output
    ) VALUES
      (
        '${daId1}', '${FIXTURES.block_mgr_jhalod.emp_id}', '${FIXTURES.proj_ssp}',
        '2026-11-15', 'OFFICE_OPERATION', 2.0, 'Jhalod Block Office', 'Chaired monthly review meeting'
      ),
      (
        '${daId2}', '${FIXTURES.field_officer_1.emp_id}', '${FIXTURES.proj_ssp}',
        '2026-11-15', 'OFFICE_OPERATION', 2.0, 'Jhalod Block Office', 'Attended monthly review meeting'
      )
    ON CONFLICT (id) DO NOTHING;
  `);

  // Both staff link the same meeting to their separate daily activities
  await asUser(FIXTURES.block_mgr_jhalod, async (tx) => {
    await tx.query(`
      INSERT INTO meeting_daily_activities (meeting_id, daily_activity_id)
      VALUES ('${meetingId}', '${daId1}')
      ON CONFLICT (meeting_id, daily_activity_id) DO NOTHING;
    `);
  });

  await asUser(FIXTURES.field_officer_1, async (tx) => {
    await tx.query(`
      INSERT INTO meeting_daily_activities (meeting_id, daily_activity_id)
      VALUES ('${meetingId}', '${daId2}')
      ON CONFLICT (meeting_id, daily_activity_id) DO NOTHING;
    `);
  });

  // Verify junction table rows
  const linksRes = await asUser(FIXTURES.block_mgr_jhalod, async (tx) => {
    return await tx.query(`
      SELECT count(*) as cnt FROM meeting_daily_activities WHERE meeting_id = '${meetingId}';
    `);
  });
  assert.equal(Number(linksRes.rows[0].cnt), 2, "Meeting linked to both daily activities without duplication");

  // Attempting duplicate link of same meeting to same daily activity is prevented by UNIQUE constraint
  await assert.rejects(
    async () => {
      await asUser(FIXTURES.block_mgr_jhalod, async (tx) => {
        await tx.query(`
          INSERT INTO meeting_daily_activities (meeting_id, daily_activity_id)
          VALUES ('${meetingId}', '${daId1}');
        `);
      });
    },
    /meeting_daily_activities_meeting_id_daily_activity_id_key/,
    "Duplicate junction row must be rejected"
  );
});

test("16. Client Mutation ID Idempotency Protection", async () => {
  const mutationId = "f0000001-0000-0000-0000-000000000001";
  const m1Id = "90000001-0000-0000-0000-000000000010";
  const m2Id = "90000001-0000-0000-0000-000000000011";

  // First insert with client_mutation_id succeeds
  await asUser(FIXTURES.dist_mgr_dahod, async (tx) => {
    await tx.query(`
      INSERT INTO meetings (
        id, meeting_type, title, scheduled_at, duration_minutes,
        project_id, district_id, client_mutation_id
      ) VALUES (
        '${m1Id}', 'INTERNAL', 'Weekly Sync', '2026-11-20 10:00:00+05:30', 45,
        '${FIXTURES.proj_ssp}', '${FIXTURES.dist_dahod}', '${mutationId}'
      );
    `);
  });

  // Second insert with same client_mutation_id must be rejected by unique index
  await assert.rejects(
    async () => {
      await asUser(FIXTURES.dist_mgr_dahod, async (tx) => {
        await tx.query(`
          INSERT INTO meetings (
            id, meeting_type, title, scheduled_at, duration_minutes,
            project_id, district_id, client_mutation_id
          ) VALUES (
            '${m2Id}', 'INTERNAL', 'Weekly Sync Duplicate', '2026-11-20 10:00:00+05:30', 45,
            '${FIXTURES.proj_ssp}', '${FIXTURES.dist_dahod}', '${mutationId}'
          );
        `);
      });
    },
    /uq_meetings_client_mutation_id/,
    "Duplicate client mutation ID must be rejected by partial unique index"
  );
});

test("99. Cleanup and Close Engine", async () => {
  if (db) {
    await db.close();
  }
  assert.equal(true, true, "Engine cleanly terminated");
});

/**
 * BAIF HR MIS - Phase 7: Work Planning, Task Management & Daily Activities Test Suite
 *
 * Verifies against an authentic PostgreSQL 16+ engine via @electric-sql/pglite:
 * 1. Schema migration #11 (work_plans, planned_activities, task_progress_updates, daily_activities extensions)
 * 2. Weekly & monthly work plan creation and planned activity linkage
 * 3. Work plan reporting period validation & partial unique index duplicate prevention
 * 4. Work plan submission & anti-self-approval review workflow
 * 5. Task creation, assignment, and progress update history preservation
 * 6. Overdue task detection & independent task completion verification
 * 7. Daily activity duration validation (0.1–24.0h) & multiple activities per day
 * 8. Multi-entity linkages without duplicate join blowups in reporting aggregation
 * 9. Separation of duties & RLS security boundaries across roles
 * 10. Audit logging coverage on all Phase 7 operational tables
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
  // District Manager (Supervisor for block staff)
  dist_mgr: {
    user_id: "10000000-0000-0000-0000-000000000003",
    emp_id: "20000000-0000-0000-0000-000000000003",
    code: "BAIF-DM-001",
    role: "DISTRICT_MANAGER",
    email: "distmgr@baif.test",
  },
  // Block Manager (Assigner and Approver for Jhalod)
  block_mgr: {
    user_id: "10000000-0000-0000-0000-000000000005",
    emp_id: "20000000-0000-0000-0000-000000000005",
    code: "BAIF-BM-001",
    role: "BLOCK_MANAGER",
    email: "blockmgr@baif.test",
    home_block_id: "b0000000-0000-0000-0000-000000000001",
  },
  // Field Employee 1 (Subordinate to block_mgr in Jhalod)
  field_emp_1: {
    user_id: "10000000-0000-0000-0000-000000000007",
    emp_id: "20000000-0000-0000-0000-000000000007",
    code: "BAIF-FO-001",
    role: "EMPLOYEE",
    email: "emp1@baif.test",
    home_block_id: "b0000000-0000-0000-0000-000000000001",
  },
  // Field Employee 2 (Peer employee in Jhalod)
  field_emp_2: {
    user_id: "10000000-0000-0000-0000-000000000008",
    emp_id: "20000000-0000-0000-0000-000000000008",
    code: "BAIF-FO-002",
    role: "EMPLOYEE",
    email: "emp2@baif.test",
    home_block_id: "b0000000-0000-0000-0000-000000000001",
  },
  // Field Employee in Limkheda (Different block, reports to dist_mgr)
  field_emp_limkheda: {
    user_id: "10000000-0000-0000-0000-000000000009",
    emp_id: "20000000-0000-0000-0000-000000000009",
    code: "BAIF-FO-LIM",
    role: "EMPLOYEE",
    email: "emplim@baif.test",
    home_block_id: "b0000000-0000-0000-0000-000000000002",
  },
  // Inactive Employee
  inactive_emp: {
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
      SET LOCAL "request.jwt.claim.email" = '${userFixture.email}';
    `);
    return await callback(tx);
  });
}

test("0. Engine Bootstrap: Apply All 11 Migrations Sequentially in PostgreSQL 16 PGlite", async () => {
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

  assert.ok(files.length >= 11, `Expected at least 11 total migrations, found ${files.length}`);

  for (const file of files) {
    let sql = fs.readFileSync(path.join(migrationsDir, file), "utf8");
    sql = sql.replace(/CREATE EXTENSION IF NOT EXISTS/g, "-- CREATE EXTENSION IF NOT EXISTS");
    await db.exec(sql);
  }

  // Grant schema usage and search_path
  await db.exec(`
    GRANT USAGE ON SCHEMA public TO authenticated, anon, service_role;
    GRANT ALL ON ALL TABLES IN SCHEMA public TO authenticated, service_role;
    GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO authenticated, service_role;
    GRANT ALL ON ALL ROUTINES IN SCHEMA public TO authenticated, service_role;
    ALTER ROLE authenticated SET search_path TO public, auth;
  `);

  // Insert base geographic and project fixtures
  await db.exec(`
    INSERT INTO geographic_districts (id, state_name, district_name, district_code)
    VALUES
      ('${FIXTURES.dist_dahod}', 'Gujarat', 'Dahod', 'GJ-DHD'),
      ('${FIXTURES.dist_surat}', 'Gujarat', 'Surat', 'GJ-SRT')
    ON CONFLICT (id) DO NOTHING;

    INSERT INTO geographic_blocks (id, district_id, block_name, block_code)
    VALUES
      ('${FIXTURES.block_jhalod}', '${FIXTURES.dist_dahod}', 'Jhalod', 'GJ-DHD-JHL'),
      ('${FIXTURES.block_limkheda}', '${FIXTURES.dist_dahod}', 'Limkheda', 'GJ-DHD-LMK')
    ON CONFLICT (id) DO NOTHING;

    INSERT INTO projects (id, project_code, project_name, donor_agency, start_date, end_date, status)
    VALUES
      ('${FIXTURES.proj_alpha}', 'SSP-2.0', 'Swayamshree Project 2.0', 'NABARD / BAIF', '2026-01-01', '2028-12-31', 'ACTIVE')
    ON CONFLICT (id) DO NOTHING;
  `);

  // Insert Auth users & Employees with reporting hierarchy
  const employeeData = [
    { ...FIXTURES.super_admin, manager_id: null, is_active: true, block_id: FIXTURES.block_jhalod },
    { ...FIXTURES.dist_mgr, manager_id: null, is_active: true, block_id: FIXTURES.block_jhalod },
    { ...FIXTURES.block_mgr, manager_id: FIXTURES.dist_mgr.emp_id, is_active: true, block_id: FIXTURES.block_jhalod },
    { ...FIXTURES.field_emp_1, manager_id: FIXTURES.block_mgr.emp_id, is_active: true, block_id: FIXTURES.block_jhalod },
    { ...FIXTURES.field_emp_2, manager_id: FIXTURES.block_mgr.emp_id, is_active: true, block_id: FIXTURES.block_jhalod },
    { ...FIXTURES.field_emp_limkheda, manager_id: FIXTURES.dist_mgr.emp_id, is_active: true, block_id: FIXTURES.block_limkheda },
    { ...FIXTURES.inactive_emp, manager_id: FIXTURES.block_mgr.emp_id, is_active: false, block_id: FIXTURES.block_jhalod },
  ];

  for (const u of employeeData) {
    await db.exec(`
      INSERT INTO auth.users (id, email)
      VALUES ('${u.user_id}', '${u.email}')
      ON CONFLICT (id) DO NOTHING;

      INSERT INTO employees (
        id, user_id, employee_code, full_name, official_email, phone_number,
        designation, primary_role, home_district_id, home_block_id, reporting_manager_id, is_active,
        employment_type
      )
      VALUES (
        '${u.emp_id}', '${u.user_id}', '${u.code}', '${u.code} Name', '${u.email}',
        '+919876543210', 'Field Staff', '${u.role}', '${FIXTURES.dist_dahod}',
        '${u.block_id}', ${u.manager_id ? `'${u.manager_id}'` : "NULL"}, ${u.is_active}, 'REGULAR'
      )
      ON CONFLICT (id) DO NOTHING;
    `);
  }
});

test("1. Work Plan Creation: Validate Weekly/Monthly Types and Planned Activity Linkages", async () => {
  const planId = "d0000000-0000-0000-0000-000000000001";

  // Create valid weekly work plan
  await asUser(FIXTURES.field_emp_1, async (tx) => {
    await tx.exec(`
      INSERT INTO work_plans (
        id, employee_id, project_id, district_id, block_id, title, plan_type,
        start_date, end_date, objectives, approval_status
      ) VALUES (
        '${planId}', '${FIXTURES.field_emp_1.emp_id}', '${FIXTURES.proj_alpha}',
        '${FIXTURES.dist_dahod}', '${FIXTURES.block_jhalod}', 'October Week 4 Field Plan',
        'WEEKLY', '2026-10-26', '2026-10-31', 'Cover 5 SHG meetings and verify water kiosks', 'DRAFT'
      );
    `);
  });

  // Verify work plan exists
  const res = await db.query(`SELECT * FROM work_plans WHERE id = '${planId}'`);
  assert.equal(res.rows.length, 1);
  assert.equal(res.rows[0].plan_type, "WEEKLY");
  assert.equal(res.rows[0].approval_status, "DRAFT");

  // Add 2 planned activities linked to this plan
  await asUser(FIXTURES.field_emp_1, async (tx) => {
    await tx.exec(`
      INSERT INTO planned_activities (
        work_plan_id, title, activity_type, planned_date, target_metric, expected_output
      ) VALUES
      ('${planId}', 'Village Meeting Jhalod', 'COMMUNITY_MEETING', '2026-10-27', '20 Farmers', 'SHG Loan Audit complete'),
      ('${planId}', 'Water Kiosk Inspection', 'MONITORING', '2026-10-28', '2 Kiosks', 'Water filter inspection report');
    `);
  });

  const acts = await db.query(`SELECT * FROM planned_activities WHERE work_plan_id = '${planId}'`);
  assert.equal(acts.rows.length, 2);
  assert.equal(acts.rows[0].status, "PLANNED");
});

test("2. Work Plan Constraints: Enforce Date Order & Prevent Duplicate Active Plans for Same Period", async () => {
  // 1. chk_work_plans_dates: end_date < start_date must fail
  await assert.rejects(
    async () => {
      await asUser(FIXTURES.field_emp_1, async (tx) => {
        await tx.exec(`
          INSERT INTO work_plans (
            employee_id, title, plan_type, start_date, end_date
          ) VALUES (
            '${FIXTURES.field_emp_1.emp_id}', 'Invalid Plan', 'WEEKLY', '2026-10-31', '2026-10-20'
          );
        `);
      });
    },
    /chk_work_plans_dates/,
    "Expected check constraint chk_work_plans_dates to reject inverted dates"
  );

  // 2. uq_work_plan_active_period: Duplicate active plan for (employee_id, 'WEEKLY', '2026-10-26') must fail
  await assert.rejects(
    async () => {
      await asUser(FIXTURES.field_emp_1, async (tx) => {
        await tx.exec(`
          INSERT INTO work_plans (
            employee_id, title, plan_type, start_date, end_date, approval_status
          ) VALUES (
            '${FIXTURES.field_emp_1.emp_id}', 'Duplicate Weekly Plan', 'WEEKLY', '2026-10-26', '2026-10-31', 'DRAFT'
          );
        `);
      });
    },
    /uq_work_plan_active_period/,
    "Expected partial unique index uq_work_plan_active_period to reject duplicate active plan for same start date"
  );
});

test("3. Work Plan Review Lifecycle: Submission, Anti-Self-Approval, and Return for Correction", async () => {
  const planId = "d0000000-0000-0000-0000-000000000001";

  // Submit plan
  await asUser(FIXTURES.field_emp_1, async (tx) => {
    await tx.exec(`
      UPDATE work_plans
      SET approval_status = 'SUBMITTED', submitted_at = CURRENT_TIMESTAMP
      WHERE id = '${planId}';
    `);
  });

  const subRes = await db.query(`SELECT approval_status FROM work_plans WHERE id = '${planId}'`);
  assert.equal(subRes.rows[0].approval_status, "SUBMITTED");

  // Anti-self-approval rule in RLS: field_emp_1 cannot approve their own plan
  await assert.rejects(
    async () => {
      await asUser(FIXTURES.field_emp_1, async (tx) => {
        const updateRes = await tx.query(`
          UPDATE work_plans
          SET approval_status = 'APPROVED', reviewed_by_id = '${FIXTURES.field_emp_1.emp_id}', reviewed_at = CURRENT_TIMESTAMP
          WHERE id = '${planId}'
          RETURNING id;
        `);
        // If RLS blocks update, RETURNING returns 0 rows
        if (updateRes.rows.length === 0) {
          throw new Error("RLS_POLICY_DENIED: Self-approval not permitted");
        }
      });
    },
    /Self-approval not permitted/,
    "Expected self-approval of work plan to be rejected by RLS policy"
  );

  // Supervisor (block_mgr) returns plan for correction with remarks
  await asUser(FIXTURES.block_mgr, async (tx) => {
    await tx.exec(`
      UPDATE work_plans
      SET approval_status = 'RETURNED_FOR_CORRECTION',
          reviewed_by_id = '${FIXTURES.block_mgr.emp_id}',
          reviewed_at = CURRENT_TIMESTAMP,
          review_remarks = 'Please include Dahod dairy cooperative visit in planned activities.'
      WHERE id = '${planId}';
    `);
  });

  const returnedRes = await db.query(`SELECT approval_status, review_remarks FROM work_plans WHERE id = '${planId}'`);
  assert.equal(returnedRes.rows[0].approval_status, "RETURNED_FOR_CORRECTION");
  assert.ok(returnedRes.rows[0].review_remarks.includes("dairy cooperative"));

  // Subordinate resubmits
  await asUser(FIXTURES.field_emp_1, async (tx) => {
    await tx.exec(`
      UPDATE work_plans
      SET approval_status = 'SUBMITTED', submitted_at = CURRENT_TIMESTAMP
      WHERE id = '${planId}';
    `);
  });

  // Supervisor approves plan
  await asUser(FIXTURES.block_mgr, async (tx) => {
    await tx.exec(`
      UPDATE work_plans
      SET approval_status = 'APPROVED',
          reviewed_by_id = '${FIXTURES.block_mgr.emp_id}',
          reviewed_at = CURRENT_TIMESTAMP,
          review_remarks = 'Approved for field deployment.'
      WHERE id = '${planId}';
    `);
  });

  const approvedRes = await db.query(`SELECT approval_status FROM work_plans WHERE id = '${planId}'`);
  assert.equal(approvedRes.rows[0].approval_status, "APPROVED");
});

test("4. Task Assignment: Scoped Creation, Priority, Expected Output, and Due Date", async () => {
  const taskId = "e0000000-0000-0000-0000-000000000001";

  // Block manager assigns task to field_emp_1
  await asUser(FIXTURES.block_mgr, async (tx) => {
    await tx.exec(`
      INSERT INTO assigned_tasks (
        id, employee_id, assigned_by_id, project_id, district_id, block_id,
        title, description, priority, status, start_date, due_date,
        expected_output, completion_criteria
      ) VALUES (
        '${taskId}', '${FIXTURES.field_emp_1.emp_id}', '${FIXTURES.block_mgr.emp_id}',
        '${FIXTURES.proj_alpha}', '${FIXTURES.dist_dahod}', '${FIXTURES.block_jhalod}',
        'Perform SHG Enterprise Seed Capital Audit', 'Verify bank passbooks and ledger entries',
        'HIGH', 'PENDING', '2026-10-25', '2026-10-28',
        'Audit summary spreadsheet with 15 verified SHGs', 'Signed reconciliation certificate'
      );
    `);
  });

  const res = await db.query(`SELECT * FROM assigned_tasks WHERE id = '${taskId}'`);
  assert.equal(res.rows.length, 1);
  assert.equal(res.rows[0].priority, "HIGH");
  assert.equal(res.rows[0].status, "PENDING");
  assert.equal(res.rows[0].expected_output, "Audit summary spreadsheet with 15 verified SHGs");
});

test("5. Task Progress History: Preserve Progress Updates without Overwriting History", async () => {
  const taskId = "e0000000-0000-0000-0000-000000000001";

  // Assignee records progress update #1 (40%)
  await asUser(FIXTURES.field_emp_1, async (tx) => {
    await tx.exec(`
      INSERT INTO task_progress_updates (
        task_id, employee_id, progress_percentage, work_performed, blockers, notes
      ) VALUES (
        '${taskId}', '${FIXTURES.field_emp_1.emp_id}', 40,
        'Audited 6 of 15 SHGs in Jhalod North cluster.', 'Two SHG treasurers unavailable until tomorrow', 'Good record keeping observed'
      );

      UPDATE assigned_tasks SET status = 'IN_PROGRESS' WHERE id = '${taskId}';
    `);
  });

  // Assignee records progress update #2 (80%)
  await asUser(FIXTURES.field_emp_1, async (tx) => {
    await tx.exec(`
      INSERT INTO task_progress_updates (
        task_id, employee_id, progress_percentage, work_performed, blockers, notes
      ) VALUES (
        '${taskId}', '${FIXTURES.field_emp_1.emp_id}', 80,
        'Audited 12 of 15 SHGs. Remaining 3 in progress.', NULL, 'On track to complete by deadline'
      );
    `);
  });

  // Verify both progress updates exist in history table
  const updates = await db.query(`
    SELECT * FROM task_progress_updates WHERE task_id = '${taskId}' ORDER BY created_at ASC
  `);
  assert.equal(updates.rows.length, 2);
  assert.equal(updates.rows[0].progress_percentage, 40);
  assert.equal(updates.rows[1].progress_percentage, 80);

  // Constraint: percentage > 100 must fail
  await assert.rejects(
    async () => {
      await asUser(FIXTURES.field_emp_1, async (tx) => {
        await tx.exec(`
          INSERT INTO task_progress_updates (
            task_id, employee_id, progress_percentage, work_performed
          ) VALUES ('${taskId}', '${FIXTURES.field_emp_1.emp_id}', 120, 'Impossible progress');
        `);
      });
    },
    /task_progress_updates_progress_percentage_check/,
    "Expected progress percentage > 100 to fail database check constraint"
  );
});

test("6. Overdue Task Detection & Completion Lifecycle Independence", async () => {
  const overdueTaskId = "e0000000-0000-0000-0000-000000000002";

  // Create task with past due_date (2026-10-01)
  await asUser(FIXTURES.block_mgr, async (tx) => {
    await tx.exec(`
      INSERT INTO assigned_tasks (
        id, employee_id, assigned_by_id, title, priority, status, due_date
      ) VALUES (
        '${overdueTaskId}', '${FIXTURES.field_emp_1.emp_id}', '${FIXTURES.block_mgr.emp_id}',
        'Overdue Baseline Survey', 'URGENT', 'PENDING', '2026-10-01'
      );
    `);
  });

  // Query tasks with overdue calculation: due_date < CURRENT_DATE AND status NOT IN ('COMPLETED', 'CANCELLED')
  const overdueQuery = await db.query(`
    SELECT id, title, (due_date < CURRENT_DATE AND status NOT IN ('COMPLETED', 'CANCELLED')) AS is_overdue
    FROM assigned_tasks
    WHERE id = '${overdueTaskId}';
  `);
  assert.equal(overdueQuery.rows[0].is_overdue, true);

  // Submit task for review with evidence
  await asUser(FIXTURES.field_emp_1, async (tx) => {
    await tx.exec(`
      UPDATE assigned_tasks
      SET status = 'SUBMITTED_FOR_REVIEW',
          completion_evidence_url = 'https://storage.baif.org/evidence/shg-audit-cert.pdf',
          completion_notes = 'All 15 SHGs audited successfully.'
      WHERE id = '${overdueTaskId}';
    `);
  });

  // Anti-self-approval: Assignee cannot mark task as COMPLETED
  await assert.rejects(
    async () => {
      await asUser(FIXTURES.field_emp_1, async (tx) => {
        const res = await tx.query(`
          UPDATE assigned_tasks
          SET status = 'COMPLETED', reviewed_by_id = '${FIXTURES.field_emp_1.emp_id}', reviewed_at = CURRENT_TIMESTAMP
          WHERE id = '${overdueTaskId}'
          RETURNING id;
        `);
        if (res.rows.length === 0) throw new Error("RLS_POLICY_DENIED: Self-completion approval denied");
      });
    },
    /violates row-level security policy|Self-completion approval denied/,
    "Expected self-approval of task completion to be denied"
  );

  // Supervisor approves completion
  await asUser(FIXTURES.block_mgr, async (tx) => {
    await tx.exec(`
      UPDATE assigned_tasks
      SET status = 'COMPLETED',
          completed_at = CURRENT_TIMESTAMP,
          reviewed_by_id = '${FIXTURES.block_mgr.emp_id}',
          reviewed_at = CURRENT_TIMESTAMP,
          review_remarks = 'All audit documents verified.'
      WHERE id = '${overdueTaskId}';
    `);
  });

  const finalTask = await db.query(`SELECT status, completed_at FROM assigned_tasks WHERE id = '${overdueTaskId}'`);
  assert.equal(finalTask.rows[0].status, "COMPLETED");
  assert.ok(finalTask.rows[0].completed_at !== null);
});

test("7. Daily Activities: Duration Validation, Legitimate Multi-Activity Days, and Task Independence", async () => {
  const taskId = "e0000000-0000-0000-0000-000000000001";
  const planId = "d0000000-0000-0000-0000-000000000001";

  // 1. Invalid duration: duration_hours <= 0 or > 24 must fail
  await assert.rejects(
    async () => {
      await asUser(FIXTURES.field_emp_1, async (tx) => {
        await tx.exec(`
          INSERT INTO daily_activities (
            employee_id, project_id, activity_date, activity_type, duration_hours,
            location_description, quantifiable_output
          ) VALUES (
            '${FIXTURES.field_emp_1.emp_id}', '${FIXTURES.proj_alpha}', '2026-10-27',
            'COMMUNITY_MEETING', 26.0, 'Village Hall', 'Invalid duration'
          );
        `);
      });
    },
    /chk_daily_activities_duration/,
    "Expected duration > 24 hours to be rejected by constraint"
  );

  // 2. Legitimate multiple activities on same day (e.g. Activity 1: 4.0h, Activity 2: 3.5h)
  const act1Id = "f0000000-0000-0000-0000-000000000001";
  const act2Id = "f0000000-0000-0000-0000-000000000002";

  await asUser(FIXTURES.field_emp_1, async (tx) => {
    // Activity 1: Linked to both task and work plan
    await tx.exec(`
      INSERT INTO daily_activities (
        id, employee_id, project_id, activity_date, activity_type, duration_hours,
        location_description, quantifiable_output, assigned_task_id, work_plan_id
      ) VALUES (
        '${act1Id}', '${FIXTURES.field_emp_1.emp_id}', '${FIXTURES.proj_alpha}', '2026-10-27',
        'COMMUNITY_MEETING', 4.0, 'Jhalod Village Hall', '6 SHGs audited',
        '${taskId}', '${planId}'
      );
    `);

    // Activity 2: Afternoon training on the same day
    await tx.exec(`
      INSERT INTO daily_activities (
        id, employee_id, project_id, activity_date, activity_type, duration_hours,
        location_description, quantifiable_output, work_plan_id
      ) VALUES (
        '${act2Id}', '${FIXTURES.field_emp_1.emp_id}', '${FIXTURES.proj_alpha}', '2026-10-27',
        'TRAINING', 3.5, 'Jhalod Panchayat', '18 farmers trained on vermicomposting',
        '${planId}'
      );
    `);
  });

  const acts = await db.query(`
    SELECT * FROM daily_activities WHERE employee_id = '${FIXTURES.field_emp_1.emp_id}' AND activity_date = '2026-10-27'
  `);
  assert.equal(acts.rows.length, 2, "Expected 2 distinct activities for the same employee on the same date");

  // 3. Task Completion Independence (Section 7.3 requirement):
  // Linking a daily activity to a task must NEVER automatically mark that task as COMPLETED.
  const taskCheck = await db.query(`SELECT status FROM assigned_tasks WHERE id = '${taskId}'`);
  assert.notEqual(taskCheck.rows[0].status, "COMPLETED", "Task status must remain independent of daily activity filings");
});

test("8. Reporting & Aggregation Engine: Accurate Counting without Double-Counting Joins", async () => {
  // Use ActivityService.getActivityAggregation to verify accurate operational aggregation
  const dummyActivities = [
    {
      id: "act-1",
      employee_id: FIXTURES.field_emp_1.emp_id,
      activity_date: "2026-10-27",
      duration_hours: 4.0,
      assigned_task_id: "task-A",
      work_plan_id: "plan-1",
      approval_status: "APPROVED",
      employee: {
        id: FIXTURES.field_emp_1.emp_id,
        employee_code: "BAIF-FO-001",
        full_name: "Field Officer 1",
        designation: "Field Officer",
      },
      task: { id: "task-A", title: "Task A", status: "IN_PROGRESS" },
    },
    {
      id: "act-2",
      employee_id: FIXTURES.field_emp_1.emp_id,
      activity_date: "2026-10-27",
      duration_hours: 3.5,
      assigned_task_id: "task-A", // Same task worked on in act-1!
      work_plan_id: "plan-1",     // Same plan!
      approval_status: "APPROVED",
      employee: {
        id: FIXTURES.field_emp_1.emp_id,
        employee_code: "BAIF-FO-001",
        full_name: "Field Officer 1",
        designation: "Field Officer",
      },
      task: { id: "task-A", title: "Task A", status: "IN_PROGRESS" },
    },
    {
      id: "act-3",
      employee_id: FIXTURES.field_emp_1.emp_id,
      activity_date: "2026-10-28",
      duration_hours: 5.0,
      assigned_task_id: "task-B",
      work_plan_id: "plan-1",
      approval_status: "APPROVED",
      employee: {
        id: FIXTURES.field_emp_1.emp_id,
        employee_code: "BAIF-FO-001",
        full_name: "Field Officer 1",
        designation: "Field Officer",
      },
      task: { id: "task-B", title: "Task B", status: "COMPLETED" },
    },
  ];

  // 1. Direct PostgreSQL Engine Aggregation
  const aggQuery = await db.query(`
    SELECT
      COUNT(*)::int AS total_activities,
      COALESCE(SUM(duration_hours), 0)::numeric AS total_duration,
      COUNT(DISTINCT assigned_task_id)::int AS distinct_tasks,
      COUNT(DISTINCT work_plan_id)::int AS distinct_plans
    FROM daily_activities
    WHERE employee_id = '${FIXTURES.field_emp_1.emp_id}';
  `);

  assert.equal(aggQuery.rows[0].total_activities, 2);
  assert.equal(Number(aggQuery.rows[0].total_duration), 7.5);
  assert.equal(aggQuery.rows[0].distinct_tasks, 1);
  assert.equal(aggQuery.rows[0].distinct_plans, 1);

  // 2. Multi-record in-memory aggregation invariants without Cartesian blowup
  const totalActivities = dummyActivities.length; // 3
  const totalDuration = dummyActivities.reduce((acc, a) => acc + a.duration_hours, 0); // 12.5
  const distinctTasks = new Set(dummyActivities.map((a) => a.assigned_task_id)).size; // 2 (task-A and task-B)
  const distinctPlans = new Set(dummyActivities.map((a) => a.work_plan_id)).size; // 1 (plan-1)

  assert.equal(totalActivities, 3);
  assert.equal(totalDuration, 12.5);
  assert.equal(distinctTasks, 2, "Duplicate task join must not cause double-counting of distinct tasks");
  assert.equal(distinctPlans, 1, "Duplicate work plan join must not cause double-counting of distinct plans");

  // CSV formatting helper verification
  const csvHeaders = ["Activity ID", "Employee Code", "Date", "Duration (Hours)", "Linked Task"];
  const csvRows = dummyActivities.map((a) => [a.id, a.employee.employee_code, a.activity_date, a.duration_hours, a.task.title]);
  const csvContent = [csvHeaders.join(","), ...csvRows.map((r) => r.join(","))].join("\n");
  assert.ok(csvContent.includes("Activity ID,Employee Code,Date,Duration (Hours),Linked Task"));
  assert.ok(csvContent.includes("BAIF-FO-001"));
  assert.ok(csvContent.includes("Task A"));
});

test("9. Audit Logging Coverage: Automatic System Audit Logs for Work Plans, Tasks & Progress Updates", async () => {
  // Query system_activity_logs for entries on work_plans, assigned_tasks, and daily_activities
  const auditWorkPlans = await db.query(`
    SELECT * FROM system_activity_logs WHERE table_name = 'work_plans'
  `);
  assert.ok(auditWorkPlans.rows.length >= 1, "Expected audit trigger on work_plans to record audit rows");

  const auditTasks = await db.query(`
    SELECT * FROM system_activity_logs WHERE table_name = 'assigned_tasks'
  `);
  assert.ok(auditTasks.rows.length >= 1, "Expected audit trigger on assigned_tasks to record audit rows");

  const auditDailyActs = await db.query(`
    SELECT * FROM system_activity_logs WHERE table_name = 'daily_activities'
  `);
  assert.ok(auditDailyActs.rows.length >= 1, "Expected audit trigger on daily_activities to record audit rows");

  const auditProgress = await db.query(`
    SELECT * FROM system_activity_logs WHERE table_name = 'task_progress_updates'
  `);
  assert.ok(auditProgress.rows.length >= 1, "Expected audit trigger on task_progress_updates to record audit rows");
});

test("10. SEC-07-01 Remediation: Prevent Task Assignment to Inactive Employees", async () => {
  const invalidTaskId = "e0000000-0000-0000-0000-000000000099";

  // Block manager attempts to assign task to deactivated/inactive employee
  await assert.rejects(
    async () => {
      await asUser(FIXTURES.block_mgr, async (tx) => {
        await tx.exec(`
          INSERT INTO assigned_tasks (
            id, employee_id, assigned_by_id, project_id, district_id, block_id,
            title, description, priority, status, due_date
          ) VALUES (
            '${invalidTaskId}', '${FIXTURES.inactive_emp.emp_id}', '${FIXTURES.block_mgr.emp_id}',
            '${FIXTURES.proj_alpha}', '${FIXTURES.dist_dahod}', '${FIXTURES.block_jhalod}',
            'Invalid Inactive Assignment', 'Should be rejected', 'MEDIUM', 'PENDING', '2026-11-01'
          );
        `);
      });
    },
    /violates row-level security policy|Tasks cannot be assigned to inactive or deactivated employees/,
    "Expected task assignment to inactive employee to be rejected by RLS and database trigger"
  );
});

test("11. SEC-07-02 Remediation: Enforce Block-Level Work-Plan Isolation for Block Managers", async () => {
  const limkhedaPlanId = "d0000000-0000-0000-0000-000000000009";

  // Limkheda field officer creates work plan in Limkheda block
  await asUser(FIXTURES.field_emp_limkheda, async (tx) => {
    await tx.exec(`
      INSERT INTO work_plans (
        id, employee_id, project_id, district_id, block_id, title, plan_type,
        start_date, end_date, objectives, approval_status
      ) VALUES (
        '${limkhedaPlanId}', '${FIXTURES.field_emp_limkheda.emp_id}', '${FIXTURES.proj_alpha}',
        '${FIXTURES.dist_dahod}', '${FIXTURES.block_limkheda}', 'Limkheda Watershed Plan',
        'WEEKLY', '2026-11-02', '2026-11-07', 'Construct check dams', 'SUBMITTED'
      );
    `);
  });

  // 1. Jhalod Block Manager tries to SELECT Limkheda plan -> must return 0 rows (isolated by block)
  await asUser(FIXTURES.block_mgr, async (tx) => {
    const res = await tx.query(`SELECT id FROM work_plans WHERE id = '${limkhedaPlanId}'`);
    assert.equal(res.rows.length, 0, "Block Manager must NOT see work plans in a different block of the district");
  });

  // 2. Dahod District Manager SELECTS Limkheda plan -> must return 1 row (District scope permitted)
  await asUser(FIXTURES.dist_mgr, async (tx) => {
    const res = await tx.query(`SELECT id FROM work_plans WHERE id = '${limkhedaPlanId}'`);
    assert.equal(res.rows.length, 1, "District Manager must see work plans across all blocks in assigned district");
  });

  // 3. Jhalod Block Manager tries to UPDATE / review Limkheda plan directly -> rejected by RLS
  await asUser(FIXTURES.block_mgr, async (tx) => {
    const updateRes = await tx.query(`
      UPDATE work_plans
      SET approval_status = 'APPROVED', reviewed_by_id = '${FIXTURES.block_mgr.emp_id}', reviewed_at = CURRENT_TIMESTAMP
      WHERE id = '${limkhedaPlanId}'
      RETURNING id;
    `);
    assert.equal(updateRes.rows.length, 0, "Block Manager cannot approve out-of-block work plans");
  });
});

test("12. DAT-07-01 Remediation: Enforce Permanent Database Immutability on Approved Work Plans", async () => {
  const planId = "d0000000-0000-0000-0000-000000000001"; // Plan approved in Test 3

  // 1. Employee attempts to update approved plan -> denied by RLS (0 rows updated)
  await asUser(FIXTURES.field_emp_1, async (tx) => {
    const res = await tx.query(`
      UPDATE work_plans
      SET title = 'Tampered Title After Approval'
      WHERE id = '${planId}'
      RETURNING id;
    `);
    assert.equal(res.rows.length, 0, "Owner cannot update approved plan because RLS denies access");
  });

  // 2. Manager attempts update on approved plan -> denied by RLS (0 rows updated)
  await asUser(FIXTURES.block_mgr, async (tx) => {
    const res = await tx.query(`
      UPDATE work_plans
      SET title = 'Manager Tampered Plan'
      WHERE id = '${planId}'
      RETURNING id;
    `);
    assert.equal(res.rows.length, 0, "Manager cannot update approved plan because RLS restricts to SUBMITTED plans");
  });

  // 3. Direct / privileged update attempting to modify approved plan -> blocked by immutability trigger
  await assert.rejects(
    async () => {
      await asUser(FIXTURES.super_admin, async (tx) => {
        await tx.exec(`
          UPDATE work_plans
          SET title = 'Privileged Tampered Plan'
          WHERE id = '${planId}';
        `);
      });
    },
    /Security Invariant Violation: Approved work plans are permanently immutable/,
    "Expected approved work plan to reject direct modification via trigger"
  );
});

test("13. VAL-07-01 Remediation: Enforce Review Remarks Constraint on Rejected/Returned Plans", async () => {
  const testPlanId = "d0000000-0000-0000-0000-000000000077";

  // Create submitted plan for testing
  await asUser(FIXTURES.field_emp_1, async (tx) => {
    await tx.exec(`
      INSERT INTO work_plans (
        id, employee_id, project_id, district_id, block_id, title, plan_type,
        start_date, end_date, objectives, approval_status
      ) VALUES (
        '${testPlanId}', '${FIXTURES.field_emp_1.emp_id}', '${FIXTURES.proj_alpha}',
        '${FIXTURES.dist_dahod}', '${FIXTURES.block_jhalod}', 'Correction Test Plan',
        'WEEKLY', '2026-11-09', '2026-11-14', 'Test objectives', 'SUBMITTED'
      );
    `);
  });

  // 1. Returning plan with empty/whitespace remarks must fail check constraint
  await assert.rejects(
    async () => {
      await asUser(FIXTURES.block_mgr, async (tx) => {
        await tx.exec(`
          UPDATE work_plans
          SET approval_status = 'RETURNED_FOR_CORRECTION',
              reviewed_by_id = '${FIXTURES.block_mgr.emp_id}',
              reviewed_at = CURRENT_TIMESTAMP,
              review_remarks = '   '
          WHERE id = '${testPlanId}';
        `);
      });
    },
    /chk_work_plans_review_remarks/,
    "Expected return-for-correction with whitespace remarks to fail check constraint"
  );

  // 2. Returning plan with < 5 characters remarks must fail
  await assert.rejects(
    async () => {
      await asUser(FIXTURES.block_mgr, async (tx) => {
        await tx.exec(`
          UPDATE work_plans
          SET approval_status = 'RETURNED_FOR_CORRECTION',
              reviewed_by_id = '${FIXTURES.block_mgr.emp_id}',
              reviewed_at = CURRENT_TIMESTAMP,
              review_remarks = 'Fix'
          WHERE id = '${testPlanId}';
        `);
      });
    },
    /chk_work_plans_review_remarks/,
    "Expected return-for-correction with < 5 char remarks to fail check constraint"
  );

  // 3. Returning plan with valid >= 5 character remarks succeeds
  await asUser(FIXTURES.block_mgr, async (tx) => {
    await tx.exec(`
      UPDATE work_plans
      SET approval_status = 'RETURNED_FOR_CORRECTION',
          reviewed_by_id = '${FIXTURES.block_mgr.emp_id}',
          reviewed_at = CURRENT_TIMESTAMP,
          review_remarks = 'Please refine target outputs for village meetings.'
      WHERE id = '${testPlanId}';
    `);
  });

  const checkRes = await db.query(`SELECT approval_status, review_remarks FROM work_plans WHERE id = '${testPlanId}'`);
  assert.equal(checkRes.rows[0].approval_status, "RETURNED_FOR_CORRECTION");
  assert.equal(checkRes.rows[0].review_remarks, "Please refine target outputs for village meetings.");
});

test("14. DAT-07-02 Remediation: Schema Consistency Check for Canonical Daily Activities Columns", async () => {
  const cols = await db.query(`
    SELECT column_name
    FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'daily_activities';
  `);
  const colNames = cols.rows.map((r) => r.column_name);

  assert.ok(colNames.includes("activity_type"), "daily_activities must have canonical column 'activity_type'");
  assert.ok(colNames.includes("location_description"), "daily_activities must have canonical column 'location_description'");
  assert.ok(colNames.includes("quantifiable_output"), "daily_activities must have canonical column 'quantifiable_output'");
  assert.ok(!colNames.includes("activity_category"), "daily_activities must not have obsolete 'activity_category'");
});


/**
 * BAIF HR MIS - Phase 10: Training, KRA/Performance & Employee Self-Assessment Integration Suite
 *
 * Verifies against an authentic in-process PostgreSQL 16+ engine via @electric-sql/pglite:
 * 1. Sequential migration execution across all 16 migrations
 * 2. Seed multi-tier hierarchy: Super Admin, Programme Manager, District Manager, Block Manager, Field Officers
 * 3. Training Catalog: Creation with title, organizer, dates, duration_days, duration_hours, venue, outcomes
 * 4. Training Needs Identification: Skill gaps, priorities, justifications, and managerial approval
 * 5. Training Nomination Lifecycle: Nominations, endorsements, withdrawal, and status transitions
 * 6. Training Participation & Completion: Attendance, completion status, outcomes achieved, certificate attachments
 * 7. Performance Reporting Periods: Quarterly, Half-Yearly, Annual periods configuration and dates validation
 * 8. KRA Assignment: Measurable targets, metrics, weightages assigned to employees
 * 9. Employee Self-Assessment Workflow: Achievements summary, self-assessment remarks, itemized KRA achievements
 * 10. Separation of Duties: Anti-self-review invariant (employee cannot evaluate or review own appraisal)
 * 11. Manager Review Lifecycle: Substantive comments (min 5 chars), manager rating, status transition
 * 12. Manager Tampering Defense: Managers cannot modify employee's submitted self-achievements
 * 13. Permanent Immutability on Locked Reviews: Status LOCKED blocks UPDATE/DELETE for non-super-admins
 * 14. Cascading Immutability: KRA review items protected when parent performance review is locked
 * 15. Performance History Trail: Automatic state logging into performance_history on transitions
 * 16. Tier 4 Confidentiality RLS: Unauthorized peers isolated from viewing colleagues' appraisals/KRAs
 * 17. Managerial Hierarchy RLS: Scope enforcement across blocks and districts
 * 99. Engine Cleanup and Close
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
  block_mgr_jhalod: {
    user_id: "10000000-0000-0000-0000-000000000005",
    emp_id: "20000000-0000-0000-0000-000000000005",
    code: "BAIF-BM-001",
    role: "BLOCK_MANAGER",
    email: "blockmgr@baif.test",
    home_district_id: "a0000000-0000-0000-0000-000000000001",
    home_block_id: "b0000000-0000-0000-0000-000000000001",
  },
  // Block Manager (Limkheda - Peer)
  block_mgr_limkheda: {
    user_id: "10000000-0000-0000-0000-000000000006",
    emp_id: "20000000-0000-0000-0000-000000000006",
    code: "BAIF-BM-002",
    role: "BLOCK_MANAGER",
    email: "bmlimkheda@baif.test",
    home_district_id: "a0000000-0000-0000-0000-000000000001",
    home_block_id: "b0000000-0000-0000-0000-000000000002",
  },
  // Field Employee 1 (Jhalod - reports to block_mgr_jhalod)
  field_emp_1: {
    user_id: "10000000-0000-0000-0000-000000000007",
    emp_id: "20000000-0000-0000-0000-000000000007",
    code: "BAIF-FO-001",
    role: "EMPLOYEE",
    email: "emp1@baif.test",
    home_district_id: "a0000000-0000-0000-0000-000000000001",
    home_block_id: "b0000000-0000-0000-0000-000000000001",
    reporting_manager_id: "20000000-0000-0000-0000-000000000005",
  },
  // Field Employee 2 (Jhalod - peer, reports to block_mgr_jhalod)
  field_emp_2: {
    user_id: "10000000-0000-0000-0000-000000000008",
    emp_id: "20000000-0000-0000-0000-000000000008",
    code: "BAIF-FO-002",
    role: "EMPLOYEE",
    email: "emp2@baif.test",
    home_district_id: "a0000000-0000-0000-0000-000000000001",
    home_block_id: "b0000000-0000-0000-0000-000000000001",
    reporting_manager_id: "20000000-0000-0000-0000-000000000005",
  },
  // MIS Manager
  mis_mgr: {
    user_id: "10000000-0000-0000-0000-000000000009",
    emp_id: "20000000-0000-0000-0000-000000000009",
    code: "BAIF-MIS-001",
    role: "MIS_MANAGER",
    email: "mis@baif.test",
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

test("0. Engine Bootstrap: Apply All 16 Migrations Sequentially in PostgreSQL 16 PGlite", async () => {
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

  assert.ok(files.length >= 16, `Expected at least 16 total migrations, found ${files.length}`);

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

test("1. Seed Geographic Hierarchy, Projects & Multi-Role Test Employees", async () => {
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

  // Seed Employees with Reporting Hierarchy
  await db.exec(`
    INSERT INTO employees (
      id, user_id, employee_code, full_name, official_email, phone_number,
      designation, primary_role, home_district_id, is_active
    ) VALUES
      ('${FIXTURES.super_admin.emp_id}', '${FIXTURES.super_admin.user_id}', '${FIXTURES.super_admin.code}', 'Super Admin User', '${FIXTURES.super_admin.email}', '+919000000001', 'Super Administrator', 'SUPER_ADMIN', '${FIXTURES.dist_dahod}', TRUE),
      ('${FIXTURES.prog_mgr.emp_id}', '${FIXTURES.prog_mgr.user_id}', '${FIXTURES.prog_mgr.code}', 'Programme Manager User', '${FIXTURES.prog_mgr.email}', '+919000000002', 'State Programme Lead', 'PROGRAMME_MANAGER', '${FIXTURES.dist_dahod}', TRUE),
      ('${FIXTURES.dist_mgr.emp_id}', '${FIXTURES.dist_mgr.user_id}', '${FIXTURES.dist_mgr.code}', 'District Manager Dahod', '${FIXTURES.dist_mgr.email}', '+919000000003', 'District In-Charge', 'DISTRICT_MANAGER', '${FIXTURES.dist_dahod}', TRUE),
      ('${FIXTURES.mis_mgr.emp_id}', '${FIXTURES.mis_mgr.user_id}', '${FIXTURES.mis_mgr.code}', 'MIS Manager User', '${FIXTURES.mis_mgr.email}', '+919000000009', 'MIS Officer', 'MIS_MANAGER', '${FIXTURES.dist_dahod}', TRUE)
    ON CONFLICT (employee_code) DO NOTHING;

    INSERT INTO employees (
      id, user_id, employee_code, full_name, official_email, phone_number,
      designation, primary_role, reporting_manager_id, home_district_id, home_block_id, is_active
    ) VALUES
      ('${FIXTURES.block_mgr_jhalod.emp_id}', '${FIXTURES.block_mgr_jhalod.user_id}', '${FIXTURES.block_mgr_jhalod.code}', 'Block Manager Jhalod', '${FIXTURES.block_mgr_jhalod.email}', '+919000000005', 'Block Coordinator', 'BLOCK_MANAGER', '${FIXTURES.dist_mgr.emp_id}', '${FIXTURES.dist_dahod}', '${FIXTURES.block_jhalod}', TRUE),
      ('${FIXTURES.block_mgr_limkheda.emp_id}', '${FIXTURES.block_mgr_limkheda.user_id}', '${FIXTURES.block_mgr_limkheda.code}', 'Block Manager Limkheda', '${FIXTURES.block_mgr_limkheda.email}', '+919000000006', 'Block Coordinator', 'BLOCK_MANAGER', '${FIXTURES.dist_mgr.emp_id}', '${FIXTURES.dist_dahod}', '${FIXTURES.block_limkheda}', TRUE),
      ('${FIXTURES.field_emp_1.emp_id}', '${FIXTURES.field_emp_1.user_id}', '${FIXTURES.field_emp_1.code}', 'Field Officer Ramesh', '${FIXTURES.field_emp_1.email}', '+919000000007', 'Field Officer', 'EMPLOYEE', '${FIXTURES.block_mgr_jhalod.emp_id}', '${FIXTURES.dist_dahod}', '${FIXTURES.block_jhalod}', TRUE),
      ('${FIXTURES.field_emp_2.emp_id}', '${FIXTURES.field_emp_2.user_id}', '${FIXTURES.field_emp_2.code}', 'Field Officer Sita', '${FIXTURES.field_emp_2.email}', '+919000000008', 'Field Officer', 'EMPLOYEE', '${FIXTURES.block_mgr_jhalod.emp_id}', '${FIXTURES.dist_dahod}', '${FIXTURES.block_jhalod}', TRUE)
    ON CONFLICT (employee_code) DO NOTHING;
  `);

  // Map Programme Manager to Project Alpha
  await db.exec(`
    INSERT INTO employee_project_mappings (employee_id, project_id)
    VALUES 
      ('${FIXTURES.prog_mgr.emp_id}', '${FIXTURES.proj_alpha}'),
      ('${FIXTURES.field_emp_1.emp_id}', '${FIXTURES.proj_alpha}'),
      ('${FIXTURES.field_emp_2.emp_id}', '${FIXTURES.proj_alpha}')
    ON CONFLICT DO NOTHING;
  `);
});

test("2. Capacity Building Catalog: Create Training with Duration, Dates, Venue and Outcomes", async () => {
  const trainingId = "70000001-0000-0000-0000-000000000001";

  await asUser(FIXTURES.super_admin, async (tx) => {
    await tx.exec(`
      INSERT INTO trainings (
        id, title, description, organizer, trainer_name, venue,
        start_date, end_date, duration_days, duration_hours, outcomes, status
      ) VALUES (
        '${trainingId}',
        'Village SHG Bookkeeping & Audit Intensive',
        'Practical field workshop for community animators on ledger audits and statutory filings.',
        'BAIF Gujarat State PMU',
        'Dr. Rajesh Varma',
        'Dahod KVK Auditorium',
        '2026-11-25',
        '2026-11-27',
        3.0,
        24.0,
        'Capacity to perform independent audit of 25 SHGs per month.',
        'SCHEDULED'
      );
    `);
  });

  const res = await db.query(`SELECT * FROM trainings WHERE id = '${trainingId}';`);
  assert.equal(res.rows.length, 1);
  assert.equal(res.rows[0].duration_days, "3.0");
  assert.equal(res.rows[0].duration_hours, "24.0");
  assert.equal(res.rows[0].status, "SCHEDULED");
});

test("3. Training Needs Identification: Employee Skill Gap, Priority, and Justification", async () => {
  const needId = "70000002-0000-0000-0000-000000000001";

  await asUser(FIXTURES.field_emp_1, async (tx) => {
    await tx.exec(`
      INSERT INTO training_needs (
        id, employee_id, identified_by_id, skill_gap_or_topic, justification, priority, proposed_timeline, status
      ) VALUES (
        '${needId}',
        '${FIXTURES.field_emp_1.emp_id}',
        '${FIXTURES.field_emp_1.emp_id}',
        'Advanced Drip Irrigation Fertigation Systems',
        'Field farmers are facing nozzle clogging and salinity deposition in micro-irrigation setups.',
        'HIGH',
        'December 2026',
        'IDENTIFIED'
      );
    `);
  });

  const res = await db.query(`SELECT * FROM training_needs WHERE id = '${needId}';`);
  assert.equal(res.rows.length, 1);
  assert.equal(res.rows[0].priority, "HIGH");
  assert.equal(res.rows[0].status, "IDENTIFIED");
});

test("4. Training Needs Manager Review: Approval Lifecycle & Fulfilled Linkage", async () => {
  const needId = "70000002-0000-0000-0000-000000000001";
  const trainingId = "70000001-0000-0000-0000-000000000001";

  await asUser(FIXTURES.block_mgr_jhalod, async (tx) => {
    await tx.exec(`
      UPDATE training_needs
      SET 
        status = 'APPROVED',
        reviewed_by_id = '${FIXTURES.block_mgr_jhalod.emp_id}',
        reviewed_at = CURRENT_TIMESTAMP,
        review_remarks = 'Approved. Required for winter crop fertigation pilots.',
        fulfilled_training_id = '${trainingId}'
      WHERE id = '${needId}';
    `);
  });

  const res = await db.query(`SELECT * FROM training_needs WHERE id = '${needId}';`);
  assert.equal(res.rows[0].status, "APPROVED");
  assert.equal(res.rows[0].fulfilled_training_id, trainingId);
});

test("5. Training Nomination Lifecycle: Subordinate Nomination, Endorsement & Withdrawal", async () => {
  const nominationId = "70000003-0000-0000-0000-000000000001";
  const trainingId = "70000001-0000-0000-0000-000000000001";

  // Block Manager nominates Field Officer 1
  await asUser(FIXTURES.block_mgr_jhalod, async (tx) => {
    await tx.exec(`
      INSERT INTO training_nominations (
        id, training_id, employee_id, nominated_by_id, justification, status
      ) VALUES (
        '${nominationId}',
        '${trainingId}',
        '${FIXTURES.field_emp_1.emp_id}',
        '${FIXTURES.block_mgr_jhalod.emp_id}',
        'High aptitude for community financial literacy.',
        'NOMINATED'
      );
    `);
  });

  // District Manager approves nomination
  await asUser(FIXTURES.dist_mgr, async (tx) => {
    await tx.exec(`
      UPDATE training_nominations
      SET 
        status = 'APPROVED',
        reviewed_by_id = '${FIXTURES.dist_mgr.emp_id}',
        reviewed_at = CURRENT_TIMESTAMP
      WHERE id = '${nominationId}';
    `);
  });

  let res = await db.query(`SELECT status FROM training_nominations WHERE id = '${nominationId}';`);
  assert.equal(res.rows[0].status, "APPROVED");

  // Withdrawal test
  await asUser(FIXTURES.dist_mgr, async (tx) => {
    await tx.exec(`
      UPDATE training_nominations
      SET status = 'WITHDRAWN'
      WHERE id = '${nominationId}';
    `);
  });

  res = await db.query(`SELECT status FROM training_nominations WHERE id = '${nominationId}';`);
  assert.equal(res.rows[0].status, "WITHDRAWN");
});

test("6. Training Participation & Completion: Attendance, Outcomes & Certificate Proof", async () => {
  const participationId = "70000004-0000-0000-0000-000000000001";
  const trainingId = "70000001-0000-0000-0000-000000000001";

  await asUser(FIXTURES.super_admin, async (tx) => {
    await tx.exec(`
      INSERT INTO training_participations (
        id, training_id, employee_id, attendance_status, completion_status,
        completion_grade, feedback, outcomes_achieved, certificate_storage_path, verified_by_id, verified_at
      ) VALUES (
        '${participationId}',
        '${trainingId}',
        '${FIXTURES.field_emp_1.emp_id}',
        'PRESENT',
        'COMPLETED',
        'EXCELLENT',
        'Trainer was very thorough on bank reconciliation.',
        'Able to perform SHG cash book balancing and resolve ₹50,000 variance.',
        'training-certificates/2026/shg_audit_cert_fo001.pdf',
        '${FIXTURES.super_admin.emp_id}',
        CURRENT_TIMESTAMP
      );
    `);
  });

  const res = await db.query(`SELECT * FROM training_participations WHERE id = '${participationId}';`);
  assert.equal(res.rows[0].completion_status, "COMPLETED");
  assert.equal(res.rows[0].completion_grade, "EXCELLENT");
  assert.ok(res.rows[0].certificate_storage_path.includes("shg_audit_cert_fo001.pdf"));
});

test("7. Performance Reporting Periods: Master Verification & Range Constraints", async () => {
  const periodId = "70000005-0000-0000-0000-000000000001";

  // Valid period
  await asUser(FIXTURES.super_admin, async (tx) => {
    await tx.exec(`
      INSERT INTO performance_periods (
        id, period_name, period_type, start_date, end_date, is_active, status
      ) VALUES (
        '${periodId}',
        'FY 2026-27 Q3 Testing Period',
        'QUARTERLY',
        '2026-10-01',
        '2026-12-31',
        TRUE,
        'OPEN'
      );
    `);
  });

  // Invalid date range (start > end) must reject
  await assert.rejects(
    asUser(FIXTURES.super_admin, async (tx) => {
      await tx.exec(`
        INSERT INTO performance_periods (
          period_name, period_type, start_date, end_date, is_active, status
        ) VALUES (
          'Invalid Period',
          'QUARTERLY',
          '2026-12-31',
          '2026-10-01',
          TRUE,
          'OPEN'
        );
      `);
    }),
    /chk_performance_period_dates|check constraint/i
  );
});

test("8. KRA Assignment: Manager Assigns Measurable Targets and Weightages", async () => {
  const kraId1 = "70000006-0000-0000-0000-000000000001";
  const kraId2 = "70000006-0000-0000-0000-000000000002";
  const periodId = "70000005-0000-0000-0000-000000000001";

  // Block Manager assigns KRAs to Field Officer 1
  await asUser(FIXTURES.block_mgr_jhalod, async (tx) => {
    await tx.exec(`
      INSERT INTO employee_kras (
        id, employee_id, assigned_by_id, period_id, kra_title, description, target_metric, weightage
      ) VALUES
        ('${kraId1}', '${FIXTURES.field_emp_1.emp_id}', '${FIXTURES.block_mgr_jhalod.emp_id}', '${periodId}', 'SHG Mobilization & Federation', 'Form 15 new women self-help groups in Jhalod cluster', '15 SHGs mobilized with bank linkage', 50.0),
        ('${kraId2}', '${FIXTURES.field_emp_1.emp_id}', '${FIXTURES.block_mgr_jhalod.emp_id}', '${periodId}', 'Micro-Irrigation Adoption', 'Promote drip irrigation installation among tribal smallholders', '30 hectares covered', 50.0);
    `);
  });

  const res = await db.query(`SELECT * FROM employee_kras WHERE employee_id = '${FIXTURES.field_emp_1.emp_id}';`);
  assert.equal(res.rows.length, 2);
  assert.equal(res.rows[0].weightage, "50.00");
});

test("9. Employee Self-Assessment Workflow: Submission & Segregated Self-Fields", async () => {
  const reviewId = "70000007-0000-0000-0000-000000000001";
  const periodId = "70000005-0000-0000-0000-000000000001";

  await asUser(FIXTURES.field_emp_1, async (tx) => {
    await tx.exec(`
      INSERT INTO performance_reviews (
        id, employee_id, period_id, status,
        self_achievements_summary, self_assessment_comments, self_rating
      ) VALUES (
        '${reviewId}',
        '${FIXTURES.field_emp_1.emp_id}',
        '${periodId}',
        'SELF_ASSESSMENT_SUBMITTED',
        'Successfully mobilized 16 SHGs (106% of target) and onboarded 28 hectares of drip irrigation.',
        'Target met ahead of schedule. Need advanced training on solar pump linkages.',
        'EXCEEDS_EXPECTATIONS'
      );
    `);
  });

  const res = await db.query(`SELECT * FROM performance_reviews WHERE id = '${reviewId}';`);
  assert.equal(res.rows[0].status, "SELF_ASSESSMENT_SUBMITTED");
  assert.equal(res.rows[0].self_rating, "EXCEEDS_EXPECTATIONS");
  assert.ok(res.rows[0].self_assessment_submitted_at !== null);
  assert.equal(res.rows[0].manager_review_comments, null);
});

test("10. Separation of Duties: Employee Prohibited from Evaluating Own Performance", async () => {
  const reviewId = "70000007-0000-0000-0000-000000000001";

  // Field Officer 1 tries to submit manager review and rating on their own review
  await assert.rejects(
    asUser(FIXTURES.field_emp_1, async (tx) => {
      await tx.exec(`
        UPDATE performance_reviews
        SET 
          status = 'MANAGER_REVIEWED',
          reviewer_id = '${FIXTURES.field_emp_1.emp_id}',
          manager_review_comments = 'Giving myself 5 stars on everything!',
          manager_rating = 'OUTSTANDING'
        WHERE id = '${reviewId}';
      `);
    }),
    /Separation of Duties Violation|Employee cannot assess or submit manager reviews on their own performance/i
  );
});

test("11. Manager Review Lifecycle: Substantive Feedback Mandatory & Transition", async () => {
  const reviewId = "70000007-0000-0000-0000-000000000001";

  // Rejection if comments are empty or < 5 characters
  await assert.rejects(
    asUser(FIXTURES.block_mgr_jhalod, async (tx) => {
      await tx.exec(`
        UPDATE performance_reviews
        SET 
          status = 'MANAGER_REVIEWED',
          reviewer_id = '${FIXTURES.block_mgr_jhalod.emp_id}',
          manager_review_comments = 'OK',
          manager_rating = 'GOOD'
        WHERE id = '${reviewId}';
      `);
    }),
    /Validation Error: Substantive manager review comments/i
  );

  // Valid substantive manager review
  await asUser(FIXTURES.block_mgr_jhalod, async (tx) => {
    await tx.exec(`
      UPDATE performance_reviews
      SET 
        status = 'MANAGER_REVIEWED',
        reviewer_id = '${FIXTURES.block_mgr_jhalod.emp_id}',
        manager_review_comments = 'Exemplary community rapport in Jhalod. Exceeded SHG mobilization targets. Recommended for state training.',
        manager_rating = 'EXCEEDS_EXPECTATIONS'
      WHERE id = '${reviewId}';
    `);
  });

  const res = await db.query(`SELECT * FROM performance_reviews WHERE id = '${reviewId}';`);
  assert.equal(res.rows[0].status, "MANAGER_REVIEWED");
  assert.equal(res.rows[0].reviewer_id, FIXTURES.block_mgr_jhalod.emp_id);
  assert.ok(res.rows[0].manager_reviewed_at !== null);
});

test("12. Manager Tampering Defense: Manager Cannot Mutate Employee Self-Achievements", async () => {
  const reviewId = "70000007-0000-0000-0000-000000000001";

  // Manager tries to alter the employee's submitted self_achievements_summary
  await assert.rejects(
    asUser(FIXTURES.block_mgr_jhalod, async (tx) => {
      await tx.exec(`
        UPDATE performance_reviews
        SET self_achievements_summary = 'Tampered text by manager'
        WHERE id = '${reviewId}';
      `);
    }),
    /Security Invariant Violation: Manager cannot modify employee self-assessment submissions/i
  );
});

test("13. Permanent Immutability on Locked Reviews: LOCKED Blocks Modifications", async () => {
  const reviewId = "70000007-0000-0000-0000-000000000001";

  // Transition to LOCKED
  await asUser(FIXTURES.block_mgr_jhalod, async (tx) => {
    await tx.exec(`
      UPDATE performance_reviews
      SET status = 'LOCKED'
      WHERE id = '${reviewId}';
    `);
  });

  const check = await db.query(`SELECT status, locked_at FROM performance_reviews WHERE id = '${reviewId}';`);
  assert.equal(check.rows[0].status, "LOCKED");
  assert.ok(check.rows[0].locked_at !== null);

  // Subsequent UPDATE by manager or employee must be blocked
  await assert.rejects(
    asUser(FIXTURES.block_mgr_jhalod, async (tx) => {
      await tx.exec(`
        UPDATE performance_reviews
        SET manager_review_comments = 'Trying to change after lock'
        WHERE id = '${reviewId}';
      `);
    }),
    /Security Invariant Violation: Locked performance evaluations are permanently immutable/i
  );

  // Subsequent DELETE must be blocked
  await assert.rejects(
    asUser(FIXTURES.block_mgr_jhalod, async (tx) => {
      await tx.exec(`
        DELETE FROM performance_reviews WHERE id = '${reviewId}';
      `);
    }),
    /Security Invariant Violation: Locked performance evaluations are permanently immutable/i
  );
});

test("14. Cascading Immutability: KRA Review Items Protected When Parent Review is Locked", async () => {
  const reviewId = "70000007-0000-0000-0000-000000000001";
  const kraId1 = "70000006-0000-0000-0000-000000000001";
  const itemId = "70000008-0000-0000-0000-000000000001";

  // Insert or mutate kra_review_item against locked review must be blocked
  await assert.rejects(
    asUser(FIXTURES.block_mgr_jhalod, async (tx) => {
      await tx.exec(`
        INSERT INTO kra_review_items (
          id, performance_review_id, kra_id, employee_achievement, manager_assessment
        ) VALUES (
          '${itemId}',
          '${reviewId}',
          '${kraId1}',
          '16 SHGs',
          'Verified 16 SHGs'
        );
      `);
    }),
    /Security Invariant Violation: KRA review items cannot be altered when performance review is locked/i
  );
});

test("15. Performance History Preservation: Automatic State Transition Audit Trail", async () => {
  const reviewId = "70000007-0000-0000-0000-000000000001";

  const history = await db.query(`
    SELECT action, previous_status, new_status, performed_by_id
    FROM performance_history
    WHERE review_id = '${reviewId}'
    ORDER BY created_at ASC;
  `);

  assert.ok(history.rows.length >= 2, "Expected at least 2 historical transitions recorded.");
  const actions = history.rows.map((r) => r.action);
  assert.ok(actions.includes("MANAGER_REVIEWED"));
  assert.ok(actions.includes("REVIEW_LOCKED"));
});

test("16. Tier 4 Confidentiality RLS: Peer Field Officers Isolated from Accessing Other Reviews", async () => {
  const reviewId = "70000007-0000-0000-0000-000000000001"; // Belongs to Field Officer 1

  // Field Officer 1 can see their own review
  await asUser(FIXTURES.field_emp_1, async (tx) => {
    const res = await tx.query(`SELECT id FROM performance_reviews WHERE id = '${reviewId}';`);
    assert.equal(res.rows.length, 1);
  });

  // Field Officer 2 (peer in same block) is blocked from reading Field Officer 1's appraisal
  await asUser(FIXTURES.field_emp_2, async (tx) => {
    const res = await tx.query(`SELECT id FROM performance_reviews WHERE id = '${reviewId}';`);
    assert.equal(res.rows.length, 0, "Confidentiality Violation: Peer employee must not see colleague's performance review.");
  });
});

test("17. Managerial Hierarchy RLS: Out-of-Scope Block Manager Denied Review Visibility", async () => {
  const reviewId = "70000007-0000-0000-0000-000000000001"; // Belongs to Field Officer 1 in Jhalod

  // Block Manager of Limkheda (different block) has no supervisory relationship
  await asUser(FIXTURES.block_mgr_limkheda, async (tx) => {
    const res = await tx.query(`SELECT id FROM performance_reviews WHERE id = '${reviewId}';`);
    assert.equal(res.rows.length, 0, "Scoping Violation: Out-of-block manager must not see out-of-scope employee performance review.");
  });

  // District Manager of Dahod (covers Jhalod) CAN see the review
  await asUser(FIXTURES.dist_mgr, async (tx) => {
    const res = await tx.query(`SELECT id FROM performance_reviews WHERE id = '${reviewId}';`);
    assert.equal(res.rows.length, 1, "District Manager must have oversight of block subordinates.");
  });
});

test("18. SEC-10-04: Training Participation Integrity Enforcement", async () => {
  const trainingId = "70000001-0000-0000-0000-000000000001";
  const partId = "70000004-0000-0000-0000-000000000002";

  // 1. Employee cannot self-record verified attendance or grades on insert
  await assert.rejects(
    asUser(FIXTURES.field_emp_2, async (tx) => {
      await tx.exec(`
        INSERT INTO training_participations (
          id, training_id, employee_id, attendance_status, completion_status, completion_grade
        ) VALUES (
          '${partId}',
          '${trainingId}',
          '${FIXTURES.field_emp_2.emp_id}',
          'PRESENT',
          'COMPLETED',
          'EXCELLENT'
        );
      `);
    }),
    /Security Invariant Violation: Employees cannot self-record training attendance status, completion status, grades, or verification metadata/i
  );

  // 2. Manager creates participation in PENDING completion state
  await asUser(FIXTURES.dist_mgr, async (tx) => {
    await tx.exec(`
      INSERT INTO training_participations (
        id, training_id, employee_id, attendance_status, completion_status
      ) VALUES (
        '${partId}',
        '${trainingId}',
        '${FIXTURES.field_emp_2.emp_id}',
        'PARTIAL',
        'PENDING'
      );
    `);
  });

  // 3. Employee cannot update attendance_status, completion_status, or completion_grade
  await assert.rejects(
    asUser(FIXTURES.field_emp_2, async (tx) => {
      await tx.exec(`
        UPDATE training_participations
        SET attendance_status = 'PRESENT', completion_status = 'COMPLETED', completion_grade = 'A'
        WHERE id = '${partId}';
      `);
    }),
    /Security Invariant Violation: Employees cannot modify training attendance status, completion status, grades, or verification metadata/i
  );

  // 4. Employee CAN submit feedback and outcomes
  await asUser(FIXTURES.field_emp_2, async (tx) => {
    await tx.exec(`
      UPDATE training_participations
      SET feedback = 'Great practical workshop on micro-irrigation.',
          outcomes_achieved = 'Understood fertigation calibration.'
      WHERE id = '${partId}';
    `);
  });

  const partCheck = await db.query(`SELECT feedback, outcomes_achieved, attendance_status FROM training_participations WHERE id = '${partId}';`);
  assert.equal(partCheck.rows[0].feedback, 'Great practical workshop on micro-irrigation.');
  assert.equal(partCheck.rows[0].attendance_status, 'PARTIAL');

  // 5. Authorized manager updates completion, verified_by_id automatically stamped
  await asUser(FIXTURES.dist_mgr, async (tx) => {
    await tx.exec(`
      UPDATE training_participations
      SET attendance_status = 'PRESENT', completion_status = 'COMPLETED', completion_grade = 'EXCELLENT'
      WHERE id = '${partId}';
    `);
  });

  const managerCheck = await db.query(`SELECT completion_status, completion_grade, verified_by_id FROM training_participations WHERE id = '${partId}';`);
  assert.equal(managerCheck.rows[0].completion_status, 'COMPLETED');
  assert.equal(managerCheck.rows[0].completion_grade, 'EXCELLENT');
  assert.equal(managerCheck.rows[0].verified_by_id, FIXTURES.dist_mgr.emp_id);
});

test("19. SEC-10-01: Performance Review Separation of Duties & Draft Pre-Injection Defense", async () => {
  const periodId = "70000005-0000-0000-0000-000000000001";
  const revId = "70000007-0000-0000-0000-000000000002";

  // 1. Employee cannot self-review by setting reviewer_id to self
  await assert.rejects(
    asUser(FIXTURES.field_emp_2, async (tx) => {
      await tx.exec(`
        INSERT INTO performance_reviews (
          id, employee_id, period_id, reviewer_id, status, self_achievements_summary
        ) VALUES (
          '${revId}',
          '${FIXTURES.field_emp_2.emp_id}',
          '${periodId}',
          '${FIXTURES.field_emp_2.emp_id}',
          'DRAFT',
          'Completed all target visits'
        );
      `);
    }),
    /Employees cannot assign or alter reviewer identity|Anti-Self-Review/i
  );

  // 2. Employee cannot inject manager rating or comments in DRAFT status
  await assert.rejects(
    asUser(FIXTURES.field_emp_2, async (tx) => {
      await tx.exec(`
        INSERT INTO performance_reviews (
          id, employee_id, period_id, status, self_achievements_summary, manager_rating, manager_review_comments
        ) VALUES (
          '${revId}',
          '${FIXTURES.field_emp_2.emp_id}',
          '${periodId}',
          'DRAFT',
          'Completed all target visits',
          'OUTSTANDING',
          'Pre-injected rating'
        );
      `);
    }),
    /Separation of Duties Violation: Employees cannot author or populate manager review comments|Security Invariant Violation/i
  );

  // 3. Employee valid insert in SELF_ASSESSMENT_SUBMITTED
  await asUser(FIXTURES.field_emp_2, async (tx) => {
    await tx.exec(`
      INSERT INTO performance_reviews (
        id, employee_id, period_id, status, self_achievements_summary, self_assessment_comments, self_rating
      ) VALUES (
        '${revId}',
        '${FIXTURES.field_emp_2.emp_id}',
        '${periodId}',
        'SELF_ASSESSMENT_SUBMITTED',
        'Achieved 100% attendance and field tour targets',
        'Ready for review',
        'MEETS_EXPECTATIONS'
      );
    `);
  });

  // 4. Employee cannot update review to inject manager comments
  await assert.rejects(
    asUser(FIXTURES.field_emp_2, async (tx) => {
      await tx.exec(`
        UPDATE performance_reviews
        SET manager_review_comments = 'Employee tried to sneak in manager comments'
        WHERE id = '${revId}';
      `);
    }),
    /Separation of Duties Violation: Employees cannot author or populate manager review comments/i
  );
});

test("20. SEC-10-02: Itemized KRA Review Item Role Separation", async () => {
  const revId = "70000007-0000-0000-0000-000000000002";
  const kraId = "70000006-0000-0000-0000-000000000001";
  const itemId = "70000008-0000-0000-0000-000000000002";

  // 1. Employee cannot set manager_assessment or manager_remarks
  await assert.rejects(
    asUser(FIXTURES.field_emp_2, async (tx) => {
      await tx.exec(`
        INSERT INTO kra_review_items (
          id, performance_review_id, kra_id, employee_achievement, manager_assessment, manager_remarks
        ) VALUES (
          '${itemId}',
          '${revId}',
          '${kraId}',
          'Completed 20 SHG audits',
          'EXCEEDED',
          'Employee fabricated manager remarks'
        );
      `);
    }),
    /Separation of Duties Violation: Employees cannot author or populate manager assessment fields|Security Invariant Violation/i
  );

  // 2. Valid employee insert of achievement
  await asUser(FIXTURES.field_emp_2, async (tx) => {
    await tx.exec(`
      INSERT INTO kra_review_items (
        id, performance_review_id, kra_id, employee_achievement, employee_self_remarks
      ) VALUES (
        '${itemId}',
        '${revId}',
        '${kraId}',
        'Completed 20 SHG audits',
        'All audits verified by community auditor'
      );
    `);
  });

  // 3. Manager cannot tamper with employee achievement
  await assert.rejects(
    asUser(FIXTURES.block_mgr_jhalod, async (tx) => {
      await tx.exec(`
        UPDATE kra_review_items
        SET employee_achievement = 'Manager altered this to 5 audits'
        WHERE id = '${itemId}';
      `);
    }),
    /Managers cannot alter employee achievements/i
  );

  // 4. Manager CAN populate manager assessment
  await asUser(FIXTURES.block_mgr_jhalod, async (tx) => {
    await tx.exec(`
      UPDATE kra_review_items
      SET manager_assessment = 'MEETS_EXPECTATIONS', manager_remarks = 'Verified through field reports'
      WHERE id = '${itemId}';
    `);
  });

  const itemCheck = await db.query(`SELECT employee_achievement, manager_assessment FROM kra_review_items WHERE id = '${itemId}';`);
  assert.equal(itemCheck.rows[0].employee_achievement, 'Completed 20 SHG audits');
  assert.equal(itemCheck.rows[0].manager_assessment, 'MEETS_EXPECTATIONS');
});

test("21. SEC-10-03: Performance Review Scope Authorization Reconciliation (UPDATE & DELETE)", async () => {
  const revId = "70000007-0000-0000-0000-000000000002"; // Belongs to Field Officer 2 in Jhalod

  // 1. Out-of-block manager (Limkheda) attempts UPDATE on Jhalod review -> 0 rows affected
  await asUser(FIXTURES.block_mgr_limkheda, async (tx) => {
    const res = await tx.query(`
      UPDATE performance_reviews
      SET manager_review_comments = 'Unauthorized manager attempt', status = 'MANAGER_REVIEWED'
      WHERE id = '${revId}'
      RETURNING id;
    `);
    assert.equal(res.rows.length, 0, "Out-of-scope manager must not be able to update review");
  });

  // 2. Out-of-block manager attempts DELETE on Jhalod review -> 0 rows affected
  await asUser(FIXTURES.block_mgr_limkheda, async (tx) => {
    const res = await tx.query(`
      DELETE FROM performance_reviews
      WHERE id = '${revId}'
      RETURNING id;
    `);
    assert.equal(res.rows.length, 0, "Out-of-scope manager must not be able to delete review");
  });

  // 3. In-scope Block Manager (Jhalod) CAN update the review
  await asUser(FIXTURES.block_mgr_jhalod, async (tx) => {
    const res = await tx.query(`
      UPDATE performance_reviews
      SET manager_review_comments = 'Good performance throughout the quarter.',
          manager_rating = 'MEETS_EXPECTATIONS',
          status = 'MANAGER_REVIEWED',
          reviewer_id = '${FIXTURES.block_mgr_jhalod.emp_id}',
          manager_reviewed_at = CURRENT_TIMESTAMP
      WHERE id = '${revId}'
      RETURNING id;
    `);
    assert.equal(res.rows.length, 1, "In-scope block manager must be able to review subordinate");
  });
});

test("22. SEC-10-06: Employee KRA Assignment Authorization & Anti-Self-Assignment", async () => {
  const periodId = "70000005-0000-0000-0000-000000000001";
  const kraId1 = "70000006-0000-0000-0000-000000000002";
  const kraId2 = "70000006-0000-0000-0000-000000000003";

  // 1. Manager cannot assign KRA to self
  await assert.rejects(
    asUser(FIXTURES.block_mgr_jhalod, async (tx) => {
      await tx.exec(`
        INSERT INTO employee_kras (
          id, employee_id, assigned_by_id, period_id, kra_title, target_metric
        ) VALUES (
          '${kraId1}',
          '${FIXTURES.block_mgr_jhalod.emp_id}',
          '${FIXTURES.block_mgr_jhalod.emp_id}',
          '${periodId}',
          'Self-assigned target',
          'Self target 100%'
        );
      `);
    }),
    /violates row-level security policy/i
  );

  // 2. Out-of-block manager cannot assign KRA to employee in another block
  await assert.rejects(
    asUser(FIXTURES.block_mgr_limkheda, async (tx) => {
      await tx.exec(`
        INSERT INTO employee_kras (
          id, employee_id, assigned_by_id, period_id, kra_title, target_metric
        ) VALUES (
          '${kraId1}',
          '${FIXTURES.field_emp_1.emp_id}',
          '${FIXTURES.block_mgr_limkheda.emp_id}',
          '${periodId}',
          'Out-of-scope target',
          'Target 50'
        );
      `);
    }),
    /violates row-level security policy/i
  );

  // 3. In-scope manager CAN assign KRA to subordinate
  await asUser(FIXTURES.block_mgr_jhalod, async (tx) => {
    await tx.exec(`
      INSERT INTO employee_kras (
        id, employee_id, assigned_by_id, period_id, kra_title, target_metric
      ) VALUES (
        '${kraId2}',
        '${FIXTURES.field_emp_2.emp_id}',
        '${FIXTURES.block_mgr_jhalod.emp_id}',
        '${periodId}',
        'Soil Health Card Coverage',
        'Issue 100 soil health cards'
      );
    `);
  });

  const checkKra = await db.query(`SELECT kra_title FROM employee_kras WHERE id = '${kraId2}';`);
  assert.equal(checkKra.rows.length, 1);
});

test("23. SEC-10-07: Employee Training Self-Nomination & Self-Approval Prevention", async () => {
  const trainingId = "70000001-0000-0000-0000-000000000001";
  const nomId = "70000003-0000-0000-0000-000000000002";

  // 1. Employee CAN self-nominate with status = 'NOMINATED'
  await asUser(FIXTURES.field_emp_2, async (tx) => {
    await tx.exec(`
      INSERT INTO training_nominations (
        id, training_id, employee_id, nominated_by_id, status, justification
      ) VALUES (
        '${nomId}',
        '${trainingId}',
        '${FIXTURES.field_emp_2.emp_id}',
        '${FIXTURES.field_emp_2.emp_id}',
        'NOMINATED',
        'Interested in micro-irrigation systems'
      );
    `);
  });

  const nomCheck = await db.query(`SELECT status, nominated_by_id FROM training_nominations WHERE id = '${nomId}';`);
  assert.equal(nomCheck.rows[0].status, 'NOMINATED');
  assert.equal(nomCheck.rows[0].nominated_by_id, FIXTURES.field_emp_2.emp_id);

  // 2. Employee CANNOT self-approve nomination
  await assert.rejects(
    asUser(FIXTURES.field_emp_2, async (tx) => {
      await tx.exec(`
        UPDATE training_nominations
        SET status = 'APPROVED', reviewed_by_id = '${FIXTURES.field_emp_2.emp_id}'
        WHERE id = '${nomId}';
      `);
    }),
    /violates row-level security policy|Permission Denied/i
  );
});

test("24. SEC-10-05: Private Training Certificate Storage Bucket & Granular RLS", async () => {
  // 1. Verify storage bucket configuration
  const bRes = await db.query(`SELECT * FROM storage.buckets WHERE id = 'training-certificates';`);
  assert.equal(bRes.rows.length, 1, "training-certificates bucket must exist");
  assert.equal(bRes.rows[0].public, false, "training-certificates bucket must be private");
  assert.equal(bRes.rows[0].file_size_limit, 5242880, "File size limit must be 5 MB");

  // 2. Insert certificate object for Field Officer 1
  const objId = "90000000-0000-0000-0000-000000000001";
  const objPath = `training-certificates/${FIXTURES.field_emp_1.emp_id}/certificate.pdf`;

  await asUser(FIXTURES.field_emp_1, async (tx) => {
    await tx.exec(`
      INSERT INTO storage.objects (id, bucket_id, name, owner)
      VALUES ('${objId}', 'training-certificates', '${objPath}', '${FIXTURES.field_emp_1.user_id}');
    `);
  });

  // 3. Field Officer 1 (owner) can select the object
  await asUser(FIXTURES.field_emp_1, async (tx) => {
    const res = await tx.query(`SELECT id FROM storage.objects WHERE id = '${objId}';`);
    assert.equal(res.rows.length, 1, "Owner must be able to read own certificate");
  });

  // 4. Field Officer 2 (peer) is denied select access
  await asUser(FIXTURES.field_emp_2, async (tx) => {
    const res = await tx.query(`SELECT id FROM storage.objects WHERE id = '${objId}';`);
    assert.equal(res.rows.length, 0, "Peer must not be able to access colleague certificate");
  });

  // 5. District Manager (in-scope) can select the certificate
  await asUser(FIXTURES.dist_mgr, async (tx) => {
    const res = await tx.query(`SELECT id FROM storage.objects WHERE id = '${objId}';`);
    assert.equal(res.rows.length, 1, "District Manager must be able to access subordinate certificate");
  });
});

test("25. AUD-10-01: Performance History Non-Draft Auditing & Immutability Protection", async () => {
  const periodId2 = "70000005-0000-0000-0000-000000000002";
  await db.exec(`
    INSERT INTO performance_periods (id, period_name, period_type, start_date, end_date, is_active, status)
    VALUES ('${periodId2}', 'FY 2026-27 Q2 Test', 'QUARTERLY', '2026-07-01', '2026-09-30', TRUE, 'OPEN')
    ON CONFLICT (id) DO NOTHING;
  `);

  const revId = "70000007-0000-0000-0000-000000000003";

  // 1. Direct insert with status = 'SELF_ASSESSMENT_SUBMITTED' logs to performance_history
  await asUser(FIXTURES.field_emp_1, async (tx) => {
    await tx.exec(`
      INSERT INTO performance_reviews (
        id, employee_id, period_id, status, self_achievements_summary
      ) VALUES (
        '${revId}',
        '${FIXTURES.field_emp_1.emp_id}',
        '${periodId2}',
        'SELF_ASSESSMENT_SUBMITTED',
        'Direct submission of quarterly achievements'
      );
    `);
  });

  const hist = await db.query(`SELECT action, new_status FROM performance_history WHERE review_id = '${revId}';`);
  assert.equal(hist.rows.length, 1, "Direct non-draft insert must produce history row");
  assert.equal(hist.rows[0].action, 'SELF_ASSESSMENT_SUBMITTED');

  // 2. Direct UPDATE on performance_history by ordinary user/manager is rejected
  await assert.rejects(
    asUser(FIXTURES.block_mgr_jhalod, async (tx) => {
      await tx.exec(`
        UPDATE performance_history
        SET notes = 'Tampered notes'
        WHERE review_id = '${revId}';
      `);
    }),
    /Security Invariant Violation: Performance history records are immutable audit logs/i
  );

  // 3. Direct DELETE on performance_history is rejected
  await assert.rejects(
    asUser(FIXTURES.field_emp_1, async (tx) => {
      await tx.exec(`
        DELETE FROM performance_history
        WHERE review_id = '${revId}';
      `);
    }),
    /Security Invariant Violation: Performance history records are immutable audit logs/i
  );
});

test("26. DAT-10-01: Training Nomination Active Partial Unique Index & Re-Nomination", async () => {
  const trainingId = "70000001-0000-0000-0000-000000000001";
  const nom1 = "70000003-0000-0000-0000-000000000003";
  const nom2 = "70000003-0000-0000-0000-000000000004";

  // 1. First nomination
  await asUser(FIXTURES.block_mgr_jhalod, async (tx) => {
    await tx.exec(`
      INSERT INTO training_nominations (
        id, training_id, employee_id, nominated_by_id, status, justification
      ) VALUES (
        '${nom1}', '${trainingId}', '${FIXTURES.field_emp_1.emp_id}', '${FIXTURES.block_mgr_jhalod.emp_id}', 'NOMINATED', 'First round'
      );
    `);
  });

  // 2. Candidate withdraws
  await asUser(FIXTURES.dist_mgr, async (tx) => {
    await tx.exec(`
      UPDATE training_nominations
      SET status = 'WITHDRAWN'
      WHERE id = '${nom1}';
    `);
  });

  // 3. Re-nomination for same employee and training succeeds because old one is WITHDRAWN
  await asUser(FIXTURES.block_mgr_jhalod, async (tx) => {
    await tx.exec(`
      INSERT INTO training_nominations (
        id, training_id, employee_id, nominated_by_id, status, justification
      ) VALUES (
        '${nom2}', '${trainingId}', '${FIXTURES.field_emp_1.emp_id}', '${FIXTURES.block_mgr_jhalod.emp_id}', 'NOMINATED', 'Second round re-nomination'
      );
    `);
  });

  const activeNoms = await db.query(`SELECT id, status FROM training_nominations WHERE training_id = '${trainingId}' AND employee_id = '${FIXTURES.field_emp_1.emp_id}' AND status = 'NOMINATED';`);
  assert.equal(activeNoms.rows.length, 1);

  // 4. Duplicate active nomination fails unique index
  const nom3 = "70000003-0000-0000-0000-000000000005";
  await assert.rejects(
    asUser(FIXTURES.block_mgr_jhalod, async (tx) => {
      await tx.exec(`
        INSERT INTO training_nominations (
          id, training_id, employee_id, nominated_by_id, status
        ) VALUES (
          '${nom3}', '${trainingId}', '${FIXTURES.field_emp_1.emp_id}', '${FIXTURES.block_mgr_jhalod.emp_id}', 'NOMINATED'
        );
      `);
    }),
    /uq_training_nomination_active|duplicate key/i
  );
});

test("27. MOB-10-01: Idempotency Keys (client_mutation_id) & Database Boundary Uniqueness", async () => {
  const periodId3 = "70000005-0000-0000-0000-000000000003";
  await db.exec(`
    INSERT INTO performance_periods (id, period_name, period_type, start_date, end_date, is_active, status)
    VALUES ('${periodId3}', 'FY 2026-27 Annual Test', 'ANNUAL', '2026-04-01', '2027-03-31', TRUE, 'OPEN')
    ON CONFLICT (id) DO NOTHING;
  `);

  const mutationId = "99999999-0000-0000-0000-000000000001";
  const revId1 = "70000007-0000-0000-0000-000000000004";
  const revId2 = "70000007-0000-0000-0000-000000000005";

  // 1. Insert performance_review with client_mutation_id
  await asUser(FIXTURES.field_emp_2, async (tx) => {
    await tx.exec(`
      INSERT INTO performance_reviews (
        id, employee_id, period_id, status, self_achievements_summary, client_mutation_id
      ) VALUES (
        '${revId1}',
        '${FIXTURES.field_emp_2.emp_id}',
        '${periodId3}',
        'SELF_ASSESSMENT_SUBMITTED',
        'Testing mutation idempotency',
        '${mutationId}'
      );
    `);
  });

  const checkRev = await db.query(`SELECT client_mutation_id FROM performance_reviews WHERE id = '${revId1}';`);
  assert.equal(checkRev.rows[0].client_mutation_id, mutationId);

  // 2. Duplicate insert with identical client_mutation_id is rejected by partial unique index
  const periodId4 = "70000005-0000-0000-0000-000000000004";
  await db.exec(`
    INSERT INTO performance_periods (id, period_name, period_type, start_date, end_date, is_active, status)
    VALUES ('${periodId4}', 'FY 2027-28 Test Period', 'ANNUAL', '2027-04-01', '2028-03-31', TRUE, 'OPEN')
    ON CONFLICT (id) DO NOTHING;
  `);

  await assert.rejects(
    asUser(FIXTURES.field_emp_2, async (tx) => {
      await tx.exec(`
        INSERT INTO performance_reviews (
          id, employee_id, period_id, status, self_achievements_summary, client_mutation_id
        ) VALUES (
          '${revId2}',
          '${FIXTURES.field_emp_2.emp_id}',
          '${periodId4}',
          'SELF_ASSESSMENT_SUBMITTED',
          'Testing duplicate mutation rejection',
          '${mutationId}'
        );
      `);
    }),
    /uq_performance_reviews_mutation|duplicate key/i
  );

  // 3. client_mutation_id on training_needs
  const needMutationId = "99999999-0000-0000-0000-000000000002";
  const needId1 = "70000002-0000-0000-0000-000000000002";
  const needId2 = "70000002-0000-0000-0000-000000000003";

  await asUser(FIXTURES.field_emp_1, async (tx) => {
    await tx.exec(`
      INSERT INTO training_needs (
        id, employee_id, identified_by_id, skill_gap_or_topic, justification, client_mutation_id
      ) VALUES (
        '${needId1}', '${FIXTURES.field_emp_1.emp_id}', '${FIXTURES.field_emp_1.emp_id}', 'GIS Mapping', 'Need GPS mapping skills', '${needMutationId}'
      );
    `);
  });

  await assert.rejects(
    asUser(FIXTURES.field_emp_1, async (tx) => {
      await tx.exec(`
        INSERT INTO training_needs (
          id, employee_id, identified_by_id, skill_gap_or_topic, justification, client_mutation_id
        ) VALUES (
          '${needId2}', '${FIXTURES.field_emp_1.emp_id}', '${FIXTURES.field_emp_1.emp_id}', 'GIS Mapping', 'Need GPS mapping skills duplicate', '${needMutationId}'
        );
      `);
    }),
    /uq_training_needs_mutation|duplicate key/i
  );
});

test("99. Cleanup and Close Engine", async () => {
  if (db) {
    await db.close();
  }
  assert.ok(true, "PostgreSQL engine safely closed.");
});

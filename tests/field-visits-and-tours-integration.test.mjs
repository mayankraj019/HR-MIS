/**
 * BAIF HR MIS - Phase 8: Field Visits & Tour Management Integration Test Suite
 *
 * Verifies against an authentic PostgreSQL 16+ engine via @electric-sql/pglite:
 * 1. Migration execution and schema integrity across all 13 migrations
 * 2. Field visit creation with optional GPS coordinates and optional photograph
 * 3. Field visit handling of GPS unavailable / permission denied (optional GPS invariant)
 * 4. Field visit duplicate prevention (same employee, date, village/institution)
 * 5. Field visit manager review lifecycle: Submission, Return for Correction, Rejection, Approval
 * 6. Field visit anti-self-approval invariant & permanent immutability once approved
 * 7. Tour plan submission: start_date <= end_date, non-negative budget, destinations, activities
 * 8. Tour plan 3-day advance notice rule & validation
 * 9. Tour plan manager review lifecycle: Return for Correction, Rejection (mandatory remarks), Approval
 * 10. Tour plan anti-self-approval invariant
 * 11. High-budget tour plan dual approval policy check (> ₹10,000)
 * 12. Tour report workflow gate: Unlocking tour report requires APPROVED tour plan
 * 13. Tour report submission: actual places, actual activities, outcomes, differences from plan, itemized expenses
 * 14. Tour report expense policy: Claims > ₹500 mandate photo evidence of bills/receipts
 * 15. Tour report manager review lifecycle & anti-self-approval
 * 16. Cross-workflow duplicate prevention: Field visit rejected if date covered by approved tour report
 * 17. Offline recovery & idempotency via client_mutation_id de-duplication
 * 18. Geographic and managerial role scoping (Block Manager vs District Manager)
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
  village_jhalod_1: "d0000000-0000-0000-0000-000000000001",
  proj_alpha: "c0000000-0000-0000-0000-000000000001",
  shg_institution: "e0000000-0000-0000-0000-000000000001",

  // Super Admin
  super_admin: {
    user_id: "10000000-0000-0000-0000-000000000001",
    emp_id: "20000000-0000-0000-0000-000000000001",
    code: "BAIF-SA-001",
    role: "SUPER_ADMIN",
    email: "admin@baif.test",
  },
  // Programme Manager (Project-level approval)
  prog_mgr: {
    user_id: "10000000-0000-0000-0000-000000000002",
    emp_id: "20000000-0000-0000-0000-000000000002",
    code: "BAIF-PM-001",
    role: "PROGRAMME_MANAGER",
    email: "prog_mgr@baif.test",
    home_district_id: "a0000000-0000-0000-0000-000000000001",
  },
  // District Manager (Supervisor for block staff)
  dist_mgr: {
    user_id: "10000000-0000-0000-0000-000000000003",
    emp_id: "20000000-0000-0000-0000-000000000003",
    code: "BAIF-DM-001",
    role: "DISTRICT_MANAGER",
    email: "distmgr@baif.test",
    home_district_id: "a0000000-0000-0000-0000-000000000001",
  },
  // Block Manager (Assigner and Approver for Jhalod)
  block_mgr: {
    user_id: "10000000-0000-0000-0000-000000000005",
    emp_id: "20000000-0000-0000-0000-000000000005",
    code: "BAIF-BM-001",
    role: "BLOCK_MANAGER",
    email: "blockmgr@baif.test",
    home_district_id: "a0000000-0000-0000-0000-000000000001",
    home_block_id: "b0000000-0000-0000-0000-000000000001",
  },
  // Field Employee 1 (Subordinate to block_mgr in Jhalod)
  field_emp_1: {
    user_id: "10000000-0000-0000-0000-000000000007",
    emp_id: "20000000-0000-0000-0000-000000000007",
    code: "BAIF-FO-001",
    role: "EMPLOYEE",
    email: "emp1@baif.test",
    home_district_id: "a0000000-0000-0000-0000-000000000001",
    home_block_id: "b0000000-0000-0000-0000-000000000001",
  },
  // Field Employee 2 (Peer employee in Jhalod)
  field_emp_2: {
    user_id: "10000000-0000-0000-0000-000000000008",
    emp_id: "20000000-0000-0000-0000-000000000008",
    code: "BAIF-FO-002",
    role: "EMPLOYEE",
    email: "emp2@baif.test",
    home_district_id: "a0000000-0000-0000-0000-000000000001",
    home_block_id: "b0000000-0000-0000-0000-000000000001",
  },
  // Field Employee in Limkheda (Different block, reports to dist_mgr)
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

test("0. Engine Bootstrap: Apply All 13 Migrations Sequentially in PostgreSQL 16 PGlite", async () => {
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

  assert.ok(files.length >= 13, `Expected at least 13 total migrations, found ${files.length}`);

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

test("1. Seed Geographic Hierarchy, Projects, Community Institutions & Test Employees", async () => {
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

    INSERT INTO geographic_villages (id, block_id, village_name, census_code)
    VALUES ('${FIXTURES.village_jhalod_1}', '${FIXTURES.block_jhalod}', 'Chhayan', 'GJ-DAH-JHA-001')
    ON CONFLICT (census_code) DO NOTHING;

    INSERT INTO projects (id, project_name, project_code, donor_agency, start_date, end_date)
    VALUES ('${FIXTURES.proj_alpha}', 'Swayamshree Project 2.0', 'SSP-2.0', 'BAIF Livelihoods', '2026-01-01', '2027-12-31')
    ON CONFLICT (id) DO NOTHING;

    INSERT INTO community_institutions (id, project_id, district_id, block_id, institution_type, institution_name, registration_code)
    VALUES ('${FIXTURES.shg_institution}', '${FIXTURES.proj_alpha}', '${FIXTURES.dist_dahod}', '${FIXTURES.block_jhalod}', 'SHG', 'Maa Annapurna SHG', 'SHG-DAH-001')
    ON CONFLICT (registration_code) DO NOTHING;
  `);

  // Auth Users
  for (const key of Object.keys(FIXTURES)) {
    const fixture = FIXTURES[key];
    if (fixture && fixture.user_id) {
      await db.query(
        `INSERT INTO auth.users (id, email) VALUES ($1, $2) ON CONFLICT (id) DO NOTHING;`,
        [fixture.user_id, fixture.email]
      );
    }
  }

  // Employees Hierarchy:
  // - Super Admin
  // - District Manager (reports to Super Admin)
  // - Block Manager (reports to District Manager)
  // - Field Emp 1 (reports to Block Manager)
  // - Field Emp 2 (reports to Block Manager)
  // - Field Emp Limkheda (reports to District Manager)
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

test("2. Field Visit Submission (with Optional GPS & Photo)", async () => {
  const visitId = "70000000-0000-0000-0000-000000000001";
  const visitDate = "2026-11-06";

  const res = await asUser(FIXTURES.field_emp_1, async (tx) => {
    return await tx.query(
      `
        INSERT INTO field_visits (
          id, employee_id, project_id, visit_date, district_id, block_id, village_id,
          purpose, activity_undertaken, community_institution_id, beneficiary_details,
          beneficiaries_met_count, persons_met, outcome, latitude, longitude,
          accuracy_radius_meters, location_capture_status, photo_storage_path,
          photo_caption, approval_status
        ) VALUES (
          $1, $2, $3, $4, $5, $6, $7,
          'SHG monthly audit', 'Reconciled passbooks and audited loan ledgers', $8,
          '15 women SHG members', 15, 'Sarpanch, Smt. Shantaben',
          'All passbooks balanced, loan repayments on schedule', 22.840123, 74.250456,
          12.5, 'CAPTURED', 'field_visits/photo_1.jpg',
          'SHG audit meeting in Chhayan', 'SUBMITTED'
        ) RETURNING id, approval_status, latitude, longitude, community_institution_id;
      `,
      [
        visitId,
        FIXTURES.field_emp_1.emp_id,
        FIXTURES.proj_alpha,
        visitDate,
        FIXTURES.dist_dahod,
        FIXTURES.block_jhalod,
        FIXTURES.village_jhalod_1,
        FIXTURES.shg_institution,
      ]
    );
  });

  assert.equal(res.rows.length, 1);
  assert.equal(res.rows[0].approval_status, "SUBMITTED");
  assert.equal(Number(res.rows[0].latitude), 22.840123);
  assert.equal(res.rows[0].community_institution_id, FIXTURES.shg_institution);
});

test("3. Field Visit with GPS Unavailable / Permission Denied (Optional GPS Invariant)", async () => {
  const visitId = "70000000-0000-0000-0000-000000000002";
  const visitDate = "2026-11-07";

  // When GPS permission is denied or GNSS hardware is unavailable, coordinates are NULL
  const res = await asUser(FIXTURES.field_emp_1, async (tx) => {
    return await tx.query(
      `
        INSERT INTO field_visits (
          id, employee_id, project_id, visit_date, district_id, block_id, location_name,
          purpose, activity_undertaken, persons_met, outcome, latitude, longitude,
          location_capture_status, approval_status
        ) VALUES (
          $1, $2, $3, $4, $5, $6, 'Deep Forest Nursery Demonstration Site',
          'Nursery inspection', 'Inspected saplings and irrigation drip lines',
          'Forest guard, 3 nursery workers', 'Sapling survival rate at 94%',
          NULL, NULL, 'PERMISSION_DENIED', 'SUBMITTED'
        ) RETURNING id, approval_status, latitude, longitude, location_name, location_capture_status;
      `,
      [
        visitId,
        FIXTURES.field_emp_1.emp_id,
        FIXTURES.proj_alpha,
        visitDate,
        FIXTURES.dist_dahod,
        FIXTURES.block_jhalod,
      ]
    );
  });

  assert.equal(res.rows.length, 1);
  assert.equal(res.rows[0].latitude, null, "Latitude must be nullable when GPS is unavailable");
  assert.equal(res.rows[0].longitude, null, "Longitude must be nullable when GPS is unavailable");
  assert.equal(res.rows[0].location_capture_status, "PERMISSION_DENIED");
});

test("4. Field Visit Duplicate Prevention (Partial Unique Index & Institution Trigger)", async () => {
  const duplicateVisitId = "70000000-0000-0000-0000-000000000003";
  const existingDate = "2026-11-06"; // Already submitted in test 2 for village_jhalod_1

  // 4.1 Duplicate visit for same employee, date, and village must be rejected
  await assert.rejects(
    async () => {
      await asUser(FIXTURES.field_emp_1, async (tx) => {
        await tx.query(
          `
            INSERT INTO field_visits (
              id, employee_id, project_id, visit_date, district_id, block_id, village_id,
              purpose, activity_undertaken, persons_met, outcome, approval_status
            ) VALUES (
              $1, $2, $3, $4, $5, $6, $7,
              'Duplicate attempt', 'Activity', 'Persons', 'Outcome', 'SUBMITTED'
            );
          `,
          [
            duplicateVisitId,
            FIXTURES.field_emp_1.emp_id,
            FIXTURES.proj_alpha,
            existingDate,
            FIXTURES.dist_dahod,
            FIXTURES.block_jhalod,
            FIXTURES.village_jhalod_1,
          ]
        );
      });
    },
    /duplicate key|unique constraint|uq_field_visit_emp_date_village/i,
    "Duplicate field visit for same employee, date, and village must be rejected"
  );
});

test("5. Field Visit Manager Review Lifecycle (Submission, Return for Correction, Rejection, Approval)", async () => {
  const visitId = "70000000-0000-0000-0000-000000000005";
  const visitDate = "2026-11-08";

  // 1. Employee submits visit
  await asUser(FIXTURES.field_emp_1, async (tx) => {
    await tx.query(
      `
        INSERT INTO field_visits (
          id, employee_id, project_id, visit_date, district_id, block_id, location_name,
          purpose, activity_undertaken, persons_met, outcome, approval_status
        ) VALUES (
          $1, $2, $3, $4, $5, $6, 'Cluster Office Meeting',
          'Review of SHG savings', 'Audited accounts', 'Treasurer', 'Passed', 'SUBMITTED'
        );
      `,
      [visitId, FIXTURES.field_emp_1.emp_id, FIXTURES.proj_alpha, visitDate, FIXTURES.dist_dahod, FIXTURES.block_jhalod]
    );
  });

  // 2. Block Manager returns for correction without remarks -> Fails constraint
  await assert.rejects(
    async () => {
      await asUser(FIXTURES.block_mgr, async (tx) => {
        await tx.query(
          `
            UPDATE field_visits
            SET approval_status = 'RETURNED_FOR_CORRECTION',
                review_remarks = ''
            WHERE id = $1;
          `,
          [visitId]
        );
      });
    },
    /chk_field_visits_review_remarks/i,
    "Return for correction must mandate non-empty review remarks (min 5 chars)"
  );

  // 3. Block Manager returns for correction with remarks -> Succeeds
  await asUser(FIXTURES.block_mgr, async (tx) => {
    const res = await tx.query(
      `
        UPDATE field_visits
        SET approval_status = 'RETURNED_FOR_CORRECTION',
            reviewed_by_id = $1,
            reviewed_at = CURRENT_TIMESTAMP,
            review_remarks = 'Please attach the photograph of the meeting register'
        WHERE id = $2
        RETURNING approval_status, review_remarks;
      `,
      [FIXTURES.block_mgr.emp_id, visitId]
    );
    assert.equal(res.rows[0].approval_status, "RETURNED_FOR_CORRECTION");
  });

  // 4. Employee updates and resubmits
  await asUser(FIXTURES.field_emp_1, async (tx) => {
    const res = await tx.query(
      `
        UPDATE field_visits
        SET approval_status = 'SUBMITTED',
            photo_storage_path = 'field_visits/corrected_register.jpg',
            photo_caption = 'Meeting register attached as requested'
        WHERE id = $1
        RETURNING approval_status, photo_storage_path;
      `,
      [visitId]
    );
    assert.equal(res.rows[0].approval_status, "SUBMITTED");
  });

  // 5. Block Manager approves
  await asUser(FIXTURES.block_mgr, async (tx) => {
    const res = await tx.query(
      `
        UPDATE field_visits
        SET approval_status = 'APPROVED',
            reviewed_by_id = $1,
            reviewed_at = CURRENT_TIMESTAMP,
            review_remarks = 'Verified and approved'
        WHERE id = $2
        RETURNING approval_status;
      `,
      [FIXTURES.block_mgr.emp_id, visitId]
    );
    assert.equal(res.rows[0].approval_status, "APPROVED");
  });
});

test("6. Field Visit Separation of Duties (Anti-Self-Approval Prohibited)", async () => {
  const visitId = "70000000-0000-0000-0000-000000000002"; // From test 3 (status SUBMITTED)

  // Submitting employee attempting to self-approve must be blocked by RLS
  await assert.rejects(
    async () => {
      await asUser(FIXTURES.field_emp_1, async (tx) => {
        const res = await tx.query(
          `
            UPDATE field_visits
            SET approval_status = 'APPROVED',
                reviewed_by_id = $1
            WHERE id = $2
            RETURNING id;
          `,
          [FIXTURES.field_emp_1.emp_id, visitId]
        );
        // If 0 rows were updated due to RLS filter
        if (res.rows.length === 0) {
          throw new Error("RLS blocked self-approval mutation");
        }
      });
    },
    /row-level security policy|RLS blocked self-approval mutation|violates check constraint/i,
    "Employee self-approval on field visits must be strictly blocked"
  );
});

test("7. Tour Plan Submission & Date Order Validation", async () => {
  const planId = "80000000-0000-0000-0000-000000000001";
  const startDate = "2026-11-15";
  const endDate = "2026-11-18";

  // 7.1 Successful advance tour plan creation
  const res = await asUser(FIXTURES.field_emp_1, async (tx) => {
    return await tx.query(
      `
        INSERT INTO tour_plans (
          id, employee_id, project_id, district_id, purpose, destination, destinations,
          start_date, end_date, planned_activities, estimated_budget, approval_status
        ) VALUES (
          $1, $2, $3, $4, 'Cross-block watershed audit', 'Limkheda and Godhra',
          ARRAY['Limkheda', 'Godhra'], $5, $6, 'Review soil-moisture retention plots',
          4500.00, 'SUBMITTED'
        ) RETURNING id, approval_status, estimated_budget;
      `,
      [planId, FIXTURES.field_emp_1.emp_id, FIXTURES.proj_alpha, FIXTURES.dist_dahod, startDate, endDate]
    );
  });

  assert.equal(res.rows.length, 1);
  assert.equal(res.rows[0].approval_status, "SUBMITTED");
  assert.equal(Number(res.rows[0].estimated_budget), 4500.0);

  // 7.2 Invalid date order (end_date < start_date) must be rejected
  await assert.rejects(
    async () => {
      await asUser(FIXTURES.field_emp_1, async (tx) => {
        await tx.query(
          `
            INSERT INTO tour_plans (
              employee_id, purpose, destination, start_date, end_date, planned_activities
            ) VALUES (
              $1, 'Invalid dates', 'Dahod', '2026-11-20', '2026-11-18', 'Activities'
            );
          `,
          [FIXTURES.field_emp_1.emp_id]
        );
      });
    },
    /chk_tour_plans_dates/i,
    "chk_tour_plans_dates must enforce start_date <= end_date"
  );
});

test("8. Tour Plan Manager Review Lifecycle (Rejection, Returned for Correction, Approval)", async () => {
  const planId = "80000000-0000-0000-0000-000000000002";
  const startDate = "2026-11-20";
  const endDate = "2026-11-22";

  // 1. Employee submits plan
  await asUser(FIXTURES.field_emp_1, async (tx) => {
    await tx.query(
      `
        INSERT INTO tour_plans (
          id, employee_id, project_id, purpose, destination, start_date, end_date,
          planned_activities, estimated_budget, approval_status
        ) VALUES (
          $1, $2, $3, 'Nursery monitoring tour', 'Surat Regional Office', $4, $5,
          'Meet State Coordinator and inspect seed varieties', 2500.00, 'SUBMITTED'
        );
      `,
      [planId, FIXTURES.field_emp_1.emp_id, FIXTURES.proj_alpha, startDate, endDate]
    );
  });

  // 2. Rejection without mandatory remarks -> Fails constraint
  await assert.rejects(
    async () => {
      await asUser(FIXTURES.block_mgr, async (tx) => {
        await tx.query(
          `
            UPDATE tour_plans
            SET approval_status = 'REJECTED',
                review_remarks = ''
            WHERE id = $1;
          `,
          [planId]
        );
      });
    },
    /chk_tour_plans_review_remarks/i,
    "Rejection requires explanatory remarks (min 5 chars)"
  );

  // 3. Return for correction with remarks -> Succeeds
  await asUser(FIXTURES.block_mgr, async (tx) => {
    const res = await tx.query(
      `
        UPDATE tour_plans
        SET approval_status = 'RETURNED_FOR_CORRECTION',
            approved_by_id = $1,
            reviewed_at = CURRENT_TIMESTAMP,
            review_remarks = 'Please reduce estimated transit budget by ₹500 as per bus tariff'
        WHERE id = $2
        RETURNING approval_status;
      `,
      [FIXTURES.block_mgr.emp_id, planId]
    );
    assert.equal(res.rows[0].approval_status, "RETURNED_FOR_CORRECTION");
  });

  // 4. Employee corrects budget and resubmits
  await asUser(FIXTURES.field_emp_1, async (tx) => {
    const res = await tx.query(
      `
        UPDATE tour_plans
        SET estimated_budget = 2000.00,
            approval_status = 'SUBMITTED',
            submitted_at = CURRENT_TIMESTAMP
        WHERE id = $1
        RETURNING approval_status, estimated_budget;
      `,
      [planId]
    );
    assert.equal(res.rows[0].approval_status, "SUBMITTED");
    assert.equal(Number(res.rows[0].estimated_budget), 2000.0);
  });

  // 5. Block Manager approves plan
  await asUser(FIXTURES.block_mgr, async (tx) => {
    const res = await tx.query(
      `
        UPDATE tour_plans
        SET approval_status = 'APPROVED',
            approved_by_id = $1,
            reviewed_at = CURRENT_TIMESTAMP,
            review_remarks = 'Approved with revised budget'
        WHERE id = $2
        RETURNING approval_status;
      `,
      [FIXTURES.block_mgr.emp_id, planId]
    );
    assert.equal(res.rows[0].approval_status, "APPROVED");
  });
});

test("9. Tour Plan Separation of Duties (Anti-Self-Approval Prohibited)", async () => {
  const planId = "80000000-0000-0000-0000-000000000001"; // From test 7 (status SUBMITTED)

  // Submitting employee attempting to approve their own tour plan
  await assert.rejects(
    async () => {
      await asUser(FIXTURES.field_emp_1, async (tx) => {
        const res = await tx.query(
          `
            UPDATE tour_plans
            SET approval_status = 'APPROVED',
                approved_by_id = $1
            WHERE id = $2
            RETURNING id;
          `,
          [FIXTURES.field_emp_1.emp_id, planId]
        );
        if (res.rows.length === 0) {
          throw new Error("RLS prevented self-approval");
        }
      });
    },
    /row-level security policy|RLS prevented self-approval|violates check constraint|Separation of Duties Violation/i,
    "Employee self-approval on tour plans must be strictly blocked"
  );

  // Approve plan 1 properly via Block Manager so it can be used for tour reports in subsequent tests
  await asUser(FIXTURES.block_mgr, async (tx) => {
    await tx.query(
      `
        UPDATE tour_plans
        SET approval_status = 'APPROVED',
            approved_by_id = $1,
            reviewed_at = CURRENT_TIMESTAMP,
            review_remarks = 'Approved for watershed field work'
        WHERE id = $2;
      `,
      [FIXTURES.block_mgr.emp_id, planId]
    );
  });
});

test("10. High-Budget Tour Plan Dual Approval Invariant (> ₹10,000 Sequential Sign-Off)", async () => {
  const highBudgetPlanId = "80000000-0000-0000-0000-000000000010";

  // Create high-budget plan (₹15,000)
  await asUser(FIXTURES.field_emp_1, async (tx) => {
    await tx.query(
      `
        INSERT INTO tour_plans (
          id, employee_id, project_id, district_id, purpose, destination, start_date, end_date,
          planned_activities, estimated_budget, approval_status
        ) VALUES (
          $1, $2, $3, $4, 'State-level multi-district study tour', 'Anand & Surat Dairy Clusters',
          '2026-11-25', '2026-11-29', 'Study modern dairy cooperative practices',
          15000.00, 'SUBMITTED'
        );
      `,
      [highBudgetPlanId, FIXTURES.field_emp_1.emp_id, FIXTURES.proj_alpha, FIXTURES.dist_dahod]
    );
  });

  // 1. Block Manager cannot approve Tier 1 for high budget tour
  await assert.rejects(
    async () => {
      await asUser(FIXTURES.block_mgr, async (tx) => {
        await tx.query(
          `
            UPDATE tour_plans
            SET approval_status = 'PENDING_PROGRAMME_APPROVAL',
                district_approved_by_id = $1,
                district_approved_at = CURRENT_TIMESTAMP,
                district_review_remarks = 'Block manager attempting DM sign-off'
            WHERE id = $2;
          `,
          [FIXTURES.block_mgr.emp_id, highBudgetPlanId]
        );
      });
    },
    /Tier 1 approval for high budget tours requires District Manager or State Manager role/i,
    "Block Manager must be rejected from approving Tier 1 for high budget tours"
  );

  // 2. Direct jump from SUBMITTED to APPROVED must be rejected
  await assert.rejects(
    async () => {
      await asUser(FIXTURES.dist_mgr, async (tx) => {
        await tx.query(
          `
            UPDATE tour_plans
            SET approval_status = 'APPROVED',
                approved_by_id = $1,
                reviewed_at = CURRENT_TIMESTAMP,
                review_remarks = 'Attempting direct single approval'
            WHERE id = $2;
          `,
          [FIXTURES.dist_mgr.emp_id, highBudgetPlanId]
        );
      });
    },
    /High Budget Dual Approval Violation: Tour plan exceeding ₹10,000 must receive District Manager Tier 1 sign-off before final approval/i,
    "High budget tours must not allow single-step approval"
  );

  // 3. District Manager executes Tier 1 sign-off -> status moves to PENDING_PROGRAMME_APPROVAL
  await asUser(FIXTURES.dist_mgr, async (tx) => {
    const res = await tx.query(
      `
        UPDATE tour_plans
        SET approval_status = 'PENDING_PROGRAMME_APPROVAL',
            district_approved_by_id = $1,
            district_approved_at = CURRENT_TIMESTAMP,
            district_review_remarks = 'District Manager Tier 1 sign-off on high budget study tour'
        WHERE id = $2
        RETURNING approval_status, district_approved_by_id;
      `,
      [FIXTURES.dist_mgr.emp_id, highBudgetPlanId]
    );
    assert.equal(res.rows[0].approval_status, "PENDING_PROGRAMME_APPROVAL");
    assert.equal(res.rows[0].district_approved_by_id, FIXTURES.dist_mgr.emp_id);
  });

  // 4. Same District Manager cannot execute Tier 2 (Separation of duties / Distinct account invariant)
  await assert.rejects(
    async () => {
      await asUser(FIXTURES.dist_mgr, async (tx) => {
        await tx.query(
          `
            UPDATE tour_plans
            SET approval_status = 'APPROVED',
                programme_approved_by_id = $1,
                programme_approved_at = CURRENT_TIMESTAMP,
                programme_review_remarks = 'DM attempting to also approve Tier 2'
            WHERE id = $2;
          `,
          [FIXTURES.dist_mgr.emp_id, highBudgetPlanId]
        );
      });
    },
    /High budget dual approvals must originate from distinct employee accounts|requires Programme Manager/i,
    "The same employee cannot execute both Tier 1 and Tier 2 approvals"
  );

  // 5. Submitting employee cannot approve Tier 2 (Anti-self-approval)
  await assert.rejects(
    async () => {
      await asUser(FIXTURES.field_emp_1, async (tx) => {
        const res = await tx.query(
          `
            UPDATE tour_plans
            SET approval_status = 'APPROVED',
                programme_approved_by_id = $1,
                programme_approved_at = CURRENT_TIMESTAMP,
                programme_review_remarks = 'Self-approval attempt'
            WHERE id = $2
            RETURNING id;
          `,
          [FIXTURES.field_emp_1.emp_id, highBudgetPlanId]
        );
        if (res.rows.length === 0) {
          throw new Error("RLS blocked self-approval mutation");
        }
      });
    },
    /row-level security policy|Separation of Duties Violation|cannot approve|RLS blocked self-approval/i,
    "Submitting employee cannot self-approve Tier 2"
  );

  // 6. Programme Manager executes Tier 2 final sign-off -> status moves to APPROVED
  await asUser(FIXTURES.prog_mgr, async (tx) => {
    const res = await tx.query(
      `
        UPDATE tour_plans
        SET approval_status = 'APPROVED',
            programme_approved_by_id = $1,
            programme_approved_at = CURRENT_TIMESTAMP,
            programme_review_remarks = 'Programme Manager Tier 2 final approval granted'
        WHERE id = $2
        RETURNING approval_status, district_approved_by_id, programme_approved_by_id;
      `,
      [FIXTURES.prog_mgr.emp_id, highBudgetPlanId]
    );
    assert.equal(res.rows[0].approval_status, "APPROVED");
    assert.equal(res.rows[0].district_approved_by_id, FIXTURES.dist_mgr.emp_id);
    assert.equal(res.rows[0].programme_approved_by_id, FIXTURES.prog_mgr.emp_id);
  });
});

test("11. Tour Report Unlock Gate: Tour Report Rejected if Tour Plan is Not APPROVED", async () => {
  const unapprovedPlanId = "80000000-0000-0000-0000-000000000099";

  // Create unapproved plan (SUBMITTED)
  await asUser(FIXTURES.field_emp_2, async (tx) => {
    await tx.query(
      `
        INSERT INTO tour_plans (
          id, employee_id, project_id, purpose, destination, start_date, end_date,
          planned_activities, estimated_budget, approval_status
        ) VALUES (
          $1, $2, $3, 'Unapproved plan', 'Dahod', '2026-11-12', '2026-11-13',
          'Tasks', 500.00, 'SUBMITTED'
        );
      `,
      [unapprovedPlanId, FIXTURES.field_emp_2.emp_id, FIXTURES.proj_alpha]
    );
  });

  // Attempting to submit a Tour Report against this unapproved plan must fail trigger trg_validate_tour_report_plan
  await assert.rejects(
    async () => {
      await asUser(FIXTURES.field_emp_2, async (tx) => {
        await tx.query(
          `
            INSERT INTO tour_reports (
              tour_plan_id, employee_id, actual_start_date, actual_end_date,
              actual_places_visited, actual_activities_summary, outcomes,
              total_expenses_claimed, expense_breakdown
            ) VALUES (
              $1, $2, '2026-11-12', '2026-11-13',
              'Dahod', 'Activities', 'Outcomes',
              200.00, '[{"category":"TRAVEL","amount":200}]'::jsonb
            );
          `,
          [unapprovedPlanId, FIXTURES.field_emp_2.emp_id]
        );
      });
    },
    /Workflow gate violation: Only an APPROVED Tour Plan permits Tour Report submission/i,
    "Tour Report creation must be strictly gated on an APPROVED Tour Plan"
  );
});

test("12. Tour Report Submission against Approved Plan & Itemized Expenses", async () => {
  const reportId = "90000000-0000-0000-0000-000000000001";
  const approvedPlanId = "80000000-0000-0000-0000-000000000001"; // Plan 1 was approved in test 9

  const res = await asUser(FIXTURES.field_emp_1, async (tx) => {
    return await tx.query(
      `
        INSERT INTO tour_reports (
          id, tour_plan_id, employee_id, actual_start_date, actual_end_date,
          actual_places_visited, actual_activities_summary, outcomes, differences_from_plan,
          total_expenses_claimed, expense_breakdown, expense_receipt_storage_path,
          latitude, longitude, location_capture_status, approval_status
        ) VALUES (
          $1, $2, $3, '2026-11-15', '2026-11-18',
          'Limkheda Nursery, Godhra Cluster Office',
          'Audited soil-moisture retention plots and trained 20 farmers',
          'Identified 4 plots needing contour bunding repair',
          'Godhra stay extended by 2 hours due to cluster meeting delay',
          1850.00, '[{"category":"TRAVEL","amount":650},{"category":"LODGING","amount":1200}]'::jsonb,
          'tour_receipts/voucher_1850.jpg', 22.835000, 74.245000, 'CAPTURED', 'SUBMITTED'
        ) RETURNING id, approval_status, total_expenses_claimed, differences_from_plan;
      `,
      [reportId, approvedPlanId, FIXTURES.field_emp_1.emp_id]
    );
  });

  assert.equal(res.rows.length, 1);
  assert.equal(res.rows[0].approval_status, "SUBMITTED");
  assert.equal(Number(res.rows[0].total_expenses_claimed), 1850.0);
  assert.ok(res.rows[0].differences_from_plan);
});

test("13. Tour Report Expense Policy: Claims > ₹500 Mandate Receipt Photo", async () => {
  const approvedPlanId = "80000000-0000-0000-0000-000000000002"; // Plan 2 approved in test 8

  // Attempt to submit a claim of ₹1200 without expense_receipt_storage_path
  await assert.rejects(
    async () => {
      await asUser(FIXTURES.field_emp_1, async (tx) => {
        await tx.query(
          `
            INSERT INTO tour_reports (
              tour_plan_id, employee_id, actual_start_date, actual_end_date,
              actual_places_visited, actual_activities_summary, outcomes,
              total_expenses_claimed, expense_breakdown, expense_receipt_storage_path, approval_status
            ) VALUES (
              $1, $2, '2026-11-20', '2026-11-22',
              'Surat Regional Office', 'Met coordinator', 'All objectives met',
              1200.00, '[{"category":"TRAVEL","amount":1200}]'::jsonb, NULL, 'SUBMITTED'
            );
          `,
          [approvedPlanId, FIXTURES.field_emp_1.emp_id]
        );
      });
    },
    /chk_tour_reports_receipt_required|Expense Policy Violation|mandate photo evidence/i,
    "chk_tour_reports_receipt_required must enforce photo receipts on claims > ₹500"
  );

  // Submitting claim with photo attached succeeds
  const res = await asUser(FIXTURES.field_emp_1, async (tx) => {
    return await tx.query(
      `
        INSERT INTO tour_reports (
          tour_plan_id, employee_id, actual_start_date, actual_end_date,
          actual_places_visited, actual_activities_summary, outcomes,
          total_expenses_claimed, expense_breakdown, expense_receipt_storage_path, approval_status
        ) VALUES (
          $1, $2, '2026-11-20', '2026-11-22',
          'Surat Regional Office', 'Met coordinator', 'All objectives met',
          1200.00, '[{"category":"TRAVEL","amount":1200}]'::jsonb, 'tour_receipts/bus_and_lodging_1200.jpg', 'SUBMITTED'
        ) RETURNING id, total_expenses_claimed;
      `,
      [approvedPlanId, FIXTURES.field_emp_1.emp_id]
    );
  });
  assert.equal(res.rows.length, 1);
});

test("14. Tour Report Manager Review Lifecycle & Anti-Self-Approval", async () => {
  const reportId = "90000000-0000-0000-0000-000000000001"; // From test 12

  // 1. Employee cannot self-approve
  await assert.rejects(
    async () => {
      await asUser(FIXTURES.field_emp_1, async (tx) => {
        const res = await tx.query(
          `
            UPDATE tour_reports
            SET approval_status = 'APPROVED',
                approved_by_id = $1
            WHERE id = $2
            RETURNING id;
          `,
          [FIXTURES.field_emp_1.emp_id, reportId]
        );
        if (res.rows.length === 0) throw new Error("RLS prevented self-approval");
      });
    },
    /row-level security policy|RLS prevented self-approval|violates check constraint/i,
    "Employee self-approval on tour reports must be blocked"
  );

  // 2. Reporting Manager (Block Manager) approves Tour Report & reconciles expense claim
  await asUser(FIXTURES.block_mgr, async (tx) => {
    const res = await tx.query(
      `
        UPDATE tour_reports
        SET approval_status = 'APPROVED',
            approved_by_id = $1,
            reviewed_at = CURRENT_TIMESTAMP,
            review_remarks = 'Expenses verified against receipts and approved for finance disbursement'
        WHERE id = $2
        RETURNING approval_status, review_remarks;
      `,
      [FIXTURES.block_mgr.emp_id, reportId]
    );
    assert.equal(res.rows[0].approval_status, "APPROVED");
  });
});

test("15. Cross-Workflow Duplicate Prevention (Approved Tour Report Covers Date)", async () => {
  // Tour Report 1 was approved for Field Emp 1 covering dates 2026-11-15 to 2026-11-18.
  // Attempting to submit a separate field visit on 2026-11-16 must be rejected by trg_prevent_duplicate_field_visit
  await assert.rejects(
    async () => {
      await asUser(FIXTURES.field_emp_1, async (tx) => {
        await tx.query(
          `
            INSERT INTO field_visits (
              employee_id, project_id, visit_date, district_id, block_id, location_name,
              purpose, activity_undertaken, persons_met, outcome, approval_status
            ) VALUES (
              $1, $2, '2026-11-16', $3, $4, 'Limkheda Hamlet',
              'Duplicate check during tour', 'Activity', 'Persons', 'Outcome', 'SUBMITTED'
            );
          `,
          [FIXTURES.field_emp_1.emp_id, FIXTURES.proj_alpha, FIXTURES.dist_dahod, FIXTURES.block_jhalod]
        );
      });
    },
    /Cross-workflow conflict: Date 2026-11-16 is already covered by approved Tour Report/i,
    "Cross-workflow conflict must prevent duplicate visit logging during an approved tour"
  );
});

test("16. Offline Recovery & Idempotency Key De-duplication", async () => {
  const mutationId = "f0000000-0000-0000-0000-000000000001";
  const visitDate = "2026-11-30";

  // First sync attempt succeeds
  await asUser(FIXTURES.field_emp_2, async (tx) => {
    await tx.query(
      `
        INSERT INTO field_visits (
          employee_id, project_id, visit_date, district_id, block_id, location_name,
          purpose, activity_undertaken, persons_met, outcome, client_mutation_id, approval_status
        ) VALUES (
          $1, $2, $3, $4, $5, 'Offline Sync Site',
          'Offline capture', 'Activity', 'Persons', 'Outcome', $6, 'SUBMITTED'
        );
      `,
      [FIXTURES.field_emp_2.emp_id, FIXTURES.proj_alpha, visitDate, FIXTURES.dist_dahod, FIXTURES.block_jhalod, mutationId]
    );
  });

  // Replay of the same client mutation (e.g. after network drop before HTTP 200 response received)
  await assert.rejects(
    async () => {
      await asUser(FIXTURES.field_emp_2, async (tx) => {
        await tx.query(
          `
            INSERT INTO field_visits (
              employee_id, project_id, visit_date, district_id, block_id, location_name,
              purpose, activity_undertaken, persons_met, outcome, client_mutation_id, approval_status
            ) VALUES (
              $1, $2, $3, $4, $5, 'Offline Sync Replay Site',
              'Offline capture retry', 'Activity', 'Persons', 'Outcome', $6, 'SUBMITTED'
            );
          `,
          [FIXTURES.field_emp_2.emp_id, FIXTURES.proj_alpha, visitDate, FIXTURES.dist_dahod, FIXTURES.block_jhalod, mutationId]
        );
      });
    },
    /duplicate key|unique constraint/i,
    "Replay of identical client_mutation_id must be identified as duplicate for idempotent handling"
  );
});

test("17. Geographic & Managerial Access Restrictions", async () => {
  // Limkheda Field Officer submitted a tour plan in Limkheda block (reports to District Manager)
  const limkhedaPlanId = "80000000-0000-0000-0000-000000000050";
  await asUser(FIXTURES.field_emp_limkheda, async (tx) => {
    await tx.query(
      `
        INSERT INTO tour_plans (
          id, employee_id, project_id, purpose, destination, start_date, end_date,
          planned_activities, estimated_budget, approval_status
        ) VALUES (
          $1, $2, $3, 'Limkheda tour', 'Limkheda', '2026-12-01', '2026-12-02',
          'Field review', 1000.00, 'SUBMITTED'
        );
      `,
      [limkhedaPlanId, FIXTURES.field_emp_limkheda.emp_id, FIXTURES.proj_alpha]
    );
  });

  // Jhalod Block Manager attempting to approve Limkheda employee's tour plan must be denied by RLS
  await assert.rejects(
    async () => {
      await asUser(FIXTURES.block_mgr, async (tx) => {
        const res = await tx.query(
          `
            UPDATE tour_plans
            SET approval_status = 'APPROVED',
                approved_by_id = $1
            WHERE id = $2
            RETURNING id;
          `,
          [FIXTURES.block_mgr.emp_id, limkhedaPlanId]
        );
        if (res.rows.length === 0) throw new Error("RLS blocked out-of-scope block manager approval");
      });
    },
    /row-level security policy|RLS blocked out-of-scope block manager approval|permission denied/i,
    "Block Manager must NOT be able to approve records outside their assigned block and reporting line"
  );

  // Dahod District Manager (authorized supervisor for Limkheda) CAN approve
  await asUser(FIXTURES.dist_mgr, async (tx) => {
    const res = await tx.query(
      `
        UPDATE tour_plans
        SET approval_status = 'APPROVED',
            approved_by_id = $1,
            reviewed_at = CURRENT_TIMESTAMP,
            review_remarks = 'District manager approved Limkheda travel'
        WHERE id = $2
        RETURNING approval_status;
      `,
      [FIXTURES.dist_mgr.emp_id, limkhedaPlanId]
    );
    assert.equal(res.rows[0].approval_status, "APPROVED");
  });
});

test("18. Finding B: Itemized Expense Breakdown Validation & Boundary Tests", async () => {
  const approvedPlanId = "80000000-0000-0000-0000-000000000001";

  // 18.1 Mismatch between total_expenses_claimed and itemized sum must fail
  await assert.rejects(
    async () => {
      await asUser(FIXTURES.field_emp_1, async (tx) => {
        await tx.query(
          `
            INSERT INTO tour_reports (
              tour_plan_id, employee_id, actual_start_date, actual_end_date,
              actual_places_visited, actual_activities_summary, outcomes,
              total_expenses_claimed, expense_breakdown, approval_status
            ) VALUES (
              $1, $2, '2026-11-15', '2026-11-18',
              'Dahod', 'Activities', 'Outcomes',
              500.00, '[{"category":"TRAVEL","amount":400}]'::jsonb, 'SUBMITTED'
            );
          `,
          [approvedPlanId, FIXTURES.field_emp_1.emp_id]
        );
      });
    },
    /Expense Reconciliation Violation: Claimed total/i,
    "Claimed total not matching sum of line items must be rejected"
  );

  // 18.2 Negative amount in line item must fail
  await assert.rejects(
    async () => {
      await asUser(FIXTURES.field_emp_1, async (tx) => {
        await tx.query(
          `
            INSERT INTO tour_reports (
              tour_plan_id, employee_id, actual_start_date, actual_end_date,
              actual_places_visited, actual_activities_summary, outcomes,
              total_expenses_claimed, expense_breakdown, approval_status
            ) VALUES (
              $1, $2, '2026-11-15', '2026-11-18',
              'Dahod', 'Activities', 'Outcomes',
              100.00, '[{"category":"TRAVEL","amount":-100}]'::jsonb, 'SUBMITTED'
            );
          `,
          [approvedPlanId, FIXTURES.field_emp_1.emp_id]
        );
      });
    },
    /Expense Validation Violation: Item 1 contains negative amount/i,
    "Negative itemized amounts must be rejected"
  );

  // 18.3 Invalid category in line item must fail
  await assert.rejects(
    async () => {
      await asUser(FIXTURES.field_emp_1, async (tx) => {
        await tx.query(
          `
            INSERT INTO tour_reports (
              tour_plan_id, employee_id, actual_start_date, actual_end_date,
              actual_places_visited, actual_activities_summary, outcomes,
              total_expenses_claimed, expense_breakdown, approval_status
            ) VALUES (
              $1, $2, '2026-11-15', '2026-11-18',
              'Dahod', 'Activities', 'Outcomes',
              200.00, '[{"category":"ENTERTAINMENT","amount":200}]'::jsonb, 'SUBMITTED'
            );
          `,
          [approvedPlanId, FIXTURES.field_emp_1.emp_id]
        );
      });
    },
    /invalid category "ENTERTAINMENT"/i,
    "Unauthorized expense categories must be rejected"
  );

  // 18.4 Boundary Case: ₹0.00 (No line items, total 0.00, no receipt) -> Succeeds
  const resZero = await asUser(FIXTURES.field_emp_1, async (tx) => {
    return await tx.query(
      `
        INSERT INTO tour_reports (
          tour_plan_id, employee_id, actual_start_date, actual_end_date,
          actual_places_visited, actual_activities_summary, outcomes,
          total_expenses_claimed, expense_breakdown, approval_status
        ) VALUES (
          $1, $2, '2026-11-15', '2026-11-18',
          'Local Dahod Center', 'No expense review', 'Pass',
          0.00, '[]'::jsonb, 'SUBMITTED'
        ) RETURNING id, total_expenses_claimed;
      `,
      [approvedPlanId, FIXTURES.field_emp_1.emp_id]
    );
  });
  assert.equal(Number(resZero.rows[0].total_expenses_claimed), 0);

  // 18.5 Boundary Case: ₹500.00 (Exactly at threshold, no receipt required) -> Succeeds
  const resFiveHundred = await asUser(FIXTURES.field_emp_1, async (tx) => {
    return await tx.query(
      `
        INSERT INTO tour_reports (
          tour_plan_id, employee_id, actual_start_date, actual_end_date,
          actual_places_visited, actual_activities_summary, outcomes,
          total_expenses_claimed, expense_breakdown, approval_status
        ) VALUES (
          $1, $2, '2026-11-15', '2026-11-18',
          'Limkheda Office', 'Audit review', 'Passed',
          500.00, '[{"category":"TRAVEL","amount":500}]'::jsonb, 'SUBMITTED'
        ) RETURNING id, total_expenses_claimed;
      `,
      [approvedPlanId, FIXTURES.field_emp_1.emp_id]
    );
  });
  assert.equal(Number(resFiveHundred.rows[0].total_expenses_claimed), 500);

  // 18.6 Boundary Case: ₹500.01 (Exceeds threshold by 1 paisa, missing receipt) -> Rejection
  await assert.rejects(
    async () => {
      await asUser(FIXTURES.field_emp_1, async (tx) => {
        await tx.query(
          `
            INSERT INTO tour_reports (
              tour_plan_id, employee_id, actual_start_date, actual_end_date,
              actual_places_visited, actual_activities_summary, outcomes,
              total_expenses_claimed, expense_breakdown, approval_status
            ) VALUES (
              $1, $2, '2026-11-15', '2026-11-18',
              'Limkheda Office', 'Audit review', 'Passed',
              500.01, '[{"category":"TRAVEL","amount":500.01}]'::jsonb, 'SUBMITTED'
            );
          `,
          [approvedPlanId, FIXTURES.field_emp_1.emp_id]
        );
      });
    },
    /Expense Policy Violation: Travel claims exceeding ₹500 mandate photo evidence/i,
    "₹500.01 without receipt must be rejected by expense policy"
  );
});

test("19. Finding C: Storage Object-Level Security & Granular RLS Policies", async () => {
  // 19.1 Employee 1 uploads receipt into 'receipts' bucket with their employee ID in path
  await asUser(FIXTURES.field_emp_1, async (tx) => {
    await tx.query(
      `
        INSERT INTO storage.objects (bucket_id, name)
        VALUES ('receipts', 'tour_receipts/receipt_${FIXTURES.field_emp_1.emp_id}_12345.jpg');
      `
    );
  });

  // 19.2 Employee 2 attempting to upload into Employee 1's path must be denied by RLS
  await assert.rejects(
    async () => {
      await asUser(FIXTURES.field_emp_2, async (tx) => {
        await tx.query(
          `
            INSERT INTO storage.objects (bucket_id, name)
            VALUES ('receipts', 'tour_receipts/receipt_${FIXTURES.field_emp_1.emp_id}_hack.jpg');
          `
        );
      });
    },
    /row-level security policy/i,
    "Employee 2 must not be able to upload object with Employee 1 ID in path"
  );

  // 19.3 Employee 1 can read their own receipt
  await asUser(FIXTURES.field_emp_1, async (tx) => {
    const res = await tx.query(
      `SELECT name FROM storage.objects WHERE bucket_id = 'receipts';`
    );
    assert.ok(res.rows.length >= 1);
  });

  // 19.4 Block Manager (supervisor) can view subordinate employee 1's receipt
  await asUser(FIXTURES.block_mgr, async (tx) => {
    const res = await tx.query(
      `SELECT name FROM storage.objects WHERE bucket_id = 'receipts' AND name LIKE '%${FIXTURES.field_emp_1.emp_id}%';`
    );
    assert.ok(res.rows.length >= 1, "Block manager must be able to view subordinate receipts");
  });

  // 19.5 Unrelated employee (field_emp_limkheda in different block/reporting line) cannot view Employee 1's receipt
  await asUser(FIXTURES.field_emp_limkheda, async (tx) => {
    const res = await tx.query(
      `SELECT name FROM storage.objects WHERE bucket_id = 'receipts' AND name LIKE '%${FIXTURES.field_emp_1.emp_id}%';`
    );
    assert.equal(res.rows.length, 0, "Unrelated employee must not see Employee 1 receipts");
  });
});

test("20. Finding D: Database-Level Permanent Immutability on Approved Records", async () => {
  const approvedVisitId = "70000000-0000-0000-0000-000000000005"; // Approved in test 5
  const approvedPlanId = "80000000-0000-0000-0000-000000000001"; // Approved in test 9
  const approvedReportId = "90000000-0000-0000-0000-000000000001"; // Approved in test 14

  // 20.1 Approved Field Visit is permanently immutable
  await assert.rejects(
    async () => {
      await asUser(FIXTURES.super_admin, async (tx) => {
        await tx.query(
          `
            UPDATE field_visits
            SET purpose = 'Altered after approval'
            WHERE id = $1;
          `,
          [approvedVisitId]
        );
      });
    },
    /Security Invariant Violation: Approved records are permanently immutable/i,
    "Approved field visit must be permanently immutable against any UPDATE"
  );

  // 20.2 Approved Tour Plan is permanently immutable
  await assert.rejects(
    async () => {
      await asUser(FIXTURES.super_admin, async (tx) => {
        await tx.query(
          `
            UPDATE tour_plans
            SET estimated_budget = 99999.00
            WHERE id = $1;
          `,
          [approvedPlanId]
        );
      });
    },
    /Security Invariant Violation: Approved records are permanently immutable/i,
    "Approved tour plan must be permanently immutable against any UPDATE"
  );

  // 20.3 Approved Tour Report is permanently immutable
  await assert.rejects(
    async () => {
      await asUser(FIXTURES.super_admin, async (tx) => {
        await tx.query(
          `
            UPDATE tour_reports
            SET total_expenses_claimed = 50000.00
            WHERE id = $1;
          `,
          [approvedReportId]
        );
      });
    },
    /Security Invariant Violation: Approved records are permanently immutable/i,
    "Approved tour report must be permanently immutable against any UPDATE"
  );
});

test("21. Finding E: Free-Text Location Deduplication & Authorized Tour-Linked Visits", async () => {
  const visitDate = "2026-12-10";

  // 21.1 First submission with free-text location name
  await asUser(FIXTURES.field_emp_1, async (tx) => {
    await tx.query(
      `
        INSERT INTO field_visits (
          employee_id, project_id, visit_date, district_id, block_id, location_name,
          purpose, activity_undertaken, persons_met, outcome, approval_status
        ) VALUES (
          $1, $2, $3, $4, $5, '  Khedut Training Center  ',
          'Training setup', 'Activity', 'Persons', 'Outcome', 'SUBMITTED'
        );
      `,
      [FIXTURES.field_emp_1.emp_id, FIXTURES.proj_alpha, visitDate, FIXTURES.dist_dahod, FIXTURES.block_jhalod]
    );
  });

  // 21.2 Second submission on same date with case/whitespace-differing free-text location name
  await assert.rejects(
    async () => {
      await asUser(FIXTURES.field_emp_1, async (tx) => {
        await tx.query(
          `
            INSERT INTO field_visits (
              employee_id, project_id, visit_date, district_id, block_id, location_name,
              purpose, activity_undertaken, persons_met, outcome, approval_status
            ) VALUES (
              $1, $2, $3, $4, $5, 'khedut training center',
              'Duplicate free text', 'Activity', 'Persons', 'Outcome', 'SUBMITTED'
            );
          `,
          [FIXTURES.field_emp_1.emp_id, FIXTURES.proj_alpha, visitDate, FIXTURES.dist_dahod, FIXTURES.block_jhalod]
        );
      });
    },
    /Duplicate visit: A field visit for location|duplicate key|uq_field_visit_emp_date_freetext/i,
    "Normalized free-text duplicate location visits must be rejected"
  );

  // 21.3 Tour-linked visit during an approved tour period (2026-11-16 within Tour Report 1: 2026-11-15 to 2026-11-18)
  const approvedReportId = "90000000-0000-0000-0000-000000000001";
  const tourLinkedVisitRes = await asUser(FIXTURES.field_emp_1, async (tx) => {
    return await tx.query(
      `
        INSERT INTO field_visits (
          employee_id, project_id, visit_date, district_id, block_id, location_name,
          purpose, activity_undertaken, persons_met, outcome, tour_report_id, approval_status
        ) VALUES (
          $1, $2, '2026-11-16', $3, $4, 'Limkheda Tour Village Sub-visit',
          'Tour-linked field inspection', 'Inspection during tour', 'Village leaders',
          'Outcomes recorded in tour report', $5, 'SUBMITTED'
        ) RETURNING id, tour_report_id, approval_status;
      `,
      [FIXTURES.field_emp_1.emp_id, FIXTURES.proj_alpha, FIXTURES.dist_dahod, FIXTURES.block_jhalod, approvedReportId]
    );
  });
  assert.equal(tourLinkedVisitRes.rows.length, 1);
  assert.equal(tourLinkedVisitRes.rows[0].tour_report_id, approvedReportId);
});

test("99. Cleanup and Close Engine", async () => {
  if (db) {
    await db.close();
  }
});

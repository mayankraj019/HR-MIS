/**
 * BAIF HR MIS - Phase 11: Programme Linkage, Community Institutions & Beneficiary Mapping
 * Comprehensive Integration & Security Test Suite
 *
 * Verifies against an authentic in-process PostgreSQL 16+ engine via @electric-sql/pglite:
 * 1. Sequential migration execution across all 18 migrations
 * 2. Multi-project mapping per employee & unique constraint deduplication
 * 3. Multi-geographic boundary mapping (district/block) & deduplication
 * 4. Community institution registration (SHG, FPO, VO) & registration_code deduplication
 * 5. Rural beneficiary registration conforming strictly to data protection (no sensitive PII)
 * 6. Activity-to-beneficiary linkages (Field Visits, DAR daily activities, Trainings)
 * 7. Polymorphic activity parent constraint validation
 * 8. Duplicate activity linkage rejection via partial unique indexes
 * 9. Cross-project and cross-geographic Row Level Security (RLS) enforcement
 * 10. Audit logging trigger coverage on beneficiaries and linkages
 * 11. Accurate reporting aggregations without double-counting cartesian joins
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
  // Field Officer (Jhalod, SSP 2.0)
  field_officer_1: {
    user_id: "10000000-0000-0000-0000-000000000005",
    emp_id: "20000000-0000-0000-0000-000000000005",
    code: "BAIF-FO-001",
    role: "EMPLOYEE",
    email: "fo1@baif.test",
  },
  // Peer Field Officer (Surat, Watershed)
  peer_officer_surat: {
    user_id: "10000000-0000-0000-0000-000000000006",
    emp_id: "20000000-0000-0000-0000-000000000006",
    code: "BAIF-FO-002",
    role: "EMPLOYEE",
    email: "fo2@baif.test",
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

test("0. Engine Bootstrap & All 18 Migrations Execution", async () => {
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

  // 2. Apply all 18 migrations in sequence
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
  ];

  for (const file of migrationFiles) {
    const fullPath = path.resolve(process.cwd(), "supabase/migrations", file);
    let sql = fs.readFileSync(fullPath, "utf8");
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
  `);

  // Verify tables deployed
  const result = await db.query(`
    SELECT table_name FROM information_schema.tables 
    WHERE table_schema = 'public' 
      AND table_name IN ('beneficiaries', 'activity_beneficiary_linkages', 'community_institutions');
  `);
  assert.equal(result.rows.length, 3, "All Phase 11 linkage tables must be deployed");
});

test("1. Seed Geographic Hierarchy, Projects & User Accounts", async () => {
  // Districts
  await db.query(`
    INSERT INTO geographic_districts (id, state_name, district_name, district_code)
    VALUES
      ('${FIXTURES.dist_dahod}', 'Gujarat', 'Dahod', 'GJ-DAH'),
      ('${FIXTURES.dist_surat}', 'Gujarat', 'Surat', 'GJ-SUR')
    ON CONFLICT (district_code) DO NOTHING;
  `);

  // Blocks
  await db.query(`
    INSERT INTO geographic_blocks (id, district_id, block_name, block_code)
    VALUES
      ('${FIXTURES.block_jhalod}', '${FIXTURES.dist_dahod}', 'Jhalod', 'GJ-DAH-JHA'),
      ('${FIXTURES.block_garbada}', '${FIXTURES.dist_dahod}', 'Garbada', 'GJ-DAH-GAR'),
      ('${FIXTURES.block_bardoli}', '${FIXTURES.dist_surat}', 'Bardoli', 'GJ-SUR-BAR')
    ON CONFLICT (block_code) DO NOTHING;
  `);

  // Village
  await db.query(`
    INSERT INTO geographic_villages (id, block_id, village_name, census_code, latitude, longitude)
    VALUES
      ('${FIXTURES.village_limdi}', '${FIXTURES.block_jhalod}', 'Limdi', '519830', 22.8876, 74.2891)
    ON CONFLICT (census_code) DO NOTHING;
  `);

  // Projects
  await db.query(`
    INSERT INTO projects (id, project_code, project_name, donor_agency, start_date, end_date, status)
    VALUES
      ('${FIXTURES.proj_ssp}', 'SSP-2.0', 'Swayamshree Project 2.0', 'BAIF Livelihoods', '2024-04-01', '2027-03-31', 'ACTIVE'),
      ('${FIXTURES.proj_watershed}', 'WTR-DEV', 'Tribal Watershed Development', 'NABARD', '2024-01-01', '2026-12-31', 'ACTIVE')
    ON CONFLICT (project_code) DO NOTHING;
  `);

  // Users & Employees
  const users = [
    FIXTURES.super_admin,
    FIXTURES.prog_mgr,
    FIXTURES.dist_mgr_dahod,
    FIXTURES.block_mgr_jhalod,
    FIXTURES.field_officer_1,
    FIXTURES.peer_officer_surat,
  ];

  for (const u of users) {
    await db.query(`
      INSERT INTO auth.users (id, email)
      VALUES ('${u.user_id}', '${u.email}')
      ON CONFLICT (id) DO NOTHING;
    `);

    await db.query(`
      INSERT INTO employees (
        id, user_id, employee_code, full_name, official_email,
        phone_number, designation, primary_role, is_active, home_district_id
      ) VALUES (
        '${u.emp_id}', '${u.user_id}', '${u.code}', '${u.code} User',
        '${u.email}', '+919876543210', '${u.role}', '${u.role}', true, '${FIXTURES.dist_dahod}'
      ) ON CONFLICT (employee_code) DO NOTHING;
    `);
  }
});

test("2. Multi-Project Mapping & Unique Constraint Deduplication", async () => {
  // Map Field Officer 1 to primary project (SSP 2.0)
  await db.query(`
    INSERT INTO employee_project_mappings (employee_id, project_id, role_in_project)
    VALUES ('${FIXTURES.field_officer_1.emp_id}', '${FIXTURES.proj_ssp}', 'FIELD_STAFF');
  `);

  // Associate Field Officer 1 with second approved project (Watershed) -> succeeds
  await db.query(`
    INSERT INTO employee_project_mappings (employee_id, project_id, role_in_project)
    VALUES ('${FIXTURES.field_officer_1.emp_id}', '${FIXTURES.proj_watershed}', 'FIELD_STAFF');
  `);

  const mappings = await db.query(`
    SELECT * FROM employee_project_mappings 
    WHERE employee_id = '${FIXTURES.field_officer_1.emp_id}';
  `);
  assert.equal(mappings.rows.length, 2, "Field Officer 1 must have 2 project associations");

  // Attempt duplicate mapping to SSP 2.0 -> must be rejected by unique constraint
  await assert.rejects(
    async () => {
      await db.query(`
        INSERT INTO employee_project_mappings (employee_id, project_id, role_in_project)
        VALUES ('${FIXTURES.field_officer_1.emp_id}', '${FIXTURES.proj_ssp}', 'FIELD_STAFF');
      `);
    },
    /unique/i,
    "Duplicate employee project mapping must be rejected"
  );

  // Map Programme Manager to SSP 2.0
  await db.query(`
    INSERT INTO employee_project_mappings (employee_id, project_id, role_in_project)
    VALUES ('${FIXTURES.prog_mgr.emp_id}', '${FIXTURES.proj_ssp}', 'PROGRAMME_MANAGER');
  `);
});

test("3. Multi-Geographic Boundary Mapping & Deduplication", async () => {
  // Map Field Officer 1 to Dahod / Jhalod block
  await db.query(`
    INSERT INTO employee_geography_mappings (employee_id, district_id, block_id)
    VALUES ('${FIXTURES.field_officer_1.emp_id}', '${FIXTURES.dist_dahod}', '${FIXTURES.block_jhalod}');
  `);

  // Map Field Officer 1 to second block (Garbada) in same district
  await db.query(`
    INSERT INTO employee_geography_mappings (employee_id, district_id, block_id)
    VALUES ('${FIXTURES.field_officer_1.emp_id}', '${FIXTURES.dist_dahod}', '${FIXTURES.block_garbada}');
  `);

  const geoMaps = await db.query(`
    SELECT * FROM employee_geography_mappings 
    WHERE employee_id = '${FIXTURES.field_officer_1.emp_id}';
  `);
  assert.equal(geoMaps.rows.length, 2, "Field Officer 1 must be mapped to 2 blocks");

  // Duplicate mapping to Dahod / Jhalod must be rejected
  await assert.rejects(
    async () => {
      await db.query(`
        INSERT INTO employee_geography_mappings (employee_id, district_id, block_id)
        VALUES ('${FIXTURES.field_officer_1.emp_id}', '${FIXTURES.dist_dahod}', '${FIXTURES.block_jhalod}');
      `);
    },
    /unique/i,
    "Duplicate employee geography mapping must be rejected"
  );

  // Map District Manager to Dahod district
  await db.query(`
    INSERT INTO employee_geography_mappings (employee_id, district_id, block_id)
    VALUES ('${FIXTURES.dist_mgr_dahod.emp_id}', '${FIXTURES.dist_dahod}', null);
  `);

  // Map Block Manager to Jhalod block
  await db.query(`
    INSERT INTO employee_geography_mappings (employee_id, district_id, block_id)
    VALUES ('${FIXTURES.block_mgr_jhalod.emp_id}', '${FIXTURES.dist_dahod}', '${FIXTURES.block_jhalod}');
  `);
});

test("4. Community Institution Registration (SHG, FPO, VO) & Unique Code Enforcement", async () => {
  // Register Saraswati Mahila SHG
  const shgId = "30000000-0000-0000-0000-000000000001";
  await db.query(`
    INSERT INTO community_institutions (
      id, project_id, district_id, block_id, village_id, institution_type,
      institution_name, registration_code, total_members, is_active
    ) VALUES (
      '${shgId}', '${FIXTURES.proj_ssp}', '${FIXTURES.dist_dahod}',
      '${FIXTURES.block_jhalod}', '${FIXTURES.village_limdi}', 'SHG',
      'Saraswati Mahila Swayam Sahayata Samuh', 'SHG-GJ-DAH-001', 12, true
    );
  `);

  // Register Dahod Tribal FPO
  const fpoId = "30000000-0000-0000-0000-000000000002";
  await db.query(`
    INSERT INTO community_institutions (
      id, project_id, district_id, block_id, village_id, institution_type,
      institution_name, registration_code, total_members, is_active
    ) VALUES (
      '${fpoId}', '${FIXTURES.proj_ssp}', '${FIXTURES.dist_dahod}',
      '${FIXTURES.block_jhalod}', null, 'FPO',
      'Dahod Tribal Organic FPO Ltd.', 'FPO-GJ-DAH-001', 250, true
    );
  `);

  // Duplicate registration code rejection
  await assert.rejects(
    async () => {
      await db.query(`
        INSERT INTO community_institutions (
          project_id, district_id, block_id, institution_type,
          institution_name, registration_code
        ) VALUES (
          '${FIXTURES.proj_ssp}', '${FIXTURES.dist_dahod}', '${FIXTURES.block_jhalod}',
          'SHG', 'Duplicate SHG Attempt', 'SHG-GJ-DAH-001'
        );
      `);
    },
    /unique/i,
    "Duplicate institution registration_code must be rejected"
  );
});

test("5. Beneficiary Registration & Non-Sensitive Rural Data Protection", async () => {
  const ben1Id = "40000000-0000-0000-0000-000000000001";
  const shgId = "30000000-0000-0000-0000-000000000001";

  // Register Geetaben Vasava (SHG member, Women Empowerment)
  await db.query(`
    INSERT INTO beneficiaries (
      id, beneficiary_code, full_name, project_id, district_id, block_id,
      village_id, community_institution_id, contact_phone, gender, category, is_active
    ) VALUES (
      '${ben1Id}', 'BEN-GJ-DAH-001', 'Geetaben Ramesh Vasava',
      '${FIXTURES.proj_ssp}', '${FIXTURES.dist_dahod}', '${FIXTURES.block_jhalod}',
      '${FIXTURES.village_limdi}', '${shgId}', '+919876543210', 'FEMALE',
      'WOMEN_EMPOWERMENT', true
    );
  `);

  // Verify non-sensitive attributes stored
  const res = await db.query(`SELECT * FROM beneficiaries WHERE id = '${ben1Id}';`);
  assert.equal(res.rows[0].full_name, "Geetaben Ramesh Vasava");
  assert.equal(res.rows[0].category, "WOMEN_EMPOWERMENT");
  assert.equal(res.rows[0].gender, "FEMALE");

  // Verify sensitive columns DO NOT exist on beneficiaries table
  const colCheck = await db.query(`
    SELECT column_name FROM information_schema.columns 
    WHERE table_name = 'beneficiaries'
      AND column_name IN ('aadhaar', 'pan_number', 'bank_account', 'religion', 'caste', 'medical_history');
  `);
  assert.equal(colCheck.rows.length, 0, "Sensitive personal data columns must NOT exist on beneficiaries");

  // Duplicate beneficiary_code must be rejected
  await assert.rejects(
    async () => {
      await db.query(`
        INSERT INTO beneficiaries (
          beneficiary_code, full_name, project_id, district_id, block_id, category
        ) VALUES (
          'BEN-GJ-DAH-001', 'Duplicate Code Attempt',
          '${FIXTURES.proj_ssp}', '${FIXTURES.dist_dahod}', '${FIXTURES.block_jhalod}',
          'LIVELIHOODS'
        );
      `);
    },
    /unique/i,
    "Duplicate beneficiary_code must be rejected"
  );

  // Check constraint on category
  await assert.rejects(
    async () => {
      await db.query(`
        INSERT INTO beneficiaries (
          beneficiary_code, full_name, project_id, district_id, block_id, category
        ) VALUES (
          'BEN-INVALID-001', 'Invalid Category',
          '${FIXTURES.proj_ssp}', '${FIXTURES.dist_dahod}', '${FIXTURES.block_jhalod}',
          'INVALID_CATEGORY'
        );
      `);
    },
    /check constraint/i,
    "Invalid category must violate check constraint"
  );
});

test("6. Activity-to-Beneficiary Linkages & Polymorphic Constraint Check", async () => {
  const ben1Id = "40000000-0000-0000-0000-000000000001";
  const fvId = "50000000-0000-0000-0000-000000000001";
  const darId = "50000000-0000-0000-0000-000000000002";

  // 1. Create a Field Visit row
  await db.query(`
    INSERT INTO field_visits (
      id, employee_id, project_id, visit_date, district_id, block_id,
      purpose, activity_undertaken, outcome,
      persons_met, latitude, longitude
    ) VALUES (
      '${fvId}', '${FIXTURES.field_officer_1.emp_id}', '${FIXTURES.proj_ssp}',
      '2026-11-08', '${FIXTURES.dist_dahod}', '${FIXTURES.block_jhalod}',
      'SHG Livelihoods Monitoring', 'Vermi-composting verification',
      'Satisfactory progress', 'SHG Leaders', 22.8876, 74.2891
    );
  `);

  // 2. Link Beneficiary to Field Visit
  await db.query(`
    INSERT INTO activity_beneficiary_linkages (
      activity_type, field_visit_id, beneficiary_id,
      engagement_type, notes, recorded_by_id
    ) VALUES (
      'FIELD_VISIT', '${fvId}', '${ben1Id}',
      'DIRECT_INTERACTION', 'Inspected kitchen garden setup',
      '${FIXTURES.field_officer_1.emp_id}'
    );
  `);

  // 3. Create a Daily Activity (DAR) row
  await db.query(`
    INSERT INTO daily_activities (
      id, employee_id, project_id, activity_date, activity_type,
      duration_hours, location_description, quantifiable_output
    ) VALUES (
      '${darId}', '${FIXTURES.field_officer_1.emp_id}', '${FIXTURES.proj_ssp}',
      '2026-11-08', 'FIELD_DEMONSTRATION', 4, 'Limdi Village',
      'Demonstrated bio-fertilizer'
    );
  `);

  // 4. Link Beneficiary to Daily Activity
  await db.query(`
    INSERT INTO activity_beneficiary_linkages (
      activity_type, daily_activity_id, beneficiary_id,
      engagement_type, notes, recorded_by_id
    ) VALUES (
      'DAILY_ACTIVITY', '${darId}', '${ben1Id}',
      'FARM_INPUT_DISTRIBUTION', 'Provided organic manure samples',
      '${FIXTURES.field_officer_1.emp_id}'
    );
  `);

  // 5. Test Polymorphic Constraint: FIELD_VISIT without field_visit_id must fail
  await assert.rejects(
    async () => {
      await db.query(`
        INSERT INTO activity_beneficiary_linkages (
          activity_type, field_visit_id, beneficiary_id, recorded_by_id
        ) VALUES (
          'FIELD_VISIT', null, '${ben1Id}', '${FIXTURES.field_officer_1.emp_id}'
        );
      `);
    },
    /check constraint/i,
    "chk_activity_parent_link must reject FIELD_VISIT with null field_visit_id"
  );
});

test("7. Duplicate Activity Linkage Prevention (Partial Unique Indexes)", async () => {
  const ben1Id = "40000000-0000-0000-0000-000000000001";
  const fvId = "50000000-0000-0000-0000-000000000001";
  const darId = "50000000-0000-0000-0000-000000000002";

  // Attempt to link same beneficiary again to same Field Visit
  await assert.rejects(
    async () => {
      await db.query(`
        INSERT INTO activity_beneficiary_linkages (
          activity_type, field_visit_id, beneficiary_id,
          engagement_type, recorded_by_id
        ) VALUES (
          'FIELD_VISIT', '${fvId}', '${ben1Id}',
          'SHG_MEETING', '${FIXTURES.field_officer_1.emp_id}'
        );
      `);
    },
    /unique/i,
    "uq_link_field_visit_beneficiary must prevent duplicate linkage"
  );

  // Attempt to link same beneficiary again to same Daily Activity
  await assert.rejects(
    async () => {
      await db.query(`
        INSERT INTO activity_beneficiary_linkages (
          activity_type, daily_activity_id, beneficiary_id,
          engagement_type, recorded_by_id
        ) VALUES (
          'DAILY_ACTIVITY', '${darId}', '${ben1Id}',
          'ADVISORY_SUPPORT', '${FIXTURES.field_officer_1.emp_id}'
        );
      `);
    },
    /unique/i,
    "uq_link_daily_activity_beneficiary must prevent duplicate linkage"
  );
});

test("8. RLS Scoping: Programme Manager Cross-Project Access Enforcement", async () => {
  // Programme Manager (assigned to proj_ssp) should see beneficiaries in proj_ssp
  await asUser(FIXTURES.prog_mgr, async (tx) => {
    const res = await tx.query(`
      SELECT * FROM public.beneficiaries 
      WHERE project_id = '${FIXTURES.proj_ssp}';
    `);
    assert.ok(res.rows.length >= 1, "Programme Manager must see beneficiaries in assigned project");
  });

  // Programme Manager should NOT see beneficiaries in unassigned proj_watershed
  // Insert a beneficiary in proj_watershed (by super_admin)
  const watershedBenId = "40000000-0000-0000-0000-000000000099";
  await db.query(`
    INSERT INTO beneficiaries (
      id, beneficiary_code, full_name, project_id, district_id, block_id, category
    ) VALUES (
      '${watershedBenId}', 'BEN-WTR-SUR-001', 'Surat Farmer',
      '${FIXTURES.proj_watershed}', '${FIXTURES.dist_surat}', '${FIXTURES.block_bardoli}',
      'AGRICULTURE'
    );
  `);

  // As Programme Manager (scoped to proj_ssp only), query all beneficiaries
  await asUser(FIXTURES.prog_mgr, async (tx) => {
    const res = await tx.query(`
      SELECT * FROM public.beneficiaries 
      WHERE id = '${watershedBenId}';
    `);
    assert.equal(res.rows.length, 0, "Programme Manager must NOT see beneficiaries from unassigned project");
  });
});

test("9. RLS Scoping: District Manager Geographic Isolation", async () => {
  // District Manager Dahod should see beneficiaries in Dahod
  await asUser(FIXTURES.dist_mgr_dahod, async (tx) => {
    const res = await tx.query(`
      SELECT * FROM public.beneficiaries 
      WHERE district_id = '${FIXTURES.dist_dahod}';
    `);
    assert.ok(res.rows.length >= 1, "District Manager must see beneficiaries in Dahod district");
  });

  // District Manager Dahod attempting to insert a community institution in Surat district must be rejected
  await asUser(FIXTURES.dist_mgr_dahod, async (tx) => {
    await assert.rejects(
      async () => {
        await tx.query(`
          INSERT INTO community_institutions (
            project_id, district_id, block_id, institution_type,
            institution_name, registration_code
          ) VALUES (
            '${FIXTURES.proj_watershed}', '${FIXTURES.dist_surat}', '${FIXTURES.block_bardoli}',
            'SHG', 'Unauthorized Surat SHG', 'SHG-SUR-UNAUTH-001'
          );
        `);
      },
      /violates row-level security policy|permission denied/i,
      "District Manager Dahod must be blocked by RLS from registering institutions in Surat"
    );
  });
});

test("10. RLS Scoping: Ordinary Employee Permissions & Deletion Prevention", async () => {
  const ben1Id = "40000000-0000-0000-0000-000000000001";

  // Ordinary Employee (Field Officer 1) attempting to delete beneficiary must be rejected by RLS
  await asUser(FIXTURES.field_officer_1, async (tx) => {
    const deleteRes = await tx.query(`
      DELETE FROM public.beneficiaries WHERE id = '${ben1Id}';
    `);
    assert.equal(deleteRes.rowCount, 0, "Ordinary employee DELETE must match 0 rows under delete RLS policy");
  });

  // Confirm row still exists
  const check = await db.query(`SELECT id FROM public.beneficiaries WHERE id = '${ben1Id}';`);
  assert.equal(check.rows.length, 1, "Beneficiary must remain intact after unauthorized employee delete attempt");
});

test("11. Audit Trail Immutability & Triggers on Beneficiaries and Linkages", async () => {
  const ben1Id = "40000000-0000-0000-0000-000000000001";

  // Update beneficiary phone
  await db.query(`
    UPDATE beneficiaries 
    SET contact_phone = '+919988776655'
    WHERE id = '${ben1Id}';
  `);

  // Check audit log recorded the update
  const auditLogs = await db.query(`
    SELECT * FROM system_activity_logs 
    WHERE table_name = 'beneficiaries'
      AND record_id = '${ben1Id}'
      AND action = 'UPDATE';
  `);
  assert.ok(auditLogs.rows.length >= 1, "Audit log trigger must record beneficiary UPDATE");

  // Check activity linkage audit log recorded the insertions
  const linkLogs = await db.query(`
    SELECT * FROM system_activity_logs 
    WHERE table_name = 'activity_beneficiary_linkages'
      AND action = 'INSERT';
  `);
  assert.ok(linkLogs.rows.length >= 2, "Audit log trigger must record linkage INSERTs");
});

test("12. Programme Linkage Aggregation & Reporting Accuracy", async () => {
  // Query aggregations for SSP 2.0 without joins that multiply rows
  const staffRes = await db.query(`
    SELECT count(*)::int as count FROM employee_project_mappings 
    WHERE project_id = '${FIXTURES.proj_ssp}';
  `);
  assert.equal(staffRes.rows[0].count, 2, "SSP 2.0 must have exactly 2 staff mapped");

  const instRes = await db.query(`
    SELECT count(*)::int as total,
           count(*) FILTER (WHERE institution_type = 'SHG')::int as shg_count,
           count(*) FILTER (WHERE institution_type = 'FPO')::int as fpo_count
    FROM community_institutions 
    WHERE project_id = '${FIXTURES.proj_ssp}';
  `);
  assert.equal(instRes.rows[0].total, 2, "SSP 2.0 must have exactly 2 institutions");
  assert.equal(instRes.rows[0].shg_count, 1, "SSP 2.0 must have exactly 1 SHG");
  assert.equal(instRes.rows[0].fpo_count, 1, "SSP 2.0 must have exactly 1 FPO");

  const benRes = await db.query(`
    SELECT count(*)::int as count FROM beneficiaries 
    WHERE project_id = '${FIXTURES.proj_ssp}';
  `);
  assert.equal(benRes.rows[0].count, 1, "SSP 2.0 must have exactly 1 beneficiary");

  const linkRes = await db.query(`
    SELECT count(*)::int as count FROM activity_beneficiary_linkages abl
    JOIN beneficiaries b ON b.id = abl.beneficiary_id
    WHERE b.project_id = '${FIXTURES.proj_ssp}';
  `);
  assert.equal(linkRes.rows[0].count, 2, "SSP 2.0 must have exactly 2 linked activities (1 FV + 1 DAR)");
});

test("99. Cleanup and Close Engine", async () => {
  if (db) {
    await db.close();
  }
});

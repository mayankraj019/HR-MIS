/**
 * BAIF Swayamshree Project 2.0 (SSP 2.0) HR MIS
 * Phase 13: HR Documents, Onboarding, Exit Management & Employee Lifecycle Integration Tests
 *
 * Comprehensive integration suite verifying:
 * 10.1 HR Document Security Tests (private bucket, RLS, signed URLs, archival, version replacement)
 * 10.2 Onboarding Tests (initiation, checklist enforcement, role guard, activation separation)
 * 10.3 Exit Management Tests (initiation, clearance tracking, anti-self-approval, exit completion guard)
 * 10.4 Employee Lifecycle and Historical Data Preservation Tests (deactivation lockout, zero cascade deletion)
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
  proj_ssp: "e0000000-0000-0000-0000-000000000001",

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
  block_mgr_jhalod: {
    user_id: "10000000-0000-0000-0000-000000000004",
    emp_id: "20000000-0000-0000-0000-000000000004",
    code: "BAIF-BM-001",
    role: "BLOCK_MANAGER",
    email: "bm_jhalod@baif.test",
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
  new_recruit: {
    emp_id: "20000000-0000-0000-0000-000000000010",
    code: "BAIF-NEW-001",
    role: "EMPLOYEE",
    email: "newrecruit@baif.test",
    is_active: false, // Pre-provisioned, not activated yet
  },
  exiting_officer: {
    user_id: "10000000-0000-0000-0000-000000000020",
    emp_id: "20000000-0000-0000-0000-000000000020",
    code: "BAIF-EXIT-001",
    role: "EMPLOYEE",
    email: "exiting@baif.test",
  },
  inactive_officer: {
    user_id: "10000000-0000-0000-0000-000000000099",
    emp_id: "20000000-0000-0000-0000-000000000099",
    code: "BAIF-INACT-001",
    role: "EMPLOYEE",
    email: "inactive@baif.test",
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

// ============================================================================
// BOOTSTRAP: APPLY ALL 21 MIGRATIONS
// ============================================================================
test("0. Engine Bootstrap & Apply All 21 Migrations Sequentially", async () => {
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

  const migrationsDir = path.resolve(process.cwd(), "supabase/migrations");
  const files = fs.readdirSync(migrationsDir).filter((f) => f.endsWith(".sql")).sort();

  assert.ok(files.length >= 21, `Expected at least 21 migrations, found ${files.length}`);

  for (const file of files) {
    const filePath = path.join(migrationsDir, file);
    let sql = fs.readFileSync(filePath, "utf8");
    sql = sql.replace(/CREATE EXTENSION IF NOT EXISTS/g, "-- CREATE EXTENSION IF NOT EXISTS");
    await db.exec(sql);
  }

  // Grant schema permissions to roles
  await db.exec(`
    GRANT USAGE ON SCHEMA public TO authenticated, anon, service_role;
    GRANT ALL ON ALL TABLES IN SCHEMA public TO authenticated, anon, service_role;
    GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO authenticated, anon, service_role;
    GRANT ALL ON ALL ROUTINES IN SCHEMA public TO authenticated, anon, service_role;
    GRANT USAGE ON SCHEMA storage TO authenticated, anon, service_role;
    GRANT ALL ON ALL TABLES IN SCHEMA storage TO authenticated, anon, service_role;
  `);
});

test("1. Seed Geographic Hierarchy, Projects & Multi-Role Test Employees", async () => {
  await db.exec(`
    INSERT INTO public.geographic_districts (id, district_code, district_name, state_name)
    VALUES 
      ('${FIXTURES.dist_dahod}', 'DAH', 'Dahod', 'Gujarat'),
      ('${FIXTURES.dist_surat}', 'SUR', 'Surat', 'Gujarat')
    ON CONFLICT (id) DO NOTHING;

    INSERT INTO public.geographic_blocks (id, district_id, block_code, block_name)
    VALUES 
      ('${FIXTURES.block_jhalod}', '${FIXTURES.dist_dahod}', 'JHL', 'Jhalod'),
      ('${FIXTURES.block_garbada}', '${FIXTURES.dist_dahod}', 'GAR', 'Garbada')
    ON CONFLICT (id) DO NOTHING;

    INSERT INTO public.projects (id, project_code, project_name, donor_agency, start_date, end_date)
    VALUES 
      ('${FIXTURES.proj_ssp}', 'SSP', 'Swayamshree Project 2.0', 'BAIF National', '2026-01-01', '2028-12-31')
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
      const userIdVal = u.user_id ? `'${u.user_id}'` : "NULL";
      await db.exec(`
        INSERT INTO public.employees (
          id, user_id, employee_code, full_name, official_email, phone_number,
          designation, department, primary_role, is_active, home_district_id, home_block_id
        ) VALUES (
          '${u.emp_id}', ${userIdVal}, '${u.code}', '${u.code} Name', '${u.email}', '+919876543210',
          'Executive', 'Operations', '${u.role}', ${isActive}, '${FIXTURES.dist_dahod}', '${FIXTURES.block_jhalod}'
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
      ('${FIXTURES.exiting_officer.emp_id}', '${FIXTURES.proj_ssp}', 'FIELD_OFFICER')
    ON CONFLICT (employee_id, project_id) DO NOTHING;

    INSERT INTO public.employee_geography_mappings (employee_id, district_id, block_id)
    VALUES 
      ('${FIXTURES.dist_mgr_dahod.emp_id}', '${FIXTURES.dist_dahod}', NULL),
      ('${FIXTURES.block_mgr_jhalod.emp_id}', '${FIXTURES.dist_dahod}', '${FIXTURES.block_jhalod}'),
      ('${FIXTURES.field_officer_1.emp_id}', '${FIXTURES.dist_dahod}', '${FIXTURES.block_jhalod}'),
      ('${FIXTURES.field_officer_2.emp_id}', '${FIXTURES.dist_dahod}', '${FIXTURES.block_garbada}')
    ON CONFLICT DO NOTHING;
  `);
});

// ============================================================================
// PART 10.1: HR DOCUMENT SECURITY TESTS
// ============================================================================

test("2. Authorized user (Super Admin / District Manager) can list permitted documents", async () => {
  // Super admin uploads a document for Field Officer 1
  const docId = "d0000000-0000-0000-0000-000000000001";
  await asUser(FIXTURES.super_admin, async (tx) => {
    await tx.exec(`
      INSERT INTO public.employee_hr_documents (
        id, employee_id, document_category, title, storage_path, original_filename,
        file_size_bytes, mime_type, uploaded_by_id
      ) VALUES (
        '${docId}', '${FIXTURES.field_officer_1.emp_id}', 'CERTIFICATE', 'B.Sc Agriculture Degree',
        '${FIXTURES.field_officer_1.emp_id}/CERTIFICATE/degree.pdf', 'degree.pdf', 204800,
        'application/pdf', '${FIXTURES.super_admin.emp_id}'
      );
    `);
  });

  // District Manager can select Field Officer 1's certificate
  await asUser(FIXTURES.dist_mgr_dahod, async (tx) => {
    const res = await tx.query(`SELECT * FROM public.employee_hr_documents WHERE id = '${docId}';`);
    assert.equal(res.rows.length, 1);
    assert.equal(res.rows[0].title, "B.Sc Agriculture Degree");
  });
});

test("3. Unauthorized employee cannot list or access documents of others", async () => {
  // Field Officer 2 attempts to query Field Officer 1's documents
  await asUser(FIXTURES.field_officer_2, async (tx) => {
    const res = await tx.query(`
      SELECT * FROM public.employee_hr_documents
      WHERE employee_id = '${FIXTURES.field_officer_1.emp_id}';
    `);
    assert.equal(res.rows.length, 0, "Field Officer 2 must NOT see Field Officer 1's documents");
  });
});

test("4. Employee can access permitted personal documents (e.g. certificates, training records)", async () => {
  // Field Officer 1 selects their own certificate
  await asUser(FIXTURES.field_officer_1, async (tx) => {
    const res = await tx.query(`
      SELECT * FROM public.employee_hr_documents
      WHERE employee_id = '${FIXTURES.field_officer_1.emp_id}' AND document_category = 'CERTIFICATE';
    `);
    assert.equal(res.rows.length, 1);
    assert.equal(res.rows[0].document_category, "CERTIFICATE");
  });
});

test("5. Employee cannot access restricted personal documents (e.g. CONTRACT, APPRAISAL) without explicit permission", async () => {
  const contractDocId = "d0000000-0000-0000-0000-000000000002";
  // Super Admin uploads contract for Field Officer 1
  await asUser(FIXTURES.super_admin, async (tx) => {
    await tx.exec(`
      INSERT INTO public.employee_hr_documents (
        id, employee_id, document_category, title, storage_path, original_filename,
        file_size_bytes, mime_type, uploaded_by_id
      ) VALUES (
        '${contractDocId}', '${FIXTURES.field_officer_1.emp_id}', 'CONTRACT', 'Employment Contract 2026',
        '${FIXTURES.field_officer_1.emp_id}/CONTRACT/contract.pdf', 'contract.pdf', 512000,
        'application/pdf', '${FIXTURES.super_admin.emp_id}'
      );
    `);
  });

  // Field Officer 1 attempts to query their own CONTRACT
  await asUser(FIXTURES.field_officer_1, async (tx) => {
    const res = await tx.query(`SELECT * FROM public.employee_hr_documents WHERE id = '${contractDocId}';`);
    assert.equal(res.rows.length, 0, "Ordinary employee must NOT access confidential CONTRACT records");
  });
});

test("6. Storage bucket is private; anonymous and public access are denied", async () => {
  const bucketRes = await db.query(`SELECT id, public, file_size_limit FROM storage.buckets WHERE id = 'hr-documents';`);
  assert.equal(bucketRes.rows.length, 1);
  assert.equal(bucketRes.rows[0].public, false, "hr-documents bucket MUST be private");
  assert.equal(bucketRes.rows[0].file_size_limit, 10485760, "File size limit must be 10 MB");
});

test("7. Storage objects RLS: Employee cannot read other employee files directly in storage", async () => {
  // Insert storage objects
  await db.exec(`
    INSERT INTO storage.objects (id, bucket_id, name)
    VALUES 
      ('f0000000-0000-0000-0000-000000000001', 'hr-documents', '${FIXTURES.field_officer_1.emp_id}/CERTIFICATE/degree.pdf'),
      ('f0000000-0000-0000-0000-000000000002', 'hr-documents', '${FIXTURES.field_officer_1.emp_id}/CONTRACT/contract.pdf')
    ON CONFLICT DO NOTHING;
  `);

  // Field Officer 2 attempts to query Field Officer 1's storage object
  await asUser(FIXTURES.field_officer_2, async (tx) => {
    const res = await tx.query(`
      SELECT * FROM storage.objects 
      WHERE bucket_id = 'hr-documents' 
        AND name LIKE '%${FIXTURES.field_officer_1.emp_id}%';
    `);
    assert.equal(res.rows.length, 0, "Field Officer 2 cannot access Field Officer 1's storage objects");
  });

  // Field Officer 1 cannot view CONTRACT storage object
  await asUser(FIXTURES.field_officer_1, async (tx) => {
    const res = await tx.query(`
      SELECT * FROM storage.objects 
      WHERE bucket_id = 'hr-documents' 
        AND name = '${FIXTURES.field_officer_1.emp_id}/CONTRACT/contract.pdf';
    `);
    assert.equal(res.rows.length, 0, "Field Officer 1 cannot view CONTRACT storage objects");
  });
});

test("8. File size limit is enforced by database constraint (>10MB rejected)", async () => {
  await asUser(FIXTURES.super_admin, async (tx) => {
    await assert.rejects(
      async () => {
        await tx.exec(`
          INSERT INTO public.employee_hr_documents (
            employee_id, document_category, title, storage_path, original_filename,
            file_size_bytes, mime_type, uploaded_by_id
          ) VALUES (
            '${FIXTURES.field_officer_1.emp_id}', 'CERTIFICATE', 'Huge File',
            '${FIXTURES.field_officer_1.emp_id}/CERTIFICATE/huge.pdf', 'huge.pdf', 15000000,
            'application/pdf', '${FIXTURES.super_admin.emp_id}'
          );
        `);
      },
      /check constraint.*file_size_bytes/i
    );
  });
});

test("9. Allowed MIME types are enforced; unsupported file types rejected", async () => {
  await asUser(FIXTURES.super_admin, async (tx) => {
    await assert.rejects(
      async () => {
        await tx.exec(`
          INSERT INTO public.employee_hr_documents (
            employee_id, document_category, title, storage_path, original_filename,
            file_size_bytes, mime_type, uploaded_by_id
          ) VALUES (
            '${FIXTURES.field_officer_1.emp_id}', 'CERTIFICATE', 'Malicious Executable',
            '${FIXTURES.field_officer_1.emp_id}/CERTIFICATE/malware.exe', 'malware.exe', 1024,
            'application/x-msdownload', '${FIXTURES.super_admin.emp_id}'
          );
        `);
      },
      /check constraint.*mime_type/i
    );
  });
});

test("10. Replacing a document preserves prior version and metadata", async () => {
  const v1DocId = "d0000000-0000-0000-0000-000000000001";
  const v2DocId = "d0000000-0000-0000-0000-000000000003";

  await asUser(FIXTURES.dist_mgr_dahod, async (tx) => {
    // 1. Mark v1 as REPLACED
    await tx.exec(`
      UPDATE public.employee_hr_documents
      SET status = 'REPLACED'
      WHERE id = '${v1DocId}';
    `);

    // 2. Insert v2
    await tx.exec(`
      INSERT INTO public.employee_hr_documents (
        id, employee_id, document_category, title, storage_path, original_filename,
        file_size_bytes, mime_type, version_number, parent_document_id, is_current_version,
        status, uploaded_by_id
      ) VALUES (
        '${v2DocId}', '${FIXTURES.field_officer_1.emp_id}', 'CERTIFICATE', 'B.Sc Agriculture Degree (Verified)',
        '${FIXTURES.field_officer_1.emp_id}/CERTIFICATE/degree_v2.pdf', 'degree_v2.pdf', 215000,
        'application/pdf', 2, '${v1DocId}', TRUE, 'ACTIVE', '${FIXTURES.dist_mgr_dahod.emp_id}'
      );
    `);

    // Verify v1 is REPLACED and is_current_version = FALSE
    const v1Res = await tx.query(`SELECT status, is_current_version FROM public.employee_hr_documents WHERE id = '${v1DocId}';`);
    assert.equal(v1Res.rows[0].status, "REPLACED");
    assert.equal(v1Res.rows[0].is_current_version, false);

    // Verify v2 is ACTIVE, v2, parent = v1
    const v2Res = await tx.query(`SELECT status, is_current_version, version_number, parent_document_id FROM public.employee_hr_documents WHERE id = '${v2DocId}';`);
    assert.equal(v2Res.rows[0].status, "ACTIVE");
    assert.equal(v2Res.rows[0].version_number, 2);
    assert.equal(v2Res.rows[0].parent_document_id, v1DocId);
  });
});

test("11. Archiving a document prevents further modification (fn_hr_document_guard)", async () => {
  const archiveDocId = "d0000000-0000-0000-0000-000000000004";
  await asUser(FIXTURES.super_admin, async (tx) => {
    await tx.exec(`
      INSERT INTO public.employee_hr_documents (
        id, employee_id, document_category, title, storage_path, original_filename,
        file_size_bytes, mime_type, uploaded_by_id
      ) VALUES (
        '${archiveDocId}', '${FIXTURES.field_officer_1.emp_id}', 'OTHER', 'Old ID Badge Proof',
        '${FIXTURES.field_officer_1.emp_id}/OTHER/badge.png', 'badge.png', 10240,
        'image/png', '${FIXTURES.super_admin.emp_id}'
      );
    `);

    // Archive it
    await tx.exec(`
      UPDATE public.employee_hr_documents
      SET status = 'ARCHIVED'
      WHERE id = '${archiveDocId}';
    `);

    // Verify metadata was stamped
    const checkRes = await tx.query(`SELECT status, is_current_version, archived_at FROM public.employee_hr_documents WHERE id = '${archiveDocId}';`);
    assert.equal(checkRes.rows[0].status, "ARCHIVED");
    assert.equal(checkRes.rows[0].is_current_version, false);
    assert.ok(checkRes.rows[0].archived_at);
  });

  // Non-super-admin tries to modify archived document
  await asUser(FIXTURES.dist_mgr_dahod, async (tx) => {
    await assert.rejects(
      async () => {
        await tx.exec(`
          UPDATE public.employee_hr_documents
          SET title = 'Tampered Title'
          WHERE id = '${archiveDocId}';
        `);
      },
      /Archived HR documents cannot be modified/i
    );
  });
});

test("12. Physical deletion of official documents is prevented for non-super-admins", async () => {
  const testDocId = "d0000000-0000-0000-0000-000000000003";
  await asUser(FIXTURES.dist_mgr_dahod, async (tx) => {
    await assert.rejects(
      async () => {
        await tx.exec(`DELETE FROM public.employee_hr_documents WHERE id = '${testDocId}';`);
      },
      /Physical deletion of HR documents is restricted to super admin/i
    );
  });
});

// ============================================================================
// PART 10.2: EMPLOYEE ONBOARDING TESTS
// ============================================================================

const ONBOARD_CASE_ID = "c0000000-0000-0000-0000-000000000001";

test("13. Authorized HR user can initiate onboarding for a provisioned employee", async () => {
  await asUser(FIXTURES.dist_mgr_dahod, async (tx) => {
    await tx.exec(`
      INSERT INTO public.onboarding_cases (
        id, employee_id, status, joining_date, designation, department,
        assigned_project_id, assigned_district_id, assigned_block_id,
        reporting_manager_id, approved_role
      ) VALUES (
        '${ONBOARD_CASE_ID}', '${FIXTURES.new_recruit.emp_id}', 'IN_PROGRESS',
        '2026-11-15', 'Field Assistant', 'Livelihoods',
        '${FIXTURES.proj_ssp}', '${FIXTURES.dist_dahod}', '${FIXTURES.block_jhalod}',
        '${FIXTURES.dist_mgr_dahod.emp_id}', 'EMPLOYEE'
      );

      INSERT INTO public.onboarding_checklist_items (
        onboarding_case_id, item_code, title, is_mandatory, is_completed
      ) VALUES 
        ('${ONBOARD_CASE_ID}', 'DOC_ID', 'Identity Proof Verification', TRUE, FALSE),
        ('${ONBOARD_CASE_ID}', 'DOC_ACAD', 'Academic Records', TRUE, FALSE),
        ('${ONBOARD_CASE_ID}', 'IT_SETUP', 'Email and MIS Setup', FALSE, FALSE);
    `);

    const res = await tx.query(`SELECT * FROM public.onboarding_cases WHERE id = '${ONBOARD_CASE_ID}';`);
    assert.equal(res.rows.length, 1);
    assert.equal(res.rows[0].status, "IN_PROGRESS");
  });
});

test("14. Unauthorized employee cannot initiate onboarding", async () => {
  await asUser(FIXTURES.field_officer_1, async (tx) => {
    await assert.rejects(
      async () => {
        await tx.exec(`
          INSERT INTO public.onboarding_cases (
            employee_id, status, joining_date, designation, approved_role
          ) VALUES (
            '${FIXTURES.field_officer_2.emp_id}', 'IN_PROGRESS', '2026-11-15', 'Staff', 'EMPLOYEE'
          );
        `);
      },
      /Insufficient privileges to initiate onboarding case/i
    );
  });
});

test("15. Anti-self-signoff: Employee cannot sign off their own onboarding checklist items", async () => {
  const fo1CaseId = "c0000000-0000-0000-0000-000000000002";
  await db.exec(`
    INSERT INTO public.onboarding_cases (
      id, employee_id, status, joining_date, designation, approved_role
    ) VALUES (
      '${fo1CaseId}', '${FIXTURES.field_officer_1.emp_id}', 'IN_PROGRESS', '2026-01-01', 'Officer', 'EMPLOYEE'
    );
    INSERT INTO public.onboarding_checklist_items (
      id, onboarding_case_id, item_code, title, is_mandatory, is_completed
    ) VALUES (
      'c0000000-0000-0000-0000-000000000099', '${fo1CaseId}', 'SELF_CHK', 'Self Check', TRUE, FALSE
    );
  `);

  await asUser(FIXTURES.field_officer_1, async (tx) => {
    // Field Officer 1 tries to complete their own checklist item
    await assert.rejects(
      async () => {
        await tx.exec(`
          UPDATE public.onboarding_checklist_items
          SET is_completed = TRUE
          WHERE id = 'c0000000-0000-0000-0000-000000000099';
        `);
      },
      /Employee cannot sign off their own onboarding checklist items/i
    );
  });
});

test("16. Onboarding completion cannot occur while mandatory items are missing", async () => {
  // Attempt to mark onboarding case completed while DOC_ID and DOC_ACAD are incomplete
  await asUser(FIXTURES.dist_mgr_dahod, async (tx) => {
    await assert.rejects(
      async () => {
        await tx.exec(`
          UPDATE public.onboarding_cases
          SET status = 'COMPLETED'
          WHERE id = '${ONBOARD_CASE_ID}';
        `);
      },
      /Cannot complete onboarding with incomplete mandatory checklist items/i
    );
  });
});

test("17. Onboarding completion does NOT automatically activate the employee account", async () => {
  await asUser(FIXTURES.dist_mgr_dahod, async (tx) => {
    // Sign off mandatory items
    await tx.exec(`
      UPDATE public.onboarding_checklist_items
      SET is_completed = TRUE
      WHERE onboarding_case_id = '${ONBOARD_CASE_ID}';
    `);

    // Now complete onboarding
    await tx.exec(`
      UPDATE public.onboarding_cases
      SET status = 'COMPLETED'
      WHERE id = '${ONBOARD_CASE_ID}';
    `);

    const caseRes = await tx.query(`SELECT status, completed_at, completed_by_id FROM public.onboarding_cases WHERE id = '${ONBOARD_CASE_ID}';`);
    assert.equal(caseRes.rows[0].status, "COMPLETED");
    assert.ok(caseRes.rows[0].completed_at);
  });

  // Verify employee record is STILL inactive (Separation of Onboarding Completion and Account Activation)
  const empRes = await db.query(`SELECT is_active FROM public.employees WHERE id = '${FIXTURES.new_recruit.emp_id}';`);
  assert.equal(empRes.rows[0].is_active, false, "Onboarding completion must NOT automatically activate account");
});

test("18. Explicit account activation succeeds with Super Admin authorization", async () => {
  await asUser(FIXTURES.super_admin, async (tx) => {
    const rpcRes = await tx.query(`
      SELECT public.fn_activate_employee_account(
        '${FIXTURES.new_recruit.emp_id}',
        'Onboarding verified by District Manager'
      ) AS result;
    `);
    assert.equal(rpcRes.rows[0].result.success, true);
    assert.equal(rpcRes.rows[0].result.is_active, true);

    // Verify employee is now active
    const empRes = await tx.query(`SELECT is_active FROM public.employees WHERE id = '${FIXTURES.new_recruit.emp_id}';`);
    assert.equal(empRes.rows[0].is_active, true);

    // Verify lifecycle transition was recorded
    const transRes = await tx.query(`
      SELECT transition_type, previous_status, new_status, reason
      FROM public.employee_lifecycle_transitions
      WHERE employee_id = '${FIXTURES.new_recruit.emp_id}'
      ORDER BY created_at DESC LIMIT 1;
    `);
    assert.equal(transRes.rows[0].transition_type, "ACCOUNT_ACTIVATED");
    assert.equal(transRes.rows[0].new_status, "ACTIVE");
  });
});

test("19. Duplicate onboarding cases for the same employee are prevented", async () => {
  await asUser(FIXTURES.super_admin, async (tx) => {
    await assert.rejects(
      async () => {
        await tx.exec(`
          INSERT INTO public.onboarding_cases (
            employee_id, status, joining_date, designation
          ) VALUES (
            '${FIXTURES.new_recruit.emp_id}', 'NOT_STARTED', '2026-11-20', 'Duplicate'
          );
        `);
      },
      /unique constraint.*onboarding_cases_employee_id_key/i
    );
  });
});

// ============================================================================
// PART 10.3: EMPLOYEE EXIT MANAGEMENT TESTS
// ============================================================================

const EXIT_CASE_ID = "e0000000-0000-0000-0000-000000000001";

test("20. Authorized user can initiate employee exit with clearance checklist", async () => {
  // Seed historical records while exiting officer is still active
  const attendId = "a1111111-0000-0000-0000-000000000001";
  const meetId = "b1111111-0000-0000-0000-000000000001";
  const actionId = "b1111111-0000-0000-0000-000000000002";

  await db.exec(`
    INSERT INTO public.attendance_records (
      id, employee_id, attendance_date, attendance_type, status, latitude, longitude, device_id
    ) VALUES (
      '${attendId}', '${FIXTURES.exiting_officer.emp_id}', '2026-10-15', 'MORNING_CHECKIN', 'PRESENT', 22.8, 74.2, 'DEV-001'
    ) ON CONFLICT DO NOTHING;

    INSERT INTO public.meetings (
      id, meeting_type, title, scheduled_at, project_id, district_id, created_by_id
    ) VALUES (
      '${meetId}', 'INTERNAL', 'Quarterly Review', '2026-10-20 10:00:00+00',
      '${FIXTURES.proj_ssp}', '${FIXTURES.dist_dahod}', '${FIXTURES.super_admin.emp_id}'
    ) ON CONFLICT DO NOTHING;

    INSERT INTO public.meeting_action_items (
      id, meeting_id, action_description, assigned_employee_id, assigned_by_id, due_date
    ) VALUES (
      '${actionId}', '${meetId}', 'Prepare quarterly field report',
      '${FIXTURES.exiting_officer.emp_id}', '${FIXTURES.super_admin.emp_id}', '2026-11-10'
    ) ON CONFLICT DO NOTHING;
  `);

  await asUser(FIXTURES.exiting_officer, async (tx) => {
    await tx.exec(`
      INSERT INTO public.employee_exit_cases (
        id, employee_id, status, resignation_date, last_working_day,
        notice_period_days, exit_reason, initiated_by_id
      ) VALUES (
        '${EXIT_CASE_ID}', '${FIXTURES.exiting_officer.emp_id}', 'INITIATED',
        '2026-11-01', '2026-11-30', 30, 'Career advancement',
        '${FIXTURES.exiting_officer.emp_id}'
      );

      INSERT INTO public.exit_clearance_items (
        exit_case_id, department, item_description, is_cleared
      ) VALUES 
        ('${EXIT_CASE_ID}', 'DEPARTMENT', 'Project work handover', FALSE),
        ('${EXIT_CASE_ID}', 'FINANCE', 'Travel advance settlement', FALSE),
        ('${EXIT_CASE_ID}', 'ADMINISTRATION', 'Laptop and ID card return', FALSE);
    `);

    const res = await tx.query(`SELECT * FROM public.employee_exit_cases WHERE id = '${EXIT_CASE_ID}';`);
    assert.equal(res.rows.length, 1);
    assert.equal(res.rows[0].status, "INITIATED");
  });
});

test("21. Anti-self-clearance: Exiting employee cannot clear their own clearance items", async () => {
  await asUser(FIXTURES.exiting_officer, async (tx) => {
    await assert.rejects(
      async () => {
        await tx.exec(`
          UPDATE public.exit_clearance_items
          SET is_cleared = TRUE
          WHERE exit_case_id = '${EXIT_CASE_ID}';
        `);
      },
      /Exiting employee cannot clear their own exit clearance item/i
    );
  });
});

test("22. Exit cannot be completed while mandatory clearance items are pending", async () => {
  await asUser(FIXTURES.dist_mgr_dahod, async (tx) => {
    await assert.rejects(
      async () => {
        await tx.exec(`
          UPDATE public.employee_exit_cases
          SET status = 'COMPLETED',
              department_clearance = TRUE,
              finance_clearance = TRUE,
              admin_clearance = TRUE,
              handover_completed = TRUE,
              asset_return_completed = TRUE
          WHERE id = '${EXIT_CASE_ID}';
        `);
      },
      /Cannot complete exit case with uncleared clearance items/i
    );
  });
});

test("23. Authorized manager clears items and completes exit case", async () => {
  await asUser(FIXTURES.dist_mgr_dahod, async (tx) => {
    // 1. Clear itemized clearance items
    await tx.exec(`
      UPDATE public.exit_clearance_items
      SET is_cleared = TRUE
      WHERE exit_case_id = '${EXIT_CASE_ID}';
    `);

    // 2. Mark exit case completed
    await tx.exec(`
      UPDATE public.employee_exit_cases
      SET status = 'COMPLETED',
          department_clearance = TRUE,
          finance_clearance = TRUE,
          admin_clearance = TRUE,
          handover_completed = TRUE,
          asset_return_completed = TRUE
      WHERE id = '${EXIT_CASE_ID}';
    `);

    const res = await tx.query(`SELECT status, completed_at, completed_by_id FROM public.employee_exit_cases WHERE id = '${EXIT_CASE_ID}';`);
    assert.equal(res.rows[0].status, "COMPLETED");
    assert.ok(res.rows[0].completed_at);
  });
});

test("24. Completed exit case is immutable through ordinary update paths", async () => {
  await asUser(FIXTURES.dist_mgr_dahod, async (tx) => {
    await assert.rejects(
      async () => {
        await tx.exec(`
          UPDATE public.employee_exit_cases
          SET exit_reason = 'Tampered Reason'
          WHERE id = '${EXIT_CASE_ID}';
        `);
      },
      /Completed exit case is immutable/i
    );
  });
});

test("25. Last working day before resignation date is rejected by database constraint", async () => {
  await asUser(FIXTURES.super_admin, async (tx) => {
    await assert.rejects(
      async () => {
        await tx.exec(`
          INSERT INTO public.employee_exit_cases (
            employee_id, status, resignation_date, last_working_day, initiated_by_id
          ) VALUES (
            '${FIXTURES.field_officer_2.emp_id}', 'INITIATED', '2026-11-20', '2026-11-05',
            '${FIXTURES.super_admin.emp_id}'
          );
        `);
      },
      /check constraint.*(chk_exit_last_working_day|last_working_day|employee_exit_cases_check)/i
    );
  });
});

// ============================================================================
// PART 10.4: EMPLOYEE LIFECYCLE & HISTORICAL DATA PRESERVATION TESTS
// ============================================================================

test("26. Deactivated employee cannot authenticate for protected operations", async () => {
  // Deactivate exiting officer via Super Admin
  await asUser(FIXTURES.super_admin, async (tx) => {
    const rpcRes = await tx.query(`
      SELECT public.fn_deactivate_employee_account(
        '${FIXTURES.exiting_officer.emp_id}',
        'Exit clearance completed'
      ) AS result;
    `);
    assert.equal(rpcRes.rows[0].result.success, true);
    assert.equal(rpcRes.rows[0].result.is_active, false);
  });

  // Verify get_auth_employee_id() returns NULL for deactivated employee
  await asUser(FIXTURES.exiting_officer, async (tx) => {
    const empIdRes = await tx.query(`SELECT public.get_auth_employee_id() AS auth_emp_id;`);
    assert.equal(empIdRes.rows[0].auth_emp_id, null, "Deactivated employee MUST resolve to NULL auth employee ID");

    const roleRes = await tx.query(`SELECT public.get_auth_user_role() AS auth_role;`);
    assert.equal(roleRes.rows[0].auth_role, null, "Deactivated employee MUST resolve to NULL auth role");
  });
});

test("27. Deactivated employee cannot access HR documents or obtain new records", async () => {
  await asUser(FIXTURES.exiting_officer, async (tx) => {
    const docRes = await tx.query(`SELECT * FROM public.employee_hr_documents;`);
    assert.equal(docRes.rows.length, 0, "Deactivated employee must NOT be granted access to HR documents");
  });
});

test("28. Historical records remain intact after employee deactivation (Zero Cascade Deletion)", async () => {
  const attendId = "a1111111-0000-0000-0000-000000000001";
  const actionId = "b1111111-0000-0000-0000-000000000002";

  // Verify historical records exist and remain linked to the exited officer
  const attendCheck = await db.query(`SELECT id, employee_id FROM public.attendance_records WHERE id = '${attendId}';`);
  assert.equal(attendCheck.rows.length, 1);
  assert.equal(attendCheck.rows[0].employee_id, FIXTURES.exiting_officer.emp_id);

  const actionCheck = await db.query(`SELECT id, assigned_employee_id FROM public.meeting_action_items WHERE id = '${actionId}';`);
  assert.equal(actionCheck.rows.length, 1);
  assert.equal(actionCheck.rows[0].assigned_employee_id, FIXTURES.exiting_officer.emp_id);

  // Hard delete attempt on employee is blocked by database security trigger
  await assert.rejects(
    async () => {
      await db.exec(`DELETE FROM public.employees WHERE id = '${FIXTURES.exiting_officer.emp_id}';`);
    },
    /Hard-deletion of employee records is strictly prohibited|foreign key constraint/i
  );
});

test("29. Employee lifecycle transitions are append-only audit records and cannot be modified or deleted", async () => {
  const transRes = await db.query(`
    SELECT id FROM public.employee_lifecycle_transitions
    WHERE employee_id = '${FIXTURES.exiting_officer.emp_id}' LIMIT 1;
  `);
  assert.ok(transRes.rows.length > 0);
  const transId = transRes.rows[0].id;

  // Attempt to update
  await assert.rejects(
    async () => {
      await db.exec(`
        UPDATE public.employee_lifecycle_transitions
        SET reason = 'Tampered Reason'
        WHERE id = '${transId}';
      `);
    },
    /Employee lifecycle transitions are append-only audit records/i
  );

  // Attempt to delete
  await assert.rejects(
    async () => {
      await db.exec(`
        DELETE FROM public.employee_lifecycle_transitions
        WHERE id = '${transId}';
      `);
    },
    /Employee lifecycle transitions are append-only audit records/i
  );
});

test("30. Re-activation through authorized workflow restores appropriate access", async () => {
  await asUser(FIXTURES.super_admin, async (tx) => {
    // Super admin re-activates exiting officer
    const rpcRes = await tx.query(`
      SELECT public.fn_activate_employee_account(
        '${FIXTURES.exiting_officer.emp_id}',
        'Employee rejoined BAIF on approved reinstatement'
      ) AS result;
    `);
    assert.equal(rpcRes.rows[0].result.success, true);
    assert.equal(rpcRes.rows[0].result.is_active, true);
  });

  // Verify session resolution now works again
  await asUser(FIXTURES.exiting_officer, async (tx) => {
    const empIdRes = await tx.query(`SELECT public.get_auth_employee_id() AS auth_emp_id;`);
    assert.equal(empIdRes.rows[0].auth_emp_id, FIXTURES.exiting_officer.emp_id);

    const roleRes = await tx.query(`SELECT public.get_auth_user_role() AS auth_role;`);
    assert.equal(roleRes.rows[0].auth_role, "EMPLOYEE");
  });
});

test("99. Cleanup and Close Engine", async () => {
  if (db) {
    await db.close();
  }
});

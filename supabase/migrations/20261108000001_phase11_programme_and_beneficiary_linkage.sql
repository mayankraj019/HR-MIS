-- ============================================================================
-- Migration: 20261108000001_phase11_programme_and_beneficiary_linkage.sql
-- Description: Phase 11 - Programme Linkage, Community Institutions & Beneficiary Mapping
--
-- Implements:
-- 1. Beneficiaries Master Table (Non-sensitive rural livelihood attributes)
-- 2. Activity-to-Beneficiary Linkage Table (activity_beneficiary_linkages)
-- 3. Activity Extensions (community_institution_id & beneficiary_id on daily_activities, beneficiary_id on field_visits)
-- 4. Scope-Enforced Row Level Security (RLS) for Community Institutions, Beneficiaries & Linkages
-- 5. Audit Logging Triggers on New Entities
-- 6. Initial Seed Masters for SHGs, FPOs, and Community Beneficiaries
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. BENEFICIARIES MASTER TABLE (Module 8.2 - FR-016, FR-017)
-- ----------------------------------------------------------------------------
-- Note: In accordance with data protection requirements, NO sensitive personal
-- attributes (Aadhaar, PAN, Bank Details, Religion, Caste, Health data) are collected.

CREATE TABLE IF NOT EXISTS public.beneficiaries (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    beneficiary_code TEXT NOT NULL UNIQUE,
    full_name TEXT NOT NULL,
    project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE RESTRICT,
    district_id UUID NOT NULL REFERENCES public.geographic_districts(id) ON DELETE RESTRICT,
    block_id UUID NOT NULL REFERENCES public.geographic_blocks(id) ON DELETE RESTRICT,
    village_id UUID REFERENCES public.geographic_villages(id) ON DELETE SET NULL,
    community_institution_id UUID REFERENCES public.community_institutions(id) ON DELETE SET NULL,
    contact_phone TEXT DEFAULT NULL,
    gender TEXT CHECK (gender IN ('FEMALE', 'MALE', 'OTHER')),
    category TEXT NOT NULL DEFAULT 'LIVELIHOODS' CHECK (category IN ('LIVELIHOODS', 'AGRICULTURE', 'LIVESTOCK', 'WATERSHED', 'WOMEN_EMPOWERMENT', 'SKILL_DEVELOPMENT')),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_by_id UUID REFERENCES public.employees(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE public.beneficiaries ENABLE ROW LEVEL SECURITY;

DROP TRIGGER IF EXISTS trg_set_updated_at_beneficiaries ON public.beneficiaries;
CREATE TRIGGER trg_set_updated_at_beneficiaries
    BEFORE UPDATE ON public.beneficiaries
    FOR EACH ROW EXECUTE FUNCTION public.fn_set_updated_at();

-- Indexes for Scoped Querying & Deduplication
CREATE INDEX IF NOT EXISTS idx_beneficiaries_scope 
    ON public.beneficiaries(project_id, district_id, block_id);

CREATE INDEX IF NOT EXISTS idx_beneficiaries_inst 
    ON public.beneficiaries(community_institution_id);

CREATE INDEX IF NOT EXISTS idx_beneficiaries_village 
    ON public.beneficiaries(village_id);


-- ----------------------------------------------------------------------------
-- 2. ACTIVITY-TO-BENEFICIARY LINKAGE TABLE (FR-017)
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.activity_beneficiary_linkages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    activity_type TEXT NOT NULL CHECK (activity_type IN ('FIELD_VISIT', 'DAILY_ACTIVITY', 'TRAINING')),
    field_visit_id UUID REFERENCES public.field_visits(id) ON DELETE CASCADE,
    daily_activity_id UUID REFERENCES public.daily_activities(id) ON DELETE CASCADE,
    training_id UUID REFERENCES public.trainings(id) ON DELETE CASCADE,
    beneficiary_id UUID NOT NULL REFERENCES public.beneficiaries(id) ON DELETE CASCADE,
    engagement_type TEXT NOT NULL DEFAULT 'DIRECT_INTERACTION' 
        CHECK (engagement_type IN ('DIRECT_INTERACTION', 'TRAINING_PARTICIPATION', 'FARM_INPUT_DISTRIBUTION', 'SHG_MEETING', 'ADVISORY_SUPPORT')),
    notes TEXT,
    recorded_by_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE RESTRICT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_activity_parent_link CHECK (
        (activity_type = 'FIELD_VISIT' AND field_visit_id IS NOT NULL) OR
        (activity_type = 'DAILY_ACTIVITY' AND daily_activity_id IS NOT NULL) OR
        (activity_type = 'TRAINING' AND training_id IS NOT NULL)
    )
);

ALTER TABLE public.activity_beneficiary_linkages ENABLE ROW LEVEL SECURITY;

-- Deduplication: A beneficiary cannot be linked multiple times to the same specific activity
CREATE UNIQUE INDEX IF NOT EXISTS uq_link_field_visit_beneficiary 
    ON public.activity_beneficiary_linkages (field_visit_id, beneficiary_id) 
    WHERE field_visit_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_link_daily_activity_beneficiary 
    ON public.activity_beneficiary_linkages (daily_activity_id, beneficiary_id) 
    WHERE daily_activity_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_link_training_beneficiary 
    ON public.activity_beneficiary_linkages (training_id, beneficiary_id) 
    WHERE training_id IS NOT NULL;


-- ----------------------------------------------------------------------------
-- 3. ACTIVITY EXTENSIONS (COMMUNITY INSTITUTION & BENEFICIARY LINKAGES)
-- ----------------------------------------------------------------------------

-- 3.1 Field Visits: Add direct primary beneficiary reference
ALTER TABLE public.field_visits
    ADD COLUMN IF NOT EXISTS beneficiary_id UUID REFERENCES public.beneficiaries(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_field_visits_beneficiary ON public.field_visits(beneficiary_id);

-- 3.2 Daily Activities (DAR): Add community institution and beneficiary linkage
ALTER TABLE public.daily_activities
    ADD COLUMN IF NOT EXISTS community_institution_id UUID REFERENCES public.community_institutions(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS beneficiary_id UUID REFERENCES public.beneficiaries(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_daily_activities_inst ON public.daily_activities(community_institution_id);
CREATE INDEX IF NOT EXISTS idx_daily_activities_beneficiary ON public.daily_activities(beneficiary_id);

-- 3.3 Training Participations: Add beneficiary linkage for community participants
ALTER TABLE public.training_participations
    ADD COLUMN IF NOT EXISTS beneficiary_id UUID REFERENCES public.beneficiaries(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_training_participations_beneficiary ON public.training_participations(beneficiary_id);


-- ----------------------------------------------------------------------------
-- 4. ROW LEVEL SECURITY (RLS) POLICIES
-- ----------------------------------------------------------------------------

-- 4.1 Community Institutions RLS
DROP POLICY IF EXISTS "Community institutions select policy" ON public.community_institutions;
DROP POLICY IF EXISTS "Community institutions read authenticated" ON public.community_institutions;
CREATE POLICY "Community institutions select policy" ON public.community_institutions
    FOR SELECT TO authenticated
    USING (
        public.is_super_admin()
        OR public.is_mis_manager()
        OR public.get_auth_user_role() = 'STATE_MANAGER'
        OR (
            public.get_auth_user_role() = 'PROGRAMME_MANAGER'
            AND project_id = ANY(public.get_auth_user_project_ids())
        )
        OR (
            public.get_auth_user_role() = 'DISTRICT_MANAGER'
            AND (district_id = ANY(public.get_auth_user_district_ids()) OR project_id = ANY(public.get_auth_user_project_ids()))
        )
        OR (
            public.get_auth_user_role() = 'BLOCK_MANAGER'
            AND block_id = ANY(public.get_auth_user_block_ids())
        )
        OR (
            public.get_auth_user_role() = 'EMPLOYEE'
            AND (
                project_id = ANY(public.get_auth_user_project_ids())
                OR district_id = ANY(public.get_auth_user_district_ids())
                OR block_id = ANY(public.get_auth_user_block_ids())
            )
        )
    );

DROP POLICY IF EXISTS "Community institutions manage scoped" ON public.community_institutions;
DROP POLICY IF EXISTS "Community institutions manage policy" ON public.community_institutions;
CREATE POLICY "Community institutions manage policy" ON public.community_institutions
    FOR ALL TO authenticated
    USING (
        public.is_super_admin()
        OR public.get_auth_user_role() = 'STATE_MANAGER'
        OR (
            public.get_auth_user_role() = 'PROGRAMME_MANAGER'
            AND project_id = ANY(public.get_auth_user_project_ids())
        )
        OR (
            public.get_auth_user_role() = 'DISTRICT_MANAGER'
            AND district_id = ANY(public.get_auth_user_district_ids())
        )
        OR (
            public.get_auth_user_role() = 'BLOCK_MANAGER'
            AND block_id = ANY(public.get_auth_user_block_ids())
        )
        OR (
            public.get_auth_user_role() = 'EMPLOYEE'
            AND (block_id = ANY(public.get_auth_user_block_ids()) OR district_id = ANY(public.get_auth_user_district_ids()))
            AND project_id = ANY(public.get_auth_user_project_ids())
        )
    )
    WITH CHECK (
        public.is_super_admin()
        OR public.get_auth_user_role() = 'STATE_MANAGER'
        OR (
            public.get_auth_user_role() = 'PROGRAMME_MANAGER'
            AND project_id = ANY(public.get_auth_user_project_ids())
        )
        OR (
            public.get_auth_user_role() = 'DISTRICT_MANAGER'
            AND district_id = ANY(public.get_auth_user_district_ids())
        )
        OR (
            public.get_auth_user_role() = 'BLOCK_MANAGER'
            AND block_id = ANY(public.get_auth_user_block_ids())
        )
        OR (
            public.get_auth_user_role() = 'EMPLOYEE'
            AND (block_id = ANY(public.get_auth_user_block_ids()) OR district_id = ANY(public.get_auth_user_district_ids()))
            AND project_id = ANY(public.get_auth_user_project_ids())
        )
    );

-- 4.2 Beneficiaries RLS
DROP POLICY IF EXISTS "Beneficiaries select policy" ON public.beneficiaries;
CREATE POLICY "Beneficiaries select policy" ON public.beneficiaries
    FOR SELECT TO authenticated
    USING (
        public.is_super_admin()
        OR public.is_mis_manager()
        OR public.get_auth_user_role() = 'STATE_MANAGER'
        OR (
            public.get_auth_user_role() = 'PROGRAMME_MANAGER'
            AND project_id = ANY(public.get_auth_user_project_ids())
        )
        OR (
            public.get_auth_user_role() = 'DISTRICT_MANAGER'
            AND (district_id = ANY(public.get_auth_user_district_ids()) OR project_id = ANY(public.get_auth_user_project_ids()))
        )
        OR (
            public.get_auth_user_role() = 'BLOCK_MANAGER'
            AND block_id = ANY(public.get_auth_user_block_ids())
        )
        OR (
            public.get_auth_user_role() = 'EMPLOYEE'
            AND (
                project_id = ANY(public.get_auth_user_project_ids())
                OR district_id = ANY(public.get_auth_user_district_ids())
                OR block_id = ANY(public.get_auth_user_block_ids())
            )
        )
    );

DROP POLICY IF EXISTS "Beneficiaries insert policy" ON public.beneficiaries;
CREATE POLICY "Beneficiaries insert policy" ON public.beneficiaries
    FOR INSERT TO authenticated
    WITH CHECK (
        public.is_super_admin()
        OR public.get_auth_user_role() = 'STATE_MANAGER'
        OR (
            public.get_auth_user_role() = 'PROGRAMME_MANAGER'
            AND project_id = ANY(public.get_auth_user_project_ids())
        )
        OR (
            public.get_auth_user_role() = 'DISTRICT_MANAGER'
            AND district_id = ANY(public.get_auth_user_district_ids())
        )
        OR (
            public.get_auth_user_role() = 'BLOCK_MANAGER'
            AND block_id = ANY(public.get_auth_user_block_ids())
        )
        OR (
            public.get_auth_user_role() = 'EMPLOYEE'
            AND (block_id = ANY(public.get_auth_user_block_ids()) OR district_id = ANY(public.get_auth_user_district_ids()))
            AND project_id = ANY(public.get_auth_user_project_ids())
        )
    );

DROP POLICY IF EXISTS "Beneficiaries update policy" ON public.beneficiaries;
CREATE POLICY "Beneficiaries update policy" ON public.beneficiaries
    FOR UPDATE TO authenticated
    USING (
        public.is_super_admin()
        OR public.get_auth_user_role() = 'STATE_MANAGER'
        OR (
            public.get_auth_user_role() = 'PROGRAMME_MANAGER'
            AND project_id = ANY(public.get_auth_user_project_ids())
        )
        OR (
            public.get_auth_user_role() = 'DISTRICT_MANAGER'
            AND district_id = ANY(public.get_auth_user_district_ids())
        )
        OR (
            public.get_auth_user_role() = 'BLOCK_MANAGER'
            AND block_id = ANY(public.get_auth_user_block_ids())
        )
        OR (
            public.get_auth_user_role() = 'EMPLOYEE'
            AND (block_id = ANY(public.get_auth_user_block_ids()) OR district_id = ANY(public.get_auth_user_district_ids()))
            AND project_id = ANY(public.get_auth_user_project_ids())
        )
    )
    WITH CHECK (
        public.is_super_admin()
        OR public.get_auth_user_role() = 'STATE_MANAGER'
        OR (
            public.get_auth_user_role() = 'PROGRAMME_MANAGER'
            AND project_id = ANY(public.get_auth_user_project_ids())
        )
        OR (
            public.get_auth_user_role() = 'DISTRICT_MANAGER'
            AND district_id = ANY(public.get_auth_user_district_ids())
        )
        OR (
            public.get_auth_user_role() = 'BLOCK_MANAGER'
            AND block_id = ANY(public.get_auth_user_block_ids())
        )
        OR (
            public.get_auth_user_role() = 'EMPLOYEE'
            AND (block_id = ANY(public.get_auth_user_block_ids()) OR district_id = ANY(public.get_auth_user_district_ids()))
            AND project_id = ANY(public.get_auth_user_project_ids())
        )
    );

DROP POLICY IF EXISTS "Beneficiaries delete policy" ON public.beneficiaries;
CREATE POLICY "Beneficiaries delete policy" ON public.beneficiaries
    FOR DELETE TO authenticated
    USING (
        public.is_super_admin()
        OR public.get_auth_user_role() IN ('STATE_MANAGER', 'PROGRAMME_MANAGER')
    );

-- 4.3 Activity Beneficiary Linkages RLS
DROP POLICY IF EXISTS "Linkages select policy" ON public.activity_beneficiary_linkages;
CREATE POLICY "Linkages select policy" ON public.activity_beneficiary_linkages
    FOR SELECT TO authenticated
    USING (
        public.is_super_admin()
        OR recorded_by_id = public.get_auth_employee_id()
        OR public.get_auth_user_role() IN ('STATE_MANAGER', 'MIS_MANAGER')
        OR (
            public.get_auth_user_role() = 'PROGRAMME_MANAGER'
            AND EXISTS (
                SELECT 1 FROM public.beneficiaries b
                WHERE b.id = activity_beneficiary_linkages.beneficiary_id
                  AND b.project_id = ANY(public.get_auth_user_project_ids())
            )
        )
        OR (
            public.get_auth_user_role() = 'DISTRICT_MANAGER'
            AND EXISTS (
                SELECT 1 FROM public.beneficiaries b
                WHERE b.id = activity_beneficiary_linkages.beneficiary_id
                  AND (b.district_id = ANY(public.get_auth_user_district_ids()) OR b.project_id = ANY(public.get_auth_user_project_ids()))
            )
        )
        OR (
            public.get_auth_user_role() = 'BLOCK_MANAGER'
            AND EXISTS (
                SELECT 1 FROM public.beneficiaries b
                WHERE b.id = activity_beneficiary_linkages.beneficiary_id
                  AND b.block_id = ANY(public.get_auth_user_block_ids())
            )
        )
        OR (
            public.get_auth_user_role() = 'EMPLOYEE'
            AND (
                recorded_by_id = public.get_auth_employee_id()
                OR EXISTS (
                    SELECT 1 FROM public.beneficiaries b
                    WHERE b.id = activity_beneficiary_linkages.beneficiary_id
                      AND b.block_id = ANY(public.get_auth_user_block_ids())
                )
            )
        )
    );

DROP POLICY IF EXISTS "Linkages manage policy" ON public.activity_beneficiary_linkages;
CREATE POLICY "Linkages manage policy" ON public.activity_beneficiary_linkages
    FOR ALL TO authenticated
    USING (
        public.is_super_admin()
        OR recorded_by_id = public.get_auth_employee_id()
        OR public.get_auth_user_role() IN ('STATE_MANAGER', 'PROGRAMME_MANAGER')
        OR (
            public.get_auth_user_role() = 'DISTRICT_MANAGER'
            AND EXISTS (
                SELECT 1 FROM public.beneficiaries b
                WHERE b.id = activity_beneficiary_linkages.beneficiary_id
                  AND b.district_id = ANY(public.get_auth_user_district_ids())
            )
        )
        OR (
            public.get_auth_user_role() = 'BLOCK_MANAGER'
            AND EXISTS (
                SELECT 1 FROM public.beneficiaries b
                WHERE b.id = activity_beneficiary_linkages.beneficiary_id
                  AND b.block_id = ANY(public.get_auth_user_block_ids())
            )
        )
    )
    WITH CHECK (
        public.is_super_admin()
        OR recorded_by_id = public.get_auth_employee_id()
        OR public.get_auth_user_role() IN ('STATE_MANAGER', 'PROGRAMME_MANAGER')
        OR (
            public.get_auth_user_role() = 'DISTRICT_MANAGER'
            AND EXISTS (
                SELECT 1 FROM public.beneficiaries b
                WHERE b.id = activity_beneficiary_linkages.beneficiary_id
                  AND b.district_id = ANY(public.get_auth_user_district_ids())
            )
        )
        OR (
            public.get_auth_user_role() = 'BLOCK_MANAGER'
            AND EXISTS (
                SELECT 1 FROM public.beneficiaries b
                WHERE b.id = activity_beneficiary_linkages.beneficiary_id
                  AND b.block_id = ANY(public.get_auth_user_block_ids())
            )
        )
    );

-- 4.4 Employee Project Mappings Management RLS
DROP POLICY IF EXISTS "Project mappings manage policy" ON public.employee_project_mappings;
CREATE POLICY "Project mappings manage policy" ON public.employee_project_mappings
    FOR ALL TO authenticated
    USING (
        public.is_super_admin()
        OR public.get_auth_user_role() = 'STATE_MANAGER'
        OR (
            public.get_auth_user_role() = 'PROGRAMME_MANAGER'
            AND project_id = ANY(public.get_auth_user_project_ids())
        )
    )
    WITH CHECK (
        public.is_super_admin()
        OR public.get_auth_user_role() = 'STATE_MANAGER'
        OR (
            public.get_auth_user_role() = 'PROGRAMME_MANAGER'
            AND project_id = ANY(public.get_auth_user_project_ids())
        )
    );

-- 4.5 Employee Geography Mappings Management RLS
DROP POLICY IF EXISTS "Geography mappings manage policy" ON public.employee_geography_mappings;
CREATE POLICY "Geography mappings manage policy" ON public.employee_geography_mappings
    FOR ALL TO authenticated
    USING (
        public.is_super_admin()
        OR public.get_auth_user_role() = 'STATE_MANAGER'
        OR (
            public.get_auth_user_role() = 'DISTRICT_MANAGER'
            AND district_id = ANY(public.get_auth_user_district_ids())
        )
    )
    WITH CHECK (
        public.is_super_admin()
        OR public.get_auth_user_role() = 'STATE_MANAGER'
        OR (
            public.get_auth_user_role() = 'DISTRICT_MANAGER'
            AND district_id = ANY(public.get_auth_user_district_ids())
        )
    );


-- ----------------------------------------------------------------------------
-- 5. AUDIT LOGGING TRIGGERS
-- ----------------------------------------------------------------------------

DROP TRIGGER IF EXISTS trg_audit_beneficiaries ON public.beneficiaries;
CREATE TRIGGER trg_audit_beneficiaries
    AFTER INSERT OR UPDATE OR DELETE ON public.beneficiaries
    FOR EACH ROW EXECUTE FUNCTION public.fn_record_audit_log();

DROP TRIGGER IF EXISTS trg_audit_activity_beneficiary_linkages ON public.activity_beneficiary_linkages;
CREATE TRIGGER trg_audit_activity_beneficiary_linkages
    AFTER INSERT OR UPDATE OR DELETE ON public.activity_beneficiary_linkages
    FOR EACH ROW EXECUTE FUNCTION public.fn_record_audit_log();


-- ----------------------------------------------------------------------------
-- 6. SEED BASELINE COMMUNITY INSTITUTIONS & BENEFICIARIES
-- ----------------------------------------------------------------------------

DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM public.projects WHERE id = 'e0000001-0000-0000-0000-000000000001'
    ) AND EXISTS (
        SELECT 1 FROM public.geographic_districts WHERE id = 'd0000001-0000-0000-0000-000000000001'
    ) THEN
        -- Seed Gujarat Community Institutions (SHGs, FPOs, VOs)
        INSERT INTO public.community_institutions (
    id, project_id, district_id, block_id, village_id, institution_type, institution_name, registration_code, formation_date, total_members, is_active
) VALUES
    (
        'a1000001-0000-0000-0000-000000000001',
        'e0000001-0000-0000-0000-000000000001', -- SSP 2.0
        'd0000001-0000-0000-0000-000000000001', -- Dahod
        'b0000001-0000-0000-0000-000000000002', -- Jhalod
        'c0000001-0000-0000-0000-000000000003', -- Limdi
        'SHG',
        'Saraswati Mahila Swayam Sahayata Samuh',
        'SHG-GJ-DAH-JHA-001',
        '2024-05-15',
        12,
        TRUE
    ),
    (
        'a1000001-0000-0000-0000-000000000002',
        'e0000001-0000-0000-0000-000000000001', -- SSP 2.0
        'd0000001-0000-0000-0000-000000000001', -- Dahod
        'b0000001-0000-0000-0000-000000000001', -- Garbada
        'c0000001-0000-0000-0000-000000000001', -- Gangardi
        'SHG',
        'Lakshmi Mahila Livelihoods SHG',
        'SHG-GJ-DAH-GAR-002',
        '2024-06-20',
        15,
        TRUE
    ),
    (
        'a1000001-0000-0000-0000-000000000003',
        'e0000001-0000-0000-0000-000000000001', -- SSP 2.0
        'd0000001-0000-0000-0000-000000000001', -- Dahod
        'b0000001-0000-0000-0000-000000000002', -- Jhalod
        NULL,
        'FPO',
        'Dahod Tribal Organic Farmer Producer Co. Ltd.',
        'FPO-GJ-DAH-001',
        '2023-11-10',
        350,
        TRUE
    ),
    (
        'a1000001-0000-0000-0000-000000000004',
        'e0000001-0000-0000-0000-000000000001', -- SSP 2.0
        'd0000001-0000-0000-0000-000000000002', -- Panchmahal
        'b0000001-0000-0000-0000-000000000003', -- Godhra
        NULL,
        'FPO',
        'Panchmahal Agro Producers Company Ltd.',
        'FPO-GJ-PAN-001',
        '2024-01-18',
        220,
        TRUE
    )
ON CONFLICT (registration_code) DO NOTHING;

-- Seed Sample Community Beneficiaries (SSP 2.0 Women SHG Members & Smallholders)
INSERT INTO public.beneficiaries (
    id, beneficiary_code, full_name, project_id, district_id, block_id, village_id, community_institution_id, contact_phone, gender, category, is_active
) VALUES
    (
        'a2000001-0000-0000-0000-000000000001',
        'BEN-GJ-DAH-001',
        'Geetaben Ramesh Vasava',
        'e0000001-0000-0000-0000-000000000001',
        'd0000001-0000-0000-0000-000000000001',
        'b0000001-0000-0000-0000-000000000002',
        'c0000001-0000-0000-0000-000000000003',
        'a1000001-0000-0000-0000-000000000001',
        '+919876543210',
        'FEMALE',
        'WOMEN_EMPOWERMENT',
        TRUE
    ),
    (
        'a2000001-0000-0000-0000-000000000002',
        'BEN-GJ-DAH-002',
        'Kailashben Dinesh Ninama',
        'e0000001-0000-0000-0000-000000000001',
        'd0000001-0000-0000-0000-000000000001',
        'b0000001-0000-0000-0000-000000000002',
        'c0000001-0000-0000-0000-000000000003',
        'a1000001-0000-0000-0000-000000000001',
        '+919876543211',
        'FEMALE',
        'LIVELIHOODS',
        TRUE
    ),
    (
        'a2000001-0000-0000-0000-000000000003',
        'BEN-GJ-DAH-003',
        'Pravinbhai Somabhai Baria',
        'e0000001-0000-0000-0000-000000000001',
        'd0000001-0000-0000-0000-000000000001',
        'b0000001-0000-0000-0000-000000000001',
        'c0000001-0000-0000-0000-000000000001',
        'a1000001-0000-0000-0000-000000000002',
        '+919876543212',
        'MALE',
        'AGRICULTURE',
        TRUE
    ),
    (
        'a2000001-0000-0000-0000-000000000004',
        'BEN-GJ-DAH-004',
        'Hansaben Bharat Damor',
        'e0000001-0000-0000-0000-000000000001',
        'd0000001-0000-0000-0000-000000000001',
        'b0000001-0000-0000-0000-000000000002',
        'c0000001-0000-0000-0000-000000000003',
        'a1000001-0000-0000-0000-000000000003',
        '+919876543213',
        'FEMALE',
        'LIVESTOCK',
        TRUE
    )
ON CONFLICT (beneficiary_code) DO NOTHING;
    END IF;
END $$;

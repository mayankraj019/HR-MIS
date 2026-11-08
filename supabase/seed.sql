-- ============================================================================
-- Enterprise HR MIS: Seed Data for Local Development & Testing
-- Project: Swayamshree Project (SSP 2.0) - BAIF Livelihoods (Gujarat)
-- ============================================================================

-- 1. Insert Geographic Hierarchy (Gujarat Districts & Blocks)
INSERT INTO geographic_districts (id, state_name, district_name, district_code)
VALUES
    ('d0000001-0000-0000-0000-000000000001', 'Gujarat', 'Dahod', 'GJ-DAH'),
    ('d0000001-0000-0000-0000-000000000002', 'Gujarat', 'Panchmahal', 'GJ-PAN'),
    ('d0000001-0000-0000-0000-000000000003', 'Gujarat', 'Chhotaudepur', 'GJ-CHO')
ON CONFLICT (district_code) DO NOTHING;

INSERT INTO geographic_blocks (id, district_id, block_name, block_code)
VALUES
    ('b0000001-0000-0000-0000-000000000001', 'd0000001-0000-0000-0000-000000000001', 'Garbada', 'GJ-DAH-GAR'),
    ('b0000001-0000-0000-0000-000000000002', 'd0000001-0000-0000-0000-000000000001', 'Jhalod', 'GJ-DAH-JHA'),
    ('b0000001-0000-0000-0000-000000000003', 'd0000001-0000-0000-0000-000000000002', 'Godhra', 'GJ-PAN-GOD')
ON CONFLICT (block_code) DO NOTHING;

INSERT INTO geographic_villages (id, block_id, village_name, census_code, latitude, longitude)
VALUES
    ('c0000001-0000-0000-0000-000000000001', 'b0000001-0000-0000-0000-000000000001', 'Gangardi', '519821', 22.8423100, 74.3124500),
    ('c0000001-0000-0000-0000-000000000002', 'b0000001-0000-0000-0000-000000000001', 'Patungri', '519822', 22.8512000, 74.3241000),
    ('c0000001-0000-0000-0000-000000000003', 'b0000001-0000-0000-0000-000000000002', 'Limdi', '519830', 22.8876000, 74.2891000)
ON CONFLICT (census_code) DO NOTHING;

-- 2. Insert Projects
INSERT INTO projects (id, project_code, project_name, donor_agency, start_date, end_date, status)
VALUES
    ('e0000001-0000-0000-0000-000000000001', 'BAIF-SSP-2.0', 'Swayamshree Project (SSP 2.0)', 'BAIF Development Research Foundation', '2024-04-01', '2027-03-31', 'ACTIVE')
ON CONFLICT (project_code) DO NOTHING;

-- 3. Insert Leave Types
INSERT INTO leave_types (id, code, name, annual_quota, carry_forward_allowed)
VALUES
    ('f0000001-0000-0000-0000-000000000001', 'CL', 'Casual Leave', 12, FALSE),
    ('f0000001-0000-0000-0000-000000000002', 'SL', 'Sick Leave', 10, FALSE),
    ('f0000001-0000-0000-0000-000000000003', 'EL', 'Earned Leave', 18, TRUE)
ON CONFLICT (code) DO NOTHING;

-- 4. Insert Baseline Community Institutions (SHG, FPO, VO)
INSERT INTO community_institutions (
    id, project_id, district_id, block_id, village_id, institution_type, institution_name, registration_code, formation_date, total_members, is_active
) VALUES
    ('a1000001-0000-0000-0000-000000000001', 'e0000001-0000-0000-0000-000000000001', 'd0000001-0000-0000-0000-000000000001', 'b0000001-0000-0000-0000-000000000002', 'c0000001-0000-0000-0000-000000000003', 'SHG', 'Saraswati Mahila Swayam Sahayata Samuh', 'SHG-GJ-DAH-JHA-001', '2024-05-15', 12, TRUE),
    ('a1000001-0000-0000-0000-000000000002', 'e0000001-0000-0000-0000-000000000001', 'd0000001-0000-0000-0000-000000000001', 'b0000001-0000-0000-0000-000000000001', 'c0000001-0000-0000-0000-000000000001', 'SHG', 'Lakshmi Mahila Livelihoods SHG', 'SHG-GJ-DAH-GAR-002', '2024-06-20', 15, TRUE),
    ('a1000001-0000-0000-0000-000000000003', 'e0000001-0000-0000-0000-000000000001', 'd0000001-0000-0000-0000-000000000001', 'b0000001-0000-0000-0000-000000000002', NULL, 'FPO', 'Dahod Tribal Organic Farmer Producer Co. Ltd.', 'FPO-GJ-DAH-001', '2023-11-10', 350, TRUE),
    ('a1000001-0000-0000-0000-000000000004', 'e0000001-0000-0000-0000-000000000001', 'd0000001-0000-0000-0000-000000000002', 'b0000001-0000-0000-0000-000000000003', NULL, 'FPO', 'Panchmahal Agro Producers Company Ltd.', 'FPO-GJ-PAN-001', '2024-01-18', 220, TRUE)
ON CONFLICT (registration_code) DO NOTHING;

-- 5. Insert Sample Beneficiaries (Non-sensitive rural livelihood attributes)
INSERT INTO beneficiaries (
    id, beneficiary_code, full_name, project_id, district_id, block_id, village_id, community_institution_id, contact_phone, gender, category, is_active
) VALUES
    ('a2000001-0000-0000-0000-000000000001', 'BEN-GJ-DAH-001', 'Geetaben Ramesh Vasava', 'e0000001-0000-0000-0000-000000000001', 'd0000001-0000-0000-0000-000000000001', 'b0000001-0000-0000-0000-000000000002', 'c0000001-0000-0000-0000-000000000003', 'a1000001-0000-0000-0000-000000000001', '+919876543210', 'FEMALE', 'WOMEN_EMPOWERMENT', TRUE),
    ('a2000001-0000-0000-0000-000000000002', 'BEN-GJ-DAH-002', 'Kailashben Dinesh Ninama', 'e0000001-0000-0000-0000-000000000001', 'd0000001-0000-0000-0000-000000000001', 'b0000001-0000-0000-0000-000000000002', 'c0000001-0000-0000-0000-000000000003', 'a1000001-0000-0000-0000-000000000001', '+919876543211', 'FEMALE', 'LIVELIHOODS', TRUE),
    ('a2000001-0000-0000-0000-000000000003', 'BEN-GJ-DAH-003', 'Pravinbhai Somabhai Baria', 'e0000001-0000-0000-0000-000000000001', 'd0000001-0000-0000-0000-000000000001', 'b0000001-0000-0000-0000-000000000001', 'c0000001-0000-0000-0000-000000000002', 'a1000001-0000-0000-0000-000000000002', '+919876543212', 'MALE', 'AGRICULTURE', TRUE),
    ('a2000001-0000-0000-0000-000000000004', 'BEN-GJ-DAH-004', 'Hansaben Bharat Damor', 'e0000001-0000-0000-0000-000000000001', 'd0000001-0000-0000-0000-000000000001', 'b0000001-0000-0000-0000-000000000002', 'c0000001-0000-0000-0000-000000000003', 'a1000001-0000-0000-0000-000000000003', '+919876543213', 'FEMALE', 'LIVESTOCK', TRUE)
ON CONFLICT (beneficiary_code) DO NOTHING;

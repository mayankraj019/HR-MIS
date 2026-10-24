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

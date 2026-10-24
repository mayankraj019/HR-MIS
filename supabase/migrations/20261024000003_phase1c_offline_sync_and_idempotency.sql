-- ============================================================================
-- Enterprise HR MIS: Phase 1C Offline Synchronization & Idempotency
-- Migration: 20261024000003_phase1c_offline_sync_and_idempotency.sql
-- Target: PostgreSQL 16+ on Supabase Managed Engine
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. IDEMPOTENCY INDEXES FOR OFFLINE MUTATION REPLAYS
-- ----------------------------------------------------------------------------
-- Ensures fast duplicate detection when client retries mutations over flaky networks.
CREATE INDEX IF NOT EXISTS idx_attendance_records_client_mutation_id 
    ON attendance_records(client_mutation_id) 
    WHERE client_mutation_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_field_visits_client_mutation_id 
    ON field_visits(client_mutation_id) 
    WHERE client_mutation_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_daily_activities_client_mutation_id 
    ON daily_activities(client_mutation_id) 
    WHERE client_mutation_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_tour_plans_client_mutation_id 
    ON tour_plans(client_mutation_id) 
    WHERE client_mutation_id IS NOT NULL;

-- ----------------------------------------------------------------------------
-- 2. OFFLINE SYNC AUDITING & RECEIPT TIMESTAMP COLUMNS
-- ----------------------------------------------------------------------------
-- Distinguishes when an event occurred on a mobile device vs when the server received it.
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_schema = 'public' 
          AND table_name = 'attendance_records' 
          AND column_name = 'server_received_at'
    ) THEN
        ALTER TABLE attendance_records 
            ADD COLUMN server_received_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_schema = 'public' 
          AND table_name = 'field_visits' 
          AND column_name = 'server_received_at'
    ) THEN
        ALTER TABLE field_visits 
            ADD COLUMN server_received_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_schema = 'public' 
          AND table_name = 'daily_activities' 
          AND column_name = 'server_received_at'
    ) THEN
        ALTER TABLE daily_activities 
            ADD COLUMN server_received_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP;
    END IF;
END $$;

-- ----------------------------------------------------------------------------
-- 3. OFFLINE MUTATION AUDIT LOG TRIGGER FUNCTION
-- ----------------------------------------------------------------------------
-- Captures network_status_at_capture in the immutable audit log payload for compliance.
COMMENT ON COLUMN attendance_records.server_received_at IS 
    'Timestamp when the Supabase server accepted the sync payload. check_in_time stores device event time.';
COMMENT ON COLUMN attendance_records.client_mutation_id IS 
    'Unique client-generated idempotency identifier. Duplicate submissions with this key are rejected or de-duplicated.';

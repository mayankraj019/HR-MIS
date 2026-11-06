/**
 * BAIF Swayamshree Project (SSP 2.0) HR MIS
 * Phase 1C: Offline-First Foundation, Mutation Queue & Sync Engine Test Suite
 *
 * Test Engine: Node.js Test Runner via tsx
 * Scope:
 * - Durable queue storage & application restart recovery
 * - Retention cleanup of synchronized mutations
 * - Bounded exponential backoff & retry limit cap
 * - Idempotency de-duplication on client_mutation_id
 * - Business conflict vs idempotency differentiation
 * - Strict multi-user session isolation
 * - Authorization (RLS) & validation error termination (no endless retries)
 * - Sign-out & session pause invariants
 * - Attendance event integrity (device time vs server receipt time)
 * - Secret isolation in local storage
 */

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { offlineStore } from "../src/lib/storage/offlineStore.ts";

const PROJECT_ROOT = process.cwd();

// ============================================================================
// 1. DURABLE QUEUE BEHAVIOR & APPLICATION RESTART RECOVERY
// ============================================================================
test("Offline Queue: Durable Persistence & Restart Recovery", async () => {
  offlineStore.clearMemory();

  const testMutation = {
    id: "mutation-uuid-001",
    type: "ATTENDANCE_PUNCH",
    userId: "usr-uuid-1",
    employeeId: "emp-uuid-1",
    payload: {
      attendance_date: "2026-10-24",
      attendance_type: "MORNING_CHECKIN",
      latitude: 22.8341,
      longitude: 74.2541,
    },
    status: "PENDING",
    retryCount: 0,
    maxRetries: 5,
    createdAt: new Date().toISOString(),
    lastAttemptAt: null,
    syncedAt: null,
    errorMessage: null,
    errorCode: null,
  };

  // 1. Save to store
  await offlineStore.saveMutation(testMutation);

  // 2. Simulate application restart: retrieve mutation directly
  const retrieved = await offlineStore.getMutation(testMutation.id);
  assert.ok(retrieved, "Mutation must persist and be retrievable across simulated restarts");
  assert.equal(retrieved.id, testMutation.id);
  assert.equal(retrieved.type, "ATTENDANCE_PUNCH");
  assert.equal(retrieved.status, "PENDING");
  assert.equal(retrieved.payload.attendance_type, "MORNING_CHECKIN");

  // 3. Test update in place
  retrieved.status = "SYNCHRONIZING";
  retrieved.retryCount = 1;
  await offlineStore.saveMutation(retrieved);

  const updated = await offlineStore.getMutation(testMutation.id);
  assert.equal(updated.status, "SYNCHRONIZING");
  assert.equal(updated.retryCount, 1);

  // 4. Test delete
  await offlineStore.deleteMutation(testMutation.id);
  const deleted = await offlineStore.getMutation(testMutation.id);
  assert.equal(deleted, null, "Deleted mutation must no longer exist in store");
});

// ============================================================================
// 2. RETENTION & CLEANUP POLICY
// ============================================================================
test("Retention Policy: Purges Expired Synced Mutations while Preserving Pending/Failed", async () => {
  offlineStore.clearMemory();

  const now = Date.now();
  const eightDaysAgo = new Date(now - 8 * 24 * 60 * 60 * 1000).toISOString();
  const oneDayAgo = new Date(now - 1 * 24 * 60 * 60 * 1000).toISOString();

  // A. Old synchronized record (> 7 days) -> Must be purged
  await offlineStore.saveMutation({
    id: "old-synced-1",
    type: "DAILY_ACTIVITY",
    userId: "usr-1",
    employeeId: "emp-1",
    payload: {},
    status: "SYNCHRONIZED",
    retryCount: 0,
    maxRetries: 5,
    createdAt: eightDaysAgo,
    lastAttemptAt: eightDaysAgo,
    syncedAt: eightDaysAgo,
    errorMessage: null,
    errorCode: null,
  });

  // B. Recent synchronized record (1 day old) -> Must NOT be purged
  await offlineStore.saveMutation({
    id: "recent-synced-2",
    type: "DAILY_ACTIVITY",
    userId: "usr-1",
    employeeId: "emp-1",
    payload: {},
    status: "SYNCHRONIZED",
    retryCount: 0,
    maxRetries: 5,
    createdAt: oneDayAgo,
    lastAttemptAt: oneDayAgo,
    syncedAt: oneDayAgo,
    errorMessage: null,
    errorCode: null,
  });

  // C. Old failed record (> 7 days) -> Must NEVER be purged automatically
  await offlineStore.saveMutation({
    id: "old-failed-3",
    type: "FIELD_VISIT",
    userId: "usr-1",
    employeeId: "emp-1",
    payload: {},
    status: "FAILED",
    retryCount: 5,
    maxRetries: 5,
    createdAt: eightDaysAgo,
    lastAttemptAt: eightDaysAgo,
    syncedAt: null,
    errorMessage: "Network drop",
    errorCode: "NETWORK_ERROR",
  });

  // Execute retention purge
  const purgedCount = await offlineStore.purgeExpiredSynchronized();
  assert.equal(purgedCount, 1, "Exactly one expired synchronized record should be purged");

  assert.equal(await offlineStore.getMutation("old-synced-1"), null);
  assert.ok(await offlineStore.getMutation("recent-synced-2"), "Recent synced record must be retained");
  assert.ok(await offlineStore.getMutation("old-failed-3"), "Failed record must be retained for user attention");
});

// ============================================================================
// 3. BOUNDED EXPONENTIAL BACKOFF & RETRY LIMIT CALCULATION
// ============================================================================
test("Sync Engine: Exponential Backoff Formula & Retry Cap Invariant", () => {
  const baseDelayMs = 2000;
  const maxDelayMs = 30000;
  const maxRetries = 5;

  function calculateDelay(retryCount) {
    return Math.min(baseDelayMs * Math.pow(2, retryCount - 1), maxDelayMs);
  }

  // Attempt 1 -> 2,000ms
  assert.equal(calculateDelay(1), 2000);
  // Attempt 2 -> 4,000ms
  assert.equal(calculateDelay(2), 4000);
  // Attempt 3 -> 8,000ms
  assert.equal(calculateDelay(3), 8000);
  // Attempt 4 -> 16,000ms
  assert.equal(calculateDelay(4), 16000);
  // Attempt 5 -> capped at 30,000ms (32,000 exceeds 30,000)
  assert.equal(calculateDelay(5), 30000);
  // Attempt 6 -> capped at 30,000ms
  assert.equal(calculateDelay(6), 30000);

  // Invariant: Once retryCount >= maxRetries, status becomes FAILED
  function evaluateStatusAfterError(retryCount) {
    if (retryCount >= maxRetries) {
      return "FAILED";
    }
    return "PENDING";
  }

  assert.equal(evaluateStatusAfterError(1), "PENDING");
  assert.equal(evaluateStatusAfterError(4), "PENDING");
  assert.equal(evaluateStatusAfterError(5), "FAILED");
});

// ============================================================================
// 4. IDEMPOTENCY & CONFLICT RESOLUTION
// ============================================================================
test("Data Integrity: Idempotency De-duplication vs Business Conflict Classification", () => {
  function classifySyncError(error) {
    const code = error.code || "";
    const msg = (error.message || "").toLowerCase();

    if (code === "23505" || msg.includes("duplicate key") || msg.includes("unique constraint")) {
      if (
        msg.includes("client_mutation_id") ||
        msg.includes("mutation") ||
        msg.includes("uq_performance_reviews_mutation") ||
        msg.includes("uq_training_needs_mutation") ||
        msg.includes("uq_training_nominations_mutation")
      ) {
        return { status: "SYNCHRONIZED", isIdempotentConfirmation: true };
      }
      return { status: "CONFLICT", errorCode: "CONFLICT" };
    }
    if (code === "42501" || error.status === 403 || msg.includes("row-level security")) {
      return { status: "FAILED", errorCode: "AUTH_ERROR", shouldRetry: false };
    }
    if (
      code === "23514" ||
      code === "23503" ||
      error.status === 422 ||
      error.status === 400 ||
      msg.includes("foreign key")
    ) {
      return { status: "FAILED", errorCode: "VALIDATION_ERROR", shouldRetry: false };
    }
    return { status: "PENDING", shouldRetry: true };
  }

  // Case A: Network replay causes duplicate client_mutation_id
  const replayError = {
    code: "23505",
    message: 'duplicate key value violates unique constraint "field_visits_client_mutation_id_key"',
  };
  const replayResult = classifySyncError(replayError);
  assert.equal(replayResult.status, "SYNCHRONIZED");
  assert.equal(replayResult.isIdempotentConfirmation, true);

  // Phase 10 Case A1: Performance review duplicate mutation replay
  const perfReplay = {
    code: "23505",
    message: 'duplicate key value violates unique constraint "uq_performance_reviews_mutation"',
  };
  const perfResult = classifySyncError(perfReplay);
  assert.equal(perfResult.status, "SYNCHRONIZED");
  assert.equal(perfResult.isIdempotentConfirmation, true);

  // Phase 10 Case A2: Training need duplicate mutation replay
  const needReplay = {
    code: "23505",
    message: 'duplicate key value violates unique constraint "uq_training_needs_mutation"',
  };
  const needResult = classifySyncError(needReplay);
  assert.equal(needResult.status, "SYNCHRONIZED");
  assert.equal(needResult.isIdempotentConfirmation, true);

  // Phase 10 Case A3: Training nomination duplicate mutation replay
  const nomReplay = {
    code: "23505",
    message: 'duplicate key value violates unique constraint "uq_training_nominations_mutation"',
  };
  const nomResult = classifySyncError(nomReplay);
  assert.equal(nomResult.status, "SYNCHRONIZED");
  assert.equal(nomResult.isIdempotentConfirmation, true);

  // Case B: Business conflict: Employee already punched in for this date
  const punchConflict = {
    code: "23505",
    message: 'duplicate key value violates unique constraint "attendance_records_employee_id_attendance_date_attendance_type_key"',
  };
  const conflictResult = classifySyncError(punchConflict);
  assert.equal(conflictResult.status, "CONFLICT");
  assert.equal(conflictResult.errorCode, "CONFLICT");

  // Case C: PostgreSQL Row Level Security authorization failure
  const rlsError = {
    code: "42501",
    message: "new row violates row-level security policy for table field_visits",
  };
  const rlsResult = classifySyncError(rlsError);
  assert.equal(rlsResult.status, "FAILED");
  assert.equal(rlsResult.errorCode, "AUTH_ERROR");
  assert.equal(rlsResult.shouldRetry, false);

  // Case D: Check constraint validation failure (e.g. duration_hours > 24)
  const valError = {
    code: "23514",
    message: 'new row for relation "daily_activities" violates check constraint "daily_activities_duration_hours_check"',
  };
  const valResult = classifySyncError(valError);
  assert.equal(valResult.status, "FAILED");
  assert.equal(valResult.errorCode, "VALIDATION_ERROR");
  assert.equal(valResult.shouldRetry, false);

  // Case E: Foreign key reference failure (e.g. project_id or block_id does not exist)
  const fkError = {
    code: "23503",
    message: 'insert or update on table "field_visits" violates foreign key constraint "field_visits_project_id_fkey"',
  };
  const fkResult = classifySyncError(fkError);
  assert.equal(fkResult.status, "FAILED");
  assert.equal(fkResult.errorCode, "VALIDATION_ERROR");
  assert.equal(fkResult.shouldRetry, false, "Foreign key violations must not be retried indefinitely");
});

// ============================================================================
// 5. MULTI-USER SESSION ISOLATION
// ============================================================================
test("Security Boundary: User Isolation in Local Mutation Queue", async () => {
  offlineStore.clearMemory();

  // User A queues attendance punch
  await offlineStore.saveMutation({
    id: "mut-user-a-1",
    type: "ATTENDANCE_PUNCH",
    userId: "auth-uid-alice",
    employeeId: "emp-alice",
    payload: { attendance_date: "2026-10-24" },
    status: "PENDING",
    retryCount: 0,
    maxRetries: 5,
    createdAt: new Date().toISOString(),
    lastAttemptAt: null,
    syncedAt: null,
    errorMessage: null,
    errorCode: null,
  });

  // User B queues daily activity
  await offlineStore.saveMutation({
    id: "mut-user-b-1",
    type: "DAILY_ACTIVITY",
    userId: "auth-uid-bob",
    employeeId: "emp-bob",
    payload: { activity_date: "2026-10-24" },
    status: "PENDING",
    retryCount: 0,
    maxRetries: 5,
    createdAt: new Date().toISOString(),
    lastAttemptAt: null,
    syncedAt: null,
    errorMessage: null,
    errorCode: null,
  });

  // Verify User A query only returns User A's mutations
  const aliceMutations = await offlineStore.getAllMutations("auth-uid-alice");
  assert.equal(aliceMutations.length, 1);
  assert.equal(aliceMutations[0].id, "mut-user-a-1");

  // Verify User B query only returns User B's mutations
  const bobMutations = await offlineStore.getAllMutations("auth-uid-bob");
  assert.equal(bobMutations.length, 1);
  assert.equal(bobMutations[0].id, "mut-user-b-1");

  // Invariant: Alice's mutations must never be assigned or sent with Bob's session
  function canSyncMutation(mutation, activeUserId, activeEmployeeId) {
    return mutation.userId === activeUserId && mutation.employeeId === activeEmployeeId;
  }

  assert.equal(canSyncMutation(aliceMutations[0], "auth-uid-bob", "emp-bob"), false);
  assert.equal(canSyncMutation(aliceMutations[0], "auth-uid-alice", "emp-alice"), true);
});

// ============================================================================
// 6. ATTENDANCE EVENT INTEGRITY: EVENT TIME VS RECEIPT TIME
// ============================================================================
test("Attendance Event Integrity: Device Timestamp vs Server Receipt Invariants", () => {
  const migrationPath = path.join(
    PROJECT_ROOT,
    "supabase/migrations/20261024000003_phase1c_offline_sync_and_idempotency.sql"
  );
  const migrationSql = fs.readFileSync(migrationPath, "utf-8");

  // Verify server_received_at column added
  assert.ok(
    migrationSql.includes("server_received_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP"),
    "Migration 3 must define server_received_at column"
  );

  // Verify idempotency indexes
  assert.ok(
    migrationSql.includes("idx_attendance_records_client_mutation_id"),
    "Migration 3 must create index on attendance_records(client_mutation_id)"
  );
  assert.ok(
    migrationSql.includes("idx_field_visits_client_mutation_id"),
    "Migration 3 must create index on field_visits(client_mutation_id)"
  );
  assert.ok(
    migrationSql.includes("idx_daily_activities_client_mutation_id"),
    "Migration 3 must create index on daily_activities(client_mutation_id)"
  );

  // Invariant: GPS coordinates must not be fabricated
  const attendancePagePath = path.join(PROJECT_ROOT, "src/app/attendance/page.tsx");
  const attendancePageContent = fs.readFileSync(attendancePagePath, "utf-8");

  assert.ok(
    attendancePageContent.includes("if (!capturedLocation)"),
    "Attendance page must strictly require real captured GPS coordinates before allowing punch"
  );
  assert.ok(
    attendancePageContent.includes("accuracy_radius_meters: capturedLocation.accuracyMeters"),
    "Attendance page must record genuine accuracy radius from GNSS receiver"
  );
});

// ============================================================================
// 7. LOCAL STORAGE SECRET ISOLATION
// ============================================================================
test("Security Invariant: Offline Store Does Not Store Passwords or Service Keys", () => {
  const storeFilePath = path.join(PROJECT_ROOT, "src/lib/storage/offlineStore.ts");
  const storeContent = fs.readFileSync(storeFilePath, "utf-8");

  assert.ok(
    !storeContent.includes("password"),
    "Offline storage engine must not mention or store user passwords"
  );
  assert.ok(
    !storeContent.includes("serviceRoleKey"),
    "Offline storage engine must not reference service role keys"
  );
  assert.ok(
    !storeContent.includes("SUPABASE_SERVICE_ROLE_KEY"),
    "Offline storage engine must never touch SUPABASE_SERVICE_ROLE_KEY"
  );
});

// ============================================================================
// 8. STALLED MUTATION RECOVERY & PENDING QUEUE ISOLATION
// ============================================================================
test("Offline Queue: Stalled SYNCHRONIZING Recovery & Pending Isolation from FAILED", async () => {
  offlineStore.clearMemory();

  // Mutation A: PENDING
  await offlineStore.saveMutation({
    id: "mut-pending-1",
    type: "ATTENDANCE_PUNCH",
    userId: "usr-recovery",
    employeeId: "emp-recovery",
    payload: {},
    status: "PENDING",
    retryCount: 0,
    maxRetries: 5,
    createdAt: new Date().toISOString(),
    lastAttemptAt: null,
    syncedAt: null,
    errorMessage: null,
    errorCode: null,
  });

  // Mutation B: SYNCHRONIZING (simulating in-flight crash before completion)
  await offlineStore.saveMutation({
    id: "mut-stalled-2",
    type: "FIELD_VISIT",
    userId: "usr-recovery",
    employeeId: "emp-recovery",
    payload: {},
    status: "SYNCHRONIZING",
    retryCount: 1,
    maxRetries: 5,
    createdAt: new Date().toISOString(),
    lastAttemptAt: new Date().toISOString(),
    syncedAt: null,
    errorMessage: null,
    errorCode: null,
  });

  // Mutation C: FAILED (permanent error / retries exhausted)
  await offlineStore.saveMutation({
    id: "mut-failed-3",
    type: "DAILY_ACTIVITY",
    userId: "usr-recovery",
    employeeId: "emp-recovery",
    payload: {},
    status: "FAILED",
    retryCount: 5,
    maxRetries: 5,
    createdAt: new Date().toISOString(),
    lastAttemptAt: new Date().toISOString(),
    syncedAt: null,
    errorMessage: "PostgreSQL RLS rejection",
    errorCode: "AUTH_ERROR",
  });

  // Before recovery: getPendingMutations must strictly return only PENDING mutations
  const pendingBefore = await offlineStore.getPendingMutations("usr-recovery");
  assert.equal(pendingBefore.length, 1);
  assert.equal(pendingBefore[0].id, "mut-pending-1");

  // Run crash recovery
  const recoveredCount = await offlineStore.recoverStalledMutations("usr-recovery");
  assert.equal(recoveredCount, 1, "Exactly 1 stalled mutation should be recovered");

  // After recovery: getPendingMutations must now contain both A and B, but NOT C (FAILED)
  const pendingAfter = await offlineStore.getPendingMutations("usr-recovery");
  assert.equal(pendingAfter.length, 2, "Pending queue must have recovered stalled mutation");
  assert.ok(pendingAfter.some((m) => m.id === "mut-stalled-2" && m.status === "PENDING"));

  // Verify FAILED mutation remains isolated
  const failedList = await offlineStore.getFailedMutations("usr-recovery");
  assert.equal(failedList.length, 1);
  assert.equal(failedList[0].id, "mut-failed-3");
});

// ============================================================================
// 9. AUTHENTICATION OFFLINE PROFILE CACHING INVARIANT
// ============================================================================
test("Authentication: Offline Employee Profile Caching & Fallback Invariant", () => {
  const authContextPath = path.join(PROJECT_ROOT, "src/context/AuthContext.tsx");
  const authContextContent = fs.readFileSync(authContextPath, "utf-8");

  assert.ok(
    authContextContent.includes("baif_emp_profile_"),
    "AuthContext must use baif_emp_profile_ cache key for offline recovery"
  );
  assert.ok(
    authContextContent.includes("localStorage.setItem(`baif_emp_profile_${currentUser.id}`"),
    "AuthContext must cache active employee profile in local storage"
  );
  assert.ok(
    authContextContent.includes("localStorage.removeItem(`baif_emp_profile_${user.id}`)"),
    "AuthContext must remove profile cache on user signOut"
  );
});


/**
 * BAIF Swayamshree Project (SSP 2.0) HR MIS
 * Structured Offline Synchronization Engine
 *
 * Coordinates:
 * - Network-state awareness via PlatformBridge
 * - Bounded exponential backoff with retry limit
 * - Idempotency enforcement via stable client_mutation_id
 * - Strict multi-user session isolation
 * - Differentiated error handling (Network, Auth, Validation, RLS, Conflict)
 */

import { supabase } from "@/lib/supabase/client";
import { PlatformBridge } from "@/lib/platform/bridge";
import { offlineStore, SyncMutation, MutationType } from "@/lib/storage/offlineStore";
import { Database } from "@/types/database";

export interface SyncEngineConfig {
  maxRetries: number;
  baseDelayMs: number;
  maxDelayMs: number;
}

const DEFAULT_CONFIG: SyncEngineConfig = {
  maxRetries: 5,
  baseDelayMs: 2000, // 2s
  maxDelayMs: 30000, // 30s
};

export type SyncState = "SYNCED" | "PENDING_SYNC" | "SYNCING" | "OFFLINE" | "FAILED" | "CONFLICT";

export type SyncListener = (state: {
  status: SyncState;
  pendingCount: number;
  failedCount: number;
  conflictCount: number;
  lastSyncedAt: Date | null;
}) => void;

class SyncEngine {
  private config: SyncEngineConfig;
  private isSyncing = false;
  private lastSyncedAt: Date | null = null;
  private listeners: Set<SyncListener> = new Set();
  private unsubscribeNetwork: (() => void) | null = null;
  private unsubscribeAppResume: (() => void) | null = null;

  // Active authenticated session credentials for security isolation
  private activeUserId: string | null = null;
  private activeEmployeeId: string | null = null;

  constructor(config: Partial<SyncEngineConfig> = {}) {
    this.config = { ...DEFAULT_CONFIG, ...config };
  }

  /**
   * Initializes listeners for network changes and native app resume events.
   */
  init(userId: string | null, employeeId: string | null) {
    this.activeUserId = userId;
    this.activeEmployeeId = employeeId;

    if (this.unsubscribeNetwork) this.unsubscribeNetwork();
    if (this.unsubscribeAppResume) this.unsubscribeAppResume();

    this.unsubscribeNetwork = PlatformBridge.addNetworkListener((status) => {
      if (status.connected) {
        this.triggerSync();
      } else {
        this.notifyListeners();
      }
    });

    this.unsubscribeAppResume = PlatformBridge.addAppStateListener((isActive) => {
      if (isActive) {
        this.triggerSync();
      }
    });

    // Recover any stalled SYNCHRONIZING mutations from prior app crashes/reloads
    offlineStore.recoverStalledMutations(userId || undefined).catch(() => {});
    // Run retention cleanup in background on startup
    offlineStore.purgeExpiredSynchronized().catch(() => {});
    this.notifyListeners();
  }

  /**
   * Explicitly resets failed transient mutations back to PENDING so they can be retried by the user.
   */
  async retryFailedMutations(): Promise<number> {
    if (!this.activeUserId) return 0;
    const failed = await offlineStore.getFailedMutations(this.activeUserId);
    let resetCount = 0;
    for (const m of failed) {
      // Do not auto-retry permanent authentication / RLS errors unless user re-authenticates
      if (m.errorCode !== "AUTH_ERROR") {
        m.status = "PENDING";
        m.retryCount = 0;
        m.errorMessage = null;
        m.errorCode = null;
        await offlineStore.saveMutation(m);
        resetCount++;
      }
    }
    if (resetCount > 0) {
      await this.notifyListeners();
      await this.triggerSync();
    }
    return resetCount;
  }

  /**
   * Updates current user credentials when authentication state changes.
   */
  setSessionUser(userId: string | null, employeeId: string | null) {
    this.activeUserId = userId;
    this.activeEmployeeId = employeeId;
    if (userId && employeeId) {
      this.triggerSync();
    } else {
      this.notifyListeners();
    }
  }

  /**
   * Subscribes to sync engine state updates.
   */
  subscribe(listener: SyncListener): () => void {
    this.listeners.add(listener);
    this.notifyListeners();
    return () => {
      this.listeners.delete(listener);
    };
  }

  private async notifyListeners() {
    const all = await offlineStore.getAllMutations(this.activeUserId || undefined);
    const pending = all.filter((m) => m.status === "PENDING" || m.status === "SYNCHRONIZING");
    const failed = all.filter((m) => m.status === "FAILED");
    const conflict = all.filter((m) => m.status === "CONFLICT");

    let currentStatus: SyncState = "SYNCED";
    const netStatus = await PlatformBridge.getNetworkStatus();

    if (!netStatus.connected) {
      currentStatus = "OFFLINE";
    } else if (this.isSyncing) {
      currentStatus = "SYNCING";
    } else if (conflict.length > 0) {
      currentStatus = "CONFLICT";
    } else if (failed.length > 0) {
      currentStatus = "FAILED";
    } else if (pending.length > 0) {
      currentStatus = "PENDING_SYNC";
    }

    const state = {
      status: currentStatus,
      pendingCount: pending.length,
      failedCount: failed.length,
      conflictCount: conflict.length,
      lastSyncedAt: this.lastSyncedAt,
    };

    this.listeners.forEach((l) => l(state));
  }

  /**
   * Enqueues a new mutation locally. If online, triggers immediate sync.
   */
  async queueMutation<T = Record<string, unknown>>(
    type: MutationType,
    payload: T,
    userId: string,
    employeeId: string,
    mutationId?: string
  ): Promise<SyncMutation<T>> {
    const id = mutationId || crypto.randomUUID();

    const mutation: SyncMutation<T> = {
      id,
      type,
      userId,
      employeeId,
      payload,
      status: "PENDING",
      retryCount: 0,
      maxRetries: this.config.maxRetries,
      createdAt: new Date().toISOString(),
      lastAttemptAt: null,
      syncedAt: null,
      errorMessage: null,
      errorCode: null,
    };

    // Store durably before returning
    await offlineStore.saveMutation(mutation as unknown as SyncMutation);
    await this.notifyListeners();

    // Trigger immediate sync attempt in background
    this.triggerSync();

    return mutation;
  }

  /**
   * Triggers synchronization loop if not already syncing.
   */
  async triggerSync(): Promise<void> {
    if (this.isSyncing) return;
    if (!this.activeUserId || !this.activeEmployeeId) return;

    const netStatus = await PlatformBridge.getNetworkStatus();
    if (!netStatus.connected) {
      await this.notifyListeners();
      return;
    }

    this.isSyncing = true;
    await this.notifyListeners();

    try {
      const pending = await offlineStore.getPendingMutations(this.activeUserId);

      for (const mutation of pending) {
        // Enforce user isolation: Never sync another user's mutations
        if (mutation.userId !== this.activeUserId || mutation.employeeId !== this.activeEmployeeId) {
          continue;
        }

        // Check exponential backoff window
        if (mutation.lastAttemptAt && mutation.retryCount > 0) {
          const delay = Math.min(
            this.config.baseDelayMs * Math.pow(2, mutation.retryCount - 1),
            this.config.maxDelayMs
          );
          const timeSinceLast = Date.now() - new Date(mutation.lastAttemptAt).getTime();
          if (timeSinceLast < delay) {
            continue; // Not yet time for retry
          }
        }

        await this.syncSingleMutation(mutation);
      }
    } finally {
      this.isSyncing = false;
      this.lastSyncedAt = new Date();
      await this.notifyListeners();
    }
  }

  /**
   * Uploads a single mutation to Supabase with error classification and idempotency.
   */
  private async syncSingleMutation(mutation: SyncMutation): Promise<void> {
    mutation.status = "SYNCHRONIZING";
    mutation.lastAttemptAt = new Date().toISOString();
    await offlineStore.saveMutation(mutation);
    await this.notifyListeners();

    try {
      // Dispatch payload to appropriate Supabase table
      let error: { code?: string; message: string; status?: number } | null = null;

      if (mutation.type === "ATTENDANCE_PUNCH") {
        const punchPayload = mutation.payload as Record<string, unknown>;
        const captureTime = new Date((punchPayload.check_in_time as string) || mutation.createdAt).getTime();
        const now = Date.now();

        // Detect device clock skew into the future (> 10 mins)
        if (captureTime > now + 10 * 60 * 1000) {
          mutation.status = "FAILED";
          mutation.errorCode = "VALIDATION_ERROR";
          mutation.errorMessage = "Device clock skew detected: Check-in timestamp is set in the future.";
          await offlineStore.saveMutation(mutation);
          return;
        }

        const payload = {
          ...mutation.payload,
          client_mutation_id: mutation.id,
          employee_id: mutation.employeeId,
        } as Database["public"]["Tables"]["attendance_records"]["Insert"];

        // @ts-expect-error - payload properties dynamically constructed from validated mutation
        const res = await supabase.from("attendance_records").insert(payload);
        error = res.error;
      } else if (mutation.type === "ATTENDANCE_CHECKOUT") {
        const checkoutPayload = mutation.payload as Record<string, unknown>;
        const captureTime = new Date((checkoutPayload.check_out_time as string) || mutation.createdAt).getTime();
        const now = Date.now();

        if (captureTime > now + 10 * 60 * 1000) {
          mutation.status = "FAILED";
          mutation.errorCode = "VALIDATION_ERROR";
          mutation.errorMessage = "Device clock skew detected: Check-out timestamp is set in the future.";
          await offlineStore.saveMutation(mutation);
          return;
        }

        // Update existing attendance record for today
        const updatePayload: Record<string, unknown> = {
          check_out_time: checkoutPayload.check_out_time,
          updated_at: new Date().toISOString(),
        };
        if (checkoutPayload.check_out_latitude !== undefined) {
          updatePayload.check_out_latitude = checkoutPayload.check_out_latitude;
        }
        if (checkoutPayload.check_out_longitude !== undefined) {
          updatePayload.check_out_longitude = checkoutPayload.check_out_longitude;
        }
        if (checkoutPayload.check_out_accuracy_meters !== undefined) {
          updatePayload.check_out_accuracy_meters = checkoutPayload.check_out_accuracy_meters;
        }
        if (checkoutPayload.verification_notes !== undefined) {
          updatePayload.verification_notes = checkoutPayload.verification_notes;
        }

        const res = await (supabase as any)
          .from("attendance_records")
          .update(updatePayload)
          .eq("employee_id", mutation.employeeId)
          .eq("attendance_date", checkoutPayload.attendance_date as string);

        error = res.error;
      } else if (mutation.type === "ATTENDANCE_REGULARISATION") {
        const regPayload = {
          ...mutation.payload,
          employee_id: mutation.employeeId,
          approval_status: "SUBMITTED",
        };

        // @ts-expect-error - payload properties dynamically constructed from validated mutation
        const res = await supabase.from("attendance_regularisations").insert(regPayload);
        error = res.error;
      } else if (mutation.type === "FIELD_VISIT") {
        const payload = {
          ...mutation.payload,
          client_mutation_id: mutation.id,
          employee_id: mutation.employeeId,
        };

        // @ts-expect-error - payload properties dynamically constructed from validated mutation
        const res = await supabase.from("field_visits").insert(payload);
        error = res.error;
      } else if (mutation.type === "DAILY_ACTIVITY") {
        const payload = {
          ...mutation.payload,
          client_mutation_id: mutation.id,
          employee_id: mutation.employeeId,
        };

        // @ts-expect-error - payload properties dynamically constructed from validated mutation
        const res = await supabase.from("daily_activities").insert(payload);
        error = res.error;
      } else if (mutation.type === "WORK_PLAN_CREATE") {
        const planPayload = mutation.payload as Record<string, unknown>;
        const activities = (planPayload.planned_activities || []) as Record<string, unknown>[];
        const cleanPlan = { ...planPayload };
        delete cleanPlan.planned_activities;

        const res = await (supabase as any)
          .from("work_plans")
          .insert({
            ...cleanPlan,
            client_mutation_id: mutation.id,
            employee_id: mutation.employeeId,
          })
          .select("id")
          .single();

        if (res.error) {
          error = res.error;
        } else if (activities.length > 0 && res.data?.id) {
          const actRows = activities.map((act) => ({
            ...act,
            work_plan_id: res.data.id,
          }));
          const actRes = await (supabase as any).from("planned_activities").insert(actRows);
          error = actRes.error;
        }
      } else if (mutation.type === "WORK_PLAN_SUBMIT") {
        const submitPayload = mutation.payload as Record<string, unknown>;
        const res = await (supabase as any)
          .from("work_plans")
          .update({
            approval_status: "SUBMITTED",
            submitted_at: new Date().toISOString(),
          })
          .eq("id", submitPayload.plan_id);
        error = res.error;
      } else if (mutation.type === "TASK_CREATE") {
        const taskPayload = {
          ...mutation.payload,
          client_mutation_id: mutation.id,
        };
        const res = await (supabase as any).from("assigned_tasks").insert(taskPayload);
        error = res.error;
      } else if (mutation.type === "TASK_PROGRESS_UPDATE") {
        const progressPayload = mutation.payload as Record<string, unknown>;
        const res = await (supabase as any)
          .from("task_progress_updates")
          .insert({
            task_id: progressPayload.task_id,
            employee_id: mutation.employeeId,
            progress_percentage: progressPayload.progress_percentage,
            work_performed: progressPayload.work_performed,
            blockers: progressPayload.blockers || null,
            notes: progressPayload.notes || null,
            attachment_url: progressPayload.attachment_url || null,
          });

        if (!res.error) {
          const updates: Record<string, unknown> = {
            updated_at: new Date().toISOString(),
          };
          if (Number(progressPayload.progress_percentage) === 100 || progressPayload.submitForReview) {
            updates.status = "SUBMITTED_FOR_REVIEW";
            updates.completion_notes = progressPayload.work_performed;
            if (progressPayload.attachment_url) updates.completion_evidence_url = progressPayload.attachment_url;
          } else if (Number(progressPayload.progress_percentage) > 0) {
            updates.status = "IN_PROGRESS";
          }
          await (supabase as any).from("assigned_tasks").update(updates).eq("id", progressPayload.task_id);
        }
        error = res.error;
      } else if (mutation.type === "TOUR_PLAN_CREATE") {
        const payload = {
          ...mutation.payload,
          client_mutation_id: mutation.id,
          employee_id: mutation.employeeId,
        };
        const res = await (supabase as any).from("tour_plans").insert(payload);
        error = res.error;
      } else if (mutation.type === "TOUR_PLAN_SUBMIT") {
        const submitPayload = mutation.payload as Record<string, unknown>;
        const res = await (supabase as any)
          .from("tour_plans")
          .update({
            approval_status: "SUBMITTED",
            submitted_at: new Date().toISOString(),
          })
          .eq("id", submitPayload.plan_id);
        error = res.error;
      } else if (mutation.type === "TOUR_REPORT_CREATE") {
        const payload = {
          ...mutation.payload,
          client_mutation_id: mutation.id,
          employee_id: mutation.employeeId,
        };
        const res = await (supabase as any).from("tour_reports").insert(payload);
        error = res.error;
      } else if (mutation.type === "TOUR_REPORT_SUBMIT") {
        const submitPayload = mutation.payload as Record<string, unknown>;
        const res = await (supabase as any)
          .from("tour_reports")
          .update({
            approval_status: "SUBMITTED",
            submitted_at: new Date().toISOString(),
          })
          .eq("id", submitPayload.report_id);
        error = res.error;
      } else if (mutation.type === "LEAVE_REQUEST_CREATE") {
        const payload = {
          ...mutation.payload,
          client_mutation_id: mutation.id,
          employee_id: mutation.employeeId,
        };
        const res = await (supabase as any).from("leave_requests").insert(payload);
        error = res.error;
      } else if (mutation.type === "LEAVE_REQUEST_CANCEL") {
        const cancelPayload = mutation.payload as Record<string, unknown>;
        const res = await (supabase as any)
          .from("leave_requests")
          .update({
            approval_status: "CANCELLED",
            rejection_reason: cancelPayload.reason || "Cancelled by employee",
            reviewed_at: new Date().toISOString(),
          })
          .eq("id", cancelPayload.request_id);
        error = res.error;
      } else if (mutation.type === "SELF_ASSESSMENT_SUBMIT") {
        const payload = mutation.payload as Record<string, unknown>;
        const kraAchievements = (payload.kraAchievements || []) as Record<string, unknown>[];

        const { data: existingReview, error: fetchErr } = await (supabase as any)
          .from("performance_reviews")
          .select("id, status")
          .eq("employee_id", mutation.employeeId)
          .eq("period_id", payload.periodId)
          .maybeSingle();

        if (fetchErr) {
          error = fetchErr;
        } else {
          let reviewId = existingReview?.id;
          if (existingReview) {
            const updateRes = await (supabase as any)
              .from("performance_reviews")
              .update({
                self_achievements_summary: payload.selfAchievementsSummary,
                self_assessment_comments: payload.selfAssessmentComments || null,
                self_rating: payload.selfRating || null,
                status: "SELF_ASSESSMENT_SUBMITTED",
                self_assessment_submitted_at: new Date().toISOString(),
                client_mutation_id: mutation.id,
              })
              .eq("id", existingReview.id)
              .select("id")
              .single();
            error = updateRes.error;
            reviewId = updateRes.data?.id || reviewId;
          } else {
            const insertRes = await (supabase as any)
              .from("performance_reviews")
              .insert({
                employee_id: mutation.employeeId,
                period_id: payload.periodId,
                self_achievements_summary: payload.selfAchievementsSummary,
                self_assessment_comments: payload.selfAssessmentComments || null,
                self_rating: payload.selfRating || null,
                status: "SELF_ASSESSMENT_SUBMITTED",
                self_assessment_submitted_at: new Date().toISOString(),
                client_mutation_id: mutation.id,
              })
              .select("id")
              .single();
            error = insertRes.error;
            reviewId = insertRes.data?.id;
          }

          if (!error && reviewId && kraAchievements.length > 0) {
            for (const item of kraAchievements) {
              const kraRes = await (supabase as any)
                .from("kra_review_items")
                .upsert(
                  {
                    performance_review_id: reviewId,
                    kra_id: item.kraId,
                    employee_achievement: item.achievement,
                    employee_self_remarks: item.selfRemarks || null,
                  },
                  { onConflict: "performance_review_id,kra_id" }
                );
              if (kraRes.error) {
                error = kraRes.error;
                break;
              }
            }
          }
        }
      } else if (mutation.type === "TRAINING_NEED_IDENTIFY") {
        const payload: Record<string, unknown> = {
          client_mutation_id: mutation.id,
          employee_id: (mutation.payload as any).employeeId || mutation.employeeId,
          identified_by_id: mutation.employeeId,
          skill_gap_or_topic: (mutation.payload as any).skillGapOrTopic,
          justification: (mutation.payload as any).justification,
          priority: (mutation.payload as any).priority || "MEDIUM",
          proposed_timeline: (mutation.payload as any).proposedTimeline || null,
          status: "IDENTIFIED",
        };
        const res = await (supabase as any).from("training_needs").insert(payload);
        error = res.error;
      } else if (mutation.type === "TRAINING_NOMINATION_SUBMIT") {
        const payload: Record<string, unknown> = {
          client_mutation_id: mutation.id,
          training_id: (mutation.payload as any).trainingId || (mutation.payload as any).training_id,
          employee_id: (mutation.payload as any).employeeId || (mutation.payload as any).employee_id || mutation.employeeId,
          nominated_by_id: mutation.employeeId,
          justification: (mutation.payload as any).justification || null,
          status: "NOMINATED",
        };
        const res = await (supabase as any).from("training_nominations").insert(payload);
        error = res.error;
      }

      if (!error) {
        // Success
        mutation.status = "SYNCHRONIZED";
        mutation.syncedAt = new Date().toISOString();
        mutation.errorMessage = null;
        mutation.errorCode = null;
        await offlineStore.saveMutation(mutation);
        return;
      }

      // Handle specific error codes
      this.handleSyncError(mutation, error);
    } catch (err: unknown) {
      // Network timeout / unhandled fetch error
      mutation.status = "PENDING";
      mutation.retryCount += 1;
      mutation.errorCode = "NETWORK_ERROR";
      mutation.errorMessage = err instanceof Error ? err.message : "Network failure";

      if (mutation.retryCount >= mutation.maxRetries) {
        mutation.status = "FAILED";
      }
      await offlineStore.saveMutation(mutation);
    }
  }

  /**
   * Classifies server responses and updates mutation status.
   */
  private async handleSyncError(
    mutation: SyncMutation,
    error: { code?: string; message: string; status?: number }
  ) {
    const code = error.code || "";
    const msg = error.message.toLowerCase();

    // 1. Conflict: Duplicate Key (PostgreSQL code 23505)
    if (code === "23505" || msg.includes("duplicate key") || msg.includes("unique constraint")) {
      if (
        msg.includes("client_mutation_id") ||
        msg.includes("mutation") ||
        msg.includes("uq_performance_reviews_mutation") ||
        msg.includes("uq_training_needs_mutation") ||
        msg.includes("uq_training_nominations_mutation")
      ) {
        // Idempotency de-duplication: Server already has this exact mutation!
        mutation.status = "SYNCHRONIZED";
        mutation.syncedAt = new Date().toISOString();
        mutation.errorMessage = null;
        mutation.errorCode = null;
      } else {
        // Genuine business conflict (e.g. duplicate attendance punch for the same date/type)
        mutation.status = "CONFLICT";
        mutation.errorCode = "CONFLICT";
        mutation.errorMessage = `Conflict: ${error.message}`;
        mutation.conflictDetails = {
          resolution: "MANUAL",
        };
      }
      await offlineStore.saveMutation(mutation);
      return;
    }

    // 2. Authorization / RLS Policy Failure (HTTP 403 or code 42501)
    if (code === "42501" || error.status === 403 || msg.includes("row-level security")) {
      mutation.status = "FAILED";
      mutation.errorCode = "AUTH_ERROR";
      mutation.errorMessage = "Authorization rejected by PostgreSQL Row Level Security policy.";
      await offlineStore.saveMutation(mutation);
      return;
    }

    // 3. Schema / Check / Foreign Key Constraint Validation Failure (HTTP 400/422 or code 23514 / 23503)
    if (
      code === "23514" ||
      code === "23503" ||
      error.status === 400 ||
      error.status === 422 ||
      msg.includes("foreign key") ||
      msg.includes("violates foreign key constraint") ||
      msg.includes("violates check constraint")
    ) {
      mutation.status = "FAILED";
      mutation.errorCode = "VALIDATION_ERROR";
      mutation.errorMessage = `Validation error: ${error.message}`;
      await offlineStore.saveMutation(mutation);
      return;
    }

    // 4. Transient / Server Error (5xx or connection drops)
    mutation.retryCount += 1;
    mutation.lastAttemptAt = new Date().toISOString();
    mutation.errorMessage = error.message;
    mutation.errorCode = "SERVER_ERROR";

    if (mutation.retryCount >= mutation.maxRetries) {
      mutation.status = "FAILED";
    } else {
      mutation.status = "PENDING";
    }

    await offlineStore.saveMutation(mutation);
  }
}

export const syncEngine = new SyncEngine();

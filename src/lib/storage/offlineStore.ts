/**
 * BAIF Swayamshree Project (SSP 2.0) HR MIS
 * Durable Local Offline Storage & Mutation Queue Engine
 *
 * Provides transaction-safe, restart-durable persistence across Web Browsers
 * and Native Capacitor Mobile WebViews (iOS WKWebView / Android WebView).
 *
 * Security & Data Invariant:
 * - NEVER stores auth credentials, service-role keys, or unnecessary sensitive PII.
 * - Enforces record retention and automatic cleanup for synchronized entries.
 * - Throws on storage failure to prevent falsely reporting successful local persistence.
 */

export type MutationType =
  | "ATTENDANCE_PUNCH"
  | "ATTENDANCE_CHECKOUT"
  | "ATTENDANCE_REGULARISATION"
  | "FIELD_VISIT"
  | "DAILY_ACTIVITY"
  | "WORK_PLAN_CREATE"
  | "WORK_PLAN_SUBMIT"
  | "TASK_CREATE"
  | "TASK_PROGRESS_UPDATE"
  | "TOUR_PLAN_CREATE"
  | "TOUR_PLAN_SUBMIT"
  | "TOUR_REPORT_CREATE"
  | "TOUR_REPORT_SUBMIT"
  | "LEAVE_REQUEST_CREATE"
  | "LEAVE_REQUEST_CANCEL"
  | "SELF_ASSESSMENT_SUBMIT"
  | "TRAINING_NEED_IDENTIFY"
  | "TRAINING_NOMINATION_SUBMIT";

export type MutationStatus =
  | "PENDING"
  | "SYNCHRONIZING"
  | "SYNCHRONIZED"
  | "FAILED"
  | "CONFLICT";

export interface SyncMutation<T = Record<string, unknown>> {
  id: string; // Stable UUID matching client_mutation_id
  type: MutationType;
  userId: string; // Authenticated Supabase Auth UID
  employeeId: string; // Linked public.employees ID
  payload: T; // Structured operation payload
  status: MutationStatus;
  retryCount: number;
  maxRetries: number;
  createdAt: string; // ISO string
  lastAttemptAt: string | null; // ISO string
  syncedAt: string | null; // ISO string
  errorMessage: string | null;
  errorCode: string | null; // 'NETWORK_ERROR' | 'AUTH_ERROR' | 'VALIDATION_ERROR' | 'CONFLICT' | 'SERVER_ERROR'
  conflictDetails?: {
    serverRecord?: unknown;
    resolution?: "CLIENT_WINS" | "SERVER_WINS" | "MANUAL";
  };
}

const DB_NAME = "baif_hrmis_offline_db";
const DB_VERSION = 1;
const STORE_MUTATIONS = "mutations";
const RETENTION_MS = 7 * 24 * 60 * 60 * 1000; // 7 days retention for synchronized entries

class OfflineStore {
  private dbPromise: Promise<IDBDatabase> | null = null;
  private memoryFallback: Map<string, SyncMutation> = new Map();

  private isIndexedDbAvailable(): boolean {
    return typeof window !== "undefined" && "indexedDB" in window;
  }

  private getDB(): Promise<IDBDatabase> {
    if (!this.isIndexedDbAvailable()) {
      return Promise.reject(new Error("IndexedDB is not available in current environment."));
    }

    if (this.dbPromise) {
      return this.dbPromise;
    }

    this.dbPromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);

      request.onupgradeneeded = (event) => {
        const db = (event.target as IDBOpenDBRequest).result;
        if (!db.objectStoreNames.contains(STORE_MUTATIONS)) {
          const store = db.createObjectStore(STORE_MUTATIONS, { keyPath: "id" });
          store.createIndex("status", "status", { unique: false });
          store.createIndex("userId", "userId", { unique: false });
          store.createIndex("employeeId", "employeeId", { unique: false });
          store.createIndex("createdAt", "createdAt", { unique: false });
        }
      };

      request.onsuccess = () => {
        resolve(request.result);
      };

      request.onerror = () => {
        this.dbPromise = null;
        reject(request.error || new Error("Failed to open IndexedDB"));
      };

      request.onblocked = () => {
        this.dbPromise = null;
        console.warn("[OfflineStore] IndexedDB open request blocked.");
      };
    });

    return this.dbPromise;
  }

  /**
   * Persists a new or updated mutation record into durable storage.
   * Throws if storage fails to guarantee truthful feedback.
   */
  async saveMutation<T = Record<string, unknown>>(mutation: SyncMutation<T>): Promise<void> {
    if (!mutation.id) {
      throw new Error("Cannot save mutation without a stable unique identifier (client_mutation_id).");
    }

    if (!this.isIndexedDbAvailable()) {
      // Memory fallback for Node.js / test environments
      this.memoryFallback.set(mutation.id, mutation as unknown as SyncMutation);
      return;
    }

    try {
      const db = await this.getDB();
      return new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_MUTATIONS, "readwrite");
        const store = tx.objectStore(STORE_MUTATIONS);
        const req = store.put(mutation);

        req.onsuccess = () => resolve();
        req.onerror = () => reject(req.error || new Error("Failed to save mutation."));
      });
    } catch (err) {
      // If IndexedDB fails (e.g. private mode quota), fallback to localStorage safely
      try {
        localStorage.setItem(`baif_mut_${mutation.id}`, JSON.stringify(mutation));
      } catch (localErr) {
        throw new Error(
          `Durable persistence failure: ${err instanceof Error ? err.message : String(err)}`
        );
      }
    }
  }

  /**
   * Retrieves a mutation by its unique client_mutation_id.
   */
  async getMutation(id: string): Promise<SyncMutation | null> {
    if (!this.isIndexedDbAvailable()) {
      return this.memoryFallback.get(id) || null;
    }

    try {
      const db = await this.getDB();
      return new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_MUTATIONS, "readonly");
        const store = tx.objectStore(STORE_MUTATIONS);
        const req = store.get(id);

        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => reject(req.error || new Error("Failed to get mutation."));
      });
    } catch {
      const item = localStorage.getItem(`baif_mut_${id}`);
      return item ? JSON.parse(item) : null;
    }
  }

  /**
   * Returns all mutations currently in the queue, optionally filtered by user ID.
   */
  async getAllMutations(userId?: string): Promise<SyncMutation[]> {
    if (!this.isIndexedDbAvailable()) {
      const all = Array.from(this.memoryFallback.values());
      return userId ? all.filter((m) => m.userId === userId) : all;
    }

    try {
      const db = await this.getDB();
      return new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_MUTATIONS, "readonly");
        const store = tx.objectStore(STORE_MUTATIONS);
        const req = store.getAll();

        req.onsuccess = () => {
          const results: SyncMutation[] = req.result || [];
          resolve(userId ? results.filter((m) => m.userId === userId) : results);
        };
        req.onerror = () => reject(req.error || new Error("Failed to load mutations."));
      });
    } catch {
      // Fallback
      const results: SyncMutation[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && key.startsWith("baif_mut_")) {
          try {
            const item = JSON.parse(localStorage.getItem(key) || "{}");
            if (!userId || item.userId === userId) {
              results.push(item);
            }
          } catch {
            // Ignore corrupted entries
          }
        }
      }
      return results;
    }
  }

  /**
   * Returns pending mutations awaiting synchronization.
   * Excludes FAILED and CONFLICT mutations to prevent endless automated retries.
   */
  async getPendingMutations(userId?: string): Promise<SyncMutation[]> {
    const all = await this.getAllMutations(userId);
    return all.filter((m) => m.status === "PENDING");
  }

  /**
   * Returns failed mutations requiring manual review or explicit user retry.
   */
  async getFailedMutations(userId?: string): Promise<SyncMutation[]> {
    const all = await this.getAllMutations(userId);
    return all.filter((m) => m.status === "FAILED");
  }

  /**
   * Recovers any mutations left in 'SYNCHRONIZING' state (e.g. from an app crash / kill mid-flight)
   * by resetting them to 'PENDING'.
   */
  async recoverStalledMutations(userId?: string): Promise<number> {
    const all = await this.getAllMutations(userId);
    let recovered = 0;
    for (const m of all) {
      if (m.status === "SYNCHRONIZING") {
        m.status = "PENDING";
        await this.saveMutation(m);
        recovered++;
      }
    }
    return recovered;
  }

  /**
   * Permanently deletes a mutation from the store.
   * Ensures cleanup of both IndexedDB and localStorage fallback.
   */
  async deleteMutation(id: string): Promise<void> {
    if (!this.isIndexedDbAvailable()) {
      this.memoryFallback.delete(id);
      return;
    }

    try {
      const db = await this.getDB();
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_MUTATIONS, "readwrite");
        const store = tx.objectStore(STORE_MUTATIONS);
        const req = store.delete(id);

        req.onsuccess = () => resolve();
        req.onerror = () => reject(req.error || new Error("Failed to delete mutation."));
      });
    } catch {
      // Ignore IndexedDB error and proceed to localStorage cleanup
    } finally {
      try {
        localStorage.removeItem(`baif_mut_${id}`);
      } catch {
        // Ignore fallback cleanup errors
      }
    }
  }

  /**
   * Enforces retention policy: purges synchronized records older than RETENTION_MS (7 days).
   * Never purges failed, pending, or conflict records.
   */
  async purgeExpiredSynchronized(): Promise<number> {
    const all = await this.getAllMutations();
    const now = Date.now();
    let purgedCount = 0;

    for (const m of all) {
      if (m.status === "SYNCHRONIZED" && m.syncedAt) {
        const syncedTime = new Date(m.syncedAt).getTime();
        if (now - syncedTime > RETENTION_MS) {
          await this.deleteMutation(m.id);
          purgedCount++;
        }
      }
    }

    return purgedCount;
  }

  /**
   * Clears in-memory storage (used strictly in test setups).
   */
  clearMemory(): void {
    this.memoryFallback.clear();
  }
}

export const offlineStore = new OfflineStore();

"use client";

import React, { createContext, useContext, useEffect, useState, useCallback, useMemo } from "react";
import { syncEngine, SyncState } from "@/lib/sync/syncEngine";
import { MutationType, SyncMutation } from "@/lib/storage/offlineStore";
import { useAuth } from "./AuthContext";

export interface SyncContextType {
  syncStatus: SyncState;
  pendingCount: number;
  failedCount: number;
  conflictCount: number;
  lastSyncedAt: Date | null;
  syncNow: () => Promise<void>;
  retryFailed: () => Promise<number>;
  queueMutation: <T = Record<string, unknown>>(
    type: MutationType,
    payload: T,
    customId?: string
  ) => Promise<SyncMutation<T>>;
}

const SyncContext = createContext<SyncContextType | undefined>(undefined);

export function SyncProvider({ children }: { children: React.ReactNode }) {
  const { user, employee, status: authStatus } = useAuth();

  const [syncStatus, setSyncStatus] = useState<SyncState>("SYNCED");
  const [pendingCount, setPendingCount] = useState<number>(0);
  const [failedCount, setFailedCount] = useState<number>(0);
  const [conflictCount, setConflictCount] = useState<number>(0);
  const [lastSyncedAt, setLastSyncedAt] = useState<Date | null>(null);

  // Sync active user identity into the sync engine for multi-user security isolation
  useEffect(() => {
    if (authStatus === "AUTHENTICATED" && user && employee) {
      syncEngine.init(user.id, employee.id);
    } else {
      syncEngine.setSessionUser(null, null);
    }
  }, [authStatus, user, employee]);

  // Subscribe to real engine state updates
  useEffect(() => {
    const unsubscribe = syncEngine.subscribe((state) => {
      setSyncStatus(state.status);
      setPendingCount(state.pendingCount);
      setFailedCount(state.failedCount);
      setConflictCount(state.conflictCount);
      setLastSyncedAt(state.lastSyncedAt);
    });

    return unsubscribe;
  }, []);

  const syncNow = useCallback(async () => {
    await syncEngine.triggerSync();
  }, []);

  const retryFailed = useCallback(async () => {
    return await syncEngine.retryFailedMutations();
  }, []);

  const queueMutation = useCallback(
    async <T = Record<string, unknown>>(
      type: MutationType,
      payload: T,
      customId?: string
    ): Promise<SyncMutation<T>> => {
      if (!user || !employee) {
        throw new Error("Cannot queue an authenticated mutation without an active session.");
      }
      return await syncEngine.queueMutation(type, payload, user.id, employee.id, customId);
    },
    [user, employee]
  );

  const contextValue = useMemo<SyncContextType>(
    () => ({
      syncStatus,
      pendingCount,
      failedCount,
      conflictCount,
      lastSyncedAt,
      syncNow,
      retryFailed,
      queueMutation,
    }),
    [syncStatus, pendingCount, failedCount, conflictCount, lastSyncedAt, syncNow, retryFailed, queueMutation]
  );

  return <SyncContext.Provider value={contextValue}>{children}</SyncContext.Provider>;
}

export function useSync(): SyncContextType {
  const context = useContext(SyncContext);
  if (!context) {
    throw new Error("useSync must be used within a SyncProvider");
  }
  return context;
}

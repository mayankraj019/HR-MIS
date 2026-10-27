"use client";

import React, { useState, useEffect } from "react";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { useSync } from "@/context/SyncContext";
import { offlineStore, SyncMutation } from "@/lib/storage/offlineStore";
import { syncEngine } from "@/lib/sync/syncEngine";
import {
  Cloud,
  CloudOff,
  RefreshCw,
  CheckCircle2,
  RotateCcw,
  Clock,
  ShieldCheck,
} from "lucide-react";
import { cn } from "@/lib/utils";

interface OfflineSyncQueueModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function OfflineSyncQueueModal({ isOpen, onClose }: OfflineSyncQueueModalProps) {
  const { syncStatus, pendingCount, failedCount, syncNow } = useSync();
  const [mutations, setMutations] = useState<SyncMutation[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isRetrying, setIsRetrying] = useState<boolean>(false);

  const loadMutations = async () => {
    setIsLoading(true);
    try {
      const all = await offlineStore.getAllMutations();
      // Sort newest first
      all.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      setMutations(all);
    } catch {
      // Ignore
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      loadMutations();
    }
  }, [isOpen, syncStatus, pendingCount]);

  const handleRetryFailed = async () => {
    setIsRetrying(true);
    try {
      await syncEngine.retryFailedMutations();
      await loadMutations();
    } finally {
      setIsRetrying(false);
    }
  };

  const handleSyncNow = async () => {
    syncNow();
    setTimeout(() => {
      loadMutations();
    }, 1000);
  };

  const getMutationTypeLabel = (type: string) => {
    switch (type) {
      case "ATTENDANCE_PUNCH":
        return "Morning Check-In Punch";
      case "ATTENDANCE_CHECKOUT":
        return "Evening Check-Out Punch";
      case "ATTENDANCE_REGULARISATION":
        return "Regularisation Request";
      case "FIELD_VISIT":
        return "Field Visit Evidence";
      case "DAILY_ACTIVITY":
        return "Daily Activity Report (DAR)";
      default:
        return type;
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Offline Synchronization Queue"
      description="Inspect locally persisted attendance mutations, synchronization progress, and retry transient errors."
      maxWidth="lg"
    >
      <div className="space-y-4">
        {/* Status Header */}
        <div className="p-3.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            {syncStatus === "OFFLINE" ? (
              <div className="w-8 h-8 rounded-lg bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center">
                <CloudOff className="w-4 h-4" />
              </div>
            ) : syncStatus === "SYNCING" ? (
              <div className="w-8 h-8 rounded-lg bg-blue-50 border border-blue-200 text-blue-700 flex items-center justify-center">
                <RefreshCw className="w-4 h-4 animate-spin" />
              </div>
            ) : (
              <div className="w-8 h-8 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center">
                <Cloud className="w-4 h-4" />
              </div>
            )}

            <div>
              <div className="text-xs font-bold text-[#122F53]">
                {syncStatus === "OFFLINE"
                  ? "Device Offline (Queuing locally)"
                  : syncStatus === "SYNCING"
                  ? "Synchronizing with Server..."
                  : syncStatus === "PENDING_SYNC"
                  ? `${pendingCount} Mutations Pending Upload`
                  : "All Records Synchronized"}
              </div>
              <div className="text-[11px] text-[#64748B]">
                {pendingCount} pending &middot; {failedCount} failed &middot; {mutations.length} total local records
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {failedCount > 0 && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleRetryFailed}
                isLoading={isRetrying}
                className="text-xs h-8 border-red-200 text-red-700 hover:bg-red-50 gap-1"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Retry Failed
              </Button>
            )}

            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={handleSyncNow}
              disabled={status === "OFFLINE" || status === "SYNCING"}
              className="text-xs h-8 bg-[#1D4ED8] hover:bg-[#1E40AF] text-white gap-1"
            >
              <RefreshCw className={cn("w-3.5 h-3.5", status === "SYNCING" && "animate-spin")} />
              Sync Now
            </Button>
          </div>
        </div>

        {/* Mutation List */}
        <div className="max-h-72 overflow-y-auto space-y-2 border border-[#E2E8F0] rounded-xl p-2 bg-slate-50/50">
          {isLoading ? (
            <div className="text-center py-6 text-xs text-[#64748B]">Loading queue...</div>
          ) : mutations.length === 0 ? (
            <div className="text-center py-8">
              <CheckCircle2 className="w-6 h-6 text-[#15803D] mx-auto mb-1 opacity-70" />
              <div className="text-xs font-semibold text-[#122F53]">Queue is completely clean</div>
              <div className="text-[11px] text-[#64748B]">No pending or failed local mutations.</div>
            </div>
          ) : (
            mutations.map((m) => (
              <div
                key={m.id}
                className="p-3 bg-white border border-[#E2E8F0] rounded-lg flex items-start justify-between gap-3 shadow-2xs"
              >
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-[#122F53]">
                      {getMutationTypeLabel(m.type)}
                    </span>
                    <span
                      className={cn(
                        "text-[9px] font-bold px-1.5 py-0.2 rounded uppercase",
                        m.status === "SYNCHRONIZED"
                          ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                          : m.status === "PENDING"
                          ? "bg-blue-50 text-blue-700 border border-blue-200"
                          : m.status === "SYNCHRONIZING"
                          ? "bg-sky-50 text-sky-700 border border-sky-200"
                          : "bg-red-50 text-red-700 border border-red-200"
                      )}
                    >
                      {m.status}
                    </span>
                  </div>

                  <div className="text-[10px] text-[#64748B] flex items-center gap-2">
                    <Clock className="w-3 h-3" />
                    <span>Captured: {new Date(m.createdAt).toLocaleString()}</span>
                    {m.retryCount > 0 && <span>(Retry {m.retryCount}/{m.maxRetries})</span>}
                  </div>

                  {m.errorMessage && (
                    <div className="text-[10px] text-[#B91C1C] bg-red-50 p-1.5 rounded border border-red-100 mt-1">
                      {m.errorMessage}
                    </div>
                  )}
                </div>

                <div className="text-right shrink-0">
                  <span className="text-[10px] font-mono text-[#94A3B8]">
                    {m.id.slice(0, 8)}...
                  </span>
                </div>
              </div>
            ))
          )}
        </div>

        {/* DPDP and Data Safety Note */}
        <div className="p-3 bg-[#EFF6FF] border border-[#BFDBFE] rounded-xl text-[11px] text-[#1E40AF] flex items-start gap-2">
          <ShieldCheck className="w-3.5 h-3.5 text-[#1D4ED8] shrink-0 mt-0.5" />
          <span>
            <strong>Durable Storage Guarantee:</strong> Local attendance mutations are stored securely in device
            storage with cryptographic client mutation IDs. Passwords, service keys, or unnecessary PII are never stored
            locally. Synchronized records are retained for 7 days before automated cleanup.
          </span>
        </div>

        <div className="flex justify-end pt-2">
          <Button type="button" variant="outline" size="sm" onClick={onClose}>
            Close
          </Button>
        </div>
      </div>
    </Modal>
  );
}

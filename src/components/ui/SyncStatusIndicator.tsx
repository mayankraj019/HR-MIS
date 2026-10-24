"use client";

import React from "react";
import { cn } from "@/lib/utils";
import { SyncStatus } from "@/types/ui";
import { Cloud, CloudOff, RefreshCw, AlertCircle, Check } from "lucide-react";
import { Button } from "./Button";

interface SyncStatusIndicatorProps {
  status: SyncStatus;
  pendingCount?: number;
  lastSyncedAt?: Date;
  onSyncTrigger?: () => void;
  isCompact?: boolean;
}

export function SyncStatusIndicator({
  status,
  pendingCount = 0,
  lastSyncedAt,
  onSyncTrigger,
  isCompact = false,
}: SyncStatusIndicatorProps) {
  const configs = {
    SYNCED: {
      label: "All synced",
      icon: <Check className="w-3.5 h-3.5 text-[#15803D]" />,
      dotClass: "bg-[#15803D]",
      pillClass: "text-[#15803D] bg-[#F0FDF4] border-[#BBF7D0]",
    },
    PENDING_SYNC: {
      label: `${pendingCount} pending sync`,
      icon: <Cloud className="w-3.5 h-3.5 text-[#1D4ED8]" />,
      dotClass: "bg-[#1D4ED8]",
      pillClass: "text-[#1D4ED8] bg-[#EFF6FF] border-[#BFDBFE]",
    },
    SYNCING: {
      label: "Syncing...",
      icon: <RefreshCw className="w-3.5 h-3.5 text-[#1D4ED8] animate-spin" />,
      dotClass: "bg-[#1D4ED8]",
      pillClass: "text-[#1D4ED8] bg-[#EFF6FF] border-[#BFDBFE]",
    },
    OFFLINE: {
      label: "Offline Mode",
      icon: <CloudOff className="w-3.5 h-3.5 text-[#64748B]" />,
      dotClass: "bg-[#64748B]",
      pillClass: "text-[#64748B] bg-[#F1F5F9] border-[#E2E8F0]",
    },
    CONFLICT: {
      label: "Sync conflict",
      icon: <AlertCircle className="w-3.5 h-3.5 text-[#B91C1C]" />,
      dotClass: "bg-[#B91C1C]",
      pillClass: "text-[#B91C1C] bg-[#FEF2F2] border-[#FECACA]",
    },
    FAILED: {
      label: "Sync failed",
      icon: <AlertCircle className="w-3.5 h-3.5 text-[#B91C1C]" />,
      dotClass: "bg-[#B91C1C]",
      pillClass: "text-[#B91C1C] bg-[#FEF2F2] border-[#FECACA]",
    },
  };

  const current = configs[status];

  if (isCompact) {
    if (status === "SYNCED") {
      return null;
    }
    return (
      <div
        className={cn(
          "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border select-none transition-colors",
          current.pillClass
        )}
        title={lastSyncedAt ? `Last synced: ${lastSyncedAt.toLocaleTimeString()}` : undefined}
      >
        <span className={cn("w-2 h-2 rounded-full shrink-0", current.dotClass)} />
        <span>{current.label}</span>
      </div>
    );
  }

  return (
    <div className="w-full bg-[#122F53] text-white px-4 py-2 flex flex-wrap items-center justify-between text-xs gap-3 shadow-sm border-b border-[#0D223D]">
      <div className="flex items-center gap-2">
        <span className={cn("w-2 h-2 rounded-full shrink-0", current.dotClass)} />
        <span className="font-semibold">{current.label}</span>
        {status === "OFFLINE" && (
          <span className="text-[#87CEEB] hidden sm:inline">
            — Transactions are safely queued in local device storage.
          </span>
        )}
      </div>

      <div className="flex items-center gap-2 ml-auto">
        {onSyncTrigger && (
          <Button
            size="sm"
            variant="secondary"
            onClick={onSyncTrigger}
            isLoading={status === "SYNCING"}
            className="h-6 text-[11px] px-2.5 py-0 bg-white text-[#122F53] border-transparent hover:bg-[#EAF1F8] font-semibold"
          >
            <RefreshCw className="w-3 h-3 mr-1 text-[#122F53]" /> Sync Now
          </Button>
        )}
      </div>
    </div>
  );
}

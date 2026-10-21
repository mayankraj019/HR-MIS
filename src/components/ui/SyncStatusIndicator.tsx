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
      icon: <Check className="w-3.5 h-3.5 text-emerald-600" />,
      dotClass: "bg-emerald-500",
      pillClass: "text-slate-600 bg-slate-50 border-slate-200",
    },
    PENDING_SYNC: {
      label: `${pendingCount} pending sync`,
      icon: <Cloud className="w-3.5 h-3.5 text-amber-600" />,
      dotClass: "bg-amber-500",
      pillClass: "text-amber-800 bg-amber-50 border-amber-200",
    },
    SYNCING: {
      label: "Syncing...",
      icon: <RefreshCw className="w-3.5 h-3.5 text-blue-600 animate-spin" />,
      dotClass: "bg-blue-500",
      pillClass: "text-blue-800 bg-blue-50 border-blue-200",
    },
    OFFLINE: {
      label: "Offline Mode",
      icon: <CloudOff className="w-3.5 h-3.5 text-slate-500" />,
      dotClass: "bg-slate-400",
      pillClass: "text-slate-700 bg-slate-100 border-slate-300",
    },
    CONFLICT: {
      label: "Sync conflict",
      icon: <AlertCircle className="w-3.5 h-3.5 text-red-600" />,
      dotClass: "bg-red-500",
      pillClass: "text-red-800 bg-red-50 border-red-200",
    },
    FAILED: {
      label: "Sync failed",
      icon: <AlertCircle className="w-3.5 h-3.5 text-red-600" />,
      dotClass: "bg-red-500",
      pillClass: "text-red-800 bg-red-50 border-red-200",
    },
  };

  const current = configs[status];

  if (isCompact) {
    return (
      <div
        className={cn(
          "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border select-none transition-colors",
          current.pillClass
        )}
        title={lastSyncedAt ? `Last synced: ${lastSyncedAt.toLocaleTimeString()}` : undefined}
      >
        <span className={cn("w-1.5 h-1.5 rounded-full shrink-0", current.dotClass)} />
        <span>{current.label}</span>
      </div>
    );
  }

  return (
    <div className="w-full bg-slate-900 text-white px-4 py-2 flex flex-wrap items-center justify-between text-xs gap-3">
      <div className="flex items-center gap-2">
        <span className={cn("w-2 h-2 rounded-full shrink-0", current.dotClass)} />
        <span className="font-semibold">{current.label}</span>
        {status === "OFFLINE" && (
          <span className="text-slate-300 hidden sm:inline">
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
            className="h-6 text-[11px] px-2 py-0 bg-slate-800 text-white border-slate-700 hover:bg-slate-700"
          >
            <RefreshCw className="w-3 h-3 mr-1" /> Sync Now
          </Button>
        )}
      </div>
    </div>
  );
}

import React from "react";
import { cn } from "@/lib/utils";
import { Button } from "./Button";
import { AlertCircle, Inbox, ShieldAlert, RefreshCw } from "lucide-react";

export function SkeletonLoader({ className, lines = 3 }: { className?: string; lines?: number }) {
  return (
    <div className={cn("w-full space-y-2.5 animate-pulse", className)}>
      {Array.from({ length: lines }).map((_, i) => (
        <div
          key={i}
          className="h-4 bg-slate-200/70 rounded"
          style={{ width: `${100 - i * 15}%` }}
        />
      ))}
    </div>
  );
}

export function SkeletonCard() {
  return (
    <div className="p-4 bg-white border border-slate-200 rounded-lg shadow-subtle animate-pulse space-y-3">
      <div className="h-4 bg-slate-200 rounded w-1/3" />
      <div className="h-3 bg-slate-100 rounded w-full" />
      <div className="h-3 bg-slate-100 rounded w-4/5" />
      <div className="h-8 bg-slate-100 rounded mt-2" />
    </div>
  );
}

export function EmptyState({
  title = "No records found",
  description = "No items match your selected filter criteria or pending queue.",
  actionLabel,
  onAction,
  icon,
}: {
  title?: string;
  description?: string;
  actionLabel?: string;
  onAction?: () => void;
  icon?: React.ReactNode;
}) {
  return (
    <div className="p-8 border border-dashed border-slate-200 rounded-lg text-center flex flex-col items-center justify-center bg-white">
      <div className="w-10 h-10 rounded-full bg-slate-50 border border-slate-200 flex items-center justify-center text-slate-400 mb-3">
        {icon || <Inbox className="w-5 h-5" />}
      </div>
      <h4 className="text-sm font-semibold text-slate-900">{title}</h4>
      <p className="text-xs text-slate-500 max-w-sm mt-1 mb-4">{description}</p>
      {actionLabel && onAction && (
        <Button size="sm" variant="primary" onClick={onAction}>
          {actionLabel}
        </Button>
      )}
    </div>
  );
}

export function ErrorBanner({
  title = "An error occurred",
  message,
  onRetry,
}: {
  title?: string;
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div className="p-4 bg-red-50/70 border border-red-200 rounded-lg flex items-start justify-between gap-3 text-left">
      <div className="flex items-start gap-2.5">
        <AlertCircle className="w-4 h-4 text-red-600 mt-0.5 shrink-0" />
        <div>
          <h4 className="text-xs font-semibold text-red-900">{title}</h4>
          <p className="text-xs text-red-700 mt-0.5">{message}</p>
        </div>
      </div>
      {onRetry && (
        <Button
          size="sm"
          variant="outline"
          onClick={onRetry}
          className="text-xs h-7 text-red-800 border-red-300 hover:bg-red-100/50 shrink-0"
        >
          <RefreshCw className="w-3 h-3 mr-1" /> Retry
        </Button>
      )}
    </div>
  );
}

export function PermissionDenied({
  requiredScope = "HR Administrator or Senior Management",
}: {
  requiredScope?: string;
}) {
  return (
    <div className="p-10 border border-slate-200 rounded-lg text-center flex flex-col items-center justify-center bg-white shadow-subtle max-w-md mx-auto my-8">
      <div className="w-12 h-12 rounded-full bg-rose-50 border border-rose-200 flex items-center justify-center text-rose-600 mb-3">
        <ShieldAlert className="w-6 h-6" />
      </div>
      <h3 className="text-sm font-semibold text-slate-900">Access Restricted</h3>
      <p className="text-xs text-slate-500 mt-1 mb-2">
        You do not have permission to view or modify this module.
      </p>
      <div className="p-2.5 bg-slate-50 border border-slate-200 rounded text-[11px] text-slate-600 font-mono mb-4">
        Required Privilege: {requiredScope}
      </div>
      <p className="text-[11px] text-slate-400">
        If you require access, submit a request through your designated Line Manager.
      </p>
    </div>
  );
}

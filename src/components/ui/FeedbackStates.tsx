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
          className="h-4 bg-[#E2E8F0] rounded"
          style={{ width: `${100 - i * 15}%` }}
        />
      ))}
    </div>
  );
}

export function SkeletonCard() {
  return (
    <div className="p-4 bg-white border border-[#E2E8F0] rounded-lg shadow-subtle animate-pulse space-y-3">
      <div className="h-4 bg-[#E2E8F0] rounded w-1/3" />
      <div className="h-3 bg-[#EAF1F8] rounded w-full" />
      <div className="h-3 bg-[#EAF1F8] rounded w-4/5" />
      <div className="h-8 bg-[#EAF1F8] rounded mt-2" />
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
    <div className="p-8 border border-dashed border-[#E2E8F0] rounded-xl text-center flex flex-col items-center justify-center bg-white">
      <div className="w-10 h-10 rounded-full bg-[#EAF1F8] border border-[#E2E8F0] flex items-center justify-center text-[#122F53] mb-3">
        {icon || <Inbox className="w-5 h-5" />}
      </div>
      <h4 className="text-sm font-semibold text-[#122F53]">{title}</h4>
      <p className="text-xs text-[#64748B] max-w-sm mt-1 mb-4">{description}</p>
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
    <div className="p-4 bg-[#FEF2F2] border border-[#FECACA] rounded-xl flex items-start justify-between gap-3 text-left">
      <div className="flex items-start gap-2.5">
        <AlertCircle className="w-4 h-4 text-[#B91C1C] mt-0.5 shrink-0" />
        <div>
          <h4 className="text-xs font-semibold text-[#B91C1C]">{title}</h4>
          <p className="text-xs text-[#991B1B] mt-0.5">{message}</p>
        </div>
      </div>
      {onRetry && (
        <Button
          size="sm"
          variant="outline"
          onClick={onRetry}
          className="text-xs h-7 text-[#B91C1C] border-[#FECACA] hover:bg-[#FEE2E2] shrink-0"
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
    <div className="p-10 border border-[#E2E8F0] rounded-xl text-center flex flex-col items-center justify-center bg-white shadow-subtle max-w-md mx-auto my-8">
      <div className="w-12 h-12 rounded-full bg-[#FEF2F2] border border-[#FECACA] flex items-center justify-center text-[#B91C1C] mb-3">
        <ShieldAlert className="w-6 h-6" />
      </div>
      <h3 className="text-sm font-semibold text-[#122F53]">Access Restricted</h3>
      <p className="text-xs text-[#64748B] mt-1 mb-2">
        You do not have permission to view or modify this module.
      </p>
      <div className="p-2.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-md text-[11px] text-[#64748B] font-mono mb-4">
        Required Privilege: {requiredScope}
      </div>
      <p className="text-[11px] text-[#64748B]">
        If you require access, submit a request through your designated Line Manager.
      </p>
    </div>
  );
}

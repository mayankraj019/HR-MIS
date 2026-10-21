import React from "react";
import { cn } from "@/lib/utils";
import { WorkflowStatus } from "@/types/ui";

interface StatusBadgeProps {
  status: WorkflowStatus | string;
  size?: "sm" | "md";
  className?: string;
}

export function StatusBadge({ status, size = "md", className }: StatusBadgeProps) {
  const normalized = status.toUpperCase();

  const styles: Record<string, string> = {
    DRAFT: "bg-slate-100 text-slate-700 border-slate-300",
    SUBMITTED: "bg-blue-50 text-blue-700 border-blue-200",
    APPROVED: "bg-emerald-50 text-emerald-800 border-emerald-200",
    REJECTED: "bg-red-50 text-red-700 border-red-200",
    CANCELLED: "bg-amber-50 text-amber-800 border-amber-200",
    CLOSED: "bg-slate-100 text-slate-600 border-slate-200",
    PRESENT: "bg-emerald-50 text-emerald-800 border-emerald-200",
    ABSENT: "bg-red-50 text-red-700 border-red-200",
    HALF_DAY: "bg-amber-50 text-amber-800 border-amber-200",
    REGULARISED: "bg-blue-50 text-blue-700 border-blue-200",
  };

  const currentStyle = styles[normalized] || "bg-slate-100 text-slate-700 border-slate-300";

  return (
    <span
      className={cn(
        "inline-flex items-center font-medium border rounded-full select-none capitalize",
        size === "sm" ? "px-2 py-0.5 text-[11px] leading-tight" : "px-2.5 py-1 text-xs leading-none",
        currentStyle,
        className
      )}
    >
      <span className="w-1.5 h-1.5 rounded-full bg-current opacity-70 mr-1.5 shrink-0" />
      {normalized.replace("_", " ").toLowerCase()}
    </span>
  );
}

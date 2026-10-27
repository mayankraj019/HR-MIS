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
    DRAFT: "bg-[#F1F5F9] text-[#64748B] border-[#E2E8F0]",
    SUBMITTED: "bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]",
    APPROVED: "bg-[#F0FDF4] text-[#15803D] border-[#BBF7D0]",
    REJECTED: "bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]",
    CANCELLED: "bg-[#FEF3C7] text-[#B45309] border-[#FDE68A]",
    CLOSED: "bg-[#F1F5F9] text-[#64748B] border-[#E2E8F0]",
    PRESENT: "bg-[#F0FDF4] text-[#15803D] border-[#BBF7D0]",
    ABSENT: "bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]",
    HALF_DAY: "bg-[#FEF3C7] text-[#B45309] border-[#FDE68A]",
    REGULARISED: "bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]",
    IN_PROGRESS: "bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]",
    COMPLETED: "bg-[#F0FDF4] text-[#15803D] border-[#BBF7D0]",
    OVERDUE: "bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]",
    RETURNED_FOR_CORRECTION: "bg-[#FFF7ED] text-[#C2410C] border-[#FFEDD5]",
    ON_HOLD: "bg-[#F5F3FF] text-[#6D28D9] border-[#DDD6FE]",
    SUBMITTED_FOR_REVIEW: "bg-[#F0F9FF] text-[#0369A1] border-[#BAE6FD]",
    PENDING: "bg-[#F8FAFC] text-[#475569] border-[#E2E8F0]",
  };

  const currentStyle = styles[normalized] || "bg-[#F1F5F9] text-[#64748B] border-[#E2E8F0]";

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

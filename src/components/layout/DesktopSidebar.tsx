"use client";

import React from "react";
import { UserRole } from "@/types/roles";
import { NAVIGATION_GROUPS } from "@/config/navigation";
import { cn } from "@/lib/utils";
import {
  type LucideIcon,
  LayoutDashboard,
  Footprints,
  CalendarClock,
  Luggage,
  CheckSquare,
  CalendarDays,
  ListTodo,
  Users,
  UserCheck,
  FolderLock,
  GitMerge,
  GraduationCap,
  ShieldAlert,
  FileSpreadsheet,
  History,
  MapPin,
  ChevronRight,
  ChevronLeft,
  Settings,
} from "lucide-react";

interface DesktopSidebarProps {
  currentRole: UserRole;
  currentPath?: string;
  onNavigate?: (href: string) => void;
  onCloseSidebar?: () => void;
}

interface NavIconConfig {
  icon: LucideIcon;
  color: string;
  activeColor: string;
  bgSoft: string;
}

const ICON_CONFIG: Record<string, NavIconConfig> = {
  LayoutDashboard: {
    icon: LayoutDashboard,
    color: "text-blue-600",
    activeColor: "text-blue-700",
    bgSoft: "bg-blue-50 text-blue-700",
  },
  MapPinCheckInside: {
    icon: MapPin,
    color: "text-emerald-600",
    activeColor: "text-emerald-700",
    bgSoft: "bg-emerald-50 text-emerald-700",
  },
  Footprints: {
    icon: Footprints,
    color: "text-sky-600",
    activeColor: "text-sky-700",
    bgSoft: "bg-sky-50 text-sky-700",
  },
  CalendarClock: {
    icon: CalendarClock,
    color: "text-amber-600",
    activeColor: "text-amber-700",
    bgSoft: "bg-amber-50 text-amber-700",
  },
  Luggage: {
    icon: Luggage,
    color: "text-indigo-600",
    activeColor: "text-indigo-700",
    bgSoft: "bg-indigo-50 text-indigo-700",
  },
  CheckSquare: {
    icon: CheckSquare,
    color: "text-amber-500",
    activeColor: "text-amber-600",
    bgSoft: "bg-amber-50 text-amber-700",
  },
  CalendarDays: {
    icon: CalendarDays,
    color: "text-rose-600",
    activeColor: "text-rose-700",
    bgSoft: "bg-rose-50 text-rose-700",
  },
  ListTodo: {
    icon: ListTodo,
    color: "text-violet-600",
    activeColor: "text-violet-700",
    bgSoft: "bg-violet-50 text-violet-700",
  },
  Users: {
    icon: Users,
    color: "text-blue-600",
    activeColor: "text-blue-700",
    bgSoft: "bg-blue-50 text-blue-700",
  },
  UserCheck: {
    icon: UserCheck,
    color: "text-teal-600",
    activeColor: "text-teal-700",
    bgSoft: "bg-teal-50 text-teal-700",
  },
  FolderLock: {
    icon: FolderLock,
    color: "text-amber-600",
    activeColor: "text-amber-700",
    bgSoft: "bg-amber-50 text-amber-700",
  },
  GitMerge: {
    icon: GitMerge,
    color: "text-purple-600",
    activeColor: "text-purple-700",
    bgSoft: "bg-purple-50 text-purple-700",
  },
  GraduationCap: {
    icon: GraduationCap,
    color: "text-sky-600",
    activeColor: "text-sky-700",
    bgSoft: "bg-sky-50 text-sky-700",
  },
  ShieldAlert: {
    icon: ShieldAlert,
    color: "text-red-600",
    activeColor: "text-red-700",
    bgSoft: "bg-red-50 text-red-700",
  },
  FileSpreadsheet: {
    icon: FileSpreadsheet,
    color: "text-emerald-600",
    activeColor: "text-emerald-700",
    bgSoft: "bg-emerald-50 text-emerald-700",
  },
  History: {
    icon: History,
    color: "text-slate-600",
    activeColor: "text-slate-800",
    bgSoft: "bg-slate-100 text-slate-800",
  },
  Settings: {
    icon: Settings,
    color: "text-slate-600",
    activeColor: "text-slate-800",
    bgSoft: "bg-slate-100 text-slate-800",
  },
};

export function DesktopSidebar({
  currentRole,
  currentPath = "/dashboard",
  onNavigate,
  onCloseSidebar,
}: DesktopSidebarProps) {
  const renderIcon = (name: string, isActive: boolean) => {
    const config = ICON_CONFIG[name] || {
      icon: LayoutDashboard,
      color: "text-blue-600",
      activeColor: "text-blue-700",
      bgSoft: "bg-blue-50 text-blue-700",
    };
    const IconComponent = config.icon;
    return (
      <span
        className={cn(
          "flex items-center justify-center w-7 h-7 rounded-md transition-all shrink-0",
          isActive
            ? config.bgSoft
            : "bg-slate-50/80 group-hover:bg-slate-100"
        )}
      >
        <IconComponent
          strokeWidth={2}
          className={cn(
            "w-5 h-5 transition-transform duration-150 group-hover:scale-105",
            isActive ? config.activeColor : config.color
          )}
        />
      </span>
    );
  };

  const visibleGroups = NAVIGATION_GROUPS.filter((g) =>
    g.allowedRoles.includes(currentRole)
  ).map((group) => ({
    ...group,
    items: group.items.filter((item) => item.allowedRoles.includes(currentRole)),
  })).filter((group) => group.items.length > 0);

  return (
    <aside className="w-72 bg-white flex flex-col h-full shrink-0 text-left select-none overflow-hidden border-r border-[#E2E8F0]">
      {/* Navigation Groups - Independent Scrollable Container */}
      <nav className="flex-1 overflow-y-auto min-h-0 px-3 py-3 space-y-4">
        {visibleGroups.map((group) => {
          const isOverview =
            group.id === "home" || group.title.toLowerCase() === "overview";
          return (
            <div key={group.id} className="space-y-1">
              <div className="flex items-center justify-between px-2 min-h-[24px] text-[10px] font-bold text-[#64748B] uppercase tracking-wider">
                <span>{group.title}</span>
                {isOverview && onCloseSidebar && (
                  <button
                    type="button"
                    onClick={onCloseSidebar}
                    aria-label="Collapse sidebar"
                    title="Collapse sidebar"
                    className="w-5 h-5 rounded bg-white hover:bg-[#EAF1F8] border border-[#E2E8F0] shadow-xs text-[#122F53] transition-colors flex items-center justify-center cursor-pointer"
                  >
                    <ChevronLeft className="w-2.5 h-2.5" strokeWidth={2.5} />
                  </button>
                )}
              </div>
            {group.items.map((item) => {
              const isActive = currentPath === item.href;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigate?.(item.href)}
                  className={cn(
                    "w-full flex items-center justify-between px-2.5 py-1.5 text-xs rounded-lg transition-all duration-150 group font-medium",
                    isActive
                      ? "bg-[#EAF1F8] text-[#122F53] font-bold border-l-4 border-[#122F53] shadow-sm pl-2"
                      : "text-[#334155] hover:bg-[#EAF1F8] hover:text-[#122F53]"
                  )}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {renderIcon(item.iconName, isActive)}
                    <span className="truncate">{item.title}</span>
                  </div>

                  {item.badge ? (
                    <span
                      className={cn(
                        "px-2 py-0.5 text-[10px] font-bold rounded-full",
                        isActive
                          ? "bg-[#122F53] text-white"
                          : item.badgeVariant === "warning"
                          ? "bg-[#FEF3C7] text-[#B45309]"
                          : "bg-[#EAF1F8] text-[#122F53]"
                      )}
                    >
                      {item.badge}
                    </span>
                  ) : isActive ? (
                    <ChevronRight className="w-3.5 h-3.5 text-[#122F53]" />
                  ) : null}
                </button>
              );
            })}
          </div>
        );
      })}
    </nav>

      {/* Footer System Status */}
      <div className="p-3 border-t border-[#E2E8F0] bg-[#F8FAFC] text-[11px] text-[#64748B] flex items-center justify-between shrink-0">
        <span className="font-medium text-[#64748B]">HR MIS v1.0</span>
      </div>
    </aside>
  );
}

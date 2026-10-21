"use client";

import React from "react";
import { UserRole, ROLES } from "@/types/roles";
import { NAVIGATION_GROUPS } from "@/config/navigation";
import { cn } from "@/lib/utils";
import {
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
  Building2,
} from "lucide-react";

interface DesktopSidebarProps {
  currentRole: UserRole;
  currentPath?: string;
  onNavigate?: (href: string) => void;
}

export function DesktopSidebar({
  currentRole,
  currentPath = "/dashboard",
  onNavigate,
}: DesktopSidebarProps) {
  const roleDef = ROLES[currentRole];

  // Map icon names to Lucide icons
  const renderIcon = (name: string) => {
    const props = { className: "w-4 h-4 shrink-0 text-slate-500 group-hover:text-slate-900" };
    switch (name) {
      case "LayoutDashboard":
        return <LayoutDashboard {...props} />;
      case "MapPinCheckInside":
        return <MapPin {...props} />;
      case "Footprints":
        return <Footprints {...props} />;
      case "CalendarClock":
        return <CalendarClock {...props} />;
      case "Luggage":
        return <Luggage {...props} />;
      case "CheckSquare":
        return <CheckSquare {...props} />;
      case "CalendarDays":
        return <CalendarDays {...props} />;
      case "ListTodo":
        return <ListTodo {...props} />;
      case "Users":
        return <Users {...props} />;
      case "UserCheck":
        return <UserCheck {...props} />;
      case "FolderLock":
        return <FolderLock {...props} />;
      case "GitMerge":
        return <GitMerge {...props} />;
      case "GraduationCap":
        return <GraduationCap {...props} />;
      case "ShieldAlert":
        return <ShieldAlert {...props} />;
      case "FileSpreadsheet":
        return <FileSpreadsheet {...props} />;
      case "History":
        return <History {...props} />;
      default:
        return <LayoutDashboard {...props} />;
    }
  };

  // Filter groups and items permitted for current role
  const visibleGroups = NAVIGATION_GROUPS.filter((g) =>
    g.allowedRoles.includes(currentRole)
  ).map((group) => ({
    ...group,
    items: group.items.filter((item) => item.allowedRoles.includes(currentRole)),
  })).filter((group) => group.items.length > 0);

  return (
    <aside className="w-64 bg-white border-r border-slate-200 flex flex-col justify-between h-screen shrink-0 text-left select-none">
      {/* Brand Header */}
      <div>
        <div className="h-14 px-5 border-b border-slate-200 flex items-center gap-3">
          <div className="w-8 h-8 rounded bg-slate-900 text-white flex items-center justify-center font-bold text-sm shrink-0">
            <Building2 className="w-4 h-4 text-white" />
          </div>
          <div className="overflow-hidden">
            <div className="text-xs font-bold text-slate-900 tracking-tight leading-tight">
              BAIF HR MIS
            </div>
            <div className="text-[10px] text-slate-400 font-medium truncate">
              Gujarat / SSP 2.0
            </div>
          </div>
        </div>

        {/* Active Role Indicator */}
        <div className="px-5 py-3 bg-slate-50/60 border-b border-slate-100">
          <div className="text-[10px] uppercase font-semibold text-slate-400 tracking-wider">
            Active Workspace
          </div>
          <div className="text-xs font-bold text-slate-800 truncate mt-0.5">
            {roleDef.title}
          </div>
          <p className="text-[10px] text-slate-500 mt-0.5 leading-snug">
            {roleDef.scopeDescription}
          </p>
        </div>

        {/* Grouped Navigation Links */}
        <nav className="p-3 space-y-4 overflow-y-auto max-h-[calc(100vh-190px)]">
          {visibleGroups.map((group) => (
            <div key={group.id} className="space-y-1">
              <div className="px-2 text-[10px] font-semibold text-slate-400 uppercase tracking-wider">
                {group.title}
              </div>
              {group.items.map((item) => {
                const isActive = currentPath === item.href;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onNavigate?.(item.href)}
                    className={cn(
                      "w-full flex items-center justify-between px-2.5 py-2 text-xs rounded-md transition-colors group",
                      isActive
                        ? "bg-slate-900 text-white font-medium"
                        : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                    )}
                  >
                    <div className="flex items-center gap-2.5">
                      <span className={isActive ? "text-white" : ""}>
                        {renderIcon(item.iconName)}
                      </span>
                      <span>{item.title}</span>
                    </div>

                    {item.badge && (
                      <span
                        className={cn(
                          "px-1.5 py-0.2 text-[10px] font-semibold rounded-full border",
                          isActive
                            ? "bg-slate-800 text-white border-slate-700"
                            : item.badgeVariant === "warning"
                            ? "bg-amber-50 text-amber-800 border-amber-200"
                            : "bg-slate-100 text-slate-600 border-slate-200"
                        )}
                      >
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </nav>
      </div>

      {/* Footer System Status */}
      <div className="p-3 border-t border-slate-100 bg-slate-50/50 text-[11px] text-slate-400 flex items-center justify-between">
        <span>v1.0.0 (SSP 2.0)</span>
        <span className="flex items-center gap-1 font-mono text-[10px]">
          <span className="w-1.5 h-1.5 bg-emerald-500 rounded-full" />
          Supabase Connected
        </span>
      </div>
    </aside>
  );
}

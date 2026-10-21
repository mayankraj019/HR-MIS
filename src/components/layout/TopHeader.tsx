"use client";

import React from "react";
import { UserRole, ROLES } from "@/types/roles";
import { SyncStatusIndicator } from "@/components/ui/SyncStatusIndicator";
import { SyncStatus } from "@/types/ui";
import { Bell, ChevronDown, Shield } from "lucide-react";
import { cn } from "@/lib/utils";

interface TopHeaderProps {
  currentRole: UserRole;
  onRoleChange: (role: UserRole) => void;
  syncStatus: SyncStatus;
  pendingSyncCount?: number;
  onSyncTrigger?: () => void;
  pageTitle?: string;
}

export function TopHeader({
  currentRole,
  onRoleChange,
  syncStatus,
  pendingSyncCount = 0,
  onSyncTrigger,
  pageTitle = "HR MIS Dashboard",
}: TopHeaderProps) {
  const roleDef = ROLES[currentRole];

  return (
    <header className="sticky top-0 z-30 h-14 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4">
      {/* Title / Breadcrumbs */}
      <div className="flex items-center gap-3">
        <div className="hidden sm:flex flex-col text-left">
          <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider">
            Swayamshree Project (SSP 2.0)
          </span>
          <h1 className="text-sm font-bold text-slate-900 leading-tight">
            {pageTitle}
          </h1>
        </div>
        <div className="sm:hidden font-bold text-sm text-slate-900 truncate">
          {pageTitle}
        </div>
      </div>

      {/* Right Controls: Sync Pill + Role Switcher + Notification */}
      <div className="flex items-center gap-2.5">
        {/* Sync Status Badge */}
        <SyncStatusIndicator
          status={syncStatus}
          pendingCount={pendingSyncCount}
          onSyncTrigger={onSyncTrigger}
          isCompact
        />

        {/* Role Switcher Pill for Multi-Role Validation */}
        <div className="relative flex items-center">
          <label htmlFor="role-switcher" className="sr-only">Switch Active Role</label>
          <div className="flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium bg-slate-50 border border-slate-200 rounded-md text-slate-700 hover:border-slate-300 transition-colors">
            <Shield className="w-3.5 h-3.5 text-slate-500 shrink-0" />
            <select
              id="role-switcher"
              value={currentRole}
              onChange={(e) => onRoleChange(e.target.value as UserRole)}
              className="bg-transparent text-xs font-semibold text-slate-800 border-none focus:outline-none cursor-pointer pr-1"
            >
              {Object.values(ROLES).map((r) => (
                <option key={r.id} value={r.id}>
                  {r.title}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Notification Bell */}
        <button
          type="button"
          aria-label="View notifications"
          className="p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-50 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 relative"
        >
          <Bell className="w-4 h-4" />
          <span className="w-1.5 h-1.5 bg-blue-600 rounded-full absolute top-1.5 right-1.5" />
        </button>

        {/* User Pill */}
        <div className="hidden md:flex items-center gap-2 pl-2 border-l border-slate-200 text-left">
          <div className="w-7 h-7 rounded-full bg-slate-900 text-white flex items-center justify-center text-xs font-semibold">
            MR
          </div>
          <div className="text-xs">
            <div className="font-semibold text-slate-800 leading-tight">Mayank Raj</div>
            <div className="text-[10px] text-slate-400">{roleDef.title.split("/")[0]}</div>
          </div>
        </div>
      </div>
    </header>
  );
}

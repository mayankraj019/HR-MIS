"use client";

import React from "react";
import { UserRole, ROLES } from "@/types/roles";
import { SyncStatus } from "@/types/ui";
import { Bell, Shield, Menu } from "lucide-react";

interface TopHeaderProps {
  currentRole: UserRole;
  onRoleChange: (role: UserRole) => void;
  syncStatus?: SyncStatus;
  pendingSyncCount?: number;
  onSyncTrigger?: () => void;
  pageTitle?: string;
  isSidebarOpen?: boolean;
  onToggleSidebar?: () => void;
}

export function TopHeader({
  currentRole,
  onRoleChange,
  syncStatus,
  pendingSyncCount = 0,
  onSyncTrigger,
  pageTitle,
  isSidebarOpen = true,
  onToggleSidebar,
}: TopHeaderProps) {
  const roleDef = ROLES[currentRole];

  return (
    <header className="sticky top-0 z-30 h-20 w-full bg-white border-b border-[#E2E8F0] px-4 sm:px-6 flex items-center justify-between gap-4 shadow-[0_1px_2px_0_rgba(18,47,83,0.03)] shrink-0 select-none">
      {/* Left Brand Area: BAIF Logo + (when collapsed) Sidebar Reopen Toggle */}
      <div className="flex items-center gap-3 shrink-0">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/baif-logo.png"
          alt="BAIF Development Research Foundation"
          width={150}
          height={64}
          className="h-[60px] w-auto max-w-[150px] object-contain shrink-0"
        />

        {onToggleSidebar && !isSidebarOpen && (
          <button
            type="button"
            onClick={onToggleSidebar}
            aria-label="Open sidebar"
            title="Open sidebar"
            className="hidden md:flex p-1.5 rounded-md text-[#64748B] hover:text-[#122F53] hover:bg-[#EAF1F8] border border-[#E2E8F0] shadow-sm transition-colors shrink-0 cursor-pointer"
          >
            <Menu className="w-4 h-4 text-[#122F53]" />
          </button>
        )}

        {pageTitle && (
          <div className="hidden lg:flex items-center text-left pl-3 border-l border-[#E2E8F0]">
            <h1 className="text-sm font-bold text-[#122F53] leading-tight">
              {pageTitle}
            </h1>
          </div>
        )}
      </div>

      {/* Right Controls: Role Switcher + Notification + Profile */}
      <div className="flex items-center gap-2 sm:gap-3">
        {/* Role Switcher Pill for Live Testing */}
        <div className="relative flex items-center">
          <label htmlFor="role-switcher" className="sr-only">Switch Active Role</label>
          <div className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium bg-[#EAF1F8] border border-[#E2E8F0] rounded-md text-[#122F53] hover:bg-[#D5E5F3] transition-colors">
            <Shield className="w-3.5 h-3.5 text-[#122F53] shrink-0" />
            <select
              id="role-switcher"
              value={currentRole}
              onChange={(e) => onRoleChange(e.target.value as UserRole)}
              className="bg-transparent text-xs font-bold text-[#122F53] border-none focus:outline-none cursor-pointer pr-1"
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
          className="p-2 text-[#64748B] hover:text-[#122F53] hover:bg-[#EAF1F8] rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#122F53] relative transition-colors"
        >
          <Bell className="w-4 h-4" />
          <span className="w-2 h-2 bg-[#122F53] rounded-full absolute top-2 right-2 border-2 border-white" />
        </button>

        {/* User Pill */}
        <div className="hidden md:flex items-center gap-2.5 pl-3 border-l border-[#E2E8F0] text-left">
          <div className="w-8 h-8 rounded-full bg-[#122F53] text-white flex items-center justify-center text-xs font-bold shadow-sm">
            MR
          </div>
          <div className="text-xs">
            <div className="font-bold text-[#122F53] leading-tight">Mayank Raj</div>
            <div className="text-[10px] text-[#64748B] font-medium">{roleDef.title.split("/")[0]}</div>
          </div>
        </div>
      </div>
    </header>
  );
}

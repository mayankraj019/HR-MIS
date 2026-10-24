"use client";

import React, { useState, useRef, useEffect } from "react";
import { useRouter } from "next/navigation";
import { UserRole, ROLES } from "@/types/roles";
import { SyncStatus } from "@/types/ui";
import { useAuth } from "@/context/AuthContext";
import { Bell, ChevronDown, Check, LogOut, Shield } from "lucide-react";
import { cn } from "@/lib/utils";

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

function getInitials(name?: string | null, email?: string | null): string {
  if (name && name.trim()) {
    const parts = name.trim().split(/\s+/);
    if (parts.length >= 2) {
      return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
    }
    return parts[0].slice(0, 2).toUpperCase();
  }
  if (email && email.trim()) {
    return email.slice(0, 2).toUpperCase();
  }
  return "U";
}

export function TopHeader({
  currentRole,
  onRoleChange,
  syncStatus: _syncStatus,
  pendingSyncCount: _pendingSyncCount = 0,
  onSyncTrigger: _onSyncTrigger,
  pageTitle: _pageTitle,
  isSidebarOpen: _isSidebarOpen = true,
  onToggleSidebar: _onToggleSidebar,
}: TopHeaderProps) {
  const router = useRouter();
  const { user, employee, role: verifiedRole, signOut } = useAuth();
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [isSigningOut, setIsSigningOut] = useState(false);
  const profileRef = useRef<HTMLDivElement>(null);

  const roleDef = ROLES[currentRole] || ROLES.EMPLOYEE;
  const initials = getInitials(employee?.full_name, user?.email);
  const displayName = employee?.full_name || (user?.email ? user.email.split("@")[0] : "User");
  const displayCode = employee?.employee_code || "Auth Identity";
  const displayRoleTitle = employee?.designation || roleDef.title;

  const isSuperAdmin = verifiedRole === "SUPER_ADMIN";

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (profileRef.current && !profileRef.current.contains(event.target as Node)) {
        setIsProfileOpen(false);
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setIsProfileOpen(false);
      }
    }
    if (isProfileOpen) {
      document.addEventListener("mousedown", handleClickOutside);
      document.addEventListener("keydown", handleKeyDown);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isProfileOpen]);

  const handleSignOut = async () => {
    try {
      setIsSigningOut(true);
      await signOut();
      router.replace("/login");
    } finally {
      setIsSigningOut(false);
      setIsProfileOpen(false);
    }
  };

  return (
    <header className="sticky top-0 z-30 h-20 w-full bg-white border-b border-[#E2E8F0] px-4 sm:px-6 flex items-center justify-between gap-4 shadow-[0_1px_2px_0_rgba(18,47,83,0.03)] shrink-0 select-none relative">
      {/* Left Brand Area: BAIF Logo */}
      <div className="flex items-center gap-3 shrink-0">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/baif-logo.png"
          alt="BAIF Development Research Foundation"
          width={150}
          height={64}
          className="h-[60px] w-auto max-w-[150px] object-contain shrink-0"
        />
      </div>

      {/* Center Brand Title: Swayamshree */}
      <div className="hidden sm:flex absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center pointer-events-none select-none">
        <div className="relative flex flex-col items-center">
          {/* Subtle eye-catchy ambient glow aura */}
          <div className="absolute -inset-x-6 -inset-y-2 bg-gradient-to-r from-blue-100/50 via-sky-100/40 to-indigo-100/50 rounded-full blur-md -z-10" />

          <span className="text-2xl sm:text-3xl lg:text-[32px] font-black tracking-tight leading-none bg-gradient-to-r from-[#122F53] via-[#1D4ED8] to-[#0284C7] bg-clip-text text-transparent drop-shadow-[0_1px_2px_rgba(18,47,83,0.15)]">
            Swayamshree
          </span>

          {/* Decorative heritage accent */}
          <div className="flex items-center gap-1.5 mt-1">
            <span className="w-7 sm:w-10 h-[2px] rounded-full bg-gradient-to-r from-transparent via-[#1D4ED8] to-[#0284C7]" />
            <span className="w-1.5 h-1.5 rounded-full bg-amber-500 shadow-[0_0_6px_rgba(245,158,11,0.7)]" />
            <span className="w-7 sm:w-10 h-[2px] rounded-full bg-gradient-to-l from-transparent via-[#0284C7] to-[#1D4ED8]" />
          </div>
        </div>
      </div>

      {/* Right Controls: Notification + Dynamic Profile Section */}
      <div className="flex items-center gap-2 sm:gap-3">
        {/* Notification Bell */}
        <button
          type="button"
          aria-label="View notifications"
          className="p-2 text-[#64748B] hover:text-[#122F53] hover:bg-[#EAF1F8] rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#122F53] relative transition-colors"
        >
          <Bell className="w-4 h-4" />
          <span className="w-2 h-2 bg-[#122F53] rounded-full absolute top-2 right-2 border-2 border-white" />
        </button>

        {/* Dynamic User Profile Trigger */}
        <div className="relative pl-3 border-l border-[#E2E8F0]" ref={profileRef}>
          <button
            type="button"
            onClick={() => setIsProfileOpen((prev) => !prev)}
            aria-expanded={isProfileOpen}
            aria-haspopup="true"
            aria-label="User profile and session menu"
            className={cn(
              "flex items-center gap-2.5 p-1.5 sm:px-2.5 sm:py-1.5 rounded-xl border transition-all text-left cursor-pointer select-none",
              isProfileOpen
                ? "bg-[#EAF1F8] border-[#CBD5E1] shadow-xs"
                : "bg-transparent hover:bg-[#F1F5F9] border-transparent hover:border-[#E2E8F0]"
            )}
          >
            <div className="w-8 h-8 rounded-full bg-[#122F53] text-white flex items-center justify-center text-xs font-bold shadow-sm shrink-0">
              {initials}
            </div>
            <div className="flex flex-col min-w-0 pr-1">
              <div className="font-bold text-[#122F53] text-xs leading-tight truncate max-w-[130px]">
                {displayName}
              </div>
              <div className="text-[10px] text-[#64748B] font-semibold leading-tight truncate mt-0.5 max-w-[130px]">
                {displayRoleTitle}
              </div>
            </div>
            <ChevronDown
              className={cn(
                "w-3.5 h-3.5 text-[#64748B] transition-transform duration-200 shrink-0",
                isProfileOpen && "rotate-180 text-[#122F53]"
              )}
            />
          </button>

          {/* Profile Menu Popover */}
          {isProfileOpen && (
            <div className="absolute right-0 top-full mt-2 w-72 sm:w-80 bg-white rounded-xl shadow-xl border border-[#E2E8F0] py-2 z-50 text-left animate-in fade-in slide-in-from-top-2 duration-150">
              {/* Profile Card Header */}
              <div className="px-3.5 py-2.5 border-b border-[#E2E8F0] flex items-center gap-3 bg-[#F8FAFC]/80">
                <div className="w-10 h-10 rounded-full bg-[#122F53] text-white flex items-center justify-center text-sm font-bold shadow-sm shrink-0">
                  {initials}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-bold text-[#122F53] truncate">
                    {displayName}
                  </div>
                  <div className="text-[11px] text-[#64748B] truncate">
                    {displayCode} &bull; {employee?.official_email || user?.email || "SSP 2.0"}
                  </div>
                </div>
              </div>

              {/* Roles Section */}
              <div className="px-2 pt-2 pb-1">
                <div className="px-2 pb-1 text-[10px] font-bold text-[#64748B] uppercase tracking-wider flex items-center justify-between">
                  <span>Assigned Account Role</span>
                  {isSuperAdmin && (
                    <span className="text-[9px] font-normal text-[#1D4ED8]">Admin Scope Switcher</span>
                  )}
                </div>

                {isSuperAdmin ? (
                  // Super Admin can switch preview roles for testing
                  <div className="space-y-0.5 mt-1 max-h-56 overflow-y-auto">
                    {Object.values(ROLES).map((r) => {
                      const isSelected = r.id === currentRole;
                      return (
                        <button
                          key={r.id}
                          type="button"
                          onClick={() => {
                            onRoleChange(r.id);
                            setIsProfileOpen(false);
                          }}
                          className={cn(
                            "w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs transition-colors cursor-pointer text-left",
                            isSelected
                              ? "bg-[#EAF1F8] text-[#122F53] font-bold"
                              : "text-[#334155] hover:bg-[#F1F5F9] hover:text-[#122F53]"
                          )}
                        >
                          <div className="min-w-0 pr-2">
                            <div className="truncate font-semibold">{r.title}</div>
                            <div className="text-[10px] text-[#64748B] truncate font-normal">
                              {r.scopeDescription}
                            </div>
                          </div>
                          {isSelected && (
                            <Check className="w-4 h-4 text-[#122F53] shrink-0" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  // Standard employees see their verified assigned role
                  <div className="px-2.5 py-2 mt-1 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0]">
                    <div className="flex items-center gap-1.5">
                      <Shield className="w-3.5 h-3.5 text-[#15803D]" />
                      <span className="text-xs font-bold text-[#122F53]">{roleDef.title}</span>
                    </div>
                    <p className="text-[10px] text-[#64748B] mt-0.5 leading-normal">
                      {roleDef.scopeDescription}
                    </p>
                  </div>
                )}
              </div>

              {/* Sign Out Action */}
              <div className="px-2 pt-2 border-t border-[#E2E8F0] mt-1">
                <button
                  type="button"
                  onClick={handleSignOut}
                  disabled={isSigningOut}
                  className="w-full flex items-center gap-2 px-3 py-2 text-xs font-semibold text-[#B91C1C] hover:bg-[#FEF2F2] rounded-lg transition-colors cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                  <span>{isSigningOut ? "Signing Out..." : "Sign Out"}</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}

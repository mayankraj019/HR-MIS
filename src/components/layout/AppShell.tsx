"use client";

import React, { useState } from "react";
import { UserRole } from "@/types/roles";
import { SyncStatus } from "@/types/ui";
import { DesktopSidebar } from "./DesktopSidebar";
import { TopHeader } from "./TopHeader";
import { MobileNavigation } from "./MobileNavigation";
import { SyncStatusIndicator } from "@/components/ui/SyncStatusIndicator";
import { Modal } from "@/components/ui/Modal";
import { NAVIGATION_GROUPS } from "@/config/navigation";
import { ROLES } from "@/types/roles";
import { Button } from "@/components/ui/Button";

interface AppShellProps {
  children: React.ReactNode;
  initialRole?: UserRole;
  pageTitle?: string;
}

export function AppShell({
  children,
  initialRole = "EMPLOYEE",
  pageTitle = "HR MIS Dashboard",
}: AppShellProps) {
  const [currentRole, setCurrentRole] = useState<UserRole>(initialRole);
  const [currentPath, setCurrentPath] = useState<string>("/dashboard");
  const [syncStatus, setSyncStatus] = useState<SyncStatus>("SYNCED");
  const [pendingCount, setPendingCount] = useState<number>(0);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleSyncTrigger = () => {
    setSyncStatus("SYNCING");
    setTimeout(() => {
      setSyncStatus("SYNCED");
      setPendingCount(0);
    }, 1500);
  };

  const handleToggleOffline = () => {
    if (syncStatus === "OFFLINE") {
      setSyncStatus("SYNCING");
      setTimeout(() => {
        setSyncStatus("SYNCED");
        setPendingCount(0);
      }, 1200);
    } else {
      setSyncStatus("OFFLINE");
      setPendingCount(3);
    }
  };

  return (
    <div className="flex h-screen w-full bg-slate-50 overflow-hidden font-sans text-slate-900">
      {/* Desktop Sidebar (hidden on mobile) */}
      <div className="hidden md:flex shrink-0">
        <DesktopSidebar
          currentRole={currentRole}
          currentPath={currentPath}
          onNavigate={(path) => setCurrentPath(path)}
        />
      </div>

      {/* Main View Area */}
      <div className="flex-1 flex flex-col h-screen overflow-hidden">
        {/* Offline sticky warning banner (if offline) */}
        {syncStatus === "OFFLINE" && (
          <SyncStatusIndicator
            status="OFFLINE"
            pendingCount={pendingCount}
            onSyncTrigger={handleSyncTrigger}
          />
        )}

        {/* Global Header */}
        <TopHeader
          currentRole={currentRole}
          onRoleChange={(r) => setCurrentRole(r)}
          syncStatus={syncStatus}
          pendingSyncCount={pendingCount}
          onSyncTrigger={handleSyncTrigger}
          pageTitle={pageTitle}
        />

        {/* Scrollable Page Content */}
        <main className="flex-1 overflow-y-auto p-4 sm:p-6 pb-20 md:pb-6">
          <div className="max-w-6xl mx-auto w-full">
            {/* Quick Testing Bar for UI/UX Evaluation */}
            <div className="mb-4 p-2.5 bg-white border border-slate-200 rounded-md shadow-subtle flex flex-wrap items-center justify-between text-xs gap-2">
              <div className="flex items-center gap-2">
                <span className="font-semibold text-slate-700">UI Testing Controls:</span>
                <span className="text-slate-400">|</span>
                <span className="text-slate-600">
                  Role: <strong>{ROLES[currentRole].title}</strong>
                </span>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={handleToggleOffline}
                  className="h-7 text-xs"
                >
                  {syncStatus === "OFFLINE" ? "Simulate Online Mode" : "Simulate Offline Mode (Airplane)"}
                </Button>
              </div>
            </div>

            {children}
          </div>
        </main>

        {/* Mobile Bottom Navigation (visible only on mobile) */}
        <MobileNavigation
          currentRole={currentRole}
          currentPath={currentPath}
          onNavigate={(path) => setCurrentPath(path)}
          onOpenMenu={() => setMobileMenuOpen(true)}
        />
      </div>

      {/* Mobile Drawer / Full Menu Modal */}
      <Modal
        isOpen={mobileMenuOpen}
        onClose={() => setMobileMenuOpen(false)}
        title="Application Navigation"
        description={`Full module index for ${ROLES[currentRole].title}`}
      >
        <div className="space-y-4 py-2">
          {NAVIGATION_GROUPS.filter((g) => g.allowedRoles.includes(currentRole)).map((g) => (
            <div key={g.id} className="space-y-1.5">
              <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                {g.title}
              </div>
              <div className="grid grid-cols-1 gap-1">
                {g.items
                  .filter((item) => item.allowedRoles.includes(currentRole))
                  .map((item) => (
                    <button
                      key={item.id}
                      onClick={() => {
                        setCurrentPath(item.href);
                        setMobileMenuOpen(false);
                      }}
                      className="w-full text-left px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 rounded-md flex items-center justify-between"
                    >
                      <span>{item.title}</span>
                      {item.badge && (
                        <span className="px-1.5 py-0.5 text-[10px] bg-slate-100 text-slate-600 rounded-full font-bold">
                          {item.badge}
                        </span>
                      )}
                    </button>
                  ))}
              </div>
            </div>
          ))}
        </div>
      </Modal>
    </div>
  );
}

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
import { Menu } from "lucide-react";
import { cn } from "@/lib/utils";

interface AppShellProps {
  children: React.ReactNode;
  initialRole?: UserRole;
  pageTitle?: string;
}

export function AppShell({
  children,
  initialRole = "EMPLOYEE",
  pageTitle,
}: AppShellProps) {
  const [currentRole, setCurrentRole] = useState<UserRole>(initialRole);
  const [currentPath, setCurrentPath] = useState<string>("/dashboard");
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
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
      setSyncStatus("SYNCED");
      setPendingCount(0);
    } else {
      setSyncStatus("OFFLINE");
      setPendingCount(3);
    }
  };

  return (
    <div className="flex flex-col h-screen w-full bg-[#F8FAFC] overflow-hidden font-sans text-[#122F53]">
      {/* Offline sticky warning banner (if offline) */}
      {syncStatus === "OFFLINE" && (
        <SyncStatusIndicator
          status="OFFLINE"
          pendingCount={pendingCount}
          onSyncTrigger={handleSyncTrigger}
        />
      )}

      {/* Global Header spanning full width */}
      <TopHeader
        currentRole={currentRole}
        onRoleChange={(r) => setCurrentRole(r)}
        syncStatus={syncStatus}
        pendingSyncCount={pendingCount}
        onSyncTrigger={handleSyncTrigger}
        pageTitle={pageTitle}
        isSidebarOpen={isSidebarOpen}
        onToggleSidebar={() => setIsSidebarOpen((prev) => !prev)}
      />

      {/* Workspace Body: Sidebar + Main Content */}
      <div className="flex-1 flex overflow-hidden min-h-0 relative">
        {/* Desktop Sidebar (hidden on mobile, collapsible on desktop) */}
        <div
          className={cn(
            "hidden md:block shrink-0 transition-all duration-300 ease-in-out overflow-hidden h-full",
            isSidebarOpen ? "w-72 opacity-100" : "w-0 opacity-0 -ml-1 pointer-events-none"
          )}
        >
          <DesktopSidebar
            currentRole={currentRole}
            currentPath={currentPath}
            onNavigate={(path) => setCurrentPath(path)}
            onCloseSidebar={() => setIsSidebarOpen(false)}
          />
        </div>

        {/* Floating Sidebar Reopen Trigger: positioned just below the header on desktop when sidebar is collapsed */}
        {!isSidebarOpen && (
          <button
            type="button"
            onClick={() => setIsSidebarOpen(true)}
            aria-label="Open sidebar"
            title="Open sidebar"
            className="hidden md:flex absolute top-3 left-4 z-20 p-2 rounded-lg text-[#122F53] hover:text-[#122F53] hover:bg-[#EAF1F8] bg-white border border-[#E2E8F0] shadow-xs transition-colors shrink-0 cursor-pointer items-center justify-center"
          >
            <Menu className="w-4 h-4 text-[#122F53]" />
          </button>
        )}

        {/* Scrollable Page Content */}
        <main
          className={cn(
            "flex-1 overflow-y-auto p-4 sm:p-6 pb-20 md:pb-6 min-w-0 transition-all",
            !isSidebarOpen && "md:pl-16"
          )}
        >
          <div className="max-w-6xl mx-auto w-full space-y-4">
            {/* Status / Quick Action */}
            <div className="flex items-center justify-end">
              <Button
                size="sm"
                onClick={handleToggleOffline}
                className={cn(
                  "h-7 px-3 text-xs font-bold transition-all shadow-xs gap-1.5 cursor-pointer",
                  syncStatus === "OFFLINE"
                    ? "bg-[#B45309] hover:bg-[#92400E] text-white border border-[#B45309]"
                    : "bg-[#15803D] hover:bg-[#166534] text-white border border-[#15803D]"
                )}
              >
                <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
                {syncStatus === "OFFLINE" ? "Offline" : "Online"}
              </Button>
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
              <div className="text-[10px] font-bold text-[#122F53] uppercase tracking-wider">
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
                      className="w-full text-left px-3 py-2 text-xs font-medium text-[#122F53] hover:bg-[#EAF1F8] rounded-md flex items-center justify-between transition-colors"
                    >
                      <span>{item.title}</span>
                      {item.badge && (
                        <span className="px-1.5 py-0.5 text-[10px] bg-[#EAF1F8] text-[#122F53] rounded-full font-bold">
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

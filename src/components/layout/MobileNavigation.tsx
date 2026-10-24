"use client";

import React from "react";
import { UserRole } from "@/types/roles";
import { cn } from "@/lib/utils";
import {
  LayoutDashboard,
  Footprints,
  CheckSquare,
  Menu,
  MapPin,
  CalendarDays,
} from "lucide-react";

interface MobileNavigationProps {
  currentRole: UserRole;
  currentPath?: string;
  onNavigate?: (href: string) => void;
  onOpenMenu?: () => void;
}

export function MobileNavigation({
  currentRole,
  currentPath = "/dashboard",
  onNavigate,
  onOpenMenu,
}: MobileNavigationProps) {
  const primaryItems = [
    {
      id: "home",
      title: "Home",
      href: "/dashboard",
      icon: <LayoutDashboard className="w-5 h-5 text-blue-600" />,
    },
    {
      id: "attendance",
      title: "Attendance",
      href: "/attendance",
      icon: <MapPin className="w-5 h-5 text-emerald-600" />,
      allowedRoles: ["EMPLOYEE", "BLOCK_MANAGER", "DISTRICT_MANAGER"] as UserRole[],
    },
    {
      id: "visits",
      title: "Field Visit",
      href: "/activities/field-visits",
      icon: <Footprints className="w-5 h-5 text-sky-600" />,
      allowedRoles: [
        "EMPLOYEE",
        "BLOCK_MANAGER",
        "DISTRICT_MANAGER",
        "PROGRAMME_MANAGER",
      ] as UserRole[],
    },
    {
      id: "approvals",
      title: "Approvals",
      href: "/approvals",
      icon: <CheckSquare className="w-5 h-5 text-amber-500" />,
      badge: 3,
      allowedRoles: [
        "BLOCK_MANAGER",
        "DISTRICT_MANAGER",
        "PROGRAMME_MANAGER",
        "STATE_MANAGER",
        "SUPER_ADMIN",
      ] as UserRole[],
    },
    {
      id: "leave",
      title: "Leave",
      href: "/leave",
      icon: <CalendarDays className="w-5 h-5 text-rose-600" />,
      allowedRoles: [
        "EMPLOYEE",
        "BLOCK_MANAGER",
        "DISTRICT_MANAGER",
        "PROGRAMME_MANAGER",
        "STATE_MANAGER",
        "MIS_MANAGER",
        "SUPER_ADMIN",
      ] as UserRole[],
    },
  ];

  const visibleItems = primaryItems.filter(
    (item) => !item.allowedRoles || item.allowedRoles.includes(currentRole)
  ).slice(0, 4);

  return (
    <nav className="fixed bottom-0 left-0 right-0 z-40 bg-white border-t border-[#E2E8F0] safe-bottom md:hidden shadow-[0_-2px_6px_rgba(18,47,83,0.04)] select-none">
      <div className="flex items-center justify-around h-16 px-2">
        {visibleItems.map((item) => {
          const isActive = currentPath === item.href;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate?.(item.href)}
              className={cn(
                "flex flex-col items-center justify-center flex-1 h-full py-1.5 text-[10px] font-medium transition-all relative",
                isActive
                  ? "text-[#122F53] font-bold"
                  : "text-[#64748B] hover:text-[#122F53]"
              )}
            >
              <div className="relative">
                <div
                  className={cn(
                    "p-1.5 rounded-full transition-colors",
                    isActive ? "bg-[#EAF1F8] text-[#122F53]" : "text-[#64748B]"
                  )}
                >
                  {item.icon}
                </div>
                {item.badge && (
                  <span className="w-4 h-4 rounded-full bg-[#122F53] text-white text-[9px] font-bold flex items-center justify-center absolute -top-0.5 -right-1.5 shadow-sm">
                    {item.badge}
                  </span>
                )}
              </div>
              <span className="mt-0.5 leading-none">{item.title}</span>
            </button>
          );
        })}

        {/* More Menu Trigger */}
        <button
          type="button"
          onClick={onOpenMenu}
          className="flex flex-col items-center justify-center flex-1 h-full py-1.5 text-[10px] font-medium text-[#64748B] hover:text-[#122F53]"
        >
          <div className="p-1.5">
            <Menu className="w-5 h-5" />
          </div>
          <span className="mt-0.5 leading-none">Menu</span>
        </button>
      </div>
    </nav>
  );
}

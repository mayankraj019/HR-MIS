"use client";

import React from "react";
import { UserRole } from "@/types/roles";
import { NAVIGATION_GROUPS } from "@/config/navigation";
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
  // Mobile primary items for field staff and managers
  const primaryItems = [
    {
      id: "home",
      title: "Home",
      href: "/dashboard",
      icon: <LayoutDashboard className="w-5 h-5" />,
    },
    {
      id: "attendance",
      title: "Attendance",
      href: "/attendance",
      icon: <MapPin className="w-5 h-5" />,
      allowedRoles: ["EMPLOYEE", "REPORTING_MANAGER"],
    },
    {
      id: "visits",
      title: "Field Visit",
      href: "/activities/field-visits",
      icon: <Footprints className="w-5 h-5" />,
      allowedRoles: ["EMPLOYEE", "REPORTING_MANAGER", "PROJECT_COORDINATOR"],
    },
    {
      id: "approvals",
      title: "Approvals",
      href: "/approvals",
      icon: <CheckSquare className="w-5 h-5" />,
      badge: 3,
      allowedRoles: ["REPORTING_MANAGER", "HR_ADMIN", "PROJECT_COORDINATOR"],
    },
    {
      id: "leave",
      title: "Leave",
      href: "/leave",
      icon: <CalendarDays className="w-5 h-5" />,
      allowedRoles: ["EMPLOYEE"],
    },
  ];

  // Filter items visible to role
  const visibleItems = primaryItems.filter(
    (item) => !item.allowedRoles || item.allowedRoles.includes(currentRole)
  ).slice(0, 4);

  return (
    <nav className="fixed bottom-0 left-0 right-0 z-40 bg-white border-t border-slate-200 safe-bottom md:hidden shadow-lg select-none">
      <div className="flex items-center justify-around h-14 px-2">
        {visibleItems.map((item) => {
          const isActive = currentPath === item.href;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate?.(item.href)}
              className={cn(
                "flex flex-col items-center justify-center flex-1 h-full py-1 text-[10px] font-medium transition-colors relative",
                isActive ? "text-slate-900 font-bold" : "text-slate-500 hover:text-slate-800"
              )}
            >
              <div className="relative">
                {item.icon}
                {item.badge && (
                  <span className="w-4 h-4 rounded-full bg-amber-500 text-white text-[9px] font-bold flex items-center justify-center absolute -top-1 -right-2">
                    {item.badge}
                  </span>
                )}
              </div>
              <span className="mt-1 leading-none">{item.title}</span>
            </button>
          );
        })}

        {/* More Menu Trigger */}
        <button
          type="button"
          onClick={onOpenMenu}
          className="flex flex-col items-center justify-center flex-1 h-full py-1 text-[10px] font-medium text-slate-500 hover:text-slate-800"
        >
          <Menu className="w-5 h-5" />
          <span className="mt-1 leading-none">Menu</span>
        </button>
      </div>
    </nav>
  );
}

"use client";

import React, { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { UserRole, ROLES } from "@/types/roles";
import { SkeletonLoader, PermissionDenied } from "@/components/ui/FeedbackStates";
import { Button } from "@/components/ui/Button";
import { AlertCircle, UserX, UserMinus, ShieldAlert, LogOut, RefreshCw } from "lucide-react";

interface ProtectedRouteProps {
  children: React.ReactNode;
  allowedRoles?: UserRole[];
}

export function ProtectedRoute({ children, allowedRoles }: ProtectedRouteProps) {
  const router = useRouter();
  const { user, employee, activeRole, status, errorMessage, isSessionExpired, signOut, refreshProfile } = useAuth();

  useEffect(() => {
    if (status === "UNAUTHENTICATED") {
      const destination = isSessionExpired ? "/login?session_expired=true" : "/login";
      router.replace(destination);
    }
  }, [status, isSessionExpired, router]);

  // Loading state: display skeleton to prevent flashing private or unauthenticated content
  if (status === "LOADING" || status === "UNAUTHENTICATED") {
    return (
      <div className="w-full min-h-[60vh] flex flex-col items-center justify-center p-6 space-y-4">
        <div className="w-full max-w-xl space-y-4">
          <div className="h-6 w-48 bg-[#E2E8F0] rounded animate-pulse" />
          <SkeletonLoader lines={5} />
        </div>
      </div>
    );
  }

  // State: Authenticated user without a linked employee record in the database
  if (status === "UNLINKED") {
    return (
      <div className="w-full min-h-[70vh] flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white border border-[#E2E8F0] rounded-2xl p-6 shadow-md text-center space-y-4">
          <div className="w-12 h-12 rounded-full bg-[#FEF3C7] text-[#B45309] border border-[#FDE68A] flex items-center justify-center mx-auto">
            <UserMinus className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-base font-bold text-[#122F53]">Account Setup Pending</h2>
            <p className="text-xs text-[#64748B] mt-1.5 leading-relaxed">
              Your login identity is authenticated, but no linked employee profile was found in the
              BAIF HR MIS database.
            </p>
          </div>

          <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl p-3 text-left space-y-1.5 text-xs">
            <div className="flex justify-between">
              <span className="text-[#64748B]">Authenticated Identity:</span>
              <span className="font-semibold text-[#122F53] truncate max-w-[200px]">
                {user?.email || "Unknown"}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#64748B]">Auth User ID:</span>
              <span className="font-mono text-[10px] text-[#64748B] truncate max-w-[200px]">
                {user?.id}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#64748B]">Profile Status:</span>
              <span className="font-semibold text-[#B45309]">Unlinked</span>
            </div>
          </div>

          <div className="text-[11px] text-[#64748B] bg-[#FFFBEB] p-2.5 rounded-lg border border-[#FEF3C7] text-left">
            <strong>Administrator Action Required:</strong> Contact your BAIF HR Administrator with
            your official employee code to map this Auth account to your employee record.
          </div>

          <div className="flex items-center gap-2 pt-2">
            <Button
              variant="outline"
              size="sm"
              onClick={refreshProfile}
              className="flex-1 text-xs gap-1.5"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Re-check
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={signOut}
              className="flex-1 text-xs bg-[#B91C1C] hover:bg-[#991B1B] text-white border-none gap-1.5"
            >
              <LogOut className="w-3.5 h-3.5" /> Sign Out
            </Button>
          </div>
        </div>
      </div>
    );
  }

  // State: Deactivated or disabled employee account
  if (status === "INACTIVE") {
    return (
      <div className="w-full min-h-[70vh] flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white border border-[#FECACA] rounded-2xl p-6 shadow-md text-center space-y-4">
          <div className="w-12 h-12 rounded-full bg-[#FEF2F2] text-[#B91C1C] border border-[#FECACA] flex items-center justify-center mx-auto">
            <UserX className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-base font-bold text-[#122F53]">Account Deactivated</h2>
            <p className="text-xs text-[#64748B] mt-1.5 leading-relaxed">
              This employee profile has been deactivated in the BAIF HR MIS. Operational and field
              access is currently restricted.
            </p>
          </div>

          {employee && (
            <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl p-3 text-left space-y-1 text-xs">
              <div className="flex justify-between">
                <span className="text-[#64748B]">Employee Code:</span>
                <span className="font-semibold text-[#122F53]">{employee.employee_code}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#64748B]">Name:</span>
                <span className="font-semibold text-[#122F53]">{employee.full_name}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#64748B]">Designation:</span>
                <span className="text-[#122F53]">{employee.designation}</span>
              </div>
            </div>
          )}

          <div className="text-[11px] text-[#B91C1C] bg-[#FEF2F2] p-2.5 rounded-lg border border-[#FECACA] text-left">
            If you believe this is in error, please contact your Reporting Manager or the HR
            Department.
          </div>

          <div className="pt-2">
            <Button
              variant="outline"
              size="sm"
              onClick={signOut}
              className="w-full text-xs text-[#B91C1C] border-[#FECACA] hover:bg-[#FEF2F2] gap-1.5"
            >
              <LogOut className="w-3.5 h-3.5" /> Sign Out
            </Button>
          </div>
        </div>
      </div>
    );
  }

  // State: Invalid or unrecognized role assignment
  if (status === "INVALID_ROLE") {
    return (
      <div className="w-full min-h-[70vh] flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white border border-[#FED7AA] rounded-2xl p-6 shadow-md text-center space-y-4">
          <div className="w-12 h-12 rounded-full bg-[#FFF7ED] text-[#C2410C] border border-[#FED7AA] flex items-center justify-center mx-auto">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-base font-bold text-[#122F53]">Role Verification Required</h2>
            <p className="text-xs text-[#64748B] mt-1.5 leading-relaxed">
              Your account possesses an unrecognized or unassigned role. Under Phase 1A governance,
              unrecognized roles are quarantined and require administrative confirmation.
            </p>
          </div>

          <div className="text-[11px] text-[#64748B] bg-[#FFF7ED] p-2.5 rounded-lg border border-[#FFEDD5] text-left">
            <strong>Contact System Administrator:</strong> An administrator must assign one of the 7
            standard roles (Super Admin, Programme Manager, State Manager, District Manager, Block
            Manager, MIS Manager, Employee) before you can access modules.
          </div>

          <div className="pt-2">
            <Button
              variant="outline"
              size="sm"
              onClick={signOut}
              className="w-full text-xs gap-1.5"
            >
              <LogOut className="w-3.5 h-3.5" /> Sign Out
            </Button>
          </div>
        </div>
      </div>
    );
  }

  // State: Profile loading failure
  if (status === "PROFILE_ERROR") {
    return (
      <div className="w-full min-h-[70vh] flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white border border-[#FECACA] rounded-2xl p-6 shadow-md text-center space-y-4">
          <div className="w-12 h-12 rounded-full bg-[#FEF2F2] text-[#B91C1C] border border-[#FECACA] flex items-center justify-center mx-auto">
            <AlertCircle className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-base font-bold text-[#122F53]">Profile Load Error</h2>
            <p className="text-xs text-[#64748B] mt-1.5 leading-relaxed">
              Unable to load your employee profile from the database.
            </p>
            {errorMessage && (
              <p className="text-[11px] text-[#B91C1C] font-mono mt-1 break-all bg-[#FEF2F2] p-2 rounded border border-[#FECACA]">
                {errorMessage}
              </p>
            )}
          </div>

          <div className="flex items-center gap-2 pt-2">
            <Button
              variant="outline"
              size="sm"
              onClick={refreshProfile}
              className="flex-1 text-xs gap-1.5"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Retry
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={signOut}
              className="flex-1 text-xs bg-[#B91C1C] hover:bg-[#991B1B] text-white border-none gap-1.5"
            >
              <LogOut className="w-3.5 h-3.5" /> Sign Out
            </Button>
          </div>
        </div>
      </div>
    );
  }

  // Role-based Access Control Check
  if (allowedRoles && activeRole && !allowedRoles.includes(activeRole)) {
    const requiredTitle = allowedRoles.map((r) => ROLES[r]?.title || r).join(" / ");
    return (
      <div className="w-full min-h-[60vh] flex items-center justify-center p-4">
        <PermissionDenied requiredScope={requiredTitle} />
      </div>
    );
  }

  return <>{children}</>;
}

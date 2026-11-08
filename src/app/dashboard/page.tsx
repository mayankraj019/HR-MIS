"use client";

import React, { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { AppShell } from "@/components/layout/AppShell";
import { useAuth } from "@/context/AuthContext";
import { ROLES } from "@/types/roles";
import { Card, CardHeader, CardContent, CardFooter } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { ReportService } from "@/lib/services/reportService";
import { ExecutiveDashboardMetrics } from "@/types/reports";
import {
  MapPin,
  Footprints,
  CalendarDays,
  Shield,
  ArrowRight,
  Clock,
  CheckCircle2,
  UserCheck,
  Layers,
  FileSpreadsheet,
  TrendingUp,
} from "lucide-react";

export default function DashboardPage() {
  const router = useRouter();
  const { user, employee, activeRole } = useAuth();
  const [activeTab, setActiveTab] = useState<"overview" | "system">("overview");
  const [metrics, setMetrics] = useState<ExecutiveDashboardMetrics | null>(null);

  const currentRole = activeRole || "EMPLOYEE";
  const roleDef = ROLES[currentRole];

  useEffect(() => {
    const today = new Date().toISOString().slice(0, 10);
    const startOfMonth = new Date(new Date().getFullYear(), new Date().getMonth(), 1)
      .toISOString()
      .slice(0, 10);

    ReportService.getDashboardSummaryMetrics({
      startDate: startOfMonth,
      endDate: today,
    })
      .then((res) => setMetrics(res))
      .catch((err) => console.warn("Dashboard metrics load error:", err));
  }, []);

  return (
    <ProtectedRoute>
      <AppShell pageTitle="Home / My Work">
        <div className="space-y-6">
          {/* Welcome Banner */}
          <div className="bg-gradient-to-r from-[#122F53] via-[#1E3A8A] to-[#0284C7] rounded-2xl p-6 text-white shadow-md relative overflow-hidden">
            <div className="absolute right-0 top-0 bottom-0 opacity-10 pointer-events-none flex items-center pr-6">
              <Shield className="w-48 h-48 text-white" />
            </div>

            <div className="relative z-10 space-y-2 max-w-2xl">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-white/20 text-white backdrop-blur-xs uppercase tracking-wider">
                  SSP 2.0 HR MIS
                </span>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${roleDef.badgeColor}`}
                >
                  {roleDef.title}
                </span>
              </div>

              <h1 className="text-xl sm:text-2xl font-bold tracking-tight">
                Welcome back, {employee?.full_name || user?.email?.split("@")[0] || "Team Member"}!
              </h1>

              <p className="text-xs sm:text-sm text-blue-100/90 leading-relaxed">
                {employee?.designation ? `${employee.designation} • ` : ""}
                Employee Code: <span className="font-mono font-semibold">{employee?.employee_code || "Pending"}</span>
                {employee?.official_email ? ` • ${employee.official_email}` : ""}
              </p>
            </div>
          </div>

          {/* Tab Navigation */}
          <div className="flex border-b border-[#E2E8F0] space-x-6 text-xs font-semibold">
            <button
              onClick={() => setActiveTab("overview")}
              className={`pb-3 transition-colors relative cursor-pointer ${
                activeTab === "overview"
                  ? "text-[#122F53] border-b-2 border-[#122F53]"
                  : "text-[#64748B] hover:text-[#122F53]"
              }`}
            >
              Operational Overview
            </button>
            <button
              onClick={() => setActiveTab("system")}
              className={`pb-3 transition-colors relative cursor-pointer ${
                activeTab === "system"
                  ? "text-[#122F53] border-b-2 border-[#122F53]"
                  : "text-[#64748B] hover:text-[#122F53]"
              }`}
            >
              Account & Security Details
            </button>
          </div>

          {activeTab === "overview" && (
            <div className="space-y-6">
              {/* Executive & Operational Metrics Strip */}
              {metrics && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-bold text-[#122F53] flex items-center gap-2">
                      <TrendingUp className="w-4 h-4 text-emerald-600" />
                      Executive KPI Summary &bull; MTD
                    </h2>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => router.push("/reports")}
                      className="text-xs gap-1 text-[#122F53] border-[#CBD5E1]"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                      View Full Reports & Exports &rarr;
                    </Button>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                    <Card className="border-[#CBD5E1] bg-white">
                      <CardContent className="p-3 text-center">
                        <span className="text-[11px] font-medium text-[#64748B] block">Staff in Scope</span>
                        <span className="text-lg font-bold text-[#122F53]">{metrics.activeStaffCount}</span>
                      </CardContent>
                    </Card>

                    <Card className="border-[#CBD5E1] bg-white">
                      <CardContent className="p-3 text-center">
                        <span className="text-[11px] font-medium text-[#64748B] block">Attendance Rate</span>
                        <span className="text-lg font-bold text-[#059669]">{metrics.attendanceRatePercent}%</span>
                      </CardContent>
                    </Card>

                    <Card className="border-[#CBD5E1] bg-white">
                      <CardContent className="p-3 text-center">
                        <span className="text-[11px] font-medium text-[#64748B] block">DAR Hours</span>
                        <span className="text-lg font-bold text-[#1D4ED8]">{metrics.totalDarHours}</span>
                      </CardContent>
                    </Card>

                    <Card className="border-[#CBD5E1] bg-white">
                      <CardContent className="p-3 text-center">
                        <span className="text-[11px] font-medium text-[#64748B] block">Field Visits</span>
                        <span className="text-lg font-bold text-[#0891B2]">{metrics.totalFieldVisits}</span>
                      </CardContent>
                    </Card>

                    <Card className="border-[#CBD5E1] bg-white">
                      <CardContent className="p-3 text-center">
                        <span className="text-[11px] font-medium text-[#64748B] block">Pending Leaves</span>
                        <span className="text-lg font-bold text-[#D97706]">{metrics.pendingLeavesCount}</span>
                      </CardContent>
                    </Card>

                    <Card className="border-[#CBD5E1] bg-white">
                      <CardContent className="p-3 text-center">
                        <span className="text-[11px] font-medium text-[#64748B] block">Compliance</span>
                        <span className="text-lg font-bold text-[#4F46E5]">{metrics.activeComplianceRatePercent}%</span>
                      </CardContent>
                    </Card>
                  </div>
                </div>
              )}

              {/* Quick Action Tiles */}
              <div>
                <h2 className="text-sm font-bold text-[#122F53] mb-3">Primary Operational Modules</h2>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  {/* Attendance Card */}
                  <Card className="hover:shadow-md transition-shadow border-[#CBD5E1] flex flex-col justify-between">
                    <CardHeader className="pb-2">
                      <div className="flex items-center justify-between">
                        <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
                          <MapPin className="w-5 h-5" />
                        </div>
                        <StatusBadge status="PRESENT" />
                      </div>
                      <h3 className="text-sm font-bold text-[#122F53] mt-3">GPS Attendance</h3>
                      <p className="text-xs text-[#64748B] mt-0.5">
                        High accuracy check-in and checkout with geofence verification.
                      </p>
                    </CardHeader>
                    <CardFooter className="pt-2">
                      <Button
                        size="sm"
                        variant="primary"
                        onClick={() => router.push("/attendance")}
                        className="w-full text-xs gap-1.5 bg-[#122F53]"
                      >
                        Open Attendance <ArrowRight className="w-3.5 h-3.5" />
                      </Button>
                    </CardFooter>
                  </Card>

                  {/* Field Activities Card */}
                  <Card className="hover:shadow-md transition-shadow border-[#CBD5E1] flex flex-col justify-between">
                    <CardHeader className="pb-2">
                      <div className="flex items-center justify-between">
                        <div className="w-10 h-10 rounded-xl bg-sky-50 text-sky-700 flex items-center justify-center">
                          <Footprints className="w-5 h-5" />
                        </div>
                        <StatusBadge status="SUBMITTED" />
                      </div>
                      <h3 className="text-sm font-bold text-[#122F53] mt-3">Field Visits & DAR</h3>
                      <p className="text-xs text-[#64748B] mt-0.5">
                        Record village visits, beneficiary interactions, and daily activity reports.
                      </p>
                    </CardHeader>
                    <CardFooter className="pt-2">
                      <Button
                        size="sm"
                        variant="primary"
                        onClick={() => router.push("/activities")}
                        className="w-full text-xs gap-1.5 bg-[#122F53]"
                      >
                        Open Activities <ArrowRight className="w-3.5 h-3.5" />
                      </Button>
                    </CardFooter>
                  </Card>

                  {/* Leave Management Card */}
                  <Card className="hover:shadow-md transition-shadow border-[#CBD5E1] flex flex-col justify-between">
                    <CardHeader className="pb-2">
                      <div className="flex items-center justify-between">
                        <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-700 flex items-center justify-center">
                          <CalendarDays className="w-5 h-5" />
                        </div>
                        <StatusBadge status="HALF_DAY" />
                      </div>
                      <h3 className="text-sm font-bold text-[#122F53] mt-3">Leave Management</h3>
                      <p className="text-xs text-[#64748B] mt-0.5">
                        Submit leave requests, check entitlement balance, and view manager approvals.
                      </p>
                    </CardHeader>
                    <CardFooter className="pt-2">
                      <Button
                        size="sm"
                        variant="primary"
                        onClick={() => router.push("/leave")}
                        className="w-full text-xs gap-1.5 bg-[#122F53]"
                      >
                        Manage Leave <ArrowRight className="w-3.5 h-3.5" />
                      </Button>
                    </CardFooter>
                  </Card>
                </div>
              </div>

              {/* Status / Live Summary */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <Card className="border-[#CBD5E1]">
                  <CardHeader className="pb-2">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-[#64748B] flex items-center gap-1.5">
                      <Clock className="w-4 h-4 text-[#1D4ED8]" />
                      Today&apos;s Attendance Status
                    </h3>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <div className="p-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl flex items-center justify-between">
                      <div>
                        <div className="text-xs font-semibold text-[#122F53]">Attendance Check-in</div>
                        <div className="text-[11px] text-[#64748B]">Same-day attendance required by 10:00 AM</div>
                      </div>
                      <span className="px-2.5 py-1 text-xs font-bold rounded-lg bg-amber-50 text-amber-700 border border-amber-200">
                        Pending Punch
                      </span>
                    </div>

                    <div className="text-[11px] text-[#64748B]">
                      Punches are geoverified against assigned block or district boundaries.
                    </div>
                  </CardContent>
                </Card>

                <Card className="border-[#CBD5E1]">
                  <CardHeader className="pb-2">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-[#64748B] flex items-center gap-1.5">
                      <UserCheck className="w-4 h-4 text-[#15803D]" />
                      Role Authorization Scope
                    </h3>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <div className="p-3 bg-[#F0FDF4] border border-[#BBF7D0] rounded-xl">
                      <div className="text-xs font-bold text-[#166534] flex items-center gap-1.5">
                        <CheckCircle2 className="w-4 h-4" />
                        {roleDef.title} Scope Active
                      </div>
                      <p className="text-[11px] text-[#15803D] mt-1 leading-relaxed">
                        {roleDef.scopeDescription}
                      </p>
                    </div>

                    <div className="text-[11px] text-[#64748B]">
                      Database enforcement is governed by PostgreSQL Row Level Security (RLS).
                    </div>
                  </CardContent>
                </Card>
              </div>
            </div>
          )}

          {activeTab === "system" && (
            <div className="space-y-4">
              <Card className="border-[#CBD5E1]">
                <CardHeader>
                  <h3 className="text-sm font-bold text-[#122F53] flex items-center gap-2">
                    <Layers className="w-4 h-4 text-[#1D4ED8]" />
                    Verified Identity & Session Parameters
                  </h3>
                </CardHeader>
                <CardContent className="space-y-3 text-xs">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="p-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl space-y-1">
                      <span className="text-[#64748B] block text-[11px]">Employee Master ID</span>
                      <span className="font-mono font-bold text-[#122F53]">{employee?.id || "N/A"}</span>
                    </div>

                    <div className="p-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl space-y-1">
                      <span className="text-[#64748B] block text-[11px]">Auth Identity UID</span>
                      <span className="font-mono font-bold text-[#122F53]">{user?.id || "N/A"}</span>
                    </div>

                    <div className="p-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl space-y-1">
                      <span className="text-[#64748B] block text-[11px]">Primary Role</span>
                      <span className="font-bold text-[#122F53]">{employee?.primary_role || "N/A"}</span>
                    </div>

                    <div className="p-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl space-y-1">
                      <span className="text-[#64748B] block text-[11px]">Account Activation Status</span>
                      <span className="font-bold text-[#15803D]">
                        {employee?.is_active ? "Active" : "Disabled"}
                      </span>
                    </div>
                  </div>

                  <div className="p-3 bg-[#EFF6FF] border border-[#BFDBFE] rounded-xl text-[11px] text-[#1E40AF]">
                    <strong>Client-Side Boundary Invariant:</strong> Client-side role badges and
                    navigation filters provide user convenience only. All database queries,
                    geographic scopes, and managerial approval rights are verified on each request
                    by PostgreSQL Row Level Security (RLS) policies.
                  </div>
                </CardContent>
              </Card>
            </div>
          )}
        </div>
      </AppShell>
    </ProtectedRoute>
  );
}

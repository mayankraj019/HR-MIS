"use client";

import React, { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { AppShell } from "@/components/layout/AppShell";
import { useAuth } from "@/context/AuthContext";
import { Card, CardHeader, CardContent } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Textarea } from "@/components/ui/Textarea";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Modal } from "@/components/ui/Modal";
import {
  CalendarDays,
  MapPin,
  Luggage,
  ListTodo,
  UserCheck,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  Search,
  ExternalLink,
} from "lucide-react";
import { LeaveService } from "@/lib/services/leaveService";
import { AttendanceService } from "@/lib/services/attendanceService";
import { TourService } from "@/lib/services/tourService";
import { WorkPlanService } from "@/lib/services/workPlanService";
import { ExitService } from "@/lib/services/exitService";
import { LeaveRequestWithDetails } from "@/types/leave";
import { HydratedRegularisation } from "@/types/attendance";
import { TourPlanWithDetails, TourReportWithDetails } from "@/types/tours";
import { WorkPlanWithActivities } from "@/types/workPlanning";
import { EmployeeExitCaseRecord } from "@/types/lifecycle";

const ALLOWED_APPROVAL_ROLES = [
  "SUPER_ADMIN",
  "PROGRAMME_MANAGER",
  "STATE_MANAGER",
  "DISTRICT_MANAGER",
  "BLOCK_MANAGER",
] as const;

export default function ApprovalsPage() {
  const router = useRouter();
  const { employee, role, activeRole } = useAuth();
  const currentRole = (activeRole || role || "EMPLOYEE") as string;

  const [activeTab, setActiveTab] = useState<
    "leaves" | "regularisations" | "tours" | "plans" | "exits"
  >("leaves");

  // Data States
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  // Items
  const [leaveRequests, setLeaveRequests] = useState<LeaveRequestWithDetails[]>([]);
  const [regularisations, setRegularisations] = useState<HydratedRegularisation[]>([]);
  const [tourPlans, setTourPlans] = useState<TourPlanWithDetails[]>([]);
  const [tourReports, setTourReports] = useState<TourReportWithDetails[]>([]);
  const [workPlans, setWorkPlans] = useState<WorkPlanWithActivities[]>([]);
  const [exitCases, setExitCases] = useState<EmployeeExitCaseRecord[]>([]);

  // Action Modals State
  const [actionModal, setActionModal] = useState<{
    isOpen: boolean;
    type: "APPROVE" | "REJECT" | "RETURN";
    category: "leave" | "regularisation" | "tourPlan" | "tourReport" | "workPlan" | "exit";
    item: any;
    remarks: string;
    loading: boolean;
  }>({
    isOpen: false,
    type: "APPROVE",
    category: "leave",
    item: null,
    remarks: "",
    loading: false,
  });

  // Load All Pending Items
  const loadApprovals = useCallback(async () => {
    if (!employee?.id) return;
    setLoading(true);
    setFeedback(null);

    try {
      const [
        leavesRes,
        regsRes,
        toursPlanRes,
        toursReportRes,
        plansRes,
        exitsRes,
      ] = await Promise.allSettled([
        LeaveService.getLeaveRequests({ approvalStatus: "SUBMITTED" }),
        AttendanceService.getRegularisationRequests({ isManagerView: true, status: "SUBMITTED" }),
        TourService.getTourPlans({ approvalStatus: "SUBMITTED" }),
        TourService.getTourReports({ approvalStatus: "SUBMITTED" }),
        WorkPlanService.getWorkPlans({ status: "SUBMITTED" }),
        ExitService.getExitCases({ status: "PENDING_CLEARANCE" }),
      ]);

      if (leavesRes.status === "fulfilled") setLeaveRequests(leavesRes.value);
      if (regsRes.status === "fulfilled") setRegularisations(regsRes.value);
      if (toursPlanRes.status === "fulfilled") setTourPlans(toursPlanRes.value);
      if (toursReportRes.status === "fulfilled") setTourReports(toursReportRes.value);
      if (plansRes.status === "fulfilled") setWorkPlans(plansRes.value);
      if (exitsRes.status === "fulfilled") setExitCases(exitsRes.value);
    } catch (err: any) {
      setFeedback({
        type: "error",
        message: err.message || "Failed to load approval items.",
      });
    } finally {
      setLoading(false);
    }
  }, [employee?.id]);

  useEffect(() => {
    loadApprovals();
  }, [loadApprovals]);

  // Open review modal
  const openReviewModal = (
    category: "leave" | "regularisation" | "tourPlan" | "tourReport" | "workPlan" | "exit",
    type: "APPROVE" | "REJECT" | "RETURN",
    item: any
  ) => {
    // Anti-self-approval guard check on UI level as well
    const itemEmpId = item.employee_id || item.employee?.id;
    if (itemEmpId === employee?.id) {
      setFeedback({
        type: "error",
        message:
          "Separation of Duties Violation: You cannot review or approve your own requests.",
      });
      return;
    }

    setActionModal({
      isOpen: true,
      category,
      type,
      item,
      remarks: "",
      loading: false,
    });
  };

  // Submit review action
  const handleExecuteReview = async () => {
    if (!actionModal.item || !employee?.id) return;

    if (
      (actionModal.type === "REJECT" || actionModal.type === "RETURN") &&
      (!actionModal.remarks || actionModal.remarks.trim().length < 5)
    ) {
      setFeedback({
        type: "error",
        message:
          "Mandatory Remarks Violation: Substantive review remarks (minimum 5 characters) are required for rejection or return.",
      });
      return;
    }

    setActionModal((prev) => ({ ...prev, loading: true }));
    setFeedback(null);

    try {
      const { category, type, item, remarks } = actionModal;

      if (category === "leave") {
        await LeaveService.reviewLeave(
          {
            requestId: item.id,
            reviewerEmployeeId: employee.id,
            action: type === "APPROVE" ? "APPROVE" : "REJECT",
            remarks: remarks.trim() || undefined,
          },
          employee.id,
          currentRole
        );
      } else if (category === "regularisation") {
        await AttendanceService.reviewRegularisation({
          id: item.id,
          action: type === "APPROVE" ? "APPROVE" : "REJECT",
          managerEmployeeId: employee.id,
          rejectionReason: remarks.trim() || undefined,
        });
      } else if (category === "tourPlan") {
        await TourService.reviewTourPlan(
          {
            planId: item.id,
            reviewerEmployeeId: employee.id,
            action: type === "APPROVE" ? "APPROVE" : "REJECT",
            remarks: remarks.trim() || undefined,
          },
          employee.id,
          currentRole
        );
      } else if (category === "tourReport") {
        await TourService.reviewTourReport(
          {
            reportId: item.id,
            reviewerEmployeeId: employee.id,
            action: type === "APPROVE" ? "APPROVE" : "REJECT",
            remarks: remarks.trim() || undefined,
          },
          employee.id
        );
      } else if (category === "workPlan") {
        await WorkPlanService.reviewWorkPlan({
          planId: item.id,
          reviewerEmployeeId: employee.id,
          action: type === "APPROVE" ? "APPROVE" : type === "RETURN" ? "RETURN_FOR_CORRECTION" : "REJECT",
          reviewRemarks: remarks.trim(),
        });
      }

      setFeedback({
        type: "success",
        message: `Request successfully ${
          type === "APPROVE" ? "approved" : type === "RETURN" ? "returned for revision" : "rejected"
        }.`,
      });

      setActionModal((prev) => ({ ...prev, isOpen: false }));
      await loadApprovals();
    } catch (err: any) {
      setFeedback({
        type: "error",
        message: err.message || "Review submission failed.",
      });
      setActionModal((prev) => ({ ...prev, loading: false }));
    }
  };

  // Counts
  const pendingLeavesCount = leaveRequests.length;
  const pendingRegsCount = regularisations.length;
  const pendingToursCount = tourPlans.length + tourReports.length;
  const pendingPlansCount = workPlans.length;
  const pendingExitsCount = exitCases.length;
  const totalPending =
    pendingLeavesCount +
    pendingRegsCount +
    pendingToursCount +
    pendingPlansCount +
    pendingExitsCount;

  return (
    <ProtectedRoute allowedRoles={[...ALLOWED_APPROVAL_ROLES]}>
      <AppShell pageTitle="Team Approvals & Governance Inbox">
        <div className="space-y-6 max-w-7xl mx-auto text-left">
          {/* Header Banner */}
          <div className="bg-gradient-to-r from-[#122F53] via-[#1E3A8A] to-[#0284C7] rounded-2xl p-6 text-white shadow-md flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-white/20 uppercase tracking-wider">
                  Governance & Approvals
                </span>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-400/30 text-amber-200 border border-amber-300/40">
                  {totalPending} Pending In Scope
                </span>
              </div>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight">
                Team Approvals Inbox
              </h1>
              <p className="text-xs sm:text-sm text-blue-100/90 max-w-2xl leading-relaxed">
                Centralized multi-level authorization portal for Leave Requests, Attendance Regularisations,
                Tour Plans, Expense Claims, Work Plans, and Exit Clearances.
              </p>
            </div>

            <Button
              variant="outline"
              size="sm"
              onClick={loadApprovals}
              disabled={loading}
              className="bg-white/10 hover:bg-white/20 text-white border-white/30 text-xs gap-1.5 self-start sm:self-auto shrink-0"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
              Refresh Queues
            </Button>
          </div>

          {/* Feedback Alert */}
          {feedback && (
            <div
              className={`p-4 rounded-xl text-xs flex items-center justify-between border ${
                feedback.type === "success"
                  ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                  : "bg-red-50 text-red-800 border-red-200"
              }`}
            >
              <div className="flex items-center gap-2">
                {feedback.type === "success" ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                ) : (
                  <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
                )}
                <span>{feedback.message}</span>
              </div>
              <button
                type="button"
                onClick={() => setFeedback(null)}
                className="text-xs font-bold hover:underline ml-4"
              >
                Dismiss
              </button>
            </div>
          )}

          {/* KPI Summary Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <Card
              className={`cursor-pointer transition-all border ${
                activeTab === "leaves"
                  ? "border-[#1D4ED8] bg-blue-50/50 shadow-sm"
                  : "border-[#E2E8F0] hover:border-slate-300"
              }`}
              onClick={() => setActiveTab("leaves")}
            >
              <CardContent className="p-3.5 flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
                  <CalendarDays className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <span className="text-[11px] font-medium text-slate-500 block truncate">
                    Pending Leave
                  </span>
                  <span className="text-lg font-bold text-[#122F53] leading-none">
                    {pendingLeavesCount}
                  </span>
                </div>
              </CardContent>
            </Card>

            <Card
              className={`cursor-pointer transition-all border ${
                activeTab === "regularisations"
                  ? "border-[#1D4ED8] bg-blue-50/50 shadow-sm"
                  : "border-[#E2E8F0] hover:border-slate-300"
              }`}
              onClick={() => setActiveTab("regularisations")}
            >
              <CardContent className="p-3.5 flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                  <MapPin className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <span className="text-[11px] font-medium text-slate-500 block truncate">
                    Regularisation
                  </span>
                  <span className="text-lg font-bold text-[#122F53] leading-none">
                    {pendingRegsCount}
                  </span>
                </div>
              </CardContent>
            </Card>

            <Card
              className={`cursor-pointer transition-all border ${
                activeTab === "tours"
                  ? "border-[#1D4ED8] bg-blue-50/50 shadow-sm"
                  : "border-[#E2E8F0] hover:border-slate-300"
              }`}
              onClick={() => setActiveTab("tours")}
            >
              <CardContent className="p-3.5 flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                  <Luggage className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <span className="text-[11px] font-medium text-slate-500 block truncate">
                    Tours & Claims
                  </span>
                  <span className="text-lg font-bold text-[#122F53] leading-none">
                    {pendingToursCount}
                  </span>
                </div>
              </CardContent>
            </Card>

            <Card
              className={`cursor-pointer transition-all border ${
                activeTab === "plans"
                  ? "border-[#1D4ED8] bg-blue-50/50 shadow-sm"
                  : "border-[#E2E8F0] hover:border-slate-300"
              }`}
              onClick={() => setActiveTab("plans")}
            >
              <CardContent className="p-3.5 flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                  <ListTodo className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <span className="text-[11px] font-medium text-slate-500 block truncate">
                    Work Plans
                  </span>
                  <span className="text-lg font-bold text-[#122F53] leading-none">
                    {pendingPlansCount}
                  </span>
                </div>
              </CardContent>
            </Card>

            <Card
              className={`cursor-pointer transition-all border ${
                activeTab === "exits"
                  ? "border-[#1D4ED8] bg-blue-50/50 shadow-sm"
                  : "border-[#E2E8F0] hover:border-slate-300"
              }`}
              onClick={() => setActiveTab("exits")}
            >
              <CardContent className="p-3.5 flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-purple-50 text-purple-600 flex items-center justify-center shrink-0">
                  <UserCheck className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <span className="text-[11px] font-medium text-slate-500 block truncate">
                    Exit Clearances
                  </span>
                  <span className="text-lg font-bold text-[#122F53] leading-none">
                    {pendingExitsCount}
                  </span>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Search & Navigation Bar */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 border-b border-[#E2E8F0] pb-3">
            <div className="flex items-center space-x-2 overflow-x-auto text-xs font-semibold">
              <button
                type="button"
                onClick={() => setActiveTab("leaves")}
                className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
                  activeTab === "leaves"
                    ? "bg-[#122F53] text-white"
                    : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                Leaves ({pendingLeavesCount})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("regularisations")}
                className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
                  activeTab === "regularisations"
                    ? "bg-[#122F53] text-white"
                    : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                Regularisations ({pendingRegsCount})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("tours")}
                className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
                  activeTab === "tours"
                    ? "bg-[#122F53] text-white"
                    : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                Tours & Claims ({pendingToursCount})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("plans")}
                className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
                  activeTab === "plans"
                    ? "bg-[#122F53] text-white"
                    : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                Work Plans ({pendingPlansCount})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("exits")}
                className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
                  activeTab === "exits"
                    ? "bg-[#122F53] text-white"
                    : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                Exit Clearances ({pendingExitsCount})
              </button>
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <Input
                placeholder="Search staff or code..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-8 text-xs h-8"
              />
            </div>
          </div>

          {/* TAB 1: LEAVES */}
          {activeTab === "leaves" && (
            <Card className="border-[#CBD5E1]">
              <CardHeader className="py-3 px-4 border-b border-[#E2E8F0] flex flex-row items-center justify-between">
                <div>
                  <h2 className="text-sm font-bold text-[#122F53]">
                    Pending Leave Applications ({pendingLeavesCount})
                  </h2>
                  <p className="text-[11px] text-slate-500">
                    Review and authorize employee casual, sick, earned, or duty leave requests.
                  </p>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => router.push("/leave")}
                  className="text-xs gap-1"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  Open Leave Module
                </Button>
              </CardHeader>
              <CardContent className="p-0">
                {leaveRequests.length === 0 ? (
                  <div className="p-8 text-center text-xs text-slate-500">
                    <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto mb-2" />
                    No pending leave applications in your authorization scope.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left border-collapse">
                      <thead>
                        <tr className="bg-slate-50 border-b border-[#E2E8F0] text-slate-600 font-semibold">
                          <th className="py-2.5 px-4">Employee</th>
                          <th className="py-2.5 px-4">Leave Type</th>
                          <th className="py-2.5 px-4">Duration & Dates</th>
                          <th className="py-2.5 px-4">Reason</th>
                          <th className="py-2.5 px-4 text-right">Review Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E2E8F0]">
                        {leaveRequests.map((req) => {
                          const isSelf = req.employee_id === employee?.id;
                          return (
                            <tr key={req.id} className="hover:bg-slate-50/70 transition-colors">
                              <td className="py-3 px-4 font-medium text-slate-900">
                                <div>{req.employee?.full_name || "Staff Member"}</div>
                                <div className="text-[10px] text-slate-500 font-mono">
                                  {req.employee?.employee_code || "Pending"}
                                </div>
                              </td>
                              <td className="py-3 px-4">
                                <span className="px-2 py-0.5 rounded font-bold bg-blue-50 text-blue-700 text-[10px]">
                                  {req.leave_type?.name || "Leave"}
                                </span>
                              </td>
                              <td className="py-3 px-4 text-slate-700">
                                <div>
                                  {req.start_date} to {req.end_date}
                                </div>
                                <div className="text-[10px] text-slate-500">
                                  {req.total_days} {req.total_days === 1 ? "day" : "days"}{" "}
                                  {req.is_half_day ? "(Half Day)" : ""}
                                </div>
                              </td>
                              <td className="py-3 px-4 text-slate-600 max-w-xs truncate">
                                {req.reason || "Not specified"}
                              </td>
                              <td className="py-3 px-4 text-right space-x-1.5 whitespace-nowrap">
                                {isSelf ? (
                                  <span className="text-[10px] font-bold text-amber-700 bg-amber-50 px-2 py-1 rounded border border-amber-200">
                                    Self-Approval Prohibited
                                  </span>
                                ) : (
                                  <>
                                    <Button
                                      size="sm"
                                      variant="primary"
                                      onClick={() => openReviewModal("leave", "APPROVE", req)}
                                      className="text-xs bg-emerald-600 hover:bg-emerald-700 h-7 px-2.5"
                                    >
                                      Approve
                                    </Button>
                                    <Button
                                      size="sm"
                                      variant="outline"
                                      onClick={() => openReviewModal("leave", "REJECT", req)}
                                      className="text-xs text-rose-600 border-rose-200 hover:bg-rose-50 h-7 px-2.5"
                                    >
                                      Reject
                                    </Button>
                                  </>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          {/* TAB 2: REGULARISATIONS */}
          {activeTab === "regularisations" && (
            <Card className="border-[#CBD5E1]">
              <CardHeader className="py-3 px-4 border-b border-[#E2E8F0] flex flex-row items-center justify-between">
                <div>
                  <h2 className="text-sm font-bold text-[#122F53]">
                    Attendance Regularisation Requests ({pendingRegsCount})
                  </h2>
                  <p className="text-[11px] text-slate-500">
                    Authorize post-facto field punches, grace period waivers, or missed biometric check-outs.
                  </p>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => router.push("/attendance")}
                  className="text-xs gap-1"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  Open Attendance Module
                </Button>
              </CardHeader>
              <CardContent className="p-0">
                {regularisations.length === 0 ? (
                  <div className="p-8 text-center text-xs text-slate-500">
                    <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto mb-2" />
                    Zero pending attendance regularisations.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left border-collapse">
                      <thead>
                        <tr className="bg-slate-50 border-b border-[#E2E8F0] text-slate-600 font-semibold">
                          <th className="py-2.5 px-4">Staff Member</th>
                          <th className="py-2.5 px-4">Date</th>
                          <th className="py-2.5 px-4">Location & Times</th>
                          <th className="py-2.5 px-4">Justification</th>
                          <th className="py-2.5 px-4 text-right">Review Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E2E8F0]">
                        {regularisations.map((reg) => {
                          const isSelf = reg.employee_id === employee?.id;
                          return (
                            <tr key={reg.id} className="hover:bg-slate-50/70 transition-colors">
                              <td className="py-3 px-4 font-medium text-slate-900">
                                <div>{reg.employeeName || "Staff Member"}</div>
                                <div className="text-[10px] text-slate-500 font-mono">
                                  {reg.employeeCode || "Pending"}
                                </div>
                              </td>
                              <td className="py-3 px-4 font-mono text-slate-800">
                                {reg.attendance_date}
                              </td>
                              <td className="py-3 px-4 text-slate-700">
                                <div>{reg.work_location_type || "OFFICE"}</div>
                                <div className="text-[10px] text-slate-500">
                                  {reg.requested_check_in ? new Date(reg.requested_check_in).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : "--:--"}
                                </div>
                              </td>
                              <td className="py-3 px-4 text-slate-600 max-w-xs truncate">
                                {reg.reason}
                              </td>
                              <td className="py-3 px-4 text-right space-x-1.5 whitespace-nowrap">
                                {isSelf ? (
                                  <span className="text-[10px] font-bold text-amber-700 bg-amber-50 px-2 py-1 rounded border border-amber-200">
                                    Self-Approval Prohibited
                                  </span>
                                ) : (
                                  <>
                                    <Button
                                      size="sm"
                                      variant="primary"
                                      onClick={() => openReviewModal("regularisation", "APPROVE", reg)}
                                      className="text-xs bg-emerald-600 hover:bg-emerald-700 h-7 px-2.5"
                                    >
                                      Approve
                                    </Button>
                                    <Button
                                      size="sm"
                                      variant="outline"
                                      onClick={() => openReviewModal("regularisation", "REJECT", reg)}
                                      className="text-xs text-rose-600 border-rose-200 hover:bg-rose-50 h-7 px-2.5"
                                    >
                                      Reject
                                    </Button>
                                  </>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          {/* TAB 3: TOURS & CLAIMS */}
          {activeTab === "tours" && (
            <Card className="border-[#CBD5E1]">
              <CardHeader className="py-3 px-4 border-b border-[#E2E8F0] flex flex-row items-center justify-between">
                <div>
                  <h2 className="text-sm font-bold text-[#122F53]">
                    Tour Plans & Expense Claims ({pendingToursCount})
                  </h2>
                  <p className="text-[11px] text-slate-500">
                    Review pre-travel tour itineraries, budget advances, and post-travel financial claims.
                  </p>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => router.push("/activities/tours")}
                  className="text-xs gap-1"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  Open Tour Module
                </Button>
              </CardHeader>
              <CardContent className="p-0">
                {pendingToursCount === 0 ? (
                  <div className="p-8 text-center text-xs text-slate-500">
                    <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto mb-2" />
                    Zero pending tour itineraries or expense claims.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left border-collapse">
                      <thead>
                        <tr className="bg-slate-50 border-b border-[#E2E8F0] text-slate-600 font-semibold">
                          <th className="py-2.5 px-4">Type</th>
                          <th className="py-2.5 px-4">Staff Member</th>
                          <th className="py-2.5 px-4">Destination & Purpose</th>
                          <th className="py-2.5 px-4">Dates & Budget</th>
                          <th className="py-2.5 px-4 text-right">Review Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E2E8F0]">
                        {tourPlans.map((plan) => {
                          const isSelf = plan.employee_id === employee?.id;
                          return (
                            <tr key={plan.id} className="hover:bg-slate-50/70 transition-colors">
                              <td className="py-3 px-4">
                                <span className="px-2 py-0.5 rounded font-bold bg-indigo-50 text-indigo-700 text-[10px]">
                                  Pre-Travel Plan
                                </span>
                              </td>
                              <td className="py-3 px-4 font-medium text-slate-900">
                                <div>{plan.employee?.full_name || "Staff Member"}</div>
                                <div className="text-[10px] text-slate-500 font-mono">
                                  {plan.employee?.employee_code || "Pending"}
                                </div>
                              </td>
                              <td className="py-3 px-4 text-slate-700">
                                <div>{plan.destination}</div>
                                <div className="text-[10px] text-slate-500 truncate max-w-xs">
                                  {plan.purpose}
                                </div>
                              </td>
                              <td className="py-3 px-4 text-slate-700">
                                <div>
                                  {plan.start_date} to {plan.end_date}
                                </div>
                                <div className="text-[10px] text-slate-500">
                                  Est. Budget: ₹{Number(plan.estimated_budget || 0).toFixed(2)}
                                </div>
                              </td>
                              <td className="py-3 px-4 text-right space-x-1.5 whitespace-nowrap">
                                {isSelf ? (
                                  <span className="text-[10px] font-bold text-amber-700 bg-amber-50 px-2 py-1 rounded border border-amber-200">
                                    Self-Approval Prohibited
                                  </span>
                                ) : (
                                  <>
                                    <Button
                                      size="sm"
                                      variant="primary"
                                      onClick={() => openReviewModal("tourPlan", "APPROVE", plan)}
                                      className="text-xs bg-emerald-600 hover:bg-emerald-700 h-7 px-2.5"
                                    >
                                      Approve
                                    </Button>
                                    <Button
                                      size="sm"
                                      variant="outline"
                                      onClick={() => openReviewModal("tourPlan", "REJECT", plan)}
                                      className="text-xs text-rose-600 border-rose-200 hover:bg-rose-50 h-7 px-2.5"
                                    >
                                      Reject
                                    </Button>
                                  </>
                                )}
                              </td>
                            </tr>
                          );
                        })}

                        {tourReports.map((rep) => {
                          const isSelf = rep.employee_id === employee?.id;
                          return (
                            <tr key={rep.id} className="hover:bg-slate-50/70 transition-colors">
                              <td className="py-3 px-4">
                                <span className="px-2 py-0.5 rounded font-bold bg-emerald-50 text-emerald-700 text-[10px]">
                                  Post-Travel Claim
                                </span>
                              </td>
                              <td className="py-3 px-4 font-medium text-slate-900">
                                <div>{rep.employee?.full_name || "Staff Member"}</div>
                                <div className="text-[10px] text-slate-500 font-mono">
                                  {rep.employee?.employee_code || "Pending"}
                                </div>
                              </td>
                              <td className="py-3 px-4 text-slate-700">
                                <div>{rep.actual_places_visited}</div>
                                <div className="text-[10px] text-slate-500 truncate max-w-xs">
                                  {rep.outcomes}
                                </div>
                              </td>
                              <td className="py-3 px-4 text-slate-700">
                                <div className="font-semibold text-emerald-700">
                                  Claim: ₹{Number(rep.total_expenses_claimed || 0).toFixed(2)}
                                </div>
                              </td>
                              <td className="py-3 px-4 text-right space-x-1.5 whitespace-nowrap">
                                {isSelf ? (
                                  <span className="text-[10px] font-bold text-amber-700 bg-amber-50 px-2 py-1 rounded border border-amber-200">
                                    Self-Approval Prohibited
                                  </span>
                                ) : (
                                  <>
                                    <Button
                                      size="sm"
                                      variant="primary"
                                      onClick={() => openReviewModal("tourReport", "APPROVE", rep)}
                                      className="text-xs bg-emerald-600 hover:bg-emerald-700 h-7 px-2.5"
                                    >
                                      Approve Claim
                                    </Button>
                                    <Button
                                      size="sm"
                                      variant="outline"
                                      onClick={() => openReviewModal("tourReport", "REJECT", rep)}
                                      className="text-xs text-rose-600 border-rose-200 hover:bg-rose-50 h-7 px-2.5"
                                    >
                                      Reject
                                    </Button>
                                  </>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          {/* TAB 4: WORK PLANS */}
          {activeTab === "plans" && (
            <Card className="border-[#CBD5E1]">
              <CardHeader className="py-3 px-4 border-b border-[#E2E8F0] flex flex-row items-center justify-between">
                <div>
                  <h2 className="text-sm font-bold text-[#122F53]">
                    Submitted Work Plans ({pendingPlansCount})
                  </h2>
                  <p className="text-[11px] text-slate-500">
                    Authorize weekly or monthly target activities submitted by block staff.
                  </p>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => router.push("/tasks")}
                  className="text-xs gap-1"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  Open Work Planning
                </Button>
              </CardHeader>
              <CardContent className="p-0">
                {workPlans.length === 0 ? (
                  <div className="p-8 text-center text-xs text-slate-500">
                    <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto mb-2" />
                    Zero work plans awaiting manager review.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left border-collapse">
                      <thead>
                        <tr className="bg-slate-50 border-b border-[#E2E8F0] text-slate-600 font-semibold">
                          <th className="py-2.5 px-4">Staff Member</th>
                          <th className="py-2.5 px-4">Plan Scope & Period</th>
                          <th className="py-2.5 px-4">Planned Activities</th>
                          <th className="py-2.5 px-4 text-right">Review Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E2E8F0]">
                        {workPlans.map((plan) => {
                          const isSelf = plan.employee_id === employee?.id;
                          return (
                            <tr key={plan.id} className="hover:bg-slate-50/70 transition-colors">
                              <td className="py-3 px-4 font-medium text-slate-900">
                                <div>{plan.employee?.full_name || "Staff Member"}</div>
                                <div className="text-[10px] text-slate-500 font-mono">
                                  {plan.employee?.employee_code || "Pending"}
                                </div>
                              </td>
                              <td className="py-3 px-4 text-slate-700">
                                <div className="font-semibold">{plan.plan_type} PLAN</div>
                                <div className="text-[10px] text-slate-500">
                                  {plan.start_date} to {plan.end_date}
                                </div>
                              </td>
                              <td className="py-3 px-4 text-slate-600">
                                {plan.planned_activities?.length || 0} activities defined
                              </td>
                              <td className="py-3 px-4 text-right space-x-1.5 whitespace-nowrap">
                                {isSelf ? (
                                  <span className="text-[10px] font-bold text-amber-700 bg-amber-50 px-2 py-1 rounded border border-amber-200">
                                    Self-Approval Prohibited
                                  </span>
                                ) : (
                                  <>
                                    <Button
                                      size="sm"
                                      variant="primary"
                                      onClick={() => openReviewModal("workPlan", "APPROVE", plan)}
                                      className="text-xs bg-emerald-600 hover:bg-emerald-700 h-7 px-2.5"
                                    >
                                      Approve
                                    </Button>
                                    <Button
                                      size="sm"
                                      variant="outline"
                                      onClick={() => openReviewModal("workPlan", "RETURN", plan)}
                                      className="text-xs text-amber-600 border-amber-200 hover:bg-amber-50 h-7 px-2.5"
                                    >
                                      Return
                                    </Button>
                                    <Button
                                      size="sm"
                                      variant="outline"
                                      onClick={() => openReviewModal("workPlan", "REJECT", plan)}
                                      className="text-xs text-rose-600 border-rose-200 hover:bg-rose-50 h-7 px-2.5"
                                    >
                                      Reject
                                    </Button>
                                  </>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          {/* TAB 5: EXIT CLEARANCES */}
          {activeTab === "exits" && (
            <Card className="border-[#CBD5E1]">
              <CardHeader className="py-3 px-4 border-b border-[#E2E8F0] flex flex-row items-center justify-between">
                <div>
                  <h2 className="text-sm font-bold text-[#122F53]">
                    Employee Exit & Clearance Cases ({pendingExitsCount})
                  </h2>
                  <p className="text-[11px] text-slate-500">
                    Departmental asset handover, document archival, and account deactivation workflows.
                  </p>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => router.push("/lifecycle")}
                  className="text-xs gap-1"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  Open Lifecycle Module
                </Button>
              </CardHeader>
              <CardContent className="p-0">
                {exitCases.length === 0 ? (
                  <div className="p-8 text-center text-xs text-slate-500">
                    <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto mb-2" />
                    Zero pending exit cases awaiting clearance.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left border-collapse">
                      <thead>
                        <tr className="bg-slate-50 border-b border-[#E2E8F0] text-slate-600 font-semibold">
                          <th className="py-2.5 px-4">Staff Member</th>
                          <th className="py-2.5 px-4">Resignation / LWD</th>
                          <th className="py-2.5 px-4">Reason</th>
                          <th className="py-2.5 px-4">Status</th>
                          <th className="py-2.5 px-4 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E2E8F0]">
                        {exitCases.map((c) => (
                          <tr key={c.id} className="hover:bg-slate-50/70 transition-colors">
                            <td className="py-3 px-4 font-medium text-slate-900">
                              <div>{c.employee?.full_name || "Staff Member"}</div>
                              <div className="text-[10px] text-slate-500 font-mono">
                                {c.employee?.employee_code || "Pending"}
                              </div>
                            </td>
                            <td className="py-3 px-4 text-slate-700">
                              <div>LWD: {c.last_working_day}</div>
                              <div className="text-[10px] text-slate-500">
                                Resigned: {c.resignation_date}
                              </div>
                            </td>
                            <td className="py-3 px-4 text-slate-600 max-w-xs truncate">
                              {c.exit_reason || "Not specified"}
                            </td>
                            <td className="py-3 px-4">
                              <StatusBadge status={c.status} />
                            </td>
                            <td className="py-3 px-4 text-right">
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => router.push("/lifecycle")}
                                className="text-xs text-[#122F53] border-slate-300"
                              >
                                View Checklist &rarr;
                              </Button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          {/* Review Action Modal */}
          <Modal
            isOpen={actionModal.isOpen}
            onClose={() => setActionModal((prev) => ({ ...prev, isOpen: false }))}
            title={`${
              actionModal.type === "APPROVE"
                ? "Approve"
                : actionModal.type === "RETURN"
                ? "Return for Correction"
                : "Reject"
            } Request`}
          >
            <div className="space-y-4 text-xs">
              <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
                <span className="font-semibold text-slate-700 block mb-1">
                  Target Staff Member:
                </span>
                <div className="font-bold text-slate-900">
                  {actionModal.item?.employee?.full_name || actionModal.item?.employeeName || "Staff Member"}
                </div>
                <div className="text-slate-500 font-mono text-[11px]">
                  {actionModal.item?.employee?.employee_code || actionModal.item?.employeeCode || "Code Pending"}
                </div>
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">
                  Review Remarks{" "}
                  {actionModal.type !== "APPROVE" ? (
                    <span className="text-rose-600">* (Mandatory)</span>
                  ) : (
                    <span className="text-slate-400 font-normal">(Optional)</span>
                  )}
                </label>
                <Textarea
                  placeholder={
                    actionModal.type === "APPROVE"
                      ? "Add optional concurrence remarks..."
                      : "Provide detailed justification for rejection or required adjustments..."
                  }
                  value={actionModal.remarks}
                  onChange={(e) =>
                    setActionModal((prev) => ({ ...prev, remarks: e.target.value }))
                  }
                  className="text-xs min-h-[90px]"
                />
              </div>

              <div className="flex items-center justify-end space-x-2 pt-2 border-t border-slate-200">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setActionModal((prev) => ({ ...prev, isOpen: false }))}
                  disabled={actionModal.loading}
                >
                  Cancel
                </Button>
                <Button
                  size="sm"
                  variant={actionModal.type === "APPROVE" ? "primary" : "destructive"}
                  onClick={handleExecuteReview}
                  disabled={actionModal.loading}
                  className={
                    actionModal.type === "APPROVE"
                      ? "bg-emerald-600 hover:bg-emerald-700"
                      : actionModal.type === "RETURN"
                      ? "bg-amber-600 hover:bg-amber-700"
                      : "bg-rose-600 hover:bg-rose-700"
                  }
                >
                  {actionModal.loading ? "Submitting..." : `Confirm ${actionModal.type}`}
                </Button>
              </div>
            </div>
          </Modal>
        </div>
      </AppShell>
    </ProtectedRoute>
  );
}

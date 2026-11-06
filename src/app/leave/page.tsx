"use client";

import React, { useState, useEffect, useCallback } from "react";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { AppShell } from "@/components/layout/AppShell";
import { useAuth } from "@/context/AuthContext";
import { Card, CardHeader, CardContent, CardFooter } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { StatusBadge } from "@/components/ui/StatusBadge";
import {
  CalendarDays,
  Plus,
  CheckCircle2,
  AlertTriangle,
  History,
  Check,
  X,
  Clock,
  ShieldCheck,
  RefreshCw,
  Ban,
  Sparkles,
} from "lucide-react";
import { LeaveService } from "@/lib/services/leaveService";
import {
  LeaveTypeRow,
  LeaveBalanceSummary,
  LeaveRequestWithDetails,
  LeaveLedgerRow,
} from "@/types/leave";

const MANAGER_ROLES = new Set([
  "SUPER_ADMIN",
  "STATE_MANAGER",
  "PROGRAMME_MANAGER",
  "DISTRICT_MANAGER",
  "BLOCK_MANAGER",
]);

export default function LeavePage() {
  const { employee, user, role, activeRole } = useAuth();
  const currentRole = (activeRole || role || "EMPLOYEE") as string;
  const isManager = MANAGER_ROLES.has(currentRole);

  // Active Tab
  const [activeTab, setActiveTab] = useState<"apply" | "requests" | "ledger" | "approvals">("apply");

  // State: Masters & Balances
  const [leaveTypes, setLeaveTypes] = useState<LeaveTypeRow[]>([]);
  const [balances, setBalances] = useState<LeaveBalanceSummary[]>([]);
  const [myRequests, setMyRequests] = useState<LeaveRequestWithDetails[]>([]);
  const [ledgerEntries, setLedgerEntries] = useState<(LeaveLedgerRow & { leave_type?: LeaveTypeRow })[]>([]);
  const [pendingApprovals, setPendingApprovals] = useState<LeaveRequestWithDetails[]>([]);

  // Loading & Error States
  const [isLoading, setIsLoading] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Form State: Apply Leave
  const [selectedTypeId, setSelectedTypeId] = useState<string>("");
  const [startDate, setStartDate] = useState<string>(new Date().toISOString().split("T")[0]);
  const [endDate, setEndDate] = useState<string>(new Date().toISOString().split("T")[0]);
  const [isHalfDay, setIsHalfDay] = useState(false);
  const [halfDaySession, setHalfDaySession] = useState<"FIRST_HALF" | "SECOND_HALF">("FIRST_HALF");
  const [isRegularisation, setIsRegularisation] = useState(false);
  const [regularisationReason, setRegularisationReason] = useState("");
  const [reason, setReason] = useState("");

  // Modal / Action State for Manager Review
  const [rejectingRequestId, setRejectingRequestId] = useState<string | null>(null);
  const [rejectionRemarks, setRejectionRemarks] = useState("");
  const [cancellingRequestId, setCancellingRequestId] = useState<string | null>(null);
  const [cancellationReason, setCancellationReason] = useState("");

  // ==========================================================================
  // DATA FETCHING
  // ==========================================================================

  const loadData = useCallback(async () => {
    if (!employee?.id) return;
    setIsLoading(true);
    setErrorMessage(null);

    try {
      const [types, currentBalances, requests, ledger] = await Promise.all([
        LeaveService.getLeaveTypes(),
        LeaveService.getLeaveBalances(employee.id),
        LeaveService.getLeaveRequests({ employeeId: employee.id }),
        LeaveService.getLeaveLedger(employee.id),
      ]);

      setLeaveTypes(types);
      setBalances(currentBalances);
      setMyRequests(requests);
      setLedgerEntries(ledger);

      if (types.length > 0 && !selectedTypeId) {
        setSelectedTypeId(types[0].id);
      }

      // If manager, fetch pending approvals
      if (isManager) {
        const allPending = await LeaveService.getLeaveRequests({ approvalStatus: "SUBMITTED" });
        // Exclude self-requests from approvals list (anti-self-approval rule)
        const subordinatePending = allPending.filter((r) => r.employee_id !== employee.id);
        setPendingApprovals(subordinatePending);
      }
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : "Failed to load leave data.");
    } finally {
      setIsLoading(false);
    }
  }, [employee?.id, isManager, selectedTypeId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Calculate live duration
  const calculatedDays = LeaveService.calculateDuration(startDate, endDate, isHalfDay);
  const activeLeaveType = leaveTypes.find((lt) => lt.id === selectedTypeId);
  const activeBalance = balances.find((b) => b.leave_type_id === selectedTypeId);

  // ==========================================================================
  // HANDLERS
  // ==========================================================================

  const handleApplySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!employee?.id) return;
    setErrorMessage(null);
    setSuccessMessage(null);
    setIsSubmitting(true);

    try {
      const res = await LeaveService.applyLeave(
        {
          employeeId: employee.id,
          leaveTypeId: selectedTypeId,
          startDate,
          endDate: isHalfDay ? startDate : endDate,
          totalDays: calculatedDays,
          isHalfDay,
          halfDaySession: isHalfDay ? halfDaySession : null,
          reason,
          isRegularisation,
          regularisationReason: isRegularisation ? regularisationReason : null,
          approvalStatus: "SUBMITTED",
        },
        user?.id || employee.id
      );

      if (res.isQueuedOffline) {
        setSuccessMessage("Offline mode: Leave request queued locally. It will automatically synchronize once reconnected.");
      } else {
        setSuccessMessage("Leave application submitted successfully. Routed to your reporting manager.");
      }

      // Reset form
      setReason("");
      setRegularisationReason("");
      setIsRegularisation(false);
      setIsHalfDay(false);
      await loadData();
      setActiveTab("requests");
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : "Failed to submit leave request.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleReview = async (requestId: string, action: "APPROVE" | "REJECT" | "REGULARISE") => {
    if (!employee?.id) return;
    setErrorMessage(null);
    setSuccessMessage(null);
    setIsSubmitting(true);

    try {
      if (action === "REJECT" && (!rejectionRemarks || rejectionRemarks.trim().length < 5)) {
        setErrorMessage("A rejection reason of at least 5 characters is mandatory.");
        setIsSubmitting(false);
        return;
      }

      await LeaveService.reviewLeave(
        {
          requestId,
          reviewerEmployeeId: employee.id,
          action,
          remarks: action === "REJECT" ? rejectionRemarks : undefined,
        },
        employee.id,
        currentRole
      );

      setSuccessMessage(`Leave request successfully ${action.toLowerCase()}d.`);
      setRejectingRequestId(null);
      setRejectionRemarks("");
      await loadData();
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : `Failed to ${action.toLowerCase()} leave request.`);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCancelRequest = async (requestId: string) => {
    if (!employee?.id) return;
    setErrorMessage(null);
    setSuccessMessage(null);
    setIsSubmitting(true);

    try {
      await LeaveService.cancelLeave(
        requestId,
        employee.id,
        isManager,
        cancellationReason || "Cancelled by employee"
      );

      setSuccessMessage("Leave request cancelled successfully. Any debited balance has been credited back.");
      setCancellingRequestId(null);
      setCancellationReason("");
      await loadData();
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : "Failed to cancel leave request.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <ProtectedRoute
      allowedRoles={[
        "EMPLOYEE",
        "BLOCK_MANAGER",
        "DISTRICT_MANAGER",
        "PROGRAMME_MANAGER",
        "STATE_MANAGER",
        "MIS_MANAGER",
        "SUPER_ADMIN",
      ]}
    >
      <AppShell pageTitle="Leave Management">
        <div className="space-y-6 max-w-5xl mx-auto">
          {/* Header Card */}
          <div className="bg-white border border-[#CBD5E1] rounded-2xl p-6 shadow-xs">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-xl bg-blue-50 text-[#1D4ED8] flex items-center justify-center shrink-0">
                  <CalendarDays className="w-6 h-6" />
                </div>
                <div>
                  <h1 className="text-base font-bold text-[#122F53]">Leave Management & Entitlements</h1>
                  <p className="text-xs text-[#64748B]">
                    Employee: <span className="font-semibold text-[#122F53]">{employee?.full_name}</span> (
                    <span className="font-mono">{employee?.employee_code}</span>) &bull; Role:{" "}
                    <span className="font-semibold">{currentRole.replace("_", " ")}</span>
                  </p>
                </div>
              </div>

              <Button
                variant="outline"
                size="sm"
                onClick={loadData}
                disabled={isLoading}
                className="text-xs gap-1.5 self-end sm:self-auto"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? "animate-spin" : ""}`} />
                Refresh
              </Button>
            </div>
          </div>

          {/* Feedback Alerts */}
          {errorMessage && (
            <div className="p-4 bg-red-50 border border-red-200 rounded-xl text-xs text-red-800 flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-red-600 mt-0.5 shrink-0" />
              <div>{errorMessage}</div>
            </div>
          )}

          {successMessage && (
            <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-800 flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 mt-0.5 shrink-0" />
              <div>{successMessage}</div>
            </div>
          )}

          {/* Live Balance Summary Cards */}
          <div>
            <h2 className="text-xs font-bold text-[#64748B] uppercase tracking-wider mb-3">
              Live Leave Balances & Entitlements
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
              {balances.map((b) => (
                <div
                  key={b.leave_type_id}
                  className="bg-white border border-[#E2E8F0] rounded-xl p-3.5 shadow-xs flex flex-col justify-between"
                  style={{ borderTop: b.color_code ? `3px solid ${b.color_code}` : undefined }}
                >
                  <div>
                    <span className="text-[10px] font-bold text-[#64748B] uppercase tracking-wider block">
                      {b.leave_code} &bull; {b.leave_name}
                    </span>
                    <div className="flex items-baseline gap-1.5 mt-1.5">
                      <span className="text-2xl font-bold text-[#122F53]">{b.available_balance}</span>
                      <span className="text-[11px] text-[#64748B]">days</span>
                    </div>
                  </div>
                  <div className="mt-2 pt-2 border-t border-[#F1F5F9] text-[10px] text-[#64748B] flex justify-between">
                    <span>Quota: {b.annual_quota}d</span>
                    <span>Used: {b.debited_days}d</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Navigation Tabs */}
          <div className="flex border-b border-[#E2E8F0] gap-2 overflow-x-auto">
            <button
              onClick={() => setActiveTab("apply")}
              className={`px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors flex items-center gap-1.5 whitespace-nowrap ${
                activeTab === "apply"
                  ? "border-[#1D4ED8] text-[#1D4ED8]"
                  : "border-transparent text-[#64748B] hover:text-[#122F53]"
              }`}
            >
              <Plus className="w-4 h-4" />
              Apply Leave
            </button>

            <button
              onClick={() => setActiveTab("requests")}
              className={`px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors flex items-center gap-1.5 whitespace-nowrap ${
                activeTab === "requests"
                  ? "border-[#1D4ED8] text-[#1D4ED8]"
                  : "border-transparent text-[#64748B] hover:text-[#122F53]"
              }`}
            >
              <Clock className="w-4 h-4" />
              My Requests ({myRequests.length})
            </button>

            <button
              onClick={() => setActiveTab("ledger")}
              className={`px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors flex items-center gap-1.5 whitespace-nowrap ${
                activeTab === "ledger"
                  ? "border-[#1D4ED8] text-[#1D4ED8]"
                  : "border-transparent text-[#64748B] hover:text-[#122F53]"
              }`}
            >
              <History className="w-4 h-4" />
              Leave Ledger History
            </button>

            {isManager && (
              <button
                onClick={() => setActiveTab("approvals")}
                className={`px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors flex items-center gap-1.5 whitespace-nowrap ${
                  activeTab === "approvals"
                    ? "border-[#1D4ED8] text-[#1D4ED8]"
                    : "border-transparent text-[#64748B] hover:text-[#122F53]"
                }`}
              >
                <ShieldCheck className="w-4 h-4" />
                Subordinate Approvals
                {pendingApprovals.length > 0 && (
                  <span className="ml-1 px-1.5 py-0.5 text-[10px] bg-rose-100 text-rose-700 rounded-full font-bold">
                    {pendingApprovals.length}
                  </span>
                )}
              </button>
            )}
          </div>

          {/* ================================================================ */}
          {/* TAB 1: APPLY LEAVE                                               */}
          {/* ================================================================ */}
          {activeTab === "apply" && (
            <Card className="border-[#CBD5E1]">
              <CardHeader>
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-sm font-bold text-[#122F53] flex items-center gap-2">
                      <Plus className="w-4 h-4 text-[#1D4ED8]" />
                      New Leave Application
                    </h2>
                    <p className="text-xs text-[#64748B]">
                      Submit leave or regularisation for supervisor review and atomic ledger debit.
                    </p>
                  </div>

                  {activeBalance && (
                    <div className="text-right">
                      <span className="text-[10px] text-[#64748B] block">Available {activeBalance.leave_code}</span>
                      <span className="text-sm font-bold text-[#122F53]">
                        {activeBalance.available_balance} day(s)
                      </span>
                    </div>
                  )}
                </div>
              </CardHeader>

              <form onSubmit={handleApplySubmit}>
                <CardContent className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <Select
                      label="Leave Type"
                      value={selectedTypeId}
                      onChange={(e) => setSelectedTypeId(e.target.value)}
                      options={leaveTypes.map((t) => ({
                        label: `${t.name} (${t.code}) - ${t.annual_quota}d/yr`,
                        value: t.id,
                      }))}
                    />

                    <Input
                      label="Start Date"
                      type="date"
                      value={startDate}
                      onChange={(e) => {
                        setStartDate(e.target.value);
                        if (isHalfDay || e.target.value > endDate) {
                          setEndDate(e.target.value);
                        }
                      }}
                      requiredIndicator
                    />

                    <Input
                      label="End Date"
                      type="date"
                      value={isHalfDay ? startDate : endDate}
                      onChange={(e) => setEndDate(e.target.value)}
                      disabled={isHalfDay}
                      requiredIndicator
                    />
                  </div>

                  {/* Half-day and Regularisation Toggles */}
                  <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl p-4 space-y-3">
                    <div className="flex flex-wrap items-center gap-6">
                      <label className="flex items-center gap-2 cursor-pointer text-xs font-semibold text-[#122F53]">
                        <input
                          type="checkbox"
                          checked={isHalfDay}
                          disabled={activeLeaveType && !activeLeaveType.allow_half_day}
                          onChange={(e) => {
                            setIsHalfDay(e.target.checked);
                            if (e.target.checked) setEndDate(startDate);
                          }}
                          className="rounded border-[#CBD5E1] text-[#1D4ED8] focus:ring-[#1D4ED8]"
                        />
                        Half-Day Session
                        {activeLeaveType && !activeLeaveType.allow_half_day && (
                          <span className="text-[10px] text-amber-700 font-normal">(Not allowed for {activeLeaveType.code})</span>
                        )}
                      </label>

                      {isHalfDay && (
                        <div className="flex items-center gap-4">
                          <label className="inline-flex items-center gap-1.5 text-xs text-[#122F53]">
                            <input
                              type="radio"
                              name="halfDaySession"
                              value="FIRST_HALF"
                              checked={halfDaySession === "FIRST_HALF"}
                              onChange={() => setHalfDaySession("FIRST_HALF")}
                              className="text-[#1D4ED8]"
                            />
                            Morning (First Half)
                          </label>
                          <label className="inline-flex items-center gap-1.5 text-xs text-[#122F53]">
                            <input
                              type="radio"
                              name="halfDaySession"
                              value="SECOND_HALF"
                              checked={halfDaySession === "SECOND_HALF"}
                              onChange={() => setHalfDaySession("SECOND_HALF")}
                              className="text-[#1D4ED8]"
                            />
                            Afternoon (Second Half)
                          </label>
                        </div>
                      )}
                    </div>

                    <div className="pt-2 border-t border-[#E2E8F0]">
                      <label className="flex items-center gap-2 cursor-pointer text-xs font-semibold text-[#122F53]">
                        <input
                          type="checkbox"
                          checked={isRegularisation}
                          onChange={(e) => setIsRegularisation(e.target.checked)}
                          className="rounded border-[#CBD5E1] text-[#1D4ED8] focus:ring-[#1D4ED8]"
                        />
                        <Sparkles className="w-3.5 h-3.5 text-amber-600" />
                        Regularisation Request (Post-Facto Justification)
                      </label>
                      {isRegularisation && (
                        <div className="mt-2">
                          <Input
                            label="Regularisation Reason & Context"
                            placeholder="Explain why this request could not be submitted prior to the date..."
                            value={regularisationReason}
                            onChange={(e) => setRegularisationReason(e.target.value)}
                            requiredIndicator
                          />
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Calculated Duration Display */}
                  <div className="flex items-center justify-between p-3 bg-blue-50 border border-blue-200 rounded-lg text-xs text-blue-900">
                    <div className="flex items-center gap-2">
                      <Clock className="w-4 h-4 text-blue-700" />
                      <span>
                        Calculated Duration: <strong>{calculatedDays} day(s)</strong>
                        {isHalfDay && ` (${halfDaySession.replace("_", " ")})`}
                      </span>
                    </div>
                    {activeLeaveType?.max_consecutive_days && (
                      <span className="text-[11px] text-blue-800">
                        Max consecutive permitted: {activeLeaveType.max_consecutive_days} days
                      </span>
                    )}
                  </div>

                  {/* Reason Textarea */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-[#122F53]">
                      Reason for Leave <span className="text-red-600">*</span>
                    </label>
                    <textarea
                      rows={3}
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      placeholder="Provide specific details regarding the leave request..."
                      required
                      className="w-full rounded-md border border-[#E2E8F0] p-2.5 text-xs text-[#122F53] placeholder:text-[#64748B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#122F53]"
                    />
                  </div>
                </CardContent>

                <CardFooter className="bg-[#F8FAFC] border-t border-[#E2E8F0] p-4 flex justify-between items-center">
                  <div className="text-[11px] text-[#64748B]">
                    Requests cannot overlap with existing active leaves for the same employee.
                  </div>
                  <Button
                    type="submit"
                    variant="primary"
                    disabled={isSubmitting || calculatedDays <= 0}
                    className="bg-[#122F53] hover:bg-[#0E2542] text-white text-xs h-9 px-4 gap-1.5"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    {isSubmitting ? "Submitting..." : "Submit Application"}
                  </Button>
                </CardFooter>
              </form>
            </Card>
          )}

          {/* ================================================================ */}
          {/* TAB 2: MY REQUESTS                                               */}
          {/* ================================================================ */}
          {activeTab === "requests" && (
            <div className="space-y-4">
              {myRequests.length === 0 ? (
                <div className="bg-white border border-[#E2E8F0] rounded-xl p-8 text-center text-xs text-[#64748B]">
                  No leave requests found. Click &quot;Apply Leave&quot; above to submit an application.
                </div>
              ) : (
                myRequests.map((req) => (
                  <div
                    key={req.id}
                    className="bg-white border border-[#E2E8F0] rounded-xl p-4 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-sm text-[#122F53]">
                          {req.leave_type?.name} ({req.leave_type?.code})
                        </span>
                        <StatusBadge status={req.approval_status} size="sm" />
                        {req.is_half_day && (
                          <span className="px-2 py-0.5 text-[10px] bg-purple-50 text-purple-700 rounded-full font-medium border border-purple-200">
                            Half Day ({req.half_day_session?.replace("_", " ")})
                          </span>
                        )}
                        {req.is_regularisation && (
                          <span className="px-2 py-0.5 text-[10px] bg-amber-50 text-amber-700 rounded-full font-medium border border-amber-200">
                            Regularised
                          </span>
                        )}
                      </div>

                      <div className="text-xs text-[#64748B] flex flex-wrap items-center gap-3">
                        <span>
                          Dates: <strong className="text-[#122F53]">{req.start_date}</strong> to{" "}
                          <strong className="text-[#122F53]">{req.end_date}</strong>
                        </span>
                        <span>&bull;</span>
                        <span>
                          Duration: <strong className="text-[#122F53]">{req.total_days} day(s)</strong>
                        </span>
                        <span>&bull;</span>
                        <span>
                          Submitted:{" "}
                          <strong className="text-[#122F53]">{new Date(req.created_at).toLocaleDateString()}</strong>
                        </span>
                      </div>

                      <p className="text-xs text-[#475569] mt-1 bg-slate-50 p-2 rounded-md border border-slate-100">
                        &quot;{req.reason}&quot;
                      </p>

                      {req.rejection_reason && (
                        <p className="text-xs text-rose-700 bg-rose-50 p-2 rounded-md border border-rose-200 mt-1">
                          <strong>Manager Remarks:</strong> {req.rejection_reason}
                        </p>
                      )}

                      {req.reviewer && (
                        <p className="text-[11px] text-[#64748B]">
                          Reviewed by: <span className="font-semibold">{req.reviewer.full_name}</span> at{" "}
                          {req.reviewed_at ? new Date(req.reviewed_at).toLocaleDateString() : ""}
                        </p>
                      )}
                    </div>

                    {/* Actions: Cancel if submitted or approved */}
                    {["SUBMITTED", "APPROVED", "REGULARISED"].includes(req.approval_status) && (
                      <div className="shrink-0 self-start md:self-center">
                        {cancellingRequestId === req.id ? (
                          <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg space-y-2 max-w-xs">
                            <span className="text-[11px] font-semibold text-amber-900 block">
                              Confirm Cancellation?
                            </span>
                            <Input
                              placeholder="Reason for cancellation..."
                              value={cancellationReason}
                              onChange={(e) => setCancellationReason(e.target.value)}
                            />
                            <div className="flex gap-2 justify-end">
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => setCancellingRequestId(null)}
                                className="text-xs"
                              >
                                Back
                              </Button>
                              <Button
                                size="sm"
                                variant="primary"
                                onClick={() => handleCancelRequest(req.id)}
                                disabled={isSubmitting}
                                className="bg-red-700 hover:bg-red-800 text-white text-xs"
                              >
                                Confirm Cancel
                              </Button>
                            </div>
                          </div>
                        ) : (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              setCancellingRequestId(req.id);
                              setCancellationReason("");
                            }}
                            className="text-xs text-red-700 border-red-200 hover:bg-red-50 gap-1.5"
                          >
                            <Ban className="w-3.5 h-3.5" />
                            Cancel Leave
                          </Button>
                        )}
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          )}

          {/* ================================================================ */}
          {/* TAB 3: LEAVE LEDGER HISTORY                                      */}
          {/* ================================================================ */}
          {activeTab === "ledger" && (
            <Card className="border-[#CBD5E1]">
              <CardHeader>
                <h2 className="text-sm font-bold text-[#122F53] flex items-center gap-2">
                  <History className="w-4 h-4 text-[#1D4ED8]" />
                  Atomic Leave Ledger (Audit Trail)
                </h2>
                <p className="text-xs text-[#64748B]">
                  Immutable ledger tracking annual allocations, approvals (debits), and cancellations (credits).
                </p>
              </CardHeader>
              <CardContent className="p-0">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[#64748B]">
                      <tr>
                        <th className="p-3 font-semibold">Date & Time</th>
                        <th className="p-3 font-semibold">Leave Type</th>
                        <th className="p-3 font-semibold">Transaction</th>
                        <th className="p-3 font-semibold text-right">Days</th>
                        <th className="p-3 font-semibold text-right">Balance After</th>
                        <th className="p-3 font-semibold">Notes / Reference</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0]">
                      {ledgerEntries.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="p-6 text-center text-[#64748B]">
                            No ledger transactions recorded yet.
                          </td>
                        </tr>
                      ) : (
                        ledgerEntries.map((entry) => (
                          <tr key={entry.id} className="hover:bg-slate-50">
                            <td className="p-3 text-[#122F53] font-mono text-[11px]">
                              {new Date(entry.created_at).toLocaleString()}
                            </td>
                            <td className="p-3 font-semibold text-[#122F53]">
                              {entry.leave_type?.code} - {entry.leave_type?.name}
                            </td>
                            <td className="p-3">
                              <span
                                className={`px-2 py-0.5 rounded-full font-bold text-[10px] ${
                                  entry.transaction_type === "ALLOCATION"
                                    ? "bg-blue-100 text-blue-800"
                                    : entry.transaction_type === "CREDIT"
                                    ? "bg-emerald-100 text-emerald-800"
                                    : entry.transaction_type === "DEBIT"
                                    ? "bg-rose-100 text-rose-800"
                                    : "bg-slate-100 text-slate-800"
                                }`}
                              >
                                {entry.transaction_type}
                              </span>
                            </td>
                            <td className="p-3 text-right font-mono font-bold text-[#122F53]">
                              {entry.transaction_type === "DEBIT" ? `-${entry.days}` : `+${entry.days}`}
                            </td>
                            <td className="p-3 text-right font-mono font-bold text-[#122F53]">
                              {entry.balance_after !== null ? entry.balance_after : "-"}
                            </td>
                            <td className="p-3 text-[#64748B] max-w-xs truncate">{entry.notes || "-"}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>
          )}

          {/* ================================================================ */}
          {/* TAB 4: SUBORDINATE APPROVALS (MANAGERS ONLY)                     */}
          {/* ================================================================ */}
          {activeTab === "approvals" && isManager && (
            <div className="space-y-4">
              <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 text-xs text-amber-900 flex items-start gap-2.5">
                <ShieldCheck className="w-4 h-4 text-amber-700 mt-0.5 shrink-0" />
                <div>
                  <strong>Separation of Duties Enforced:</strong> Managers may only review leave requests submitted
                  by other employees in their geographic/reporting scope. Self-approval is strictly prevented by
                  database constraints.
                </div>
              </div>

              {pendingApprovals.length === 0 ? (
                <div className="bg-white border border-[#E2E8F0] rounded-xl p-8 text-center text-xs text-[#64748B]">
                  No pending subordinate leave requests waiting for your approval.
                </div>
              ) : (
                pendingApprovals.map((req) => (
                  <div
                    key={req.id}
                    className="bg-white border border-[#E2E8F0] rounded-xl p-4 shadow-xs space-y-3"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#F1F5F9] pb-3">
                      <div>
                        <span className="font-bold text-sm text-[#122F53] block">
                          {req.employee?.full_name} ({req.employee?.employee_code})
                        </span>
                        <span className="text-xs text-[#64748B]">
                          {req.employee?.designation} &bull; {req.employee?.department || "Operations"}
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        <span className="px-2.5 py-1 text-xs font-semibold bg-blue-50 text-blue-700 rounded-full border border-blue-200">
                          {req.leave_type?.name} ({req.leave_type?.code})
                        </span>
                        <StatusBadge status={req.approval_status} size="sm" />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs text-[#64748B]">
                      <div>
                        Dates: <strong className="text-[#122F53]">{req.start_date}</strong> to{" "}
                        <strong className="text-[#122F53]">{req.end_date}</strong>
                      </div>
                      <div>
                        Duration: <strong className="text-[#122F53]">{req.total_days} day(s)</strong>
                        {req.is_half_day && ` (${req.half_day_session?.replace("_", " ")})`}
                      </div>
                      <div>
                        Submitted:{" "}
                        <strong className="text-[#122F53]">{new Date(req.created_at).toLocaleDateString()}</strong>
                      </div>
                    </div>

                    <div className="bg-slate-50 p-2.5 rounded-lg border border-slate-100 text-xs text-[#334155]">
                      <span className="font-semibold block text-[#122F53] mb-0.5">Reason:</span>
                      &quot;{req.reason}&quot;
                      {req.is_regularisation && req.regularisation_reason && (
                        <div className="mt-1 pt-1 border-t border-slate-200 text-amber-800">
                          <strong>Regularisation context:</strong> {req.regularisation_reason}
                        </div>
                      )}
                    </div>

                    {/* Review Actions or Rejection Modal */}
                    {rejectingRequestId === req.id ? (
                      <div className="bg-rose-50 border border-rose-200 rounded-xl p-3 space-y-2">
                        <span className="text-xs font-bold text-rose-900 block">
                          Mandatory Rejection Remarks (&ge; 5 characters)
                        </span>
                        <textarea
                          rows={2}
                          value={rejectionRemarks}
                          onChange={(e) => setRejectionRemarks(e.target.value)}
                          placeholder="State clear reasons why this leave request is being rejected..."
                          className="w-full text-xs p-2 rounded-md border border-rose-300 focus:outline-none focus:ring-1 focus:ring-rose-500"
                        />
                        <div className="flex gap-2 justify-end">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setRejectingRequestId(null);
                              setRejectionRemarks("");
                            }}
                            className="text-xs"
                          >
                            Back
                          </Button>
                          <Button
                            size="sm"
                            variant="primary"
                            onClick={() => handleReview(req.id, "REJECT")}
                            disabled={isSubmitting || rejectionRemarks.trim().length < 5}
                            className="bg-rose-700 hover:bg-rose-800 text-white text-xs gap-1"
                          >
                            <X className="w-3.5 h-3.5" />
                            Confirm Rejection
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-[#F1F5F9]">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setRejectingRequestId(req.id);
                            setRejectionRemarks("");
                          }}
                          className="text-xs text-rose-700 border-rose-200 hover:bg-rose-50 gap-1"
                        >
                          <X className="w-3.5 h-3.5" />
                          Reject
                        </Button>

                        {req.is_regularisation ? (
                          <Button
                            size="sm"
                            variant="primary"
                            onClick={() => handleReview(req.id, "REGULARISE")}
                            disabled={isSubmitting}
                            className="bg-amber-600 hover:bg-amber-700 text-white text-xs gap-1"
                          >
                            <Sparkles className="w-3.5 h-3.5" />
                            Approve as Regularised
                          </Button>
                        ) : (
                          <Button
                            size="sm"
                            variant="primary"
                            onClick={() => handleReview(req.id, "APPROVE")}
                            disabled={isSubmitting}
                            className="bg-emerald-700 hover:bg-emerald-800 text-white text-xs gap-1"
                          >
                            <Check className="w-3.5 h-3.5" />
                            Approve Leave
                          </Button>
                        )}
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </AppShell>
    </ProtectedRoute>
  );
}

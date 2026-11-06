"use client";

import React, { useState, useEffect, useCallback } from "react";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { AppShell } from "@/components/layout/AppShell";
import { useAuth } from "@/context/AuthContext";
import { Card, CardHeader, CardContent, CardFooter } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { GPSLocationCapture } from "@/components/forms/GPSLocationCapture";
import { PhotoUploadCapture } from "@/components/forms/PhotoUploadCapture";
import { GPSCoordinate } from "@/types/ui";
import {
  TourPlanWithDetails,
  TourReportWithDetails,
  ExpenseItem,
  TourFilters,
} from "@/types/tours";
import { TourService } from "@/lib/services/tourService";
import { supabase } from "@/lib/supabase/client";
import {
  Luggage,
  Calendar,
  CheckCircle2,
  AlertTriangle,
  FileCheck,
  Plus,
  Trash2,
  Clock,
  Check,
  X,
  Receipt,
  ShieldAlert,
  ArrowRight,
} from "lucide-react";

export default function ToursPage() {
  const { employee, user } = useAuth();

  // Active top-level Tab
  const [activeTab, setActiveTab] = useState<"plans" | "reports" | "approvals">("plans");

  // Masters
  const [projects, setProjects] = useState<{ id: string; name: string }[]>([]);
  const [districts, setDistricts] = useState<{ id: string; name: string }[]>([]);

  // --------------------------------------------------------------------------
  // TOUR PLANS STATE
  // --------------------------------------------------------------------------
  const [planStartDate, setPlanStartDate] = useState(
    new Date(Date.now() + 4 * 24 * 3600 * 1000).toISOString().split("T")[0]
  );
  const [planEndDate, setPlanEndDate] = useState(
    new Date(Date.now() + 6 * 24 * 3600 * 1000).toISOString().split("T")[0]
  );
  const [planDestination, setPlanDestination] = useState("");
  const [planPurpose, setPlanPurpose] = useState("");
  const [planActivities, setPlanActivities] = useState("");
  const [planBudget, setPlanBudget] = useState("3500");
  const [planProjectId, setPlanProjectId] = useState("");
  const [planDistrictId, setPlanDistrictId] = useState("");

  const [tourPlans, setTourPlans] = useState<TourPlanWithDetails[]>([]);
  const [isLoadingPlans, setIsLoadingPlans] = useState(false);
  const [planStatusFilter, setPlanStatusFilter] = useState("ALL");

  // --------------------------------------------------------------------------
  // TOUR REPORTS STATE
  // --------------------------------------------------------------------------
  const [selectedPlanId, setSelectedPlanId] = useState("");
  const [actualStartDate, setActualStartDate] = useState(new Date().toISOString().split("T")[0]);
  const [actualEndDate, setActualEndDate] = useState(new Date().toISOString().split("T")[0]);
  const [actualPlaces, setActualPlaces] = useState("");
  const [actualActivities, setActualActivities] = useState("");
  const [actualOutcomes, setActualOutcomes] = useState("");
  const [differencesFromPlan, setDifferencesFromPlan] = useState("");
  const [reportCoordinate, setReportCoordinate] = useState<GPSCoordinate | null>(null);
  const [receiptFile, setReceiptFile] = useState<File | null>(null);

  // Itemized Expenses
  const [expenseItems, setExpenseItems] = useState<ExpenseItem[]>([
    { category: "TRAVEL", description: "Bus/Train ticket", amount: 650 },
    { category: "LODGING", description: "Hotel stay (1 night)", amount: 1200 },
  ]);

  const [tourReports, setTourReports] = useState<TourReportWithDetails[]>([]);
  const [isLoadingReports, setIsLoadingReports] = useState(false);
  const [reportStatusFilter, setReportStatusFilter] = useState("ALL");

  // --------------------------------------------------------------------------
  // COMMON STATE
  // --------------------------------------------------------------------------
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [notice, setNotice] = useState<{ type: "success" | "warning" | "error"; message: string } | null>(null);

  // Review Modal State
  const [reviewModal, setReviewModal] = useState<{
    isOpen: boolean;
    type: "PLAN" | "REPORT";
    recordId: string;
    action: "APPROVE" | "REJECT" | "RETURN_FOR_CORRECTION";
    remarks: string;
    isSubmitting: boolean;
  }>({
    isOpen: false,
    type: "PLAN",
    recordId: "",
    action: "APPROVE",
    remarks: "",
    isSubmitting: false,
  });

  // Load Geographic Masters & Projects
  useEffect(() => {
    async function loadMasters() {
      try {
        const [pRes, dRes] = await Promise.all([
          (supabase as any).from("projects").select("id, project_name"),
          (supabase as any).from("geographic_districts").select("id, district_name"),
        ]);
        if (pRes.data && pRes.data.length > 0) {
          setProjects(pRes.data.map((p: any) => ({ id: p.id, name: p.project_name })));
          setPlanProjectId(pRes.data[0].id);
        }
        if (dRes.data && dRes.data.length > 0) {
          setDistricts(dRes.data.map((d: any) => ({ id: d.id, name: d.district_name })));
          setPlanDistrictId(employee?.home_district_id || dRes.data[0].id);
        }
      } catch {
        // Offline / disconnected
      }
    }
    loadMasters();
  }, [employee]);

  // Load Tour Plans
  const fetchPlans = useCallback(async () => {
    setIsLoadingPlans(true);
    try {
      const filters: TourFilters = {};
      if (planStatusFilter !== "ALL") {
        filters.approvalStatus = planStatusFilter as any;
      }
      const data = await TourService.getTourPlans(filters);
      setTourPlans(data);
    } catch {
      // In offline / staging
    } finally {
      setIsLoadingPlans(false);
    }
  }, [planStatusFilter]);

  // Load Tour Reports
  const fetchReports = useCallback(async () => {
    setIsLoadingReports(true);
    try {
      const filters: TourFilters = {};
      if (reportStatusFilter !== "ALL") {
        filters.approvalStatus = reportStatusFilter as any;
      }
      const data = await TourService.getTourReports(filters);
      setTourReports(data);
    } catch {
      // In offline / staging
    } finally {
      setIsLoadingReports(false);
    }
  }, [reportStatusFilter]);

  useEffect(() => {
    if (activeTab === "plans" || activeTab === "approvals") {
      fetchPlans();
    }
    if (activeTab === "reports" || activeTab === "approvals") {
      fetchReports();
    }
  }, [activeTab, fetchPlans, fetchReports]);

  // Approved plans eligible for reporting
  const approvedPlansForReporting = tourPlans.filter(
    (p) => p.approval_status === "APPROVED" && (!p.report || p.report.approval_status !== "APPROVED")
  );

  // Set default selected plan when switching to reports tab
  useEffect(() => {
    if (approvedPlansForReporting.length > 0 && !selectedPlanId) {
      setSelectedPlanId(approvedPlansForReporting[0].id);
      setActualStartDate(approvedPlansForReporting[0].start_date);
      setActualEndDate(approvedPlansForReporting[0].end_date);
    }
  }, [approvedPlansForReporting, selectedPlanId]);

  // Calculate Total Expenses Claimed
  const totalExpensesClaimed = expenseItems.reduce((acc, curr) => acc + (Number(curr.amount) || 0), 0);

  // Add Expense Item
  const handleAddExpenseItem = () => {
    setExpenseItems((prev) => [
      ...prev,
      { category: "OTHER", description: "", amount: 0 },
    ]);
  };

  // Remove Expense Item
  const handleRemoveExpenseItem = (index: number) => {
    setExpenseItems((prev) => prev.filter((_, idx) => idx !== index));
  };

  // Update Expense Item
  const handleUpdateExpenseItem = (index: number, field: keyof ExpenseItem, value: any) => {
    setExpenseItems((prev) => {
      const copy = [...prev];
      copy[index] = { ...copy[index], [field]: value };
      return copy;
    });
  };

  // --------------------------------------------------------------------------
  // HANDLE TOUR PLAN SUBMIT
  // --------------------------------------------------------------------------
  const handlePlanSubmit = async (approvalStatus: "DRAFT" | "SUBMITTED" = "SUBMITTED") => {
    if (!employee || !user) return;

    if (!planStartDate || !planEndDate || !planDestination.trim() || !planPurpose.trim() || !planActivities.trim()) {
      setNotice({
        type: "warning",
        message: "Please fill in all mandatory tour plan fields (Dates, Destination, Purpose, Activities).",
      });
      return;
    }

    if (planEndDate < planStartDate) {
      setNotice({
        type: "warning",
        message: "End date must be on or after start date.",
      });
      return;
    }

    setIsSubmitting(true);
    setNotice(null);

    try {
      const res = await TourService.createTourPlan(
        {
          employeeId: employee.id,
          projectId: planProjectId || undefined,
          districtId: planDistrictId || undefined,
          destination: planDestination.trim(),
          destinations: [planDestination.trim()],
          purpose: planPurpose.trim(),
          startDate: planStartDate,
          endDate: planEndDate,
          plannedActivities: planActivities.trim(),
          estimatedBudget: parseFloat(planBudget) || 0,
          approvalStatus,
        },
        user.id
      );

      setPlanDestination("");
      setPlanPurpose("");
      setPlanActivities("");
      setPlanBudget("0");

      if (res.isQueuedOffline) {
        setNotice({
          type: "warning",
          message: "Tour plan saved offline in local device storage. Will upload automatically when online.",
        });
      } else {
        setNotice({
          type: "success",
          message:
            approvalStatus === "DRAFT"
              ? "Draft tour plan saved successfully."
              : `Tour plan submitted for managerial review.${res.warning ? ` (${res.warning})` : ""}`,
        });
      }

      fetchPlans();
    } catch (err: unknown) {
      setNotice({
        type: "error",
        message: err instanceof Error ? err.message : "Failed to save tour plan.",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  // --------------------------------------------------------------------------
  // HANDLE TOUR REPORT SUBMIT
  // --------------------------------------------------------------------------
  const handleReportSubmit = async (approvalStatus: "DRAFT" | "SUBMITTED" = "SUBMITTED") => {
    if (!employee || !user) return;

    if (!selectedPlanId) {
      setNotice({
        type: "warning",
        message: "Workflow Gate: Please select an approved Tour Plan for this report.",
      });
      return;
    }

    if (!actualPlaces.trim() || !actualActivities.trim() || !actualOutcomes.trim()) {
      setNotice({
        type: "warning",
        message: "Please fill in all tour report fields (Actual Places, Actual Activities, Outcomes).",
      });
      return;
    }

    // Expense Policy Rule: Claims > ₹500 mandate photo evidence
    if (totalExpensesClaimed > 500 && !receiptFile && approvalStatus !== "DRAFT") {
      setNotice({
        type: "error",
        message: "Expense Policy Violation: Travel claims exceeding ₹500 mandate photo evidence of bills/receipts.",
      });
      return;
    }

    setIsSubmitting(true);
    setNotice(null);

    try {
      const res = await TourService.createTourReport(
        {
          tourPlanId: selectedPlanId,
          employeeId: employee.id,
          actualStartDate,
          actualEndDate,
          actualPlacesVisited: actualPlaces.trim(),
          actualActivitiesSummary: actualActivities.trim(),
          outcomes: actualOutcomes.trim(),
          differencesFromPlan: differencesFromPlan.trim() || null,
          totalExpensesClaimed,
          expenseBreakdown: expenseItems,
          receiptFile,
          latitude: reportCoordinate?.latitude || null,
          longitude: reportCoordinate?.longitude || null,
          locationCaptureStatus: reportCoordinate ? "CAPTURED" : "UNAVAILABLE",
          approvalStatus,
        },
        user.id
      );

      setActualPlaces("");
      setActualActivities("");
      setActualOutcomes("");
      setDifferencesFromPlan("");
      setReceiptFile(null);
      setReportCoordinate(null);

      if (res.isQueuedOffline) {
        setNotice({
          type: "warning",
          message: "Tour report saved to offline queue. Will sync automatically upon reconnection.",
        });
      } else {
        setNotice({
          type: "success",
          message:
            approvalStatus === "DRAFT"
              ? "Draft tour report saved."
              : "Tour report & expense reconciliation submitted to reporting manager for approval.",
        });
      }

      fetchReports();
    } catch (err: unknown) {
      setNotice({
        type: "error",
        message: err instanceof Error ? err.message : "Failed to submit tour report.",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  // --------------------------------------------------------------------------
  // HANDLE MANAGER REVIEW
  // --------------------------------------------------------------------------
  const handleExecuteReview = async () => {
    if (!employee || !reviewModal.recordId) return;

    if (
      (reviewModal.action === "REJECT" || reviewModal.action === "RETURN_FOR_CORRECTION") &&
      reviewModal.remarks.trim().length < 5
    ) {
      alert("Mandatory Remarks Policy: Rejections and Return-for-Correction require at least 5 characters of instructions.");
      return;
    }

    setReviewModal((prev) => ({ ...prev, isSubmitting: true }));

    try {
      if (reviewModal.type === "PLAN") {
        await TourService.reviewTourPlan(
          {
            planId: reviewModal.recordId,
            reviewerEmployeeId: employee.id,
            action: reviewModal.action,
            remarks: reviewModal.remarks.trim(),
          },
          employee.id,
          employee.primary_role
        );
        fetchPlans();
      } else {
        await TourService.reviewTourReport(
          {
            reportId: reviewModal.recordId,
            reviewerEmployeeId: employee.id,
            action: reviewModal.action,
            remarks: reviewModal.remarks.trim(),
          },
          employee.id
        );
        fetchReports();
      }

      setReviewModal({
        isOpen: false,
        type: "PLAN",
        recordId: "",
        action: "APPROVE",
        remarks: "",
        isSubmitting: false,
      });
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Review execution failed.");
      setReviewModal((prev) => ({ ...prev, isSubmitting: false }));
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "APPROVED":
        return <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#F0FDF4] text-[#15803D] border border-[#BBF7D0]">APPROVED</span>;
      case "PENDING_PROGRAMME_APPROVAL":
        return <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-300">PENDING PROG MGR (TIER 2)</span>;
      case "SUBMITTED":
        return <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#EFF6FF] text-[#1D4ED8] border border-[#BFDBFE]">SUBMITTED</span>;
      case "RETURNED_FOR_CORRECTION":
        return <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#FFFBEB] text-[#B45309] border border-[#FDE68A]">RETURNED</span>;
      case "REJECTED":
        return <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#FEF2F2] text-[#B91C1C] border border-[#FECACA]">REJECTED</span>;
      case "DRAFT":
        return <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#F1F5F9] text-[#475569] border border-[#E2E8F0]">DRAFT</span>;
      default:
        return <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-gray-100 text-gray-700">{status}</span>;
    }
  };

  const isManager =
    employee &&
    ["BLOCK_MANAGER", "DISTRICT_MANAGER", "PROGRAMME_MANAGER", "STATE_MANAGER", "SUPER_ADMIN"].includes(
      employee.primary_role
    );

  const pendingSubordinatePlans = tourPlans.filter((p) => {
    if (p.employee_id === employee?.id) return false;
    if (p.approval_status === "SUBMITTED") return true;
    if (p.approval_status === "PENDING_PROGRAMME_APPROVAL") {
      return ["PROGRAMME_MANAGER", "STATE_MANAGER", "SUPER_ADMIN"].includes(employee?.primary_role || "");
    }
    return false;
  });

  const pendingSubordinateReports = tourReports.filter(
    (r) => r.approval_status === "SUBMITTED" && r.employee_id !== employee?.id
  );

  return (
    <ProtectedRoute
      allowedRoles={[
        "EMPLOYEE",
        "BLOCK_MANAGER",
        "DISTRICT_MANAGER",
        "PROGRAMME_MANAGER",
        "STATE_MANAGER",
        "SUPER_ADMIN",
      ]}
    >
      <AppShell pageTitle="Tour Plans & Reports">
        <div className="space-y-6 max-w-4xl mx-auto">
          {/* Header Banner */}
          <div className="bg-white border border-[#CBD5E1] rounded-2xl p-6 shadow-sm">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-700 flex items-center justify-center">
                  <Luggage className="w-5 h-5" />
                </div>
                <div>
                  <h1 className="text-base font-bold text-[#122F53]">Tour Plans & Advance Authorisation</h1>
                  <p className="text-xs text-[#64748B]">
                    Advance travel planning, managerial budget approvals, and post-tour expense reconciliation.
                  </p>
                </div>
              </div>

              {/* Top Navigation Tabs */}
              <div className="flex bg-[#F1F5F9] p-1 rounded-xl self-start sm:self-auto border border-[#E2E8F0]">
                <button
                  type="button"
                  onClick={() => setActiveTab("plans")}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-all ${
                    activeTab === "plans" ? "bg-white text-[#122F53] shadow-sm" : "text-[#64748B] hover:text-[#122F53]"
                  }`}
                >
                  Tour Plans
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab("reports")}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-all ${
                    activeTab === "reports" ? "bg-white text-[#122F53] shadow-sm" : "text-[#64748B] hover:text-[#122F53]"
                  }`}
                >
                  Tour Reports & Claims
                </button>
                {isManager && (
                  <button
                    type="button"
                    onClick={() => setActiveTab("approvals")}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-all flex items-center gap-1.5 ${
                      activeTab === "approvals" ? "bg-white text-[#122F53] shadow-sm" : "text-[#64748B] hover:text-[#122F53]"
                    }`}
                  >
                    <span>Approvals</span>
                    {(pendingSubordinatePlans.length > 0 || pendingSubordinateReports.length > 0) && (
                      <span className="w-4 h-4 rounded-full bg-rose-600 text-white text-[9px] font-bold flex items-center justify-center">
                        {pendingSubordinatePlans.length + pendingSubordinateReports.length}
                      </span>
                    )}
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* User Feedback Notice */}
          {notice && (
            <div
              className={`p-4 rounded-xl text-xs flex items-start gap-2.5 border ${
                notice.type === "success"
                  ? "bg-[#F0FDF4] border-[#BBF7D0] text-[#166534]"
                  : notice.type === "error"
                  ? "bg-[#FEF2F2] border-[#FECACA] text-[#B91C1C]"
                  : "bg-[#FFFBEB] border-[#FDE68A] text-[#92400E]"
              }`}
            >
              {notice.type === "success" ? (
                <CheckCircle2 className="w-4 h-4 text-[#15803D] mt-0.5 shrink-0" />
              ) : notice.type === "error" ? (
                <AlertTriangle className="w-4 h-4 text-[#B91C1C] mt-0.5 shrink-0" />
              ) : (
                <Clock className="w-4 h-4 text-[#B45309] mt-0.5 shrink-0" />
              )}
              <div className="leading-relaxed flex-1">{notice.message}</div>
              <button
                type="button"
                onClick={() => setNotice(null)}
                className="text-gray-400 hover:text-gray-600 font-bold ml-2"
              >
                ×
              </button>
            </div>
          )}

          {/* ================================================================ */}
          {/* TAB 1: TOUR PLANNING */}
          {/* ================================================================ */}
          {activeTab === "plans" && (
            <div className="space-y-6">
              {/* Form Card */}
              <Card className="border-[#CBD5E1]">
                <CardHeader>
                  <div className="flex items-center justify-between">
                    <div>
                      <h2 className="text-sm font-bold text-[#122F53]">Advance Tour Plan Submission</h2>
                      <p className="text-xs text-[#64748B]">
                        Tour plans must be submitted at least 3 calendar days prior to departure (Decision DEC-06).
                      </p>
                    </div>
                    <span className="text-[11px] font-semibold text-indigo-700 bg-indigo-50 border border-indigo-200 px-2.5 py-1 rounded-full">
                      Workflow 3 (Advance Authorisation)
                    </span>
                  </div>
                </CardHeader>

                <form onSubmit={(e) => { e.preventDefault(); handlePlanSubmit("SUBMITTED"); }}>
                  <CardContent className="space-y-4">
                    {/* Row 1: Dates */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <Input
                        label="Departure / Start Date"
                        type="date"
                        value={planStartDate}
                        onChange={(e) => setPlanStartDate(e.target.value)}
                        requiredIndicator
                      />

                      <Input
                        label="Return / End Date"
                        type="date"
                        value={planEndDate}
                        onChange={(e) => setPlanEndDate(e.target.value)}
                        requiredIndicator
                      />
                    </div>

                    {/* Row 2: Destination, Project & District */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <Input
                        label="Proposed Destination(s)"
                        placeholder="e.g. Dahod -> Limkheda -> Jhalod"
                        value={planDestination}
                        onChange={(e) => setPlanDestination(e.target.value)}
                        requiredIndicator
                      />

                      <div>
                        <label className="text-xs font-semibold text-[#122F53] block mb-1.5">
                          Project / Programme <span className="text-[#B91C1C] font-bold">*</span>
                        </label>
                        <Select
                          value={planProjectId}
                          onChange={(e) => setPlanProjectId(e.target.value)}
                          className="w-full text-xs"
                        >
                          {projects.map((p) => (
                            <option key={p.id} value={p.id}>{p.name}</option>
                          ))}
                        </Select>
                      </div>

                      <div>
                        <label className="text-xs font-semibold text-[#122F53] block mb-1.5">
                          Primary District
                        </label>
                        <Select
                          value={planDistrictId}
                          onChange={(e) => setPlanDistrictId(e.target.value)}
                          className="w-full text-xs"
                        >
                          <option value="">-- Select District --</option>
                          {districts.map((d) => (
                            <option key={d.id} value={d.id}>{d.name}</option>
                          ))}
                        </Select>
                      </div>
                    </div>

                    {/* Row 3: Purpose & Estimated Budget */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <div className="sm:col-span-2">
                        <Input
                          label="Official Purpose"
                          placeholder="e.g. Semi-annual cluster audit, SHG federation training, stakeholder meetings"
                          value={planPurpose}
                          onChange={(e) => setPlanPurpose(e.target.value)}
                          requiredIndicator
                        />
                      </div>

                      <Input
                        label="Estimated Budget Advance (₹)"
                        type="number"
                        min="0"
                        step="100"
                        value={planBudget}
                        onChange={(e) => setPlanBudget(e.target.value)}
                        helperText={
                          Number(planBudget) > 10000
                            ? "Tours > ₹10,000 mandate dual manager sign-off"
                            : "Standard budget"
                        }
                      />
                    </div>

                    {/* Row 4: Planned Activities */}
                    <Input
                      label="Planned Tour Activities"
                      placeholder="e.g. Day 1: Audit 4 SHG accounts; Day 2: Meet District Agriculture Officer and review watershed plots"
                      value={planActivities}
                      onChange={(e) => setPlanActivities(e.target.value)}
                      requiredIndicator
                    />
                  </CardContent>

                  <CardFooter className="bg-[#F8FAFC] border-t border-[#E2E8F0] p-4 flex items-center justify-between">
                    <Button
                      type="button"
                      variant="outline"
                      disabled={isSubmitting}
                      onClick={() => handlePlanSubmit("DRAFT")}
                      className="text-xs h-9"
                    >
                      Save as Draft
                    </Button>

                    <Button
                      type="submit"
                      variant="primary"
                      disabled={isSubmitting}
                      className="bg-[#122F53] hover:bg-[#0E2542] text-white text-xs h-9 px-4 gap-1.5"
                    >
                      <CheckCircle2 className="w-4 h-4" /> Submit Tour Plan
                    </Button>
                  </CardFooter>
                </form>
              </Card>

              {/* List of Plans */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold text-[#122F53] uppercase tracking-wider">
                    My Submitted Tour Plans
                  </h3>

                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-semibold text-[#64748B]">Filter:</span>
                    <Select
                      value={planStatusFilter}
                      onChange={(e) => setPlanStatusFilter(e.target.value)}
                      className="text-xs py-1 px-2 h-7"
                    >
                      <option value="ALL">All Statuses</option>
                      <option value="SUBMITTED">Submitted</option>
                      <option value="PENDING_PROGRAMME_APPROVAL">Pending Prog Mgr (Tier 2)</option>
                      <option value="APPROVED">Approved</option>
                      <option value="RETURNED_FOR_CORRECTION">Returned</option>
                      <option value="REJECTED">Rejected</option>
                      <option value="DRAFT">Draft</option>
                    </Select>
                  </div>
                </div>

                {isLoadingPlans ? (
                  <div className="p-8 text-center text-xs text-[#64748B] bg-white rounded-xl border border-[#CBD5E1]">
                    Loading tour plans...
                  </div>
                ) : tourPlans.length === 0 ? (
                  <div className="p-8 text-center text-xs text-[#64748B] bg-white rounded-xl border border-[#CBD5E1]">
                    No tour plans recorded yet. Submit your advance travel itinerary above.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {tourPlans.map((plan) => (
                      <div
                        key={plan.id}
                        className="bg-white border border-[#CBD5E1] rounded-xl p-4 shadow-sm hover:border-[#87CEEB] transition-all space-y-2.5"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#F1F5F9] pb-2.5">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-bold text-[#122F53] flex items-center gap-1.5">
                              <Calendar className="w-3.5 h-3.5 text-indigo-600" />
                              {plan.start_date} to {plan.end_date}
                            </span>
                            <span className="text-xs text-[#64748B]">•</span>
                            <span className="text-xs font-semibold text-[#334155]">
                              {plan.destination}
                            </span>
                          </div>

                          <div className="flex items-center gap-2">
                            {getStatusBadge(plan.approval_status)}
                            <span className="text-xs font-bold text-[#122F53] bg-[#F1F5F9] px-2 py-0.5 rounded">
                              ₹{Number(plan.estimated_budget).toLocaleString("en-IN")}
                            </span>
                          </div>
                        </div>

                        <div className="text-xs space-y-1">
                          <p><strong className="text-[#64748B]">Purpose:</strong> <span className="text-[#122F53]">{plan.purpose}</span></p>
                          <p><strong className="text-[#64748B]">Activities:</strong> <span className="text-[#475569]">{plan.planned_activities}</span></p>
                        </div>

                        {plan.review_remarks && (
                          <div className="pt-2 border-t border-[#F1F5F9] text-[11px]">
                            <span className="text-[#64748B]">Manager Feedback:</span>{" "}
                            <span className="italic text-[#122F53]">&ldquo;{plan.review_remarks}&rdquo;</span>
                          </div>
                        )}

                        {plan.approval_status === "APPROVED" && (
                          <div className="pt-2 border-t border-[#F0FDF4] flex items-center justify-between text-[11px] text-[#15803D]">
                            <span className="flex items-center gap-1 font-semibold">
                              <CheckCircle2 className="w-3.5 h-3.5" /> Approved by Manager. Unlocks Tour Report.
                            </span>

                            <button
                              type="button"
                              onClick={() => {
                                setSelectedPlanId(plan.id);
                                setActualStartDate(plan.start_date);
                                setActualEndDate(plan.end_date);
                                setActiveTab("reports");
                              }}
                              className="font-bold underline text-indigo-700 hover:text-indigo-900 flex items-center gap-1"
                            >
                              File Tour Report <ArrowRight className="w-3 h-3" />
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ================================================================ */}
          {/* TAB 2: TOUR REPORTS & EXPENSE CLAIMS */}
          {/* ================================================================ */}
          {activeTab === "reports" && (
            <div className="space-y-6">
              <Card className="border-[#CBD5E1]">
                <CardHeader>
                  <div className="flex items-center justify-between">
                    <div>
                      <h2 className="text-sm font-bold text-[#122F53]">Post-Tour Report & Expense Claim Form</h2>
                      <p className="text-xs text-[#64748B]">
                        Workflow 4: Submit actual execution details, outcomes, deviations, and receipt-backed claims.
                      </p>
                    </div>
                    <span className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-full">
                      Workflow 4 (Reconciliation)
                    </span>
                  </div>
                </CardHeader>

                <form onSubmit={(e) => { e.preventDefault(); handleReportSubmit("SUBMITTED"); }}>
                  <CardContent className="space-y-4">
                    {/* Linked Tour Plan Gate */}
                    <div className="p-3.5 bg-[#EFF6FF] border border-[#BFDBFE] rounded-xl">
                      <label className="text-xs font-bold text-[#1E40AF] block mb-1.5 flex items-center gap-1.5">
                        <FileCheck className="w-4 h-4 text-[#1D4ED8]" />
                        Select Approved Tour Plan <span className="text-[#B91C1C]">*</span>
                      </label>

                      {approvedPlansForReporting.length === 0 ? (
                        <div className="text-xs text-[#991B1B] bg-[#FEF2F2] p-2.5 rounded-lg border border-[#FECACA] flex items-center gap-2">
                          <AlertTriangle className="w-4 h-4 shrink-0 text-[#B91C1C]" />
                          <span>
                            No approved tour plans found. Workflow rule: You must have an APPROVED Tour Plan before
                            submitting a Tour Report.
                          </span>
                        </div>
                      ) : (
                        <Select
                          value={selectedPlanId}
                          onChange={(e) => {
                            setSelectedPlanId(e.target.value);
                            const found = approvedPlansForReporting.find((p) => p.id === e.target.value);
                            if (found) {
                              setActualStartDate(found.start_date);
                              setActualEndDate(found.end_date);
                            }
                          }}
                          className="w-full text-xs font-medium"
                        >
                          {approvedPlansForReporting.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.start_date} to {p.end_date} — {p.destination} (Budget: ₹{Number(p.estimated_budget).toLocaleString("en-IN")})
                            </option>
                          ))}
                        </Select>
                      )}
                    </div>

                    {/* Actual Dates */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <Input
                        label="Actual Start Date"
                        type="date"
                        value={actualStartDate}
                        onChange={(e) => setActualStartDate(e.target.value)}
                        requiredIndicator
                      />

                      <Input
                        label="Actual End Date"
                        type="date"
                        value={actualEndDate}
                        onChange={(e) => setActualEndDate(e.target.value)}
                        requiredIndicator
                      />
                    </div>

                    {/* Actual Places & Summary */}
                    <Input
                      label="Actual Places Visited"
                      placeholder="e.g. Dahod Block Office, Village Limkheda, Jhalod Cluster Centre"
                      value={actualPlaces}
                      onChange={(e) => setActualPlaces(e.target.value)}
                      requiredIndicator
                    />

                    <Input
                      label="Actual Activities Performed"
                      placeholder="e.g. Audited 6 SHGs, met 2 Farmer Producer Organizations, inspected nursery"
                      value={actualActivities}
                      onChange={(e) => setActualActivities(e.target.value)}
                      requiredIndicator
                    />

                    {/* Outcomes & Differences */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <Input
                        label="Key Outcomes Achieved"
                        placeholder="e.g. 100% books reconciled, resolved bank linkage issue in Limkheda"
                        value={actualOutcomes}
                        onChange={(e) => setActualOutcomes(e.target.value)}
                        requiredIndicator
                      />

                      <Input
                        label="Differences / Deviations from Approved Plan"
                        placeholder="e.g. Jhalod visit shortened due to heavy rain; added Godhra meeting"
                        value={differencesFromPlan}
                        onChange={(e) => setDifferencesFromPlan(e.target.value)}
                        helperText="Mandatory to explain if actual itinerary differed from plan"
                      />
                    </div>

                    {/* Itemized Expense Breakdown Builder */}
                    <div className="p-4 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl space-y-3">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <Receipt className="w-4 h-4 text-emerald-600" />
                          <h3 className="text-xs font-bold text-[#122F53]">
                            Itemized Travel Expenses Claim
                          </h3>
                        </div>

                        <div className="flex items-center gap-2">
                          <span className="text-xs font-semibold text-[#64748B]">Total:</span>
                          <span className="text-sm font-bold text-[#15803D] bg-[#F0FDF4] px-2.5 py-0.5 rounded-lg border border-[#BBF7D0]">
                            ₹{totalExpensesClaimed.toLocaleString("en-IN")}
                          </span>
                        </div>
                      </div>

                      <div className="space-y-2">
                        {expenseItems.map((item, idx) => (
                          <div key={idx} className="flex flex-col sm:flex-row items-center gap-2 bg-white p-2.5 rounded-lg border border-[#E2E8F0]">
                            <Select
                              value={item.category}
                              onChange={(e) => handleUpdateExpenseItem(idx, "category", e.target.value)}
                              className="text-xs w-full sm:w-40"
                            >
                              <option value="TRAVEL">Travel / Transit</option>
                              <option value="LODGING">Lodging</option>
                              <option value="BOARDING">Boarding / Meals</option>
                              <option value="LOCAL_CONVEYANCE">Local Conveyance</option>
                              <option value="INCIDENTALS">Incidentals</option>
                              <option value="OTHER">Other</option>
                            </Select>

                            <input
                              type="text"
                              placeholder="Description (e.g. GSRTC bus fare)"
                              value={item.description}
                              onChange={(e) => handleUpdateExpenseItem(idx, "description", e.target.value)}
                              className="text-xs p-2 border border-[#CBD5E1] rounded-lg flex-1 w-full text-[#122F53]"
                            />

                            <div className="flex items-center gap-1.5 w-full sm:w-auto">
                              <span className="text-xs text-[#64748B]">₹</span>
                              <input
                                type="number"
                                min="0"
                                step="10"
                                placeholder="Amount"
                                value={item.amount}
                                onChange={(e) => handleUpdateExpenseItem(idx, "amount", parseFloat(e.target.value) || 0)}
                                className="text-xs p-2 border border-[#CBD5E1] rounded-lg w-28 text-[#122F53]"
                              />
                              <button
                                type="button"
                                onClick={() => handleRemoveExpenseItem(idx)}
                                className="p-2 text-rose-600 hover:text-rose-800 rounded-lg hover:bg-rose-50"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>

                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={handleAddExpenseItem}
                        className="text-xs h-7 text-[#122F53]"
                      >
                        <Plus className="w-3.5 h-3.5 mr-1" /> Add Expense Item
                      </Button>
                    </div>

                    {/* Receipt Evidence Capture */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                      <PhotoUploadCapture
                        label="Expense Receipts / Bills Photograph"
                        helperText={
                          totalExpensesClaimed > 500
                            ? "MANDATORY: Claims > ₹500 strictly require photo evidence of receipts (Workflow 4)"
                            : "Optional: Not mandatory for claims ≤ ₹500"
                        }
                        required={totalExpensesClaimed > 500}
                        onPhotoSelected={(file) => setReceiptFile(file)}
                      />

                      <GPSLocationCapture
                        label="Tour Completion GPS Location"
                        required={false}
                        onLocationCaptured={(coord) => setReportCoordinate(coord)}
                      />
                    </div>
                  </CardContent>

                  <CardFooter className="bg-[#F8FAFC] border-t border-[#E2E8F0] p-4 flex items-center justify-between">
                    <Button
                      type="button"
                      variant="outline"
                      disabled={isSubmitting || approvedPlansForReporting.length === 0}
                      onClick={() => handleReportSubmit("DRAFT")}
                      className="text-xs h-9"
                    >
                      Save Draft
                    </Button>

                    <Button
                      type="submit"
                      variant="primary"
                      disabled={isSubmitting || approvedPlansForReporting.length === 0}
                      className="bg-[#122F53] hover:bg-[#0E2542] text-white text-xs h-9 px-4 gap-1.5"
                    >
                      <CheckCircle2 className="w-4 h-4" /> Submit Tour Report & Expenses
                    </Button>
                  </CardFooter>
                </form>
              </Card>

              {/* Submitted Tour Reports List */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold text-[#122F53] uppercase tracking-wider">
                    My Submitted Tour Reports
                  </h3>

                  <Select
                    value={reportStatusFilter}
                    onChange={(e) => setReportStatusFilter(e.target.value)}
                    className="text-xs py-1 px-2 h-7"
                  >
                    <option value="ALL">All Statuses</option>
                    <option value="SUBMITTED">Submitted</option>
                    <option value="APPROVED">Approved</option>
                    <option value="RETURNED_FOR_CORRECTION">Returned</option>
                    <option value="REJECTED">Rejected</option>
                  </Select>
                </div>

                {isLoadingReports ? (
                  <div className="p-8 text-center text-xs text-[#64748B] bg-white rounded-xl border border-[#CBD5E1]">
                    Loading tour reports...
                  </div>
                ) : tourReports.length === 0 ? (
                  <div className="p-8 text-center text-xs text-[#64748B] bg-white rounded-xl border border-[#CBD5E1]">
                    No tour reports submitted yet.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {tourReports.map((report) => (
                      <div
                        key={report.id}
                        className="bg-white border border-[#CBD5E1] rounded-xl p-4 shadow-sm hover:border-[#87CEEB] transition-all space-y-2.5"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#F1F5F9] pb-2.5">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-bold text-[#122F53]">
                              {report.actual_start_date} to {report.actual_end_date}
                            </span>
                            <span className="text-xs text-[#64748B]">•</span>
                            <span className="text-xs text-[#475569] font-medium">
                              {report.actual_places_visited}
                            </span>
                          </div>

                          <div className="flex items-center gap-2">
                            {getStatusBadge(report.approval_status)}
                            <span className="text-xs font-bold text-[#15803D] bg-[#F0FDF4] px-2 py-0.5 rounded border border-[#BBF7D0]">
                              Claim: ₹{Number(report.total_expenses_claimed).toLocaleString("en-IN")}
                            </span>
                          </div>
                        </div>

                        <div className="text-xs space-y-1">
                          <p><strong className="text-[#64748B]">Actual Activities:</strong> <span className="text-[#122F53]">{report.actual_activities_summary}</span></p>
                          <p><strong className="text-[#64748B]">Outcomes:</strong> <span className="text-[#15803D] font-medium">{report.outcomes}</span></p>
                          {report.differences_from_plan && (
                            <p><strong className="text-[#64748B]">Differences:</strong> <span className="text-[#B45309]">{report.differences_from_plan}</span></p>
                          )}
                        </div>

                        {report.review_remarks && (
                          <div className="pt-2 border-t border-[#F1F5F9] text-[11px]">
                            <span className="text-[#64748B]">Review Remarks:</span>{" "}
                            <span className="italic text-[#122F53]">&ldquo;{report.review_remarks}&rdquo;</span>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ================================================================ */}
          {/* TAB 3: MANAGER APPROVALS */}
          {/* ================================================================ */}
          {activeTab === "approvals" && (
            <div className="space-y-6">
              {/* Section 1: Pending Tour Plans */}
              <Card className="border-[#CBD5E1]">
                <CardHeader>
                  <div className="flex items-center justify-between">
                    <div>
                      <h2 className="text-sm font-bold text-[#122F53]">
                        Pending Tour Plans Awaiting Approval ({pendingSubordinatePlans.length})
                      </h2>
                      <p className="text-xs text-[#64748B]">
                        Approve advance travel requests for subordinates in your reporting line.
                      </p>
                    </div>
                  </div>
                </CardHeader>
                <CardContent>
                  {pendingSubordinatePlans.length === 0 ? (
                    <div className="p-6 text-center text-xs text-[#64748B]">
                      No pending tour plans awaiting your review.
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {pendingSubordinatePlans.map((plan) => {
                        const isHighBudget = Number(plan.estimated_budget) > 10000;
                        const isBlockManager = employee?.primary_role === "BLOCK_MANAGER";
                        const isProgrammeManager = ["PROGRAMME_MANAGER", "STATE_MANAGER", "SUPER_ADMIN"].includes(employee?.primary_role || "");
                        const isTier2Pending = plan.approval_status === "PENDING_PROGRAMME_APPROVAL";
                        const isSameAsTier1Approver = plan.district_approved_by_id === employee?.id;

                        const canApprove = isTier2Pending
                          ? isProgrammeManager && !isSameAsTier1Approver
                          : isHighBudget
                          ? !isBlockManager
                          : true;

                        return (
                          <div
                            key={plan.id}
                            className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl p-4 space-y-3"
                          >
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#E2E8F0] pb-2">
                              <div>
                                <span className="text-xs font-bold text-[#122F53]">
                                  {plan.employee?.full_name} ({plan.employee?.employee_code})
                                </span>
                                <span className="text-xs text-[#64748B] ml-2">
                                  {plan.start_date} to {plan.end_date} • {plan.destination}
                                </span>
                              </div>

                              <div className="flex items-center gap-2">
                                {getStatusBadge(plan.approval_status)}
                                {isHighBudget && (
                                  <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-300">
                                    High Budget (&gt;₹10,000)
                                  </span>
                                )}
                                <span className="text-xs font-bold text-[#122F53] bg-white px-2 py-0.5 rounded border border-[#CBD5E1]">
                                  ₹{Number(plan.estimated_budget).toLocaleString("en-IN")}
                                </span>
                              </div>
                            </div>

                            <div className="text-xs space-y-1">
                              <p><strong className="text-[#64748B]">Purpose:</strong> {plan.purpose}</p>
                              <p><strong className="text-[#64748B]">Activities:</strong> {plan.planned_activities}</p>
                            </div>

                            {isHighBudget && !isTier2Pending && isBlockManager && (
                              <div className="p-2.5 bg-amber-50 border border-amber-200 rounded-lg text-[11px] text-amber-800 flex items-center gap-2">
                                <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0" />
                                <span>
                                  Dual Approval Rule: Tours exceeding ₹10,000 must receive Tier 1 District Manager sign-off followed by Programme Manager review.
                                </span>
                              </div>
                            )}

                            {isTier2Pending && (
                              <div className="p-2.5 bg-blue-50 border border-blue-200 rounded-lg text-[11px] text-blue-900 space-y-1">
                                <div className="font-semibold flex items-center gap-1.5">
                                  <CheckCircle2 className="w-3.5 h-3.5 text-blue-700" />
                                  Tier 1 Approved: {plan.district_reviewer?.full_name || "District Manager"}
                                </div>
                                {plan.district_review_remarks && (
                                  <div className="text-[10px] text-blue-800 italic">
                                    &ldquo;{plan.district_review_remarks}&rdquo;
                                  </div>
                                )}
                                {isSameAsTier1Approver && (
                                  <div className="text-[10px] text-rose-700 font-bold">
                                    Separation of Duties: As Tier 1 approver, you cannot provide Tier 2 sign-off.
                                  </div>
                                )}
                              </div>
                            )}

                            <div className="flex justify-end gap-2 pt-2 border-t border-[#E2E8F0]">
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() =>
                                  setReviewModal({
                                    isOpen: true,
                                    type: "PLAN",
                                    recordId: plan.id,
                                    action: "APPROVE",
                                    remarks: isTier2Pending ? "Programme Manager Approval" : "District Manager Approval",
                                    isSubmitting: false,
                                  })
                                }
                                disabled={!canApprove}
                                className="h-7 text-xs bg-[#F0FDF4] text-[#15803D] border-[#BBF7D0] hover:bg-[#DCFCE7]"
                              >
                                <Check className="w-3.5 h-3.5 mr-1" />
                                {isTier2Pending
                                  ? "Approve Tier 2 (PM Final)"
                                  : isHighBudget
                                  ? "Approve Tier 1 (DM Sign-off)"
                                  : "Approve Plan"}
                              </Button>

                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() =>
                                  setReviewModal({
                                    isOpen: true,
                                    type: "PLAN",
                                    recordId: plan.id,
                                    action: "RETURN_FOR_CORRECTION",
                                    remarks: "",
                                    isSubmitting: false,
                                  })
                                }
                                className="h-7 text-xs bg-[#FFFBEB] text-[#B45309] border-[#FDE68A] hover:bg-[#FEF3C7]"
                              >
                                Return
                              </Button>

                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() =>
                                  setReviewModal({
                                    isOpen: true,
                                    type: "PLAN",
                                    recordId: plan.id,
                                    action: "REJECT",
                                    remarks: "",
                                    isSubmitting: false,
                                  })
                                }
                                className="h-7 text-xs bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA] hover:bg-[#FEE2E2]"
                              >
                                <X className="w-3.5 h-3.5 mr-1" /> Reject
                              </Button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* Section 2: Pending Tour Reports */}
              <Card className="border-[#CBD5E1]">
                <CardHeader>
                  <div className="flex items-center justify-between">
                    <div>
                      <h2 className="text-sm font-bold text-[#122F53]">
                        Pending Tour Reports & Expense Claims ({pendingSubordinateReports.length})
                      </h2>
                      <p className="text-xs text-[#64748B]">
                        Verify actual places visited, outcomes, and expense claim receipts.
                      </p>
                    </div>
                  </div>
                </CardHeader>
                <CardContent>
                  {pendingSubordinateReports.length === 0 ? (
                    <div className="p-6 text-center text-xs text-[#64748B]">
                      No pending tour reports awaiting your review.
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {pendingSubordinateReports.map((report) => (
                        <div
                          key={report.id}
                          className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl p-4 space-y-3"
                        >
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#E2E8F0] pb-2">
                            <div>
                              <span className="text-xs font-bold text-[#122F53]">
                                {report.employee?.full_name} ({report.employee?.employee_code})
                              </span>
                              <span className="text-xs text-[#64748B] ml-2">
                                {report.actual_start_date} to {report.actual_end_date} • {report.actual_places_visited}
                              </span>
                            </div>

                            <div className="flex items-center gap-2">
                              {report.expense_receipt_storage_path && (
                                <span className="text-[10px] font-bold text-sky-700 bg-sky-50 px-2 py-0.5 rounded border border-sky-200">
                                  Receipt Photo Verified
                                </span>
                              )}
                              <span className="text-xs font-bold text-[#15803D] bg-white px-2 py-0.5 rounded border border-[#CBD5E1]">
                                Claim: ₹{Number(report.total_expenses_claimed).toLocaleString("en-IN")}
                              </span>
                            </div>
                          </div>

                          <div className="text-xs space-y-1">
                            <p><strong className="text-[#64748B]">Activities:</strong> {report.actual_activities_summary}</p>
                            <p><strong className="text-[#64748B]">Outcomes:</strong> {report.outcomes}</p>
                            {report.differences_from_plan && (
                              <p><strong className="text-[#64748B]">Deviations from Plan:</strong> <span className="text-[#B45309]">{report.differences_from_plan}</span></p>
                            )}
                          </div>

                          <div className="flex justify-end gap-2 pt-2 border-t border-[#E2E8F0]">
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() =>
                                setReviewModal({
                                  isOpen: true,
                                  type: "REPORT",
                                  recordId: report.id,
                                  action: "APPROVE",
                                  remarks: "Approved",
                                  isSubmitting: false,
                                })
                              }
                              className="h-7 text-xs bg-[#F0FDF4] text-[#15803D] border-[#BBF7D0] hover:bg-[#DCFCE7]"
                            >
                              <Check className="w-3.5 h-3.5 mr-1" /> Approve Claim
                            </Button>

                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() =>
                                setReviewModal({
                                  isOpen: true,
                                  type: "REPORT",
                                  recordId: report.id,
                                  action: "RETURN_FOR_CORRECTION",
                                  remarks: "",
                                  isSubmitting: false,
                                })
                              }
                              className="h-7 text-xs bg-[#FFFBEB] text-[#B45309] border-[#FDE68A] hover:bg-[#FEF3C7]"
                            >
                              Return
                            </Button>

                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() =>
                                setReviewModal({
                                  isOpen: true,
                                  type: "REPORT",
                                  recordId: report.id,
                                  action: "REJECT",
                                  remarks: "",
                                  isSubmitting: false,
                                })
                              }
                              className="h-7 text-xs bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA] hover:bg-[#FEE2E2]"
                            >
                              <X className="w-3.5 h-3.5 mr-1" /> Reject
                            </Button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>
          )}

          {/* ================================================================ */}
          {/* REVIEW REMARKS MODAL */}
          {/* ================================================================ */}
          {reviewModal.isOpen && (
            <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
              <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl space-y-4 border border-[#CBD5E1]">
                <h3 className="text-sm font-bold text-[#122F53]">
                  {reviewModal.action === "APPROVE"
                    ? `Approve Tour ${reviewModal.type === "PLAN" ? "Plan" : "Report"}`
                    : reviewModal.action === "REJECT"
                    ? `Reject Tour ${reviewModal.type === "PLAN" ? "Plan" : "Report"}`
                    : `Return Tour ${reviewModal.type === "PLAN" ? "Plan" : "Report"} for Correction`}
                </h3>

                <p className="text-xs text-[#64748B]">
                  {reviewModal.action === "APPROVE"
                    ? "Confirm managerial verification and ratification."
                    : "Mandatory review remarks are required (minimum 5 characters)."}
                </p>

                <div>
                  <label className="text-xs font-semibold text-[#122F53] block mb-1.5">
                    Review Remarks {reviewModal.action !== "APPROVE" && <span className="text-[#B91C1C]">*</span>}
                  </label>
                  <textarea
                    rows={3}
                    placeholder={
                      reviewModal.action === "APPROVE"
                        ? "Optional remarks (defaults to 'Approved')"
                        : "State reasons or requested amendments (min 5 chars)..."
                    }
                    value={reviewModal.remarks}
                    onChange={(e) => setReviewModal((prev) => ({ ...prev, remarks: e.target.value }))}
                    className="w-full text-xs p-2.5 border border-[#CBD5E1] rounded-xl focus:outline-none focus:border-[#87CEEB]"
                  />
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={reviewModal.isSubmitting}
                    onClick={() =>
                      setReviewModal({
                        isOpen: false,
                        type: "PLAN",
                        recordId: "",
                        action: "APPROVE",
                        remarks: "",
                        isSubmitting: false,
                      })
                    }
                  >
                    Cancel
                  </Button>

                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    isLoading={reviewModal.isSubmitting}
                    onClick={handleExecuteReview}
                    className={
                      reviewModal.action === "APPROVE"
                        ? "bg-[#15803D] hover:bg-[#166534] text-white"
                        : reviewModal.action === "REJECT"
                        ? "bg-[#B91C1C] hover:bg-[#991B1B] text-white"
                        : "bg-[#B45309] hover:bg-[#92400E] text-white"
                    }
                  >
                    Confirm {reviewModal.action.replace(/_/g, " ")}
                  </Button>
                </div>
              </div>
            </div>
          )}
        </div>
      </AppShell>
    </ProtectedRoute>
  );
}

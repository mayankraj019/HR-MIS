"use client";

import React, { useState, useEffect, useCallback } from "react";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { AppShell } from "@/components/layout/AppShell";
import { useAuth } from "@/context/AuthContext";
import { Card, CardHeader, CardContent } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { ReportService } from "@/lib/services/reportService";
import { exportToCsv, openPrintableView } from "@/lib/services/exportService";
import {
  ReportCategory,
  ReportFilterParams,
  PaginationParams,
  ActivityReportItem,
  AttendanceReportItem,
  WorkingDaysReportItem,
  LeaveReportItem,
  TourReportItem,
  TrainingReportItem,
  PerformanceReportItem,
  ExecutiveDashboardMetrics,
  ExportColumnDef,
} from "@/types/reports";
import {
  FileSpreadsheet,
  Printer,
  Calendar,
  Layers,
  ChevronLeft,
  ChevronRight,
  TrendingUp,
  Clock,
  UserCheck,
  Briefcase,
  AlertCircle,
  FileText,
  Award,
} from "lucide-react";

export default function ReportsPage() {
  const { user, employee, activeRole } = useAuth();

  // Date default: First day of current month to today
  const today = new Date().toISOString().slice(0, 10);
  const firstDayOfMonth = new Date(new Date().getFullYear(), new Date().getMonth(), 1)
    .toISOString()
    .slice(0, 10);

  const [activeCategory, setActiveCategory] = useState<ReportCategory>("ACTIVITIES");
  const [startDate, setStartDate] = useState(firstDayOfMonth);
  const [endDate, setEndDate] = useState(today);
  const [statusFilter, setStatusFilter] = useState("");

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Report Data States
  const [activities, setActivities] = useState<ActivityReportItem[]>([]);
  const [attendances, setAttendances] = useState<AttendanceReportItem[]>([]);
  const [workingDays, setWorkingDays] = useState<WorkingDaysReportItem[]>([]);
  const [leaveBalances, setLeaveBalances] = useState<LeaveReportItem[]>([]);
  const [tours, setTours] = useState<TourReportItem[]>([]);
  const [trainings, setTrainings] = useState<TrainingReportItem[]>([]);
  const [performances, setPerformances] = useState<PerformanceReportItem[]>([]);

  // Summary Metrics State
  const [summary, setSummary] = useState<ExecutiveDashboardMetrics | null>(null);

  // Load Report Data
  const loadReportData = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);

    const filters: ReportFilterParams = {
      startDate,
      endDate,
      status: statusFilter || undefined,
    };

    const pagination: PaginationParams = {
      page,
      pageSize,
    };

    try {
      // Load summary banner
      const metrics = await ReportService.getDashboardSummaryMetrics(filters);
      setSummary(metrics);

      // Load specific category
      switch (activeCategory) {
        case "ACTIVITIES": {
          const res = await ReportService.getActivityReport(filters, pagination);
          setActivities(res.items);
          setTotalCount(res.totalCount);
          setTotalPages(res.totalPages);
          break;
        }
        case "ATTENDANCE": {
          const res = await ReportService.getAttendanceReport(filters, pagination);
          setAttendances(res.items);
          setTotalCount(res.totalCount);
          setTotalPages(res.totalPages);
          break;
        }
        case "WORKING_DAYS": {
          const res = await ReportService.getWorkingDaysReport(filters, pagination);
          setWorkingDays(res.items);
          setTotalCount(res.totalCount);
          setTotalPages(res.totalPages);
          break;
        }
        case "LEAVE": {
          const res = await ReportService.getLeaveUtilisationReport(filters, pagination);
          setLeaveBalances(res.items);
          setTotalCount(res.totalCount);
          setTotalPages(res.totalPages);
          break;
        }
        case "TOURS": {
          const res = await ReportService.getTourReport(filters, pagination);
          setTours(res.items);
          setTotalCount(res.totalCount);
          setTotalPages(res.totalPages);
          break;
        }
        case "TRAINING": {
          const res = await ReportService.getTrainingReport(filters, pagination);
          setTrainings(res.items);
          setTotalCount(res.totalCount);
          setTotalPages(res.totalPages);
          break;
        }
        case "PERFORMANCE": {
          const res = await ReportService.getPerformanceReport(filters, pagination);
          setPerformances(res.items);
          setTotalCount(res.totalCount);
          setTotalPages(res.totalPages);
          break;
        }
      }
    } catch (err: any) {
      console.error("Failed to load report data:", err);
      setErrorMsg(err.message || "Failed to load report data. Please check parameters.");
    } finally {
      setLoading(false);
    }
  }, [activeCategory, startDate, endDate, statusFilter, page, pageSize]);

  useEffect(() => {
    loadReportData();
  }, [loadReportData]);

  // Handle Tab Switch
  const handleCategoryChange = (cat: ReportCategory) => {
    setActiveCategory(cat);
    setPage(1);
    setStatusFilter("");
  };

  // Export to CSV handler
  const handleExportCsv = async () => {
    const filename = `BAIF_MIS_${activeCategory}_${startDate}_to_${endDate}.csv`;
    const auditContext = {
      category: activeCategory,
      filters: { startDate, endDate, status: statusFilter },
      authorizedRole: activeRole || "EMPLOYEE",
      requestorEmployeeId: employee?.id || "",
    };

    switch (activeCategory) {
      case "ACTIVITIES": {
        const cols: ExportColumnDef<ActivityReportItem>[] = [
          { header: "Date", accessor: (i) => i.activityDate },
          { header: "Staff Code", accessor: (i) => i.employeeCode },
          { header: "Staff Name", accessor: (i) => i.employeeName },
          { header: "Activity Type", accessor: (i) => i.activityType },
          { header: "Hours Spent", accessor: (i) => i.durationHours },
          { header: "Location / Village", accessor: (i) => i.locationDescription },
          { header: "Deliverable / Output", accessor: (i) => i.quantifiableOutput },
          { header: "Has Photo Evidence", accessor: (i) => (i.hasPhoto ? "Yes" : "No") },
        ];
        await exportToCsv(activities, cols, filename, auditContext);
        break;
      }
      case "ATTENDANCE": {
        const cols: ExportColumnDef<AttendanceReportItem>[] = [
          { header: "Date", accessor: (i) => i.attendanceDate },
          { header: "Staff Code", accessor: (i) => i.employeeCode },
          { header: "Staff Name", accessor: (i) => i.employeeName },
          { header: "Punch Type", accessor: (i) => i.attendanceType },
          { header: "Status", accessor: (i) => i.status },
          { header: "Check In", accessor: (i) => i.checkInTime ? new Date(i.checkInTime).toLocaleTimeString() : "—" },
          { header: "Check Out", accessor: (i) => i.checkOutTime ? new Date(i.checkOutTime).toLocaleTimeString() : "—" },
          { header: "Total Hours", accessor: (i) => i.totalHours ?? "—" },
          { header: "Geofence Compliant", accessor: (i) => (i.isWithinGeofence ? "Yes" : "No") },
          { header: "Regularised", accessor: (i) => (i.isRegularised ? "Yes" : "No") },
        ];
        await exportToCsv(attendances, cols, filename, auditContext);
        break;
      }
      case "WORKING_DAYS": {
        const cols: ExportColumnDef<WorkingDaysReportItem>[] = [
          { header: "Staff Code", accessor: (i) => i.employeeCode },
          { header: "Staff Name", accessor: (i) => i.employeeName },
          { header: "Primary Role", accessor: (i) => i.primaryRole },
          { header: "Calendar Days", accessor: (i) => i.totalCalendarDays },
          { header: "Standard Working Days", accessor: (i) => i.standardWorkingDays },
          { header: "Present Days", accessor: (i) => i.presentDays },
          { header: "Field Duty Days", accessor: (i) => i.fieldDutyDays },
          { header: "Late Days", accessor: (i) => i.lateDays },
          { header: "Approved Leave", accessor: (i) => i.approvedLeaveDays },
          { header: "Tour Days", accessor: (i) => i.tourDays },
          { header: "Unexcused Absence", accessor: (i) => i.unexcusedAbsenceDays },
          { header: "Attendance Rate %", accessor: (i) => `${i.attendanceRatePercent}%` },
        ];
        await exportToCsv(workingDays, cols, filename, auditContext);
        break;
      }
      case "LEAVE": {
        const cols: ExportColumnDef<LeaveReportItem>[] = [
          { header: "Staff Code", accessor: (i) => i.employeeCode },
          { header: "Staff Name", accessor: (i) => i.employeeName },
          { header: "Leave Code", accessor: (i) => i.leaveTypeCode },
          { header: "Leave Type", accessor: (i) => i.leaveTypeName },
          { header: "Opening Balance", accessor: (i) => i.openingBalance },
          { header: "Credited Days", accessor: (i) => i.creditedDays },
          { header: "Debited Days", accessor: (i) => i.debitedDays },
          { header: "Pending Requests", accessor: (i) => i.pendingDays },
          { header: "Closing Balance", accessor: (i) => i.closingBalance },
        ];
        await exportToCsv(leaveBalances, cols, filename, auditContext);
        break;
      }
      case "TOURS": {
        const cols: ExportColumnDef<TourReportItem>[] = [
          { header: "Staff Code", accessor: (i) => i.employeeCode },
          { header: "Staff Name", accessor: (i) => i.employeeName },
          { header: "Start Date", accessor: (i) => i.startDate },
          { header: "End Date", accessor: (i) => i.endDate },
          { header: "Days", accessor: (i) => i.totalDays },
          { header: "Destination", accessor: (i) => i.destination },
          { header: "Plan Purpose", accessor: (i) => i.purpose },
          { header: "Approval Status", accessor: (i) => i.planStatus },
          { header: "Report Submitted", accessor: (i) => (i.hasReport ? "Yes" : "No") },
          { header: "Places Visited", accessor: (i) => i.actualPlacesVisited || "—" },
          { header: "Claimed Expenses (INR)", accessor: (i) => i.totalExpensesClaimed ?? "—" },
        ];
        await exportToCsv(tours, cols, filename, auditContext);
        break;
      }
      case "TRAINING": {
        const cols: ExportColumnDef<TrainingReportItem>[] = [
          { header: "Staff Code", accessor: (i) => i.employeeCode },
          { header: "Staff Name", accessor: (i) => i.employeeName },
          { header: "Training Title", accessor: (i) => i.trainingTitle },
          { header: "Category", accessor: (i) => i.category },
          { header: "Organizer", accessor: (i) => i.organizer },
          { header: "Start Date", accessor: (i) => i.startDate },
          { header: "End Date", accessor: (i) => i.endDate },
          { header: "Nomination Status", accessor: (i) => i.nominationStatus },
          { header: "Participation", accessor: (i) => i.participationStatus || "Pending" },
          { header: "Grade / Assessment", accessor: (i) => i.completionGrade || "—" },
          { header: "Certificate Issued", accessor: (i) => (i.hasCertificate ? "Yes" : "No") },
        ];
        await exportToCsv(trainings, cols, filename, auditContext);
        break;
      }
      case "PERFORMANCE": {
        const cols: ExportColumnDef<PerformanceReportItem>[] = [
          { header: "Staff Code", accessor: (i) => i.employeeCode },
          { header: "Staff Name", accessor: (i) => i.employeeName },
          { header: "Period", accessor: (i) => i.periodName },
          { header: "KRA Title", accessor: (i) => i.kraTitle },
          { header: "Weightage %", accessor: (i) => `${i.weightage}%` },
          { header: "Target Metric", accessor: (i) => i.targetMetric },
          { header: "Self Assessment", accessor: (i) => i.employeeSelfAssessment || "Pending" },
          { header: "Manager Score", accessor: (i) => i.managerScore ?? "Pending" },
          { header: "Review Status", accessor: (i) => i.reviewStatus || "DRAFT" },
        ];
        await exportToCsv(performances, cols, filename, auditContext);
        break;
      }
    }
  };

  // Print / PDF View handler
  const handlePrintPdf = async () => {
    const meta = {
      title: `${activeCategory.replace("_", " ")} REPORT`,
      category: activeCategory,
      dateRange: `${startDate} to ${endDate}`,
      generatedBy: employee?.full_name || user?.email || "System User",
      role: activeRole || "EMPLOYEE",
      filterSummary: `Date Range: ${startDate} to ${endDate} ${statusFilter ? `• Status: ${statusFilter}` : ""}`,
    };

    const auditContext = {
      category: activeCategory,
      filters: { startDate, endDate, status: statusFilter },
      authorizedRole: activeRole || "EMPLOYEE",
      requestorEmployeeId: employee?.id || "",
    };

    switch (activeCategory) {
      case "ACTIVITIES": {
        const cols: ExportColumnDef<ActivityReportItem>[] = [
          { header: "Date", accessor: (i) => i.activityDate },
          { header: "Code", accessor: (i) => i.employeeCode },
          { header: "Name", accessor: (i) => i.employeeName },
          { header: "Activity", accessor: (i) => i.activityType },
          { header: "Hours", accessor: (i) => i.durationHours },
          { header: "Location", accessor: (i) => i.locationDescription },
          { header: "Deliverable", accessor: (i) => i.quantifiableOutput },
        ];
        await openPrintableView(activities, cols, meta, auditContext);
        break;
      }
      case "ATTENDANCE": {
        const cols: ExportColumnDef<AttendanceReportItem>[] = [
          { header: "Date", accessor: (i) => i.attendanceDate },
          { header: "Code", accessor: (i) => i.employeeCode },
          { header: "Name", accessor: (i) => i.employeeName },
          { header: "Status", accessor: (i) => i.status },
          { header: "Hours", accessor: (i) => i.totalHours ?? "—" },
          { header: "Geofence", accessor: (i) => (i.isWithinGeofence ? "Valid" : "Out of Area") },
          { header: "Regularised", accessor: (i) => (i.isRegularised ? "Yes" : "No") },
        ];
        await openPrintableView(attendances, cols, meta, auditContext);
        break;
      }
      case "WORKING_DAYS": {
        const cols: ExportColumnDef<WorkingDaysReportItem>[] = [
          { header: "Code", accessor: (i) => i.employeeCode },
          { header: "Name", accessor: (i) => i.employeeName },
          { header: "Working Days", accessor: (i) => i.standardWorkingDays },
          { header: "Present", accessor: (i) => i.presentDays },
          { header: "Leave", accessor: (i) => i.approvedLeaveDays },
          { header: "Tour", accessor: (i) => i.tourDays },
          { header: "Unexcused", accessor: (i) => i.unexcusedAbsenceDays },
          { header: "Rate", accessor: (i) => `${i.attendanceRatePercent}%` },
        ];
        await openPrintableView(workingDays, cols, meta, auditContext);
        break;
      }
      case "LEAVE": {
        const cols: ExportColumnDef<LeaveReportItem>[] = [
          { header: "Code", accessor: (i) => i.employeeCode },
          { header: "Name", accessor: (i) => i.employeeName },
          { header: "Type", accessor: (i) => i.leaveTypeName },
          { header: "Opening", accessor: (i) => i.openingBalance },
          { header: "Credited", accessor: (i) => i.creditedDays },
          { header: "Debited", accessor: (i) => i.debitedDays },
          { header: "Pending", accessor: (i) => i.pendingDays },
          { header: "Closing", accessor: (i) => i.closingBalance },
        ];
        await openPrintableView(leaveBalances, cols, meta, auditContext);
        break;
      }
      case "TOURS": {
        const cols: ExportColumnDef<TourReportItem>[] = [
          { header: "Code", accessor: (i) => i.employeeCode },
          { header: "Name", accessor: (i) => i.employeeName },
          { header: "Period", accessor: (i) => `${i.startDate} - ${i.endDate}` },
          { header: "Destination", accessor: (i) => i.destination },
          { header: "Purpose", accessor: (i) => i.purpose },
          { header: "Status", accessor: (i) => i.planStatus },
          { header: "Expenses", accessor: (i) => i.totalExpensesClaimed ?? "—" },
        ];
        await openPrintableView(tours, cols, meta, auditContext);
        break;
      }
      case "TRAINING": {
        const cols: ExportColumnDef<TrainingReportItem>[] = [
          { header: "Code", accessor: (i) => i.employeeCode },
          { header: "Name", accessor: (i) => i.employeeName },
          { header: "Program", accessor: (i) => i.trainingTitle },
          { header: "Category", accessor: (i) => i.category },
          { header: "Nomination", accessor: (i) => i.nominationStatus },
          { header: "Participation", accessor: (i) => i.participationStatus || "Pending" },
          { header: "Grade", accessor: (i) => i.completionGrade || "—" },
        ];
        await openPrintableView(trainings, cols, meta, auditContext);
        break;
      }
      case "PERFORMANCE": {
        const cols: ExportColumnDef<PerformanceReportItem>[] = [
          { header: "Code", accessor: (i) => i.employeeCode },
          { header: "Name", accessor: (i) => i.employeeName },
          { header: "KRA", accessor: (i) => i.kraTitle },
          { header: "Weight", accessor: (i) => `${i.weightage}%` },
          { header: "Target", accessor: (i) => i.targetMetric },
          { header: "Self Rating", accessor: (i) => i.employeeSelfAssessment || "Pending" },
          { header: "Review Status", accessor: (i) => i.reviewStatus || "DRAFT" },
        ];
        await openPrintableView(performances, cols, meta, auditContext);
        break;
      }
    }
  };

  return (
    <ProtectedRoute>
      <AppShell pageTitle="MIS Reports & Data Exports">
        <div className="space-y-6">
          {/* Top Banner */}
          <div className="bg-gradient-to-r from-[#122F53] via-[#1E3A8A] to-[#047857] rounded-2xl p-6 text-white shadow-md flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-white/20 uppercase tracking-wider">
                  Phase 15 Analytics
                </span>
                <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-500/30 text-emerald-200">
                  Authoritative Scope Enforcement
                </span>
              </div>
              <h1 className="text-xl sm:text-2xl font-bold">MIS Reporting & Export Engine</h1>
              <p className="text-xs sm:text-sm text-blue-100/80 mt-1">
                Multi-domain reporting across activities, attendance, leave balances, tours, training, and KRAs.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={handlePrintPdf}
                className="bg-white/10 hover:bg-white/20 text-white border-white/20 text-xs gap-1.5"
              >
                <Printer className="w-4 h-4" /> Print / PDF View
              </Button>
              <Button
                variant="primary"
                size="sm"
                onClick={handleExportCsv}
                className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs gap-1.5 shadow-sm"
              >
                <FileSpreadsheet className="w-4 h-4" /> Export CSV / Excel
              </Button>
            </div>
          </div>

          {/* KPI Strip */}
          {summary && (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              <Card className="border-[#CBD5E1] bg-white">
                <CardContent className="p-3 text-center">
                  <span className="text-[11px] font-medium text-[#64748B] block">Active Staff</span>
                  <span className="text-lg font-bold text-[#122F53]">{summary.activeStaffCount}</span>
                </CardContent>
              </Card>

              <Card className="border-[#CBD5E1] bg-white">
                <CardContent className="p-3 text-center">
                  <span className="text-[11px] font-medium text-[#64748B] block">Attendance Rate</span>
                  <span className="text-lg font-bold text-[#059669]">
                    {summary.attendanceRatePercent}%
                  </span>
                </CardContent>
              </Card>

              <Card className="border-[#CBD5E1] bg-white">
                <CardContent className="p-3 text-center">
                  <span className="text-[11px] font-medium text-[#64748B] block">DAR Hours</span>
                  <span className="text-lg font-bold text-[#1D4ED8]">{summary.totalDarHours}</span>
                </CardContent>
              </Card>

              <Card className="border-[#CBD5E1] bg-white">
                <CardContent className="p-3 text-center">
                  <span className="text-[11px] font-medium text-[#64748B] block">Field Visits</span>
                  <span className="text-lg font-bold text-[#0891B2]">{summary.totalFieldVisits}</span>
                </CardContent>
              </Card>

              <Card className="border-[#CBD5E1] bg-white">
                <CardContent className="p-3 text-center">
                  <span className="text-[11px] font-medium text-[#64748B] block">Approved Leaves</span>
                  <span className="text-lg font-bold text-[#D97706]">{summary.approvedLeaveDays} d</span>
                </CardContent>
              </Card>

              <Card className="border-[#CBD5E1] bg-white">
                <CardContent className="p-3 text-center">
                  <span className="text-[11px] font-medium text-[#64748B] block">Compliance Rate</span>
                  <span className="text-lg font-bold text-[#4F46E5]">
                    {summary.activeComplianceRatePercent}%
                  </span>
                </CardContent>
              </Card>
            </div>
          )}

          {/* Universal Filter Bar */}
          <Card className="border-[#CBD5E1]">
            <CardContent className="p-4 space-y-4">
              {/* Category Tab Pills */}
              <div className="flex flex-wrap gap-2 border-b border-[#E2E8F0] pb-3 text-xs">
                {(
                  [
                    { id: "ACTIVITIES", label: "Activities & DAR", icon: Briefcase },
                    { id: "ATTENDANCE", label: "Attendance & Punctuality", icon: Clock },
                    { id: "WORKING_DAYS", label: "Working Days & Absence", icon: Calendar },
                    { id: "LEAVE", label: "Leave Ledger", icon: TrendingUp },
                    { id: "TOURS", label: "Tours & Movement", icon: Layers },
                    { id: "TRAINING", label: "Capacity Building", icon: Award },
                    { id: "PERFORMANCE", label: "KRA & Performance", icon: UserCheck },
                  ] as const
                ).map((tab) => {
                  const Icon = tab.icon;
                  const isActive = activeCategory === tab.id;
                  return (
                    <button
                      key={tab.id}
                      onClick={() => handleCategoryChange(tab.id)}
                      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold transition-all cursor-pointer ${
                        isActive
                          ? "bg-[#122F53] text-white shadow-xs"
                          : "bg-[#F1F5F9] text-[#475569] hover:bg-[#E2E8F0]"
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      {tab.label}
                    </button>
                  );
                })}
              </div>

              {/* Filter Controls Row */}
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 text-xs">
                <div>
                  <label className="block text-[#64748B] font-semibold mb-1">From Date</label>
                  <input
                    type="date"
                    value={startDate}
                    onChange={(e) => {
                      setStartDate(e.target.value);
                      setPage(1);
                    }}
                    className="w-full px-3 py-1.5 border border-[#CBD5E1] rounded-lg bg-white text-[#1E293B] focus:ring-1 focus:ring-[#122F53] focus:border-[#122F53]"
                  />
                </div>

                <div>
                  <label className="block text-[#64748B] font-semibold mb-1">To Date</label>
                  <input
                    type="date"
                    value={endDate}
                    onChange={(e) => {
                      setEndDate(e.target.value);
                      setPage(1);
                    }}
                    className="w-full px-3 py-1.5 border border-[#CBD5E1] rounded-lg bg-white text-[#1E293B] focus:ring-1 focus:ring-[#122F53] focus:border-[#122F53]"
                  />
                </div>

                <div>
                  <label className="block text-[#64748B] font-semibold mb-1">Status Filter</label>
                  <select
                    value={statusFilter}
                    onChange={(e) => {
                      setStatusFilter(e.target.value);
                      setPage(1);
                    }}
                    className="w-full px-3 py-1.5 border border-[#CBD5E1] rounded-lg bg-white text-[#1E293B] focus:ring-1 focus:ring-[#122F53] focus:border-[#122F53]"
                  >
                    <option value="">All Statuses</option>
                    <option value="PRESENT">Present</option>
                    <option value="LATE">Late</option>
                    <option value="APPROVED">Approved</option>
                    <option value="SUBMITTED">Submitted / Pending</option>
                    <option value="REJECTED">Rejected</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[#64748B] font-semibold mb-1">Page Size</label>
                  <select
                    value={pageSize}
                    onChange={(e) => {
                      setPageSize(Number(e.target.value));
                      setPage(1);
                    }}
                    className="w-full px-3 py-1.5 border border-[#CBD5E1] rounded-lg bg-white text-[#1E293B] focus:ring-1 focus:ring-[#122F53] focus:border-[#122F53]"
                  >
                    <option value={25}>25 records</option>
                    <option value={50}>50 records</option>
                    <option value={100}>100 records (max)</option>
                  </select>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Error Message */}
          {errorMsg && (
            <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Report Data Table Card */}
          <Card className="border-[#CBD5E1]">
            <CardHeader className="py-3 px-4 border-b border-[#E2E8F0] flex flex-row items-center justify-between">
              <div className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-[#122F53]" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#122F53]">
                  {activeCategory.replace("_", " ")} &bull; {totalCount} records
                </h3>
              </div>
              <span className="text-[11px] text-[#64748B]">
                Page {page} of {totalPages}
              </span>
            </CardHeader>

            <CardContent className="p-0 overflow-x-auto">
              {loading ? (
                <div className="p-12 text-center text-xs text-[#64748B]">
                  Loading report records...
                </div>
              ) : (
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[#475569] font-bold">
                      {activeCategory === "ACTIVITIES" && (
                        <>
                          <th className="p-3">Date</th>
                          <th className="p-3">Code</th>
                          <th className="p-3">Staff</th>
                          <th className="p-3">Type</th>
                          <th className="p-3">Hours</th>
                          <th className="p-3">Location</th>
                          <th className="p-3">Deliverable</th>
                          <th className="p-3">Photo</th>
                        </>
                      )}
                      {activeCategory === "ATTENDANCE" && (
                        <>
                          <th className="p-3">Date</th>
                          <th className="p-3">Code</th>
                          <th className="p-3">Staff</th>
                          <th className="p-3">Punch</th>
                          <th className="p-3">Status</th>
                          <th className="p-3">In</th>
                          <th className="p-3">Out</th>
                          <th className="p-3">Total Hrs</th>
                          <th className="p-3">Geofence</th>
                        </>
                      )}
                      {activeCategory === "WORKING_DAYS" && (
                        <>
                          <th className="p-3">Code</th>
                          <th className="p-3">Staff</th>
                          <th className="p-3">Role</th>
                          <th className="p-3 text-center">Working Days</th>
                          <th className="p-3 text-center">Present</th>
                          <th className="p-3 text-center">Leave</th>
                          <th className="p-3 text-center">Tour</th>
                          <th className="p-3 text-center">Unexcused</th>
                          <th className="p-3 text-right">Attendance %</th>
                        </>
                      )}
                      {activeCategory === "LEAVE" && (
                        <>
                          <th className="p-3">Code</th>
                          <th className="p-3">Staff</th>
                          <th className="p-3">Leave Type</th>
                          <th className="p-3 text-right">Opening</th>
                          <th className="p-3 text-right">Credited</th>
                          <th className="p-3 text-right">Debited</th>
                          <th className="p-3 text-right">Pending</th>
                          <th className="p-3 text-right">Closing</th>
                        </>
                      )}
                      {activeCategory === "TOURS" && (
                        <>
                          <th className="p-3">Code</th>
                          <th className="p-3">Staff</th>
                          <th className="p-3">Destination</th>
                          <th className="p-3">Dates</th>
                          <th className="p-3 text-center">Days</th>
                          <th className="p-3">Status</th>
                          <th className="p-3">Report</th>
                          <th className="p-3 text-right">Claimed (INR)</th>
                        </>
                      )}
                      {activeCategory === "TRAINING" && (
                        <>
                          <th className="p-3">Code</th>
                          <th className="p-3">Staff</th>
                          <th className="p-3">Training Title</th>
                          <th className="p-3">Category</th>
                          <th className="p-3">Dates</th>
                          <th className="p-3">Nomination</th>
                          <th className="p-3">Participation</th>
                          <th className="p-3">Grade</th>
                        </>
                      )}
                      {activeCategory === "PERFORMANCE" && (
                        <>
                          <th className="p-3">Code</th>
                          <th className="p-3">Staff</th>
                          <th className="p-3">Period</th>
                          <th className="p-3">KRA</th>
                          <th className="p-3">Weight</th>
                          <th className="p-3">Target</th>
                          <th className="p-3">Self Assessment</th>
                          <th className="p-3">Status</th>
                        </>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0]">
                    {activeCategory === "ACTIVITIES" &&
                      activities.map((item) => (
                        <tr key={item.id} className="hover:bg-[#F8FAFC]">
                          <td className="p-3 font-mono">{item.activityDate}</td>
                          <td className="p-3 font-mono font-bold text-[#122F53]">{item.employeeCode}</td>
                          <td className="p-3">{item.employeeName}</td>
                          <td className="p-3">{item.activityType}</td>
                          <td className="p-3">{item.durationHours} h</td>
                          <td className="p-3 text-[#64748B]">{item.locationDescription}</td>
                          <td className="p-3 text-[#64748B]">{item.quantifiableOutput}</td>
                          <td className="p-3">{item.hasPhoto ? "📷 Yes" : "—"}</td>
                        </tr>
                      ))}

                    {activeCategory === "ATTENDANCE" &&
                      attendances.map((item) => (
                        <tr key={item.id} className="hover:bg-[#F8FAFC]">
                          <td className="p-3 font-mono">{item.attendanceDate}</td>
                          <td className="p-3 font-mono font-bold text-[#122F53]">{item.employeeCode}</td>
                          <td className="p-3">{item.employeeName}</td>
                          <td className="p-3">{item.attendanceType}</td>
                          <td className="p-3 font-semibold">{item.status}</td>
                          <td className="p-3 font-mono text-[#64748B]">
                            {item.checkInTime ? new Date(item.checkInTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : "—"}
                          </td>
                          <td className="p-3 font-mono text-[#64748B]">
                            {item.checkOutTime ? new Date(item.checkOutTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : "—"}
                          </td>
                          <td className="p-3 font-mono">{item.totalHours !== null ? `${item.totalHours} h` : "—"}</td>
                          <td className="p-3">
                            <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${item.isWithinGeofence ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"}`}>
                              {item.isWithinGeofence ? "Verified" : "Outside"}
                            </span>
                          </td>
                        </tr>
                      ))}

                    {activeCategory === "WORKING_DAYS" &&
                      workingDays.map((item) => (
                        <tr key={item.employeeId} className="hover:bg-[#F8FAFC]">
                          <td className="p-3 font-mono font-bold text-[#122F53]">{item.employeeCode}</td>
                          <td className="p-3">{item.employeeName}</td>
                          <td className="p-3 text-[#64748B]">{item.primaryRole}</td>
                          <td className="p-3 text-center">{item.standardWorkingDays}</td>
                          <td className="p-3 text-center font-bold text-emerald-700">{item.presentDays}</td>
                          <td className="p-3 text-center text-amber-700">{item.approvedLeaveDays}</td>
                          <td className="p-3 text-center text-sky-700">{item.tourDays}</td>
                          <td className="p-3 text-center font-bold text-rose-700">{item.unexcusedAbsenceDays}</td>
                          <td className="p-3 text-right font-bold font-mono text-[#122F53]">{item.attendanceRatePercent}%</td>
                        </tr>
                      ))}

                    {activeCategory === "LEAVE" &&
                      leaveBalances.map((item, idx) => (
                        <tr key={`${item.employeeId}-${item.leaveTypeCode}-${idx}`} className="hover:bg-[#F8FAFC]">
                          <td className="p-3 font-mono font-bold text-[#122F53]">{item.employeeCode}</td>
                          <td className="p-3">{item.employeeName}</td>
                          <td className="p-3 font-semibold">{item.leaveTypeName}</td>
                          <td className="p-3 text-right font-mono">{item.openingBalance}</td>
                          <td className="p-3 text-right font-mono text-emerald-700">+{item.creditedDays}</td>
                          <td className="p-3 text-right font-mono text-rose-700">-{item.debitedDays}</td>
                          <td className="p-3 text-right font-mono text-amber-600">{item.pendingDays}</td>
                          <td className="p-3 text-right font-mono font-bold text-[#122F53]">{item.closingBalance}</td>
                        </tr>
                      ))}

                    {activeCategory === "TOURS" &&
                      tours.map((item) => (
                        <tr key={item.tourPlanId} className="hover:bg-[#F8FAFC]">
                          <td className="p-3 font-mono font-bold text-[#122F53]">{item.employeeCode}</td>
                          <td className="p-3">{item.employeeName}</td>
                          <td className="p-3">{item.destination}</td>
                          <td className="p-3 font-mono text-[#64748B]">{item.startDate} &rarr; {item.endDate}</td>
                          <td className="p-3 text-center">{item.totalDays}</td>
                          <td className="p-3 font-semibold">{item.planStatus}</td>
                          <td className="p-3">{item.hasReport ? "✅ Submitted" : "Pending"}</td>
                          <td className="p-3 text-right font-mono">{item.totalExpensesClaimed !== null ? `₹${item.totalExpensesClaimed}` : "—"}</td>
                        </tr>
                      ))}

                    {activeCategory === "TRAINING" &&
                      trainings.map((item) => (
                        <tr key={`${item.trainingId}-${item.employeeId}`} className="hover:bg-[#F8FAFC]">
                          <td className="p-3 font-mono font-bold text-[#122F53]">{item.employeeCode}</td>
                          <td className="p-3">{item.employeeName}</td>
                          <td className="p-3 font-semibold">{item.trainingTitle}</td>
                          <td className="p-3 text-[#64748B]">{item.category}</td>
                          <td className="p-3 font-mono text-[#64748B]">{item.startDate}</td>
                          <td className="p-3">{item.nominationStatus}</td>
                          <td className="p-3">{item.participationStatus || "Pending"}</td>
                          <td className="p-3">{item.completionGrade || "—"}</td>
                        </tr>
                      ))}

                    {activeCategory === "PERFORMANCE" &&
                      performances.map((item) => (
                        <tr key={item.kraId} className="hover:bg-[#F8FAFC]">
                          <td className="p-3 font-mono font-bold text-[#122F53]">{item.employeeCode}</td>
                          <td className="p-3">{item.employeeName}</td>
                          <td className="p-3 text-[#64748B]">{item.periodName}</td>
                          <td className="p-3 font-semibold">{item.kraTitle}</td>
                          <td className="p-3">{item.weightage}%</td>
                          <td className="p-3 text-[#64748B]">{item.targetMetric}</td>
                          <td className="p-3">{item.employeeSelfAssessment || "Pending"}</td>
                          <td className="p-3 font-semibold">{item.reviewStatus || "DRAFT"}</td>
                        </tr>
                      ))}

                    {totalCount === 0 && (
                      <tr>
                        <td colSpan={10} className="p-12 text-center text-[#64748B]">
                          No records found matching the current parameters.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              )}
            </CardContent>

            {/* Pagination Controls Footer */}
            <div className="py-3 px-4 border-t border-[#E2E8F0] flex items-center justify-between text-xs">
              <div className="text-[#64748B]">
                Showing {totalCount === 0 ? 0 : (page - 1) * pageSize + 1} to{" "}
                {Math.min(page * pageSize, totalCount)} of {totalCount} records
              </div>

              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={page <= 1}
                  className="gap-1 text-xs"
                >
                  <ChevronLeft className="w-3.5 h-3.5" /> Previous
                </Button>
                <span className="font-semibold px-2">
                  {page} / {totalPages}
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  disabled={page >= totalPages}
                  className="gap-1 text-xs"
                >
                  Next <ChevronRight className="w-3.5 h-3.5" />
                </Button>
              </div>
            </div>
          </Card>
        </div>
      </AppShell>
    </ProtectedRoute>
  );
}

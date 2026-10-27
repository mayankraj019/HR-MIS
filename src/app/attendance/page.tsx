"use client";

import React, { useState, useEffect, useCallback } from "react";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { AppShell } from "@/components/layout/AppShell";
import { useAuth } from "@/context/AuthContext";
import { useSync } from "@/context/SyncContext";
import { AttendanceService } from "@/lib/services/attendanceService";
import { AttendancePunchCard } from "@/components/attendance/AttendancePunchCard";
import { AttendanceHistoryTable } from "@/components/attendance/AttendanceHistoryTable";
import { AttendanceSummaryCards } from "@/components/attendance/AttendanceSummaryCards";
import { RegularisationModal } from "@/components/attendance/RegularisationModal";
import { RegularisationApprovalList } from "@/components/attendance/RegularisationApprovalList";
import { OfflineSyncQueueModal } from "@/components/attendance/OfflineSyncQueueModal";
import {
  TodayAttendanceSummary,
  AttendanceRecordRow,
  MonthlyAttendanceMetrics,
  HydratedRegularisation,
  WorkLocationType,
} from "@/types/attendance";
import { GPSCoordinate } from "@/types/ui";
import {
  MapPin,
  Calendar,
  Clock,
  ShieldCheck,
  FileEdit,
  BarChart3,
  CheckCircle2,
  AlertTriangle,
  CloudOff,
  RefreshCw,
} from "lucide-react";
import { cn } from "@/lib/utils";

type AttendanceTab = "PUNCH" | "HISTORY" | "REGULARISATIONS" | "ANALYTICS";

export default function AttendancePage() {
  const { user, employee } = useAuth();
  const { syncStatus, pendingCount } = useSync();

  const [activeTab, setActiveTab] = useState<AttendanceTab>("PUNCH");
  const [summary, setSummary] = useState<TodayAttendanceSummary>({
    state: "IDLE",
    record: null,
    checkInTimeFormatted: null,
    checkOutTimeFormatted: null,
    totalHours: null,
    workLocationType: "OFFICE",
    isWithinGeofence: false,
    nearestOfficeName: null,
    canCheckIn: true,
    canCheckOut: false,
    canRegularise: true,
  });

  const [historyRecords, setHistoryRecords] = useState<AttendanceRecordRow[]>([]);
  const [metrics, setMetrics] = useState<MonthlyAttendanceMetrics | null>(null);
  const [regularisationRequests, setRegularisationRequests] = useState<HydratedRegularisation[]>([]);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);
  const [isRegularisationModalOpen, setIsRegularisationModalOpen] = useState(false);
  const [isQueueModalOpen, setIsQueueModalOpen] = useState(false);
  const [regularisationTargetDate, setRegularisationTargetDate] = useState<string | undefined>(undefined);
  const [actionAlert, setActionAlert] = useState<{ type: "success" | "warning"; message: string } | null>(null);

  const isManager = Boolean(
    employee &&
      ["BLOCK_MANAGER", "DISTRICT_MANAGER", "PROGRAMME_MANAGER", "STATE_MANAGER", "SUPER_ADMIN"].includes(
        employee.primary_role
      )
  );

  // Load today's attendance summary
  const loadTodaySummary = useCallback(async () => {
    if (!employee) return;
    try {
      const data = await AttendanceService.getTodayAttendance(employee.id);
      setSummary(data);
    } catch {
      // Ignore
    }
  }, [employee]);

  // Load attendance history
  const loadHistory = useCallback(async () => {
    if (!employee) return;
    setIsLoadingHistory(true);
    try {
      const records = await AttendanceService.getAttendanceHistory({
        employeeId: employee.id,
      });
      setHistoryRecords(records);
    } catch {
      setHistoryRecords([]);
    } finally {
      setIsLoadingHistory(false);
    }
  }, [employee]);

  // Load monthly metrics
  const loadMetrics = useCallback(async () => {
    if (!employee) return;
    try {
      const now = new Date();
      const m = await AttendanceService.getMonthlyMetrics(employee.id, now.getMonth() + 1, now.getFullYear());
      setMetrics(m);
    } catch {
      // Ignore
    }
  }, [employee]);

  // Load regularisation requests
  const loadRegularisations = useCallback(async () => {
    if (!employee) return;
    try {
      const requests = await AttendanceService.getRegularisationRequests({
        employeeId: employee.id,
        isManagerView: isManager,
      });
      setRegularisationRequests(requests);
    } catch {
      setRegularisationRequests([]);
    }
  }, [employee, isManager]);

  // Initial load
  useEffect(() => {
    if (employee) {
      loadTodaySummary();
      loadHistory();
      loadMetrics();
      loadRegularisations();
    }
  }, [employee, loadTodaySummary, loadHistory, loadMetrics, loadRegularisations]);

  // Handle Morning Check-In
  const handleCheckIn = async (payload: {
    workLocationType: WorkLocationType;
    coord: GPSCoordinate;
    isWithinGeofence: boolean;
    distanceMeters?: number;
  }) => {
    if (!employee || !user) return;

    // Strict validation: never fabricate or allow punch without captured location
    const capturedLocation = payload.coord;
    if (!capturedLocation) {
      setActionAlert({
        type: "warning",
        message: "Real GPS coordinates are required before recording attendance.",
      });
      return;
    }

    setIsSubmitting(true);
    setActionAlert(null);

    try {
      const result = await AttendanceService.recordCheckIn(
        {
          employeeId: employee.id,
          attendanceDate: new Date().toISOString().split("T")[0],
          workLocationType: payload.workLocationType,
          latitude: capturedLocation.latitude,
          longitude: capturedLocation.longitude,
          // accuracy_radius_meters: capturedLocation.accuracyMeters
          accuracyRadiusMeters: capturedLocation.accuracyMeters,
          isWithinGeofence: payload.isWithinGeofence,
          distanceFromOfficeMeters: payload.distanceMeters,
        },
        user.id
      );

      await loadTodaySummary();
      await loadHistory();
      await loadMetrics();

      if (result.isQueuedOffline) {
        setActionAlert({
          type: "warning",
          message:
            "Morning Check-In captured offline. Record safely queued in local device storage and will automatically synchronize when connectivity returns.",
        });
      } else {
        setActionAlert({
          type: "success",
          message: `Morning Check-In successfully recorded at ${new Date().toLocaleTimeString([], {
            hour: "2-digit",
            minute: "2-digit",
          })}.`,
        });
      }
    } catch (err: unknown) {
      setActionAlert({
        type: "warning",
        message: err instanceof Error ? err.message : "Failed to record check-in.",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  // Handle Evening Check-Out
  const handleCheckOut = async (coord: GPSCoordinate) => {
    if (!employee || !user) return;
    setIsSubmitting(true);
    setActionAlert(null);

    try {
      const result = await AttendanceService.recordCheckOut(
        {
          employeeId: employee.id,
          attendanceDate: new Date().toISOString().split("T")[0],
          latitude: coord.latitude,
          longitude: coord.longitude,
          accuracyRadiusMeters: coord.accuracyMeters,
        },
        user.id
      );

      await loadTodaySummary();
      await loadHistory();
      await loadMetrics();

      if (result.isQueuedOffline) {
        setActionAlert({
          type: "warning",
          message:
            "Evening Check-Out captured offline. Record safely queued in local device storage and will sync when online.",
        });
      } else {
        setActionAlert({
          type: "success",
          message: `Evening Check-Out recorded at ${new Date(result.checkOutTime).toLocaleTimeString([], {
            hour: "2-digit",
            minute: "2-digit",
          })}. Work day session complete!`,
        });
      }
    } catch (err: unknown) {
      setActionAlert({
        type: "warning",
        message: err instanceof Error ? err.message : "Failed to record check-out.",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const isOffline = syncStatus === "OFFLINE";

  return (
    <ProtectedRoute
      allowedRoles={[
        "EMPLOYEE",
        "BLOCK_MANAGER",
        "DISTRICT_MANAGER",
        "PROGRAMME_MANAGER",
        "STATE_MANAGER",
        "SUPER_ADMIN",
        "MIS_MANAGER",
      ]}
    >
      <AppShell pageTitle="Attendance & Geofencing">
        <div className="space-y-6 max-w-5xl mx-auto">
          {/* Top Bar with Offline & Queue Trigger */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white border border-[#CBD5E1] rounded-2xl p-4 shadow-sm">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#122F53] to-[#1E40AF] text-white flex items-center justify-center shrink-0 shadow-sm">
                <MapPin className="w-5 h-5 text-white" />
              </div>
              <div>
                <h1 className="text-base font-bold text-[#122F53]">Attendance Management</h1>
                <p className="text-xs text-[#64748B]">
                  GPS Geofencing &middot; Offline Persistence &middot; Regularisations
                </p>
              </div>
            </div>

            {/* Offline / Sync Status Pill */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setIsQueueModalOpen(true)}
                className={cn(
                  "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all",
                  isOffline
                    ? "bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100"
                    : pendingCount > 0
                    ? "bg-blue-50 text-blue-800 border-blue-200 hover:bg-blue-100"
                    : "bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100"
                )}
              >
                {isOffline ? (
                  <>
                    <CloudOff className="w-3.5 h-3.5" />
                    <span>Offline Mode</span>
                  </>
                ) : pendingCount > 0 ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin text-blue-600" />
                    <span>{pendingCount} Pending Sync</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                    <span>All Synced</span>
                  </>
                )}
                <span className="text-[10px] text-slate-500 underline ml-0.5">Inspect</span>
              </button>
            </div>
          </div>

          {/* Action Alert Banner */}
          {actionAlert && (
            <div
              className={cn(
                "p-4 rounded-xl text-xs flex items-start gap-2.5 border",
                actionAlert.type === "success"
                  ? "bg-[#F0FDF4] border-[#BBF7D0] text-[#166534]"
                  : "bg-[#FFFBEB] border-[#FDE68A] text-[#92400E]"
              )}
            >
              {actionAlert.type === "success" ? (
                <CheckCircle2 className="w-4 h-4 text-[#15803D] mt-0.5 shrink-0" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-[#B45309] mt-0.5 shrink-0" />
              )}
              <div className="leading-relaxed">{actionAlert.message}</div>
            </div>
          )}

          {/* Module Navigation Tabs */}
          <div className="flex items-center gap-1 border-b border-[#CBD5E1] overflow-x-auto pb-px">
            <button
              type="button"
              onClick={() => setActiveTab("PUNCH")}
              className={cn(
                "px-4 py-2.5 text-xs font-bold border-b-2 whitespace-nowrap transition-all flex items-center gap-2",
                activeTab === "PUNCH"
                  ? "border-[#1D4ED8] text-[#1D4ED8] bg-blue-50/50"
                  : "border-transparent text-[#64748B] hover:text-[#122F53] hover:border-slate-300"
              )}
            >
              <Clock className="w-4 h-4" />
              Daily Punch
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("HISTORY")}
              className={cn(
                "px-4 py-2.5 text-xs font-bold border-b-2 whitespace-nowrap transition-all flex items-center gap-2",
                activeTab === "HISTORY"
                  ? "border-[#1D4ED8] text-[#1D4ED8] bg-blue-50/50"
                  : "border-transparent text-[#64748B] hover:text-[#122F53] hover:border-slate-300"
              )}
            >
              <Calendar className="w-4 h-4" />
              Attendance History ({historyRecords.length})
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("REGULARISATIONS")}
              className={cn(
                "px-4 py-2.5 text-xs font-bold border-b-2 whitespace-nowrap transition-all flex items-center gap-2",
                activeTab === "REGULARISATIONS"
                  ? "border-[#1D4ED8] text-[#1D4ED8] bg-blue-50/50"
                  : "border-transparent text-[#64748B] hover:text-[#122F53] hover:border-slate-300"
              )}
            >
              <FileEdit className="w-4 h-4" />
              Regularisations
              {regularisationRequests.filter((r) => r.approval_status === "SUBMITTED").length > 0 && (
                <span className="text-[10px] bg-blue-600 text-white px-1.5 py-0.2 rounded-full">
                  {regularisationRequests.filter((r) => r.approval_status === "SUBMITTED").length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("ANALYTICS")}
              className={cn(
                "px-4 py-2.5 text-xs font-bold border-b-2 whitespace-nowrap transition-all flex items-center gap-2",
                activeTab === "ANALYTICS"
                  ? "border-[#1D4ED8] text-[#1D4ED8] bg-blue-50/50"
                  : "border-transparent text-[#64748B] hover:text-[#122F53] hover:border-slate-300"
              )}
            >
              <BarChart3 className="w-4 h-4" />
              Monthly Analytics
            </button>
          </div>

          {/* TAB 1: DAILY PUNCH */}
          {activeTab === "PUNCH" && (
            <div className="space-y-6">
              <AttendancePunchCard
                employeeName={employee?.full_name || ""}
                employeeCode={employee?.employee_code || ""}
                summary={summary}
                isOffline={isOffline}
                isSubmitting={isSubmitting}
                onCheckIn={handleCheckIn}
                onCheckOut={handleCheckOut}
                onRequestRegularisation={() => {
                  setRegularisationTargetDate(undefined);
                  setIsRegularisationModalOpen(true);
                }}
              />

              {/* Monthly Overview Quick Widget */}
              {metrics && <AttendanceSummaryCards metrics={metrics} />}
            </div>
          )}

          {/* TAB 2: ATTENDANCE HISTORY */}
          {activeTab === "HISTORY" && (
            <div className="space-y-4">
              <AttendanceHistoryTable
                records={historyRecords}
                isLoading={isLoadingHistory}
                onRefresh={loadHistory}
                onRequestRegularisationForDate={(dateStr) => {
                  setRegularisationTargetDate(dateStr);
                  setIsRegularisationModalOpen(true);
                }}
              />
            </div>
          )}

          {/* TAB 3: REGULARISATIONS */}
          {activeTab === "REGULARISATIONS" && (
            <div className="space-y-4">
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => {
                    setRegularisationTargetDate(undefined);
                    setIsRegularisationModalOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 bg-[#1D4ED8] hover:bg-[#1E40AF] text-white rounded-xl text-xs font-semibold transition-all shadow-sm"
                >
                  <FileEdit className="w-3.5 h-3.5" />
                  Request Regularisation
                </button>
              </div>

              <RegularisationApprovalList
                requests={regularisationRequests}
                isManager={isManager}
                isLoading={false}
                onRefresh={() => {
                  loadRegularisations();
                  loadHistory();
                  loadTodaySummary();
                }}
              />
            </div>
          )}

          {/* TAB 4: MONTHLY ANALYTICS */}
          {activeTab === "ANALYTICS" && (
            <div className="space-y-6">
              {metrics ? (
                <>
                  <AttendanceSummaryCards metrics={metrics} />

                  <div className="p-4 bg-white border border-[#CBD5E1] rounded-2xl shadow-sm text-xs space-y-2">
                    <h4 className="font-bold text-[#122F53] flex items-center gap-1.5">
                      <ShieldCheck className="w-4 h-4 text-[#1D4ED8]" />
                      Attendance Policy & Compliance Rules (FR-006, DEC-01, DEC-02, DEC-03)
                    </h4>
                    <ul className="list-disc list-inside text-[#64748B] space-y-1">
                      <li>
                        <strong>Office Geofence:</strong> Office attendance requires verification within 100 meters of a
                        registered BAIF Gujarat office.
                      </li>
                      <li>
                        <strong>Field Duty Tracking:</strong> Staff on village and cluster duty capture advisory GPS
                        coordinates with hardware accuracy metrics.
                      </li>
                      <li>
                        <strong>Punctuality & Grace Period:</strong> Punctual punch is prior to 09:30 AM. A 15-minute
                        grace period (up to 09:45 AM) is permitted. Punches between 09:46 AM and 01:30 PM are flagged as
                        LATE. Punches after 01:30 PM are marked HALF_DAY.
                      </li>
                      <li>
                        <strong>Separation of Duties:</strong> Attendance corrections and regularisations must be
                        approved by your direct reporting manager. Self-approval is strictly forbidden.
                      </li>
                    </ul>
                  </div>
                </>
              ) : (
                <div className="text-center py-10 text-xs text-[#64748B]">Loading analytics...</div>
              )}
            </div>
          )}
        </div>

        {/* Regularisation Modal */}
        <RegularisationModal
          isOpen={isRegularisationModalOpen}
          onClose={() => setIsRegularisationModalOpen(false)}
          prefilledDate={regularisationTargetDate}
          onSubmitted={() => {
            loadRegularisations();
            loadTodaySummary();
          }}
        />

        {/* Offline Queue Modal */}
        <OfflineSyncQueueModal
          isOpen={isQueueModalOpen}
          onClose={() => setIsQueueModalOpen(false)}
        />
      </AppShell>
    </ProtectedRoute>
  );
}

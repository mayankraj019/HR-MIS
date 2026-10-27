"use client";

import React, { useState } from "react";
import { AttendanceRecordRow } from "@/types/attendance";
import { AttendanceService } from "@/lib/services/attendanceService";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Button } from "@/components/ui/Button";
import {
  Download,
  Filter,
  CheckCircle2,
  Info,
  FileEdit,
  RefreshCw,
  Calendar,
  Building2,
  Briefcase,
  AlertTriangle,
} from "lucide-react";

interface AttendanceHistoryTableProps {
  records: AttendanceRecordRow[];
  isLoading: boolean;
  onRefresh: () => void;
  onRequestRegularisationForDate?: (dateStr: string) => void;
}

export function AttendanceHistoryTable({
  records,
  isLoading,
  onRefresh,
  onRequestRegularisationForDate,
}: AttendanceHistoryTableProps) {
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [modeFilter, setModeFilter] = useState<string>("ALL");
  const [expandedNotesId, setExpandedNotesId] = useState<string | null>(null);

  // Filter records
  const filteredRecords = records.filter((rec) => {
    if (statusFilter !== "ALL" && rec.status !== statusFilter) return false;
    if (modeFilter !== "ALL" && rec.work_location_type !== modeFilter) return false;
    return true;
  });

  const handleExportCsv = () => {
    if (filteredRecords.length === 0) return;
    const csvContent = AttendanceService.exportToCSV(filteredRecords);
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", `attendance_export_${new Date().toISOString().split("T")[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const formatTime = (isoString: string | null) => {
    if (!isoString) return "--:--";
    try {
      return new Date(isoString).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    } catch {
      return "--:--";
    }
  };

  const formatDate = (dateStr: string) => {
    try {
      const d = new Date(dateStr + "T00:00:00");
      return d.toLocaleDateString("en-IN", {
        weekday: "short",
        day: "2-digit",
        month: "short",
        year: "numeric",
      });
    } catch {
      return dateStr;
    }
  };

  return (
    <div className="bg-white border border-[#CBD5E1] rounded-2xl shadow-sm overflow-hidden">
      {/* Table Toolbar & Filters */}
      <div className="p-4 border-b border-[#E2E8F0] bg-[#F8FAFC] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {/* Status Filter */}
          <div className="flex items-center gap-1.5 text-xs text-[#64748B]">
            <Filter className="w-3.5 h-3.5" />
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="text-xs bg-white border border-[#CBD5E1] rounded-lg px-2.5 py-1.5 text-[#122F53] focus:outline-none focus:ring-1 focus:ring-[#1D4ED8]"
            >
              <option value="ALL">All Statuses</option>
              <option value="PRESENT">Present</option>
              <option value="LATE">Late Marks</option>
              <option value="HALF_DAY">Half Day</option>
              <option value="ABSENT">Absent</option>
            </select>
          </div>

          {/* Mode Filter */}
          <select
            value={modeFilter}
            onChange={(e) => setModeFilter(e.target.value)}
            className="text-xs bg-white border border-[#CBD5E1] rounded-lg px-2.5 py-1.5 text-[#122F53] focus:outline-none focus:ring-1 focus:ring-[#1D4ED8]"
          >
            <option value="ALL">All Modes (Office & Field)</option>
            <option value="OFFICE">Office Attendance</option>
            <option value="FIELD">Field Duty</option>
          </select>
        </div>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onRefresh}
            isLoading={isLoading}
            className="text-xs h-8 border-[#CBD5E1] text-[#122F53] hover:bg-white"
            title="Refresh Attendance History"
          >
            <RefreshCw className="w-3.5 h-3.5 mr-1 text-[#64748B]" />
            Refresh
          </Button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleExportCsv}
            disabled={filteredRecords.length === 0}
            className="text-xs h-8 border-[#CBD5E1] text-[#122F53] hover:bg-white"
          >
            <Download className="w-3.5 h-3.5 mr-1 text-[#1D4ED8]" />
            Export CSV
          </Button>
        </div>
      </div>

      {/* Table View */}
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs text-[#122F53]">
          <thead className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[11px] font-bold text-[#64748B] uppercase tracking-wider">
            <tr>
              <th className="py-3 px-4">Date</th>
              <th className="py-3 px-3">Mode</th>
              <th className="py-3 px-3">Check-In</th>
              <th className="py-3 px-3">Check-Out</th>
              <th className="py-3 px-3">Total Hours</th>
              <th className="py-3 px-3">Geofence / Location Status</th>
              <th className="py-3 px-3">Status</th>
              <th className="py-3 px-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E2E8F0]">
            {isLoading ? (
              <tr>
                <td colSpan={8} className="text-center py-10 text-xs text-[#64748B]">
                  Loading attendance records...
                </td>
              </tr>
            ) : filteredRecords.length === 0 ? (
              <tr>
                <td colSpan={8} className="text-center py-12">
                  <div className="flex flex-col items-center justify-center text-[#64748B]">
                    <Calendar className="w-8 h-8 text-[#CBD5E1] mb-2" />
                    <span className="font-semibold text-xs text-[#122F53]">No attendance records found</span>
                    <span className="text-[11px] mt-0.5">Records for this period will appear here once punched.</span>
                  </div>
                </td>
              </tr>
            ) : (
              filteredRecords.map((rec) => (
                <React.Fragment key={rec.id}>
                  <tr className="hover:bg-slate-50/70 transition-colors">
                    {/* Date */}
                    <td className="py-3 px-4 font-semibold text-[#122F53] whitespace-nowrap">
                      {formatDate(rec.attendance_date)}
                    </td>

                    {/* Mode */}
                    <td className="py-3 px-3 whitespace-nowrap">
                      {rec.work_location_type === "OFFICE" ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#1D4ED8] bg-blue-50 border border-blue-200 px-2 py-0.5 rounded-full">
                          <Building2 className="w-3 h-3" /> Office
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#15803D] bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                          <Briefcase className="w-3 h-3" /> Field
                        </span>
                      )}
                    </td>

                    {/* Check In */}
                    <td className="py-3 px-3 font-mono font-medium whitespace-nowrap">
                      {formatTime(rec.check_in_time)}
                    </td>

                    {/* Check Out */}
                    <td className="py-3 px-3 font-mono whitespace-nowrap text-[#64748B]">
                      {formatTime(rec.check_out_time)}
                    </td>

                    {/* Total Hours */}
                    <td className="py-3 px-3 whitespace-nowrap">
                      {rec.total_hours ? (
                        <span className="font-mono font-bold text-[#122F53]">
                          {rec.total_hours} <span className="text-[10px] font-normal text-[#64748B]">hrs</span>
                        </span>
                      ) : (
                        <span className="text-[11px] text-[#94A3B8]">In progress</span>
                      )}
                    </td>

                    {/* Geofence / Location Status */}
                    <td className="py-3 px-3 whitespace-nowrap">
                      {rec.work_location_type === "OFFICE" ? (
                        rec.is_within_geofence ? (
                          <span className="inline-flex items-center gap-1 text-[10px] font-medium text-[#15803D] bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                            <CheckCircle2 className="w-3 h-3 text-[#15803D]" /> Geofence Verified
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[10px] font-medium text-[#B45309] bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full">
                            <AlertTriangle className="w-3 h-3 text-[#B45309]" /> Out of Geofence
                          </span>
                        )
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[10px] font-medium text-[#0284C7] bg-sky-50 border border-sky-200 px-2 py-0.5 rounded-full">
                          <CheckCircle2 className="w-3 h-3 text-[#0284C7]" /> GNSS Lock (±{Math.round(rec.accuracy_radius_meters)}m)
                        </span>
                      )}
                    </td>

                    {/* Status */}
                    <td className="py-3 px-3 whitespace-nowrap">
                      <div className="flex items-center gap-1.5">
                        <StatusBadge
                          status={rec.status === "PRESENT" ? "PRESENT" : rec.status === "LATE" ? "LATE" : "ABSENT"}
                        />
                        {rec.is_regularised && (
                          <span className="text-[9px] font-bold text-[#7C3AED] bg-purple-50 border border-purple-200 px-1.5 py-0.2 rounded">
                            REG
                          </span>
                        )}
                      </div>
                    </td>

                    {/* Actions */}
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        {rec.verification_notes && (
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedNotesId(expandedNotesId === rec.id ? null : rec.id)
                            }
                            title="View verification telemetry notes"
                            className="text-[#64748B] hover:text-[#1D4ED8] p-1"
                          >
                            <Info className="w-3.5 h-3.5" />
                          </button>
                        )}

                        {!rec.is_regularised && (!rec.check_out_time || rec.status === "LATE") && onRequestRegularisationForDate && (
                          <button
                            type="button"
                            onClick={() => onRequestRegularisationForDate(rec.attendance_date)}
                            title="Submit regularisation for this punch"
                            className="text-xs text-[#1D4ED8] hover:text-[#1E40AF] font-medium inline-flex items-center gap-0.5"
                          >
                            <FileEdit className="w-3 h-3" />
                            Regularise
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>

                  {/* Expanded Telemetry Notes Row */}
                  {expandedNotesId === rec.id && rec.verification_notes && (
                    <tr className="bg-slate-50/50">
                      <td colSpan={8} className="px-4 py-2 text-[11px] text-[#64748B] border-t border-slate-100">
                        <div className="flex items-start gap-2">
                          <strong className="text-[#122F53] shrink-0">Telemetry Notes:</strong>
                          <span>{rec.verification_notes}</span>
                        </div>
                      </td>
                    </tr>
                  )}
                </React.Fragment>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

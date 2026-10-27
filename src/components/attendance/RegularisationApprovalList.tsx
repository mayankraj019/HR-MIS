"use client";

import React, { useState } from "react";
import { HydratedRegularisation } from "@/types/attendance";
import { AttendanceService } from "@/lib/services/attendanceService";
import { useAuth } from "@/context/AuthContext";
import { Button } from "@/components/ui/Button";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Modal } from "@/components/ui/Modal";
import {
  ShieldCheck,
  CheckCircle2,
  XCircle,
  Building2,
  Briefcase,
  AlertTriangle,
  User,
} from "lucide-react";
import { cn } from "@/lib/utils";

interface RegularisationApprovalListProps {
  requests: HydratedRegularisation[];
  isManager: boolean;
  isLoading: boolean;
  onRefresh: () => void;
}

export function RegularisationApprovalList({
  requests,
  isManager,
  isLoading,
  onRefresh,
}: RegularisationApprovalListProps) {
  const { employee } = useAuth();

  const [activeTab, setActiveTab] = useState<"PENDING" | "HISTORY">("PENDING");
  const [rejectModalTarget, setRejectModalTarget] = useState<HydratedRegularisation | null>(null);
  const [rejectionReason, setRejectionReason] = useState<string>("");
  const [isProcessingId, setIsProcessingId] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<{ type: "success" | "error"; message: string } | null>(null);

  // Filter requests by tab
  const displayedRequests = requests.filter((r) => {
    if (activeTab === "PENDING") {
      return r.approval_status === "SUBMITTED";
    } else {
      return r.approval_status !== "SUBMITTED";
    }
  });

  const handleApprove = async (req: HydratedRegularisation) => {
    if (!employee) return;
    setIsProcessingId(req.id);
    setActionNotice(null);

    try {
      await AttendanceService.reviewRegularisation({
        id: req.id,
        action: "APPROVE",
        managerEmployeeId: employee.id,
      });

      setActionNotice({
        type: "success",
        message: `Regularisation request for ${req.employeeName || "employee"} approved successfully. Attendance records updated.`,
      });
      onRefresh();
    } catch (err: unknown) {
      setActionNotice({
        type: "error",
        message: err instanceof Error ? err.message : "Failed to approve regularisation.",
      });
    } finally {
      setIsProcessingId(null);
    }
  };

  const handleRejectConfirm = async () => {
    if (!employee || !rejectModalTarget) return;

    if (!rejectionReason || rejectionReason.trim().length < 5) {
      setActionNotice({
        type: "error",
        message: "Mandatory rejection remarks are required (at least 5 characters).",
      });
      return;
    }

    setIsProcessingId(rejectModalTarget.id);
    setActionNotice(null);

    try {
      await AttendanceService.reviewRegularisation({
        id: rejectModalTarget.id,
        action: "REJECT",
        managerEmployeeId: employee.id,
        rejectionReason: rejectionReason.trim(),
      });

      setActionNotice({
        type: "success",
        message: `Regularisation request rejected.`,
      });
      setRejectModalTarget(null);
      setRejectionReason("");
      onRefresh();
    } catch (err: unknown) {
      setActionNotice({
        type: "error",
        message: err instanceof Error ? err.message : "Failed to reject regularisation.",
      });
    } finally {
      setIsProcessingId(null);
    }
  };

  const formatDateTime = (isoString: string | null) => {
    if (!isoString) return "--:--";
    try {
      return new Date(isoString).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    } catch {
      return "--:--";
    }
  };

  return (
    <div className="bg-white border border-[#CBD5E1] rounded-2xl shadow-sm overflow-hidden">
      {/* Header & Tabs */}
      <div className="p-4 border-b border-[#E2E8F0] bg-[#F8FAFC] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-xs font-bold text-[#122F53] uppercase tracking-wider flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-[#1D4ED8]" />
            {isManager ? "Subordinate Attendance Regularisations" : "My Regularisation Requests"}
          </h3>
          <p className="text-[11px] text-[#64748B] mt-0.5">
            {isManager
              ? "Review and approve attendance corrections submitted by direct reporting subordinates."
              : "Track the status of your submitted regularisation and correction requests."}
          </p>
        </div>

        {/* Tab Switcher */}
        <div className="flex items-center bg-slate-200/70 p-1 rounded-xl">
          <button
            type="button"
            onClick={() => setActiveTab("PENDING")}
            className={cn(
              "px-3 py-1 rounded-lg text-xs font-semibold transition-all",
              activeTab === "PENDING"
                ? "bg-white text-[#122F53] shadow-sm"
                : "text-[#64748B] hover:text-[#122F53]"
            )}
          >
            Pending ({requests.filter((r) => r.approval_status === "SUBMITTED").length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("HISTORY")}
            className={cn(
              "px-3 py-1 rounded-lg text-xs font-semibold transition-all",
              activeTab === "HISTORY"
                ? "bg-white text-[#122F53] shadow-sm"
                : "text-[#64748B] hover:text-[#122F53]"
            )}
          >
            History ({requests.filter((r) => r.approval_status !== "SUBMITTED").length})
          </button>
        </div>
      </div>

      {actionNotice && (
        <div
          className={cn(
            "m-4 p-3 rounded-xl text-xs flex items-start gap-2 border",
            actionNotice.type === "success"
              ? "bg-[#F0FDF4] border-[#BBF7D0] text-[#166534]"
              : "bg-[#FEF2F2] border-[#FECACA] text-[#B91C1C]"
          )}
        >
          {actionNotice.type === "success" ? (
            <CheckCircle2 className="w-4 h-4 text-[#15803D] shrink-0 mt-0.5" />
          ) : (
            <AlertTriangle className="w-4 h-4 text-[#B91C1C] shrink-0 mt-0.5" />
          )}
          <span>{actionNotice.message}</span>
        </div>
      )}

      {/* List Content */}
      <div className="divide-y divide-[#E2E8F0]">
        {isLoading ? (
          <div className="py-12 text-center text-xs text-[#64748B]">Loading requests...</div>
        ) : displayedRequests.length === 0 ? (
          <div className="py-12 text-center">
            <CheckCircle2 className="w-8 h-8 text-[#94A3B8] mx-auto mb-2 opacity-50" />
            <div className="text-xs font-bold text-[#122F53]">No requests in this queue</div>
            <div className="text-[11px] text-[#64748B] mt-0.5">
              {activeTab === "PENDING"
                ? "All pending regularisations have been reviewed."
                : "No past regularisation history found."}
            </div>
          </div>
        ) : (
          displayedRequests.map((req) => (
            <div key={req.id} className="p-4 hover:bg-slate-50/70 transition-colors">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    {req.employeeName && (
                      <span className="text-xs font-bold text-[#122F53] flex items-center gap-1">
                        <User className="w-3.5 h-3.5 text-[#1D4ED8]" />
                        {req.employeeName} ({req.employeeCode})
                      </span>
                    )}

                    <span className="text-[10px] font-mono text-[#64748B] bg-slate-100 px-2 py-0.5 rounded">
                      Date: {req.attendance_date}
                    </span>

                    {req.work_location_type === "OFFICE" ? (
                      <span className="text-[10px] font-medium text-[#1D4ED8] bg-blue-50 border border-blue-200 px-2 py-0.5 rounded-full inline-flex items-center gap-1">
                        <Building2 className="w-3 h-3" /> Office
                      </span>
                    ) : (
                      <span className="text-[10px] font-medium text-[#15803D] bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full inline-flex items-center gap-1">
                        <Briefcase className="w-3 h-3" /> Field
                      </span>
                    )}
                  </div>

                  {req.designation && (
                    <div className="text-[11px] text-[#64748B]">
                      {req.designation} {req.department ? `• ${req.department}` : ""}
                    </div>
                  )}

                  {/* Requested Times */}
                  <div className="text-xs text-[#122F53] font-medium pt-1">
                    Requested Punch:{" "}
                    <span className="font-mono text-[#1D4ED8]">{formatDateTime(req.requested_check_in)}</span>{" "}
                    to{" "}
                    <span className="font-mono text-[#1D4ED8]">{formatDateTime(req.requested_check_out)}</span>
                  </div>

                  {/* Justification */}
                  <div className="text-xs text-[#475569] bg-[#F8FAFC] border border-[#E2E8F0] p-2.5 rounded-lg mt-2">
                    <strong className="text-[#122F53] block text-[11px] mb-0.5">Reason:</strong>
                    {req.reason}
                  </div>

                  {/* Rejection Note if rejected */}
                  {req.rejection_reason && (
                    <div className="text-xs text-[#B91C1C] bg-red-50 border border-red-200 p-2.5 rounded-lg mt-2">
                      <strong className="block text-[11px] mb-0.5">Rejection Remarks:</strong>
                      {req.rejection_reason}
                    </div>
                  )}
                </div>

                {/* Status and Action Buttons */}
                <div className="shrink-0 flex flex-col items-end gap-2">
                  <StatusBadge status={req.approval_status} />

                  {isManager && req.approval_status === "SUBMITTED" && (
                    <div className="flex items-center gap-2 pt-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={isProcessingId === req.id}
                        onClick={() => {
                          setRejectModalTarget(req);
                          setRejectionReason("");
                        }}
                        className="text-xs h-8 border-red-200 text-red-700 hover:bg-red-50 gap-1"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        Reject
                      </Button>

                      <Button
                        type="button"
                        variant="primary"
                        size="sm"
                        disabled={isProcessingId === req.id}
                        isLoading={isProcessingId === req.id}
                        onClick={() => handleApprove(req)}
                        className="text-xs h-8 bg-[#15803D] hover:bg-[#166534] text-white gap-1"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Approve
                      </Button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Rejection Modal with Mandatory Remarks */}
      {rejectModalTarget && (
        <Modal
          isOpen={Boolean(rejectModalTarget)}
          onClose={() => setRejectModalTarget(null)}
          title="Reject Attendance Regularisation"
          description={`Please provide mandatory rejection remarks explaining why ${rejectModalTarget.employeeName}'s request cannot be approved.`}
        >
          <div className="space-y-4">
            <div>
              <label className="text-xs font-semibold text-[#122F53] block mb-1">
                Rejection Remarks (Mandatory, min 5 chars) <span className="text-[#B91C1C]">*</span>
              </label>
              <textarea
                rows={3}
                required
                placeholder="State administrative cause (e.g. 'Absence on this date was unauthorized', 'GPS record shows active location at home residence')..."
                value={rejectionReason}
                onChange={(e) => setRejectionReason(e.target.value)}
                className="w-full text-xs bg-white border border-[#CBD5E1] rounded-xl p-3 text-[#122F53] focus:outline-none focus:ring-1 focus:ring-[#1D4ED8] resize-none"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setRejectModalTarget(null)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="primary"
                size="sm"
                disabled={rejectionReason.trim().length < 5 || isProcessingId === rejectModalTarget.id}
                isLoading={isProcessingId === rejectModalTarget.id}
                onClick={handleRejectConfirm}
                className="bg-[#B91C1C] hover:bg-[#991B1B] text-white"
              >
                Confirm Rejection
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}

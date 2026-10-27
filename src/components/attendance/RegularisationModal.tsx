"use client";

import React, { useState, useEffect } from "react";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { WorkLocationType, SubmitRegularisationPayload } from "@/types/attendance";
import { AttendanceService } from "@/lib/services/attendanceService";
import { useAuth } from "@/context/AuthContext";
import {
  AlertTriangle,
  CheckCircle2,
  Building2,
  Briefcase,
  HelpCircle,
} from "lucide-react";
import { cn } from "@/lib/utils";

interface RegularisationModalProps {
  isOpen: boolean;
  onClose: () => void;
  prefilledDate?: string;
  onSubmitted?: () => void;
}

export function RegularisationModal({
  isOpen,
  onClose,
  prefilledDate,
  onSubmitted,
}: RegularisationModalProps) {
  const { user, employee } = useAuth();

  const [date, setDate] = useState<string>("");
  const [workLocationType, setWorkLocationType] = useState<WorkLocationType>("OFFICE");
  const [checkInTime, setCheckInTime] = useState<string>("09:30");
  const [checkOutTime, setCheckOutTime] = useState<string>("17:30");
  const [reason, setReason] = useState<string>("");
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successNotice, setSuccessNotice] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      const target = prefilledDate || new Date().toISOString().split("T")[0];
      setDate(target);
      setReason("");
      setCheckInTime("09:30");
      setCheckOutTime("17:30");
      setErrorMessage(null);
      setSuccessNotice(null);
    }
  }, [isOpen, prefilledDate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!employee || !user) return;

    if (!reason || reason.trim().length < 10) {
      setErrorMessage("Please provide a comprehensive justification (at least 10 characters).");
      return;
    }

    if (checkInTime && checkOutTime && checkOutTime <= checkInTime) {
      setErrorMessage("Requested check-out time must be after check-in time.");
      return;
    }

    setIsSubmitting(true);
    setErrorMessage(null);

    try {
      const requestedInISO = `${date}T${checkInTime}:00+05:30`;
      const requestedOutISO = `${date}T${checkOutTime}:00+05:30`;

      const payload: SubmitRegularisationPayload = {
        employeeId: employee.id,
        attendanceDate: date,
        workLocationType,
        requestedCheckIn: requestedInISO,
        requestedCheckOut: requestedOutISO,
        reason: reason.trim(),
      };

      const result = await AttendanceService.submitRegularisation(payload, user.id);

      if (result.isQueuedOffline) {
        setSuccessNotice(
          "Request queued locally. It will automatically upload and notify your manager when internet connectivity returns."
        );
      } else {
        setSuccessNotice(
          "Attendance regularisation submitted successfully. Your reporting manager has been notified for review."
        );
      }

      setTimeout(() => {
        onSubmitted?.();
        onClose();
      }, 1500);
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : "Failed to submit regularisation.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Attendance Regularisation Request"
      description="Submit a formal request to correct missing or disputed punches for reporting manager approval."
      maxWidth="lg"
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        {errorMessage && (
          <div className="p-3 bg-[#FEF2F2] border border-[#FECACA] rounded-xl text-xs text-[#B91C1C] flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{errorMessage}</span>
          </div>
        )}

        {successNotice && (
          <div className="p-3 bg-[#F0FDF4] border border-[#BBF7D0] rounded-xl text-xs text-[#15803D] flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{successNotice}</span>
          </div>
        )}

        {/* Date Selection */}
        <div>
          <label className="text-xs font-semibold text-[#122F53] block mb-1">
            Punch Date <span className="text-[#B91C1C]">*</span>
          </label>
          <div className="relative">
            <input
              type="date"
              required
              max={new Date().toISOString().split("T")[0]}
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full text-xs bg-white border border-[#CBD5E1] rounded-xl px-3 py-2 text-[#122F53] focus:outline-none focus:ring-1 focus:ring-[#1D4ED8]"
            />
          </div>
        </div>

        {/* Work Location Mode */}
        <div>
          <label className="text-xs font-semibold text-[#122F53] block mb-1">
            Work Mode on that Date <span className="text-[#B91C1C]">*</span>
          </label>
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setWorkLocationType("OFFICE")}
              className={cn(
                "p-2.5 rounded-xl border text-xs font-semibold flex items-center justify-center gap-2 transition-all",
                workLocationType === "OFFICE"
                  ? "bg-[#EFF6FF] border-[#3B82F6] text-[#1D4ED8]"
                  : "bg-white border-[#E2E8F0] text-[#64748B] hover:border-[#CBD5E1]"
              )}
            >
              <Building2 className="w-3.5 h-3.5" /> Office
            </button>
            <button
              type="button"
              onClick={() => setWorkLocationType("FIELD")}
              className={cn(
                "p-2.5 rounded-xl border text-xs font-semibold flex items-center justify-center gap-2 transition-all",
                workLocationType === "FIELD"
                  ? "bg-[#F0FDF4] border-[#16A34A] text-[#15803D]"
                  : "bg-white border-[#E2E8F0] text-[#64748B] hover:border-[#CBD5E1]"
              )}
            >
              <Briefcase className="w-3.5 h-3.5" /> Field Duty
            </button>
          </div>
        </div>

        {/* Timings */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="text-xs font-semibold text-[#122F53] block mb-1">
              Requested Check-In <span className="text-[#B91C1C]">*</span>
            </label>
            <input
              type="time"
              required
              value={checkInTime}
              onChange={(e) => setCheckInTime(e.target.value)}
              className="w-full text-xs bg-white border border-[#CBD5E1] rounded-xl px-3 py-2 text-[#122F53] focus:outline-none focus:ring-1 focus:ring-[#1D4ED8]"
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-[#122F53] block mb-1">
              Requested Check-Out <span className="text-[#B91C1C]">*</span>
            </label>
            <input
              type="time"
              required
              value={checkOutTime}
              onChange={(e) => setCheckOutTime(e.target.value)}
              className="w-full text-xs bg-white border border-[#CBD5E1] rounded-xl px-3 py-2 text-[#122F53] focus:outline-none focus:ring-1 focus:ring-[#1D4ED8]"
            />
          </div>
        </div>

        {/* Justification Reason */}
        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="text-xs font-semibold text-[#122F53]">
              Operational Justification <span className="text-[#B91C1C]">*</span>
            </label>
            <span className="text-[10px] text-[#64748B]">
              {reason.trim().length} / 10 min chars
            </span>
          </div>
          <textarea
            required
            rows={3}
            placeholder="Explain cause (e.g. 'Emergency village transit in forest cluster with zero GNSS signal', 'Phone battery died during official meeting at Taluka office')..."
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            className="w-full text-xs bg-white border border-[#CBD5E1] rounded-xl p-3 text-[#122F53] focus:outline-none focus:ring-1 focus:ring-[#1D4ED8] resize-none"
          />
        </div>

        {/* Audit Policy Note */}
        <div className="p-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl text-[11px] text-[#64748B] flex items-start gap-2">
          <HelpCircle className="w-3.5 h-3.5 text-[#1D4ED8] shrink-0 mt-0.5" />
          <span>
            <strong>Separation of Duties (SEC-03):</strong> Regularisation approval must be executed by your
            assigned reporting manager. Self-approval is strictly forbidden. Approved regularisations update your status
            to <em>PRESENT (REGULARISED)</em> with full database audit logging.
          </span>
        </div>

        <div className="flex items-center justify-end gap-2 pt-2">
          <Button type="button" variant="outline" size="sm" onClick={onClose} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button
            type="submit"
            variant="primary"
            size="sm"
            isLoading={isSubmitting}
            disabled={isSubmitting || reason.trim().length < 10}
            className="bg-[#1D4ED8] hover:bg-[#1E40AF] text-white"
          >
            Submit Request
          </Button>
        </div>
      </form>
    </Modal>
  );
}

"use client";

import React, { useState } from "react";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { EmployeeRow } from "@/types/employee";
import { EmployeeService } from "@/lib/services/employeeService";
import { AlertTriangle, CheckCircle2, ShieldAlert } from "lucide-react";

interface StatusModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  employee: EmployeeRow | null;
}

export function StatusModal({ isOpen, onClose, onSuccess, employee }: StatusModalProps) {
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!employee) return null;

  const isCurrentlyActive = employee.is_active;
  const targetAction = isCurrentlyActive ? "Deactivate" : "Reactivate";

  const handleConfirm = async () => {
    setErrorMsg(null);
    if (isCurrentlyActive && !reason.trim()) {
      setErrorMsg("A formal justification reason is required for deactivating an employee account.");
      return;
    }

    try {
      setSubmitting(true);
      await EmployeeService.toggleEmployeeStatus(employee.id, !isCurrentlyActive, reason.trim());
      onSuccess();
      onClose();
    } catch (err: any) {
      setErrorMsg(err.message || "Failed to update employee status.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`${targetAction} Employee Record: ${employee.full_name}`}
      description={`Employee ID: ${employee.employee_code} | Designation: ${employee.designation}`}
      maxWidth="md"
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button
            variant={isCurrentlyActive ? "destructive" : "primary"}
            onClick={handleConfirm}
            isLoading={submitting}
          >
            {isCurrentlyActive ? "Confirm Deactivation" : "Confirm Reactivation"}
          </Button>
        </>
      }
    >
      <div className="space-y-4 text-left">
        {errorMsg && (
          <div className="p-3 bg-red-50 border border-red-200 rounded-lg flex items-start gap-2 text-xs text-red-800">
            <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
            <div className="flex-1 font-medium">{errorMsg}</div>
          </div>
        )}

        {isCurrentlyActive ? (
          <div className="space-y-3">
            <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg flex items-start gap-2.5 text-xs text-amber-900">
              <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">Soft-Deactivation Notice (Zero Data Loss)</p>
                <p className="mt-1 text-amber-800">
                  Deactivating this employee will immediately revoke active login sessions and portal access.
                  In accordance with BAIF compliance rules, <strong>no records are hard-deleted</strong>. Historical attendance
                  punches, field visit evidence, leave allocations, and audit logs remain permanently preserved.
                </p>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#122F53] mb-1">
                Deactivation Reason / Operational Justification <span className="text-red-500">*</span>
              </label>
              <textarea
                rows={3}
                placeholder="e.g. Contract completed, resignation, transfer to another state entity..."
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className="w-full text-xs p-2.5 border border-[#CBD5E1] rounded-lg focus:outline-none focus:ring-1 focus:ring-[#122F53] focus:border-[#122F53]"
                required
              />
            </div>
          </div>
        ) : (
          <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg flex items-start gap-2.5 text-xs text-emerald-900">
            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">Account Reactivation</p>
              <p className="mt-1 text-emerald-800">
                Reactivating this employee will restore active status and allow the linked authentication account
                to access authorized HR MIS modules according to their assigned role and scope.
              </p>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}

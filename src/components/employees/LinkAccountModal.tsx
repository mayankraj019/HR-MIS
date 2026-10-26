"use client";

import React, { useState } from "react";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { EmployeeRow } from "@/types/employee";
import { EmployeeService } from "@/lib/services/employeeService";
import { Link2, AlertCircle, Info } from "lucide-react";

interface LinkAccountModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  employee: EmployeeRow | null;
}

export function LinkAccountModal({ isOpen, onClose, onSuccess, employee }: LinkAccountModalProps) {
  const [authUid, setAuthUid] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!employee) return null;

  const handleLink = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const cleanUid = authUid.trim();
    if (!cleanUid) {
      setErrorMsg("Supabase Auth User ID (UUID) is required.");
      return;
    }

    // Basic UUID validation
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    if (!uuidRegex.test(cleanUid)) {
      setErrorMsg("Invalid UUID format. Please provide a standard 36-character UUID from Supabase Auth.");
      return;
    }

    try {
      setSubmitting(true);
      await EmployeeService.linkAuthAccount(employee.id, cleanUid);
      onSuccess();
      onClose();
    } catch (err: any) {
      setErrorMsg(err.message || "Failed to link authentication account.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Link Authentication Account"
      description={`Employee: ${employee.full_name} (${employee.employee_code})`}
      maxWidth="md"
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button onClick={handleLink} isLoading={submitting}>
            <Link2 className="w-4 h-4 mr-2" />
            Establish Linkage
          </Button>
        </>
      }
    >
      <form onSubmit={handleLink} className="space-y-4 text-left">
        {errorMsg && (
          <div className="p-3 bg-red-50 border border-red-200 rounded-lg flex items-start gap-2 text-xs text-red-800">
            <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
            <div className="flex-1 font-medium">{errorMsg}</div>
          </div>
        )}

        <div className="p-3 bg-[#EAF1F8] border border-[#CBD5E1] rounded-lg text-xs text-[#122F53] space-y-1">
          <p className="font-semibold flex items-center gap-1.5">
            <Info className="w-3.5 h-3.5" />
            Authoritative Identity Preservation
          </p>
          <p className="text-[#64748B]">
            Linking an existing Employee Master record connects an authenticated Supabase user to their authoritative
            organizational identity <strong>without creating a duplicate employee record</strong>.
          </p>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#122F53] mb-1">
            Supabase Auth User ID (UUID) <span className="text-red-500">*</span>
          </label>
          <Input
            placeholder="e.g. 10000000-0000-0000-0000-000000000001"
            value={authUid}
            onChange={(e) => setAuthUid(e.target.value)}
            required
            className="font-mono text-xs"
          />
          <p className="text-[11px] text-[#64748B] mt-1">
            Found in Supabase Auth Dashboard or copied from user registration requests.
          </p>
        </div>

        {employee.user_id && (
          <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-md text-xs text-[#64748B]">
            Current Linked UID: <span className="font-mono font-medium text-[#122F53]">{employee.user_id}</span>
          </div>
        )}
      </form>
    </Modal>
  );
}

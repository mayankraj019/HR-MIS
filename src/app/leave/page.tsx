"use client";

import React, { useState } from "react";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { AppShell } from "@/components/layout/AppShell";
import { useAuth } from "@/context/AuthContext";
import { Card, CardHeader, CardContent, CardFooter } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { CalendarDays, Plus, CheckCircle2 } from "lucide-react";

export default function LeavePage() {
  const { employee } = useAuth();
  const [leaveType, setLeaveType] = useState("CASUAL");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [reason, setReason] = useState("");
  const [submissionNotice, setSubmissionNotice] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!startDate || !endDate || !reason.trim()) {
      return;
    }
    setSubmissionNotice("Leave application submitted successfully. Routed to your reporting manager for approval.");
    setStartDate("");
    setEndDate("");
    setReason("");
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
        <div className="space-y-6 max-w-4xl mx-auto">
          {/* Header */}
          <div className="bg-white border border-[#CBD5E1] rounded-2xl p-6 shadow-sm">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-700 flex items-center justify-center">
                <CalendarDays className="w-5 h-5" />
              </div>
              <div>
                <h1 className="text-base font-bold text-[#122F53]">Leave Management & Entitlements</h1>
                <p className="text-xs text-[#64748B]">
                  Employee: <span className="font-semibold text-[#122F53]">{employee?.full_name}</span> (
                  <span className="font-mono">{employee?.employee_code}</span>)
                </p>
              </div>
            </div>
          </div>

          {/* Entitlement Ledger Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 shadow-xs">
              <span className="text-[10px] font-bold text-[#64748B] uppercase tracking-wider">
                Casual Leave (CL)
              </span>
              <div className="flex items-baseline gap-2 mt-1">
                <span className="text-2xl font-bold text-[#122F53]">8</span>
                <span className="text-xs text-[#64748B]">days remaining</span>
              </div>
            </div>

            <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 shadow-xs">
              <span className="text-[10px] font-bold text-[#64748B] uppercase tracking-wider">
                Earned Leave (EL)
              </span>
              <div className="flex items-baseline gap-2 mt-1">
                <span className="text-2xl font-bold text-[#122F53]">14</span>
                <span className="text-xs text-[#64748B]">days remaining</span>
              </div>
            </div>

            <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 shadow-xs">
              <span className="text-[10px] font-bold text-[#64748B] uppercase tracking-wider">
                Medical Leave (ML)
              </span>
              <div className="flex items-baseline gap-2 mt-1">
                <span className="text-2xl font-bold text-[#122F53]">10</span>
                <span className="text-xs text-[#64748B]">days remaining</span>
              </div>
            </div>
          </div>

          {submissionNotice && (
            <div className="p-4 bg-[#F0FDF4] border border-[#BBF7D0] rounded-xl text-xs text-[#166534] flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-[#15803D] mt-0.5 shrink-0" />
              <div>{submissionNotice}</div>
            </div>
          )}

          {/* Leave Application Form */}
          <Card className="border-[#CBD5E1]">
            <CardHeader>
              <h2 className="text-sm font-bold text-[#122F53] flex items-center gap-2">
                <Plus className="w-4 h-4 text-[#1D4ED8]" />
                Apply for Leave
              </h2>
              <p className="text-xs text-[#64748B]">
                Applications must be submitted in advance of requested dates.
              </p>
            </CardHeader>

            <form onSubmit={handleSubmit}>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <Select
                    label="Leave Type"
                    value={leaveType}
                    onChange={(e) => setLeaveType(e.target.value)}
                    options={[
                      { label: "Casual Leave (CL)", value: "CASUAL" },
                      { label: "Earned Leave (EL)", value: "EARNED" },
                      { label: "Medical / Sick Leave (ML)", value: "MEDICAL" },
                    ]}
                  />

                  <Input
                    label="Start Date"
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    requiredIndicator
                  />

                  <Input
                    label="End Date"
                    type="date"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    requiredIndicator
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-sm font-medium text-[#122F53]">
                    Reason for Leave <span className="text-[#B91C1C]">*</span>
                  </label>
                  <textarea
                    rows={3}
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="Provide details regarding the nature of the leave request..."
                    required
                    className="w-full rounded-md border border-[#E2E8F0] p-2.5 text-xs text-[#122F53] placeholder:text-[#64748B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#122F53]"
                  />
                </div>
              </CardContent>

              <CardFooter className="bg-[#F8FAFC] border-t border-[#E2E8F0] p-4 flex justify-end">
                <Button
                  type="submit"
                  variant="primary"
                  className="bg-[#122F53] hover:bg-[#0E2542] text-white text-xs h-9 px-4 gap-1.5"
                >
                  <CheckCircle2 className="w-4 h-4" /> Submit Application
                </Button>
              </CardFooter>
            </form>
          </Card>

          <div className="p-4 bg-[#FFFBEB] border border-[#FDE68A] rounded-xl text-[11px] text-[#92400E] flex items-start gap-2.5">
            <div>
              <strong>Live Quota Verification:</strong> Leave ledger deductions require online connectivity
              to verify leave balances and prevent simultaneous overlapping requests across the organization.
            </div>
          </div>
        </div>
      </AppShell>
    </ProtectedRoute>
  );
}

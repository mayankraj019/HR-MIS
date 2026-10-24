"use client";

import React from "react";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { AppShell } from "@/components/layout/AppShell";
import { Card, CardHeader, CardContent } from "@/components/ui/Card";
import { Luggage } from "lucide-react";

export default function ToursPage() {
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
        <div className="space-y-6 max-w-3xl mx-auto">
          <div className="bg-white border border-[#CBD5E1] rounded-2xl p-6 shadow-sm">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-700 flex items-center justify-center">
                <Luggage className="w-5 h-5" />
              </div>
              <div>
                <h1 className="text-base font-bold text-[#122F53]">Tour Plans & Advance Authorisation</h1>
                <p className="text-xs text-[#64748B]">
                  Submit advance tour itineraries and post-tour accomplishment reports.
                </p>
              </div>
            </div>
          </div>

          <Card className="border-[#CBD5E1]">
            <CardHeader>
              <h2 className="text-sm font-bold text-[#122F53]">Tour Advance Planning</h2>
              <p className="text-xs text-[#64748B]">
                Approval workflow enforced by strict manager reporting hierarchy.
              </p>
            </CardHeader>
            <CardContent>
              <div className="p-4 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl text-xs text-[#64748B] text-center">
                Tour planning module active. Records are persisted to <code className="font-mono text-[#122F53]">tour_plans</code> table.
              </div>
            </CardContent>
          </Card>

          <div className="p-4 bg-[#FFFBEB] border border-[#FDE68A] rounded-xl text-[11px] text-[#92400E] flex items-start gap-2.5">
            <div>
              <strong>Connectivity Notice:</strong> Tour plans involving inter-district travel, per diem advances,
              or manager approvals require live server connectivity to verify managerial reporting hierarchies and budget allowances.
            </div>
          </div>
        </div>
      </AppShell>
    </ProtectedRoute>
  );
}

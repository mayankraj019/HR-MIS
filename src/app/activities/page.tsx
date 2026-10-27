"use client";

import React from "react";
import { useRouter } from "next/navigation";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { AppShell } from "@/components/layout/AppShell";
import { Card, CardHeader, CardFooter } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Footprints, CalendarClock, Luggage, ArrowRight, ShieldCheck, ListTodo } from "lucide-react";

export default function ActivitiesPage() {
  const router = useRouter();

  const operationalModules = [
    {
      id: "field-visits",
      title: "Field Visits Tracking",
      description: "Log village field visits, farmer group meetings, and SHG enterprise interactions with geotagged photo evidence.",
      icon: Footprints,
      iconColor: "text-sky-600 bg-sky-50",
      status: "ACTIVE",
      statusLabel: "Operational",
      href: "/activities/field-visits",
      actionLabel: "Log Field Visit",
    },
    {
      id: "dar",
      title: "Daily Activity Report (DAR)",
      description: "Submit daily summaries of activities executed against weekly targets for supervisor review.",
      icon: CalendarClock,
      iconColor: "text-amber-600 bg-amber-50",
      status: "PENDING",
      statusLabel: "Daily Filing",
      href: "/activities/dar",
      actionLabel: "Submit Daily DAR",
    },
    {
      id: "tasks",
      title: "Work Planning & Task Management",
      description: "Manage weekly/monthly work plans, assign tasks, track progress milestones, and audit daily activities.",
      icon: ListTodo,
      iconColor: "text-emerald-600 bg-emerald-50",
      status: "ACTIVE",
      statusLabel: "Operational",
      href: "/tasks",
      actionLabel: "Manage Plans & Tasks",
    },
    {
      id: "tours",
      title: "Tour Plans & Advance Authorisation",
      description: "Submit advance tour itineraries for inter-district travels and file post-tour execution reports.",
      icon: Luggage,
      iconColor: "text-indigo-600 bg-indigo-50",
      status: "APPROVED",
      statusLabel: "Approval Scoped",
      href: "/activities/tours",
      actionLabel: "Tour Management",
    },
  ];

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
      <AppShell pageTitle="Field Operations & Activities">
        <div className="space-y-6">
          <div className="bg-white border border-[#CBD5E1] rounded-2xl p-6 shadow-sm">
            <h1 className="text-lg font-bold text-[#122F53]">Field Operations & Activity Reporting</h1>
            <p className="text-xs text-[#64748B] mt-1 leading-relaxed">
              Capture verified field work evidence, daily progress, and official travel plans under Swayamshree Project (SSP 2.0).
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {operationalModules.map((m) => {
              const Icon = m.icon;
              return (
                <Card key={m.id} className="border-[#CBD5E1] flex flex-col justify-between hover:shadow-md transition-shadow">
                  <CardHeader className="pb-3">
                    <div className="flex items-center justify-between mb-2">
                      <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${m.iconColor}`}>
                        <Icon className="w-5 h-5" />
                      </div>
                      <StatusBadge status={m.status === "ACTIVE" ? "APPROVED" : m.status} />
                    </div>
                    <h2 className="text-sm font-bold text-[#122F53]">{m.title}</h2>
                    <p className="text-xs text-[#64748B] mt-1 leading-relaxed">{m.description}</p>
                  </CardHeader>
                  <CardFooter className="pt-2">
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() => router.push(m.href)}
                      className="w-full text-xs gap-1.5 bg-[#122F53]"
                    >
                      {m.actionLabel} <ArrowRight className="w-3.5 h-3.5" />
                    </Button>
                  </CardFooter>
                </Card>
              );
            })}
          </div>

          <div className="p-4 bg-[#EFF6FF] border border-[#BFDBFE] rounded-xl text-xs text-[#1E40AF] flex items-start gap-2.5">
            <ShieldCheck className="w-4 h-4 text-[#1D4ED8] mt-0.5 shrink-0" />
            <div>
              <strong>Phase 1A Scoping Invariant:</strong> Tour plan and activity approvals are strictly scoped:
              Block Managers can only approve direct reports; District Managers can only approve within their home district;
              and Programme Managers can only approve employees assigned to their specific projects.
            </div>
          </div>
        </div>
      </AppShell>
    </ProtectedRoute>
  );
}

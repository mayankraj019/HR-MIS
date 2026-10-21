"use client";

import React, { useState } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { Card, CardHeader, CardContent, CardFooter } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { DependentDropdown } from "@/components/forms/DependentDropdown";
import { GPSLocationCapture } from "@/components/forms/GPSLocationCapture";
import { PhotoUploadCapture } from "@/components/forms/PhotoUploadCapture";
import { ApprovalControls } from "@/components/forms/ApprovalControls";
import { DataTable, Column } from "@/components/tables/DataTable";
import {
  SkeletonLoader,
  SkeletonCard,
  EmptyState,
  ErrorBanner,
  PermissionDenied,
} from "@/components/ui/FeedbackStates";
import { CheckCircle2 } from "lucide-react";

// Mock Employee Master Data for Desktop Table Prototype
interface MockEmployee {
  id: string;
  code: string;
  name: string;
  designation: string;
  department: string;
  project: string;
  district: string;
  status: "APPROVED" | "SUBMITTED" | "DRAFT";
  joiningDate: string;
}

const SAMPLE_EMPLOYEES: MockEmployee[] = [
  {
    id: "1",
    code: "BAIF-GUJ-1001",
    name: "Ramesh Patel",
    designation: "Field Programme Officer",
    department: "Livelihoods",
    project: "SSP 2.0",
    district: "Dahod",
    status: "APPROVED",
    joiningDate: "2024-03-15",
  },
  {
    id: "2",
    code: "BAIF-GUJ-1002",
    name: "Pooja Sharma",
    designation: "Cluster Coordinator",
    department: "Women Empowerment",
    project: "SSP 2.0",
    district: "Panchmahal",
    status: "APPROVED",
    joiningDate: "2024-04-01",
  },
  {
    id: "3",
    code: "BAIF-GUJ-1003",
    name: "Anil Vasava",
    designation: "Agricultural Field Assistant",
    department: "Natural Resource Mgmt",
    project: "SSP 2.0",
    district: "Chhota Udepur",
    status: "SUBMITTED",
    joiningDate: "2024-06-10",
  },
  {
    id: "4",
    code: "BAIF-GUJ-1004",
    name: "Meena Rathod",
    designation: "SHG Mobilizer",
    department: "Microfinance",
    project: "SSP 2.0",
    district: "Dahod",
    status: "APPROVED",
    joiningDate: "2024-07-01",
  },
  {
    id: "5",
    code: "BAIF-GUJ-1005",
    name: "Ketan Baria",
    designation: "M&E Associate",
    department: "Monitoring & Eval",
    project: "SSP 2.0",
    district: "Panchmahal",
    status: "DRAFT",
    joiningDate: "2024-08-15",
  },
];

export default function Home() {
  const [activeTab, setActiveTab] = useState<"prototypes" | "tokens" | "states">("prototypes");
  const [prototypeSubTab, setPrototypeSubTab] = useState<"mobile_form" | "desktop_table" | "manager_approval">("mobile_form");
  const [formSubmitted, setFormSubmitted] = useState(false);
  const [actionNotice, setActionNotice] = useState<string | null>(null);

  // Table columns definition
  const columns: Column<MockEmployee>[] = [
    {
      header: "Employee ID",
      accessorKey: "code",
      sortable: true,
      className: "font-mono font-medium text-[#122F53]",
    },
    {
      header: "Employee Name",
      accessorKey: "name",
      sortable: true,
      className: "font-semibold text-[#122F53]",
    },
    {
      header: "Designation",
      accessorKey: "designation",
    },
    {
      header: "Department",
      accessorKey: "department",
    },
    {
      header: "Project",
      accessorKey: "project",
    },
    {
      header: "District",
      accessorKey: "district",
    },
    {
      header: "Status",
      cell: (row) => <StatusBadge status={row.status} size="sm" />,
    },
    {
      header: "Joining Date",
      accessorKey: "joiningDate",
      className: "font-mono text-[#64748B]",
    },
  ];

  return (
    <AppShell>
      <div className="space-y-6 text-left">
        {/* Executive Welcome & Key Metrics Strip (Corporate Navy & White) */}
        <div className="p-5 bg-[#122F53] text-white rounded-xl shadow-md border border-[#122F53]">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <h2 className="text-xl font-bold tracking-tight text-white">
                Welcome back, Mayank Raj
              </h2>
            </div>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                className="bg-white text-[#122F53] hover:bg-[#EAF1F8] border-white font-bold shadow-sm text-xs"
                onClick={() => setPrototypeSubTab("mobile_form")}
              >
                + New Field Entry
              </Button>
            </div>
          </div>

          {/* 4 Quick Operational Metric Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mt-5 pt-4 border-t border-white/15 text-[#122F53]">
            <div className="p-3 bg-white rounded-lg border border-[#E2E8F0] shadow-sm">
              <div className="text-[10px] font-bold text-[#122F53] uppercase tracking-wider">
                Today&apos;s Attendance
              </div>
              <div className="text-sm font-bold text-[#122F53] mt-0.5 flex items-center justify-between">
                <span>09:14 AM In</span>
                <span className="text-[10px] bg-[#F0FDF4] text-[#15803D] border border-[#BBF7D0] px-1.5 py-0.5 rounded font-bold">
                  Verified
                </span>
              </div>
              <div className="text-[10px] text-[#64748B] mt-1">Dahod Cluster Office</div>
            </div>

            <div className="p-3 bg-white rounded-lg border border-[#E2E8F0] shadow-sm">
              <div className="text-[10px] font-bold text-[#122F53] uppercase tracking-wider">
                Pending Reviews
              </div>
              <div className="text-sm font-bold text-[#122F53] mt-0.5 flex items-center justify-between">
                <span>3 Submissions</span>
                <span className="text-[10px] bg-[#FEF3C7] text-[#B45309] border border-[#FDE68A] px-1.5 py-0.5 rounded font-bold">
                  Action Req.
                </span>
              </div>
              <div className="text-[10px] text-[#64748B] mt-1">Leave & Tour Approvals</div>
            </div>

            <div className="p-3 bg-white rounded-lg border border-[#E2E8F0] shadow-sm">
              <div className="text-[10px] font-bold text-[#122F53] uppercase tracking-wider">
                Field Activities
              </div>
              <div className="text-sm font-bold text-[#122F53] mt-0.5 flex items-center justify-between">
                <span>14 Visits MTD</span>
                <span className="text-[10px] bg-[#EFF6FF] text-[#1D4ED8] border border-[#BFDBFE] px-1.5 py-0.5 rounded font-bold">
                  On Target
                </span>
              </div>
              <div className="text-[10px] text-[#64748B] mt-1">6 SHGs verified</div>
            </div>

            <div className="p-3 bg-white rounded-lg border border-[#E2E8F0] shadow-sm">
              <div className="text-[10px] font-bold text-[#122F53] uppercase tracking-wider">
                Sync Engine
              </div>
              <div className="text-sm font-bold text-[#122F53] mt-0.5 flex items-center justify-between">
                <span>Online / Synced</span>
                <span className="text-[10px] bg-[#F0FDF4] text-[#15803D] border border-[#BBF7D0] px-1.5 py-0.5 rounded font-bold">
                  0 Queue
                </span>
              </div>
              <div className="text-[10px] text-[#64748B] mt-1">Outbox UUIDv7 Ready</div>
            </div>
          </div>
        </div>

        {/* Tab Selector */}
        <div className="border-b border-[#E2E8F0] flex items-center justify-between bg-white px-2 rounded-t-xl">
          <nav className="flex space-x-6">
            <button
              onClick={() => setActiveTab("prototypes")}
              className={`py-3 text-xs font-bold border-b-2 transition-colors ${
                activeTab === "prototypes"
                  ? "border-[#122F53] text-[#122F53]"
                  : "border-transparent text-[#64748B] hover:text-[#122F53] hover:border-[#87CEEB]"
              }`}
            >
              1. Operational Workflows (Field & Admin)
            </button>
            <button
              onClick={() => setActiveTab("tokens")}
              className={`py-3 text-xs font-bold border-b-2 transition-colors ${
                activeTab === "tokens"
                  ? "border-[#122F53] text-[#122F53]"
                  : "border-transparent text-[#64748B] hover:text-[#122F53] hover:border-[#87CEEB]"
              }`}
            >
              2. Design System Color Tokens
            </button>
            <button
              onClick={() => setActiveTab("states")}
              className={`py-3 text-xs font-bold border-b-2 transition-colors ${
                activeTab === "states"
                  ? "border-[#122F53] text-[#122F53]"
                  : "border-transparent text-[#64748B] hover:text-[#122F53] hover:border-[#87CEEB]"
              }`}
            >
              3. Feedback States & Resiliency Lab
            </button>
          </nav>
        </div>

        {/* =========================================================================
            TAB 1: OPERATIONAL PROTOTYPES
           ========================================================================= */}
        {activeTab === "prototypes" && (
          <div className="space-y-4">
            {/* Sub-tab selection */}
            <div className="flex flex-wrap items-center gap-1.5 p-1.5 bg-[#EAF1F8] border border-[#E2E8F0] rounded-xl max-w-fit shadow-subtle">
              <button
                onClick={() => setPrototypeSubTab("mobile_form")}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-all ${
                  prototypeSubTab === "mobile_form"
                    ? "bg-[#122F53] text-white shadow-sm font-semibold"
                    : "text-[#64748B] hover:text-[#122F53] hover:bg-white"
                }`}
              >
                📱 Mobile: Field Visit & GPS Capture Form
              </button>
              <button
                onClick={() => setPrototypeSubTab("desktop_table")}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-all ${
                  prototypeSubTab === "desktop_table"
                    ? "bg-[#122F53] text-white shadow-sm font-semibold"
                    : "text-[#64748B] hover:text-[#122F53] hover:bg-white"
                }`}
              >
                🖥️ Desktop: Employee Master Data Table
              </button>
              <button
                onClick={() => setPrototypeSubTab("manager_approval")}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-all ${
                  prototypeSubTab === "manager_approval"
                    ? "bg-[#122F53] text-white shadow-sm font-semibold"
                    : "text-[#64748B] hover:text-[#122F53] hover:bg-white"
                }`}
              >
                ⚖️ Manager: Workflow Approval & Rejection Flow
              </button>
            </div>

            {/* Sub-View A: Mobile Form */}
            {prototypeSubTab === "mobile_form" && (
              <div className="max-w-2xl mx-auto space-y-4">
                <Card>
                  <CardHeader
                    title="Field Visit & Activity Entry (Form 3.1)"
                    subtitle="Offline-capable operational form with GNSS coordinates and camera evidence."
                    action={<StatusBadge status="DRAFT" size="sm" />}
                  />
                  <CardContent className="space-y-4">
                    {/* Auto-linked Context (FR-004) */}
                    <div className="p-3.5 bg-[#EAF1F8] border border-[#E2E8F0] rounded-xl text-xs flex flex-wrap items-center justify-between gap-2 shadow-subtle">
                      <div>
                        <span className="text-[#64748B]">Employee: </span>
                        <strong className="text-[#122F53] font-semibold">Mayank Raj (BAIF-GUJ-1042)</strong>
                      </div>
                      <div>
                        <span className="text-[#64748B]">Project: </span>
                        <strong className="text-[#122F53] font-semibold">Swayamshree Project (SSP 2.0)</strong>
                      </div>
                    </div>

                    {/* Date and Activity Type */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <Input
                        label="Visit Date"
                        type="date"
                        defaultValue={new Date().toISOString().split("T")[0]}
                        requiredIndicator
                      />
                      <Select
                        label="Activity Category"
                        requiredIndicator
                        placeholder="Select activity category"
                        options={[
                          { value: "SHG_MEETING", label: "SHG Group Convergence" },
                          { value: "FARM_DEMO", label: "Agricultural Demonstration" },
                          { value: "LIVELIHOOD_SURVEY", label: "Beneficiary Verification" },
                          { value: "TRAINING_SESSION", label: "Vocational Skill Training" },
                        ]}
                      />
                    </div>

                    {/* Dependent Dropdown Hierarchy (BR-02) */}
                    <div>
                      <span className="text-xs font-semibold text-[#122F53] block mb-1">
                        Administrative Geography (State → District → Block → Village)
                      </span>
                      <DependentDropdown />
                    </div>

                    {/* GPS Hardware Capture (BR-08) */}
                    <GPSLocationCapture required />

                    {/* Photo Evidence Capture (BR-09) */}
                    <PhotoUploadCapture
                      label="Field Visit Photo Evidence"
                      helperText="Capture on-site photo with village beneficiaries. Auto-compressed < 500KB."
                      required
                    />

                    {/* Narrative Outcome */}
                    <Input
                      label="Beneficiary / Institutions Met"
                      placeholder="e.g. Radhika Mahila SHG (14 members present)"
                      requiredIndicator
                    />

                    <Input
                      label="Key Visit Outcome / Output"
                      placeholder="e.g. Completed baseline assessment for organic cultivation training."
                      requiredIndicator
                    />
                  </CardContent>
                  <CardFooter>
                    <div className="text-[11px] text-[#64748B]">
                      Survives offline storage & auto-syncs when online.
                    </div>
                    <div className="flex items-center gap-2">
                      <Button variant="outline" size="sm">
                        Save as Draft
                      </Button>
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={() => {
                          setFormSubmitted(true);
                          setTimeout(() => setFormSubmitted(false), 3000);
                        }}
                      >
                        Submit Record
                      </Button>
                    </div>
                  </CardFooter>
                </Card>

                {formSubmitted && (
                  <div className="p-3 bg-[#F0FDF4] border border-[#BBF7D0] rounded-md text-xs text-[#15803D] flex items-center gap-2 animate-in fade-in">
                    <CheckCircle2 className="w-4 h-4 text-[#15803D] shrink-0" />
                    <span>
                      Field Visit recorded successfully with client UUIDv7 and queued for deterministic synchronization.
                    </span>
                  </div>
                )}
              </div>
            )}

            {/* Sub-View B: Desktop Table */}
            {prototypeSubTab === "desktop_table" && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-base font-bold text-[#122F53]">
                      Employee Master Roster (Module 1)
                    </h2>
                    <p className="text-xs text-[#64748B]">
                      Standardized desktop administrative table with multi-filter facets, column sorting, and multi-format data exports.
                    </p>
                  </div>
                  <Button variant="primary" size="sm">
                    + Add New Employee
                  </Button>
                </div>

                <DataTable
                  columns={columns}
                  data={SAMPLE_EMPLOYEES}
                  keyExtractor={(item) => item.id}
                  searchPlaceholder="Search by name, ID, or designation..."
                  filterOptions={[
                    { label: "Dahod District", value: "Dahod" },
                    { label: "Panchmahal District", value: "Panchmahal" },
                    { label: "Chhota Udepur District", value: "Chhota Udepur" },
                  ]}
                  onExportExcel={() => alert("Exporting filtered dataset to Excel (XLSX)...")}
                  onExportPdf={() => alert("Exporting filtered dataset to PDF format...")}
                />
              </div>
            )}

            {/* Sub-View C: Manager Approval Flow */}
            {prototypeSubTab === "manager_approval" && (
              <div className="max-w-2xl mx-auto space-y-4">
                <Card>
                  <CardHeader
                    title="Tour Plan Approval Request (SSP-TP-2024-082)"
                    subtitle="Submitted by Pooja Sharma (Cluster Coordinator) on 21 Oct 2026"
                    action={<StatusBadge status="SUBMITTED" size="sm" />}
                  />
                  <CardContent className="space-y-3 text-xs">
                    <div className="grid grid-cols-2 gap-3 p-3 bg-[#EAF1F8] rounded-lg border border-[#E2E8F0]">
                      <div>
                        <span className="text-[#64748B] block">Destination:</span>
                        <strong className="text-[#122F53]">Fatepura & Limkheda Blocks</strong>
                      </div>
                      <div>
                        <span className="text-[#64748B] block">Duration:</span>
                        <strong className="text-[#122F53]">24 Oct – 26 Oct (3 Days)</strong>
                      </div>
                      <div>
                        <span className="text-[#64748B] block">Purpose:</span>
                        <strong className="text-[#122F53]">Conduct SHG leadership training</strong>
                      </div>
                      <div>
                        <span className="text-[#64748B] block">Estimated Expenses:</span>
                        <strong className="text-[#122F53]">₹3,400 (Travel & Lodging)</strong>
                      </div>
                    </div>

                    <p className="text-[#122F53]">
                      Planned Activities: Meet with 6 village SHG federations to review micro-grant disbursements and conduct financial literacy modules.
                    </p>

                    {actionNotice && (
                      <div className="p-3 bg-[#F0FDF4] border border-[#BBF7D0] rounded-lg text-[#15803D] flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-[#15803D] shrink-0" />
                        <span>{actionNotice}</span>
                      </div>
                    )}
                  </CardContent>
                  <CardFooter>
                    <span className="text-[11px] text-[#64748B]">
                      Rejection mandates an auditable reason (BR-04).
                    </span>
                    <ApprovalControls
                      recordTitle="Tour Plan SSP-TP-2024-082"
                      onApprove={() => setActionNotice("Tour Plan approved. Ledger holds allocated and notification sent to submitter.")}
                      onReject={(reason) => setActionNotice(`Tour Plan rejected. Reason recorded: "${reason}". Status updated to REJECTED.`)}
                      onRequestClarification={() => setActionNotice("Clarification request sent to submitter.")}
                    />
                  </CardFooter>
                </Card>
              </div>
            )}
          </div>
        )}

        {/* =========================================================================
            TAB 2: DESIGN SYSTEM & TOKENS
           ========================================================================= */}
        {activeTab === "tokens" && (
          <div className="space-y-6">
            {/* User Specified Color Specification Table */}
            <Card>
              <CardHeader
                title="System Color Code Specification"
                subtitle="Mandatory enterprise color tokens applied globally across the application components."
              />
              <CardContent className="p-0 overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-[#E2E8F0] bg-[#EAF1F8] text-[11px] font-bold text-[#122F53] uppercase tracking-wider">
                      <th className="px-5 py-3">Purpose</th>
                      <th className="px-5 py-3">Color Code</th>
                      <th className="px-5 py-3">Preview</th>
                      <th className="px-5 py-3">Recommended Usage</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0] text-[#122F53]">
                    <tr className="hover:bg-[#EAF1F8]/30 transition-colors">
                      <td className="px-5 py-3 font-semibold text-[#122F53]">Primary hover</td>
                      <td className="px-5 py-3 font-mono font-bold text-[#122F53]">#122F53</td>
                      <td className="px-5 py-3">
                        <div className="w-16 h-6 rounded-md bg-[#122F53] border border-[#0D223D] shadow-sm flex items-center justify-center text-[10px] text-white font-mono font-bold">
                          #122F53
                        </div>
                      </td>
                      <td className="px-5 py-3 text-[#64748B]">Hover and pressed button states / primary actions</td>
                    </tr>
                    <tr className="hover:bg-[#EAF1F8]/30 transition-colors">
                      <td className="px-5 py-3 font-semibold text-[#122F53]">Secondary text</td>
                      <td className="px-5 py-3 font-mono font-bold text-[#64748B]">#64748B</td>
                      <td className="px-5 py-3">
                        <div className="w-16 h-6 rounded-md bg-[#64748B] shadow-sm flex items-center justify-center text-[10px] text-white font-mono font-bold">
                          #64748B
                        </div>
                      </td>
                      <td className="px-5 py-3 text-[#64748B]">Labels, metadata, helper text</td>
                    </tr>
                    <tr className="hover:bg-[#EAF1F8]/30 transition-colors">
                      <td className="px-5 py-3 font-semibold text-[#122F53]">Borders</td>
                      <td className="px-5 py-3 font-mono font-bold text-[#122F53]">#E2E8F0</td>
                      <td className="px-5 py-3">
                        <div className="w-16 h-6 rounded-md bg-white border-2 border-[#E2E8F0] flex items-center justify-center text-[10px] text-[#64748B] font-mono">
                          #E2E8F0
                        </div>
                      </td>
                      <td className="px-5 py-3 text-[#64748B]">Inputs, cards, dividers</td>
                    </tr>
                    <tr className="hover:bg-[#EAF1F8]/30 transition-colors">
                      <td className="px-5 py-3 font-semibold text-[#122F53]">Light blue surface</td>
                      <td className="px-5 py-3 font-mono font-bold text-[#122F53]">#EAF1F8</td>
                      <td className="px-5 py-3">
                        <div className="w-16 h-6 rounded-md bg-[#EAF1F8] border border-[#CBD5E1] flex items-center justify-center text-[10px] text-[#122F53] font-mono font-bold">
                          #EAF1F8
                        </div>
                      </td>
                      <td className="px-5 py-3 text-[#64748B]">Active menu backgrounds, active tabs & pill containers</td>
                    </tr>
                    <tr className="hover:bg-[#EAF1F8]/30 transition-colors">
                      <td className="px-5 py-3 font-semibold text-[#122F53]">Success</td>
                      <td className="px-5 py-3 font-mono font-bold text-[#15803D]">#15803D</td>
                      <td className="px-5 py-3">
                        <div className="w-16 h-6 rounded-md bg-[#15803D] shadow-sm flex items-center justify-center text-[10px] text-white font-mono font-bold">
                          #15803D
                        </div>
                      </td>
                      <td className="px-5 py-3 text-[#64748B]">Approved leave, completed tasks, verified GNSS</td>
                    </tr>
                    <tr className="hover:bg-[#EAF1F8]/30 transition-colors">
                      <td className="px-5 py-3 font-semibold text-[#122F53]">Warning</td>
                      <td className="px-5 py-3 font-mono font-bold text-[#B45309]">#B45309</td>
                      <td className="px-5 py-3">
                        <div className="w-16 h-6 rounded-md bg-[#B45309] shadow-sm flex items-center justify-center text-[10px] text-white font-mono font-bold">
                          #B45309
                        </div>
                      </td>
                      <td className="px-5 py-3 text-[#64748B]">Pending approvals, upcoming actions, sync in progress</td>
                    </tr>
                    <tr className="hover:bg-[#EAF1F8]/30 transition-colors">
                      <td className="px-5 py-3 font-semibold text-[#122F53]">Error</td>
                      <td className="px-5 py-3 font-mono font-bold text-[#B91C1C]">#B91C1C</td>
                      <td className="px-5 py-3">
                        <div className="w-16 h-6 rounded-md bg-[#B91C1C] shadow-sm flex items-center justify-center text-[10px] text-white font-mono font-bold">
                          #B91C1C
                        </div>
                      </td>
                      <td className="px-5 py-3 text-[#64748B]">Rejections, validation errors, offline timeout</td>
                    </tr>
                    <tr className="hover:bg-[#EAF1F8]/30 transition-colors">
                      <td className="px-5 py-3 font-semibold text-[#122F53]">Information</td>
                      <td className="px-5 py-3 font-mono font-bold text-[#1D4ED8]">#1D4ED8</td>
                      <td className="px-5 py-3">
                        <div className="w-16 h-6 rounded-md bg-[#1D4ED8] shadow-sm flex items-center justify-center text-[10px] text-white font-mono font-bold">
                          #1D4ED8
                        </div>
                      </td>
                      <td className="px-5 py-3 text-[#64748B]">Notices, informational messages, links</td>
                    </tr>
                    <tr className="hover:bg-[#EAF1F8]/30 transition-colors">
                      <td className="px-5 py-3 font-semibold text-[#122F53]">White</td>
                      <td className="px-5 py-3 font-mono font-bold text-[#122F53]">#FFFFFF</td>
                      <td className="px-5 py-3">
                        <div className="w-16 h-6 rounded-md bg-[#FFFFFF] border border-[#E2E8F0] shadow-sm flex items-center justify-center text-[10px] text-[#64748B] font-mono">
                          #FFFFFF
                        </div>
                      </td>
                      <td className="px-5 py-3 text-[#64748B]">Base card surface, clean document canvas</td>
                    </tr>
                    <tr className="hover:bg-[#EAF1F8]/30 transition-colors">
                      <td className="px-5 py-3 font-semibold text-[#122F53]">Light Sky Blue</td>
                      <td className="px-5 py-3 font-mono font-bold text-[#122F53]">#87CEFA</td>
                      <td className="px-5 py-3">
                        <div className="w-16 h-6 rounded-md bg-[#87CEFA] border border-[#72bce2] shadow-sm flex items-center justify-center text-[10px] text-[#122F53] font-mono font-bold">
                          #87CEFA
                        </div>
                      </td>
                      <td className="px-5 py-3 text-[#64748B]">Subtle highlight states & touch feedback</td>
                    </tr>
                    <tr className="hover:bg-[#EAF1F8]/30 transition-colors">
                      <td className="px-5 py-3 font-semibold text-[#122F53]">Alt. Sky Blue (CSS)</td>
                      <td className="px-5 py-3 font-mono font-bold text-[#122F53]">#87CEEB</td>
                      <td className="px-5 py-3">
                        <div className="w-16 h-6 rounded-md bg-[#87CEEB] border border-[#72bce2] shadow-sm flex items-center justify-center text-[10px] text-[#122F53] font-mono font-bold">
                          #87CEEB
                        </div>
                      </td>
                      <td className="px-5 py-3 text-[#64748B]">Interactive focus outlines & hover borders</td>
                    </tr>
                  </tbody>
                </table>
              </CardContent>
            </Card>

            {/* shadcn/ui Buttons & Badges Showcase */}
            <Card>
              <CardHeader
                title="shadcn/ui Component Suite (cva Variants)"
                subtitle="Fully accessible button variants built with class-variance-authority and Lucide React icons."
              />
              <CardContent className="space-y-4">
                <div>
                  <span className="text-xs font-semibold text-[#64748B] block mb-2">Button Variants:</span>
                  <div className="flex flex-wrap gap-2.5">
                    <Button variant="default">Primary Default (#122F53)</Button>
                    <Button variant="secondary">Secondary (#EAF1F8)</Button>
                    <Button variant="outline">Outline (#E2E8F0)</Button>
                    <Button variant="ghost">Ghost Hover</Button>
                    <Button variant="success">Success (#15803D)</Button>
                    <Button variant="danger">Danger (#B91C1C)</Button>
                    <Button variant="sky">Sky Blue (#87CEEB)</Button>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Typography Scale */}
            <Card>
              <CardHeader
                title="Standard Typographic Scale"
                subtitle="Native system font stack (-apple-system, Segoe UI, Roboto) for sub-millisecond layout compute."
              />
              <CardContent className="space-y-3 divide-y divide-[#E2E8F0]">
                <div className="pt-2 flex items-baseline justify-between">
                  <span className="text-2xl font-bold text-[#122F53]">Page Headline (24px / Bold)</span>
                  <span className="text-xs text-[#64748B] font-mono">text-2xl font-bold</span>
                </div>
                <div className="pt-2 flex items-baseline justify-between">
                  <span className="text-lg font-semibold text-[#122F53]">Section Subtitle (18px / Semibold)</span>
                  <span className="text-xs text-[#64748B] font-mono">text-lg font-semibold</span>
                </div>
                <div className="pt-2 flex items-baseline justify-between">
                  <span className="text-sm font-medium text-[#122F53]">Body & Table Text (14px / Regular-Medium)</span>
                  <span className="text-xs text-[#64748B] font-mono">text-sm font-normal</span>
                </div>
                <div className="pt-2 flex items-baseline justify-between">
                  <span className="text-xs text-[#64748B]">Form Labels & Input Captions (12px / Medium)</span>
                  <span className="text-xs text-[#64748B] font-mono">text-xs font-semibold</span>
                </div>
                <div className="pt-2 flex items-baseline justify-between">
                  <span className="text-[11px] text-[#64748B] font-mono">Metadata & Badges (11px / Regular)</span>
                  <span className="text-xs text-[#64748B] font-mono">text-[11px]</span>
                </div>
              </CardContent>
            </Card>

            {/* Status Badges Showcase */}
            <Card>
              <CardHeader
                title="Understated Workflow Status Badges"
                subtitle="Subtle pill containers with high-contrast text and dot indicators."
              />
              <CardContent>
                <div className="flex flex-wrap gap-2.5">
                  <StatusBadge status="DRAFT" />
                  <StatusBadge status="SUBMITTED" />
                  <StatusBadge status="APPROVED" />
                  <StatusBadge status="REJECTED" />
                  <StatusBadge status="CANCELLED" />
                  <StatusBadge status="CLOSED" />
                  <StatusBadge status="PRESENT" />
                  <StatusBadge status="ABSENT" />
                  <StatusBadge status="HALF_DAY" />
                  <StatusBadge status="REGULARISED" />
                </div>
              </CardContent>
            </Card>
          </div>
        )}

        {/* =========================================================================
            TAB 3: STATE FEEDBACK & ERROR HANDLING LAB
           ========================================================================= */}
        {activeTab === "states" && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Skeleton Loading */}
            <Card>
              <CardHeader
                title="Skeleton Loading State"
                subtitle="Non-blocking structural placeholder matching card geometry."
              />
              <CardContent className="space-y-4">
                <SkeletonCard />
                <SkeletonLoader lines={3} />
              </CardContent>
            </Card>

            {/* Empty State */}
            <Card>
              <CardHeader
                title="Empty Data State"
                subtitle="Friendly guidance with contextual primary call-to-action."
              />
              <CardContent>
                <EmptyState
                  title="No Field Visits Recorded Today"
                  description="You have not logged any beneficiary visits for today's date in Dahod district."
                  actionLabel="+ Plan First Visit"
                  onAction={() => alert("Opening field visit modal...")}
                />
              </CardContent>
            </Card>

            {/* Error Banner with Retry */}
            <Card>
              <CardHeader
                title="Error Boundary State"
                subtitle="Clear problem summary with actionable recovery trigger."
              />
              <CardContent>
                <ErrorBanner
                  title="Network Synchronization Error"
                  message="Failed to transmit 3 offline records to Supabase API (HTTP 503 Gateway Timeout). Local SQLite storage is preserved."
                  onRetry={() => alert("Retrying synchronization with exponential backoff...")}
                />
              </CardContent>
            </Card>

            {/* Permission Denied (403) */}
            <Card>
              <CardHeader
                title="Permission Denied State (403)"
                subtitle="Enforced by database Row Level Security (RLS)."
              />
              <CardContent>
                <PermissionDenied requiredScope="HR Administrator or System Admin" />
              </CardContent>
            </Card>
          </div>
        )}
      </div>
    </AppShell>
  );
}

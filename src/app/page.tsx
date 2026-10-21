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
import {
  CheckCircle2,
  Calendar,
  Layers,
  Sparkles,
  Shield,
  FileSpreadsheet,
  Download,
  AlertCircle,
  Building,
} from "lucide-react";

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
      className: "font-mono font-medium text-slate-900",
    },
    {
      header: "Employee Name",
      accessorKey: "name",
      sortable: true,
      className: "font-semibold text-slate-800",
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
      className: "font-mono text-slate-500",
    },
  ];

  return (
    <AppShell pageTitle="HR MIS — Enterprise UI/UX System">
      <div className="space-y-6 text-left">
        {/* Tab Selector */}
        <div className="border-b border-slate-200 flex items-center justify-between">
          <nav className="flex space-x-6">
            <button
              onClick={() => setActiveTab("prototypes")}
              className={`py-3 text-xs font-bold border-b-2 transition-colors ${
                activeTab === "prototypes"
                  ? "border-slate-900 text-slate-900"
                  : "border-transparent text-slate-500 hover:text-slate-800"
              }`}
            >
              1. Operational Prototypes (Field & Admin)
            </button>
            <button
              onClick={() => setActiveTab("tokens")}
              className={`py-3 text-xs font-bold border-b-2 transition-colors ${
                activeTab === "tokens"
                  ? "border-slate-900 text-slate-900"
                  : "border-transparent text-slate-500 hover:text-slate-800"
              }`}
            >
              2. Design Tokens & Apple-Style Clarity
            </button>
            <button
              onClick={() => setActiveTab("states")}
              className={`py-3 text-xs font-bold border-b-2 transition-colors ${
                activeTab === "states"
                  ? "border-slate-900 text-slate-900"
                  : "border-transparent text-slate-500 hover:text-slate-800"
              }`}
            >
              3. State Feedback & Error Handling Lab
            </button>
          </nav>
        </div>

        {/* =========================================================================
            TAB 1: OPERATIONAL PROTOTYPES
           ========================================================================= */}
        {activeTab === "prototypes" && (
          <div className="space-y-4">
            {/* Sub-tab selection */}
            <div className="flex flex-wrap items-center gap-2 p-1 bg-slate-100 rounded-lg max-w-fit">
              <button
                onClick={() => setPrototypeSubTab("mobile_form")}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-all ${
                  prototypeSubTab === "mobile_form"
                    ? "bg-white text-slate-900 shadow-subtle font-semibold"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                📱 Mobile: Field Visit & GPS Capture Form
              </button>
              <button
                onClick={() => setPrototypeSubTab("desktop_table")}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-all ${
                  prototypeSubTab === "desktop_table"
                    ? "bg-white text-slate-900 shadow-subtle font-semibold"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                🖥️ Desktop: Employee Master Data Table
              </button>
              <button
                onClick={() => setPrototypeSubTab("manager_approval")}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-all ${
                  prototypeSubTab === "manager_approval"
                    ? "bg-white text-slate-900 shadow-subtle font-semibold"
                    : "text-slate-600 hover:text-slate-900"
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
                    <div className="p-3 bg-slate-50 border border-slate-200 rounded-md text-xs flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="text-slate-500">Employee: </span>
                        <strong className="text-slate-800">Mayank Raj (BAIF-GUJ-1042)</strong>
                      </div>
                      <div>
                        <span className="text-slate-500">Project: </span>
                        <strong className="text-slate-800">Swayamshree Project (SSP 2.0)</strong>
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
                      <span className="text-xs font-semibold text-slate-700 block mb-1">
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
                    <div className="text-[11px] text-slate-500">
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
                  <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-md text-xs text-emerald-800 flex items-center gap-2 animate-in fade-in">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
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
                    <h2 className="text-base font-bold text-slate-900">
                      Employee Master Roster (Module 1)
                    </h2>
                    <p className="text-xs text-slate-500">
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
                    <div className="grid grid-cols-2 gap-3 p-3 bg-slate-50 rounded border border-slate-200">
                      <div>
                        <span className="text-slate-500 block">Destination:</span>
                        <strong className="text-slate-800">Fatepura & Limkheda Blocks</strong>
                      </div>
                      <div>
                        <span className="text-slate-500 block">Duration:</span>
                        <strong className="text-slate-800">24 Oct – 26 Oct (3 Days)</strong>
                      </div>
                      <div>
                        <span className="text-slate-500 block">Purpose:</span>
                        <strong className="text-slate-800">Conduct SHG leadership training</strong>
                      </div>
                      <div>
                        <span className="text-slate-500 block">Estimated Expenses:</span>
                        <strong className="text-slate-800">₹3,400 (Travel & Lodging)</strong>
                      </div>
                    </div>

                    <p className="text-slate-600">
                      Planned Activities: Meet with 6 village SHG federations to review micro-grant disbursements and conduct financial literacy modules.
                    </p>

                    {actionNotice && (
                      <div className="p-3 bg-blue-50 border border-blue-200 rounded text-blue-800 flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-blue-600 shrink-0" />
                        <span>{actionNotice}</span>
                      </div>
                    )}
                  </CardContent>
                  <CardFooter>
                    <span className="text-[11px] text-slate-400">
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
            {/* Color Palette Cards */}
            <Card>
              <CardHeader
                title="Color Architecture (Understated, Restrained, High-Contrast)"
                subtitle="Apple iOS-inspired neutral clarity without glowing borders, neon accents, or glassmorphism."
              />
              <CardContent>
                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3">
                  <div className="p-3 rounded border border-slate-200 bg-white shadow-subtle">
                    <div className="w-full h-10 rounded bg-slate-900 mb-2" />
                    <div className="text-xs font-bold text-slate-900">Slate 900</div>
                    <div className="text-[10px] text-slate-400">#0f172a • Primary text/btn</div>
                  </div>
                  <div className="p-3 rounded border border-slate-200 bg-white shadow-subtle">
                    <div className="w-full h-10 rounded bg-slate-600 mb-2" />
                    <div className="text-xs font-bold text-slate-900">Slate 600</div>
                    <div className="text-[10px] text-slate-400">#475569 • Secondary labels</div>
                  </div>
                  <div className="p-3 rounded border border-slate-200 bg-white shadow-subtle">
                    <div className="w-full h-10 rounded bg-slate-100 border border-slate-200 mb-2" />
                    <div className="text-xs font-bold text-slate-900">Slate 100</div>
                    <div className="text-[10px] text-slate-400">#f1f5f9 • Muted surface</div>
                  </div>
                  <div className="p-3 rounded border border-slate-200 bg-white shadow-subtle">
                    <div className="w-full h-10 rounded bg-emerald-600 mb-2" />
                    <div className="text-xs font-bold text-slate-900">Emerald 600</div>
                    <div className="text-[10px] text-slate-400">#16a34a • Approved / Active</div>
                  </div>
                  <div className="p-3 rounded border border-slate-200 bg-white shadow-subtle">
                    <div className="w-full h-10 rounded bg-amber-500 mb-2" />
                    <div className="text-xs font-bold text-slate-900">Amber 500</div>
                    <div className="text-[10px] text-slate-400">#f59e0b • Pending / Sync</div>
                  </div>
                  <div className="p-3 rounded border border-slate-200 bg-white shadow-subtle">
                    <div className="w-full h-10 rounded bg-red-600 mb-2" />
                    <div className="text-xs font-bold text-slate-900">Red 600</div>
                    <div className="text-[10px] text-slate-400">#dc2626 • Rejected / Error</div>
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
              <CardContent className="space-y-3 divide-y divide-slate-100">
                <div className="pt-2 flex items-baseline justify-between">
                  <span className="text-2xl font-bold text-slate-900">Page Headline (24px / Bold)</span>
                  <span className="text-xs text-slate-400 font-mono">text-2xl font-bold</span>
                </div>
                <div className="pt-2 flex items-baseline justify-between">
                  <span className="text-lg font-semibold text-slate-900">Section Subtitle (18px / Semibold)</span>
                  <span className="text-xs text-slate-400 font-mono">text-lg font-semibold</span>
                </div>
                <div className="pt-2 flex items-baseline justify-between">
                  <span className="text-sm font-medium text-slate-800">Body & Table Text (14px / Regular-Medium)</span>
                  <span className="text-xs text-slate-400 font-mono">text-sm font-normal</span>
                </div>
                <div className="pt-2 flex items-baseline justify-between">
                  <span className="text-xs text-slate-600">Form Labels & Input Captions (12px / Medium)</span>
                  <span className="text-xs text-slate-400 font-mono">text-xs font-semibold</span>
                </div>
                <div className="pt-2 flex items-baseline justify-between">
                  <span className="text-[11px] text-slate-400 font-mono">Metadata & Badges (11px / Regular)</span>
                  <span className="text-xs text-slate-400 font-mono">text-[11px]</span>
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

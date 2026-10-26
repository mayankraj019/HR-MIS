"use client";

import React, { useState, useEffect, useCallback } from "react";
import { useParams, useRouter } from "next/navigation";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { AppShell } from "@/components/layout/AppShell";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { useAuth } from "@/context/AuthContext";
import { HydratedEmployeeProfile } from "@/types/employee";
import { EmployeeService } from "@/lib/services/employeeService";
import { EditEmployeeModal } from "@/components/employees/EditEmployeeModal";
import { StatusModal } from "@/components/employees/StatusModal";
import { LinkAccountModal } from "@/components/employees/LinkAccountModal";
import {
  ArrowLeft,
  Mail,
  Phone,
  MapPin,
  Briefcase,
  Layers,
  FileText,
  Clock,
  Edit,
  Power,
  Link2,
  AlertCircle,
  FolderLock,
  GitBranch,
  Building2,
  Users,
} from "lucide-react";

export default function EmployeeDetailClient() {
  const params = useParams();
  const router = useRouter();
  const { employee: currentEmp, role } = useAuth();
  const employeeId = params?.id as string;

  const [profile, setProfile] = useState<HydratedEmployeeProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Tab State
  const [activeTab, setActiveTab] = useState<"overview" | "hierarchy" | "mappings" | "documents" | "audit">("overview");

  // Modals
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [statusModalOpen, setStatusModalOpen] = useState(false);
  const [linkModalOpen, setLinkModalOpen] = useState(false);

  const isSuperAdmin = role === "SUPER_ADMIN";
  const isSelf = profile?.id === currentEmp?.id;
  const canEdit = isSuperAdmin || isSelf;

  const loadProfile = useCallback(async () => {
    if (!employeeId) return;
    try {
      setLoading(true);
      setErrorMsg(null);
      const data = await EmployeeService.fetchEmployeeById(employeeId, role || undefined);
      setProfile(data);
    } catch (err: any) {
      setErrorMsg(err.message || "Failed to load employee profile.");
    } finally {
      setLoading(false);
    }
  }, [employeeId, role]);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  return (
    <ProtectedRoute
      allowedRoles={[
        "SUPER_ADMIN",
        "PROGRAMME_MANAGER",
        "STATE_MANAGER",
        "DISTRICT_MANAGER",
        "BLOCK_MANAGER",
        "MIS_MANAGER",
        "EMPLOYEE",
      ]}
    >
      <AppShell pageTitle="Employee Profile">
        <div className="space-y-6 max-w-6xl mx-auto text-left">
          {/* Top Return Button */}
          <div className="flex items-center justify-between">
            <button
              onClick={() => router.push("/employees")}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#122F53] hover:text-[#0E2442] hover:underline"
            >
              <ArrowLeft className="w-4 h-4" />
              Back to Employee Master Directory
            </button>
          </div>

          {errorMsg ? (
            <div className="p-6 bg-red-50 border border-red-200 rounded-xl text-center text-xs text-red-800 space-y-2">
              <AlertCircle className="w-8 h-8 text-red-600 mx-auto" />
              <p className="font-semibold text-sm">Failed to Load Profile</p>
              <p>{errorMsg}</p>
              <Button size="sm" variant="outline" onClick={() => router.push("/employees")}>
                Return to Directory
              </Button>
            </div>
          ) : loading || !profile ? (
            <div className="p-12 text-center text-xs text-[#64748B] bg-white border border-[#E2E8F0] rounded-xl">
              <div className="w-6 h-6 border-2 border-[#122F53] border-t-transparent rounded-full animate-spin mx-auto mb-2" />
              Loading employee master details...
            </div>
          ) : (
            <>
              {/* Profile Header Card */}
              <div className="bg-white border border-[#CBD5E1] rounded-2xl p-6 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-6">
                <div className="flex items-start sm:items-center gap-4">
                  <div className="w-16 h-16 rounded-2xl bg-[#122F53] text-white flex items-center justify-center font-bold text-xl shrink-0">
                    {profile.full_name
                      .split(" ")
                      .map((n) => n[0])
                      .slice(0, 2)
                      .join("")
                      .toUpperCase()}
                  </div>

                  <div>
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <h1 className="text-xl font-bold text-[#122F53]">{profile.full_name}</h1>
                      <span className="font-mono text-xs font-semibold px-2.5 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200">
                        {profile.employee_code}
                      </span>
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-semibold ${
                          profile.is_active
                            ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                            : "bg-slate-100 text-slate-500 border border-slate-200"
                        }`}
                      >
                        {profile.is_active ? "ACTIVE" : "INACTIVE"}
                      </span>
                    </div>

                    <p className="text-xs text-[#64748B] mt-1 flex items-center gap-2 flex-wrap">
                      <span className="font-semibold text-[#122F53]">{profile.designation}</span>
                      <span>•</span>
                      <span>{profile.department || "Field Operations"}</span>
                      {profile.base_location && (
                        <>
                          <span>•</span>
                          <span className="flex items-center gap-1">
                            <MapPin className="w-3 h-3" />
                            {profile.base_location}
                          </span>
                        </>
                      )}
                    </p>

                    <div className="flex items-center gap-2 mt-2 flex-wrap">
                      <span className="text-[10px] font-semibold uppercase px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200">
                        Role: {profile.primary_role}
                      </span>
                      <span className="text-[10px] font-semibold uppercase px-2 py-0.5 rounded bg-slate-100 text-slate-600 border border-slate-200">
                        Contract: {profile.employment_type || "REGULAR"}
                      </span>
                      {!profile.user_id && isSuperAdmin && (
                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200">
                          Auth Login Pending
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Profile Actions */}
                <div className="flex items-center gap-2.5 flex-wrap">
                  {canEdit && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setEditModalOpen(true)}
                    >
                      <Edit className="w-3.5 h-3.5 mr-1.5" />
                      {isSelf && !isSuperAdmin ? "Edit Personal Details" : "Edit Profile"}
                    </Button>
                  )}

                  {isSuperAdmin && (
                    <>
                      <Button
                        variant={profile.is_active ? "outline" : "primary"}
                        size="sm"
                        onClick={() => setStatusModalOpen(true)}
                        className={profile.is_active ? "text-red-700 hover:bg-red-50 border-red-200" : ""}
                      >
                        <Power className="w-3.5 h-3.5 mr-1.5" />
                        {profile.is_active ? "Deactivate" : "Reactivate"}
                      </Button>

                      {!profile.user_id && (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setLinkModalOpen(true)}
                          className="text-amber-700 hover:bg-amber-50 border-amber-200"
                        >
                          <Link2 className="w-3.5 h-3.5 mr-1.5" />
                          Link Login UID
                        </Button>
                      )}
                    </>
                  )}
                </div>
              </div>

              {/* Navigation Tabs */}
              <div className="flex items-center gap-1 border-b border-[#CBD5E1] text-xs font-semibold overflow-x-auto pb-1">
                <button
                  type="button"
                  onClick={() => setActiveTab("overview")}
                  className={`px-4 py-2 rounded-t-lg transition-colors border-b-2 flex items-center gap-1.5 shrink-0 ${
                    activeTab === "overview"
                      ? "border-[#122F53] text-[#122F53] bg-white font-bold"
                      : "border-transparent text-[#64748B] hover:text-[#122F53] hover:bg-[#F1F5F9]"
                  }`}
                >
                  <Briefcase className="w-3.5 h-3.5" />
                  Overview & Identity
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab("hierarchy")}
                  className={`px-4 py-2 rounded-t-lg transition-colors border-b-2 flex items-center gap-1.5 shrink-0 ${
                    activeTab === "hierarchy"
                      ? "border-[#122F53] text-[#122F53] bg-white font-bold"
                      : "border-transparent text-[#64748B] hover:text-[#122F53] hover:bg-[#F1F5F9]"
                  }`}
                >
                  <GitBranch className="w-3.5 h-3.5" />
                  Reporting Hierarchy
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab("mappings")}
                  className={`px-4 py-2 rounded-t-lg transition-colors border-b-2 flex items-center gap-1.5 shrink-0 ${
                    activeTab === "mappings"
                      ? "border-[#122F53] text-[#122F53] bg-white font-bold"
                      : "border-transparent text-[#64748B] hover:text-[#122F53] hover:bg-[#F1F5F9]"
                  }`}
                >
                  <Layers className="w-3.5 h-3.5" />
                  Project & Geography Scope
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab("documents")}
                  className={`px-4 py-2 rounded-t-lg transition-colors border-b-2 flex items-center gap-1.5 shrink-0 ${
                    activeTab === "documents"
                      ? "border-[#122F53] text-[#122F53] bg-white font-bold"
                      : "border-transparent text-[#64748B] hover:text-[#122F53] hover:bg-[#F1F5F9]"
                  }`}
                >
                  <FolderLock className="w-3.5 h-3.5" />
                  Document Vault ({profile.documents?.length || 0})
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab("audit")}
                  className={`px-4 py-2 rounded-t-lg transition-colors border-b-2 flex items-center gap-1.5 shrink-0 ${
                    activeTab === "audit"
                      ? "border-[#122F53] text-[#122F53] bg-white font-bold"
                      : "border-transparent text-[#64748B] hover:text-[#122F53] hover:bg-[#F1F5F9]"
                  }`}
                >
                  <Clock className="w-3.5 h-3.5" />
                  Audit Lineage
                </button>
              </div>

              {/* Tab 1: Overview & Identity */}
              {activeTab === "overview" && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 animate-in fade-in duration-100">
                  {/* Card 1: Official Employment */}
                  <Card className="p-5 bg-white border border-[#E2E8F0] shadow-xs space-y-3">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-[#122F53] flex items-center gap-2">
                      <Briefcase className="w-4 h-4 text-[#122F53]" />
                      Official Employment Details
                    </h3>

                    <div className="grid grid-cols-2 gap-3 text-xs pt-1">
                      <div>
                        <span className="text-[#64748B] block text-[11px]">Employee ID</span>
                        <span className="font-mono font-bold text-[#122F53]">{profile.employee_code}</span>
                      </div>
                      <div>
                        <span className="text-[#64748B] block text-[11px]">Designation</span>
                        <span className="font-semibold text-[#122F53]">{profile.designation}</span>
                      </div>
                      <div>
                        <span className="text-[#64748B] block text-[11px]">Department</span>
                        <span className="text-[#122F53]">{profile.department || "Field Operations"}</span>
                      </div>
                      <div>
                        <span className="text-[#64748B] block text-[11px]">Primary Role</span>
                        <span className="font-semibold text-[#122F53]">{profile.primary_role}</span>
                      </div>
                      <div>
                        <span className="text-[#64748B] block text-[11px]">Employment Type</span>
                        <span className="text-[#122F53]">{profile.employment_type || "REGULAR"}</span>
                      </div>
                      <div>
                        <span className="text-[#64748B] block text-[11px]">Joining Date</span>
                        <span className="text-[#122F53]">{profile.joining_date || "Not Specified"}</span>
                      </div>
                      <div>
                        <span className="text-[#64748B] block text-[11px]">Highest Qualification</span>
                        <span className="text-[#122F53]">{profile.qualification || "Not Specified"}</span>
                      </div>
                      <div>
                        <span className="text-[#64748B] block text-[11px]">Base Location</span>
                        <span className="text-[#122F53]">{profile.base_location || "Not Specified"}</span>
                      </div>
                    </div>
                  </Card>

                  {/* Card 2: Contact & Emergency */}
                  <Card className="p-5 bg-white border border-[#E2E8F0] shadow-xs space-y-3">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-[#122F53] flex items-center gap-2">
                      <Phone className="w-4 h-4 text-[#122F53]" />
                      Contact & Emergency Details
                    </h3>

                    <div className="grid grid-cols-2 gap-3 text-xs pt-1">
                      <div>
                        <span className="text-[#64748B] block text-[11px]">Official Email</span>
                        <span className="text-[#122F53] font-medium">{profile.official_email}</span>
                      </div>
                      <div>
                        <span className="text-[#64748B] block text-[11px]">Primary Phone</span>
                        <span className="text-[#122F53] font-medium">{profile.phone_number}</span>
                      </div>
                      <div>
                        <span className="text-[#64748B] block text-[11px]">Personal Email</span>
                        <span className="text-[#122F53]">{profile.personal_email || "None"}</span>
                      </div>
                      <div>
                        <span className="text-[#64748B] block text-[11px]">Blood Group</span>
                        <span className="text-[#122F53] font-bold">{profile.blood_group || "Unknown"}</span>
                      </div>
                      <div>
                        <span className="text-[#64748B] block text-[11px]">Emergency Contact</span>
                        <span className="text-[#122F53]">{profile.emergency_contact_name || "None"}</span>
                      </div>
                      <div>
                        <span className="text-[#64748B] block text-[11px]">Emergency Phone</span>
                        <span className="text-[#122F53]">{profile.emergency_contact_phone || "None"}</span>
                      </div>
                      <div>
                        <span className="text-[#64748B] block text-[11px]">Gender</span>
                        <span className="text-[#122F53]">{profile.gender || "Not Specified"}</span>
                      </div>
                      <div>
                        <span className="text-[#64748B] block text-[11px]">Date of Birth</span>
                        <span className="text-[#122F53]">{profile.date_of_birth || "Not Specified"}</span>
                      </div>
                    </div>
                  </Card>

                  {/* Card 3: Administrative Home Geography */}
                  <Card className="p-5 bg-white border border-[#E2E8F0] shadow-xs space-y-3 md:col-span-2">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-[#122F53] flex items-center gap-2">
                      <MapPin className="w-4 h-4 text-[#122F53]" />
                      Base Administrative Geography (Gujarat)
                    </h3>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs pt-1">
                      <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
                        <span className="text-[11px] text-[#64748B] block">State</span>
                        <span className="font-semibold text-[#122F53]">Gujarat (GJ)</span>
                      </div>
                      <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
                        <span className="text-[11px] text-[#64748B] block">Primary Home District</span>
                        <span className="font-semibold text-[#122F53]">
                          {profile.home_district
                            ? `${profile.home_district.district_name} (${profile.home_district.district_code})`
                            : "State-Wide / Unassigned"}
                        </span>
                      </div>
                      <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
                        <span className="text-[11px] text-[#64748B] block">Primary Home Block</span>
                        <span className="font-semibold text-[#122F53]">
                          {profile.home_block ? profile.home_block.block_name : "District-Wide / Cluster"}
                        </span>
                      </div>
                    </div>
                  </Card>
                </div>
              )}

              {/* Tab 2: Reporting Hierarchy */}
              {activeTab === "hierarchy" && (
                <div className="space-y-6 animate-in fade-in duration-100">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {/* Reporting Manager Card */}
                    <Card className="p-5 bg-white border border-[#E2E8F0] shadow-xs space-y-3">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-[#122F53] flex items-center gap-2">
                        <GitBranch className="w-4 h-4 text-[#122F53]" />
                        Reporting Manager (Superior)
                      </h3>

                      {profile.reporting_manager ? (
                        <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-sm text-[#122F53]">
                              {profile.reporting_manager.full_name}
                            </span>
                            <span className="font-mono text-xs text-[#64748B]">
                              {profile.reporting_manager.employee_code}
                            </span>
                          </div>
                          <p className="text-xs text-[#64748B]">
                            {profile.reporting_manager.designation} [{profile.reporting_manager.primary_role}]
                          </p>
                          <div className="pt-2 border-t border-slate-200 text-xs text-[#64748B] space-y-1">
                            <div className="flex items-center gap-2">
                              <Mail className="w-3.5 h-3.5" />
                              <span>{profile.reporting_manager.official_email}</span>
                            </div>
                            <div className="flex items-center gap-2">
                              <Phone className="w-3.5 h-3.5" />
                              <span>{profile.reporting_manager.phone_number}</span>
                            </div>
                          </div>
                        </div>
                      ) : (
                        <div className="p-6 text-center text-xs text-[#64748B] bg-slate-50 border border-slate-200 rounded-xl">
                          No direct reporting manager assigned. (Top-tier administrative role)
                        </div>
                      )}
                    </Card>

                    {/* Direct Subordinates Card */}
                    <Card className="p-5 bg-white border border-[#E2E8F0] shadow-xs space-y-3">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-[#122F53] flex items-center gap-2">
                        <Users className="w-4 h-4 text-[#122F53]" />
                        Direct Reporting Team
                      </h3>

                      <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
                        <div className="flex items-baseline gap-2">
                          <span className="text-3xl font-bold text-[#122F53]">
                            {profile.direct_reports_count ?? 0}
                          </span>
                          <span className="text-xs text-[#64748B]">direct subordinate staff</span>
                        </div>
                        <p className="text-xs text-[#64748B]">
                          Attendance regularisations, tour reports, and leave approvals from these staff
                          are routed directly to this employee under BAIF approval rules.
                        </p>
                      </div>
                    </Card>
                  </div>
                </div>
              )}

              {/* Tab 3: Project & Geography Scope */}
              {activeTab === "mappings" && (
                <div className="space-y-6 animate-in fade-in duration-100">
                  {/* Projects Card */}
                  <Card className="p-5 bg-white border border-[#E2E8F0] shadow-xs space-y-3">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-[#122F53] flex items-center gap-2">
                      <Building2 className="w-4 h-4 text-[#122F53]" />
                      Assigned Funding Projects & Programmes
                    </h3>

                    {profile.project_mappings && profile.project_mappings.length > 0 ? (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs">
                          <thead>
                            <tr className="border-b border-[#E2E8F0] text-[#64748B]">
                              <th className="py-2">Project Code</th>
                              <th className="py-2">Project Name</th>
                              <th className="py-2">Role in Project</th>
                              <th className="py-2">Status</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#E2E8F0]">
                            {profile.project_mappings.map((pm) => (
                              <tr key={pm.id}>
                                <td className="py-2 font-mono font-medium text-[#122F53]">
                                  {pm.project?.project_code || "PRJ-001"}
                                </td>
                                <td className="py-2 text-[#122F53]">
                                  {pm.project?.project_name || "Swayamshree Project 2.0 (Gujarat)"}
                                </td>
                                <td className="py-2 text-[#64748B]">{pm.role_in_project}</td>
                                <td className="py-2">
                                  <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                    {pm.is_active ? "ACTIVE" : "INACTIVE"}
                                  </span>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ) : (
                      <p className="text-xs text-[#64748B]">No project mappings explicitly recorded.</p>
                    )}
                  </Card>

                  {/* Geographic Coverage Card */}
                  <Card className="p-5 bg-white border border-[#E2E8F0] shadow-xs space-y-3">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-[#122F53] flex items-center gap-2">
                      <MapPin className="w-4 h-4 text-[#122F53]" />
                      Operational Geographic Mappings
                    </h3>

                    {profile.geography_mappings && profile.geography_mappings.length > 0 ? (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs">
                          <thead>
                            <tr className="border-b border-[#E2E8F0] text-[#64748B]">
                              <th className="py-2">State</th>
                              <th className="py-2">District</th>
                              <th className="py-2">Block</th>
                              <th className="py-2">Status</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#E2E8F0]">
                            {profile.geography_mappings.map((gm) => (
                              <tr key={gm.id}>
                                <td className="py-2 text-[#122F53]">Gujarat</td>
                                <td className="py-2 text-[#122F53] font-medium">
                                  {gm.district?.district_name || "Assigned District"}
                                </td>
                                <td className="py-2 text-[#64748B]">
                                  {gm.block?.block_name || "All Blocks in District"}
                                </td>
                                <td className="py-2">
                                  <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                    ACTIVE
                                  </span>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ) : (
                      <p className="text-xs text-[#64748B]">
                        Primary coverage inherited from home district ({profile.home_district?.district_name || "All Gujarat"}).
                      </p>
                    )}
                  </Card>
                </div>
              )}

              {/* Tab 4: Documents Vault */}
              {activeTab === "documents" && (
                <Card className="p-5 bg-white border border-[#E2E8F0] shadow-xs space-y-4 animate-in fade-in duration-100">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-xs font-bold uppercase tracking-wider text-[#122F53] flex items-center gap-2">
                        <FolderLock className="w-4 h-4 text-[#122F53]" />
                        Associated Employee HR Documents Vault
                      </h3>
                      <p className="text-xs text-[#64748B] mt-0.5">
                        Tiered storage access governed by PostgreSQL Row Level Security (SEC-05).
                      </p>
                    </div>
                  </div>

                  {profile.documents && profile.documents.length > 0 ? (
                    <div className="divide-y divide-[#E2E8F0]">
                      {profile.documents.map((doc) => (
                        <div key={doc.id} className="py-3 flex items-center justify-between gap-4 text-xs">
                          <div className="flex items-center gap-3">
                            <div className="w-8 h-8 rounded-lg bg-slate-100 text-[#122F53] flex items-center justify-center shrink-0">
                              <FileText className="w-4 h-4" />
                            </div>
                            <div>
                              <p className="font-semibold text-[#122F53]">{doc.document_title}</p>
                              <div className="flex items-center gap-2 text-[11px] text-[#64748B]">
                                <span>Type: {doc.document_type}</span>
                                <span>•</span>
                                <span>Uploaded: {new Date(doc.created_at).toLocaleDateString()}</span>
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-2">
                            <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200">
                              {doc.classification_tier}
                            </span>
                            <span className="text-xs text-slate-400 font-mono">
                              {(doc.file_size_bytes / 1024).toFixed(1)} KB
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="p-8 text-center text-xs text-[#64748B] bg-slate-50 border border-slate-200 rounded-xl">
                      <FolderLock className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                      <p className="font-semibold text-[#122F53]">No Associated Documents Found</p>
                      <p className="text-[11px] text-[#64748B] mt-0.5">
                        No KYC or credential documents have been uploaded for this employee.
                      </p>
                    </div>
                  )}
                </Card>
              )}

              {/* Tab 5: Audit Lineage */}
              {activeTab === "audit" && (
                <Card className="p-5 bg-white border border-[#E2E8F0] shadow-xs space-y-4 animate-in fade-in duration-100">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-xs font-bold uppercase tracking-wider text-[#122F53] flex items-center gap-2">
                        <Clock className="w-4 h-4 text-[#122F53]" />
                        Immutable Audit Trail Lineage (system_activity_logs)
                      </h3>
                      <p className="text-xs text-[#64748B] mt-0.5">
                        PostgreSQL trigger-generated activity records with PII redaction (SEC-04).
                      </p>
                    </div>
                  </div>

                  <div className="border-l-2 border-[#122F53] ml-3 pl-4 space-y-4 text-xs">
                    <div className="relative">
                      <div className="w-2.5 h-2.5 rounded-full bg-[#122F53] absolute -left-[21px] top-1" />
                      <p className="font-bold text-[#122F53]">Profile Created & Registered in Master</p>
                      <p className="text-[11px] text-[#64748B]">
                        Timestamp: {new Date(profile.created_at).toLocaleString()}
                      </p>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Action: <span className="font-mono">INSERT</span> | Authoritative Record ID:{" "}
                        <span className="font-mono">{profile.id}</span>
                      </p>
                    </div>

                    <div className="relative">
                      <div className="w-2.5 h-2.5 rounded-full bg-emerald-600 absolute -left-[21px] top-1" />
                      <p className="font-bold text-[#122F53]">Latest Profile Reconciliation</p>
                      <p className="text-[11px] text-[#64748B]">
                        Timestamp: {new Date(profile.updated_at).toLocaleString()}
                      </p>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Status: <span className="font-semibold text-emerald-700">{profile.is_active ? "ACTIVE" : "INACTIVE"}</span>
                      </p>
                    </div>
                  </div>
                </Card>
              )}
            </>
          )}
        </div>

        {/* Modals */}
        <EditEmployeeModal
          isOpen={editModalOpen}
          onClose={() => setEditModalOpen(false)}
          onSuccess={loadProfile}
          employee={profile}
          isSelf={isSelf && !isSuperAdmin}
        />

        <StatusModal
          isOpen={statusModalOpen}
          onClose={() => setStatusModalOpen(false)}
          onSuccess={loadProfile}
          employee={profile}
        />

        <LinkAccountModal
          isOpen={linkModalOpen}
          onClose={() => setLinkModalOpen(false)}
          onSuccess={loadProfile}
          employee={profile}
        />
      </AppShell>
    </ProtectedRoute>
  );
}

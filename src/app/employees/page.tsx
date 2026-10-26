"use client";

import React, { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { AppShell } from "@/components/layout/AppShell";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Select } from "@/components/ui/Select";
import { useAuth } from "@/context/AuthContext";
import { EmployeeRow } from "@/types/employee";
import { EmployeeService } from "@/lib/services/employeeService";
import { CreateEmployeeModal } from "@/components/employees/CreateEmployeeModal";
import { EditEmployeeModal } from "@/components/employees/EditEmployeeModal";
import { StatusModal } from "@/components/employees/StatusModal";
import { LinkAccountModal } from "@/components/employees/LinkAccountModal";
import {
  Users,
  UserPlus,
  Search,
  RefreshCw,
  Download,
  Eye,
  Edit,
  Power,
  Link2,
  ChevronLeft,
  ChevronRight,
  Info,
} from "lucide-react";

export default function EmployeeMasterDirectoryPage() {
  const router = useRouter();
  const { employee: currentEmp, role } = useAuth();

  // Directory State
  const [employees, setEmployees] = useState<EmployeeRow[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(true);

  // Filters and Pagination
  const [searchQuery, setSearchQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "ACTIVE" | "INACTIVE">("ALL");
  const [departmentFilter, setDepartmentFilter] = useState("ALL");
  const [employmentTypeFilter, setEmploymentTypeFilter] = useState("ALL");
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 10;

  // Modals State
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [statusModalOpen, setStatusModalOpen] = useState(false);
  const [linkModalOpen, setLinkModalOpen] = useState(false);
  const [selectedEmp, setSelectedEmp] = useState<EmployeeRow | null>(null);

  const isSuperAdmin = role === "SUPER_ADMIN";
  const isMisManager = role === "MIS_MANAGER";
  const isIndividualEmployee = role === "EMPLOYEE";

  const loadEmployees = useCallback(async () => {
    try {
      setLoading(true);
      const res = await EmployeeService.fetchEmployees(
        {
          searchQuery,
          roleFilter,
          statusFilter,
          departmentFilter,
          employmentTypeFilter,
          page: currentPage,
          pageSize,
        },
        role || undefined
      );
      setEmployees(res.data);
      setTotalCount(res.totalCount);
    } catch (err) {
      console.error("Failed to fetch employees:", err);
    } finally {
      setLoading(false);
    }
  }, [searchQuery, roleFilter, statusFilter, departmentFilter, employmentTypeFilter, currentPage, role]);

  useEffect(() => {
    loadEmployees();
  }, [loadEmployees]);

  // Export CSV Handler (scoped & PII-masked)
  const handleExportCSV = () => {
    if (employees.length === 0) return;

    const headers = [
      "Employee ID",
      "Full Name",
      "Designation",
      "Department",
      "Role",
      "Official Email",
      "Phone Number",
      "Employment Type",
      "Status",
      "Joining Date",
    ];

    const rows = employees.map((e) => [
      `"${e.employee_code}"`,
      `"${e.full_name}"`,
      `"${e.designation}"`,
      `"${e.department || ""}"`,
      `"${e.primary_role}"`,
      `"${e.official_email}"`,
      `"${e.phone_number}"`,
      `"${e.employment_type || ""}"`,
      `"${e.is_active ? "ACTIVE" : "INACTIVE"}"`,
      `"${e.joining_date || ""}"`,
    ]);

    const csvContent =
      "data:text/csv;charset=utf-8," +
      [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute(
      "download",
      `baif_employees_${role}_${new Date().toISOString().split("T")[0]}.csv`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const totalPages = Math.ceil(totalCount / pageSize) || 1;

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
      <AppShell pageTitle="Employee Master Directory">
        <div className="space-y-6 max-w-7xl mx-auto text-left">
          {/* Header Card */}
          <div className="bg-white border border-[#CBD5E1] rounded-2xl p-6 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-xl bg-[#EAF1F8] text-[#122F53] flex items-center justify-center shrink-0">
                <Users className="w-6 h-6" />
              </div>
              <div>
                <h1 className="text-lg font-bold text-[#122F53]">
                  Authoritative Employee Master Directory
                </h1>
                <p className="text-xs text-[#64748B] mt-0.5">
                  Single source of truth for organizational identities, designations, reporting lines, and project mappings.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2.5 flex-wrap">
              <Button
                variant="outline"
                size="sm"
                onClick={loadEmployees}
                disabled={loading}
              >
                <RefreshCw className={`w-3.5 h-3.5 mr-1.5 ${loading ? "animate-spin" : ""}`} />
                Refresh
              </Button>

              <Button
                variant="outline"
                size="sm"
                onClick={handleExportCSV}
                disabled={employees.length === 0}
              >
                <Download className="w-3.5 h-3.5 mr-1.5" />
                Export CSV {isMisManager && "(Masked PII)"}
              </Button>

              {isSuperAdmin && (
                <Button
                  size="sm"
                  onClick={() => setCreateModalOpen(true)}
                  className="bg-[#122F53] hover:bg-[#0E2442]"
                >
                  <UserPlus className="w-4 h-4 mr-1.5" />
                  Add Employee
                </Button>
              )}
            </div>
          </div>

          {/* Quick Metrics Bar */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <Card className="p-4 bg-white border border-[#E2E8F0] shadow-xs">
              <span className="text-[10px] font-bold text-[#64748B] uppercase tracking-wider">
                Total In Scope
              </span>
              <div className="flex items-baseline gap-2 mt-1">
                <span className="text-2xl font-bold text-[#122F53]">{totalCount}</span>
                <span className="text-xs text-[#64748B]">profiles</span>
              </div>
            </Card>

            <Card className="p-4 bg-white border border-[#E2E8F0] shadow-xs">
              <span className="text-[10px] font-bold text-[#64748B] uppercase tracking-wider">
                Active Staff
              </span>
              <div className="flex items-baseline gap-2 mt-1">
                <span className="text-2xl font-bold text-emerald-700">
                  {employees.filter((e) => e.is_active).length}
                </span>
                <span className="text-xs text-emerald-600">operational</span>
              </div>
            </Card>

            <Card className="p-4 bg-white border border-[#E2E8F0] shadow-xs">
              <span className="text-[10px] font-bold text-[#64748B] uppercase tracking-wider">
                Inactive / Suspended
              </span>
              <div className="flex items-baseline gap-2 mt-1">
                <span className="text-2xl font-bold text-slate-500">
                  {employees.filter((e) => !e.is_active).length}
                </span>
                <span className="text-xs text-slate-400">soft-archived</span>
              </div>
            </Card>

            <Card className="p-4 bg-white border border-[#E2E8F0] shadow-xs">
              <span className="text-[10px] font-bold text-[#64748B] uppercase tracking-wider">
                Viewer Authorization
              </span>
              <div className="flex items-baseline gap-2 mt-1">
                <span className="text-xs font-bold text-[#122F53] uppercase">{role}</span>
                <span className="text-[11px] text-[#64748B]">
                  {isSuperAdmin ? "Org-Wide" : "Scoped"}
                </span>
              </div>
            </Card>
          </div>

          {/* Employee Single View Banner */}
          {isIndividualEmployee && (
            <div className="p-4 bg-[#EAF1F8] border border-[#CBD5E1] rounded-xl flex items-center justify-between text-xs text-[#122F53]">
              <div className="flex items-center gap-2">
                <Info className="w-4 h-4 text-[#122F53]" />
                <span>
                  <strong>Individual Employee Access:</strong> You are viewing your personal master record.
                  Official employment attributes are immutable.
                </span>
              </div>
              {currentEmp && (
                <Button
                  size="sm"
                  onClick={() => router.push(`/employees/${currentEmp.id}`)}
                >
                  View Full Profile
                </Button>
              )}
            </div>
          )}

          {/* Filters & Search Toolbar */}
          <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 shadow-subtle space-y-3">
            <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
              <div className="relative flex-1 max-w-md">
                <Search className="w-4 h-4 text-[#122F53] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  placeholder="Search by name, employee code, email, designation..."
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setCurrentPage(1);
                  }}
                  className="w-full h-9 pl-9 pr-3 text-xs bg-[#F8FAFC] border border-[#E2E8F0] rounded-md focus:outline-none focus:ring-1 focus:ring-[#122F53] focus:border-[#122F53] focus:bg-white placeholder:text-[#64748B] transition-colors"
                />
              </div>

              {/* Filter Dropdowns */}
              <div className="flex items-center gap-2 flex-wrap">
                <Select
                  value={roleFilter}
                  onChange={(e) => {
                    setRoleFilter(e.target.value);
                    setCurrentPage(1);
                  }}
                  className="w-36 text-xs h-9"
                >
                  <option value="ALL">All Roles</option>
                  <option value="SUPER_ADMIN">SUPER_ADMIN</option>
                  <option value="PROGRAMME_MANAGER">PROGRAMME_MANAGER</option>
                  <option value="STATE_MANAGER">STATE_MANAGER</option>
                  <option value="DISTRICT_MANAGER">DISTRICT_MANAGER</option>
                  <option value="BLOCK_MANAGER">BLOCK_MANAGER</option>
                  <option value="MIS_MANAGER">MIS_MANAGER</option>
                  <option value="EMPLOYEE">EMPLOYEE</option>
                </Select>

                <Select
                  value={statusFilter}
                  onChange={(e) => {
                    setStatusFilter(e.target.value as any);
                    setCurrentPage(1);
                  }}
                  className="w-32 text-xs h-9"
                >
                  <option value="ALL">All Status</option>
                  <option value="ACTIVE">Active</option>
                  <option value="INACTIVE">Inactive</option>
                </Select>

                <Select
                  value={employmentTypeFilter}
                  onChange={(e) => {
                    setEmploymentTypeFilter(e.target.value);
                    setCurrentPage(1);
                  }}
                  className="w-36 text-xs h-9"
                >
                  <option value="ALL">All Contract Types</option>
                  <option value="REGULAR">Regular</option>
                  <option value="CONTRACTUAL">Contractual</option>
                  <option value="CONSULTANT">Consultant</option>
                  <option value="INTERN">Intern</option>
                  <option value="PROBATIONARY">Probationary</option>
                </Select>

                <Select
                  value={departmentFilter}
                  onChange={(e) => {
                    setDepartmentFilter(e.target.value);
                    setCurrentPage(1);
                  }}
                  className="w-36 text-xs h-9"
                >
                  <option value="ALL">All Departments</option>
                  <option value="Field Operations">Field Operations</option>
                  <option value="Programme Management">Programme Management</option>
                  <option value="Natural Resource Management">NRM</option>
                  <option value="Livestock & Dairy">Livestock & Dairy</option>
                  <option value="Monitoring & Evaluation">MIS</option>
                  <option value="Finance & Accounts">Finance & Accounts</option>
                  <option value="Human Resources">HR & Admin</option>
                </Select>
              </div>
            </div>
          </div>

          {/* Employee Master DataTable */}
          <div className="bg-white border border-[#E2E8F0] rounded-xl shadow-subtle overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[11px] font-bold text-[#64748B] uppercase tracking-wider">
                    <th className="py-3 px-4">Employee ID</th>
                    <th className="py-3 px-4">Name & Contact</th>
                    <th className="py-3 px-4">Designation & Department</th>
                    <th className="py-3 px-4">Primary Role</th>
                    <th className="py-3 px-4">Type</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0] text-xs">
                  {loading ? (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-[#64748B]">
                        <div className="flex items-center justify-center gap-2">
                          <RefreshCw className="w-4 h-4 animate-spin text-[#122F53]" />
                          <span>Loading authorized employee records...</span>
                        </div>
                      </td>
                    </tr>
                  ) : employees.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-10 text-center text-[#64748B]">
                        <Users className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                        <p className="font-semibold text-[#122F53]">No Employee Profiles Found</p>
                        <p className="text-xs text-[#64748B] mt-0.5">
                          No employee records match the selected scope and criteria.
                        </p>
                      </td>
                    </tr>
                  ) : (
                    employees.map((emp) => (
                      <tr
                        key={emp.id}
                        className="hover:bg-[#F8FAFC] transition-colors cursor-pointer"
                        onClick={() => router.push(`/employees/${emp.id}`)}
                      >
                        {/* Employee Code */}
                        <td className="py-3.5 px-4 font-mono font-semibold text-[#122F53]">
                          {emp.employee_code}
                          {!emp.user_id && (
                            <span className="block text-[10px] text-amber-600 font-sans font-normal">
                              Unlinked Login
                            </span>
                          )}
                        </td>

                        {/* Name & Contact */}
                        <td className="py-3.5 px-4">
                          <div className="font-semibold text-[#122F53]">{emp.full_name}</div>
                          <div className="text-[11px] text-[#64748B]">{emp.official_email}</div>
                          <div className="text-[11px] text-[#64748B]">{emp.phone_number}</div>
                        </td>

                        {/* Designation & Department */}
                        <td className="py-3.5 px-4">
                          <div className="font-medium text-[#122F53]">{emp.designation}</div>
                          <div className="text-[11px] text-[#64748B]">
                            {emp.department || "Field Operations"}
                          </div>
                          {emp.base_location && (
                            <div className="text-[10px] text-slate-400">{emp.base_location}</div>
                          )}
                        </td>

                        {/* Primary Role */}
                        <td className="py-3.5 px-4">
                          <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-100 text-slate-800 border border-slate-200">
                            {emp.primary_role}
                          </span>
                        </td>

                        {/* Employment Type */}
                        <td className="py-3.5 px-4 text-[#64748B]">
                          {emp.employment_type || "REGULAR"}
                        </td>

                        {/* Status */}
                        <td className="py-3.5 px-4">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                              emp.is_active
                                ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                                : "bg-slate-100 text-slate-500 border border-slate-200"
                            }`}
                          >
                            {emp.is_active ? "ACTIVE" : "INACTIVE"}
                          </span>
                        </td>

                        {/* Actions */}
                        <td
                          className="py-3.5 px-4 text-right"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              title="View Full Profile"
                              onClick={() => router.push(`/employees/${emp.id}`)}
                              className="p-1.5 rounded text-[#64748B] hover:text-[#122F53] hover:bg-[#EAF1F8] transition-colors"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>

                            {(isSuperAdmin || emp.id === currentEmp?.id) && (
                              <button
                                title="Edit Profile"
                                onClick={() => {
                                  setSelectedEmp(emp);
                                  setEditModalOpen(true);
                                }}
                                className="p-1.5 rounded text-[#64748B] hover:text-[#122F53] hover:bg-[#EAF1F8] transition-colors"
                              >
                                <Edit className="w-3.5 h-3.5" />
                              </button>
                            )}

                            {isSuperAdmin && (
                              <>
                                <button
                                  title={emp.is_active ? "Deactivate Account" : "Reactivate Account"}
                                  onClick={() => {
                                    setSelectedEmp(emp);
                                    setStatusModalOpen(true);
                                  }}
                                  className={`p-1.5 rounded transition-colors ${
                                    emp.is_active
                                      ? "text-[#64748B] hover:text-red-700 hover:bg-red-50"
                                      : "text-[#64748B] hover:text-emerald-700 hover:bg-emerald-50"
                                  }`}
                                >
                                  <Power className="w-3.5 h-3.5" />
                                </button>

                                {!emp.user_id && (
                                  <button
                                    title="Link Auth Account"
                                    onClick={() => {
                                      setSelectedEmp(emp);
                                      setLinkModalOpen(true);
                                    }}
                                    className="p-1.5 rounded text-amber-600 hover:bg-amber-50 transition-colors"
                                  >
                                    <Link2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination Toolbar */}
            <div className="p-4 border-t border-[#E2E8F0] flex items-center justify-between text-xs text-[#64748B]">
              <div>
                Showing page <span className="font-semibold text-[#122F53]">{currentPage}</span> of{" "}
                <span className="font-semibold text-[#122F53]">{totalPages}</span> (
                {totalCount} total employees)
              </div>
              <div className="flex items-center gap-1.5">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  disabled={currentPage <= 1 || loading}
                >
                  <ChevronLeft className="w-3.5 h-3.5 mr-1" />
                  Previous
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  disabled={currentPage >= totalPages || loading}
                >
                  Next
                  <ChevronRight className="w-3.5 h-3.5 ml-1" />
                </Button>
              </div>
            </div>
          </div>
        </div>

        {/* Modals */}
        <CreateEmployeeModal
          isOpen={createModalOpen}
          onClose={() => setCreateModalOpen(false)}
          onSuccess={loadEmployees}
        />

        <EditEmployeeModal
          isOpen={editModalOpen}
          onClose={() => {
            setEditModalOpen(false);
            setSelectedEmp(null);
          }}
          onSuccess={loadEmployees}
          employee={selectedEmp}
          isSelf={selectedEmp?.id === currentEmp?.id && !isSuperAdmin}
        />

        <StatusModal
          isOpen={statusModalOpen}
          onClose={() => {
            setStatusModalOpen(false);
            setSelectedEmp(null);
          }}
          onSuccess={loadEmployees}
          employee={selectedEmp}
        />

        <LinkAccountModal
          isOpen={linkModalOpen}
          onClose={() => {
            setLinkModalOpen(false);
            setSelectedEmp(null);
          }}
          onSuccess={loadEmployees}
          employee={selectedEmp}
        />
      </AppShell>
    </ProtectedRoute>
  );
}

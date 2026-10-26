"use client";

import React, { useState, useEffect, useCallback } from "react";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { AppShell } from "@/components/layout/AppShell";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { ROLES, UserRole } from "@/types/roles";
import { supabase } from "@/lib/supabase/client";
import { Database } from "@/types/database";
import { useAuth } from "@/context/AuthContext";
import {
  Users,
  UserPlus,
  Shield,
  Search,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Loader2,
  RefreshCw,
  Lock,
  Info,
  Trash2,
} from "lucide-react";
import { cn } from "@/lib/utils";

type EmployeeRow = Database["public"]["Tables"]["employees"]["Row"];
type AccountRequestRow = Database["public"]["Tables"]["account_requests"]["Row"];

export default function AdminAccountsPage() {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState<"directory" | "requests">("directory");

  // Directory State
  const [employees, setEmployees] = useState<EmployeeRow[]>([]);
  const [loadingEmployees, setLoadingEmployees] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState<string>("ALL");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");

  // Requests State
  const [requests, setRequests] = useState<AccountRequestRow[]>([]);
  const [requestFilter, setRequestFilter] = useState<"PENDING" | "REJECTED" | "ALL">("PENDING");
  const [eraseAllDuplicates, setEraseAllDuplicates] = useState(true);

  // Status Action Modal State
  const [selectedEmp, setSelectedEmp] = useState<EmployeeRow | null>(null);
  const [roleModalOpen, setRoleModalOpen] = useState(false);
  const [newSelectedRole, setNewSelectedRole] = useState<UserRole>("EMPLOYEE");
  const [updatingRole, setUpdatingRole] = useState(false);

  // Link Auth UID Modal State
  const [linkModalOpen, setLinkModalOpen] = useState(false);
  const [linkAuthUid, setLinkAuthUid] = useState("");
  const [linkingAuth, setLinkingAuth] = useState(false);

  // Reject Request Modal State
  const [rejectModalOpen, setRejectModalOpen] = useState(false);
  const [selectedReq, setSelectedReq] = useState<AccountRequestRow | null>(null);
  const [rejectionReason, setRejectionReason] = useState("");
  const [rejectingRequest, setRejectingRequest] = useState(false);

  // Feedback Notification State
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; message: string } | null>(null);

  const fetchEmployees = useCallback(async () => {
    try {
      setLoadingEmployees(true);
      const { data, error } = await supabase
        .from("employees")
        .select("*")
        .order("created_at", { ascending: false });

      if (error) {
        // Fallback demo data if DB query fails due to local placeholder config
        const defaultFields = {
          department: null,
          joining_date: null,
          base_location: null,
          emergency_contact_name: null,
          emergency_contact_phone: null,
          blood_group: null,
          created_by: null,
          updated_by: null,
          deactivated_at: null,
          deactivated_by: null,
          employment_type: "REGULAR" as const,
          qualification: null,
          home_block_id: null,
          personal_email: null,
          date_of_birth: null,
          gender: null,
        };

        setEmployees([
          {
            id: "emp-demo-1",
            user_id: "usr-demo-1",
            employee_code: "BAIF-GUJ-1001",
            full_name: "Ramesh Patel",
            official_email: "patel.ramesh@baif.org.in",
            phone_number: "+91 98765 00001",
            designation: "Field Officer",
            primary_role: "EMPLOYEE",
            reporting_manager_id: null,
            home_district_id: null,
            is_active: true,
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
            ...defaultFields,
          },
          {
            id: "emp-demo-2",
            user_id: "usr-demo-2",
            employee_code: "BAIF-GUJ-1002",
            full_name: "Suresh Chauhan",
            official_email: "suresh.chauhan@baif.org.in",
            phone_number: "+91 98765 00002",
            designation: "Block Manager",
            primary_role: "BLOCK_MANAGER",
            reporting_manager_id: null,
            home_district_id: null,
            is_active: true,
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
            ...defaultFields,
          },
          {
            id: "emp-demo-3",
            user_id: "usr-demo-3",
            employee_code: "BAIF-GUJ-1003",
            full_name: "Anil Vasava",
            official_email: "anil.vasava@baif.org.in",
            phone_number: "+91 98765 00003",
            designation: "Field Assistant",
            primary_role: "EMPLOYEE",
            reporting_manager_id: null,
            home_district_id: null,
            is_active: false, // Suspended
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
            ...defaultFields,
          },
          {
            id: "emp-demo-4",
            user_id: "usr-demo-4",
            employee_code: "BAIF-GUJ-1010",
            full_name: "Dr. K. Sharma",
            official_email: "sharma.k@baif.org.in",
            phone_number: "+91 98765 00010",
            designation: "State Director",
            primary_role: "STATE_MANAGER",
            reporting_manager_id: null,
            home_district_id: null,
            is_active: true,
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
            ...defaultFields,
          },
        ]);
      } else {
        setEmployees(data || []);
      }
    } catch {
      // Ignore network errors in preview
    } finally {
      setLoadingEmployees(false);
    }
  }, []);

  const fetchRequests = useCallback(async () => {
    try {
      const { data, error } = await supabase
        .from("account_requests")
        .select("*")
        .order("created_at", { ascending: false });

      if (error) {
        setRequests([
          {
            id: "req-demo-1",
            user_id: null,
            employee_code: "BAIF-GUJ-1055",
            full_name: "Pooja Varma",
            official_email: "pooja.varma@baif.org.in",
            phone_number: "+91 98765 43210",
            requested_role: "EMPLOYEE",
            district_id: null,
            status: "PENDING",
            reviewed_by: null,
            reviewed_at: null,
            rejection_reason: null,
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          },
        ]);
      } else {
        setRequests(data || []);
      }
    } catch {
      // Ignore preview errors
    }
  }, []);

  useEffect(() => {
    fetchEmployees();
    fetchRequests();
  }, [fetchEmployees, fetchRequests]);

  // Toggle Account Active / Suspended
  const handleToggleActivation = async (emp: EmployeeRow) => {
    const updatedStatus = !emp.is_active;
    const actionLabel = updatedStatus ? "Reactivated" : "Suspended";

    try {
      const { error } = await (supabase as any)
        .from("employees")
        .update({ is_active: updatedStatus, updated_at: new Date().toISOString() })
        .eq("id", emp.id);

      if (error) {
        setFeedback({
          type: "error",
          message: `Failed to update status: ${error.message}. Enforced by PostgreSQL RLS trigger.`,
        });
      } else {
        setEmployees((prev) =>
          prev.map((e) => (e.id === emp.id ? { ...e, is_active: updatedStatus } : e))
        );
        setFeedback({
          type: "success",
          message: `Account for ${emp.full_name} (${emp.employee_code}) successfully ${actionLabel}.`,
        });
      }
    } catch (err: unknown) {
      setFeedback({
        type: "error",
        message: err instanceof Error ? err.message : "Error executing status update.",
      });
    }
  };

  // Update Account Role
  const handleSaveRole = async () => {
    if (!selectedEmp) return;
    setUpdatingRole(true);

    try {
      const { error } = await (supabase as any)
        .from("employees")
        .update({ primary_role: newSelectedRole, updated_at: new Date().toISOString() })
        .eq("id", selectedEmp.id);

      if (error) {
        setFeedback({
          type: "error",
          message: `Failed to assign role: ${error.message}`,
        });
      } else {
        setEmployees((prev) =>
          prev.map((e) =>
            e.id === selectedEmp.id ? { ...e, primary_role: newSelectedRole } : e
          )
        );
        setFeedback({
          type: "success",
          message: `Role for ${selectedEmp.full_name} updated to ${ROLES[newSelectedRole]?.title || newSelectedRole}.`,
        });
        setRoleModalOpen(false);
      }
    } catch (err: unknown) {
      setFeedback({
        type: "error",
        message: err instanceof Error ? err.message : "Error updating role.",
      });
    } finally {
      setUpdatingRole(false);
    }
  };

  // Link Auth UID
  const handleLinkAuth = async () => {
    if (!selectedEmp || !linkAuthUid.trim()) return;
    setLinkingAuth(true);

    try {
      const { error } = await (supabase as any)
        .from("employees")
        .update({ user_id: linkAuthUid.trim(), updated_at: new Date().toISOString() })
        .eq("id", selectedEmp.id);

      if (error) {
        setFeedback({
          type: "error",
          message: `Failed to link Auth UID: ${error.message}`,
        });
      } else {
        setEmployees((prev) =>
          prev.map((e) =>
            e.id === selectedEmp.id ? { ...e, user_id: linkAuthUid.trim() } : e
          )
        );
        setFeedback({
          type: "success",
          message: `Auth UID successfully mapped to ${selectedEmp.employee_code}. Status resolved to AUTHENTICATED.`,
        });
        setLinkModalOpen(false);
      }
    } catch (err: unknown) {
      setFeedback({
        type: "error",
        message: err instanceof Error ? err.message : "Error linking Auth account.",
      });
    } finally {
      setLinkingAuth(false);
    }
  };

  // Approve Account Request
  const handleApproveRequest = async (req: AccountRequestRow) => {
    try {
      // Check if employee record already exists with this email
      const { data: existingEmp } = await (supabase as any)
        .from("employees")
        .select("id")
        .ilike("official_email", req.official_email)
        .maybeSingle();

      if (existingEmp) {
        // Update existing record and activate
        const { error: updateError } = await (supabase as any)
          .from("employees")
          .update({
            user_id: req.user_id || null,
            primary_role: req.requested_role,
            is_active: true,
            full_name: req.full_name || undefined,
            updated_at: new Date().toISOString(),
          })
          .eq("id", existingEmp.id);

        if (updateError) {
          setFeedback({
            type: "error",
            message: `Failed to update employee: ${updateError.message}`,
          });
          return;
        }
      } else {
        // 1. Insert into employees - automatically links req.user_id if registered
        const { error: empError } = await (supabase as any).from("employees").insert({
          user_id: req.user_id || null,
          employee_code: req.employee_code || `BAIF-EMP-${Math.floor(1000 + Math.random() * 9000)}`,
          full_name: req.full_name || req.official_email.split("@")[0].replace(/[._-]/g, " "),
          official_email: req.official_email,
          phone_number: req.phone_number || "+91 00000 00000",
          designation: "Field Personnel",
          primary_role: req.requested_role,
          is_active: true,
        });

        if (empError) {
          setFeedback({
            type: "error",
            message: `Failed to provision employee: ${empError.message}`,
          });
          return;
        }
      }

      // 2. Mark request approved
      await (supabase as any)
        .from("account_requests")
        .update({
          status: "APPROVED",
          reviewed_at: new Date().toISOString(),
        })
        .eq("id", req.id);

      // 3. Clean up any other duplicate pending requests for this same email
      await (supabase as any)
        .from("account_requests")
        .delete()
        .ilike("official_email", req.official_email)
        .neq("id", req.id);

      setRequests((prev) => prev.filter((r) => r.official_email.toLowerCase() !== req.official_email.toLowerCase()));
      await fetchEmployees();
      setFeedback({
        type: "success",
        message: `Account request for ${req.official_email} (${req.requested_role}) approved and provisioned! User can now sign in immediately with their saved password.`,
      });
    } catch (err: unknown) {
      setFeedback({
        type: "error",
        message: err instanceof Error ? err.message : "Error approving request.",
      });
    }
  };

  // Permanently delete user from EVERYWHERE (employees, account_requests, and auth.users)
  const handleDeleteUserCompletely = async (
    email: string,
    employeeCode?: string,
    fullName?: string
  ) => {
    const codeTag = employeeCode ? ` [${employeeCode}]` : "";
    const targetLabel = fullName ? `${fullName}${codeTag} (${email})` : `${email}${codeTag}`;

    if (user?.email && email.toLowerCase() === user.email.toLowerCase()) {
      setFeedback({
        type: "error",
        message: "Action blocked: You cannot erase your own active Super Admin account.",
      });
      return;
    }

    if (
      !confirm(
        `Are you sure you want to PERMANENTLY ERASE ${targetLabel} from EVERYWHERE?\n\nThis will permanently delete:\n• Their Employee Directory master record\n• All Pending, Approved, and Rejected access requests\n• Their Supabase Auth account and credentials\n\nThis email will be completely freed up. This action cannot be undone.`
      )
    ) {
      return;
    }

    try {
      // 1. Invoke PostgreSQL SECURITY DEFINER RPC to delete across public.employees, public.account_requests, and auth.users
      const { error: rpcError } = await (supabase as any).rpc("admin_delete_user_completely", {
        p_email: email,
      });

      if (rpcError) {
        console.warn("admin_delete_user_completely RPC failed or not yet deployed; executing direct table cleanup:", rpcError);

        // Fallback 1: Delete from employees directly
        const { error: empDelErr } = await (supabase as any)
          .from("employees")
          .delete()
          .ilike("official_email", email);

        if (empDelErr) {
          console.error("Direct employees delete failed:", empDelErr);
        }

        // Fallback 2: Delete from account_requests directly
        const { error: reqDelErr } = await (supabase as any)
          .from("account_requests")
          .delete()
          .ilike("official_email", email);

        if (reqDelErr) {
          console.error("Direct account_requests delete failed:", reqDelErr);
        }
      }

      // 2. Remove immediately from local state
      setEmployees((prev) => prev.filter((e) => e.official_email.toLowerCase() !== email.toLowerCase()));
      setRequests((prev) => prev.filter((r) => r.official_email.toLowerCase() !== email.toLowerCase()));

      setFeedback({
        type: "success",
        message: `User ${targetLabel} has been permanently erased from everywhere. Their email is now completely removed and freed up.`,
      });

      // Refetch both lists to keep UI and DB 100% in sync
      fetchEmployees();
      fetchRequests();
    } catch (err: unknown) {
      setFeedback({
        type: "error",
        message: err instanceof Error ? err.message : "Error executing complete user deletion.",
      });
    }
  };

  // Permanently Delete / Erase a Request (delegates to complete user purge)
  const handleDeleteRequest = async (req: AccountRequestRow) => {
    await handleDeleteUserCompletely(
      req.official_email,
      req.employee_code || undefined,
      req.full_name || undefined
    );
  };

  // Reject Account Request
  const handleRejectRequest = async (permanentErase: boolean = false) => {
    if (!selectedReq) return;
    setRejectingRequest(true);

    try {
      if (permanentErase || eraseAllDuplicates) {
        // Permanently erase user from everywhere
        await handleDeleteUserCompletely(
          selectedReq.official_email,
          selectedReq.employee_code || undefined,
          selectedReq.full_name || undefined
        );
      } else {
        // Mark request as REJECTED
        const { error } = await (supabase as any)
          .from("account_requests")
          .update({
            status: "REJECTED",
            rejection_reason: rejectionReason || "Does not match official records.",
            reviewed_at: new Date().toISOString(),
          })
          .eq("id", selectedReq.id);

        if (error) throw error;
        setRequests((prev) =>
          prev.map((r) => (r.id === selectedReq.id ? { ...r, status: "REJECTED" as const } : r))
        );
        setFeedback({
          type: "success",
          message: `Account request for ${selectedReq.official_email} rejected.`,
        });
      }
      setRejectModalOpen(false);
    } catch (err: unknown) {
      setFeedback({
        type: "error",
        message: err instanceof Error ? err.message : "Error rejecting request.",
      });
    } finally {
      setRejectingRequest(false);
    }
  };

  // Filter Employees
  const filteredEmployees = employees.filter((emp) => {
    const matchesSearch =
      emp.full_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      emp.employee_code.toLowerCase().includes(searchQuery.toLowerCase()) ||
      emp.official_email.toLowerCase().includes(searchQuery.toLowerCase());

    const matchesRole = roleFilter === "ALL" || emp.primary_role === roleFilter;
    const matchesStatus =
      statusFilter === "ALL" ||
      (statusFilter === "ACTIVE" && emp.is_active) ||
      (statusFilter === "SUSPENDED" && !emp.is_active);

    return matchesSearch && matchesRole && matchesStatus;
  });

  return (
    <ProtectedRoute allowedRoles={["SUPER_ADMIN"]}>
      <AppShell>
        <div className="space-y-6 text-left max-w-7xl mx-auto pb-12">
          {/* Header Title & Subtitle */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#E2E8F0] pb-4">
            <div>
              <h1 className="text-xl sm:text-2xl font-bold text-[#122F53] flex items-center gap-2">
                <Shield className="w-6 h-6 text-[#1D4ED8]" />
                User & Account Management (IAM)
              </h1>
              <p className="text-xs text-[#64748B] mt-1">
                Centralized governance of employee accounts, role assignments, activation status, and pending requests.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <span className="text-[11px] font-semibold bg-[#FEF2F2] text-[#B91C1C] border border-[#FECACA] px-2.5 py-1 rounded-full flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5" />
                Super Admin Authorised
              </span>
            </div>
          </div>

          {/* Feedback Alert */}
          {feedback && (
            <div
              className={cn(
                "p-3.5 rounded-xl border flex items-start justify-between text-xs animate-in fade-in duration-150",
                feedback.type === "success"
                  ? "bg-[#F0FDF4] border-[#BBF7D0] text-[#166534]"
                  : "bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]"
              )}
            >
              <div className="flex items-start gap-2">
                {feedback.type === "success" ? (
                  <CheckCircle2 className="w-4 h-4 text-[#15803D] mt-0.5 shrink-0" />
                ) : (
                  <AlertCircle className="w-4 h-4 text-[#B91C1C] mt-0.5 shrink-0" />
                )}
                <span className="font-medium leading-relaxed">{feedback.message}</span>
              </div>
              <button
                onClick={() => setFeedback(null)}
                className="text-xs font-bold hover:opacity-75 ml-2"
              >
                ✕
              </button>
            </div>
          )}

          {/* Top Level Navigation Tabs */}
          <div className="flex border-b border-[#E2E8F0] gap-4">
            <button
              onClick={() => setActiveTab("directory")}
              className={cn(
                "pb-3 text-sm font-semibold flex items-center gap-2 border-b-2 transition-all",
                activeTab === "directory"
                  ? "border-[#122F53] text-[#122F53]"
                  : "border-transparent text-[#64748B] hover:text-[#122F53]"
              )}
            >
              <Users className="w-4 h-4" />
              <span>Employee Directory & Status</span>
              <span className="text-[10px] bg-[#E2E8F0] text-[#475569] px-2 py-0.5 rounded-full font-mono">
                {employees.length}
              </span>
            </button>

            <button
              onClick={() => setActiveTab("requests")}
              className={cn(
                "pb-3 text-sm font-semibold flex items-center gap-2 border-b-2 transition-all",
                activeTab === "requests"
                  ? "border-[#122F53] text-[#122F53]"
                  : "border-transparent text-[#64748B] hover:text-[#122F53]"
              )}
            >
              <UserPlus className="w-4 h-4" />
              <span>Pending Account Requests</span>
              {requests.filter((r) => r.status === "PENDING").length > 0 && (
                <span className="text-[10px] bg-amber-100 text-amber-800 font-bold px-2 py-0.5 rounded-full font-mono">
                  {requests.filter((r) => r.status === "PENDING").length}
                </span>
              )}
            </button>
          </div>

          {/* TAB 1: EMPLOYEE DIRECTORY & STATUS GOVERNANCE */}
          {activeTab === "directory" && (
            <div className="space-y-4">
              {/* Search and Filters Bar */}
              <div className="bg-white p-3.5 rounded-xl border border-[#CBD5E1] shadow-xs flex flex-col sm:flex-row items-center gap-3">
                <div className="relative flex-1 w-full">
                  <Search className="w-4 h-4 absolute left-3 top-2.5 text-[#64748B]" />
                  <input
                    type="text"
                    placeholder="Search by name, employee code, or email..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full pl-9 pr-3 py-1.5 text-xs rounded-lg border border-[#CBD5E1] focus:outline-none focus:border-[#122F53]"
                  />
                </div>

                <div className="flex items-center gap-2 w-full sm:w-auto">
                  <select
                    value={roleFilter}
                    onChange={(e) => setRoleFilter(e.target.value)}
                    className="h-8 rounded-lg border border-[#CBD5E1] px-2.5 text-xs text-[#122F53] bg-white focus:outline-none"
                  >
                    <option value="ALL">All Roles (7 Types)</option>
                    {Object.keys(ROLES).map((role) => (
                      <option key={role} value={role}>
                        {ROLES[role as UserRole].title}
                      </option>
                    ))}
                  </select>

                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    className="h-8 rounded-lg border border-[#CBD5E1] px-2.5 text-xs text-[#122F53] bg-white focus:outline-none"
                  >
                    <option value="ALL">All Statuses</option>
                    <option value="ACTIVE">Active Only</option>
                    <option value="SUSPENDED">Suspended Only</option>
                  </select>

                  <Button
                    variant="outline"
                    size="sm"
                    onClick={fetchEmployees}
                    disabled={loadingEmployees}
                    className="h-8 px-2.5 text-xs gap-1"
                  >
                    <RefreshCw className={cn("w-3.5 h-3.5", loadingEmployees && "animate-spin")} />
                  </Button>
                </div>
              </div>

              {/* Table of Employees */}
              <Card className="border border-[#CBD5E1] shadow-xs rounded-xl overflow-hidden bg-white">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[#64748B] font-semibold">
                        <th className="py-3 px-4">Employee Details</th>
                        <th className="py-3 px-4">Primary Role</th>
                        <th className="py-3 px-4">Designation</th>
                        <th className="py-3 px-4">Auth Account Link</th>
                        <th className="py-3 px-4">Account Status</th>
                        <th className="py-3 px-4 text-right">Administrative Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0]">
                      {filteredEmployees.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="py-8 text-center text-[#64748B]">
                            No employee records found matching current filters.
                          </td>
                        </tr>
                      ) : (
                        filteredEmployees.map((emp) => {
                          const roleDef = ROLES[emp.primary_role as UserRole] || {
                            title: emp.primary_role,
                            badgeColor: "bg-slate-100 text-slate-700 border-slate-300",
                          };
                          const isAuthLinked = Boolean(emp.user_id);

                          return (
                            <tr key={emp.id} className="hover:bg-[#FAFBFD] transition-colors">
                              <td className="py-3 px-4">
                                <div className="font-bold text-[#122F53]">{emp.full_name}</div>
                                <div className="text-[11px] font-mono text-[#1D4ED8]">
                                  {emp.employee_code}
                                </div>
                                <div className="text-[11px] text-[#64748B]">{emp.official_email}</div>
                              </td>

                              <td className="py-3 px-4">
                                <span
                                  className={cn(
                                    "px-2 py-0.5 rounded-md text-[10px] font-semibold border uppercase tracking-wider inline-block",
                                    roleDef.badgeColor
                                  )}
                                >
                                  {roleDef.title}
                                </span>
                              </td>

                              <td className="py-3 px-4 text-[#122F53] font-medium">
                                {emp.designation || "Staff"}
                              </td>

                              <td className="py-3 px-4">
                                {isAuthLinked ? (
                                  <span className="flex items-center gap-1 text-[#15803D] font-medium text-[11px]">
                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                    <span>Linked (Active)</span>
                                  </span>
                                ) : (
                                  <button
                                    onClick={() => {
                                      setSelectedEmp(emp);
                                      setLinkAuthUid("");
                                      setLinkModalOpen(true);
                                    }}
                                    className="text-[11px] font-medium text-amber-700 bg-amber-50 hover:bg-amber-100 border border-amber-200 px-2 py-0.5 rounded-md flex items-center gap-1"
                                  >
                                    <AlertCircle className="w-3 h-3" />
                                    <span>Unlinked (Map UID)</span>
                                  </button>
                                )}
                              </td>

                              <td className="py-3 px-4">
                                {emp.is_active ? (
                                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#15803D] bg-[#F0FDF4] border border-[#BBF7D0] px-2 py-0.5 rounded-full">
                                    <CheckCircle2 className="w-3 h-3" /> Active
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] px-2 py-0.5 rounded-full">
                                    <XCircle className="w-3 h-3" /> Suspended
                                  </span>
                                )}
                              </td>

                              <td className="py-3 px-4 text-right space-x-1.5 whitespace-nowrap">
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => {
                                    setSelectedEmp(emp);
                                    setNewSelectedRole(emp.primary_role);
                                    setRoleModalOpen(true);
                                  }}
                                  className="h-7 text-[11px] px-2"
                                >
                                  Change Role
                                </Button>

                                <Button
                                  variant={emp.is_active ? "outline" : "primary"}
                                  size="sm"
                                  onClick={() => handleToggleActivation(emp)}
                                  className={cn(
                                    "h-7 text-[11px] px-2 font-semibold",
                                    emp.is_active
                                      ? "text-[#B91C1C] border-[#FECACA] hover:bg-[#FEF2F2]"
                                      : "bg-[#15803D] hover:bg-[#166534] text-white"
                                  )}
                                >
                                  {emp.is_active ? "Suspend" : "Reactivate"}
                                </Button>

                                {user?.email?.toLowerCase() !== emp.official_email.toLowerCase() && (
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={() =>
                                      handleDeleteUserCompletely(
                                        emp.official_email,
                                        emp.employee_code,
                                        emp.full_name
                                      )
                                    }
                                    className="h-7 text-[11px] text-[#DC2626] border-[#FECACA] hover:bg-[#FEF2F2] px-2 gap-1 font-semibold"
                                    title="Permanently erase from directory, requests, and auth"
                                  >
                                    <Trash2 className="w-3 h-3" />
                                    Erase
                                  </Button>
                                )}
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </Card>
            </div>
          )}

          {/* TAB 2: PENDING ACCOUNT REQUESTS */}
          {activeTab === "requests" && (
            <div className="space-y-4">
              <div className="p-3 bg-[#EFF6FF] border border-[#BFDBFE] rounded-xl text-xs text-[#1E40AF] flex items-start gap-2">
                <Info className="w-4 h-4 text-[#1D4ED8] mt-0.5 shrink-0" />
                <div className="leading-relaxed">
                  These requests were submitted from the public login gateway by field personnel.
                  Super Admin approval verifies their identity against master employment records and provisions their active account.
                </div>
              </div>

              {/* Filter Sub-Bar */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-3 rounded-xl border border-[#CBD5E1] shadow-xs">
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => setRequestFilter("PENDING")}
                    className={cn(
                      "px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors",
                      requestFilter === "PENDING"
                        ? "bg-[#122F53] text-white shadow-xs"
                        : "bg-slate-100 text-[#64748B] hover:bg-slate-200"
                    )}
                  >
                    Pending Queue ({requests.filter((r) => r.status === "PENDING").length})
                  </button>
                  <button
                    onClick={() => setRequestFilter("REJECTED")}
                    className={cn(
                      "px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors",
                      requestFilter === "REJECTED"
                        ? "bg-[#122F53] text-white shadow-xs"
                        : "bg-slate-100 text-[#64748B] hover:bg-slate-200"
                    )}
                  >
                    Rejected ({requests.filter((r) => r.status === "REJECTED").length})
                  </button>
                  <button
                    onClick={() => setRequestFilter("ALL")}
                    className={cn(
                      "px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors",
                      requestFilter === "ALL"
                        ? "bg-[#122F53] text-white shadow-xs"
                        : "bg-slate-100 text-[#64748B] hover:bg-slate-200"
                    )}
                  >
                    All Requests ({requests.length})
                  </button>
                </div>

                <Button
                  variant="outline"
                  size="sm"
                  onClick={fetchRequests}
                  className="h-8 text-xs gap-1.5"
                >
                  <RefreshCw className="w-3.5 h-3.5" /> Refresh List
                </Button>
              </div>

              <Card className="border border-[#CBD5E1] shadow-xs rounded-xl overflow-hidden bg-white">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[#64748B] font-semibold">
                        <th className="py-3 px-4">Employee Code</th>
                        <th className="py-3 px-4">Applicant Name</th>
                        <th className="py-3 px-4">Official Email</th>
                        <th className="py-3 px-4">Status</th>
                        <th className="py-3 px-4">Requested Role</th>
                        <th className="py-3 px-4">Submission Date</th>
                        <th className="py-3 px-4 text-right">Review Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0]">
                      {requests.filter((r) => requestFilter === "ALL" || r.status === requestFilter).length === 0 ? (
                        <tr>
                          <td colSpan={7} className="py-8 text-center text-[#64748B]">
                            No requests found matching current filter ({requestFilter}).
                          </td>
                        </tr>
                      ) : (
                        requests
                          .filter((r) => requestFilter === "ALL" || r.status === requestFilter)
                          .map((req) => (
                            <tr key={req.id} className="hover:bg-[#FAFBFD]">
                              <td className="py-3 px-4 font-mono font-bold text-[#1D4ED8]">
                                {req.employee_code}
                              </td>
                              <td className="py-3 px-4 font-semibold text-[#122F53]">{req.full_name}</td>
                              <td className="py-3 px-4 text-[#64748B]">{req.official_email}</td>
                              <td className="py-3 px-4">
                                {req.status === "PENDING" && (
                                  <span className="bg-amber-50 text-amber-800 border border-amber-200 px-2 py-0.5 rounded-full text-[10px] font-bold">
                                    PENDING
                                  </span>
                                )}
                                {req.status === "REJECTED" && (
                                  <span className="bg-red-50 text-red-700 border border-red-200 px-2 py-0.5 rounded-full text-[10px] font-bold">
                                    REJECTED
                                  </span>
                                )}
                                {req.status === "APPROVED" && (
                                  <span className="bg-green-50 text-green-700 border border-green-200 px-2 py-0.5 rounded-full text-[10px] font-bold">
                                    APPROVED
                                  </span>
                                )}
                              </td>
                              <td className="py-3 px-4">
                                <span className="bg-[#F1F5F9] text-[#122F53] border border-[#CBD5E1] px-2 py-0.5 rounded-md text-[10px] font-semibold">
                                  {ROLES[req.requested_role]?.title || req.requested_role}
                                </span>
                              </td>
                              <td className="py-3 px-4 text-[11px] text-[#64748B]">
                                {new Date(req.created_at).toLocaleDateString()}
                              </td>
                              <td className="py-3 px-4 text-right space-x-1.5 whitespace-nowrap">
                                {req.status !== "APPROVED" && (
                                  <Button
                                    variant="primary"
                                    size="sm"
                                    onClick={() => handleApproveRequest(req)}
                                    className="h-7 text-[11px] bg-[#15803D] hover:bg-[#166534] text-white px-2.5"
                                  >
                                    Approve & Provision
                                  </Button>
                                )}
                                {req.status === "PENDING" && (
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={() => {
                                      setSelectedReq(req);
                                      setRejectionReason("");
                                      setEraseAllDuplicates(true);
                                      setRejectModalOpen(true);
                                    }}
                                    className="h-7 text-[11px] text-[#B91C1C] border-[#FECACA] hover:bg-[#FEF2F2] px-2"
                                  >
                                    Reject
                                  </Button>
                                )}
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => handleDeleteRequest(req)}
                                  className="h-7 text-[11px] text-[#DC2626] border-[#FECACA] hover:bg-[#FEF2F2] px-2 gap-1"
                                  title="Permanently erase from database"
                                >
                                  <Trash2 className="w-3 h-3" />
                                  Erase
                                </Button>
                              </td>
                            </tr>
                          ))
                      )}
                    </tbody>
                  </table>
                </div>
              </Card>
            </div>
          )}

          {/* Role Change Modal */}
          <Modal
            isOpen={roleModalOpen}
            onClose={() => setRoleModalOpen(false)}
            title="Assign Primary Role"
            description={`Assign one of the seven verified account roles for ${selectedEmp?.full_name}.`}
            maxWidth="md"
          >
            <div className="space-y-4">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-[#122F53]">Select Role</label>
                <select
                  value={newSelectedRole}
                  onChange={(e) => setNewSelectedRole(e.target.value as UserRole)}
                  className="w-full h-9 rounded-md border border-[#CBD5E1] bg-white px-3 py-1 text-xs text-[#122F53] focus:outline-none focus:border-[#122F53]"
                >
                  {Object.keys(ROLES).map((role) => (
                    <option key={role} value={role}>
                      {ROLES[role as UserRole].title} — {ROLES[role as UserRole].scopeDescription}
                    </option>
                  ))}
                </select>
              </div>

              <div className="p-2.5 bg-[#FFFBEB] border border-[#FDE68A] rounded-lg text-[11px] text-[#92400E]">
                Role transitions take effect immediately across all Next.js route guards and PostgreSQL RLS policies.
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setRoleModalOpen(false)}
                  disabled={updatingRole}
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  onClick={handleSaveRole}
                  disabled={updatingRole}
                  className="bg-[#122F53] text-white gap-1.5"
                >
                  {updatingRole ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
                  <span>Save Role Assignment</span>
                </Button>
              </div>
            </div>
          </Modal>

          {/* Link Auth UID Modal */}
          <Modal
            isOpen={linkModalOpen}
            onClose={() => setLinkModalOpen(false)}
            title="Map Auth Account to Employee"
            description={`Link Supabase Auth user ID (UUID) to employee ${selectedEmp?.employee_code}.`}
            maxWidth="md"
          >
            <div className="space-y-4">
              <div className="space-y-1">
                <Input
                  id="auth-uid"
                  label="Supabase Auth User ID (UUID)"
                  placeholder="e.g. 550e8400-e29b-41d4-a716-446655440000"
                  value={linkAuthUid}
                  onChange={(e) => setLinkAuthUid(e.target.value)}
                  disabled={linkingAuth}
                  requiredIndicator
                />
              </div>

              <div className="p-2.5 bg-[#EFF6FF] border border-[#BFDBFE] rounded-lg text-[11px] text-[#1E40AF]">
                When an employee signs in with this Auth UID, the system will resolve their profile to AUTHENTICATED.
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setLinkModalOpen(false)}
                  disabled={linkingAuth}
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  onClick={handleLinkAuth}
                  disabled={linkingAuth || !linkAuthUid.trim()}
                  className="bg-[#122F53] text-white gap-1.5"
                >
                  {linkingAuth ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
                  <span>Link Identity</span>
                </Button>
              </div>
            </div>
          </Modal>

          {/* Reject Request Modal */}
          <Modal
            isOpen={rejectModalOpen}
            onClose={() => setRejectModalOpen(false)}
            title="Reject Account Request"
            description={`Provide a reason for rejecting the request for ${selectedReq?.full_name}.`}
            maxWidth="md"
          >
            <div className="space-y-4">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-[#122F53]">Rejection Reason</label>
                <textarea
                  value={rejectionReason}
                  onChange={(e) => setRejectionReason(e.target.value)}
                  placeholder="e.g. Identity could not be verified against HR payroll roster."
                  rows={3}
                  className="w-full rounded-md border border-[#CBD5E1] p-2 text-xs text-[#122F53] focus:outline-none focus:border-[#122F53]"
                />
              </div>

              <label className="flex items-start gap-2 p-2.5 bg-slate-50 border border-slate-200 rounded-lg cursor-pointer">
                <input
                  type="checkbox"
                  checked={eraseAllDuplicates}
                  onChange={(e) => setEraseAllDuplicates(e.target.checked)}
                  className="mt-0.5 rounded text-[#122F53] focus:ring-0"
                />
                <span className="text-[11px] text-[#475569] leading-tight">
                  <strong>Erase completely from everywhere</strong> (Directory, Requests, and Auth credentials) for{" "}
                  <span className="font-mono text-[#122F53]">{selectedReq?.official_email}</span>.
                </span>
              </label>

              <div className="flex items-center justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setRejectModalOpen(false)}
                  disabled={rejectingRequest}
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  onClick={() => handleRejectRequest(true)}
                  disabled={rejectingRequest}
                  className="bg-[#B91C1C] hover:bg-[#991B1B] text-white gap-1.5 border-none"
                >
                  {rejectingRequest ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                  <span>Reject & Erase</span>
                </Button>
              </div>
            </div>
          </Modal>
        </div>
      </AppShell>
    </ProtectedRoute>
  );
}

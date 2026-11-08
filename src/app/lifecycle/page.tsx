"use client";

import React, { useState, useEffect, useCallback } from "react";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { AppShell } from "@/components/layout/AppShell";
import { useAuth } from "@/context/AuthContext";
import { Card, CardContent } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import {
  UserCheck,
  UserX,
  UserPlus,
  CheckCircle2,
  RefreshCw,
  CheckSquare,
  Square,
  ShieldAlert,
  History,
  AlertCircle,
} from "lucide-react";
import { OnboardingService } from "@/lib/services/onboardingService";
import { ExitService } from "@/lib/services/exitService";
import {
  OnboardingCaseRecord,
  EmployeeExitCaseRecord,
  LifecycleTransitionRecord,
} from "@/types/lifecycle";
import { supabase } from "@/lib/supabase/client";

export default function LifecycleManagementPage() {
  const { role, activeRole } = useAuth();
  const currentRole = (activeRole || role || "EMPLOYEE") as string;
  const isSuperAdmin = currentRole === "SUPER_ADMIN";

  const [activeTab, setActiveTab] = useState<"onboarding" | "exit" | "history">("onboarding");

  // Onboarding Data
  const [onboardingCases, setOnboardingCases] = useState<OnboardingCaseRecord[]>([]);
  const [selectedOnboardingCase, setSelectedOnboardingCase] = useState<OnboardingCaseRecord | null>(null);

  // Exit Data
  const [exitCases, setExitCases] = useState<EmployeeExitCaseRecord[]>([]);
  const [selectedExitCase, setSelectedExitCase] = useState<EmployeeExitCaseRecord | null>(null);

  // History Data
  const [historyRecords, setHistoryRecords] = useState<LifecycleTransitionRecord[]>([]);

  // Loading & Feedback
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [actionLoading, setActionLoading] = useState(false);

  // Modals
  const [isOnboardingModalOpen, setIsOnboardingModalOpen] = useState(false);
  const [isExitModalOpen, setIsExitModalOpen] = useState(false);
  const [isActivationModalOpen, setIsActivationModalOpen] = useState(false);
  const [isDeactivationModalOpen, setIsDeactivationModalOpen] = useState(false);
  const [actionTargetEmpId, setActionTargetEmpId] = useState<string>("");
  const [actionReason, setActionReason] = useState<string>("");

  // New Onboarding Form State
  const [newOnboardingEmpId, setNewOnboardingEmpId] = useState("");
  const [newOnboardingJoinDate, setNewOnboardingJoinDate] = useState(new Date().toISOString().split("T")[0]);
  const [newOnboardingDesignation, setNewOnboardingDesignation] = useState("");
  const [newOnboardingDept, setNewOnboardingDept] = useState("Field Operations");

  // New Exit Form State
  const [newExitEmpId, setNewExitEmpId] = useState("");
  const [newExitResignDate, setNewExitResignDate] = useState(new Date().toISOString().split("T")[0]);
  const [newExitLWD, setNewExitLWD] = useState(new Date().toISOString().split("T")[0]);
  const [newExitReason, setNewExitReason] = useState("");

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      if (activeTab === "onboarding") {
        const cases = await OnboardingService.getOnboardingCases();
        setOnboardingCases(cases);
        if (selectedOnboardingCase) {
          const updated = cases.find((c) => c.id === selectedOnboardingCase.id);
          if (updated) setSelectedOnboardingCase(updated);
        }
      } else if (activeTab === "exit") {
        const cases = await ExitService.getExitCases();
        setExitCases(cases);
        if (selectedExitCase) {
          const updated = cases.find((c) => c.id === selectedExitCase.id);
          if (updated) setSelectedExitCase(updated);
        }
      } else if (activeTab === "history") {
        const { data, error: histErr } = await (supabase as any)
          .from("employee_lifecycle_transitions")
          .select(`
            id,
            employee_id,
            transition_type,
            previous_status,
            new_status,
            reason,
            performed_by_id,
            created_at,
            performed_by:employees!employee_lifecycle_transitions_performed_by_id_fkey(
              id,
              full_name,
              employee_code
            )
          `)
          .order("created_at", { ascending: false })
          .limit(50);

        if (histErr) throw histErr;
        setHistoryRecords(data || []);
      }
    } catch (err: any) {
      setError(err.message || "Failed to load lifecycle records.");
    } finally {
      setLoading(false);
    }
  }, [activeTab, selectedOnboardingCase, selectedExitCase]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Handle Checklist Item Toggle
  const handleToggleChecklist = async (itemId: string, currentState: boolean) => {
    try {
      setActionLoading(true);
      setError(null);
      await OnboardingService.updateChecklistItem({
        item_id: itemId,
        is_completed: !currentState,
      });
      loadData();
    } catch (err: any) {
      setError(err.message || "Failed to update checklist item.");
    } finally {
      setActionLoading(false);
    }
  };

  // Handle Complete Onboarding
  const handleCompleteOnboarding = async (caseId: string) => {
    try {
      setActionLoading(true);
      setError(null);
      await OnboardingService.completeOnboarding(caseId);
      setSuccessMsg("Onboarding marked as COMPLETED. Account activation can now be authorized.");
      loadData();
    } catch (err: any) {
      setError(err.message || "Failed to complete onboarding.");
    } finally {
      setActionLoading(false);
    }
  };

  // Handle Account Activation
  const handleActivateAccount = async () => {
    if (!actionTargetEmpId) return;
    try {
      setActionLoading(true);
      setError(null);
      await OnboardingService.activateAccount(actionTargetEmpId, actionReason);
      setSuccessMsg("Employee account activated successfully.");
      setIsActivationModalOpen(false);
      setActionReason("");
      loadData();
    } catch (err: any) {
      setError(err.message || "Failed to activate employee account.");
    } finally {
      setActionLoading(false);
    }
  };

  // Handle Clearance Item Toggle
  const handleToggleClearance = async (itemId: string, currentState: boolean) => {
    try {
      setActionLoading(true);
      setError(null);
      await ExitService.signClearanceItem({
        item_id: itemId,
        is_cleared: !currentState,
      });
      loadData();
    } catch (err: any) {
      setError(err.message || "Failed to update clearance item.");
    } finally {
      setActionLoading(false);
    }
  };

  // Handle Complete Exit
  const handleCompleteExit = async (caseId: string) => {
    try {
      setActionLoading(true);
      setError(null);
      await ExitService.completeExit(caseId);
      setSuccessMsg("Exit case marked as COMPLETED. Account can now be deactivated.");
      loadData();
    } catch (err: any) {
      setError(err.message || "Failed to complete exit case.");
    } finally {
      setActionLoading(false);
    }
  };

  // Handle Account Deactivation
  const handleDeactivateAccount = async () => {
    if (!actionTargetEmpId) return;
    try {
      setActionLoading(true);
      setError(null);
      await ExitService.deactivateAccount(actionTargetEmpId, actionReason);
      setSuccessMsg("Employee account deactivated. Access revoked and historical data preserved.");
      setIsDeactivationModalOpen(false);
      setActionReason("");
      loadData();
    } catch (err: any) {
      setError(err.message || "Failed to deactivate employee account.");
    } finally {
      setActionLoading(false);
    }
  };

  // Handle New Onboarding Submission
  const handleInitiateOnboardingSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setActionLoading(true);
      setError(null);
      await OnboardingService.initiateOnboarding({
        employee_id: newOnboardingEmpId.trim(),
        joining_date: newOnboardingJoinDate,
        designation: newOnboardingDesignation.trim(),
        department: newOnboardingDept.trim(),
      });
      setSuccessMsg("Onboarding case initiated successfully.");
      setIsOnboardingModalOpen(false);
      setNewOnboardingEmpId("");
      setNewOnboardingDesignation("");
      loadData();
    } catch (err: any) {
      setError(err.message || "Failed to initiate onboarding case.");
    } finally {
      setActionLoading(false);
    }
  };

  // Handle New Exit Submission
  const handleInitiateExitSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setActionLoading(true);
      setError(null);
      await ExitService.initiateExit({
        employee_id: newExitEmpId.trim(),
        resignation_date: newExitResignDate,
        last_working_day: newExitLWD,
        exit_reason: newExitReason.trim() || undefined,
      });
      setSuccessMsg("Exit case initiated successfully.");
      setIsExitModalOpen(false);
      setNewExitEmpId("");
      setNewExitReason("");
      loadData();
    } catch (err: any) {
      setError(err.message || "Failed to initiate exit case.");
    } finally {
      setActionLoading(false);
    }
  };

  return (
    <ProtectedRoute allowedRoles={["SUPER_ADMIN", "PROGRAMME_MANAGER", "STATE_MANAGER", "DISTRICT_MANAGER"]}>
      <AppShell>
        <div className="p-6 space-y-6 max-w-7xl mx-auto">
          {/* Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-gray-200">
            <div>
              <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
                <UserCheck className="w-7 h-7 text-indigo-600" />
                Employee Lifecycle & Access Management
              </h1>
              <p className="text-sm text-gray-600 mt-1">
                Audited onboarding workflows, departmental exit clearances, and role-based account access control.
              </p>
            </div>
            <div className="flex items-center gap-3">
              <Button
                variant="outline"
                size="sm"
                onClick={loadData}
                disabled={loading}
                className="flex items-center gap-1.5"
              >
                <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
                Refresh
              </Button>
              {activeTab === "onboarding" && (
                <Button
                  size="sm"
                  onClick={() => setIsOnboardingModalOpen(true)}
                  className="flex items-center gap-1.5 bg-indigo-600 hover:bg-indigo-700 text-white"
                >
                  <UserPlus className="w-4 h-4" />
                  Initiate Onboarding
                </Button>
              )}
              {activeTab === "exit" && (
                <Button
                  size="sm"
                  onClick={() => setIsExitModalOpen(true)}
                  className="flex items-center gap-1.5 bg-rose-600 hover:bg-rose-700 text-white"
                >
                  <UserX className="w-4 h-4" />
                  Initiate Exit
                </Button>
              )}
            </div>
          </div>

          {/* Feedback Alerts */}
          {error && (
            <div className="p-4 bg-red-50 border border-red-200 rounded-lg flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-red-600 mt-0.5 shrink-0" />
              <div className="flex-1 text-sm text-red-700">{error}</div>
              <button onClick={() => setError(null)} className="text-red-400 hover:text-red-600">×</button>
            </div>
          )}
          {successMsg && (
            <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-lg flex items-start gap-3">
              <CheckCircle2 className="w-5 h-5 text-emerald-600 mt-0.5 shrink-0" />
              <div className="flex-1 text-sm text-emerald-700">{successMsg}</div>
              <button onClick={() => setSuccessMsg(null)} className="text-emerald-400 hover:text-emerald-600">×</button>
            </div>
          )}

          {/* Navigation Tabs */}
          <div className="flex border-b border-gray-200">
            <button
              onClick={() => {
                setActiveTab("onboarding");
                setSelectedOnboardingCase(null);
              }}
              className={`py-3 px-6 text-sm font-medium border-b-2 transition-colors flex items-center gap-2 ${
                activeTab === "onboarding"
                  ? "border-indigo-600 text-indigo-600"
                  : "border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300"
              }`}
            >
              <UserPlus className="w-4 h-4" />
              Onboarding Pipeline ({onboardingCases.length})
            </button>
            <button
              onClick={() => {
                setActiveTab("exit");
                setSelectedExitCase(null);
              }}
              className={`py-3 px-6 text-sm font-medium border-b-2 transition-colors flex items-center gap-2 ${
                activeTab === "exit"
                  ? "border-rose-600 text-rose-600"
                  : "border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300"
              }`}
            >
              <UserX className="w-4 h-4" />
              Exit Management ({exitCases.length})
            </button>
            <button
              onClick={() => setActiveTab("history")}
              className={`py-3 px-6 text-sm font-medium border-b-2 transition-colors flex items-center gap-2 ${
                activeTab === "history"
                  ? "border-indigo-600 text-indigo-600"
                  : "border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300"
              }`}
            >
              <History className="w-4 h-4" />
              Lifecycle Audit Trail
            </button>
          </div>

          {/* Tab 1: Onboarding Cases */}
          {activeTab === "onboarding" && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Cases List */}
              <div className="lg:col-span-1 space-y-3">
                <h3 className="text-xs uppercase font-semibold text-gray-500 tracking-wider">
                  Active Onboarding Cases
                </h3>
                {loading ? (
                  <div className="p-8 text-center text-gray-400">Loading pipeline...</div>
                ) : onboardingCases.length === 0 ? (
                  <div className="p-8 text-center text-gray-500 bg-white border border-gray-200 rounded-lg">
                    No onboarding cases found.
                  </div>
                ) : (
                  onboardingCases.map((c) => (
                    <div
                      key={c.id}
                      onClick={() => setSelectedOnboardingCase(c)}
                      className={`p-4 bg-white border rounded-lg cursor-pointer transition-all ${
                        selectedOnboardingCase?.id === c.id
                          ? "border-indigo-500 ring-2 ring-indigo-100"
                          : "border-gray-200 hover:border-gray-300"
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1">
                        <span className="font-semibold text-gray-900 text-sm">
                          {c.employee?.full_name || "Employee"}
                        </span>
                        <span className="text-xs px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 font-medium">
                          {c.status}
                        </span>
                      </div>
                      <div className="text-xs text-gray-500 space-y-0.5">
                        <p>{c.designation} • {c.department || "Operations"}</p>
                        <p>Joining: {c.joining_date}</p>
                        <p className="flex items-center gap-1 mt-1">
                          Account: {c.employee?.is_active ? (
                            <span className="text-emerald-600 font-medium">Active</span>
                          ) : (
                            <span className="text-amber-600 font-medium">Inactive / Pending Activation</span>
                          )}
                        </p>
                      </div>
                    </div>
                  ))
                )}
              </div>

              {/* Case Details & Checklist */}
              <div className="lg:col-span-2">
                {selectedOnboardingCase ? (
                  <Card>
                    <CardContent className="p-6 space-y-6">
                      <div className="flex items-start justify-between border-b border-gray-100 pb-4">
                        <div>
                          <h2 className="text-lg font-bold text-gray-900">
                            {selectedOnboardingCase.employee?.full_name} ({selectedOnboardingCase.employee?.employee_code})
                          </h2>
                          <p className="text-xs text-gray-500 mt-0.5">
                            Role: {selectedOnboardingCase.approved_role} • Joining Date: {selectedOnboardingCase.joining_date}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          {selectedOnboardingCase.status !== "COMPLETED" && (
                            <Button
                              size="sm"
                              onClick={() => handleCompleteOnboarding(selectedOnboardingCase.id)}
                              disabled={actionLoading}
                              className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5 mr-1" />
                              Complete Onboarding
                            </Button>
                          )}
                          {isSuperAdmin && !selectedOnboardingCase.employee?.is_active && (
                            <Button
                              size="sm"
                              onClick={() => {
                                setActionTargetEmpId(selectedOnboardingCase.employee_id);
                                setIsActivationModalOpen(true);
                              }}
                              className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs"
                            >
                              <ShieldAlert className="w-3.5 h-3.5 mr-1" />
                              Authorize Activation
                            </Button>
                          )}
                        </div>
                      </div>

                      {/* Checklist Section */}
                      <div className="space-y-3">
                        <div className="flex items-center justify-between">
                          <h3 className="text-sm font-semibold text-gray-900 flex items-center gap-2">
                            <CheckSquare className="w-4 h-4 text-indigo-600" />
                            Mandatory Onboarding Checklist
                          </h3>
                          <span className="text-xs text-gray-500">
                            {selectedOnboardingCase.checklist_items?.filter((i) => i.is_completed).length || 0} of{" "}
                            {selectedOnboardingCase.checklist_items?.length || 0} completed
                          </span>
                        </div>

                        <div className="border border-gray-200 rounded-lg divide-y divide-gray-100 bg-gray-50">
                          {selectedOnboardingCase.checklist_items?.map((item) => (
                            <div
                              key={item.id}
                              className="p-3 flex items-center justify-between hover:bg-white transition-colors"
                            >
                              <div className="flex items-center gap-3">
                                <button
                                  type="button"
                                  onClick={() => handleToggleChecklist(item.id, item.is_completed)}
                                  disabled={actionLoading || selectedOnboardingCase.status === "COMPLETED"}
                                  className="text-gray-500 hover:text-indigo-600 disabled:opacity-50"
                                >
                                  {item.is_completed ? (
                                    <CheckSquare className="w-5 h-5 text-emerald-600" />
                                  ) : (
                                    <Square className="w-5 h-5 text-gray-400" />
                                  )}
                                </button>
                                <div>
                                  <p
                                    className={`text-sm font-medium ${
                                      item.is_completed ? "text-gray-500 line-through" : "text-gray-900"
                                    }`}
                                  >
                                    {item.title}
                                    {item.is_mandatory && (
                                      <span className="text-rose-500 ml-1 text-xs">*</span>
                                    )}
                                  </p>
                                  {item.completed_at && (
                                    <p className="text-xs text-gray-400">
                                      Signed off on {new Date(item.completed_at).toLocaleDateString()}
                                    </p>
                                  )}
                                </div>
                              </div>
                              <span className="text-xs font-mono px-2 py-0.5 rounded bg-gray-200 text-gray-700">
                                {item.item_code}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                ) : (
                  <div className="p-12 text-center text-gray-400 border border-dashed border-gray-200 rounded-lg">
                    Select an onboarding case from the left panel to review checklist and authorization details.
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Tab 2: Exit Management */}
          {activeTab === "exit" && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Exit Cases List */}
              <div className="lg:col-span-1 space-y-3">
                <h3 className="text-xs uppercase font-semibold text-gray-500 tracking-wider">
                  Employee Exit Cases
                </h3>
                {loading ? (
                  <div className="p-8 text-center text-gray-400">Loading exit cases...</div>
                ) : exitCases.length === 0 ? (
                  <div className="p-8 text-center text-gray-500 bg-white border border-gray-200 rounded-lg">
                    No exit cases recorded.
                  </div>
                ) : (
                  exitCases.map((c) => (
                    <div
                      key={c.id}
                      onClick={() => setSelectedExitCase(c)}
                      className={`p-4 bg-white border rounded-lg cursor-pointer transition-all ${
                        selectedExitCase?.id === c.id
                          ? "border-rose-500 ring-2 ring-rose-100"
                          : "border-gray-200 hover:border-gray-300"
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1">
                        <span className="font-semibold text-gray-900 text-sm">
                          {c.employee?.full_name || "Employee"}
                        </span>
                        <span className="text-xs px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 font-medium">
                          {c.status}
                        </span>
                      </div>
                      <div className="text-xs text-gray-500 space-y-0.5">
                        <p>LWD: {c.last_working_day}</p>
                        <p>Notice Period: {c.notice_period_days} days</p>
                        <p className="flex items-center gap-1 mt-1">
                          Account: {c.employee?.is_active ? (
                            <span className="text-emerald-600 font-medium">Active</span>
                          ) : (
                            <span className="text-gray-500 font-medium">Deactivated</span>
                          )}
                        </p>
                      </div>
                    </div>
                  ))
                )}
              </div>

              {/* Exit Details & Clearance Sign-offs */}
              <div className="lg:col-span-2">
                {selectedExitCase ? (
                  <Card>
                    <CardContent className="p-6 space-y-6">
                      <div className="flex items-start justify-between border-b border-gray-100 pb-4">
                        <div>
                          <h2 className="text-lg font-bold text-gray-900">
                            {selectedExitCase.employee?.full_name} ({selectedExitCase.employee?.employee_code})
                          </h2>
                          <p className="text-xs text-gray-500 mt-0.5">
                            Resignation: {selectedExitCase.resignation_date} • Last Working Day: {selectedExitCase.last_working_day}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          {selectedExitCase.status !== "COMPLETED" && (
                            <Button
                              size="sm"
                              onClick={() => handleCompleteExit(selectedExitCase.id)}
                              disabled={actionLoading}
                              className="bg-rose-600 hover:bg-rose-700 text-white text-xs"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5 mr-1" />
                              Complete Exit Case
                            </Button>
                          )}
                          {selectedExitCase.employee?.is_active && (
                            <Button
                              size="sm"
                              onClick={() => {
                                setActionTargetEmpId(selectedExitCase.employee_id);
                                setIsDeactivationModalOpen(true);
                              }}
                              className="bg-gray-800 hover:bg-gray-900 text-white text-xs"
                            >
                              <UserX className="w-3.5 h-3.5 mr-1" />
                              Deactivate Account
                            </Button>
                          )}
                        </div>
                      </div>

                      {/* Clearance Items Section */}
                      <div className="space-y-4">
                        <h3 className="text-sm font-semibold text-gray-900 flex items-center gap-2">
                          <CheckSquare className="w-4 h-4 text-rose-600" />
                          Departmental, Financial & Administrative Clearances
                        </h3>

                        <div className="space-y-2">
                          {["DEPARTMENT", "FINANCE", "ADMINISTRATION"].map((dept) => {
                            const deptItems = selectedExitCase.clearance_items?.filter((i) => i.department === dept) || [];
                            return (
                              <div key={dept} className="border border-gray-200 rounded-lg p-3 bg-white">
                                <h4 className="text-xs font-semibold uppercase text-gray-500 mb-2">
                                  {dept} Clearance
                                </h4>
                                <div className="space-y-2">
                                  {deptItems.map((item) => (
                                    <div key={item.id} className="flex items-center justify-between text-sm">
                                      <div className="flex items-center gap-2">
                                        <button
                                          type="button"
                                          onClick={() => handleToggleClearance(item.id, item.is_cleared)}
                                          disabled={actionLoading || selectedExitCase.status === "COMPLETED"}
                                          className="text-gray-500 hover:text-rose-600 disabled:opacity-50"
                                        >
                                          {item.is_cleared ? (
                                            <CheckSquare className="w-4 h-4 text-emerald-600" />
                                          ) : (
                                            <Square className="w-4 h-4 text-gray-400" />
                                          )}
                                        </button>
                                        <span className={item.is_cleared ? "text-gray-500 line-through" : "text-gray-900"}>
                                          {item.item_description}
                                        </span>
                                      </div>
                                      {item.cleared_at && (
                                        <span className="text-xs text-gray-400">
                                          Cleared {new Date(item.cleared_at).toLocaleDateString()}
                                        </span>
                                      )}
                                    </div>
                                  ))}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                ) : (
                  <div className="p-12 text-center text-gray-400 border border-dashed border-gray-200 rounded-lg">
                    Select an exit case from the left panel to review clearance progress.
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Tab 3: Lifecycle Audit Trail */}
          {activeTab === "history" && (
            <div className="bg-white border border-gray-200 rounded-lg shadow-sm overflow-hidden">
              <table className="w-full text-left text-sm text-gray-600">
                <thead className="bg-gray-50 text-xs uppercase font-semibold text-gray-700 border-b border-gray-200">
                  <tr>
                    <th className="px-4 py-3">Timestamp</th>
                    <th className="px-4 py-3">Transition Event</th>
                    <th className="px-4 py-3">Employee ID</th>
                    <th className="px-4 py-3">Status Change</th>
                    <th className="px-4 py-3">Reason</th>
                    <th className="px-4 py-3">Performed By</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200">
                  {historyRecords.map((rec) => (
                    <tr key={rec.id} className="hover:bg-gray-50">
                      <td className="px-4 py-3 text-xs text-gray-500">
                        {new Date(rec.created_at).toLocaleString()}
                      </td>
                      <td className="px-4 py-3 font-semibold text-xs text-indigo-700">
                        {rec.transition_type}
                      </td>
                      <td className="px-4 py-3 text-xs font-mono">{rec.employee_id.substring(0, 8)}...</td>
                      <td className="px-4 py-3 text-xs">
                        <span className="text-gray-500">{rec.previous_status || "NONE"}</span> →{" "}
                        <span className="font-medium text-gray-900">{rec.new_status}</span>
                      </td>
                      <td className="px-4 py-3 text-xs">{rec.reason || "—"}</td>
                      <td className="px-4 py-3 text-xs">
                        {rec.performed_by ? rec.performed_by.full_name : "System / Super Admin"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Initiation Modal: Onboarding */}
          {isOnboardingModalOpen && (
            <Modal isOpen={isOnboardingModalOpen} onClose={() => setIsOnboardingModalOpen(false)} title="Initiate Employee Onboarding">
              <form onSubmit={handleInitiateOnboardingSubmit} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Employee UUID *</label>
                  <Input
                    type="text"
                    required
                    placeholder="e.g. 20000000-0000-0000-0000-000000000001"
                    value={newOnboardingEmpId}
                    onChange={(e) => setNewOnboardingEmpId(e.target.value)}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Joining Date *</label>
                  <Input
                    type="date"
                    required
                    value={newOnboardingJoinDate}
                    onChange={(e) => setNewOnboardingJoinDate(e.target.value)}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Designation *</label>
                  <Input
                    type="text"
                    required
                    placeholder="e.g. Senior Project Executive"
                    value={newOnboardingDesignation}
                    onChange={(e) => setNewOnboardingDesignation(e.target.value)}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Department</label>
                  <Input
                    type="text"
                    value={newOnboardingDept}
                    onChange={(e) => setNewOnboardingDept(e.target.value)}
                  />
                </div>
                <div className="flex justify-end gap-2 pt-4 border-t border-gray-100">
                  <Button type="button" variant="outline" onClick={() => setIsOnboardingModalOpen(false)}>Cancel</Button>
                  <Button type="submit" disabled={actionLoading} className="bg-indigo-600 hover:bg-indigo-700 text-white">
                    {actionLoading ? "Initiating..." : "Initiate Onboarding"}
                  </Button>
                </div>
              </form>
            </Modal>
          )}

          {/* Initiation Modal: Exit */}
          {isExitModalOpen && (
            <Modal isOpen={isExitModalOpen} onClose={() => setIsExitModalOpen(false)} title="Initiate Employee Exit">
              <form onSubmit={handleInitiateExitSubmit} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Employee UUID *</label>
                  <Input
                    type="text"
                    required
                    placeholder="e.g. 20000000-0000-0000-0000-000000000001"
                    value={newExitEmpId}
                    onChange={(e) => setNewExitEmpId(e.target.value)}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Resignation Date *</label>
                  <Input
                    type="date"
                    required
                    value={newExitResignDate}
                    onChange={(e) => setNewExitResignDate(e.target.value)}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Last Working Day *</label>
                  <Input
                    type="date"
                    required
                    value={newExitLWD}
                    onChange={(e) => setNewExitLWD(e.target.value)}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Exit Reason / Notes</label>
                  <Input
                    type="text"
                    placeholder="e.g. Higher education / career relocation"
                    value={newExitReason}
                    onChange={(e) => setNewExitReason(e.target.value)}
                  />
                </div>
                <div className="flex justify-end gap-2 pt-4 border-t border-gray-100">
                  <Button type="button" variant="outline" onClick={() => setIsExitModalOpen(false)}>Cancel</Button>
                  <Button type="submit" disabled={actionLoading} className="bg-rose-600 hover:bg-rose-700 text-white">
                    {actionLoading ? "Initiating..." : "Initiate Exit"}
                  </Button>
                </div>
              </form>
            </Modal>
          )}

          {/* Activation Confirmation Modal */}
          {isActivationModalOpen && (
            <Modal isOpen={isActivationModalOpen} onClose={() => setIsActivationModalOpen(false)} title="Authorize Account Activation">
              <div className="space-y-4">
                <p className="text-sm text-gray-600">
                  Activating this employee account grants access to authorized project records, attendance, and reporting.
                </p>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Activation Reason / Authorization Note</label>
                  <Input
                    type="text"
                    placeholder="e.g. Onboarding verified and background cleared"
                    value={actionReason}
                    onChange={(e) => setActionReason(e.target.value)}
                  />
                </div>
                <div className="flex justify-end gap-2 pt-4 border-t border-gray-100">
                  <Button variant="outline" onClick={() => setIsActivationModalOpen(false)}>Cancel</Button>
                  <Button onClick={handleActivateAccount} disabled={actionLoading} className="bg-indigo-600 hover:bg-indigo-700 text-white">
                    {actionLoading ? "Activating..." : "Confirm Activation"}
                  </Button>
                </div>
              </div>
            </Modal>
          )}

          {/* Deactivation Confirmation Modal */}
          {isDeactivationModalOpen && (
            <Modal isOpen={isDeactivationModalOpen} onClose={() => setIsDeactivationModalOpen(false)} title="Confirm Account Deactivation">
              <div className="space-y-4">
                <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-800">
                  Deactivating this account will immediately revoke all application and storage access tokens. All historical attendance, work plans, and audit records remain permanently preserved.
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Deactivation Reason / Clearance Reference</label>
                  <Input
                    type="text"
                    placeholder="e.g. Exit clearance completed and relieving letter issued"
                    value={actionReason}
                    onChange={(e) => setActionReason(e.target.value)}
                  />
                </div>
                <div className="flex justify-end gap-2 pt-4 border-t border-gray-100">
                  <Button variant="outline" onClick={() => setIsDeactivationModalOpen(false)}>Cancel</Button>
                  <Button onClick={handleDeactivateAccount} disabled={actionLoading} className="bg-rose-600 hover:bg-rose-700 text-white">
                    {actionLoading ? "Deactivating..." : "Confirm Deactivation"}
                  </Button>
                </div>
              </div>
            </Modal>
          )}
        </div>
      </AppShell>
    </ProtectedRoute>
  );
}

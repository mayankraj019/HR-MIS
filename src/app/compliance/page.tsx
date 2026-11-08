"use client";

import React, { useState, useEffect, useCallback } from "react";
import { useAuth } from "@/context/AuthContext";
import { ComplianceService } from "@/lib/services/complianceService";
import {
  ComplianceRuleRecord,
  ComplianceExemptionRecord,
  ComplianceEvaluationRecord,
  ComplianceSummary,
  SubmissionType,
  ExemptionType,
} from "@/types/compliance";
import {
  ShieldAlert,
  CheckCircle2,
  AlertTriangle,
  Clock,
  FileCheck2,
  Filter,
  Plus,
  RefreshCw,
  Search,
  Calendar,
  XCircle,
  AlertCircle,
} from "lucide-react";

export default function CompliancePage() {
  const { employee, role } = useAuth();
  const isManager = role && role !== "EMPLOYEE";
  const isSuperOrState = role === "SUPER_ADMIN" || role === "STATE_MANAGER" || role === "PROGRAMME_MANAGER";

  // Tab State
  const [activeTab, setActiveTab] = useState<"exceptions" | "evaluations" | "exemptions" | "rules">("exceptions");

  // Data State
  const [summary, setSummary] = useState<ComplianceSummary>({
    totalApplicable: 0,
    compliantCount: 0,
    missingCount: 0,
    incompleteCount: 0,
    overdueCount: 0,
    exemptCount: 0,
    complianceRate: 100,
  });
  const [exceptions, setExceptions] = useState<ComplianceEvaluationRecord[]>([]);
  const [evaluations, setEvaluations] = useState<ComplianceEvaluationRecord[]>([]);
  const [exemptions, setExemptions] = useState<ComplianceExemptionRecord[]>([]);
  const [rules, setRules] = useState<ComplianceRuleRecord[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [actionLoading, setActionLoading] = useState<boolean>(false);

  // Filters
  const [selectedType, setSelectedType] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState<string>("");

  // Modal State
  const [showExemptionModal, setShowExemptionModal] = useState<boolean>(false);
  const [showRuleModal, setShowRuleModal] = useState<boolean>(false);
  const [modalError, setModalError] = useState<string>("");

  // Form State: Exemption
  const [exemptionForm, setExemptionForm] = useState<{
    employee_id: string;
    submission_type: SubmissionType | "ALL";
    start_date: string;
    end_date: string;
    reason: string;
    exemption_type: ExemptionType;
  }>({
    employee_id: "",
    submission_type: "ALL",
    start_date: new Date().toISOString().split("T")[0],
    end_date: new Date(Date.now() + 7 * 86400000).toISOString().split("T")[0],
    reason: "",
    exemption_type: "ADMINISTRATIVE_EXEMPTION",
  });

  // Form State: Rule
  const [ruleForm, setRuleForm] = useState<{
    rule_code: string;
    title: string;
    description: string;
    submission_type: SubmissionType;
    frequency: "DAILY" | "WEEKLY" | "MONTHLY" | "EVENT_DRIVEN";
    deadline_time: string;
    grace_period_hours: number;
    effective_from: string;
  }>({
    rule_code: "",
    title: "",
    description: "",
    submission_type: "ATTENDANCE",
    frequency: "DAILY",
    deadline_time: "23:59:59",
    grace_period_hours: 12,
    effective_from: new Date().toISOString().split("T")[0],
  });

  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      const filters = !isManager && employee?.id ? { employee_id: employee.id } : undefined;

      const [summaryData, exceptionsData, evaluationsData, exemptionsData, rulesData] = await Promise.all([
        ComplianceService.getComplianceSummary(filters),
        ComplianceService.getComplianceExceptions(filters),
        ComplianceService.getEvaluations(filters),
        ComplianceService.getExemptions(filters ? { employee_id: filters.employee_id } : undefined),
        ComplianceService.getRules(),
      ]);

      setSummary(summaryData);
      setExceptions(exceptionsData);
      setEvaluations(evaluationsData);
      setExemptions(exemptionsData);
      setRules(rulesData);
    } catch (err) {
      console.error("Failed to load compliance data:", err);
    } finally {
      setLoading(false);
    }
  }, [employee?.id, isManager]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleCreateExemption = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalError("");
    try {
      setActionLoading(true);
      await ComplianceService.createExemption(exemptionForm);
      setShowExemptionModal(false);
      await fetchData();
    } catch (err: any) {
      setModalError(err.message || "Failed to create exemption.");
    } finally {
      setActionLoading(false);
    }
  };

  const handleCreateRule = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalError("");
    try {
      setActionLoading(true);
      await ComplianceService.createRule(ruleForm);
      setShowRuleModal(false);
      await fetchData();
    } catch (err: any) {
      setModalError(err.message || "Failed to create rule.");
    } finally {
      setActionLoading(false);
    }
  };

  const handleRevokeExemption = async (id: string) => {
    if (!confirm("Are you sure you want to revoke this compliance exemption?")) return;
    try {
      setActionLoading(true);
      await ComplianceService.revokeExemption(id);
      await fetchData();
    } catch (err: any) {
      alert(err.message || "Failed to revoke exemption.");
    } finally {
      setActionLoading(false);
    }
  };

  // Filtered Exceptions
  const filteredExceptions = exceptions.filter((item) => {
    const matchesType = selectedType === "ALL" || item.submission_type === selectedType;
    const matchesSearch =
      searchQuery === "" ||
      item.employee?.full_name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.employee?.employee_code?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.explanation_reason?.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesType && matchesSearch;
  });

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-[#E2E8F0]">
        <div>
          <h1 className="text-2xl font-bold text-[#122F53] flex items-center gap-2">
            <ShieldAlert className="w-6 h-6 text-[#122F53]" />
            HR Compliance Monitoring
          </h1>
          <p className="text-sm text-[#64748B] mt-1">
            Automated monitoring of mandatory submissions, reporting deadlines, and exceptions.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={fetchData}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#122F53] bg-[#EAF1F8] hover:bg-[#D5E4F2] rounded-lg transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>

          {isManager && (
            <button
              type="button"
              onClick={() => {
                setModalError("");
                setShowExemptionModal(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#122F53] hover:bg-[#0E2442] rounded-lg transition-colors shadow-xs"
            >
              <Plus className="w-3.5 h-3.5" />
              Grant Exemption
            </button>
          )}

          {isSuperOrState && (
            <button
              type="button"
              onClick={() => {
                setModalError("");
                setShowRuleModal(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#122F53] border border-[#CBD5E1] bg-white hover:bg-[#F8FAFC] rounded-lg transition-colors shadow-xs"
            >
              <Plus className="w-3.5 h-3.5 text-[#122F53]" />
              Add Rule
            </button>
          )}
        </div>
      </div>

      {/* KPI Summary Tiles */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 sm:gap-4">
        {/* Compliance Rate */}
        <div className="bg-white p-4 rounded-xl border border-[#E2E8F0] shadow-xs">
          <div className="text-[11px] font-bold text-[#64748B] uppercase tracking-wider">Compliance Rate</div>
          <div className="mt-2 flex items-baseline gap-2">
            <span
              className={`text-2xl font-black ${
                summary.complianceRate >= 80 ? "text-emerald-700" : summary.complianceRate >= 50 ? "text-amber-600" : "text-rose-600"
              }`}
            >
              {summary.complianceRate}%
            </span>
          </div>
          <div className="mt-1 text-[11px] text-[#64748B]">{summary.totalApplicable} applicable total</div>
        </div>

        {/* Compliant Submissions */}
        <div className="bg-white p-4 rounded-xl border border-[#E2E8F0] shadow-xs">
          <div className="text-[11px] font-bold text-emerald-700 uppercase tracking-wider flex items-center gap-1">
            <CheckCircle2 className="w-3.5 h-3.5" />
            Compliant
          </div>
          <div className="mt-2 text-2xl font-black text-[#122F53]">{summary.compliantCount}</div>
          <div className="mt-1 text-[11px] text-[#64748B]">Met required deadline</div>
        </div>

        {/* Overdue */}
        <div className="bg-white p-4 rounded-xl border border-[#E2E8F0] shadow-xs">
          <div className="text-[11px] font-bold text-rose-700 uppercase tracking-wider flex items-center gap-1">
            <Clock className="w-3.5 h-3.5" />
            Overdue
          </div>
          <div className="mt-2 text-2xl font-black text-rose-600">{summary.overdueCount}</div>
          <div className="mt-1 text-[11px] text-[#64748B]">Grace period passed</div>
        </div>

        {/* Incomplete */}
        <div className="bg-white p-4 rounded-xl border border-[#E2E8F0] shadow-xs">
          <div className="text-[11px] font-bold text-amber-700 uppercase tracking-wider flex items-center gap-1">
            <AlertTriangle className="w-3.5 h-3.5" />
            Incomplete
          </div>
          <div className="mt-2 text-2xl font-black text-amber-600">{summary.incompleteCount}</div>
          <div className="mt-1 text-[11px] text-[#64748B]">Missing outputs / draft</div>
        </div>

        {/* Missing */}
        <div className="bg-white p-4 rounded-xl border border-[#E2E8F0] shadow-xs">
          <div className="text-[11px] font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1">
            <XCircle className="w-3.5 h-3.5" />
            Missing
          </div>
          <div className="mt-2 text-2xl font-black text-slate-700">{summary.missingCount}</div>
          <div className="mt-1 text-[11px] text-[#64748B]">No record logged</div>
        </div>

        {/* Exempt */}
        <div className="bg-white p-4 rounded-xl border border-[#E2E8F0] shadow-xs">
          <div className="text-[11px] font-bold text-blue-700 uppercase tracking-wider flex items-center gap-1">
            <FileCheck2 className="w-3.5 h-3.5" />
            Exempt
          </div>
          <div className="mt-2 text-2xl font-black text-blue-700">{summary.exemptCount}</div>
          <div className="mt-1 text-[11px] text-[#64748B]">Approved tour/leave</div>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex items-center gap-2 border-b border-[#E2E8F0] overflow-x-auto">
        <button
          type="button"
          onClick={() => setActiveTab("exceptions")}
          className={`px-4 py-2 text-xs font-bold rounded-t-lg transition-colors border-b-2 flex items-center gap-2 whitespace-nowrap ${
            activeTab === "exceptions"
              ? "border-[#122F53] text-[#122F53] bg-[#F8FAFC]"
              : "border-transparent text-[#64748B] hover:text-[#122F53]"
          }`}
        >
          <AlertCircle className="w-4 h-4 text-rose-600" />
          Actionable Exceptions ({exceptions.length})
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("evaluations")}
          className={`px-4 py-2 text-xs font-bold rounded-t-lg transition-colors border-b-2 flex items-center gap-2 whitespace-nowrap ${
            activeTab === "evaluations"
              ? "border-[#122F53] text-[#122F53] bg-[#F8FAFC]"
              : "border-transparent text-[#64748B] hover:text-[#122F53]"
          }`}
        >
          <Calendar className="w-4 h-4" />
          All Evaluations ({evaluations.length})
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("exemptions")}
          className={`px-4 py-2 text-xs font-bold rounded-t-lg transition-colors border-b-2 flex items-center gap-2 whitespace-nowrap ${
            activeTab === "exemptions"
              ? "border-[#122F53] text-[#122F53] bg-[#F8FAFC]"
              : "border-transparent text-[#64748B] hover:text-[#122F53]"
          }`}
        >
          <FileCheck2 className="w-4 h-4 text-blue-600" />
          Approved Exemptions ({exemptions.length})
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("rules")}
          className={`px-4 py-2 text-xs font-bold rounded-t-lg transition-colors border-b-2 flex items-center gap-2 whitespace-nowrap ${
            activeTab === "rules"
              ? "border-[#122F53] text-[#122F53] bg-[#F8FAFC]"
              : "border-transparent text-[#64748B] hover:text-[#122F53]"
          }`}
        >
          <ShieldAlert className="w-4 h-4 text-[#122F53]" />
          Rule Catalog ({rules.length})
        </button>
      </div>

      {/* Tab 1: Actionable Exceptions */}
      {activeTab === "exceptions" && (
        <div className="space-y-4">
          {/* Filters Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-3 rounded-xl border border-[#E2E8F0]">
            <div className="flex items-center gap-2">
              <Filter className="w-4 h-4 text-[#64748B]" />
              <select
                aria-label="Filter by Submission Type"
                value={selectedType}
                onChange={(e) => setSelectedType(e.target.value)}
                className="text-xs font-medium border border-[#CBD5E1] rounded-lg px-2.5 py-1.5 bg-white text-[#122F53] focus:outline-none focus:ring-1 focus:ring-[#122F53]"
              >
                <option value="ALL">All Submission Types</option>
                <option value="ATTENDANCE">Attendance</option>
                <option value="DAILY_ACTIVITY">Daily Activity (DAR)</option>
                <option value="WORK_PLAN">Work Plan</option>
                <option value="TOUR_REPORT">Tour Report</option>
              </select>
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search by employee or reason..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="text-xs pl-8 pr-3 py-1.5 border border-[#CBD5E1] rounded-lg w-full sm:w-64 focus:outline-none focus:ring-1 focus:ring-[#122F53]"
              />
            </div>
          </div>

          {/* Exceptions Table */}
          {loading ? (
            <div className="py-12 text-center text-[#64748B] text-sm">Loading compliance exceptions...</div>
          ) : filteredExceptions.length === 0 ? (
            <div className="bg-white rounded-xl border border-[#E2E8F0] p-12 text-center">
              <CheckCircle2 className="w-10 h-10 text-emerald-600 mx-auto mb-2" />
              <h3 className="text-sm font-bold text-[#122F53]">Zero Compliance Violations</h3>
              <p className="text-xs text-[#64748B] mt-1">
                All submissions within authorized scope meet reporting deadlines.
              </p>
            </div>
          ) : (
            <div className="bg-white rounded-xl border border-[#E2E8F0] overflow-hidden shadow-xs">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#F8FAFC] text-[#64748B] uppercase font-bold border-b border-[#E2E8F0] tracking-wider text-[11px]">
                    <tr>
                      <th className="px-4 py-3">Employee</th>
                      <th className="px-4 py-3">Submission Type</th>
                      <th className="px-4 py-3">Reporting Period</th>
                      <th className="px-4 py-3">Classification</th>
                      <th className="px-4 py-3">Deadline & Reason</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0]">
                    {filteredExceptions.map((item) => (
                      <tr key={item.id} className="hover:bg-[#F8FAFC] transition-colors">
                        <td className="px-4 py-3 font-semibold text-[#122F53]">
                          <div>{item.employee?.full_name || "Employee"}</div>
                          <div className="text-[10px] text-[#64748B] font-normal">{item.employee?.employee_code}</div>
                        </td>
                        <td className="px-4 py-3 font-medium text-[#334155]">{item.submission_type}</td>
                        <td className="px-4 py-3 text-[#475569]">
                          {item.reporting_period_start === item.reporting_period_end
                            ? item.reporting_period_start
                            : `${item.reporting_period_start} to ${item.reporting_period_end}`}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                              item.classification === "OVERDUE"
                                ? "bg-rose-100 text-rose-800"
                                : item.classification === "INCOMPLETE"
                                ? "bg-amber-100 text-amber-800"
                                : "bg-slate-100 text-slate-800"
                            }`}
                          >
                            {item.classification}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-[#475569] max-w-xs">
                          <div className="text-[11px] font-medium text-rose-700">
                            Due: {new Date(item.grace_until).toLocaleString("en-IN", { dateStyle: "short", timeStyle: "short" })}
                          </div>
                          <div className="text-[11px] text-[#64748B] truncate mt-0.5">{item.explanation_reason}</div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Tab 2: All Evaluations */}
      {activeTab === "evaluations" && (
        <div className="bg-white rounded-xl border border-[#E2E8F0] overflow-hidden shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F8FAFC] text-[#64748B] uppercase font-bold border-b border-[#E2E8F0] tracking-wider text-[11px]">
                <tr>
                  <th className="px-4 py-3">Employee</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Period</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Explanation</th>
                  <th className="px-4 py-3">Evaluated At</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {evaluations.map((item) => (
                  <tr key={item.id} className="hover:bg-[#F8FAFC] transition-colors">
                    <td className="px-4 py-3 font-semibold text-[#122F53]">
                      <div>{item.employee?.full_name || "Employee"}</div>
                      <div className="text-[10px] text-[#64748B] font-normal">{item.employee?.employee_code}</div>
                    </td>
                    <td className="px-4 py-3 font-medium text-[#334155]">{item.submission_type}</td>
                    <td className="px-4 py-3 text-[#475569]">
                      {item.reporting_period_start === item.reporting_period_end
                        ? item.reporting_period_start
                        : `${item.reporting_period_start} to ${item.reporting_period_end}`}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          item.classification === "COMPLIANT"
                            ? "bg-emerald-100 text-emerald-800"
                            : item.classification === "EXEMPT"
                            ? "bg-blue-100 text-blue-800"
                            : item.classification === "OVERDUE"
                            ? "bg-rose-100 text-rose-800"
                            : "bg-slate-100 text-slate-800"
                        }`}
                      >
                        {item.classification}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-[#475569] max-w-xs truncate">{item.explanation_reason}</td>
                    <td className="px-4 py-3 text-[#64748B]">
                      {new Date(item.evaluated_at).toLocaleDateString("en-IN")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 3: Exemptions */}
      {activeTab === "exemptions" && (
        <div className="bg-white rounded-xl border border-[#E2E8F0] overflow-hidden shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F8FAFC] text-[#64748B] uppercase font-bold border-b border-[#E2E8F0] tracking-wider text-[11px]">
                <tr>
                  <th className="px-4 py-3">Employee</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Duration</th>
                  <th className="px-4 py-3">Reason</th>
                  <th className="px-4 py-3">Status</th>
                  {isManager && <th className="px-4 py-3 text-right">Action</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {exemptions.map((ex) => (
                  <tr key={ex.id} className="hover:bg-[#F8FAFC] transition-colors">
                    <td className="px-4 py-3 font-semibold text-[#122F53]">
                      <div>{ex.employee?.full_name || "Employee"}</div>
                      <div className="text-[10px] text-[#64748B] font-normal">{ex.employee?.employee_code}</div>
                    </td>
                    <td className="px-4 py-3 font-medium text-[#334155]">{ex.submission_type}</td>
                    <td className="px-4 py-3 text-[#475569]">
                      {ex.start_date} to {ex.end_date}
                    </td>
                    <td className="px-4 py-3 text-[#475569] max-w-xs">{ex.reason}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          ex.status === "ACTIVE" ? "bg-emerald-100 text-emerald-800" : "bg-slate-100 text-slate-800"
                        }`}
                      >
                        {ex.status}
                      </span>
                    </td>
                    {isManager && (
                      <td className="px-4 py-3 text-right">
                        {ex.status === "ACTIVE" && (
                          <button
                            type="button"
                            onClick={() => handleRevokeExemption(ex.id)}
                            disabled={actionLoading}
                            className="text-xs text-rose-600 hover:text-rose-800 font-semibold"
                          >
                            Revoke
                          </button>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 4: Rules */}
      {activeTab === "rules" && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {rules.map((rule) => (
            <div key={rule.id} className="bg-white p-5 rounded-xl border border-[#E2E8F0] shadow-xs space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-blue-50 text-[#122F53] border border-blue-200">
                    {rule.rule_code}
                  </span>
                  <h3 className="text-sm font-bold text-[#122F53] mt-1">{rule.title}</h3>
                </div>
                <span
                  className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                    rule.status === "ACTIVE" ? "bg-emerald-100 text-emerald-800" : "bg-slate-100 text-slate-800"
                  }`}
                >
                  {rule.status}
                </span>
              </div>

              <p className="text-xs text-[#64748B] leading-relaxed">{rule.description || "No description provided."}</p>

              <div className="grid grid-cols-2 gap-2 text-[11px] text-[#475569] pt-2 border-t border-[#F1F5F9]">
                <div>
                  <span className="text-[#94A3B8]">Submission: </span>
                  <span className="font-semibold text-[#122F53]">{rule.submission_type}</span>
                </div>
                <div>
                  <span className="text-[#94A3B8]">Frequency: </span>
                  <span className="font-semibold text-[#122F53]">{rule.frequency}</span>
                </div>
                <div>
                  <span className="text-[#94A3B8]">Deadline: </span>
                  <span className="font-semibold text-[#122F53]">{rule.deadline_time}</span>
                </div>
                <div>
                  <span className="text-[#94A3B8]">Grace Period: </span>
                  <span className="font-semibold text-[#122F53]">{rule.grace_period_hours} hours</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Modal: Grant Exemption */}
      {showExemptionModal && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl border border-[#E2E8F0] space-y-4">
            <h3 className="text-base font-bold text-[#122F53]">Grant Compliance Exemption</h3>

            {modalError && (
              <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs">
                {modalError}
              </div>
            )}

            <form onSubmit={handleCreateExemption} className="space-y-3 text-xs">
              <div>
                <label className="block text-[#64748B] font-semibold mb-1">Employee ID (UUID)</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. 20000000-0000-0000-0000-000000000005"
                  value={exemptionForm.employee_id}
                  onChange={(e) => setExemptionForm({ ...exemptionForm, employee_id: e.target.value })}
                  className="w-full p-2 border border-[#CBD5E1] rounded-lg focus:outline-none focus:ring-1 focus:ring-[#122F53]"
                />
              </div>

              <div>
                <label className="block text-[#64748B] font-semibold mb-1">Submission Type</label>
                <select
                  value={exemptionForm.submission_type}
                  onChange={(e) => setExemptionForm({ ...exemptionForm, submission_type: e.target.value as any })}
                  className="w-full p-2 border border-[#CBD5E1] rounded-lg bg-white focus:outline-none focus:ring-1 focus:ring-[#122F53]"
                >
                  <option value="ALL">All Submissions</option>
                  <option value="ATTENDANCE">Attendance</option>
                  <option value="DAILY_ACTIVITY">Daily Activity</option>
                  <option value="WORK_PLAN">Work Plan</option>
                  <option value="TOUR_REPORT">Tour Report</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[#64748B] font-semibold mb-1">Start Date</label>
                  <input
                    type="date"
                    required
                    value={exemptionForm.start_date}
                    onChange={(e) => setExemptionForm({ ...exemptionForm, start_date: e.target.value })}
                    className="w-full p-2 border border-[#CBD5E1] rounded-lg focus:outline-none focus:ring-1 focus:ring-[#122F53]"
                  />
                </div>
                <div>
                  <label className="block text-[#64748B] font-semibold mb-1">End Date</label>
                  <input
                    type="date"
                    required
                    value={exemptionForm.end_date}
                    onChange={(e) => setExemptionForm({ ...exemptionForm, end_date: e.target.value })}
                    className="w-full p-2 border border-[#CBD5E1] rounded-lg focus:outline-none focus:ring-1 focus:ring-[#122F53]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[#64748B] font-semibold mb-1">Exemption Reason</label>
                <textarea
                  required
                  rows={3}
                  placeholder="Official justification for exemption..."
                  value={exemptionForm.reason}
                  onChange={(e) => setExemptionForm({ ...exemptionForm, reason: e.target.value })}
                  className="w-full p-2 border border-[#CBD5E1] rounded-lg focus:outline-none focus:ring-1 focus:ring-[#122F53]"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowExemptionModal(false)}
                  className="px-3 py-1.5 rounded-lg border border-[#CBD5E1] text-[#64748B] hover:bg-[#F8FAFC]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={actionLoading}
                  className="px-4 py-1.5 rounded-lg bg-[#122F53] text-white font-semibold hover:bg-[#0E2442]"
                >
                  {actionLoading ? "Saving..." : "Grant Exemption"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Add Rule */}
      {showRuleModal && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl border border-[#E2E8F0] space-y-4">
            <h3 className="text-base font-bold text-[#122F53]">Create Compliance Rule</h3>

            {modalError && (
              <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs">
                {modalError}
              </div>
            )}

            <form onSubmit={handleCreateRule} className="space-y-3 text-xs">
              <div>
                <label className="block text-[#64748B] font-semibold mb-1">Rule Code</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. RULE-DAR-DAILY"
                  value={ruleForm.rule_code}
                  onChange={(e) => setRuleForm({ ...ruleForm, rule_code: e.target.value })}
                  className="w-full p-2 border border-[#CBD5E1] rounded-lg focus:outline-none focus:ring-1 focus:ring-[#122F53]"
                />
              </div>

              <div>
                <label className="block text-[#64748B] font-semibold mb-1">Title</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Mandatory Daily Activity Logging"
                  value={ruleForm.title}
                  onChange={(e) => setRuleForm({ ...ruleForm, title: e.target.value })}
                  className="w-full p-2 border border-[#CBD5E1] rounded-lg focus:outline-none focus:ring-1 focus:ring-[#122F53]"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[#64748B] font-semibold mb-1">Submission Type</label>
                  <select
                    value={ruleForm.submission_type}
                    onChange={(e) => setRuleForm({ ...ruleForm, submission_type: e.target.value as any })}
                    className="w-full p-2 border border-[#CBD5E1] rounded-lg bg-white focus:outline-none focus:ring-1 focus:ring-[#122F53]"
                  >
                    <option value="ATTENDANCE">Attendance</option>
                    <option value="DAILY_ACTIVITY">Daily Activity</option>
                    <option value="WORK_PLAN">Work Plan</option>
                    <option value="TOUR_REPORT">Tour Report</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[#64748B] font-semibold mb-1">Frequency</label>
                  <select
                    value={ruleForm.frequency}
                    onChange={(e) => setRuleForm({ ...ruleForm, frequency: e.target.value as any })}
                    className="w-full p-2 border border-[#CBD5E1] rounded-lg bg-white focus:outline-none focus:ring-1 focus:ring-[#122F53]"
                  >
                    <option value="DAILY">Daily</option>
                    <option value="WEEKLY">Weekly</option>
                    <option value="MONTHLY">Monthly</option>
                    <option value="EVENT_DRIVEN">Event Driven</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[#64748B] font-semibold mb-1">Deadline Time</label>
                  <input
                    type="time"
                    value={ruleForm.deadline_time}
                    onChange={(e) => setRuleForm({ ...ruleForm, deadline_time: e.target.value })}
                    className="w-full p-2 border border-[#CBD5E1] rounded-lg focus:outline-none focus:ring-1 focus:ring-[#122F53]"
                  />
                </div>
                <div>
                  <label className="block text-[#64748B] font-semibold mb-1">Grace Period (Hours)</label>
                  <input
                    type="number"
                    min="0"
                    value={ruleForm.grace_period_hours}
                    onChange={(e) => setRuleForm({ ...ruleForm, grace_period_hours: parseInt(e.target.value, 10) || 0 })}
                    className="w-full p-2 border border-[#CBD5E1] rounded-lg focus:outline-none focus:ring-1 focus:ring-[#122F53]"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowRuleModal(false)}
                  className="px-3 py-1.5 rounded-lg border border-[#CBD5E1] text-[#64748B] hover:bg-[#F8FAFC]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={actionLoading}
                  className="px-4 py-1.5 rounded-lg bg-[#122F53] text-white font-semibold hover:bg-[#0E2442]"
                >
                  {actionLoading ? "Creating..." : "Save Rule"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

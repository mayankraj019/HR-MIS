"use client";

import React, { useState, useEffect, useCallback } from "react";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { AppShell } from "@/components/layout/AppShell";
import { Card, CardHeader, CardContent } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { Modal } from "@/components/ui/Modal";
import { supabase } from "@/lib/supabase/client";
import { Database } from "@/types/database";
import {
  History,
  Search,
  Download,
  RefreshCw,
  Eye,
  ChevronLeft,
  ChevronRight,
  Database as DatabaseIcon,
} from "lucide-react";

type SystemActivityLogRow = Database["public"]["Tables"]["system_activity_logs"]["Row"];

const ALLOWED_AUDIT_ROLES = ["SUPER_ADMIN", "MIS_MANAGER"] as const;

const COMMON_TABLES = [
  "ALL",
  "employees",
  "account_requests",
  "attendance_records",
  "attendance_regularisations",
  "leave_requests",
  "leave_ledger",
  "field_visits",
  "tour_plans",
  "tour_reports",
  "work_plans",
  "assigned_tasks",
  "trainings",
  "performance_reviews",
  "shg_groups",
  "meetings",
  "hr_documents",
  "compliance_rules",
  "onboarding_cases",
  "employee_exit_cases",
];

const COMMON_ACTIONS = ["ALL", "INSERT", "UPDATE", "DELETE", "LOGIN", "EXPORT"];

export default function AuditLogPage() {
  const [logs, setLogs] = useState<SystemActivityLogRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [totalCount, setTotalCount] = useState<number | null>(null);

  // Filters
  const [selectedTable, setSelectedTable] = useState("ALL");
  const [selectedAction, setSelectedAction] = useState("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");

  // Pagination
  const [pageSize, setPageSize] = useState(25);
  const [pageIndex, setPageIndex] = useState(0);

  // Detail Modal
  const [selectedLog, setSelectedLog] = useState<SystemActivityLogRow | null>(null);

  // Fetch Audit Logs from Supabase
  const fetchAuditLogs = useCallback(async () => {
    try {
      setLoading(true);

      let query = supabase
        .from("system_activity_logs")
        .select("*", { count: "exact" });

      if (selectedTable !== "ALL") {
        query = query.eq("table_name", selectedTable);
      }

      if (selectedAction !== "ALL") {
        query = query.eq("action", selectedAction as any);
      }

      if (startDate) {
        query = query.gte("performed_at", `${startDate}T00:00:00.000Z`);
      }

      if (endDate) {
        query = query.lte("performed_at", `${endDate}T23:59:59.999Z`);
      }

      if (searchQuery.trim()) {
        const queryTerm = searchQuery.trim();
        query = query.or(
          `record_id.eq.${queryTerm},performed_by_user_id.eq.${queryTerm}`
        );
      }

      const from = pageIndex * pageSize;
      const to = from + pageSize - 1;

      const { data, count, error } = await query
        .order("performed_at", { ascending: false })
        .range(from, to);

      if (error) {
        console.warn("Audit logs query error:", error.message);
        setLogs([]);
        setTotalCount(0);
      } else {
        setLogs(data || []);
        setTotalCount(count ?? 0);
      }
    } catch (err) {
      console.warn("Unexpected audit log error:", err);
      setLogs([]);
      setTotalCount(0);
    } finally {
      setLoading(false);
    }
  }, [selectedTable, selectedAction, startDate, endDate, searchQuery, pageIndex, pageSize]);

  useEffect(() => {
    fetchAuditLogs();
  }, [fetchAuditLogs]);

  // CSV Export
  const handleExportCSV = () => {
    if (!logs.length) return;

    const headers = [
      "ID",
      "Timestamp",
      "Table",
      "Action",
      "Record ID",
      "Actor User ID",
      "IP Address",
    ];

    const rows = logs.map((log) => [
      log.id,
      log.performed_at,
      log.table_name,
      log.action,
      log.record_id,
      log.performed_by_user_id || "SYSTEM",
      log.ip_address || "N/A",
    ]);

    const csvContent =
      "data:text/csv;charset=utf-8," +
      [headers.join(","), ...rows.map((e) => e.map((x) => `"${x}"`).join(","))].join("\n");

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `SSP2_System_Audit_Log_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const totalPages = Math.ceil((totalCount || 0) / pageSize) || 1;

  return (
    <ProtectedRoute allowedRoles={[...ALLOWED_AUDIT_ROLES]}>
      <AppShell pageTitle="System Activity Audit Trail">
        <div className="space-y-6 max-w-7xl mx-auto text-left">
          {/* Header Strip */}
          <div className="bg-gradient-to-r from-[#0F172A] via-[#1E293B] to-[#334155] rounded-2xl p-6 text-white shadow-md flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-white/20 uppercase tracking-wider">
                  Governance & Compliance
                </span>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-indigo-400/30 text-indigo-200 border border-indigo-300/40">
                  {totalCount ?? 0} Recorded Events
                </span>
              </div>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight">
                System Activity Audit Trail
              </h1>
              <p className="text-xs sm:text-sm text-slate-300 max-w-2xl leading-relaxed">
                Immutable chronological event trail recording DDL mutations, database transactions,
                account state changes, security exceptions, and compliance triggers.
              </p>
            </div>

            <div className="flex items-center gap-2 self-start sm:self-auto shrink-0">
              <Button
                variant="outline"
                size="sm"
                onClick={handleExportCSV}
                disabled={logs.length === 0}
                className="bg-white/10 hover:bg-white/20 text-white border-white/30 text-xs gap-1.5"
              >
                <Download className="w-3.5 h-3.5" />
                Export CSV
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={fetchAuditLogs}
                disabled={loading}
                className="bg-white/10 hover:bg-white/20 text-white border-white/30 text-xs gap-1.5"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
                Refresh
              </Button>
            </div>
          </div>

          {/* Filter Controls Card */}
          <Card className="border-[#CBD5E1]">
            <CardContent className="p-4 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
                {/* Table Filter */}
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Target Table</label>
                  <Select
                    value={selectedTable}
                    onChange={(e) => {
                      setSelectedTable(e.target.value);
                      setPageIndex(0);
                    }}
                    className="text-xs h-8"
                  >
                    {COMMON_TABLES.map((tbl) => (
                      <option key={tbl} value={tbl}>
                        {tbl === "ALL" ? "All Tables" : tbl}
                      </option>
                    ))}
                  </Select>
                </div>

                {/* Action Filter */}
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Action Type</label>
                  <Select
                    value={selectedAction}
                    onChange={(e) => {
                      setSelectedAction(e.target.value);
                      setPageIndex(0);
                    }}
                    className="text-xs h-8"
                  >
                    {COMMON_ACTIONS.map((act) => (
                      <option key={act} value={act}>
                        {act === "ALL" ? "All Actions" : act}
                      </option>
                    ))}
                  </Select>
                </div>

                {/* From Date */}
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">From Date</label>
                  <Input
                    type="date"
                    value={startDate}
                    onChange={(e) => {
                      setStartDate(e.target.value);
                      setPageIndex(0);
                    }}
                    className="text-xs h-8"
                  />
                </div>

                {/* To Date */}
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">To Date</label>
                  <Input
                    type="date"
                    value={endDate}
                    onChange={(e) => {
                      setEndDate(e.target.value);
                      setPageIndex(0);
                    }}
                    className="text-xs h-8"
                  />
                </div>

                {/* Search */}
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Record / Actor ID</label>
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <Input
                      placeholder="UUID search..."
                      value={searchQuery}
                      onChange={(e) => {
                        setSearchQuery(e.target.value);
                        setPageIndex(0);
                      }}
                      className="text-xs h-8 pl-7 font-mono"
                    />
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Audit Logs Table */}
          <Card className="border-[#CBD5E1]">
            <CardHeader className="py-3 px-4 border-b border-[#E2E8F0] flex flex-row items-center justify-between">
              <div className="flex items-center gap-2">
                <History className="w-4 h-4 text-slate-600" />
                <h2 className="text-sm font-bold text-[#122F53]">
                  Event Log Records ({logs.length} on page {pageIndex + 1} of {totalPages})
                </h2>
              </div>
              <div className="flex items-center gap-2 text-xs">
                <span className="text-slate-500">Rows per page:</span>
                <select
                  value={pageSize}
                  onChange={(e) => {
                    setPageSize(Number(e.target.value));
                    setPageIndex(0);
                  }}
                  className="border border-slate-300 rounded px-1.5 py-0.5 text-xs bg-white"
                >
                  <option value={25}>25</option>
                  <option value={50}>50</option>
                  <option value={100}>100</option>
                </select>
              </div>
            </CardHeader>
            <CardContent className="p-0">
              {logs.length === 0 ? (
                <div className="p-12 text-center text-xs text-slate-500">
                  <DatabaseIcon className="w-8 h-8 text-slate-400 mx-auto mb-2" />
                  No audit log records matching the specified criteria.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50 border-b border-[#E2E8F0] text-slate-600 font-semibold">
                        <th className="py-2.5 px-4">Timestamp (IST)</th>
                        <th className="py-2.5 px-4">Action</th>
                        <th className="py-2.5 px-4">Target Table</th>
                        <th className="py-2.5 px-4">Record Identifier</th>
                        <th className="py-2.5 px-4">Actor User ID</th>
                        <th className="py-2.5 px-4 text-right">Details</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0] font-mono">
                      {logs.map((log) => {
                        const actionBadgeClass =
                          log.action === "INSERT"
                            ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                            : log.action === "UPDATE"
                            ? "bg-blue-50 text-blue-700 border-blue-200"
                            : log.action === "DELETE"
                            ? "bg-rose-50 text-rose-700 border-rose-200"
                            : "bg-purple-50 text-purple-700 border-purple-200";

                        return (
                          <tr key={log.id} className="hover:bg-slate-50/70 transition-colors">
                            <td className="py-2.5 px-4 text-slate-700 font-sans text-[11px] whitespace-nowrap">
                              {new Date(log.performed_at).toLocaleString("en-IN", {
                                dateStyle: "short",
                                timeStyle: "medium",
                              })}
                            </td>
                            <td className="py-2.5 px-4">
                              <span
                                className={`px-2 py-0.5 rounded text-[10px] font-bold border ${actionBadgeClass}`}
                              >
                                {log.action}
                              </span>
                            </td>
                            <td className="py-2.5 px-4 font-bold text-slate-800">
                              {log.table_name}
                            </td>
                            <td className="py-2.5 px-4 text-slate-600 text-[11px] max-w-[140px] truncate">
                              {log.record_id}
                            </td>
                            <td className="py-2.5 px-4 text-slate-600 text-[11px] max-w-[140px] truncate">
                              {log.performed_by_user_id || "SYSTEM_TRIGGER"}
                            </td>
                            <td className="py-2.5 px-4 text-right">
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => setSelectedLog(log)}
                                className="h-6 px-2 text-[10px] gap-1 text-[#122F53] border-slate-300"
                              >
                                <Eye className="w-3 h-3" />
                                Inspect
                              </Button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}

              {/* Pagination Footer */}
              <div className="p-3 border-t border-[#E2E8F0] flex items-center justify-between text-xs text-slate-600">
                <div>
                  Showing {logs.length > 0 ? pageIndex * pageSize + 1 : 0} to{" "}
                  {Math.min((pageIndex + 1) * pageSize, totalCount || 0)} of {totalCount || 0} entries
                </div>
                <div className="flex items-center gap-1">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setPageIndex((p) => Math.max(p - 1, 0))}
                    disabled={pageIndex === 0 || loading}
                    className="h-7 px-2"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                    Previous
                  </Button>
                  <span className="px-2 text-xs font-semibold">
                    {pageIndex + 1} / {totalPages}
                  </span>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setPageIndex((p) => Math.min(p + 1, totalPages - 1))}
                    disabled={pageIndex >= totalPages - 1 || loading}
                    className="h-7 px-2"
                  >
                    Next
                    <ChevronRight className="w-3.5 h-3.5" />
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* JSON Inspector Modal */}
          <Modal
            isOpen={Boolean(selectedLog)}
            onClose={() => setSelectedLog(null)}
            title={`Audit Event Details: ${selectedLog?.action} on ${selectedLog?.table_name}`}
          >
            {selectedLog && (
              <div className="space-y-3 text-xs">
                <div className="grid grid-cols-2 gap-2 p-2.5 bg-slate-50 rounded-lg border border-slate-200 font-mono text-[11px]">
                  <div>
                    <span className="font-sans text-slate-500 font-bold block">Event ID:</span>
                    <span className="text-slate-800">{selectedLog.id}</span>
                  </div>
                  <div>
                    <span className="font-sans text-slate-500 font-bold block">Timestamp:</span>
                    <span className="text-slate-800">{selectedLog.performed_at}</span>
                  </div>
                  <div>
                    <span className="font-sans text-slate-500 font-bold block">Target Record ID:</span>
                    <span className="text-slate-800">{selectedLog.record_id}</span>
                  </div>
                  <div>
                    <span className="font-sans text-slate-500 font-bold block">Actor ID:</span>
                    <span className="text-slate-800">{selectedLog.performed_by_user_id || "SYSTEM"}</span>
                  </div>
                  <div>
                    <span className="font-sans text-slate-500 font-bold block">IP Address:</span>
                    <span className="text-slate-800">{selectedLog.ip_address || "Internal/Local"}</span>
                  </div>
                  <div>
                    <span className="font-sans text-slate-500 font-bold block">User Agent:</span>
                    <span className="text-slate-800 truncate block">{selectedLog.user_agent || "N/A"}</span>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <span className="font-bold text-slate-700 block mb-1">Old State (Prior to Event):</span>
                    <pre className="bg-slate-900 text-slate-100 p-2.5 rounded-lg overflow-x-auto text-[10px] max-h-56">
                      {selectedLog.old_data
                        ? JSON.stringify(selectedLog.old_data, null, 2)
                        : "null"}
                    </pre>
                  </div>
                  <div>
                    <span className="font-bold text-slate-700 block mb-1">New State (After Event):</span>
                    <pre className="bg-slate-900 text-slate-100 p-2.5 rounded-lg overflow-x-auto text-[10px] max-h-56">
                      {selectedLog.new_data
                        ? JSON.stringify(selectedLog.new_data, null, 2)
                        : "null"}
                    </pre>
                  </div>
                </div>

                <div className="flex justify-end pt-2 border-t border-slate-200">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setSelectedLog(null)}
                  >
                    Close Inspector
                  </Button>
                </div>
              </div>
            )}
          </Modal>
        </div>
      </AppShell>
    </ProtectedRoute>
  );
}

"use client";

import React, { useState, useEffect, useMemo, useCallback } from "react";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { AppShell } from "@/components/layout/AppShell";
import { useAuth } from "@/context/AuthContext";
import { TaskService } from "@/lib/services/taskService";
import { WorkPlanService } from "@/lib/services/workPlanService";
import { ActivityService } from "@/lib/services/activityService";
import {
  TaskWithDetails,
  WorkPlanWithActivities,
  DailyActivityWithDetails,
  CreateTaskPayload,
  CreateWorkPlanPayload,
  RecordProgressPayload,
  ReviewTaskPayload,
  ReviewWorkPlanPayload,
  CreateDailyActivityPayload,
  ActivityAggregationMetrics,
  DateWiseActivitySummary,
  EmployeeActivitySummary,
  PlanType,
  TaskPriority,
} from "@/types/workPlanning";
import { Card, CardHeader, CardContent, CardFooter } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { Textarea } from "@/components/ui/Textarea";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Modal } from "@/components/ui/Modal";
import {
  ListTodo,
  CalendarDays,
  CalendarClock,
  BarChart3,
  Plus,
  AlertTriangle,
  Clock,
  Search,
  Download,
  AlertCircle,
  UserCheck,
} from "lucide-react";

export default function TasksAndWorkPlanningPage() {
  const { employee, user } = useAuth();

  // Active Tab: "tasks" | "plans" | "dar" | "reports"
  const [activeTab, setActiveTab] = useState<"tasks" | "plans" | "dar" | "reports">("tasks");

  // Data states
  const [tasks, setTasks] = useState<TaskWithDetails[]>([]);
  const [workPlans, setWorkPlans] = useState<WorkPlanWithActivities[]>([]);
  const [activities, setActivities] = useState<DailyActivityWithDetails[]>([]);
  const [metrics, setMetrics] = useState<ActivityAggregationMetrics | null>(null);
  const [dateSummaries, setDateSummaries] = useState<DateWiseActivitySummary[]>([]);
  const [, setEmployeeSummaries] = useState<EmployeeActivitySummary[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [notice, setNotice] = useState<{ type: "success" | "warning" | "error"; message: string } | null>(null);

  // Search & Filters
  const [taskSearch, setTaskSearch] = useState("");
  const [taskStatusFilter, setTaskStatusFilter] = useState<string>("ALL");
  const [taskPriorityFilter, setTaskPriorityFilter] = useState<string>("ALL");
  const [planTypeFilter, setPlanTypeFilter] = useState<string>("ALL");
  const [planStatusFilter, setPlanStatusFilter] = useState<string>("ALL");

  // Modals
  const [isCreateTaskOpen, setIsCreateTaskOpen] = useState(false);
  const [isCreatePlanOpen, setIsCreatePlanOpen] = useState(false);
  const [isLogActivityOpen, setIsLogActivityOpen] = useState(false);
  const [isProgressModalOpen, setIsProgressModalOpen] = useState(false);
  const [isReviewTaskModalOpen, setIsReviewTaskModalOpen] = useState(false);
  const [isReviewPlanModalOpen, setIsReviewPlanModalOpen] = useState(false);

  // Selected item states for action modals
  const [selectedTask, setSelectedTask] = useState<TaskWithDetails | null>(null);
  const [selectedPlan, setSelectedPlan] = useState<WorkPlanWithActivities | null>(null);

  // Form states: Create Task
  const [newTaskTitle, setNewTaskTitle] = useState("");
  const [newTaskDesc, setNewTaskDesc] = useState("");
  const [newTaskAssigneeId, setNewTaskAssigneeId] = useState("");
  const [newTaskPriority, setNewTaskPriority] = useState<TaskPriority>("MEDIUM");
  const [newTaskDueDate, setNewTaskDueDate] = useState("");
  const [newTaskStartDate, setNewTaskStartDate] = useState("");
  const [newTaskExpectedOutput, setNewTaskExpectedOutput] = useState("");
  const [newTaskCompletionCriteria, setNewTaskCompletionCriteria] = useState("");

  // Form states: Create Work Plan
  const [newPlanTitle, setNewPlanTitle] = useState("");
  const [newPlanType, setNewPlanType] = useState<PlanType>("WEEKLY");
  const [newPlanStartDate, setNewPlanStartDate] = useState("");
  const [newPlanEndDate, setNewPlanEndDate] = useState("");
  const [newPlanObjectives, setNewPlanObjectives] = useState("");
  const [plannedActivities, setPlannedActivities] = useState<Array<{
    title: string;
    activity_type: string;
    planned_date: string;
    target_metric: string;
    expected_output: string;
  }>>([]);

  // Form states: Record Task Progress
  const [progressPercent, setProgressPercent] = useState<number>(50);
  const [progressWorkPerformed, setProgressWorkPerformed] = useState("");
  const [progressBlockers, setProgressBlockers] = useState("");
  const [progressAttachmentUrl, setProgressAttachmentUrl] = useState("");
  const [progressSubmitForReview, setProgressSubmitForReview] = useState(false);

  // Form states: Review Task
  const [taskReviewAction, setTaskReviewAction] = useState<"APPROVE_COMPLETION" | "RETURN_FOR_CORRECTION">("APPROVE_COMPLETION");
  const [taskReviewRemarks, setTaskReviewRemarks] = useState("");

  // Form states: Review Work Plan
  const [planReviewAction, setPlanReviewAction] = useState<"APPROVE" | "RETURN_FOR_CORRECTION" | "REJECT">("APPROVE");
  const [planReviewRemarks, setPlanReviewRemarks] = useState("");

  // Form states: Log Daily Activity
  const [actType, setActType] = useState("VILLAGE_MEETING");
  const [actDuration, setActDuration] = useState("4.0");
  const [actLocation, setActLocation] = useState("");
  const [actOutput, setActOutput] = useState("");
  const [actDate, setActDate] = useState(new Date().toISOString().split("T")[0]);
  const [actLinkedTaskId, setActLinkedTaskId] = useState("");
  const [actLinkedPlanId, setActLinkedPlanId] = useState("");

  const authUserId = user?.id || employee?.id || "";

  // Load Data
  const loadData = useCallback(async () => {
    if (!employee) return;
    setIsLoading(true);
    try {
      const [fetchedTasks, fetchedPlans, fetchedActivities, aggResult] = await Promise.all([
        TaskService.getTasks({
          assignedToEmployeeId: employee.id,
        }),
        WorkPlanService.getWorkPlans({
          employeeId: employee.id,
        }),
        ActivityService.getDailyActivities({
          employeeId: employee.id,
        }),
        ActivityService.getActivityAggregation({
          employeeId: employee.id,
        }),
      ]);

      setTasks(fetchedTasks);
      setWorkPlans(fetchedPlans);
      setActivities(fetchedActivities);
      setMetrics(aggResult.metrics);
      setDateSummaries(aggResult.dateSummaries);
      setEmployeeSummaries(aggResult.employeeSummaries);
    } catch (err: unknown) {
      setNotice({
        type: "error",
        message: `Failed to load operational records: ${err instanceof Error ? err.message : String(err)}`,
      });
    } finally {
      setIsLoading(false);
    }
  }, [employee]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Filtered Tasks
  const filteredTasks = useMemo(() => {
    return tasks.filter((t) => {
      const matchesSearch =
        !taskSearch ||
        t.title.toLowerCase().includes(taskSearch.toLowerCase()) ||
        (t.description && t.description.toLowerCase().includes(taskSearch.toLowerCase()));
      const matchesStatus =
        taskStatusFilter === "ALL" ||
        (taskStatusFilter === "OVERDUE" ? t.is_overdue : t.status === taskStatusFilter);
      const matchesPriority =
        taskPriorityFilter === "ALL" || t.priority === taskPriorityFilter;
      return matchesSearch && matchesStatus && matchesPriority;
    });
  }, [tasks, taskSearch, taskStatusFilter, taskPriorityFilter]);

  // Filtered Plans
  const filteredPlans = useMemo(() => {
    return workPlans.filter((p) => {
      const matchesType = planTypeFilter === "ALL" || p.plan_type === planTypeFilter;
      const matchesStatus = planStatusFilter === "ALL" || p.approval_status === planStatusFilter;
      return matchesType && matchesStatus;
    });
  }, [workPlans, planTypeFilter, planStatusFilter]);

  // Handlers
  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!employee) return;
    try {
      const payload: CreateTaskPayload = {
        title: newTaskTitle.trim(),
        description: newTaskDesc.trim() || undefined,
        employeeId: newTaskAssigneeId.trim() || employee.id,
        assignedById: employee.id,
        priority: newTaskPriority,
        startDate: newTaskStartDate || undefined,
        dueDate: newTaskDueDate,
        expectedOutput: newTaskExpectedOutput.trim() || undefined,
        completionCriteria: newTaskCompletionCriteria.trim() || undefined,
      };

      await TaskService.createTask(payload, authUserId);

      setNotice({ type: "success", message: "Task assigned and recorded successfully." });
      setIsCreateTaskOpen(false);
      setNewTaskTitle("");
      setNewTaskDesc("");
      setNewTaskDueDate("");
      await loadData();
    } catch (err: unknown) {
      setNotice({
        type: "error",
        message: `Task assignment failed: ${err instanceof Error ? err.message : String(err)}`,
      });
    }
  };

  const handleRecordProgress = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!employee || !selectedTask) return;
    try {
      const payload: RecordProgressPayload = {
        taskId: selectedTask.id,
        employeeId: employee.id,
        progressPercentage: Number(progressPercent),
        workPerformed: progressWorkPerformed.trim(),
        blockers: progressBlockers.trim() || undefined,
        attachmentUrl: progressAttachmentUrl.trim() || undefined,
        submitForReview: progressSubmitForReview,
      };

      await TaskService.recordProgressUpdate(payload, authUserId);
      setNotice({ type: "success", message: "Progress recorded and queued." });
      setIsProgressModalOpen(false);
      setProgressWorkPerformed("");
      setProgressBlockers("");
      await loadData();
    } catch (err: unknown) {
      setNotice({
        type: "error",
        message: `Failed to record progress: ${err instanceof Error ? err.message : String(err)}`,
      });
    }
  };

  const handleReviewTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!employee || !selectedTask) return;
    try {
      const payload: ReviewTaskPayload = {
        taskId: selectedTask.id,
        reviewerEmployeeId: employee.id,
        action: taskReviewAction,
        reviewRemarks: taskReviewRemarks.trim() || undefined,
      };

      await TaskService.reviewTask(payload);
      setNotice({ type: "success", message: `Task decision recorded successfully.` });
      setIsReviewTaskModalOpen(false);
      setTaskReviewRemarks("");
      await loadData();
    } catch (err: unknown) {
      setNotice({
        type: "error",
        message: `Review decision failed: ${err instanceof Error ? err.message : String(err)}`,
      });
    }
  };

  const handleAddPlannedActivityRow = () => {
    setPlannedActivities((prev) => [
      ...prev,
      {
        title: "",
        activity_type: "VILLAGE_CAMP",
        planned_date: newPlanStartDate || new Date().toISOString().split("T")[0],
        target_metric: "",
        expected_output: "",
      },
    ]);
  };

  const handleCreatePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!employee) return;
    try {
      const payload: CreateWorkPlanPayload = {
        employeeId: employee.id,
        title: newPlanTitle.trim(),
        planType: newPlanType,
        startDate: newPlanStartDate,
        endDate: newPlanEndDate,
        objectives: newPlanObjectives.trim() || undefined,
        plannedActivities: plannedActivities.map((pa) => ({
          title: pa.title.trim(),
          activityType: pa.activity_type.trim(),
          plannedDate: pa.planned_date,
          targetMetric: pa.target_metric.trim() || undefined,
          expectedOutput: pa.expected_output.trim(),
        })),
      };

      await WorkPlanService.createWorkPlan(payload, authUserId);

      setNotice({ type: "success", message: "Work plan saved as Draft." });
      setIsCreatePlanOpen(false);
      setNewPlanTitle("");
      setNewPlanObjectives("");
      setPlannedActivities([]);
      await loadData();
    } catch (err: unknown) {
      setNotice({
        type: "error",
        message: `Plan creation failed: ${err instanceof Error ? err.message : String(err)}`,
      });
    }
  };

  const handleSubmitPlan = async (plan: WorkPlanWithActivities) => {
    if (!employee) return;
    try {
      await WorkPlanService.submitWorkPlan(plan.id, employee.id, authUserId);
      setNotice({ type: "success", message: "Work plan submitted for review." });
      await loadData();
    } catch (err: unknown) {
      setNotice({
        type: "error",
        message: `Plan submission failed: ${err instanceof Error ? err.message : String(err)}`,
      });
    }
  };

  const handleReviewPlan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!employee || !selectedPlan) return;
    try {
      const payload: ReviewWorkPlanPayload = {
        planId: selectedPlan.id,
        reviewerEmployeeId: employee.id,
        action: planReviewAction,
        reviewRemarks: planReviewRemarks.trim() || undefined,
      };

      await WorkPlanService.reviewWorkPlan(payload);
      setNotice({ type: "success", message: `Work plan review updated successfully.` });
      setIsReviewPlanModalOpen(false);
      setPlanReviewRemarks("");
      await loadData();
    } catch (err: unknown) {
      setNotice({
        type: "error",
        message: `Plan review failed: ${err instanceof Error ? err.message : String(err)}`,
      });
    }
  };

  const handleLogActivity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!employee) return;
    const dur = parseFloat(actDuration);
    if (isNaN(dur) || dur < 0.1 || dur > 24) {
      setNotice({ type: "warning", message: "Duration must be between 0.1 and 24.0 hours." });
      return;
    }

    try {
      const payload: CreateDailyActivityPayload = {
        employeeId: employee.id,
        activityDate: actDate,
        activityType: actType,
        durationHours: dur,
        locationDescription: actLocation.trim(),
        quantifiableOutput: actOutput.trim(),
        assignedTaskId: actLinkedTaskId || undefined,
        workPlanId: actLinkedPlanId || undefined,
      };

      await ActivityService.recordDailyActivity(payload, authUserId);

      setNotice({ type: "success", message: "Daily activity recorded successfully." });
      setIsLogActivityOpen(false);
      setActLocation("");
      setActOutput("");
      setActLinkedTaskId("");
      setActLinkedPlanId("");
      await loadData();
    } catch (err: unknown) {
      setNotice({
        type: "error",
        message: `Activity record failed: ${err instanceof Error ? err.message : String(err)}`,
      });
    }
  };

  const handleExportCSV = () => {
    if (!activities.length) return;
    const csvContent = ActivityService.exportActivitiesCSV(activities);
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", `BAIF_Activity_Report_${new Date().toISOString().split("T")[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const isManager =
    employee?.primary_role === "SUPER_ADMIN" ||
    employee?.primary_role === "STATE_MANAGER" ||
    employee?.primary_role === "PROGRAMME_MANAGER" ||
    employee?.primary_role === "DISTRICT_MANAGER" ||
    employee?.primary_role === "BLOCK_MANAGER";

  return (
    <ProtectedRoute
      allowedRoles={[
        "SUPER_ADMIN",
        "STATE_MANAGER",
        "PROGRAMME_MANAGER",
        "DISTRICT_MANAGER",
        "BLOCK_MANAGER",
        "MIS_MANAGER",
        "EMPLOYEE",
      ]}
    >
      <AppShell pageTitle="Work Planning, Tasks & Daily Operations">
        <div className="space-y-6">
          {/* Top Banner */}
          <div className="bg-white border border-[#CBD5E1] rounded-2xl p-6 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
                <span className="text-xs font-semibold text-emerald-700 uppercase tracking-wider">
                  Phase 7 Operations Hub
                </span>
              </div>
              <h1 className="text-xl font-bold text-[#122F53] mt-1">
                Work Planning & Task Management
              </h1>
              <p className="text-xs text-[#64748B] mt-0.5">
                Integrated targets, weekly/monthly work plans, task completion verification, and daily activity audits.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setIsLogActivityOpen(true)}
                className="text-xs gap-1.5"
              >
                <CalendarClock className="w-4 h-4 text-amber-600" />
                Log Daily Activity
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setIsCreatePlanOpen(true)}
                className="text-xs gap-1.5"
              >
                <CalendarDays className="w-4 h-4 text-indigo-600" />
                New Work Plan
              </Button>
              {isManager && (
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => setIsCreateTaskOpen(true)}
                  className="text-xs gap-1.5 bg-[#122F53]"
                >
                  <Plus className="w-4 h-4" />
                  Assign Task
                </Button>
              )}
            </div>
          </div>

          {/* Alert Notice */}
          {notice && (
            <div
              className={`p-4 rounded-xl border flex items-start justify-between text-xs transition-all ${
                notice.type === "success"
                  ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                  : notice.type === "warning"
                  ? "bg-amber-50 border-amber-200 text-amber-800"
                  : "bg-rose-50 border-rose-200 text-rose-800"
              }`}
            >
              <div className="flex items-center gap-2">
                {notice.type === "success" ? (
                  <UserCheck className="w-4 h-4 shrink-0 text-emerald-600" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0 text-amber-600" />
                )}
                <span>{notice.message}</span>
              </div>
              <button
                onClick={() => setNotice(null)}
                className="text-gray-400 hover:text-gray-600 ml-4"
              >
                &times;
              </button>
            </div>
          )}

          {/* Navigation Tabs */}
          <div className="flex items-center border-b border-[#E2E8F0] gap-2 overflow-x-auto">
            <button
              onClick={() => setActiveTab("tasks")}
              className={`pb-3 px-4 text-xs font-semibold flex items-center gap-2 border-b-2 transition-colors whitespace-nowrap ${
                activeTab === "tasks"
                  ? "border-[#122F53] text-[#122F53]"
                  : "border-transparent text-[#64748B] hover:text-[#122F53]"
              }`}
            >
              <ListTodo className="w-4 h-4" />
              Assigned Tasks
              <span className="ml-1 px-1.5 py-0.5 rounded-full text-[10px] bg-slate-100 text-slate-700">
                {tasks.length}
              </span>
            </button>
            <button
              onClick={() => setActiveTab("plans")}
              className={`pb-3 px-4 text-xs font-semibold flex items-center gap-2 border-b-2 transition-colors whitespace-nowrap ${
                activeTab === "plans"
                  ? "border-[#122F53] text-[#122F53]"
                  : "border-transparent text-[#64748B] hover:text-[#122F53]"
              }`}
            >
              <CalendarDays className="w-4 h-4" />
              Work Plans
              <span className="ml-1 px-1.5 py-0.5 rounded-full text-[10px] bg-slate-100 text-slate-700">
                {workPlans.length}
              </span>
            </button>
            <button
              onClick={() => setActiveTab("dar")}
              className={`pb-3 px-4 text-xs font-semibold flex items-center gap-2 border-b-2 transition-colors whitespace-nowrap ${
                activeTab === "dar"
                  ? "border-[#122F53] text-[#122F53]"
                  : "border-transparent text-[#64748B] hover:text-[#122F53]"
              }`}
            >
              <CalendarClock className="w-4 h-4" />
              Daily Activities (DAR)
              <span className="ml-1 px-1.5 py-0.5 rounded-full text-[10px] bg-slate-100 text-slate-700">
                {activities.length}
              </span>
            </button>
            <button
              onClick={() => setActiveTab("reports")}
              className={`pb-3 px-4 text-xs font-semibold flex items-center gap-2 border-b-2 transition-colors whitespace-nowrap ${
                activeTab === "reports"
                  ? "border-[#122F53] text-[#122F53]"
                  : "border-transparent text-[#64748B] hover:text-[#122F53]"
              }`}
            >
              <BarChart3 className="w-4 h-4" />
              Operational Reports & Aggregation
            </button>
          </div>

          {/* TAB 1: ASSIGNED TASKS */}
          {activeTab === "tasks" && (
            <div className="space-y-4">
              {/* Task Filter Toolbar */}
              <div className="bg-white p-4 rounded-xl border border-[#E2E8F0] flex flex-wrap items-center justify-between gap-3 shadow-xs">
                <div className="flex items-center gap-2 flex-1 min-w-[240px]">
                  <Search className="w-4 h-4 text-gray-400" />
                  <input
                    type="text"
                    placeholder="Search tasks by title or details..."
                    value={taskSearch}
                    onChange={(e) => setTaskSearch(e.target.value)}
                    className="w-full text-xs bg-transparent border-none focus:outline-none"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Select
                    value={taskStatusFilter}
                    onChange={(e) => setTaskStatusFilter(e.target.value)}
                    className="text-xs py-1"
                  >
                    <option value="ALL">All Statuses</option>
                    <option value="OVERDUE">Overdue Only</option>
                    <option value="PENDING">Pending</option>
                    <option value="IN_PROGRESS">In Progress</option>
                    <option value="SUBMITTED_FOR_REVIEW">Submitted for Review</option>
                    <option value="COMPLETED">Completed</option>
                    <option value="RETURNED_FOR_CORRECTION">Returned for Correction</option>
                    <option value="CANCELLED">Cancelled</option>
                  </Select>
                  <Select
                    value={taskPriorityFilter}
                    onChange={(e) => setTaskPriorityFilter(e.target.value)}
                    className="text-xs py-1"
                  >
                    <option value="ALL">All Priorities</option>
                    <option value="URGENT">Urgent</option>
                    <option value="HIGH">High</option>
                    <option value="MEDIUM">Medium</option>
                    <option value="LOW">Low</option>
                  </Select>
                </div>
              </div>

              {/* Task Cards Grid */}
              {isLoading ? (
                <div className="text-center py-12 text-xs text-gray-500">Loading tasks...</div>
              ) : filteredTasks.length === 0 ? (
                <div className="text-center py-12 bg-white rounded-xl border border-dashed border-gray-300">
                  <ListTodo className="w-8 h-8 text-gray-400 mx-auto mb-2" />
                  <p className="text-xs font-semibold text-gray-700">No tasks found matching criteria</p>
                  <p className="text-[11px] text-gray-400 mt-0.5">Tasks assigned to or created by you will appear here.</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {filteredTasks.map((t) => {
                    const isAssignee = employee && t.employee_id === employee.id;
                    const isAssigner = employee && t.assigned_by_id === employee.id;

                    return (
                      <Card
                        key={t.id}
                        className={`border ${
                          t.is_overdue
                            ? "border-rose-300 bg-rose-50/20 shadow-xs"
                            : "border-[#CBD5E1]"
                        } flex flex-col justify-between`}
                      >
                        <CardHeader className="pb-2">
                          <div className="flex items-center justify-between gap-2 mb-2">
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-bold tracking-wider ${
                                t.priority === "URGENT"
                                  ? "bg-rose-100 text-rose-700"
                                  : t.priority === "HIGH"
                                  ? "bg-orange-100 text-orange-700"
                                  : t.priority === "MEDIUM"
                                  ? "bg-blue-100 text-blue-700"
                                  : "bg-gray-100 text-gray-700"
                              }`}
                            >
                              {t.priority}
                            </span>
                            <div className="flex items-center gap-1.5">
                              {t.is_overdue && (
                                <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-rose-600 bg-rose-100 px-1.5 py-0.5 rounded">
                                  <AlertTriangle className="w-3 h-3" /> Overdue
                                </span>
                              )}
                              <StatusBadge status={t.status} size="sm" />
                            </div>
                          </div>
                          <h3 className="text-sm font-bold text-[#122F53] line-clamp-1">{t.title}</h3>
                          {t.description && (
                            <p className="text-xs text-[#64748B] line-clamp-2 mt-1">{t.description}</p>
                          )}
                        </CardHeader>

                        <CardContent className="py-2 space-y-2 text-xs">
                          <div className="flex items-center justify-between text-[#64748B]">
                            <span className="flex items-center gap-1">
                              <Clock className="w-3.5 h-3.5" /> Due:
                            </span>
                            <span className={`font-semibold ${t.is_overdue ? "text-rose-600" : "text-gray-800"}`}>
                              {t.due_date}
                            </span>
                          </div>

                          {t.expected_output && (
                            <div className="text-[11px] bg-slate-50 p-2 rounded border border-slate-200">
                              <span className="font-semibold text-slate-700">Target Output: </span>
                              <span className="text-slate-600">{t.expected_output}</span>
                            </div>
                          )}

                          {t.review_remarks && (
                            <div className="text-[11px] bg-amber-50 p-2 rounded border border-amber-200 text-amber-800">
                              <span className="font-semibold">Review Remark: </span>
                              <span>{t.review_remarks}</span>
                            </div>
                          )}
                        </CardContent>

                        <CardFooter className="pt-2 border-t border-[#F1F5F9] flex flex-wrap items-center justify-between gap-2">
                          {isAssignee && t.status !== "COMPLETED" && t.status !== "CANCELLED" && (
                            <div className="flex items-center gap-1.5 w-full">
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => {
                                  setSelectedTask(t);
                                  setIsProgressModalOpen(true);
                                }}
                                className="flex-1 text-[11px] py-1 h-7"
                              >
                                Log Progress
                              </Button>
                            </div>
                          )}

                          {isAssigner && t.status === "SUBMITTED_FOR_REVIEW" && (
                            <Button
                              variant="primary"
                              size="sm"
                              onClick={() => {
                                setSelectedTask(t);
                                setIsReviewTaskModalOpen(true);
                              }}
                              className="w-full text-[11px] py-1 h-7 bg-emerald-600 hover:bg-emerald-700"
                            >
                              Review Completion
                            </Button>
                          )}
                        </CardFooter>
                      </Card>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* TAB 2: WORK PLANS */}
          {activeTab === "plans" && (
            <div className="space-y-4">
              {/* Plan Filter Toolbar */}
              <div className="bg-white p-4 rounded-xl border border-[#E2E8F0] flex flex-wrap items-center justify-between gap-3 shadow-xs">
                <div className="flex items-center gap-2">
                  <Select
                    value={planTypeFilter}
                    onChange={(e) => setPlanTypeFilter(e.target.value)}
                    className="text-xs py-1"
                  >
                    <option value="ALL">All Plan Types</option>
                    <option value="WEEKLY">Weekly Plans</option>
                    <option value="MONTHLY">Monthly Plans</option>
                  </Select>
                  <Select
                    value={planStatusFilter}
                    onChange={(e) => setPlanStatusFilter(e.target.value)}
                    className="text-xs py-1"
                  >
                    <option value="ALL">All Approval Statuses</option>
                    <option value="DRAFT">Draft</option>
                    <option value="SUBMITTED">Submitted</option>
                    <option value="APPROVED">Approved</option>
                    <option value="RETURNED_FOR_CORRECTION">Returned for Correction</option>
                    <option value="REJECTED">Rejected</option>
                  </Select>
                </div>
              </div>

              {/* Plans List */}
              {isLoading ? (
                <div className="text-center py-12 text-xs text-gray-500">Loading work plans...</div>
              ) : filteredPlans.length === 0 ? (
                <div className="text-center py-12 bg-white rounded-xl border border-dashed border-gray-300">
                  <CalendarDays className="w-8 h-8 text-gray-400 mx-auto mb-2" />
                  <p className="text-xs font-semibold text-gray-700">No work plans found</p>
                  <p className="text-[11px] text-gray-400 mt-0.5">Submit weekly and monthly targets to organize field activities.</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {filteredPlans.map((p) => {
                    const isOwner = employee && p.employee_id === employee.id;
                    const canReview = isManager && employee && p.employee_id !== employee.id;

                    return (
                      <div
                        key={p.id}
                        className="bg-white border border-[#CBD5E1] rounded-xl p-4 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4"
                      >
                        <div className="space-y-1.5 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="px-2 py-0.5 bg-indigo-50 text-indigo-700 rounded text-[10px] font-bold">
                              {p.plan_type}
                            </span>
                            <StatusBadge status={p.approval_status} size="sm" />
                            <span className="text-xs text-gray-500">
                              Period: <strong className="text-gray-800">{p.start_date}</strong> to <strong className="text-gray-800">{p.end_date}</strong>
                            </span>
                          </div>
                          <h3 className="text-sm font-bold text-[#122F53]">{p.title}</h3>
                          {p.objectives && (
                            <p className="text-xs text-[#64748B]">{p.objectives}</p>
                          )}
                          {p.review_remarks && (
                            <div className="text-[11px] text-amber-800 bg-amber-50 px-2.5 py-1 rounded border border-amber-200 mt-1 inline-block">
                              Supervisor Remark: {p.review_remarks}
                            </div>
                          )}
                        </div>

                        <div className="flex items-center gap-2">
                          {isOwner && (p.approval_status === "DRAFT" || p.approval_status === "RETURNED_FOR_CORRECTION") && (
                            <Button
                              variant="primary"
                              size="sm"
                              onClick={() => handleSubmitPlan(p)}
                              className="text-xs bg-[#122F53]"
                            >
                              Submit for Approval
                            </Button>
                          )}

                          {canReview && p.approval_status === "SUBMITTED" && (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => {
                                setSelectedPlan(p);
                                setIsReviewPlanModalOpen(true);
                              }}
                              className="text-xs text-emerald-700 border-emerald-300 hover:bg-emerald-50"
                            >
                              Review Plan
                            </Button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* TAB 3: DAILY ACTIVITIES (DAR) */}
          {activeTab === "dar" && (
            <div className="space-y-4">
              <div className="flex items-center justify-between bg-white p-4 rounded-xl border border-[#CBD5E1]">
                <div className="text-xs text-[#64748B]">
                  Authoritative record of work executed against assigned tasks and field itineraries.
                </div>
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => setIsLogActivityOpen(true)}
                  className="text-xs gap-1.5 bg-[#122F53]"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Log Daily DAR
                </Button>
              </div>

              {isLoading ? (
                <div className="text-center py-12 text-xs text-gray-500">Loading daily activities...</div>
              ) : activities.length === 0 ? (
                <div className="text-center py-12 bg-white rounded-xl border border-dashed border-gray-300">
                  <CalendarClock className="w-8 h-8 text-gray-400 mx-auto mb-2" />
                  <p className="text-xs font-semibold text-gray-700">No daily activities logged</p>
                  <p className="text-[11px] text-gray-400 mt-0.5">Log daily activity hours, outputs, and linked tasks.</p>
                </div>
              ) : (
                <div className="bg-white border border-[#CBD5E1] rounded-xl overflow-hidden shadow-xs">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[#64748B]">
                          <th className="py-2.5 px-3 font-semibold">Date</th>
                          <th className="py-2.5 px-3 font-semibold">Activity Type</th>
                          <th className="py-2.5 px-3 font-semibold">Duration (hrs)</th>
                          <th className="py-2.5 px-3 font-semibold">Location</th>
                          <th className="py-2.5 px-3 font-semibold">Quantifiable Output</th>
                          <th className="py-2.5 px-3 font-semibold">Linked Entity</th>
                          <th className="py-2.5 px-3 font-semibold">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F1F5F9]">
                        {activities.map((a) => (
                          <tr key={a.id} className="hover:bg-slate-50 transition-colors">
                            <td className="py-2.5 px-3 font-semibold text-slate-800 whitespace-nowrap">
                              {a.activity_date}
                            </td>
                            <td className="py-2.5 px-3 text-slate-700">
                              <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-800 text-[11px] font-medium">
                                {a.activity_type}
                              </span>
                            </td>
                            <td className="py-2.5 px-3 font-bold text-slate-800">{a.duration_hours}h</td>
                            <td className="py-2.5 px-3 text-slate-600 max-w-[150px] truncate">
                              {a.location_description}
                            </td>
                            <td className="py-2.5 px-3 text-slate-700 max-w-[200px] truncate">
                              {a.quantifiable_output}
                            </td>
                            <td className="py-2.5 px-3 text-[11px]">
                              {a.assigned_task_id ? (
                                <span className="text-blue-600 bg-blue-50 px-1.5 py-0.5 rounded font-medium">
                                  Task Linked
                                </span>
                              ) : a.work_plan_id ? (
                                <span className="text-indigo-600 bg-indigo-50 px-1.5 py-0.5 rounded font-medium">
                                  Plan Linked
                                </span>
                              ) : (
                                <span className="text-gray-400">Direct</span>
                              )}
                            </td>
                            <td className="py-2.5 px-3 whitespace-nowrap">
                              <StatusBadge status={a.approval_status} size="sm" />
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

          {/* TAB 4: OPERATIONAL REPORTS & AGGREGATION */}
          {activeTab === "reports" && (
            <div className="space-y-6">
              {/* Aggregation Metric Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <Card className="border-[#CBD5E1]">
                  <CardHeader className="pb-1">
                    <span className="text-[11px] font-semibold text-[#64748B] uppercase tracking-wider">
                      Total Activities
                    </span>
                    <h2 className="text-2xl font-black text-[#122F53] mt-1">
                      {metrics?.totalActivitiesCount ?? 0}
                    </h2>
                  </CardHeader>
                  <CardContent className="pt-0">
                    <p className="text-[11px] text-[#64748B]">Distinct non-duplicated entries</p>
                  </CardContent>
                </Card>

                <Card className="border-[#CBD5E1]">
                  <CardHeader className="pb-1">
                    <span className="text-[11px] font-semibold text-[#64748B] uppercase tracking-wider">
                      Cumulative Duration
                    </span>
                    <h2 className="text-2xl font-black text-[#122F53] mt-1">
                      {metrics?.totalDurationHours ?? 0} <span className="text-sm font-semibold">hrs</span>
                    </h2>
                  </CardHeader>
                  <CardContent className="pt-0">
                    <p className="text-[11px] text-[#64748B]">Accredited operational work hours</p>
                  </CardContent>
                </Card>

                <Card className="border-[#CBD5E1]">
                  <CardHeader className="pb-1">
                    <span className="text-[11px] font-semibold text-[#64748B] uppercase tracking-wider">
                      Distinct Tasks Worked
                    </span>
                    <h2 className="text-2xl font-black text-[#122F53] mt-1">
                      {metrics?.distinctTasksCount ?? 0}
                    </h2>
                  </CardHeader>
                  <CardContent className="pt-0">
                    <p className="text-[11px] text-[#64748B]">Unique assigned task associations</p>
                  </CardContent>
                </Card>

                <Card className="border-[#CBD5E1]">
                  <CardHeader className="pb-1">
                    <span className="text-[11px] font-semibold text-[#64748B] uppercase tracking-wider">
                      Distinct Plans Active
                    </span>
                    <h2 className="text-2xl font-black text-[#122F53] mt-1">
                      {metrics?.distinctWorkPlansCount ?? 0}
                    </h2>
                  </CardHeader>
                  <CardContent className="pt-0">
                    <p className="text-[11px] text-[#64748B]">Approved or submitted work plans</p>
                  </CardContent>
                </Card>
              </div>

              {/* Aggregation Details & Export */}
              <div className="bg-white border border-[#CBD5E1] rounded-xl p-5 shadow-xs space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#E2E8F0] pb-4">
                  <div>
                    <h3 className="text-sm font-bold text-[#122F53]">Authoritative Work Log Export</h3>
                    <p className="text-xs text-[#64748B] mt-0.5">
                      Deterministic operational aggregation without cross-entity double counting.
                    </p>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handleExportCSV}
                    disabled={!activities.length}
                    className="text-xs gap-1.5 self-start sm:self-auto"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Export CSV Report
                  </Button>
                </div>

                {/* Date breakdown */}
                {dateSummaries.length > 0 ? (
                  <div className="space-y-2">
                    <h4 className="text-xs font-semibold text-[#122F53]">Activity Breakdown by Date</h4>
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
                      {dateSummaries.map((ds) => (
                        <div key={ds.date} className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-xs">
                          <div className="text-[#64748B] text-[11px]">{ds.date}</div>
                          <div className="font-bold text-[#122F53] mt-0.5">{ds.totalDurationHours} hrs ({ds.activitiesCount} activities)</div>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-gray-500 py-4 text-center">No activity records to aggregate.</p>
                )}
              </div>
            </div>
          )}
        </div>

        {/* MODAL: ASSIGN TASK */}
        <Modal
          isOpen={isCreateTaskOpen}
          onClose={() => setIsCreateTaskOpen(false)}
          title="Assign New Task"
          description="Create a scoped assignment with completion criteria for an employee."
        >
          <form onSubmit={handleCreateTask} className="space-y-4 text-xs">
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Task Title *</label>
              <Input
                required
                value={newTaskTitle}
                onChange={(e) => setNewTaskTitle(e.target.value)}
                placeholder="e.g. Conduct SHG Loan Recovery Audit"
              />
            </div>
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Description</label>
              <Textarea
                rows={3}
                value={newTaskDesc}
                onChange={(e) => setNewTaskDesc(e.target.value)}
                placeholder="Detailed objectives and instructions..."
              />
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block font-semibold text-gray-700 mb-1">Priority *</label>
                <Select
                  value={newTaskPriority}
                  onChange={(e) => setNewTaskPriority(e.target.value as TaskPriority)}
                >
                  <option value="LOW">Low</option>
                  <option value="MEDIUM">Medium</option>
                  <option value="HIGH">High</option>
                  <option value="URGENT">Urgent</option>
                </Select>
              </div>
              <div>
                <label className="block font-semibold text-gray-700 mb-1">Start Date</label>
                <Input
                  type="date"
                  value={newTaskStartDate}
                  onChange={(e) => setNewTaskStartDate(e.target.value)}
                />
              </div>
              <div>
                <label className="block font-semibold text-gray-700 mb-1">Due Date *</label>
                <Input
                  type="date"
                  required
                  value={newTaskDueDate}
                  onChange={(e) => setNewTaskDueDate(e.target.value)}
                />
              </div>
            </div>
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Assignee Employee ID *</label>
              <Input
                required
                value={newTaskAssigneeId}
                onChange={(e) => setNewTaskAssigneeId(e.target.value)}
                placeholder={employee?.id || "UUID of subordinate"}
              />
              <span className="text-[10px] text-gray-400">Leave blank or use your ID for self-assignment</span>
            </div>
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Expected Output</label>
              <Input
                value={newTaskExpectedOutput}
                onChange={(e) => setNewTaskExpectedOutput(e.target.value)}
                placeholder="e.g. Signed attendance register and audit summary report"
              />
            </div>
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Completion Criteria</label>
              <Input
                value={newTaskCompletionCriteria}
                onChange={(e) => setNewTaskCompletionCriteria(e.target.value)}
                placeholder="e.g. Supervisor sign-off and geotagged report upload"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" size="sm" onClick={() => setIsCreateTaskOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" size="sm" className="bg-[#122F53]">
                Assign Task
              </Button>
            </div>
          </form>
        </Modal>

        {/* MODAL: RECORD PROGRESS */}
        <Modal
          isOpen={isProgressModalOpen}
          onClose={() => setIsProgressModalOpen(false)}
          title={`Log Progress: ${selectedTask?.title || ""}`}
          description="Update task milestone completion percentage and work logs."
        >
          <form onSubmit={handleRecordProgress} className="space-y-4 text-xs">
            <div>
              <div className="flex justify-between font-semibold text-gray-700 mb-1">
                <span>Progress Percentage:</span>
                <span className="font-bold text-[#122F53]">{progressPercent}%</span>
              </div>
              <input
                type="range"
                min="0"
                max="100"
                value={progressPercent}
                onChange={(e) => setProgressPercent(Number(e.target.value))}
                className="w-full accent-[#122F53]"
              />
            </div>
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Work Performed *</label>
              <Textarea
                rows={3}
                required
                value={progressWorkPerformed}
                onChange={(e) => setProgressWorkPerformed(e.target.value)}
                placeholder="Describe actions taken during this period..."
              />
            </div>
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Blockers / Challenges</label>
              <Input
                value={progressBlockers}
                onChange={(e) => setProgressBlockers(e.target.value)}
                placeholder="Any external dependencies or delays..."
              />
            </div>
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Evidence / Attachment URL</label>
              <Input
                value={progressAttachmentUrl}
                onChange={(e) => setProgressAttachmentUrl(e.target.value)}
                placeholder="https://... or storage path"
              />
            </div>
            <div className="flex items-center gap-2 pt-1">
              <input
                type="checkbox"
                id="submitForReview"
                checked={progressSubmitForReview}
                onChange={(e) => setProgressSubmitForReview(e.target.checked)}
                className="rounded text-[#122F53]"
              />
              <label htmlFor="submitForReview" className="font-semibold text-gray-700">
                Submit this task for completion review
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" size="sm" onClick={() => setIsProgressModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" size="sm" className="bg-[#122F53]">
                Save Progress
              </Button>
            </div>
          </form>
        </Modal>

        {/* MODAL: REVIEW TASK */}
        <Modal
          isOpen={isReviewTaskModalOpen}
          onClose={() => setIsReviewTaskModalOpen(false)}
          title={`Review Task Completion: ${selectedTask?.title || ""}`}
          description="Supervisor sign-off for submitted task completion."
        >
          <form onSubmit={handleReviewTask} className="space-y-4 text-xs">
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Decision *</label>
              <Select
                value={taskReviewAction}
                onChange={(e) => setTaskReviewAction(e.target.value as "APPROVE_COMPLETION" | "RETURN_FOR_CORRECTION")}
              >
                <option value="APPROVE_COMPLETION">Approve Completion</option>
                <option value="RETURN_FOR_CORRECTION">Return for Correction</option>
              </Select>
            </div>
            <div>
              <label className="block font-semibold text-gray-700 mb-1">
                Remarks {taskReviewAction === "RETURN_FOR_CORRECTION" ? "*" : "(Optional)"}
              </label>
              <Textarea
                rows={3}
                required={taskReviewAction === "RETURN_FOR_CORRECTION"}
                value={taskReviewRemarks}
                onChange={(e) => setTaskReviewRemarks(e.target.value)}
                placeholder="Add audit feedback or required corrections..."
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" size="sm" onClick={() => setIsReviewTaskModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" size="sm" className="bg-[#122F53]">
                Confirm Decision
              </Button>
            </div>
          </form>
        </Modal>

        {/* MODAL: CREATE WORK PLAN */}
        <Modal
          isOpen={isCreatePlanOpen}
          onClose={() => setIsCreatePlanOpen(false)}
          title="Create Work Plan"
          description="Define weekly or monthly planned objectives and line items."
          maxWidth="lg"
        >
          <form onSubmit={handleCreatePlan} className="space-y-4 text-xs">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-gray-700 mb-1">Plan Title *</label>
                <Input
                  required
                  value={newPlanTitle}
                  onChange={(e) => setNewPlanTitle(e.target.value)}
                  placeholder="e.g. October Week 4 Block Plan"
                />
              </div>
              <div>
                <label className="block font-semibold text-gray-700 mb-1">Plan Type *</label>
                <Select
                  value={newPlanType}
                  onChange={(e) => setNewPlanType(e.target.value as PlanType)}
                >
                  <option value="WEEKLY">Weekly Plan</option>
                  <option value="MONTHLY">Monthly Plan</option>
                </Select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-gray-700 mb-1">Start Date *</label>
                <Input
                  type="date"
                  required
                  value={newPlanStartDate}
                  onChange={(e) => setNewPlanStartDate(e.target.value)}
                />
              </div>
              <div>
                <label className="block font-semibold text-gray-700 mb-1">End Date *</label>
                <Input
                  type="date"
                  required
                  value={newPlanEndDate}
                  onChange={(e) => setNewPlanEndDate(e.target.value)}
                />
              </div>
            </div>
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Overall Objectives</label>
              <Textarea
                rows={2}
                value={newPlanObjectives}
                onChange={(e) => setNewPlanObjectives(e.target.value)}
                placeholder="High-level targets and deliverables for this reporting period..."
              />
            </div>

            {/* Planned Activities Builder */}
            <div className="border-t border-slate-200 pt-3">
              <div className="flex items-center justify-between mb-2">
                <span className="font-bold text-gray-800">Planned Line Items ({plannedActivities.length})</span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleAddPlannedActivityRow}
                  className="text-[11px] h-7"
                >
                  + Add Activity Item
                </Button>
              </div>

              <div className="space-y-2 max-h-48 overflow-y-auto">
                {plannedActivities.map((pa, idx) => (
                  <div key={idx} className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg space-y-2">
                    <div className="grid grid-cols-2 gap-2">
                      <Input
                        required
                        placeholder="Activity Title *"
                        value={pa.title}
                        onChange={(e) => {
                          const updated = [...plannedActivities];
                          updated[idx].title = e.target.value;
                          setPlannedActivities(updated);
                        }}
                      />
                      <Input
                        type="date"
                        required
                        value={pa.planned_date}
                        onChange={(e) => {
                          const updated = [...plannedActivities];
                          updated[idx].planned_date = e.target.value;
                          setPlannedActivities(updated);
                        }}
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <Input
                        placeholder="Target Metric (e.g. 25 Farmers)"
                        value={pa.target_metric}
                        onChange={(e) => {
                          const updated = [...plannedActivities];
                          updated[idx].target_metric = e.target.value;
                          setPlannedActivities(updated);
                        }}
                      />
                      <Input
                        required
                        placeholder="Expected Output *"
                        value={pa.expected_output}
                        onChange={(e) => {
                          const updated = [...plannedActivities];
                          updated[idx].expected_output = e.target.value;
                          setPlannedActivities(updated);
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" size="sm" onClick={() => setIsCreatePlanOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" size="sm" className="bg-[#122F53]">
                Save Plan Draft
              </Button>
            </div>
          </form>
        </Modal>

        {/* MODAL: REVIEW WORK PLAN */}
        <Modal
          isOpen={isReviewPlanModalOpen}
          onClose={() => setIsReviewPlanModalOpen(false)}
          title={`Review Work Plan: ${selectedPlan?.title || ""}`}
          description="Supervisor review for submitted employee work plan."
        >
          <form onSubmit={handleReviewPlan} className="space-y-4 text-xs">
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Decision *</label>
              <Select
                value={planReviewAction}
                onChange={(e) => setPlanReviewAction(e.target.value as "APPROVE" | "RETURN_FOR_CORRECTION" | "REJECT")}
              >
                <option value="APPROVE">Approve Plan</option>
                <option value="RETURN_FOR_CORRECTION">Return for Correction</option>
                <option value="REJECT">Reject Plan</option>
              </Select>
            </div>
            <div>
              <label className="block font-semibold text-gray-700 mb-1">
                Remarks {planReviewAction === "RETURN_FOR_CORRECTION" ? "*" : "(Optional)"}
              </label>
              <Textarea
                rows={3}
                required={planReviewAction === "RETURN_FOR_CORRECTION"}
                value={planReviewRemarks}
                onChange={(e) => setPlanReviewRemarks(e.target.value)}
                placeholder="Detailed guidance or remarks for employee..."
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" size="sm" onClick={() => setIsReviewPlanModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" size="sm" className="bg-[#122F53]">
                Confirm Review
              </Button>
            </div>
          </form>
        </Modal>

        {/* MODAL: LOG DAILY ACTIVITY */}
        <Modal
          isOpen={isLogActivityOpen}
          onClose={() => setIsLogActivityOpen(false)}
          title="Log Daily Activity (DAR)"
          description="Submit work executed with optional links to tasks and work plans."
        >
          <form onSubmit={handleLogActivity} className="space-y-4 text-xs">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-gray-700 mb-1">Activity Date *</label>
                <Input
                  type="date"
                  required
                  value={actDate}
                  onChange={(e) => setActDate(e.target.value)}
                />
              </div>
              <div>
                <label className="block font-semibold text-gray-700 mb-1">Duration (Hours) *</label>
                <Input
                  type="number"
                  step="0.5"
                  min="0.1"
                  max="24.0"
                  required
                  value={actDuration}
                  onChange={(e) => setActDuration(e.target.value)}
                />
              </div>
            </div>
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Activity Type *</label>
              <Select value={actType} onChange={(e) => setActType(e.target.value)}>
                <option value="VILLAGE_MEETING">Village Community Meeting</option>
                <option value="SHG_VERIFICATION">SHG Enterprise Verification</option>
                <option value="FIELD_DEMONSTRATION">Agricultural Field Demonstration</option>
                <option value="TRAINING_SESSION">Farmer Training Session</option>
                <option value="OFFICE_ADMIN">Documentation & MIS Review</option>
              </Select>
            </div>
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Location Description *</label>
              <Input
                required
                value={actLocation}
                onChange={(e) => setActLocation(e.target.value)}
                placeholder="e.g. Village Panchayat Bhawan, Block Anand"
              />
            </div>
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Quantifiable Output *</label>
              <Input
                required
                value={actOutput}
                onChange={(e) => setActOutput(e.target.value)}
                placeholder="e.g. 24 farmers registered; 3 SHGs audited"
              />
            </div>
            <div className="grid grid-cols-2 gap-3 border-t border-slate-200 pt-3">
              <div>
                <label className="block font-semibold text-gray-700 mb-1">Link to Assigned Task</label>
                <Select value={actLinkedTaskId} onChange={(e) => setActLinkedTaskId(e.target.value)}>
                  <option value="">None (Independent)</option>
                  {tasks.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.title}
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <label className="block font-semibold text-gray-700 mb-1">Link to Work Plan</label>
                <Select value={actLinkedPlanId} onChange={(e) => setActLinkedPlanId(e.target.value)}>
                  <option value="">None (Independent)</option>
                  {workPlans.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.title}
                    </option>
                  ))}
                </Select>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" size="sm" onClick={() => setIsLogActivityOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" size="sm" className="bg-[#122F53]">
                Save Daily Activity
              </Button>
            </div>
          </form>
        </Modal>
      </AppShell>
    </ProtectedRoute>
  );
}

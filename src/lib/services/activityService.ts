/**
 * Daily Activity Service Layer & Reporting Engine
 * Enterprise HR MIS: Swayamshree Project 2.0 (BAIF Gujarat)
 *
 * Implements:
 * - Daily Activity recording with full integration (Tasks, Work Plans, Field Visits, Tours)
 * - Duration validation (0.1 to 24.0 hours) & legitimate multiple daily activities
 * - Deterministic, non-duplicated operational activity aggregation
 * - Scoped CSV report generation
 */

import { supabase } from "@/lib/supabase/client";
import { PlatformBridge } from "@/lib/platform/bridge";
import { syncEngine } from "@/lib/sync/syncEngine";
import {
  DailyActivityRow,
  DailyActivityWithDetails,
  CreateDailyActivityPayload,
  ActivityAggregationMetrics,
  EmployeeActivitySummary,
  DateWiseActivitySummary,
} from "@/types/workPlanning";
import { ValidationError } from "@/lib/errors";

export class ActivityService {
  /**
   * Records a daily activity entry.
   * Validates duration (0.1 <= duration <= 24.0) and persists offline durably if offline.
   */
  static async recordDailyActivity(
    payload: CreateDailyActivityPayload,
    authUserId: string
  ): Promise<{ activity: Partial<DailyActivityRow>; isQueuedOffline: boolean }> {
    if (payload.durationHours < 0.1 || payload.durationHours > 24.0) {
      throw new ValidationError("Duration hours must be between 0.1 and 24.0 hours.");
    }

    if (!payload.locationDescription || payload.locationDescription.trim().length < 3) {
      throw new ValidationError("Location description is mandatory (minimum 3 characters).");
    }

    if (!payload.quantifiableOutput || payload.quantifiableOutput.trim().length < 3) {
      throw new ValidationError("Quantifiable output is mandatory (minimum 3 characters).");
    }

    const activityData = {
      employee_id: payload.employeeId,
      project_id: payload.projectId || "00000000-0000-0000-0000-000000000001",
      activity_date: payload.activityDate,
      activity_type: payload.activityType,
      duration_hours: Number(payload.durationHours),
      location_description: payload.locationDescription.trim(),
      quantifiable_output: payload.quantifiableOutput.trim(),
      work_plan_id: payload.workPlanId || null,
      planned_activity_id: payload.plannedActivityId || null,
      assigned_task_id: payload.assignedTaskId || null,
      field_visit_id: payload.fieldVisitId || null,
      tour_plan_id: payload.tourPlanId || null,
      district_id: payload.districtId || null,
      block_id: payload.blockId || null,
      remarks: payload.remarks ? payload.remarks.trim() : null,
      latitude: payload.latitude || null,
      longitude: payload.longitude || null,
      photo_storage_path: payload.photoStoragePath || null,
      approval_status: "SUBMITTED" as const,
    };

    const netStatus = await PlatformBridge.getNetworkStatus();

    if (!netStatus.connected) {
      const mutation = await syncEngine.queueMutation(
        "DAILY_ACTIVITY",
        activityData,
        authUserId,
        payload.employeeId
      );

      return {
        activity: {
          id: mutation.id,
          ...activityData,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        },
        isQueuedOffline: true,
      };
    }

    try {
      const clientMutationId = crypto.randomUUID();
      const { data, error } = await (supabase as any)
        .from("daily_activities")
        .insert({
          ...activityData,
          client_mutation_id: clientMutationId,
        })
        .select()
        .single();

      if (error) {
        throw new Error(`Failed to save daily activity: ${error.message}`);
      }

      return {
        activity: data as DailyActivityRow,
        isQueuedOffline: false,
      };
    } catch (err) {
      if (err instanceof ValidationError) throw err;

      const mutation = await syncEngine.queueMutation(
        "DAILY_ACTIVITY",
        activityData,
        authUserId,
        payload.employeeId
      );

      return {
        activity: {
          id: mutation.id,
          ...activityData,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        },
        isQueuedOffline: true,
      };
    }
  }

  /**
   * Retrieves daily activities matching filter criteria.
   */
  static async getDailyActivities(params: {
    employeeId?: string;
    startDate?: string;
    endDate?: string;
    projectId?: string;
    assignedTaskId?: string;
    workPlanId?: string;
    status?: string;
  }): Promise<DailyActivityWithDetails[]> {
    try {
      let query = (supabase as any)
        .from("daily_activities")
        .select(`
          *,
          employee:employee_id (
            id,
            employee_code,
            full_name,
            designation
          ),
          project:project_id (
            id,
            name
          ),
          task:assigned_task_id (
            id,
            title,
            status
          ),
          work_plan:work_plan_id (
            id,
            title,
            plan_type
          )
        `)
        .order("activity_date", { ascending: false });

      if (params.employeeId) {
        query = query.eq("employee_id", params.employeeId);
      }
      if (params.startDate) {
        query = query.gte("activity_date", params.startDate);
      }
      if (params.endDate) {
        query = query.lte("activity_date", params.endDate);
      }
      if (params.projectId && params.projectId !== "ALL") {
        query = query.eq("project_id", params.projectId);
      }
      if (params.assignedTaskId) {
        query = query.eq("assigned_task_id", params.assignedTaskId);
      }
      if (params.workPlanId) {
        query = query.eq("work_plan_id", params.workPlanId);
      }
      if (params.status && params.status !== "ALL") {
        query = query.eq("approval_status", params.status);
      }

      const { data, error } = await query;
      if (error) throw error;
      return (data || []) as DailyActivityWithDetails[];
    } catch {
      return [];
    }
  }

  /**
   * Deterministically aggregates operational activity metrics.
   * Prevents double-counting caused by multi-entity joins.
   */
  static async getActivityAggregation(params: {
    employeeId?: string;
    startDate?: string;
    endDate?: string;
    projectId?: string;
    districtId?: string;
  }): Promise<{
    metrics: ActivityAggregationMetrics;
    employeeSummaries: EmployeeActivitySummary[];
    dateSummaries: DateWiseActivitySummary[];
  }> {
    const activities = await this.getDailyActivities({
      employeeId: params.employeeId,
      startDate: params.startDate,
      endDate: params.endDate,
      projectId: params.projectId,
    });

    const distinctTaskIds = new Set<string>();
    const distinctWorkPlanIds = new Set<string>();
    let totalDurationHours = 0;

    const employeeMap = new Map<
      string,
      {
        employeeId: string;
        employeeCode: string;
        fullName: string;
        designation: string;
        department: string;
        activitiesCount: number;
        taskIds: Set<string>;
        totalHours: number;
        distinctDates: Set<string>;
      }
    >();

    const dateMap = new Map<
      string,
      {
        date: string;
        activitiesCount: number;
        totalHours: number;
        employeeIds: Set<string>;
      }
    >();

    for (const act of activities) {
      const hours = Number(act.duration_hours) || 0;
      totalDurationHours += hours;

      if (act.assigned_task_id) {
        distinctTaskIds.add(act.assigned_task_id);
      }
      if (act.work_plan_id) {
        distinctWorkPlanIds.add(act.work_plan_id);
      }

      // 1. Group by employee
      const empId = act.employee_id;
      if (!employeeMap.has(empId)) {
        employeeMap.set(empId, {
          employeeId: empId,
          employeeCode: act.employee?.employee_code || "EMP",
          fullName: act.employee?.full_name || "Employee",
          designation: act.employee?.designation || "-",
          department: "-",
          activitiesCount: 0,
          taskIds: new Set<string>(),
          totalHours: 0,
          distinctDates: new Set<string>(),
        });
      }
      const empEntry = employeeMap.get(empId)!;
      empEntry.activitiesCount += 1;
      empEntry.totalHours += hours;
      empEntry.distinctDates.add(act.activity_date);
      if (act.assigned_task_id) empEntry.taskIds.add(act.assigned_task_id);

      // 2. Group by date
      const d = act.activity_date;
      if (!dateMap.has(d)) {
        dateMap.set(d, {
          date: d,
          activitiesCount: 0,
          totalHours: 0,
          employeeIds: new Set<string>(),
        });
      }
      const dateEntry = dateMap.get(d)!;
      dateEntry.activitiesCount += 1;
      dateEntry.totalHours += hours;
      dateEntry.employeeIds.add(empId);
    }

    const employeeSummaries: EmployeeActivitySummary[] = Array.from(
      employeeMap.values()
    ).map((e) => ({
      employeeId: e.employeeId,
      employeeCode: e.employeeCode,
      fullName: e.fullName,
      designation: e.designation,
      department: e.department,
      activitiesCount: e.activitiesCount,
      distinctTasksCount: e.taskIds.size,
      totalDurationHours: Number(e.totalHours.toFixed(1)),
      averageHoursPerDay:
        e.distinctDates.size > 0
          ? Number((e.totalHours / e.distinctDates.size).toFixed(1))
          : 0,
    }));

    const dateSummaries: DateWiseActivitySummary[] = Array.from(dateMap.values())
      .sort((a, b) => b.date.localeCompare(a.date))
      .map((d) => ({
        date: d.date,
        activitiesCount: d.activitiesCount,
        totalDurationHours: Number(d.totalHours.toFixed(1)),
        distinctEmployeesCount: d.employeeIds.size,
      }));

    const metrics: ActivityAggregationMetrics = {
      totalActivitiesCount: activities.length,
      distinctTasksCount: distinctTaskIds.size,
      distinctWorkPlansCount: distinctWorkPlanIds.size,
      totalDurationHours: Number(totalDurationHours.toFixed(1)),
      averageHoursPerActivity:
        activities.length > 0
          ? Number((totalDurationHours / activities.length).toFixed(1))
          : 0,
      completedTasksCount: 0,
      approvedPlansCount: 0,
    };

    return {
      metrics,
      employeeSummaries,
      dateSummaries,
    };
  }

  /**
   * Generates formatted CSV string for activity export.
   */
  static exportActivitiesCSV(activities: DailyActivityWithDetails[]): string {
    const headers = [
      "Activity ID",
      "Date",
      "Employee Code",
      "Employee Name",
      "Activity Type",
      "Duration (Hours)",
      "Location",
      "Quantifiable Output",
      "Linked Task",
      "Linked Work Plan",
      "Status",
      "Remarks",
    ];

    const rows = activities.map((a) => [
      a.id,
      a.activity_date,
      a.employee?.employee_code || "",
      `"${(a.employee?.full_name || "").replace(/"/g, '""')}"`,
      a.activity_type,
      a.duration_hours,
      `"${(a.location_description || "").replace(/"/g, '""')}"`,
      `"${(a.quantifiable_output || "").replace(/"/g, '""')}"`,
      `"${(a.task?.title || "").replace(/"/g, '""')}"`,
      `"${(a.work_plan?.title || "").replace(/"/g, '""')}"`,
      a.approval_status,
      `"${(a.remarks || "").replace(/"/g, '""')}"`,
    ]);

    return [headers.join(","), ...rows.map((row) => row.join(","))].join("\n");
  }
}

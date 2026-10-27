/**
 * Work Planning Service Layer
 * Enterprise HR MIS: Swayamshree Project 2.0 (BAIF Gujarat)
 *
 * Implements:
 * - Weekly & Monthly Work Plan creation and lifecycle management
 * - Multi-activity planned objectives linked to plans and tasks
 * - Review and approval workflow with strict anti-self-approval
 * - Offline queueing and resilient submission
 */

import { supabase } from "@/lib/supabase/client";
import { PlatformBridge } from "@/lib/platform/bridge";
import { syncEngine } from "@/lib/sync/syncEngine";
import {
  WorkPlanRow,
  WorkPlanWithActivities,
  CreateWorkPlanPayload,
  ReviewWorkPlanPayload,
} from "@/types/workPlanning";
import { ValidationError, ConflictError, PermissionError, NotFoundError } from "@/lib/errors";

export class WorkPlanService {
  /**
   * Creates a new Work Plan with multiple planned activities.
   */
  static async createWorkPlan(
    payload: CreateWorkPlanPayload,
    authUserId: string
  ): Promise<{ plan: Partial<WorkPlanRow>; isQueuedOffline: boolean }> {
    if (!payload.title || payload.title.trim().length < 3) {
      throw new ValidationError("Work plan title is mandatory (minimum 3 characters).");
    }

    if (!payload.startDate || !payload.endDate) {
      throw new ValidationError("Start date and end date are mandatory.");
    }

    if (new Date(payload.endDate) < new Date(payload.startDate)) {
      throw new ValidationError("End date cannot precede start date.");
    }

    if (!payload.plannedActivities || payload.plannedActivities.length === 0) {
      throw new ValidationError("A work plan must contain at least one planned activity.");
    }

    for (let i = 0; i < payload.plannedActivities.length; i++) {
      const act = payload.plannedActivities[i];
      if (!act.title || act.title.trim().length < 3) {
        throw new ValidationError(`Planned activity #${i + 1} requires a valid title.`);
      }
      if (!act.expectedOutput || act.expectedOutput.trim().length < 3) {
        throw new ValidationError(`Planned activity #${i + 1} requires an expected output.`);
      }
    }

    const planData = {
      employee_id: payload.employeeId,
      project_id: payload.projectId || null,
      district_id: payload.districtId || null,
      block_id: payload.blockId || null,
      title: payload.title.trim(),
      plan_type: payload.planType,
      start_date: payload.startDate,
      end_date: payload.endDate,
      objectives: payload.objectives ? payload.objectives.trim() : null,
      approval_status: "DRAFT" as const,
      planned_activities: payload.plannedActivities.map((a) => ({
        assigned_task_id: a.assignedTaskId || null,
        title: a.title.trim(),
        activity_type: a.activityType,
        planned_date: a.plannedDate,
        planned_end_date: a.plannedEndDate || null,
        target_metric: a.targetMetric || null,
        expected_output: a.expectedOutput.trim(),
        location_description: a.locationDescription || null,
        status: "PLANNED",
      })),
    };

    const netStatus = await PlatformBridge.getNetworkStatus();

    if (!netStatus.connected) {
      const mutation = await syncEngine.queueMutation(
        "WORK_PLAN_CREATE",
        planData,
        authUserId,
        payload.employeeId
      );

      return {
        plan: {
          id: mutation.id,
          employee_id: payload.employeeId,
          title: payload.title,
          plan_type: payload.planType,
          start_date: payload.startDate,
          end_date: payload.endDate,
          approval_status: "DRAFT",
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        },
        isQueuedOffline: true,
      };
    }

    try {
      const clientMutationId = crypto.randomUUID();
      const { data: plan, error: planError } = await (supabase as any)
        .from("work_plans")
        .insert({
          employee_id: payload.employeeId,
          project_id: payload.projectId || null,
          district_id: payload.districtId || null,
          block_id: payload.blockId || null,
          title: payload.title.trim(),
          plan_type: payload.planType,
          start_date: payload.startDate,
          end_date: payload.endDate,
          objectives: payload.objectives ? payload.objectives.trim() : null,
          approval_status: "DRAFT",
          client_mutation_id: clientMutationId,
        })
        .select()
        .single();

      if (planError) {
        if (planError.code === "23505" || planError.message?.includes("uq_work_plan_active_period")) {
          throw new ConflictError(
            `An active ${payload.planType.toLowerCase()} work plan already exists for this reporting period (${payload.startDate}).`
          );
        }
        throw new Error(`Failed to create work plan: ${planError.message}`);
      }

      // Insert planned activities
      const activityRows = payload.plannedActivities.map((a) => ({
        work_plan_id: plan.id,
        assigned_task_id: a.assignedTaskId || null,
        title: a.title.trim(),
        activity_type: a.activityType,
        planned_date: a.plannedDate,
        planned_end_date: a.plannedEndDate || null,
        target_metric: a.targetMetric || null,
        expected_output: a.expectedOutput.trim(),
        location_description: a.locationDescription || null,
        status: "PLANNED",
      }));

      const { error: actError } = await (supabase as any)
        .from("planned_activities")
        .insert(activityRows);

      if (actError) {
        throw new Error(`Failed to create planned activities: ${actError.message}`);
      }

      return {
        plan: plan as WorkPlanRow,
        isQueuedOffline: false,
      };
    } catch (err) {
      if (err instanceof ConflictError || err instanceof ValidationError) throw err;

      // Transient fallback
      const mutation = await syncEngine.queueMutation(
        "WORK_PLAN_CREATE",
        planData,
        authUserId,
        payload.employeeId
      );

      return {
        plan: {
          id: mutation.id,
          employee_id: payload.employeeId,
          title: payload.title,
          plan_type: payload.planType,
          start_date: payload.startDate,
          end_date: payload.endDate,
          approval_status: "DRAFT",
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        },
        isQueuedOffline: true,
      };
    }
  }

  /**
   * Submits a draft work plan for review.
   */
  static async submitWorkPlan(
    planId: string,
    employeeId: string,
    authUserId: string
  ): Promise<{ isQueuedOffline: boolean }> {
    const netStatus = await PlatformBridge.getNetworkStatus();

    if (!netStatus.connected) {
      await syncEngine.queueMutation(
        "WORK_PLAN_SUBMIT",
        { plan_id: planId },
        authUserId,
        employeeId
      );
      return { isQueuedOffline: true };
    }

    const { error } = await (supabase as any)
      .from("work_plans")
      .update({
        approval_status: "SUBMITTED",
        submitted_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq("id", planId);

    if (error) {
      throw new Error(`Failed to submit work plan: ${error.message}`);
    }

    return { isQueuedOffline: false };
  }

  /**
   * Retrieves work plans matching filter parameters.
   */
  static async getWorkPlans(params: {
    employeeId?: string;
    isManagerView?: boolean;
    planType?: string;
    status?: string;
    projectId?: string;
  }): Promise<WorkPlanWithActivities[]> {
    try {
      let query = (supabase as any)
        .from("work_plans")
        .select(`
          *,
          planned_activities (*),
          employee:employee_id (
            id,
            employee_code,
            full_name,
            designation,
            department
          ),
          reviewer:reviewed_by_id (
            id,
            full_name
          ),
          project:project_id (
            id,
            name
          ),
          district:district_id (
            id,
            name
          ),
          block:block_id (
            id,
            name
          )
        `)
        .order("start_date", { ascending: false });

      if (params.employeeId && !params.isManagerView) {
        query = query.eq("employee_id", params.employeeId);
      }
      if (params.planType && params.planType !== "ALL") {
        query = query.eq("plan_type", params.planType);
      }
      if (params.status && params.status !== "ALL") {
        query = query.eq("approval_status", params.status);
      }
      if (params.projectId && params.projectId !== "ALL") {
        query = query.eq("project_id", params.projectId);
      }

      const { data, error } = await query;
      if (error) throw error;
      return (data || []) as WorkPlanWithActivities[];
    } catch {
      return [];
    }
  }

  /**
   * Retrieves a single work plan by ID with all planned activities.
   */
  static async getWorkPlanById(planId: string): Promise<WorkPlanWithActivities> {
    const { data, error } = await (supabase as any)
      .from("work_plans")
      .select(`
        *,
        planned_activities (*),
        employee:employee_id (
          id,
          employee_code,
          full_name,
          designation,
          department
        ),
        reviewer:reviewed_by_id (
          id,
          full_name
        ),
        project:project_id (
          id,
          name
        ),
        district:district_id (
          id,
          name
        ),
        block:block_id (
          id,
          name
        )
      `)
      .eq("id", planId)
      .single();

    if (error || !data) {
      throw new NotFoundError("Work plan not found.");
    }

    return data as WorkPlanWithActivities;
  }

  /**
   * Reviews a work plan (Approve, Return for Correction, or Reject).
   * Enforces strict separation of duties / anti-self-approval.
   */
  static async reviewWorkPlan(payload: ReviewWorkPlanPayload): Promise<void> {
    if (
      (payload.action === "RETURN_FOR_CORRECTION" || payload.action === "REJECT") &&
      (!payload.reviewRemarks || payload.reviewRemarks.trim().length < 5)
    ) {
      throw new ValidationError(
        "Correction / rejection remarks are mandatory and must be at least 5 characters."
      );
    }

    // 1. Fetch current plan to verify anti-self-approval
    const { data: plan, error: fetchErr } = await (supabase as any)
      .from("work_plans")
      .select("id, employee_id, approval_status")
      .eq("id", payload.planId)
      .single();

    if (fetchErr || !plan) {
      throw new NotFoundError("Work plan not found.");
    }

    if (plan.employee_id === payload.reviewerEmployeeId) {
      throw new PermissionError(
        "Separation of duties violation: Managers cannot approve or review their own work plans."
      );
    }

    if (plan.approval_status !== "SUBMITTED") {
      throw new ConflictError(
        `Work plan is in '${plan.approval_status}' status and cannot be reviewed.`
      );
    }

    const nextStatus =
      payload.action === "APPROVE"
        ? "APPROVED"
        : payload.action === "RETURN_FOR_CORRECTION"
        ? "RETURNED_FOR_CORRECTION"
        : "REJECTED";

    const { error: updateErr } = await (supabase as any)
      .from("work_plans")
      .update({
        approval_status: nextStatus,
        reviewed_by_id: payload.reviewerEmployeeId,
        reviewed_at: new Date().toISOString(),
        review_remarks: payload.reviewRemarks ? payload.reviewRemarks.trim() : null,
        updated_at: new Date().toISOString(),
      })
      .eq("id", payload.planId);

    if (updateErr) {
      throw new Error(`Failed to update work plan review status: ${updateErr.message}`);
    }
  }
}

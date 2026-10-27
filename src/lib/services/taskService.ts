/**
 * Task Management Service Layer
 * Enterprise HR MIS: Swayamshree Project 2.0 (BAIF Gujarat)
 *
 * Implements:
 * - Structured task assignment with role, project, and geographic scoping
 * - Overdue calculation and monitoring
 * - Progress update logging with history preservation
 * - Completion evidence handling and review workflow
 */

import { supabase } from "@/lib/supabase/client";
import { PlatformBridge } from "@/lib/platform/bridge";
import { syncEngine } from "@/lib/sync/syncEngine";
import {
  TaskRow,
  TaskWithDetails,
  CreateTaskPayload,
  RecordProgressPayload,
  ReviewTaskPayload,
} from "@/types/workPlanning";
import { ValidationError, PermissionError, NotFoundError } from "@/lib/errors";

export class TaskService {
  /**
   * Creates a new task assignment.
   */
  static async createTask(
    payload: CreateTaskPayload,
    authUserId: string
  ): Promise<{ task: Partial<TaskRow>; isQueuedOffline: boolean }> {
    if (!payload.title || payload.title.trim().length < 3) {
      throw new ValidationError("Task title is mandatory (minimum 3 characters).");
    }

    if (!payload.dueDate) {
      throw new ValidationError("Due date is mandatory.");
    }

    if (!payload.employeeId) {
      throw new ValidationError("Assigned employee is mandatory.");
    }

    // SEC-07-01: Verify assignee exists and is active
    const { data: assignee, error: empErr } = await (supabase as any)
      .from("employees")
      .select("id, is_active")
      .eq("id", payload.employeeId)
      .single();

    if (empErr || !assignee) {
      throw new NotFoundError("Assigned employee not found.");
    }

    if (!assignee.is_active) {
      throw new ValidationError("Tasks cannot be assigned to inactive or deactivated employees.");
    }

    const taskData = {
      title: payload.title.trim(),
      description: payload.description ? payload.description.trim() : null,
      employee_id: payload.employeeId,
      assigned_by_id: payload.assignedById,
      priority: payload.priority,
      status: "PENDING" as const,
      due_date: payload.dueDate,
      start_date: payload.startDate || null,
      project_id: payload.projectId || null,
      district_id: payload.districtId || null,
      block_id: payload.blockId || null,
      expected_output: payload.expectedOutput ? payload.expectedOutput.trim() : null,
      completion_criteria: payload.completionCriteria ? payload.completionCriteria.trim() : null,
    };

    const netStatus = await PlatformBridge.getNetworkStatus();

    if (!netStatus.connected) {
      const mutation = await syncEngine.queueMutation(
        "TASK_CREATE",
        taskData,
        authUserId,
        payload.assignedById
      );

      return {
        task: {
          id: mutation.id,
          ...taskData,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        },
        isQueuedOffline: true,
      };
    }

    try {
      const clientMutationId = crypto.randomUUID();
      const { data, error } = await (supabase as any)
        .from("assigned_tasks")
        .insert({
          ...taskData,
          client_mutation_id: clientMutationId,
        })
        .select()
        .single();

      if (error) {
        throw new Error(`Failed to create task: ${error.message}`);
      }

      return {
        task: data as TaskRow,
        isQueuedOffline: false,
      };
    } catch (err) {
      if (err instanceof ValidationError) throw err;

      const mutation = await syncEngine.queueMutation(
        "TASK_CREATE",
        taskData,
        authUserId,
        payload.assignedById
      );

      return {
        task: {
          id: mutation.id,
          ...taskData,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        },
        isQueuedOffline: true,
      };
    }
  }

  /**
   * Retrieves tasks matching filter criteria.
   * Dynamically computes is_overdue based on due_date.
   */
  static async getTasks(params: {
    assignedToEmployeeId?: string;
    assignedByEmployeeId?: string;
    status?: string;
    priority?: string;
    isOverdueOnly?: boolean;
    projectId?: string;
    districtId?: string;
  }): Promise<TaskWithDetails[]> {
    try {
      let query = (supabase as any)
        .from("assigned_tasks")
        .select(`
          *,
          progress_updates:task_progress_updates (*),
          assignee:employee_id (
            id,
            employee_code,
            full_name,
            designation
          ),
          assigner:assigned_by_id (
            id,
            employee_code,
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
        .order("due_date", { ascending: true });

      if (params.assignedToEmployeeId) {
        query = query.eq("employee_id", params.assignedToEmployeeId);
      }
      if (params.assignedByEmployeeId) {
        query = query.eq("assigned_by_id", params.assignedByEmployeeId);
      }
      if (params.status && params.status !== "ALL") {
        query = query.eq("status", params.status);
      }
      if (params.priority && params.priority !== "ALL") {
        query = query.eq("priority", params.priority);
      }
      if (params.projectId && params.projectId !== "ALL") {
        query = query.eq("project_id", params.projectId);
      }
      if (params.districtId && params.districtId !== "ALL") {
        query = query.eq("district_id", params.districtId);
      }

      const { data, error } = await query;
      if (error) throw error;

      const todayStr = new Date().toISOString().split("T")[0];

      let tasks = ((data || []) as TaskWithDetails[]).map((t) => {
        const isOverdue =
          t.due_date < todayStr &&
          t.status !== "COMPLETED" &&
          t.status !== "CANCELLED";
        return {
          ...t,
          is_overdue: isOverdue,
          status: isOverdue && t.status === "PENDING" ? "OVERDUE" : t.status,
        };
      });

      if (params.isOverdueOnly) {
        tasks = tasks.filter((t) => t.is_overdue);
      }

      return tasks;
    } catch {
      return [];
    }
  }

  /**
   * Retrieves single task by ID with progress update timeline.
   */
  static async getTaskById(taskId: string): Promise<TaskWithDetails> {
    const { data, error } = await (supabase as any)
      .from("assigned_tasks")
      .select(`
        *,
        progress_updates:task_progress_updates (*),
        assignee:employee_id (
          id,
          employee_code,
          full_name,
          designation
        ),
        assigner:assigned_by_id (
          id,
          employee_code,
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
      .eq("id", taskId)
      .single();

    if (error || !data) {
      throw new NotFoundError("Task not found.");
    }

    const todayStr = new Date().toISOString().split("T")[0];
    const isOverdue =
      data.due_date < todayStr &&
      data.status !== "COMPLETED" &&
      data.status !== "CANCELLED";

    return {
      ...data,
      is_overdue: isOverdue,
    } as TaskWithDetails;
  }

  /**
   * Records a progress update on a task.
   */
  static async recordProgressUpdate(
    payload: RecordProgressPayload,
    authUserId: string
  ): Promise<{ isQueuedOffline: boolean }> {
    if (payload.progressPercentage < 0 || payload.progressPercentage > 100) {
      throw new ValidationError("Progress percentage must be between 0 and 100.");
    }

    if (!payload.workPerformed || payload.workPerformed.trim().length < 5) {
      throw new ValidationError("Work performed description is mandatory (minimum 5 characters).");
    }

    const updateData = {
      task_id: payload.taskId,
      employee_id: payload.employeeId,
      progress_percentage: payload.progressPercentage,
      work_performed: payload.workPerformed.trim(),
      blockers: payload.blockers ? payload.blockers.trim() : null,
      notes: payload.notes ? payload.notes.trim() : null,
      attachment_url: payload.attachmentUrl || null,
      submitForReview: payload.submitForReview || false,
    };

    const netStatus = await PlatformBridge.getNetworkStatus();

    if (!netStatus.connected) {
      await syncEngine.queueMutation(
        "TASK_PROGRESS_UPDATE",
        updateData,
        authUserId,
        payload.employeeId
      );
      return { isQueuedOffline: true };
    }

    try {
      // 1. Insert progress update
      const { error: insErr } = await (supabase as any)
        .from("task_progress_updates")
        .insert({
          task_id: payload.taskId,
          employee_id: payload.employeeId,
          progress_percentage: payload.progressPercentage,
          work_performed: payload.workPerformed.trim(),
          blockers: payload.blockers ? payload.blockers.trim() : null,
          notes: payload.notes ? payload.notes.trim() : null,
          attachment_url: payload.attachmentUrl || null,
        });

      if (insErr) {
        throw new Error(`Failed to record progress: ${insErr.message}`);
      }

      // 2. Update parent task status if required
      const taskUpdates: Record<string, unknown> = {
        updated_at: new Date().toISOString(),
      };

      if (payload.progressPercentage === 100 || payload.submitForReview) {
        taskUpdates.status = "SUBMITTED_FOR_REVIEW";
        taskUpdates.completion_notes = payload.workPerformed.trim();
        if (payload.attachmentUrl) taskUpdates.completion_evidence_url = payload.attachmentUrl;
      } else if (payload.progressPercentage > 0) {
        taskUpdates.status = "IN_PROGRESS";
      }

      await (supabase as any)
        .from("assigned_tasks")
        .update(taskUpdates)
        .eq("id", payload.taskId);

      return { isQueuedOffline: false };
    } catch {
      await syncEngine.queueMutation(
        "TASK_PROGRESS_UPDATE",
        updateData,
        authUserId,
        payload.employeeId
      );
      return { isQueuedOffline: true };
    }
  }

  /**
   * Reviews a submitted task (Approve Completion, Return for Correction, or Cancel).
   * Enforces that the assignee cannot self-approve completion.
   */
  static async reviewTask(payload: ReviewTaskPayload): Promise<void> {
    if (
      payload.action === "RETURN_FOR_CORRECTION" &&
      (!payload.reviewRemarks || payload.reviewRemarks.trim().length < 5)
    ) {
      throw new ValidationError(
        "Correction remarks are mandatory when returning a task (minimum 5 characters)."
      );
    }

    const { data: task, error: fetchErr } = await (supabase as any)
      .from("assigned_tasks")
      .select("id, employee_id, assigned_by_id, status")
      .eq("id", payload.taskId)
      .single();

    if (fetchErr || !task) {
      throw new NotFoundError("Task not found.");
    }

    if (task.employee_id === payload.reviewerEmployeeId && payload.action === "APPROVE_COMPLETION") {
      throw new PermissionError(
        "Separation of duties violation: Assignees cannot approve their own task completion."
      );
    }

    let nextStatus: string;
    let completedAt: string | null = null;

    if (payload.action === "APPROVE_COMPLETION") {
      nextStatus = "COMPLETED";
      completedAt = new Date().toISOString();
    } else if (payload.action === "RETURN_FOR_CORRECTION") {
      nextStatus = "RETURNED_FOR_CORRECTION";
    } else {
      nextStatus = "CANCELLED";
    }

    const { error: updateErr } = await (supabase as any)
      .from("assigned_tasks")
      .update({
        status: nextStatus,
        completed_at: completedAt,
        reviewed_by_id: payload.reviewerEmployeeId,
        reviewed_at: new Date().toISOString(),
        review_remarks: payload.reviewRemarks ? payload.reviewRemarks.trim() : null,
        updated_at: new Date().toISOString(),
      })
      .eq("id", payload.taskId);

    if (updateErr) {
      throw new Error(`Failed to update task: ${updateErr.message}`);
    }
  }
}

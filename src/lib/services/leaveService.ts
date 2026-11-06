/**
 * BAIF Swayamshree Project 2.0 (SSP 2.0) HR MIS
 * Leave Management Service Layer
 *
 * Implements:
 * - Leave balance retrieval via auditable ledger
 * - Configurable leave type validation (annual quota, max consecutive days, half-day, negative balances)
 * - Leave request submission with date boundary and half-day validation
 * - Prevention of overlapping / duplicate leave requests
 * - Managerial approval and rejection workflows with strict anti-self-approval enforcement
 * - Leave cancellation with automatic ledger credit reversal for approved requests
 * - Leave regularisation workflow
 * - Mobile bridge integration with offline queuing and idempotent sync
 */

import { supabase } from "@/lib/supabase/client";
import { PlatformBridge } from "@/lib/platform/bridge";
import { syncEngine } from "@/lib/sync/syncEngine";
import {
  LeaveTypeRow,
  LeaveRequestRow,
  LeaveLedgerRow,
  LeaveBalanceSummary,
  CreateLeaveRequestPayload,
  ReviewLeaveRequestPayload,
  LeaveRequestWithDetails,
  LeaveFilters,
} from "@/types/leave";
import {
  ValidationError,
  PermissionError,
  DatabaseError,
  NotFoundError,
  ConflictError,
} from "@/lib/errors";

const AUTHORIZED_REVIEWER_ROLES = new Set([
  "SUPER_ADMIN",
  "STATE_MANAGER",
  "PROGRAMME_MANAGER",
  "DISTRICT_MANAGER",
  "BLOCK_MANAGER",
]);

export class LeaveService {
  // ==========================================================================
  // 1. LEAVE TYPES & BALANCES
  // ==========================================================================

  /**
   * Fetches all active leave types.
   */
  static async getLeaveTypes(): Promise<LeaveTypeRow[]> {
    try {
      const { data, error } = await (supabase as any)
        .from("leave_types")
        .select("*")
        .eq("is_active", true)
        .order("code", { ascending: true });

      if (error) {
        throw new DatabaseError(`Failed to fetch leave types: ${error.message}`);
      }

      return (data || []) as LeaveTypeRow[];
    } catch (err: unknown) {
      if (err instanceof DatabaseError) throw err;
      throw new DatabaseError("Unable to retrieve leave types.");
    }
  }

  /**
   * Fetches current leave balances for an employee via atomic leave_ledger summary.
   */
  static async getLeaveBalances(employeeId: string): Promise<LeaveBalanceSummary[]> {
    if (!employeeId) {
      throw new ValidationError("Employee ID is required to calculate leave balances.");
    }

    try {
      // 1. Attempt RPC call to database function
      const { data, error } = await (supabase as any).rpc("fn_get_employee_leave_balances", {
        p_employee_id: employeeId,
      });

      if (!error && Array.isArray(data) && data.length > 0) {
        return data.map((row: any) => ({
          leave_type_id: row.leave_type_id,
          leave_code: row.leave_code,
          leave_name: row.leave_name,
          annual_quota: Number(row.annual_quota) || 0,
          allocated_days: Number(row.allocated_days) || 0,
          debited_days: Number(row.debited_days) || 0,
          credited_days: Number(row.credited_days) || 0,
          available_balance: Number(row.available_balance) || 0,
          color_code: row.color_code || null,
        }));
      }

      // 2. Fallback: Aggregate directly from leave_types and leave_ledger
      const [typesRes, ledgerRes] = await Promise.all([
        (supabase as any).from("leave_types").select("*").eq("is_active", true),
        (supabase as any).from("leave_ledger").select("*").eq("employee_id", employeeId),
      ]);

      if (typesRes.error) {
        throw new DatabaseError(`Failed to fetch leave types: ${typesRes.error.message}`);
      }

      const leaveTypes = (typesRes.data || []) as LeaveTypeRow[];
      const ledgerRows = (ledgerRes.data || []) as LeaveLedgerRow[];

      return leaveTypes.map((lt) => {
        const rows = ledgerRows.filter((r) => r.leave_type_id === lt.id);
        const allocated = rows
          .filter((r) => r.transaction_type === "ALLOCATION")
          .reduce((sum, r) => sum + Number(r.days), 0);
        const credited = rows
          .filter((r) => r.transaction_type === "CREDIT")
          .reduce((sum, r) => sum + Number(r.days), 0);
        const debited = rows
          .filter((r) => r.transaction_type === "DEBIT")
          .reduce((sum, r) => sum + Number(r.days), 0);

        return {
          leave_type_id: lt.id,
          leave_code: lt.code,
          leave_name: lt.name,
          annual_quota: Number(lt.annual_quota) || 0,
          allocated_days: allocated,
          debited_days: debited,
          credited_days: credited,
          available_balance: allocated + credited - debited,
          color_code: lt.color_code,
        };
      });
    } catch (err: unknown) {
      if (err instanceof ValidationError || err instanceof DatabaseError) throw err;
      throw new DatabaseError("Failed to calculate employee leave balances.");
    }
  }

  // ==========================================================================
  // 2. LEAVE REQUEST QUERIES & LEDGER HISTORY
  // ==========================================================================

  /**
   * Fetches leave requests with associated employee and leave type details.
   */
  static async getLeaveRequests(filters: LeaveFilters = {}): Promise<LeaveRequestWithDetails[]> {
    try {
      let query = (supabase as any)
        .from("leave_requests")
        .select(`
          *,
          employee:employees!employee_id(id, employee_code, full_name, designation, department),
          leave_type:leave_types!leave_type_id(*),
          reviewer:employees!approved_by_id(id, full_name)
        `);

      if (filters.employeeId) {
        query = query.eq("employee_id", filters.employeeId);
      }

      if (filters.leaveTypeId) {
        query = query.eq("leave_type_id", filters.leaveTypeId);
      }

      if (filters.approvalStatus) {
        query = query.eq("approval_status", filters.approvalStatus);
      }

      if (filters.startDate) {
        query = query.gte("start_date", filters.startDate);
      }

      if (filters.endDate) {
        query = query.lte("end_date", filters.endDate);
      }

      query = query.order("created_at", { ascending: false });

      const { data, error } = await query;
      if (error) {
        throw new DatabaseError(`Failed to fetch leave requests: ${error.message}`);
      }

      return (data || []) as LeaveRequestWithDetails[];
    } catch (err: unknown) {
      if (err instanceof DatabaseError) throw err;
      throw new DatabaseError("Unable to retrieve leave requests.");
    }
  }

  /**
   * Fetches auditable leave ledger transactions for an employee.
   */
  static async getLeaveLedger(
    employeeId: string
  ): Promise<(LeaveLedgerRow & { leave_type?: LeaveTypeRow })[]> {
    if (!employeeId) {
      throw new ValidationError("Employee ID is required to fetch leave ledger.");
    }

    try {
      const { data, error } = await (supabase as any)
        .from("leave_ledger")
        .select(`
          *,
          leave_type:leave_types!leave_type_id(*)
        `)
        .eq("employee_id", employeeId)
        .order("created_at", { ascending: false });

      if (error) {
        throw new DatabaseError(`Failed to fetch leave ledger: ${error.message}`);
      }

      return (data || []) as (LeaveLedgerRow & { leave_type?: LeaveTypeRow })[];
    } catch (err: unknown) {
      if (err instanceof DatabaseError) throw err;
      throw new DatabaseError("Unable to retrieve leave ledger.");
    }
  }

  // ==========================================================================
  // 3. APPLY FOR LEAVE
  // ==========================================================================

  /**
   * Applies for a leave request or regularisation with client-side & server validation.
   */
  static async applyLeave(
    payload: CreateLeaveRequestPayload,
    authUserId: string
  ): Promise<{ request: Partial<LeaveRequestRow>; isQueuedOffline: boolean }> {
    // 1. Mandatory field checks
    if (!payload.employeeId) {
      throw new ValidationError("Employee ID is required.");
    }
    if (!payload.leaveTypeId) {
      throw new ValidationError("Leave type must be selected.");
    }
    if (!payload.startDate || !payload.endDate) {
      throw new ValidationError("Start date and end date are required.");
    }
    if (!payload.reason || payload.reason.trim().length < 3) {
      throw new ValidationError("Reason for leave is required (minimum 3 characters).");
    }

    // 2. Date consistency check
    if (payload.endDate < payload.startDate) {
      throw new ValidationError("End date cannot be earlier than start date.");
    }

    // 3. Duration & Half-Day validation
    const isHalfDay = !!payload.isHalfDay;
    let totalDays = Number(payload.totalDays);

    if (isHalfDay) {
      if (payload.startDate !== payload.endDate) {
        throw new ValidationError("Half-day leave must start and end on the same calendar date.");
      }
      totalDays = 0.5;
      if (!payload.halfDaySession || !["FIRST_HALF", "SECOND_HALF"].includes(payload.halfDaySession)) {
        throw new ValidationError("Half-day session must be specified as FIRST_HALF or SECOND_HALF.");
      }
    } else {
      if (totalDays <= 0) {
        throw new ValidationError("Total days requested must be greater than zero.");
      }
    }

    // 4. Regularisation check
    if (payload.isRegularisation && (!payload.regularisationReason || payload.regularisationReason.trim().length < 3)) {
      payload.regularisationReason = payload.reason.trim();
    }

    // 5. Configurable leave policy checks
    const { data: leaveType, error: typeErr } = await (supabase as any)
      .from("leave_types")
      .select("*")
      .eq("id", payload.leaveTypeId)
      .single();

    if (typeErr || !leaveType) {
      throw new ValidationError("Invalid or inactive leave type selected.");
    }

    if (isHalfDay && !leaveType.allow_half_day) {
      throw new ValidationError(`Half-day leave is not permitted for ${leaveType.name} (${leaveType.code}).`);
    }

    if (leaveType.max_consecutive_days && totalDays > leaveType.max_consecutive_days) {
      throw new ValidationError(
        `Exceeded maximum consecutive limit of ${leaveType.max_consecutive_days} days for ${leaveType.name}.`
      );
    }

    // 6. Balance availability pre-flight check (if negative balance is disallowed)
    if (!leaveType.allow_negative_balance) {
      const balances = await this.getLeaveBalances(payload.employeeId);
      const balanceItem = balances.find((b) => b.leave_type_id === payload.leaveTypeId);
      const available = balanceItem ? balanceItem.available_balance : 0;

      if (available < totalDays) {
        throw new ValidationError(
          `Insufficient ${leaveType.name} balance. Available: ${available} day(s), Requested: ${totalDays} day(s).`
        );
      }
    }

    const requestData: Record<string, unknown> = {
      employee_id: payload.employeeId,
      leave_type_id: payload.leaveTypeId,
      start_date: payload.startDate,
      end_date: payload.endDate,
      total_days: totalDays,
      is_half_day: isHalfDay,
      half_day_session: isHalfDay ? payload.halfDaySession : null,
      is_regularisation: !!payload.isRegularisation,
      regularisation_reason: payload.isRegularisation ? payload.regularisationReason?.trim() : null,
      reason: payload.reason.trim(),
      approval_status: payload.approvalStatus || "SUBMITTED",
      created_by: authUserId || null,
    };

    const netStatus = await PlatformBridge.getNetworkStatus();

    // Offline mutation queuing
    if (!netStatus.connected) {
      const mutation = await syncEngine.queueMutation(
        "LEAVE_REQUEST_CREATE",
        requestData,
        authUserId,
        payload.employeeId
      );

      return {
        request: {
          id: mutation.id,
          ...requestData,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        } as unknown as Partial<LeaveRequestRow>,
        isQueuedOffline: true,
      };
    }

    // Online insertion
    try {
      const clientMutationId = crypto.randomUUID();
      const { data, error } = await (supabase as any)
        .from("leave_requests")
        .insert({
          ...requestData,
          client_mutation_id: clientMutationId,
        })
        .select()
        .single();

      if (error) {
        if (error.code === "23514" || error.message.includes("Overlapping leave request")) {
          throw new ConflictError(
            "Conflicting leave request: You already have an active leave request overlapping these dates."
          );
        }
        if (error.message.includes("dates") || error.message.includes("half_day")) {
          throw new ValidationError(error.message);
        }
        throw new DatabaseError(`Database error submitting leave: ${error.message}`);
      }

      return {
        request: data as LeaveRequestRow,
        isQueuedOffline: false,
      };
    } catch (err: unknown) {
      if (err instanceof ValidationError || err instanceof ConflictError || err instanceof DatabaseError) {
        throw err;
      }
      throw new DatabaseError(err instanceof Error ? err.message : "Failed to submit leave request.");
    }
  }

  // ==========================================================================
  // 4. REVIEW LEAVE (APPROVE / REJECT / REGULARISE)
  // ==========================================================================

  /**
   * Reviews a leave request by an authorized manager.
   * Enforces role verification, strict anti-self-approval, and atomic ledger balance debit.
   */
  static async reviewLeave(
    payload: ReviewLeaveRequestPayload,
    currentEmployeeId: string,
    currentRole: string
  ): Promise<LeaveRequestRow> {
    if (!payload.requestId) {
      throw new ValidationError("Leave request ID is required.");
    }
    if (!payload.reviewerEmployeeId) {
      throw new ValidationError("Reviewer employee ID is required.");
    }
    if (!["APPROVE", "REJECT", "REGULARISE"].includes(payload.action)) {
      throw new ValidationError("Invalid review action. Must be APPROVE, REJECT, or REGULARISE.");
    }

    // Role check
    if (!AUTHORIZED_REVIEWER_ROLES.has(currentRole)) {
      throw new PermissionError(`Role '${currentRole}' is not authorized to approve or reject leave requests.`);
    }

    // Fetch existing request
    const { data: request, error: fetchErr } = await (supabase as any)
      .from("leave_requests")
      .select("*, leave_type:leave_types!leave_type_id(*)")
      .eq("id", payload.requestId)
      .single();

    if (fetchErr || !request) {
      throw new NotFoundError("Leave request not found.");
    }

    // Anti-self-approval invariant
    if (payload.reviewerEmployeeId === request.employee_id || currentEmployeeId === request.employee_id) {
      throw new PermissionError("Separation of Duties: Employee cannot approve or review their own leave request.");
    }

    // Status check
    if (request.approval_status !== "SUBMITTED") {
      throw new ValidationError(
        `Leave request cannot be reviewed from its current status of '${request.approval_status}'.`
      );
    }

    // Rejection reason validation
    if (payload.action === "REJECT") {
      if (!payload.remarks || payload.remarks.trim().length < 5) {
        throw new ValidationError("A detailed rejection reason (minimum 5 characters) is mandatory upon rejection.");
      }
    }

    let targetStatus: string;
    if (payload.action === "APPROVE") {
      targetStatus = "APPROVED";
    } else if (payload.action === "REJECT") {
      targetStatus = "REJECTED";
    } else {
      targetStatus = "REGULARISED";
    }

    try {
      const { data, error } = await (supabase as any)
        .from("leave_requests")
        .update({
          approval_status: targetStatus,
          approved_by_id: payload.reviewerEmployeeId,
          rejection_reason: payload.remarks ? payload.remarks.trim() : null,
          reviewed_at: new Date().toISOString(),
        })
        .eq("id", payload.requestId)
        .select()
        .single();

      if (error) {
        if (error.code === "23514" && error.message.includes("Insufficient leave balance")) {
          throw new ValidationError(
            `Approval failed: Insufficient balance in ${request.leave_type?.name || "leave"} ledger.`
          );
        }
        if (error.message.includes("Separation of Duties") || error.message.includes("cannot approve")) {
          throw new PermissionError(error.message);
        }
        throw new DatabaseError(`Failed to update leave request: ${error.message}`);
      }

      return data as LeaveRequestRow;
    } catch (err: unknown) {
      if (err instanceof ValidationError || err instanceof PermissionError || err instanceof DatabaseError) {
        throw err;
      }
      throw new DatabaseError(err instanceof Error ? err.message : "Error processing leave review.");
    }
  }

  // ==========================================================================
  // 5. CANCEL LEAVE REQUEST
  // ==========================================================================

  /**
   * Cancels a pending or approved leave request.
   * If the request was previously APPROVED or REGULARISED, cancelling it will automatically
   * trigger a CREDIT reversal into the leave_ledger via trigger fn_process_leave_ledger_transaction().
   */
  static async cancelLeave(
    requestId: string,
    currentEmployeeId: string,
    isManager: boolean = false,
    reason?: string
  ): Promise<{ request: Partial<LeaveRequestRow>; isQueuedOffline: boolean }> {
    if (!requestId) {
      throw new ValidationError("Leave request ID is required for cancellation.");
    }

    const { data: request, error: fetchErr } = await (supabase as any)
      .from("leave_requests")
      .select("*")
      .eq("id", requestId)
      .single();

    if (fetchErr || !request) {
      throw new NotFoundError("Leave request not found.");
    }

    // Ownership or managerial authority
    if (!isManager && request.employee_id !== currentEmployeeId) {
      throw new PermissionError("You can only cancel your own leave requests.");
    }

    if (["CANCELLED", "REJECTED"].includes(request.approval_status)) {
      throw new ValidationError(`Cannot cancel a leave request that is already ${request.approval_status}.`);
    }

    const cancelReason = reason?.trim() || "Cancelled by employee";

    const netStatus = await PlatformBridge.getNetworkStatus();
    if (!netStatus.connected) {
      await syncEngine.queueMutation(
        "LEAVE_REQUEST_CANCEL",
        {
          request_id: requestId,
          reason: cancelReason,
        },
        currentEmployeeId,
        request.employee_id
      );

      return {
        request: {
          ...request,
          approval_status: "CANCELLED",
          rejection_reason: cancelReason,
        },
        isQueuedOffline: true,
      };
    }

    try {
      const { data, error } = await (supabase as any)
        .from("leave_requests")
        .update({
          approval_status: "CANCELLED",
          rejection_reason: cancelReason,
          reviewed_at: new Date().toISOString(),
        })
        .eq("id", requestId)
        .select()
        .single();

      if (error) {
        throw new DatabaseError(`Failed to cancel leave request: ${error.message}`);
      }

      return {
        request: data as LeaveRequestRow,
        isQueuedOffline: false,
      };
    } catch (err: unknown) {
      if (err instanceof ValidationError || err instanceof PermissionError || err instanceof DatabaseError) {
        throw err;
      }
      throw new DatabaseError(err instanceof Error ? err.message : "Error cancelling leave request.");
    }
  }

  // ==========================================================================
  // 6. UTILITY METHODS
  // ==========================================================================

  /**
   * Helper to calculate calendar days duration between two ISO date strings (inclusive).
   */
  static calculateDuration(startDate: string, endDate: string, isHalfDay: boolean = false): number {
    if (isHalfDay) return 0.5;
    if (!startDate || !endDate) return 0;
    const start = new Date(startDate);
    const end = new Date(endDate);
    if (isNaN(start.getTime()) || isNaN(end.getTime()) || end < start) return 0;

    const diffTime = Math.abs(end.getTime() - start.getTime());
    return Math.round(diffTime / (1000 * 60 * 60 * 24)) + 1;
  }
}

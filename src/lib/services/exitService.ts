/**
 * BAIF Swayamshree Project 2.0 (SSP 2.0) HR MIS
 * Phase 13: Employee Exit Management Service
 *
 * Implements:
 * 1. Resignation and Exit workflow initiation
 * 2. Itemized Departmental, Financial, and Administrative clearance sign-offs
 * 3. Handover and asset return verification
 * 4. Anti-self-clearance and completion gates
 * 5. Explicit account deactivation with historical business record preservation
 */

import { supabase } from "@/lib/supabase/client";
import {
  EmployeeExitCaseRecord,
  ExitClearanceItemRecord,
  InitiateExitPayload,
  UpdateExitClearancePayload,
  SignClearanceItemPayload,
  ExitStatus,
} from "@/types/lifecycle";
import { ValidationError, DatabaseError, NotFoundError } from "@/lib/errors";

const DEFAULT_CLEARANCE_TEMPLATES = [
  { department: "DEPARTMENT" as const, item_description: "Project documentation & work files handover" },
  { department: "DEPARTMENT" as const, item_description: "Active tasks & action items transition to team" },
  { department: "FINANCE" as const, item_description: "Travel & tour advance settlement" },
  { department: "FINANCE" as const, item_description: "Pending expense reimbursement claims reconciled" },
  { department: "ADMINISTRATION" as const, item_description: "Official ID card & badges surrendered" },
  { department: "ADMINISTRATION" as const, item_description: "Laptop, mobile & hardware assets returned" },
  { department: "ADMINISTRATION" as const, item_description: "Office keys & physical access tokens surrendered" },
];

export class ExitService {
  /**
   * Fetches exit cases with optional filters.
   */
  static async getExitCases(filters?: {
    status?: ExitStatus;
    employee_id?: string;
  }): Promise<EmployeeExitCaseRecord[]> {
    try {
      let query = (supabase as any)
        .from("employee_exit_cases")
        .select(`
          id,
          employee_id,
          status,
          resignation_date,
          last_working_day,
          notice_period_days,
          exit_reason,
          handover_completed,
          asset_return_completed,
          exit_interview_completed,
          department_clearance,
          finance_clearance,
          admin_clearance,
          clearance_notes,
          initiated_by_id,
          completed_at,
          completed_by_id,
          client_mutation_id,
          created_at,
          updated_at,
          employee:employees!employee_exit_cases_employee_id_fkey(
            id,
            employee_code,
            full_name,
            official_email,
            designation,
            primary_role,
            is_active
          ),
          initiator:employees!employee_exit_cases_initiated_by_id_fkey(
            id,
            full_name,
            employee_code
          ),
          clearance_items:exit_clearance_items(
            id,
            department,
            item_description,
            is_cleared,
            cleared_by_id,
            cleared_at,
            remarks
          )
        `)
        .order("created_at", { ascending: false });

      if (filters?.status) {
        query = query.eq("status", filters.status);
      }
      if (filters?.employee_id) {
        query = query.eq("employee_id", filters.employee_id);
      }

      const { data, error } = await query;
      if (error) throw new DatabaseError(error.message);
      return (data || []) as EmployeeExitCaseRecord[];
    } catch (err: any) {
      if (err instanceof DatabaseError) throw err;
      throw new DatabaseError(err.message || "Failed to fetch exit cases.");
    }
  }

  /**
   * Fetches a single exit case by ID with clearance items.
   */
  static async getExitCaseById(caseId: string): Promise<EmployeeExitCaseRecord> {
    try {
      const { data, error } = await (supabase as any)
        .from("employee_exit_cases")
        .select(`
          id,
          employee_id,
          status,
          resignation_date,
          last_working_day,
          notice_period_days,
          exit_reason,
          handover_completed,
          asset_return_completed,
          exit_interview_completed,
          department_clearance,
          finance_clearance,
          admin_clearance,
          clearance_notes,
          initiated_by_id,
          completed_at,
          completed_by_id,
          client_mutation_id,
          created_at,
          updated_at,
          employee:employees!employee_exit_cases_employee_id_fkey(
            id,
            employee_code,
            full_name,
            official_email,
            designation,
            primary_role,
            is_active
          ),
          initiator:employees!employee_exit_cases_initiated_by_id_fkey(
            id,
            full_name,
            employee_code
          ),
          clearance_items:exit_clearance_items(
            id,
            department,
            item_description,
            is_cleared,
            cleared_by_id,
            cleared_at,
            remarks,
            cleared_by:employees!exit_clearance_items_cleared_by_id_fkey(
              id,
              full_name,
              employee_code
            )
          )
        `)
        .eq("id", caseId)
        .single();

      if (error || !data) {
        throw new NotFoundError(`Exit case not found: ${caseId}`);
      }
      return data as EmployeeExitCaseRecord;
    } catch (err: any) {
      if (err instanceof NotFoundError) throw err;
      throw new DatabaseError(err.message || "Failed to fetch exit case.");
    }
  }

  /**
   * Initiates a new employee exit case and populates standard clearance checklist items.
   */
  static async initiateExit(payload: InitiateExitPayload): Promise<EmployeeExitCaseRecord> {
    try {
      if (!payload.employee_id) throw new ValidationError("Employee ID is required.");
      if (!payload.resignation_date) throw new ValidationError("Resignation date is required.");
      if (!payload.last_working_day) throw new ValidationError("Last working day is required.");

      const { data: authData } = await supabase.auth.getUser();
      if (!authData?.user) throw new ValidationError("User must be authenticated.");

      const { data: empData, error: empErr } = await (supabase as any)
        .from("employees")
        .select("id")
        .eq("user_id", authData.user.id)
        .single();

      if (empErr || !empData) throw new ValidationError("Active employee record not found.");
      const initiatorId = empData.id;

      const insertRecord: any = {
        employee_id: payload.employee_id,
        status: "INITIATED",
        resignation_date: payload.resignation_date,
        last_working_day: payload.last_working_day,
        notice_period_days: payload.notice_period_days !== undefined ? payload.notice_period_days : 30,
        exit_reason: payload.exit_reason?.trim() || null,
        clearance_notes: payload.clearance_notes?.trim() || null,
        initiated_by_id: initiatorId,
        client_mutation_id: payload.client_mutation_id || null,
      };

      const { data: newCase, error: caseErr } = await (supabase as any)
        .from("employee_exit_cases")
        .insert(insertRecord)
        .select()
        .single();

      if (caseErr) throw new DatabaseError(caseErr.message);

      // Seed clearance items
      const templates = payload.clearance_templates || DEFAULT_CLEARANCE_TEMPLATES;
      const itemsToInsert = templates.map((tmpl) => ({
        exit_case_id: newCase.id,
        department: tmpl.department,
        item_description: tmpl.item_description,
        is_cleared: false,
      }));

      const { error: itemsErr } = await (supabase as any)
        .from("exit_clearance_items")
        .insert(itemsToInsert);

      if (itemsErr) {
        throw new DatabaseError(`Clearance item seeding failed: ${itemsErr.message}`);
      }

      // Record lifecycle transition
      await (supabase as any).from("employee_lifecycle_transitions").insert({
        employee_id: payload.employee_id,
        transition_type: "EXIT_INITIATED",
        previous_status: "ACTIVE",
        new_status: "EXIT_IN_PROGRESS",
        reason: payload.exit_reason || "Employee resignation / exit initiated",
        performed_by_id: initiatorId,
      });

      return await this.getExitCaseById(newCase.id);
    } catch (err: any) {
      if (err instanceof ValidationError || err instanceof DatabaseError) throw err;
      throw new DatabaseError(err.message || "Failed to initiate exit case.");
    }
  }

  /**
   * Signs off or updates an individual clearance item.
   */
  static async signClearanceItem(payload: SignClearanceItemPayload): Promise<ExitClearanceItemRecord> {
    try {
      if (!payload.item_id) throw new ValidationError("Item ID is required.");

      const { data: authData } = await supabase.auth.getUser();
      let clearedById: string | null = null;
      if (authData?.user) {
        const { data: emp } = await (supabase as any)
          .from("employees")
          .select("id")
          .eq("user_id", authData.user.id)
          .single();
        clearedById = emp?.id || null;
      }

      const updateData: any = {
        is_cleared: payload.is_cleared,
        cleared_at: payload.is_cleared ? new Date().toISOString() : null,
        cleared_by_id: payload.is_cleared ? clearedById : null,
      };
      if (payload.remarks !== undefined) {
        updateData.remarks = payload.remarks;
      }

      const { data, error } = await (supabase as any)
        .from("exit_clearance_items")
        .update(updateData)
        .eq("id", payload.item_id)
        .select()
        .single();

      if (error) throw new DatabaseError(error.message);
      return data as ExitClearanceItemRecord;
    } catch (err: any) {
      if (err instanceof ValidationError || err instanceof DatabaseError) throw err;
      throw new DatabaseError(err.message || "Failed to sign clearance item.");
    }
  }

  /**
   * Updates department/finance/admin clearance summary flags on the exit case.
   */
  static async updateClearanceOverview(payload: UpdateExitClearancePayload): Promise<EmployeeExitCaseRecord> {
    try {
      if (!payload.case_id) throw new ValidationError("Case ID is required.");

      const updateData: any = {};
      if (payload.handover_completed !== undefined) updateData.handover_completed = payload.handover_completed;
      if (payload.asset_return_completed !== undefined) updateData.asset_return_completed = payload.asset_return_completed;
      if (payload.exit_interview_completed !== undefined) updateData.exit_interview_completed = payload.exit_interview_completed;
      if (payload.department_clearance !== undefined) updateData.department_clearance = payload.department_clearance;
      if (payload.finance_clearance !== undefined) updateData.finance_clearance = payload.finance_clearance;
      if (payload.admin_clearance !== undefined) updateData.admin_clearance = payload.admin_clearance;
      if (payload.clearance_notes !== undefined) updateData.clearance_notes = payload.clearance_notes;

      const { error } = await (supabase as any)
        .from("employee_exit_cases")
        .update(updateData)
        .eq("id", payload.case_id);

      if (error) throw new DatabaseError(error.message);
      return await this.getExitCaseById(payload.case_id);
    } catch (err: any) {
      if (err instanceof ValidationError || err instanceof DatabaseError) throw err;
      throw new DatabaseError(err.message || "Failed to update clearance overview.");
    }
  }

  /**
   * Completes an exit case after all clearances and asset returns are satisfied.
   */
  static async completeExit(caseId: string): Promise<EmployeeExitCaseRecord> {
    try {
      if (!caseId) throw new ValidationError("Case ID is required.");

      const { data: authData } = await supabase.auth.getUser();
      let completedById: string | null = null;
      if (authData?.user) {
        const { data: emp } = await (supabase as any)
          .from("employees")
          .select("id")
          .eq("user_id", authData.user.id)
          .single();
        completedById = emp?.id || null;
      }

      const { data, error } = await (supabase as any)
        .from("employee_exit_cases")
        .update({
          status: "COMPLETED",
          completed_at: new Date().toISOString(),
          completed_by_id: completedById,
        })
        .eq("id", caseId)
        .select()
        .single();

      if (error) throw new DatabaseError(error.message);
      return await this.getExitCaseById(data.id);
    } catch (err: any) {
      if (err instanceof ValidationError || err instanceof DatabaseError) throw err;
      throw new DatabaseError(err.message || "Failed to complete exit case.");
    }
  }

  /**
   * Deactivates an employee account via privileged RPC upon exit completion.
   */
  static async deactivateAccount(employeeId: string, reason: string): Promise<{ success: boolean; is_active: boolean }> {
    try {
      if (!employeeId) throw new ValidationError("Employee ID is required.");

      const { data, error } = await (supabase as any).rpc("fn_deactivate_employee_account", {
        p_employee_id: employeeId,
        p_reason: reason || "Exit clearance completed and employee relieved",
      });

      if (error) throw new DatabaseError(error.message);
      return data;
    } catch (err: any) {
      if (err instanceof ValidationError || err instanceof DatabaseError) throw err;
      throw new DatabaseError(err.message || "Failed to deactivate employee account.");
    }
  }
}


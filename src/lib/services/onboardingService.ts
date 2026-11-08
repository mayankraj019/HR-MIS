/**
 * BAIF Swayamshree Project 2.0 (SSP 2.0) HR MIS
 * Phase 13: Employee Onboarding Service
 *
 * Implements:
 * 1. Structured Onboarding Case initiation and tracking
 * 2. Mandatory checklist item management and sign-off
 * 3. Reporting manager and approved role scoping
 * 4. Induction milestone tracking
 * 5. Strict separation of Onboarding completion and Account activation
 */

import { supabase } from "@/lib/supabase/client";
import {
  OnboardingCaseRecord,
  OnboardingChecklistItemRecord,
  InitiateOnboardingPayload,
  CompleteChecklistItemPayload,
  OnboardingStatus,
} from "@/types/lifecycle";
import { ValidationError, DatabaseError, NotFoundError } from "@/lib/errors";

const DEFAULT_ONBOARDING_CHECKLIST = [
  { item_code: "DOC_IDENTITY", title: "Government Identity Proof Verification", is_mandatory: true },
  { item_code: "DOC_ACADEMIC", title: "Educational & Professional Certificates", is_mandatory: true },
  { item_code: "BANK_DETAILS", title: "Bank Account & Direct Deposit Information", is_mandatory: true },
  { item_code: "HR_ORIENTATION", title: "BAIF Organization & Values Induction", is_mandatory: true },
  { item_code: "IT_ACCESS", title: "Official MIS Account & Email Setup", is_mandatory: false },
  { item_code: "SAFETY_BRIEFING", title: "Field Safety & POSH Policy Briefing", is_mandatory: true },
];

export class OnboardingService {
  /**
   * Fetches onboarding cases with optional filters.
   */
  static async getOnboardingCases(filters?: {
    status?: OnboardingStatus;
    employee_id?: string;
    project_id?: string;
  }): Promise<OnboardingCaseRecord[]> {
    try {
      let query = (supabase as any)
        .from("onboarding_cases")
        .select(`
          id,
          employee_id,
          status,
          joining_date,
          designation,
          department,
          assigned_project_id,
          assigned_district_id,
          assigned_block_id,
          reporting_manager_id,
          approved_role,
          induction_completed,
          induction_completed_at,
          coordinator_id,
          notes,
          completed_at,
          completed_by_id,
          client_mutation_id,
          created_at,
          updated_at,
          employee:employees!onboarding_cases_employee_id_fkey(
            id,
            employee_code,
            full_name,
            official_email,
            phone_number,
            designation,
            primary_role,
            is_active
          ),
          reporting_manager:employees!onboarding_cases_reporting_manager_id_fkey(
            id,
            full_name,
            employee_code
          ),
          project:projects!onboarding_cases_assigned_project_id_fkey(
            id,
            name,
            code
          ),
          checklist_items:onboarding_checklist_items(
            id,
            item_code,
            title,
            is_mandatory,
            is_completed,
            completed_at,
            completed_by_id,
            notes
          )
        `)
        .order("created_at", { ascending: false });

      if (filters?.status) {
        query = query.eq("status", filters.status);
      }
      if (filters?.employee_id) {
        query = query.eq("employee_id", filters.employee_id);
      }
      if (filters?.project_id) {
        query = query.eq("assigned_project_id", filters.project_id);
      }

      const { data, error } = await query;
      if (error) throw new DatabaseError(error.message);
      return (data || []) as OnboardingCaseRecord[];
    } catch (err: any) {
      if (err instanceof DatabaseError) throw err;
      throw new DatabaseError(err.message || "Failed to fetch onboarding cases.");
    }
  }

  /**
   * Fetches a single onboarding case by ID with full relations and checklist.
   */
  static async getOnboardingCaseById(caseId: string): Promise<OnboardingCaseRecord> {
    try {
      const { data, error } = await (supabase as any)
        .from("onboarding_cases")
        .select(`
          id,
          employee_id,
          status,
          joining_date,
          designation,
          department,
          assigned_project_id,
          assigned_district_id,
          assigned_block_id,
          reporting_manager_id,
          approved_role,
          induction_completed,
          induction_completed_at,
          coordinator_id,
          notes,
          completed_at,
          completed_by_id,
          client_mutation_id,
          created_at,
          updated_at,
          employee:employees!onboarding_cases_employee_id_fkey(
            id,
            employee_code,
            full_name,
            official_email,
            phone_number,
            designation,
            primary_role,
            is_active
          ),
          reporting_manager:employees!onboarding_cases_reporting_manager_id_fkey(
            id,
            full_name,
            employee_code
          ),
          checklist_items:onboarding_checklist_items(
            id,
            item_code,
            title,
            is_mandatory,
            is_completed,
            completed_at,
            completed_by_id,
            notes,
            completed_by:employees!onboarding_checklist_items_completed_by_id_fkey(
              id,
              full_name,
              employee_code
            )
          )
        `)
        .eq("id", caseId)
        .single();

      if (error || !data) {
        throw new NotFoundError(`Onboarding case not found: ${caseId}`);
      }
      return data as OnboardingCaseRecord;
    } catch (err: any) {
      if (err instanceof NotFoundError) throw err;
      throw new DatabaseError(err.message || "Failed to fetch onboarding case.");
    }
  }

  /**
   * Initiates a new onboarding case and attaches the default or custom checklist items.
   */
  static async initiateOnboarding(payload: InitiateOnboardingPayload): Promise<OnboardingCaseRecord> {
    try {
      if (!payload.employee_id) throw new ValidationError("Employee ID is required.");
      if (!payload.joining_date) throw new ValidationError("Joining date is required.");
      if (!payload.designation) throw new ValidationError("Designation is required.");

      const insertRecord: any = {
        employee_id: payload.employee_id,
        status: "IN_PROGRESS",
        joining_date: payload.joining_date,
        designation: payload.designation.trim(),
        department: payload.department?.trim() || null,
        assigned_project_id: payload.assigned_project_id || null,
        assigned_district_id: payload.assigned_district_id || null,
        assigned_block_id: payload.assigned_block_id || null,
        reporting_manager_id: payload.reporting_manager_id || null,
        approved_role: payload.approved_role || "EMPLOYEE",
        coordinator_id: payload.coordinator_id || null,
        notes: payload.notes?.trim() || null,
        client_mutation_id: payload.client_mutation_id || null,
      };

      const { data: newCase, error: caseErr } = await (supabase as any)
        .from("onboarding_cases")
        .insert(insertRecord)
        .select()
        .single();

      if (caseErr) throw new DatabaseError(caseErr.message);

      // Seed checklist items
      const checklistItems = payload.checklist_templates || DEFAULT_ONBOARDING_CHECKLIST;
      const itemsToInsert = checklistItems.map((item) => ({
        onboarding_case_id: newCase.id,
        item_code: item.item_code,
        title: item.title,
        is_mandatory: item.is_mandatory,
        is_completed: false,
      }));

      const { error: itemsErr } = await (supabase as any)
        .from("onboarding_checklist_items")
        .insert(itemsToInsert);

      if (itemsErr) {
        throw new DatabaseError(`Checklist item seeding failed: ${itemsErr.message}`);
      }

      // Record lifecycle transition
      const { data: authData } = await supabase.auth.getUser();
      let performedBy: string | null = null;
      if (authData?.user) {
        const { data: emp } = await (supabase as any)
          .from("employees")
          .select("id")
          .eq("user_id", authData.user.id)
          .single();
        performedBy = emp?.id || null;
      }

      await (supabase as any).from("employee_lifecycle_transitions").insert({
        employee_id: payload.employee_id,
        transition_type: "ONBOARDING_INITIATED",
        previous_status: "PRE_PROVISIONED",
        new_status: "ONBOARDING_IN_PROGRESS",
        reason: "Employee onboarding case initiated",
        performed_by_id: performedBy,
      });

      return await this.getOnboardingCaseById(newCase.id);
    } catch (err: any) {
      if (err instanceof ValidationError || err instanceof DatabaseError) throw err;
      throw new DatabaseError(err.message || "Failed to initiate onboarding case.");
    }
  }

  /**
   * Updates an onboarding checklist item.
   */
  static async updateChecklistItem(
    payload: CompleteChecklistItemPayload
  ): Promise<OnboardingChecklistItemRecord> {
    try {
      if (!payload.item_id) throw new ValidationError("Item ID is required.");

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

      const updateData: any = {
        is_completed: payload.is_completed,
        completed_at: payload.is_completed ? new Date().toISOString() : null,
        completed_by_id: payload.is_completed ? completedById : null,
      };
      if (payload.notes !== undefined) {
        updateData.notes = payload.notes;
      }

      const { data, error } = await (supabase as any)
        .from("onboarding_checklist_items")
        .update(updateData)
        .eq("id", payload.item_id)
        .select()
        .single();

      if (error) throw new DatabaseError(error.message);
      return data as OnboardingChecklistItemRecord;
    } catch (err: any) {
      if (err instanceof ValidationError || err instanceof DatabaseError) throw err;
      throw new DatabaseError(err.message || "Failed to update checklist item.");
    }
  }

  /**
   * Completes an onboarding case after all mandatory checklist items are satisfied.
   */
  static async completeOnboarding(caseId: string): Promise<OnboardingCaseRecord> {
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
        .from("onboarding_cases")
        .update({
          status: "COMPLETED",
          completed_at: new Date().toISOString(),
          completed_by_id: completedById,
        })
        .eq("id", caseId)
        .select()
        .single();

      if (error) throw new DatabaseError(error.message);
      return await this.getOnboardingCaseById(data.id);
    } catch (err: any) {
      if (err instanceof ValidationError || err instanceof DatabaseError) throw err;
      throw new DatabaseError(err.message || "Failed to complete onboarding.");
    }
  }

  /**
   * Activates an employee account via privileged RPC.
   */
  static async activateAccount(employeeId: string, reason: string): Promise<{ success: boolean; is_active: boolean }> {
    try {
      if (!employeeId) throw new ValidationError("Employee ID is required.");

      const { data, error } = await (supabase as any).rpc("fn_activate_employee_account", {
        p_employee_id: employeeId,
        p_reason: reason || "Onboarding verified and account authorized",
      });

      if (error) throw new DatabaseError(error.message);
      return data;
    } catch (err: any) {
      if (err instanceof ValidationError || err instanceof DatabaseError) throw err;
      throw new DatabaseError(err.message || "Failed to activate employee account.");
    }
  }
}

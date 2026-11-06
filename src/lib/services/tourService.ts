/**
 * BAIF Swayamshree Project 2.0 (SSP 2.0) HR MIS
 * Tour Management Service Layer
 *
 * Implements:
 * - Tour Planning (itinerary, budget, planned activities, 3-day advance notice rule)
 * - Tour Reports (actuals, outcomes, differences from plan, itemized expenses)
 * - Unlocking Tour Report gate: only APPROVED tour plans permit report creation
 * - Expense reimbursement policy: claims > ₹500 mandate receipt photo
 * - Strict reporting hierarchy approval workflows with anti-self-approval invariants
 * - Dual managerial approval rule for high budget tours (> ₹10,000)
 * - Mobile platform bridge support with offline queueing and idempotent syncing
 */

import { supabase } from "@/lib/supabase/client";
import { PlatformBridge } from "@/lib/platform/bridge";
import { syncEngine } from "@/lib/sync/syncEngine";
import {
  TourPlanRow,
  TourReportRow,
  TourPlanWithDetails,
  TourReportWithDetails,
  CreateTourPlanPayload,
  CreateTourReportPayload,
  ReviewTourPlanPayload,
  ReviewTourReportPayload,
  TourFilters,
} from "@/types/tours";
import { ValidationError, PermissionError, DatabaseError } from "@/lib/errors";

export class TourService {
  // ==========================================================================
  // 1. TOUR PLANNING
  // ==========================================================================

  /**
   * Creates an advance Tour Plan.
   */
  static async createTourPlan(
    payload: CreateTourPlanPayload,
    authUserId: string
  ): Promise<{ plan: Partial<TourPlanRow>; isQueuedOffline: boolean; warning?: string }> {
    if (!payload.startDate || !payload.endDate) {
      throw new ValidationError("Tour start and end dates are required.");
    }

    if (payload.endDate < payload.startDate) {
      throw new ValidationError("Tour end date must be on or after start date.");
    }

    if (!payload.purpose || payload.purpose.trim().length < 3) {
      throw new ValidationError("Tour purpose is mandatory (minimum 3 characters).");
    }

    if (!payload.destination && (!payload.destinations || payload.destinations.length === 0)) {
      throw new ValidationError("Proposed destinations are required.");
    }

    if (!payload.plannedActivities || payload.plannedActivities.trim().length < 3) {
      throw new ValidationError("Planned tour activities description is required.");
    }

    const estimatedBudget = Number(payload.estimatedBudget) || 0.0;
    if (estimatedBudget < 0) {
      throw new ValidationError("Estimated budget cannot be negative.");
    }

    // 3-Day Advance Notice Policy Check (Decision DEC-06)
    let advanceNoticeWarning: string | undefined;
    const startMs = new Date(payload.startDate).getTime();
    const nowMs = Date.now();
    const daysNotice = (startMs - nowMs) / (1000 * 60 * 60 * 24);
    if (daysNotice < 2.9 && payload.approvalStatus !== "DRAFT") {
      advanceNoticeWarning = "Policy Note: Tour plans should ideally be submitted at least 3 calendar days prior to departure (DEC-06).";
    }

    const destinationsList = payload.destinations && payload.destinations.length > 0
      ? payload.destinations
      : [payload.destination.trim()];

    const planData: Record<string, unknown> = {
      employee_id: payload.employeeId,
      project_id: payload.projectId || "00000000-0000-0000-0000-000000000001",
      district_id: payload.districtId || null,
      purpose: payload.purpose.trim(),
      destination: destinationsList[0],
      destinations: destinationsList,
      start_date: payload.startDate,
      end_date: payload.endDate,
      planned_activities: payload.plannedActivities.trim(),
      estimated_budget: estimatedBudget,
      approval_status: payload.approvalStatus || "SUBMITTED",
      submitted_at: payload.approvalStatus === "DRAFT" ? null : new Date().toISOString(),
    };

    const netStatus = await PlatformBridge.getNetworkStatus();

    // Offline queuing
    if (!netStatus.connected) {
      const mutation = await syncEngine.queueMutation(
        "TOUR_PLAN_CREATE",
        planData,
        authUserId,
        payload.employeeId
      );

      return {
        plan: {
          id: mutation.id,
          ...planData,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        } as unknown as Partial<TourPlanRow>,
        isQueuedOffline: true,
        warning: advanceNoticeWarning,
      };
    }

    try {
      const clientMutationId = crypto.randomUUID();
      const { data, error } = await (supabase as any)
        .from("tour_plans")
        .insert({
          ...planData,
          client_mutation_id: clientMutationId,
        })
        .select()
        .single();

      if (error) {
        if (error.message?.includes("Failed to fetch") || error.code === "NETWORK_ERROR") {
          const mutation = await syncEngine.queueMutation(
            "TOUR_PLAN_CREATE",
            planData,
            authUserId,
            payload.employeeId
          );
          return {
            plan: { id: mutation.id, ...planData } as unknown as Partial<TourPlanRow>,
            isQueuedOffline: true,
            warning: advanceNoticeWarning,
          };
        }
        throw new DatabaseError(`Failed to save tour plan: ${error.message}`);
      }

      return {
        plan: data,
        isQueuedOffline: false,
        warning: advanceNoticeWarning,
      };
    } catch (err) {
      if (err instanceof ValidationError || err instanceof DatabaseError) {
        throw err;
      }
      const mutation = await syncEngine.queueMutation(
        "TOUR_PLAN_CREATE",
        planData,
        authUserId,
        payload.employeeId
      );
      return {
        plan: { id: mutation.id, ...planData } as unknown as Partial<TourPlanRow>,
        isQueuedOffline: true,
        warning: advanceNoticeWarning,
      };
    }
  }

  /**
   * Retrieves tour plans according to filters.
   */
  static async getTourPlans(filters: TourFilters = {}): Promise<TourPlanWithDetails[]> {
    let query = (supabase as any)
      .from("tour_plans")
      .select(`
        *,
        employee:employees!employee_id(id, employee_code, full_name, designation, department),
        reviewer:employees!approved_by_id(id, full_name),
        district_reviewer:employees!district_approved_by_id(id, full_name),
        programme_reviewer:employees!programme_approved_by_id(id, full_name),
        project:projects!project_id(id, project_name, project_code),
        district:geographic_districts!district_id(id, district_name, district_code),
        report:tour_reports(id, approval_status, total_expenses_claimed)
      `)
      .order("start_date", { ascending: false });

    if (filters.employeeId) {
      query = query.eq("employee_id", filters.employeeId);
    }
    if (filters.districtId) {
      query = query.eq("district_id", filters.districtId);
    }
    if (filters.projectId) {
      query = query.eq("project_id", filters.projectId);
    }
    if (filters.startDate) {
      query = query.gte("start_date", filters.startDate);
    }
    if (filters.endDate) {
      query = query.lte("end_date", filters.endDate);
    }
    if (filters.approvalStatus) {
      query = query.eq("approval_status", filters.approvalStatus);
    }

    const { data, error } = await query;
    if (error) {
      throw new DatabaseError(`Failed to fetch tour plans: ${error.message}`);
    }

    if (filters.searchQuery && filters.searchQuery.trim().length > 0) {
      const q = filters.searchQuery.toLowerCase();
      return (data || []).filter(
        (p: TourPlanWithDetails) =>
          p.purpose?.toLowerCase().includes(q) ||
          p.destination?.toLowerCase().includes(q) ||
          p.planned_activities?.toLowerCase().includes(q) ||
          p.employee?.full_name?.toLowerCase().includes(q)
      );
    }

    return data || [];
  }

  /**
   * Retrieves a single tour plan by ID.
   */
  static async getTourPlanById(id: string): Promise<TourPlanWithDetails> {
    const { data, error } = await (supabase as any)
      .from("tour_plans")
      .select(`
        *,
        employee:employees!employee_id(id, employee_code, full_name, designation, department),
        reviewer:employees!approved_by_id(id, full_name),
        district_reviewer:employees!district_approved_by_id(id, full_name),
        programme_reviewer:employees!programme_approved_by_id(id, full_name),
        project:projects!project_id(id, project_name, project_code),
        district:geographic_districts!district_id(id, district_name, district_code),
        report:tour_reports(id, approval_status, total_expenses_claimed)
      `)
      .eq("id", id)
      .single();

    if (error || !data) {
      throw new DatabaseError(`Tour plan not found: ${error?.message}`);
    }

    return data;
  }

  /**
   * Manager review for Tour Plan: APPROVE, REJECT, or RETURN_FOR_CORRECTION.
   * Enforces Anti-Self-Approval, Dual-approval workflow for high budget (> ₹10k), and remarks.
   */
  static async reviewTourPlan(
    payload: ReviewTourPlanPayload,
    currentEmployeeId: string,
    currentRole: string
  ): Promise<TourPlanRow> {
    const plan = await this.getTourPlanById(payload.planId);

    // Anti-Self-Approval
    if (plan.employee_id === currentEmployeeId) {
      throw new PermissionError("Separation of Duties Violation: You cannot approve or review your own tour plan.");
    }

    if (plan.approval_status === "APPROVED") {
      throw new ValidationError("Tour plan is already approved.");
    }

    const isHighBudget = Number(plan.estimated_budget) > 10000;
    const nowIso = new Date().toISOString();
    const updates: Record<string, unknown> = {
      updated_at: nowIso,
    };

    if (payload.action === "APPROVE") {
      if (isHighBudget) {
        if (plan.approval_status === "SUBMITTED") {
          // Tier 1: District Manager Approval
          if (!["DISTRICT_MANAGER", "STATE_MANAGER", "ADMIN", "SUPER_ADMIN"].includes(currentRole)) {
            throw new PermissionError(
              "High Budget Dual Approval: Tier 1 approval for tours exceeding ₹10,000 requires District Manager or State Manager role."
            );
          }
          updates.approval_status = "PENDING_PROGRAMME_APPROVAL";
          updates.district_approved_by_id = currentEmployeeId;
          updates.district_approved_at = nowIso;
          updates.district_review_remarks = payload.remarks ? payload.remarks.trim() : "District Manager Tier 1 Approval";
          updates.review_remarks = updates.district_review_remarks;
        } else if (plan.approval_status === "PENDING_PROGRAMME_APPROVAL") {
          // Tier 2: Programme Manager Final Approval
          if (!["PROGRAMME_MANAGER", "STATE_MANAGER", "ADMIN", "SUPER_ADMIN"].includes(currentRole)) {
            throw new PermissionError(
              "High Budget Dual Approval: Tier 2 approval for tours exceeding ₹10,000 requires Programme Manager or State Manager role."
            );
          }
          // Distinct human approver check
          if (plan.district_approved_by_id && plan.district_approved_by_id === currentEmployeeId && currentRole !== "SUPER_ADMIN") {
            throw new PermissionError(
              "Governance Invariant Violation: High budget dual approvals must originate from distinct employee accounts (District Manager != Programme Manager)."
            );
          }
          updates.approval_status = "APPROVED";
          updates.programme_approved_by_id = currentEmployeeId;
          updates.programme_approved_at = nowIso;
          updates.programme_review_remarks = payload.remarks ? payload.remarks.trim() : "Programme Manager Tier 2 Approval";
          updates.approved_by_id = currentEmployeeId;
          updates.reviewed_at = nowIso;
          updates.review_remarks = updates.programme_review_remarks;
        } else {
          throw new ValidationError(
            `Workflow Violation: Cannot approve tour plan from status ${plan.approval_status}.`
          );
        }
      } else {
        // Budget <= 10,000: Standard single manager approval
        if (!["BLOCK_MANAGER", "DISTRICT_MANAGER", "PROGRAMME_MANAGER", "STATE_MANAGER", "ADMIN", "SUPER_ADMIN"].includes(currentRole)) {
          throw new PermissionError("Authorization Violation: You do not possess approval authority for tour plans.");
        }
        updates.approval_status = "APPROVED";
        updates.approved_by_id = currentEmployeeId;
        updates.reviewed_at = nowIso;
        updates.review_remarks = payload.remarks ? payload.remarks.trim() : "Approved";
      }
    } else if (payload.action === "REJECT") {
      if (!payload.remarks || payload.remarks.trim().length < 5) {
        throw new ValidationError("Mandatory Remarks Invariant: Rejection requires explanatory remarks (minimum 5 characters).");
      }
      updates.approval_status = "REJECTED";
      updates.approved_by_id = currentEmployeeId;
      updates.reviewed_at = nowIso;
      updates.review_remarks = payload.remarks.trim();
      if (plan.approval_status === "PENDING_PROGRAMME_APPROVAL") {
        updates.programme_review_remarks = payload.remarks.trim();
      } else {
        updates.district_review_remarks = payload.remarks.trim();
      }
    } else if (payload.action === "RETURN_FOR_CORRECTION") {
      if (!payload.remarks || payload.remarks.trim().length < 5) {
        throw new ValidationError("Mandatory Remarks Invariant: Returning for correction requires specific instructions (minimum 5 characters).");
      }
      updates.approval_status = "RETURNED_FOR_CORRECTION";
      updates.approved_by_id = currentEmployeeId;
      updates.reviewed_at = nowIso;
      updates.review_remarks = payload.remarks.trim();
      if (plan.approval_status === "PENDING_PROGRAMME_APPROVAL") {
        updates.programme_review_remarks = payload.remarks.trim();
      } else {
        updates.district_review_remarks = payload.remarks.trim();
      }
    }

    const { data, error } = await (supabase as any)
      .from("tour_plans")
      .update(updates)
      .eq("id", payload.planId)
      .select()
      .single();

    if (error) {
      throw new DatabaseError(`Failed to update tour plan status: ${error.message}`);
    }

    return data;
  }

  // ==========================================================================
  // 2. TOUR REPORTS
  // ==========================================================================

  /**
   * Submits a Tour Report post-travel against an APPROVED Tour Plan.
   * Enforces:
   * 1. Referenced Tour Plan must be in 'APPROVED' status.
   * 2. Itemized expense reconciliation and categories.
   * 3. Claims > ₹500 mandate photo evidence of receipt/bill.
   */
  static async createTourReport(
    payload: CreateTourReportPayload,
    authUserId: string
  ): Promise<{ report: Partial<TourReportRow>; isQueuedOffline: boolean }> {
    // 1. Verify Tour Plan is APPROVED
    const plan = await this.getTourPlanById(payload.tourPlanId);
    if (plan.approval_status !== "APPROVED") {
      throw new ValidationError(
        `Workflow Gate Violation: Tour reports can only be submitted for an APPROVED tour plan. Current plan status is ${plan.approval_status}.`
      );
    }

    if (plan.employee_id !== payload.employeeId) {
      throw new PermissionError("Tour report creator must match the employee on the approved tour plan.");
    }

    if (!payload.actualPlacesVisited || payload.actualPlacesVisited.trim().length < 3) {
      throw new ValidationError("Actual places visited is mandatory.");
    }

    if (!payload.actualActivitiesSummary || payload.actualActivitiesSummary.trim().length < 3) {
      throw new ValidationError("Actual activities summary is mandatory.");
    }

    if (!payload.outcomes || payload.outcomes.trim().length < 3) {
      throw new ValidationError("Tour outcomes and achievements are mandatory.");
    }

    // Validate itemized expense breakdown
    const rawBreakdown = payload.expenseBreakdown || [];
    if (!Array.isArray(rawBreakdown)) {
      throw new ValidationError("Expense breakdown must be an array.");
    }

    const allowedCategories = ["TRAVEL", "LODGING", "FOOD", "INCIDENTAL", "OTHER"];
    let itemizedSum = 0;

    for (let i = 0; i < rawBreakdown.length; i++) {
      const item = rawBreakdown[i];
      if (!item.category || !allowedCategories.includes(item.category)) {
        throw new ValidationError(
          `Invalid expense category "${item?.category}". Allowed categories: TRAVEL, LODGING, FOOD, INCIDENTAL, OTHER.`
        );
      }
      const amt = Number(item.amount);
      if (isNaN(amt) || !isFinite(amt) || amt < 0) {
        throw new ValidationError(
          `Expense item ${i + 1} amount must be a finite non-negative number.`
        );
      }
      itemizedSum += Math.round(amt * 100) / 100;
    }
    itemizedSum = Math.round(itemizedSum * 100) / 100;

    const totalExpenses = Number(payload.totalExpensesClaimed) || 0.0;
    if (isNaN(totalExpenses) || !isFinite(totalExpenses) || totalExpenses < 0) {
      throw new ValidationError("Total expenses claimed cannot be negative or malformed.");
    }

    if (rawBreakdown.length > 0) {
      if (Math.round(totalExpenses * 100) !== Math.round(itemizedSum * 100)) {
        throw new ValidationError(
          `Expense Reconciliation Violation: Claimed total (₹${totalExpenses.toFixed(2)}) does not match sum of itemized expenses (₹${itemizedSum.toFixed(2)}).`
        );
      }
    } else {
      if (totalExpenses > 0) {
        throw new ValidationError(
          `Expense Reconciliation Violation: Non-zero expense claim (₹${totalExpenses.toFixed(2)}) requires itemized expense breakdown.`
        );
      }
    }

    const verifiedTotal = rawBreakdown.length > 0 ? itemizedSum : totalExpenses;

    let receiptPath: string | null = payload.expenseReceiptStoragePath || null;

    // Handle receipt file upload if provided
    if (payload.receiptFile) {
      try {
        const netStatus = await PlatformBridge.getNetworkStatus();
        if (netStatus.connected) {
          const fileExt = payload.receiptFile.name.split(".").pop() || "jpg";
          const fileName = `receipt_${payload.employeeId}_${Date.now()}.${fileExt}`;
          const filePath = `tour_receipts/${fileName}`;

          const { error: uploadError } = await supabase.storage
            .from("receipts")
            .upload(filePath, payload.receiptFile, {
              cacheControl: "3600",
              upsert: true,
            });

          if (!uploadError) {
            receiptPath = filePath;
          }
        }
      } catch {
        // Fallback to local
      }
    }

    // Expense Policy Rule: Claims > ₹500 mandate photo evidence of bill/receipt against verified total
    if (verifiedTotal > 500 && !receiptPath && payload.approvalStatus !== "DRAFT") {
      throw new ValidationError(
        "Expense Policy Violation: Travel claims exceeding ₹500 mandate photo evidence of receipt or bill (Workflow 4)."
      );
    }

    const reportData: Record<string, unknown> = {
      tour_plan_id: payload.tourPlanId,
      employee_id: payload.employeeId,
      project_id: payload.projectId || plan.project_id || "00000000-0000-0000-0000-000000000001",
      district_id: payload.districtId || plan.district_id || null,
      actual_start_date: payload.actualStartDate || plan.start_date,
      actual_end_date: payload.actualEndDate || plan.end_date,
      actual_places_visited: payload.actualPlacesVisited.trim(),
      actual_activities_summary: payload.actualActivitiesSummary.trim(),
      outcomes: payload.outcomes.trim(),
      differences_from_plan: payload.differencesFromPlan ? payload.differencesFromPlan.trim() : null,
      total_expenses_claimed: verifiedTotal,
      expense_breakdown: rawBreakdown,
      expense_receipt_storage_path: receiptPath,
      latitude: payload.latitude !== undefined && payload.latitude !== null ? Number(payload.latitude) : null,
      longitude: payload.longitude !== undefined && payload.longitude !== null ? Number(payload.longitude) : null,
      location_capture_status: payload.locationCaptureStatus || (payload.latitude ? "CAPTURED" : "UNAVAILABLE"),
      approval_status: payload.approvalStatus || "SUBMITTED",
      submitted_at: payload.approvalStatus === "DRAFT" ? null : new Date().toISOString(),
    };

    const netStatus = await PlatformBridge.getNetworkStatus();

    // Offline queuing
    if (!netStatus.connected) {
      const mutation = await syncEngine.queueMutation(
        "TOUR_REPORT_CREATE",
        reportData,
        authUserId,
        payload.employeeId
      );

      return {
        report: {
          id: mutation.id,
          ...reportData,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        } as unknown as Partial<TourReportRow>,
        isQueuedOffline: true,
      };
    }

    try {
      const clientMutationId = crypto.randomUUID();
      const { data, error } = await (supabase as any)
        .from("tour_reports")
        .insert({
          ...reportData,
          client_mutation_id: clientMutationId,
        })
        .select()
        .single();

      if (error) {
        if (error.message?.includes("Failed to fetch") || error.code === "NETWORK_ERROR") {
          const mutation = await syncEngine.queueMutation(
            "TOUR_REPORT_CREATE",
            reportData,
            authUserId,
            payload.employeeId
          );
          return {
            report: { id: mutation.id, ...reportData } as unknown as Partial<TourReportRow>,
            isQueuedOffline: true,
          };
        }
        throw new DatabaseError(`Failed to save tour report: ${error.message}`);
      }

      return {
        report: data,
        isQueuedOffline: false,
      };
    } catch (err) {
      if (err instanceof ValidationError || err instanceof DatabaseError || err instanceof PermissionError) {
        throw err;
      }
      const mutation = await syncEngine.queueMutation(
        "TOUR_REPORT_CREATE",
        reportData,
        authUserId,
        payload.employeeId
      );
      return {
        report: { id: mutation.id, ...reportData } as unknown as Partial<TourReportRow>,
        isQueuedOffline: true,
      };
    }
  }

  /**
   * Retrieves tour reports with details.
   */
  static async getTourReports(filters: TourFilters = {}): Promise<TourReportWithDetails[]> {
    let query = (supabase as any)
      .from("tour_reports")
      .select(`
        *,
        employee:employees!employee_id(id, employee_code, full_name, designation, department),
        reviewer:employees!approved_by_id(id, full_name),
        tour_plan:tour_plans!tour_plan_id(*),
        project:projects!project_id(id, project_name),
        district:geographic_districts!district_id(id, district_name)
      `)
      .order("created_at", { ascending: false });

    if (filters.employeeId) {
      query = query.eq("employee_id", filters.employeeId);
    }
    if (filters.districtId) {
      query = query.eq("district_id", filters.districtId);
    }
    if (filters.projectId) {
      query = query.eq("project_id", filters.projectId);
    }
    if (filters.startDate) {
      query = query.gte("actual_start_date", filters.startDate);
    }
    if (filters.endDate) {
      query = query.lte("actual_end_date", filters.endDate);
    }
    if (filters.approvalStatus) {
      query = query.eq("approval_status", filters.approvalStatus);
    }

    const { data, error } = await query;
    if (error) {
      throw new DatabaseError(`Failed to fetch tour reports: ${error.message}`);
    }

    if (filters.searchQuery && filters.searchQuery.trim().length > 0) {
      const q = filters.searchQuery.toLowerCase();
      return (data || []).filter(
        (r: TourReportWithDetails) =>
          r.actual_places_visited?.toLowerCase().includes(q) ||
          r.actual_activities_summary?.toLowerCase().includes(q) ||
          r.outcomes?.toLowerCase().includes(q) ||
          r.employee?.full_name?.toLowerCase().includes(q)
      );
    }

    return data || [];
  }

  /**
   * Retrieves a single tour report by ID.
   */
  static async getTourReportById(id: string): Promise<TourReportWithDetails> {
    const { data, error } = await (supabase as any)
      .from("tour_reports")
      .select(`
        *,
        employee:employees!employee_id(id, employee_code, full_name, designation, department),
        reviewer:employees!approved_by_id(id, full_name),
        tour_plan:tour_plans!tour_plan_id(*),
        project:projects!project_id(id, project_name),
        district:geographic_districts!district_id(id, district_name)
      `)
      .eq("id", id)
      .single();

    if (error || !data) {
      throw new DatabaseError(`Tour report not found: ${error?.message}`);
    }

    return data;
  }

  /**
   * Manager review for Tour Report: APPROVE, REJECT, or RETURN_FOR_CORRECTION.
   * Enforces Anti-Self-Approval and mandatory remarks.
   */
  static async reviewTourReport(
    payload: ReviewTourReportPayload,
    currentEmployeeId: string
  ): Promise<TourReportRow> {
    const report = await this.getTourReportById(payload.reportId);

    // Anti-Self-Approval
    if (report.employee_id === currentEmployeeId) {
      throw new PermissionError("Separation of Duties Violation: You cannot approve or review your own tour report.");
    }

    if (report.approval_status === "APPROVED") {
      throw new ValidationError("Permanent Immutability Invariant: Approved tour reports cannot be modified.");
    }

    const updates: Record<string, unknown> = {
      approved_by_id: currentEmployeeId,
      reviewed_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    if (payload.action === "APPROVE") {
      updates.approval_status = "APPROVED";
      updates.review_remarks = payload.remarks ? payload.remarks.trim() : "Approved";
    } else if (payload.action === "REJECT") {
      if (!payload.remarks || payload.remarks.trim().length < 5) {
        throw new ValidationError("Mandatory Remarks Invariant: Rejection requires explanatory remarks (minimum 5 characters).");
      }
      updates.approval_status = "REJECTED";
      updates.review_remarks = payload.remarks.trim();
    } else if (payload.action === "RETURN_FOR_CORRECTION") {
      if (!payload.remarks || payload.remarks.trim().length < 5) {
        throw new ValidationError("Mandatory Remarks Invariant: Returning for correction requires specific instructions (minimum 5 characters).");
      }
      updates.approval_status = "RETURNED_FOR_CORRECTION";
      updates.review_remarks = payload.remarks.trim();
    }

    const { data, error } = await (supabase as any)
      .from("tour_reports")
      .update(updates)
      .eq("id", payload.reportId)
      .select()
      .single();

    if (error) {
      throw new DatabaseError(`Failed to update tour report status: ${error.message}`);
    }

    return data;
  }
}


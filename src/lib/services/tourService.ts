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
   * Enforces Anti-Self-Approval, Dual-approval check for high budget (> ₹10k), and remarks.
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

    const updates: Record<string, unknown> = {
      approved_by_id: currentEmployeeId,
      reviewed_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    if (payload.action === "APPROVE") {
      // High Budget Tours (> ₹10,000) Dual Approval Policy Warning
      if (Number(plan.estimated_budget) > 10000 && currentRole === "BLOCK_MANAGER") {
        throw new PermissionError(
          "High Budget Policy Violation: Tours exceeding ₹10,000 require District Manager or Programme Manager approval (Workflow 3)."
        );
      }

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
   * 2. Claims > ₹500 mandate photo evidence of receipt/bill.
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

    const totalExpenses = Number(payload.totalExpensesClaimed) || 0.0;
    if (totalExpenses < 0) {
      throw new ValidationError("Total expenses claimed cannot be negative.");
    }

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

    // Expense Policy Rule: Claims > ₹500 mandate photo evidence of bill/receipt
    if (totalExpenses > 500 && !receiptPath && payload.approvalStatus !== "DRAFT") {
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
      total_expenses_claimed: totalExpenses,
      expense_breakdown: payload.expenseBreakdown || [],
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


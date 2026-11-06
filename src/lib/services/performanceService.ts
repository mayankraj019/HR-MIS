/**
 * BAIF Swayamshree Project 2.0 (SSP 2.0) HR MIS
 * KRA, Performance & Employee Self-Assessment Service Layer
 *
 * Implements:
 * - Performance Reporting Periods (Quarterly, Half-Yearly, Annual)
 * - Key Result Areas (KRAs) assignment and target tracking
 * - Distinct Employee Self-Assessment submission
 * - Distinct Managerial Appraisal review workflow with Anti-Self-Review guard
 * - Permanent Immutability enforcement on LOCKED reviews
 * - Itemized KRA achievements & Manager assessments
 * - Performance history and transition audit trail
 */

import { supabase } from "@/lib/supabase/client";
import {
  PerformancePeriodRow,
  EmployeeKraRow,
  PerformanceReviewRow,
  KraReviewItemRow,
  PerformanceHistoryRow,
  AssignKraPayload,
  SubmitSelfAssessmentPayload,
  SubmitManagerReviewPayload,
  PerformanceReviewWithDetails,
} from "@/types/performance";
import { ValidationError, DatabaseError, NotFoundError, PermissionError } from "@/lib/errors";

export class PerformanceService {
  // ==========================================================================
  // 1. PERFORMANCE PERIODS MASTER
  // ==========================================================================

  /**
   * Fetches all active performance appraisal periods.
   */
  static async getPeriods(): Promise<PerformancePeriodRow[]> {
    const { data, error } = await (supabase as any)
      .from("performance_periods")
      .select("*")
      .order("start_date", { ascending: false });

    if (error) {
      throw new DatabaseError(`Failed to fetch performance periods: ${error.message}`);
    }

    return (data || []) as PerformancePeriodRow[];
  }

  /**
   * Fetches the currently open or active performance period.
   */
  static async getActivePeriod(): Promise<PerformancePeriodRow | null> {
    const { data, error } = await (supabase as any)
      .from("performance_periods")
      .select("*")
      .eq("is_active", true)
      .order("start_date", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error) {
      throw new DatabaseError(`Failed to fetch active period: ${error.message}`);
    }

    return data as PerformancePeriodRow | null;
  }

  // ==========================================================================
  // 2. KRA ASSIGNMENTS
  // ==========================================================================

  /**
   * Assigns a Key Result Area (KRA) with measurable target to an employee.
   */
  static async assignKra(payload: AssignKraPayload): Promise<EmployeeKraRow> {
    if (!payload.employeeId) throw new ValidationError("Employee ID is required.");
    if (!payload.assignedById) throw new ValidationError("Assigned By Employee ID is required.");
    if (!payload.periodId) throw new ValidationError("Period ID is required.");
    if (!payload.kraTitle || payload.kraTitle.trim().length < 3) {
      throw new ValidationError("KRA Title must be at least 3 characters.");
    }
    if (!payload.targetMetric || payload.targetMetric.trim().length < 2) {
      throw new ValidationError("Measurable Target Metric is mandatory.");
    }

    const insertData: any = {
      employee_id: payload.employeeId,
      assigned_by_id: payload.assignedById,
      period_id: payload.periodId,
      kra_title: payload.kraTitle.trim(),
      description: payload.description?.trim() || null,
      target_metric: payload.targetMetric.trim(),
      weightage: payload.weightage || null,
      is_active: true,
    };

    const { data, error } = await (supabase as any)
      .from("employee_kras")
      .insert(insertData)
      .select()
      .single();

    if (error) {
      throw new DatabaseError(`Failed to assign KRA: ${error.message}`);
    }

    return data as EmployeeKraRow;
  }

  /**
   * Retrieves assigned KRAs for an employee, optionally scoped to a period.
   */
  static async getEmployeeKras(
    employeeId: string,
    periodId?: string
  ): Promise<EmployeeKraRow[]> {
    if (!employeeId) throw new ValidationError("Employee ID is required.");

    let query = (supabase as any)
      .from("employee_kras")
      .select("*")
      .eq("employee_id", employeeId)
      .eq("is_active", true)
      .order("created_at", { ascending: true });

    if (periodId) {
      query = query.eq("period_id", periodId);
    }

    const { data, error } = await query;
    if (error) {
      throw new DatabaseError(`Failed to fetch KRAs: ${error.message}`);
    }

    return (data || []) as EmployeeKraRow[];
  }

  // ==========================================================================
  // 3. EMPLOYEE SELF-ASSESSMENT WORKFLOW
  // ==========================================================================

  /**
   * Submits or updates an employee self-assessment.
   * Strictly segregated from manager assessment fields.
   */
  static async submitSelfAssessment(
    payload: SubmitSelfAssessmentPayload
  ): Promise<PerformanceReviewRow> {
    if (!payload.employeeId) throw new ValidationError("Employee ID is required.");
    if (!payload.periodId) throw new ValidationError("Period ID is required.");
    if (
      !payload.selfAchievementsSummary ||
      payload.selfAchievementsSummary.trim().length < 5
    ) {
      throw new ValidationError(
        "Substantive self-achievements summary (minimum 5 characters) is mandatory."
      );
    }

    // 1. Upsert or fetch the review record
    let review: PerformanceReviewRow;
    const { data: existingReview, error: fetchErr } = await (supabase as any)
      .from("performance_reviews")
      .select("*")
      .eq("employee_id", payload.employeeId)
      .eq("period_id", payload.periodId)
      .maybeSingle();

    if (fetchErr) {
      throw new DatabaseError(`Failed to check existing review: ${fetchErr.message}`);
    }

    if (existingReview) {
      if (existingReview.status === "LOCKED") {
        throw new ValidationError("Cannot modify self-assessment: Review is permanently LOCKED.");
      }

      const updateData: Record<string, unknown> = {
        self_achievements_summary: payload.selfAchievementsSummary.trim(),
        self_assessment_comments: payload.selfAssessmentComments?.trim() || null,
        self_rating: payload.selfRating || null,
        status: "SELF_ASSESSMENT_SUBMITTED",
        self_assessment_submitted_at: new Date().toISOString(),
      };
      if (payload.clientMutationId) {
        updateData.client_mutation_id = payload.clientMutationId;
      }

      const { data: updated, error: updateErr } = await (supabase as any)
        .from("performance_reviews")
        .update(updateData)
        .eq("id", existingReview.id)
        .select()
        .single();

      if (updateErr) {
        throw new DatabaseError(`Failed to update self-assessment: ${updateErr.message}`);
      }
      review = updated as PerformanceReviewRow;
    } else {
      const insertData: Record<string, unknown> = {
        employee_id: payload.employeeId,
        period_id: payload.periodId,
        self_achievements_summary: payload.selfAchievementsSummary.trim(),
        self_assessment_comments: payload.selfAssessmentComments?.trim() || null,
        self_rating: payload.selfRating || null,
        status: "SELF_ASSESSMENT_SUBMITTED",
        self_assessment_submitted_at: new Date().toISOString(),
      };
      if (payload.clientMutationId) {
        insertData.client_mutation_id = payload.clientMutationId;
      }

      const { data: created, error: createErr } = await (supabase as any)
        .from("performance_reviews")
        .insert(insertData)
        .select()
        .single();

      if (createErr) {
        throw new DatabaseError(`Failed to submit self-assessment: ${createErr.message}`);
      }
      review = created as PerformanceReviewRow;
    }

    // 2. Upsert itemized KRA achievements if provided
    if (payload.kraAchievements && payload.kraAchievements.length > 0) {
      for (const item of payload.kraAchievements) {
        await (supabase as any)
          .from("kra_review_items")
          .upsert(
            {
              performance_review_id: review.id,
              kra_id: item.kraId,
              employee_achievement: item.achievement.trim(),
              employee_self_remarks: item.selfRemarks?.trim() || null,
            },
            { onConflict: "performance_review_id,kra_id" }
          );
      }
    }

    return review;
  }

  // ==========================================================================
  // 4. MANAGERIAL REVIEW WORKFLOW
  // ==========================================================================

  /**
   * Submits manager review and evaluation for a subordinate.
   * Enforces Anti-Self-Review and mandatory substantive comments.
   */
  static async submitManagerReview(
    payload: SubmitManagerReviewPayload
  ): Promise<PerformanceReviewRow> {
    if (!payload.reviewId) throw new ValidationError("Performance Review ID is required.");
    if (!payload.reviewerId) throw new ValidationError("Reviewer ID is required.");
    if (
      !payload.managerReviewComments ||
      payload.managerReviewComments.trim().length < 5
    ) {
      throw new ValidationError(
        "Substantive managerial review comments (minimum 5 characters) are mandatory."
      );
    }

    // Check review state
    const { data: review, error: fetchErr } = await (supabase as any)
      .from("performance_reviews")
      .select("*")
      .eq("id", payload.reviewId)
      .single();

    if (fetchErr || !review) {
      throw new NotFoundError("Performance review record not found.");
    }

    if (review.status === "LOCKED") {
      throw new ValidationError("Cannot review: Performance record is permanently LOCKED.");
    }

    // Anti-Self-Review Guard: An employee cannot submit manager review on their own performance
    if (review.employee_id === payload.reviewerId) {
      throw new PermissionError(
        "Separation of Duties Violation: Employee cannot assess or submit manager reviews on their own performance."
      );
    }

    const { data: updated, error: updateErr } = await (supabase as any)
      .from("performance_reviews")
      .update({
        reviewer_id: payload.reviewerId,
        manager_review_comments: payload.managerReviewComments.trim(),
        manager_rating: payload.managerRating || null,
        manager_reviewed_at: new Date().toISOString(),
        status: "MANAGER_REVIEWED",
      })
      .eq("id", payload.reviewId)
      .select()
      .single();

    if (updateErr) {
      throw new DatabaseError(`Failed to submit manager review: ${updateErr.message}`);
    }

    // Upsert itemized manager remarks
    if (payload.kraAssessments && payload.kraAssessments.length > 0) {
      for (const item of payload.kraAssessments) {
        await (supabase as any)
          .from("kra_review_items")
          .upsert(
            {
              performance_review_id: payload.reviewId,
              kra_id: item.kraId,
              manager_assessment: item.assessment.trim(),
              manager_remarks: item.managerRemarks?.trim() || null,
            },
            { onConflict: "performance_review_id,kra_id" }
          );
      }
    }

    return updated as PerformanceReviewRow;
  }

  /**
   * Locks the performance review, enforcing permanent immutability.
   */
  static async lockPerformanceReview(
    reviewId: string,
    lockedById: string
  ): Promise<PerformanceReviewRow> {
    if (!reviewId) throw new ValidationError("Review ID is required.");
    if (!lockedById) throw new ValidationError("Locking User/Employee ID is required.");

    const { data, error } = await (supabase as any)
      .from("performance_reviews")
      .update({
        status: "LOCKED",
        locked_at: new Date().toISOString(),
        locked_by_id: lockedById,
      })
      .eq("id", reviewId)
      .select()
      .single();

    if (error) {
      throw new DatabaseError(`Failed to lock performance review: ${error.message}`);
    }

    return data as PerformanceReviewRow;
  }

  // ==========================================================================
  // 5. REVIEW DETAILS & HISTORY
  // ==========================================================================

  /**
   * Retrieves full performance review with period, employee, KRAs and items.
   */
  static async getPerformanceReview(
    reviewId: string
  ): Promise<PerformanceReviewWithDetails> {
    if (!reviewId) throw new ValidationError("Review ID is required.");

    const { data: review, error } = await (supabase as any)
      .from("performance_reviews")
      .select(`
        *,
        employee:employees!performance_reviews_employee_id_fkey(id, employee_code, full_name, designation),
        reviewer:employees!performance_reviews_reviewer_id_fkey(id, employee_code, full_name, designation),
        period:performance_periods(*)
      `)
      .eq("id", reviewId)
      .single();

    if (error || !review) {
      throw new NotFoundError(`Performance review not found.`);
    }

    // Fetch KRAs and itemized review items
    const { data: kras } = await (supabase as any)
      .from("employee_kras")
      .select("*")
      .eq("employee_id", review.employee_id)
      .eq("period_id", review.period_id);

    const { data: items } = await (supabase as any)
      .from("kra_review_items")
      .select("*")
      .eq("performance_review_id", review.id);

    const itemsMap = new Map<string, KraReviewItemRow>();
    (items || []).forEach((item: KraReviewItemRow) => {
      itemsMap.set(item.kra_id, item);
    });

    const krasWithItems = (kras || []).map((k: EmployeeKraRow) => ({
      ...k,
      reviewItem: itemsMap.get(k.id) || undefined,
    }));

    // Fetch history
    const { data: history } = await (supabase as any)
      .from("performance_history")
      .select("*")
      .eq("review_id", review.id)
      .order("created_at", { ascending: true });

    return {
      ...review,
      kras: krasWithItems,
      history: history || [],
    } as PerformanceReviewWithDetails;
  }

  /**
   * Retrieves all reviews for a specific employee.
   */
  static async getEmployeeReviews(
    employeeId: string
  ): Promise<PerformanceReviewWithDetails[]> {
    if (!employeeId) throw new ValidationError("Employee ID is required.");

    const { data, error } = await (supabase as any)
      .from("performance_reviews")
      .select(`
        *,
        period:performance_periods(*),
        reviewer:employees!performance_reviews_reviewer_id_fkey(id, employee_code, full_name, designation)
      `)
      .eq("employee_id", employeeId)
      .order("created_at", { ascending: false });

    if (error) {
      throw new DatabaseError(`Failed to fetch reviews: ${error.message}`);
    }

    return (data || []) as PerformanceReviewWithDetails[];
  }

  /**
   * Retrieves pending subordinate reviews for a manager.
   */
  static async getPendingReviewsForManager(
    managerEmployeeId: string,
    periodId?: string
  ): Promise<PerformanceReviewWithDetails[]> {
    let query = (supabase as any)
      .from("performance_reviews")
      .select(`
        *,
        employee:employees!performance_reviews_employee_id_fkey(id, employee_code, full_name, designation, reporting_manager_id),
        period:performance_periods(*)
      `)
      .in("status", ["SELF_ASSESSMENT_SUBMITTED", "MANAGER_REVIEWED"])
      .order("updated_at", { ascending: false });

    if (periodId) {
      query = query.eq("period_id", periodId);
    }

    const { data, error } = await query;
    if (error) {
      throw new DatabaseError(`Failed to fetch subordinate reviews: ${error.message}`);
    }

    // Filter to subordinates reporting to this manager (unless super admin or already reviewer)
    return (data || []).filter((r: any) => {
      return (
        r.employee?.reporting_manager_id === managerEmployeeId ||
        r.reviewer_id === managerEmployeeId
      );
    }) as PerformanceReviewWithDetails[];
  }

  /**
   * Retrieves performance state transition history.
   */
  static async getPerformanceHistory(
    reviewId: string
  ): Promise<PerformanceHistoryRow[]> {
    if (!reviewId) throw new ValidationError("Review ID is required.");

    const { data, error } = await (supabase as any)
      .from("performance_history")
      .select("*")
      .eq("review_id", reviewId)
      .order("created_at", { ascending: true });

    if (error) {
      throw new DatabaseError(`Failed to fetch performance history: ${error.message}`);
    }

    return (data || []) as PerformanceHistoryRow[];
  }
}


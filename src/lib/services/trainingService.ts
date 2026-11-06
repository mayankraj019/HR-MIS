/**
 * BAIF Swayamshree Project 2.0 (SSP 2.0) HR MIS
 * Capacity Building & Training Management Service Layer
 *
 * Implements:
 * - Training catalog and programs management (title, dates, duration, venue, outcomes)
 * - Training needs identification, prioritization, and approval workflows
 * - Training nomination and manager endorsement
 * - Participation tracking, completion verification, and feedback
 * - Certificate vault and document uploads
 */

import { supabase } from "@/lib/supabase/client";
import {
  TrainingRow,
  TrainingNeedRow,
  TrainingNominationRow,
  TrainingParticipationRow,
  CreateTrainingPayload,
  IdentifyTrainingNeedPayload,
  ReviewTrainingNeedPayload,
  NominateEmployeePayload,
  RecordParticipationPayload,
  TrainingWithDetails,
  TrainingNeedWithDetails,
} from "@/types/training";
import { ValidationError, DatabaseError, NotFoundError } from "@/lib/errors";

export class TrainingService {
  // ==========================================================================
  // 1. TRAINING CATALOG & PROGRAMS
  // ==========================================================================

  /**
   * Fetches training programs with optional status/project filters.
   */
  static async getTrainings(filters?: {
    status?: string;
    projectId?: string;
  }): Promise<TrainingWithDetails[]> {
    try {
      let query = (supabase as any)
        .from("trainings")
        .select(`
          *,
          nominations:training_nominations(count),
          participations:training_participations(count)
        `)
        .order("start_date", { ascending: false });

      if (filters?.status) {
        query = query.eq("status", filters.status);
      }
      if (filters?.projectId) {
        query = query.eq("project_id", filters.projectId);
      }

      const { data, error } = await query;
      if (error) {
        throw new DatabaseError(`Failed to fetch trainings: ${error.message}`);
      }

      return (data || []).map((t: any) => ({
        ...t,
        nominations_count: t.nominations?.[0]?.count || 0,
        participations_count: t.participations?.[0]?.count || 0,
      }));
    } catch (err: unknown) {
      if (err instanceof DatabaseError) throw err;
      throw new DatabaseError("Unable to retrieve trainings catalog.");
    }
  }

  /**
   * Fetches a single training by ID with full nomination and participation rosters.
   */
  static async getTrainingById(id: string): Promise<TrainingWithDetails> {
    if (!id) throw new ValidationError("Training ID is required.");

    const { data, error } = await (supabase as any)
      .from("trainings")
      .select(`
        *,
        nominations:training_nominations(
          *,
          employee:employees(id, employee_code, full_name, designation)
        ),
        participations:training_participations(
          *,
          employee:employees(id, employee_code, full_name, designation)
        )
      `)
      .eq("id", id)
      .single();

    if (error || !data) {
      throw new NotFoundError(`Training with ID ${id} not found.`);
    }

    return data as TrainingWithDetails;
  }

  /**
   * Creates a new capacity building / training program.
   */
  static async createTraining(
    payload: CreateTrainingPayload,
    createdById?: string
  ): Promise<TrainingRow> {
    if (!payload.title || payload.title.trim().length < 3) {
      throw new ValidationError("Training title must be at least 3 characters.");
    }
    if (!payload.organizer || payload.organizer.trim().length === 0) {
      throw new ValidationError("Training organizer is mandatory.");
    }
    if (!payload.venue || payload.venue.trim().length === 0) {
      throw new ValidationError("Training venue/location is mandatory.");
    }
    if (!payload.startDate || !payload.endDate) {
      throw new ValidationError("Start and end dates are required.");
    }
    if (new Date(payload.startDate) > new Date(payload.endDate)) {
      throw new ValidationError("Start date cannot be after end date.");
    }

    const insertData: any = {
      title: payload.title.trim(),
      description: payload.description?.trim() || null,
      project_id: payload.projectId || null,
      organizer: payload.organizer.trim(),
      trainer_name: payload.trainerName?.trim() || null,
      venue: payload.venue.trim(),
      start_date: payload.startDate,
      end_date: payload.endDate,
      duration_days: payload.durationDays || null,
      duration_hours: payload.durationHours || null,
      outcomes: payload.outcomes?.trim() || null,
      training_category: payload.trainingCategory || "TECHNICAL_SKILLS",
      max_participants: payload.maxParticipants || null,
      certificate_template_url: payload.certificateTemplateUrl || null,
      status: "SCHEDULED",
      created_by: createdById || null,
    };

    const { data, error } = await (supabase as any)
      .from("trainings")
      .insert(insertData)
      .select()
      .single();

    if (error) {
      throw new DatabaseError(`Failed to create training program: ${error.message}`);
    }

    return data as TrainingRow;
  }

  // ==========================================================================
  // 2. TRAINING NEEDS IDENTIFICATION
  // ==========================================================================

  /**
   * Submits an employee training need / skill gap.
   */
  static async identifyTrainingNeed(
    payload: IdentifyTrainingNeedPayload,
    identifiedById: string
  ): Promise<TrainingNeedRow> {
    if (!payload.employeeId) {
      throw new ValidationError("Target employee ID is required.");
    }
    if (!identifiedById) {
      throw new ValidationError("Identifying employee ID is required.");
    }
    if (!payload.skillGapOrTopic || payload.skillGapOrTopic.trim().length < 3) {
      throw new ValidationError("Skill gap or topic must be at least 3 characters.");
    }
    if (!payload.justification || payload.justification.trim().length < 5) {
      throw new ValidationError("Substantive justification (min 5 characters) is mandatory.");
    }

    const insertData: any = {
      employee_id: payload.employeeId,
      identified_by_id: identifiedById,
      skill_gap_or_topic: payload.skillGapOrTopic.trim(),
      justification: payload.justification.trim(),
      priority: payload.priority || "MEDIUM",
      proposed_timeline: payload.proposedTimeline?.trim() || null,
      status: "IDENTIFIED",
      client_mutation_id: payload.clientMutationId || null,
    };

    const { data, error } = await (supabase as any)
      .from("training_needs")
      .insert(insertData)
      .select()
      .single();

    if (error) {
      throw new DatabaseError(`Failed to record training need: ${error.message}`);
    }

    return data as TrainingNeedRow;
  }

  /**
   * Retrieves training needs with employee details.
   */
  static async getTrainingNeeds(filters?: {
    employeeId?: string;
    status?: string;
  }): Promise<TrainingNeedWithDetails[]> {
    let query = (supabase as any)
      .from("training_needs")
      .select(`
        *,
        employee:employees!training_needs_employee_id_fkey(id, employee_code, full_name, designation),
        identified_by:employees!training_needs_identified_by_id_fkey(id, employee_code, full_name)
      `)
      .order("created_at", { ascending: false });

    if (filters?.employeeId) {
      query = query.eq("employee_id", filters.employeeId);
    }
    if (filters?.status) {
      query = query.eq("status", filters.status);
    }

    const { data, error } = await query;
    if (error) {
      throw new DatabaseError(`Failed to fetch training needs: ${error.message}`);
    }

    return (data || []) as TrainingNeedWithDetails[];
  }

  /**
   * Reviews and approves or rejects a training need.
   */
  static async reviewTrainingNeed(
    payload: ReviewTrainingNeedPayload,
    reviewerId: string
  ): Promise<TrainingNeedRow> {
    if (!payload.needId) throw new ValidationError("Training Need ID is required.");
    if (!reviewerId) throw new ValidationError("Reviewer ID is required.");

    const updateData: any = {
      status: payload.action === "APPROVE" ? "APPROVED" : "REJECTED",
      reviewed_by_id: reviewerId,
      reviewed_at: new Date().toISOString(),
      review_remarks: payload.reviewRemarks?.trim() || null,
      fulfilled_training_id: payload.fulfilledTrainingId || null,
    };

    const { data, error } = await (supabase as any)
      .from("training_needs")
      .update(updateData)
      .eq("id", payload.needId)
      .select()
      .single();

    if (error) {
      throw new DatabaseError(`Failed to review training need: ${error.message}`);
    }

    return data as TrainingNeedRow;
  }

  // ==========================================================================
  // 3. NOMINATIONS & PARTICIPATION
  // ==========================================================================

  /**
   * Nominates an employee for a training session.
   */
  static async nominateEmployee(
    payload: NominateEmployeePayload,
    nominatedById: string
  ): Promise<TrainingNominationRow> {
    if (!payload.trainingId || !payload.employeeId) {
      throw new ValidationError("Training ID and Employee ID are required.");
    }

    const insertData: any = {
      training_id: payload.trainingId,
      employee_id: payload.employeeId,
      nominated_by_id: nominatedById,
      justification: payload.justification?.trim() || null,
      status: "NOMINATED",
      client_mutation_id: payload.clientMutationId || null,
    };

    const { data, error } = await (supabase as any)
      .from("training_nominations")
      .insert(insertData)
      .select()
      .single();

    if (error) {
      throw new DatabaseError(`Failed to nominate employee: ${error.message}`);
    }

    return data as TrainingNominationRow;
  }

  /**
   * Updates nomination status (Approve, Reject, Withdraw).
   */
  static async reviewNomination(
    nominationId: string,
    status: "APPROVED" | "REJECTED" | "WITHDRAWN",
    reviewerId: string
  ): Promise<TrainingNominationRow> {
    if (!nominationId) throw new ValidationError("Nomination ID is required.");

    const { data, error } = await (supabase as any)
      .from("training_nominations")
      .update({
        status,
        reviewed_by_id: reviewerId,
        reviewed_at: new Date().toISOString(),
      })
      .eq("id", nominationId)
      .select()
      .single();

    if (error) {
      throw new DatabaseError(`Failed to update nomination: ${error.message}`);
    }

    return data as TrainingNominationRow;
  }

  /**
   * Records employee participation, completion, and outcome evidence.
   */
  static async recordParticipation(
    payload: RecordParticipationPayload,
    verifiedById?: string
  ): Promise<TrainingParticipationRow> {
    if (!payload.trainingId || !payload.employeeId) {
      throw new ValidationError("Training ID and Employee ID are required.");
    }

    const payloadData: any = {
      training_id: payload.trainingId,
      employee_id: payload.employeeId,
      attendance_status: payload.attendanceStatus,
      completion_status: payload.completionStatus,
      completion_grade: payload.completionGrade?.trim() || null,
      feedback: payload.feedback?.trim() || null,
      outcomes_achieved: payload.outcomesAchieved?.trim() || null,
      certificate_storage_path: payload.certificateStoragePath?.trim() || null,
      verified_by_id: verifiedById || null,
      verified_at: verifiedById ? new Date().toISOString() : null,
    };

    // Use upsert on unique (training_id, employee_id)
    const { data, error } = await (supabase as any)
      .from("training_participations")
      .upsert(payloadData, { onConflict: "training_id,employee_id" })
      .select()
      .single();

    if (error) {
      throw new DatabaseError(`Failed to record training participation: ${error.message}`);
    }

    return data as TrainingParticipationRow;
  }

  /**
   * Fetches an employee's completed trainings and certificates.
   */
  static async getEmployeeParticipations(employeeId: string): Promise<any[]> {
    if (!employeeId) throw new ValidationError("Employee ID is required.");

    const { data, error } = await (supabase as any)
      .from("training_participations")
      .select(`
        *,
        training:trainings(
          id,
          title,
          description,
          organizer,
          venue,
          start_date,
          end_date,
          duration_days,
          duration_hours,
          outcomes
        )
      `)
      .eq("employee_id", employeeId)
      .order("created_at", { ascending: false });

    if (error) {
      throw new DatabaseError(`Failed to fetch participations: ${error.message}`);
    }

    return data || [];
  }
}


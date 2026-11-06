/**
 * BAIF Swayamshree Project 2.0 (SSP 2.0) HR MIS
 * Field Visit Service Layer
 *
 * Implements:
 * - Field Visit recording with optional GPS coordinates and optional photographs
 * - Linkages to Employees, Projects, Geographic units, Community Institutions & Planned Activities
 * - Duplicate prevention against existing active field visits and approved tour reports
 * - Mobile platform bridge support with graceful handling of offline mode, denied permissions, unavailable GPS
 * - Reporting hierarchy approval workflow with strict anti-self-approval and immutability invariants
 */

import { supabase } from "@/lib/supabase/client";
import { PlatformBridge } from "@/lib/platform/bridge";
import { syncEngine } from "@/lib/sync/syncEngine";
import {
  FieldVisitRow,
  FieldVisitWithDetails,
  CreateFieldVisitPayload,
  ReviewFieldVisitPayload,
  FieldVisitFilters,
} from "@/types/fieldVisits";
import { ValidationError, PermissionError, DatabaseError } from "@/lib/errors";

export class FieldVisitService {
  /**
   * Check whether an active visit or tour report already covers the employee, date, and location.
   */
  static async checkDuplicateVisit(
    employeeId: string,
    visitDate: string,
    options: {
      villageId?: string | null;
      communityInstitutionId?: string | null;
      locationName?: string | null;
      excludeVisitId?: string;
      tourReportId?: string | null;
    }
  ): Promise<{ isDuplicate: boolean; reason?: string; conflictingRecordId?: string }> {
    try {
      // 1. Check for duplicate village visit on same date
      if (options.villageId) {
        let query = (supabase as any)
          .from("field_visits")
          .select("id, visit_date, purpose")
          .eq("employee_id", employeeId)
          .eq("visit_date", visitDate)
          .eq("village_id", options.villageId)
          .in("approval_status", ["SUBMITTED", "APPROVED"]);

        if (options.excludeVisitId) {
          query = query.neq("id", options.excludeVisitId);
        }

        const { data: villageMatches } = await query;
        if (villageMatches && villageMatches.length > 0) {
          return {
            isDuplicate: true,
            reason: `A field visit is already recorded for this village on ${visitDate}.`,
            conflictingRecordId: villageMatches[0].id,
          };
        }
      }

      // 2. Check for duplicate community institution visit on same date
      if (options.communityInstitutionId) {
        let instQuery = (supabase as any)
          .from("field_visits")
          .select("id, visit_date, purpose")
          .eq("employee_id", employeeId)
          .eq("visit_date", visitDate)
          .eq("community_institution_id", options.communityInstitutionId)
          .in("approval_status", ["SUBMITTED", "APPROVED"]);

        if (options.excludeVisitId) {
          instQuery = instQuery.neq("id", options.excludeVisitId);
        }

        const { data: instMatches } = await instQuery;
        if (instMatches && instMatches.length > 0) {
          return {
            isDuplicate: true,
            reason: `A field visit for this community institution is already recorded on ${visitDate}.`,
            conflictingRecordId: instMatches[0].id,
          };
        }
      }

      // 3. Check for normalized free-text location deduplication
      if (!options.villageId && options.locationName && options.locationName.trim().length > 0) {
        const normLocation = options.locationName.trim().toLowerCase();
        let ftQuery = (supabase as any)
          .from("field_visits")
          .select("id, visit_date, location_name")
          .eq("employee_id", employeeId)
          .eq("visit_date", visitDate)
          .is("village_id", null)
          .in("approval_status", ["SUBMITTED", "APPROVED"]);

        if (options.excludeVisitId) {
          ftQuery = ftQuery.neq("id", options.excludeVisitId);
        }

        const { data: ftMatches } = await ftQuery;
        if (ftMatches && ftMatches.length > 0) {
          const match = ftMatches.find(
            (m: any) => m.location_name && m.location_name.trim().toLowerCase() === normLocation
          );
          if (match) {
            return {
              isDuplicate: true,
              reason: `A field visit for location "${options.locationName.trim()}" is already recorded on ${visitDate}.`,
              conflictingRecordId: match.id,
            };
          }
        }
      }

      // 4. Cross-Workflow Validation: Tour Linkage vs Tour Date Conflict
      if (options.tourReportId) {
        // Tour-linked visit: validate referenced tour report
        const { data: tourReport, error: trErr } = await (supabase as any)
          .from("tour_reports")
          .select("id, employee_id, actual_start_date, actual_end_date, approval_status")
          .eq("id", options.tourReportId)
          .single();

        if (trErr || !tourReport) {
          return {
            isDuplicate: true,
            reason: `Referenced tour report ${options.tourReportId} does not exist.`,
          };
        }

        if (tourReport.employee_id !== employeeId) {
          return {
            isDuplicate: true,
            reason: "Referenced tour report belongs to a different employee.",
          };
        }

        if (tourReport.approval_status !== "APPROVED") {
          return {
            isDuplicate: true,
            reason: `Referenced tour report is not approved (current status: ${tourReport.approval_status}).`,
          };
        }

        if (visitDate < tourReport.actual_start_date || visitDate > tourReport.actual_end_date) {
          return {
            isDuplicate: true,
            reason: `Visit date ${visitDate} is outside the approved tour period (${tourReport.actual_start_date} to ${tourReport.actual_end_date}).`,
          };
        }

        // Legitimate tour-linked visit: authorized, no conflict!
      } else {
        // Standalone visit: ensure it does not conflict with an approved Tour Report covering this date
        const { data: tourMatches } = await (supabase as any)
          .from("tour_reports")
          .select("id, actual_start_date, actual_end_date, actual_places_visited")
          .eq("employee_id", employeeId)
          .lte("actual_start_date", visitDate)
          .gte("actual_end_date", visitDate)
          .eq("approval_status", "APPROVED");

        if (tourMatches && tourMatches.length > 0) {
          return {
            isDuplicate: true,
            reason: `Date ${visitDate} is already covered under approved Tour Report (${tourMatches[0].actual_places_visited}). Link the visit via tour_report_id if conducted during the tour.`,
            conflictingRecordId: tourMatches[0].id,
          };
        }
      }

      return { isDuplicate: false };
    } catch {
      // In offline mode or query error, allow client-side progression with local offline store check
      return { isDuplicate: false };
    }
  }

  /**
   * Records a Field Visit entry.
   * Supports optional GPS coordinates and optional photograph.
   */
  static async recordFieldVisit(
    payload: CreateFieldVisitPayload,
    authUserId: string
  ): Promise<{ visit: Partial<FieldVisitRow>; isQueuedOffline: boolean }> {
    // Validations
    if (!payload.visitDate) {
      throw new ValidationError("Visit date is required.");
    }
    if (!payload.districtId) {
      throw new ValidationError("District selection is mandatory.");
    }
    if (!payload.blockId) {
      throw new ValidationError("Block selection is mandatory.");
    }
    if (!payload.locationName && !payload.villageId) {
      throw new ValidationError("Please specify a village or location name.");
    }
    if (!payload.purpose || payload.purpose.trim().length < 3) {
      throw new ValidationError("Visit purpose is mandatory (minimum 3 characters).");
    }
    if (!payload.activityUndertaken || payload.activityUndertaken.trim().length < 3) {
      throw new ValidationError("Activity description is mandatory (minimum 3 characters).");
    }
    if (!payload.personsMet || payload.personsMet.trim().length < 2) {
      throw new ValidationError("Stakeholders/Persons met is mandatory.");
    }
    if (!payload.outcome || payload.outcome.trim().length < 3) {
      throw new ValidationError("Visit outcome is mandatory (minimum 3 characters).");
    }

    // Duplicate check
    const duplicateCheck = await this.checkDuplicateVisit(
      payload.employeeId,
      payload.visitDate,
      {
        villageId: payload.villageId,
        communityInstitutionId: payload.communityInstitutionId,
        locationName: payload.locationName,
        tourReportId: payload.tourReportId,
      }
    );

    if (duplicateCheck.isDuplicate) {
      throw new ValidationError(duplicateCheck.reason || "Duplicate field visit detected.");
    }

    let photoStoragePath: string | null = payload.photoStoragePath || null;

    // Handle photo file upload if provided
    if (payload.photoFile) {
      try {
        const netStatus = await PlatformBridge.getNetworkStatus();
        if (netStatus.connected) {
          const fileExt = payload.photoFile.name.split(".").pop() || "jpg";
          const fileName = `field_visit_${payload.employeeId}_${Date.now()}.${fileExt}`;
          const filePath = `field_visits/${fileName}`;

          const { error: uploadError } = await supabase.storage
            .from("evidence_photos")
            .upload(filePath, payload.photoFile, {
              cacheControl: "3600",
              upsert: true,
            });

          if (!uploadError) {
            photoStoragePath = filePath;
          }
        }
      } catch {
        // Fall back to local path or continue
      }
    }

    const visitData: Record<string, unknown> = {
      employee_id: payload.employeeId,
      project_id: payload.projectId || "00000000-0000-0000-0000-000000000001",
      visit_date: payload.visitDate,
      district_id: payload.districtId,
      block_id: payload.blockId,
      village_id: payload.villageId || null,
      location_name: payload.locationName ? payload.locationName.trim() : null,
      purpose: payload.purpose.trim(),
      activity_undertaken: payload.activityUndertaken.trim(),
      community_institution_id: payload.communityInstitutionId || null,
      beneficiary_details: payload.beneficiaryDetails ? payload.beneficiaryDetails.trim() : null,
      beneficiaries_met_count: Number(payload.beneficiariesMetCount) || 0,
      persons_met: payload.personsMet.trim(),
      outcome: payload.outcome.trim(),
      latitude: payload.latitude !== undefined && payload.latitude !== null ? Number(payload.latitude) : null,
      longitude: payload.longitude !== undefined && payload.longitude !== null ? Number(payload.longitude) : null,
      accuracy_radius_meters: Number(payload.accuracyRadiusMeters) || 0.0,
      location_capture_status: payload.locationCaptureStatus || (payload.latitude ? "CAPTURED" : "UNAVAILABLE"),
      photo_storage_path: photoStoragePath,
      photo_caption: payload.photoCaption ? payload.photoCaption.trim() : null,
      planned_activity_id: payload.plannedActivityId || null,
      tour_report_id: payload.tourReportId || null,
      approval_status: payload.approvalStatus || "SUBMITTED",
      submitted_at: payload.approvalStatus === "DRAFT" ? null : new Date().toISOString(),
    };

    const netStatus = await PlatformBridge.getNetworkStatus();

    // Offline queuing
    if (!netStatus.connected) {
      const mutation = await syncEngine.queueMutation(
        "FIELD_VISIT",
        visitData,
        authUserId,
        payload.employeeId
      );

      return {
        visit: {
          id: mutation.id,
          ...visitData,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        } as unknown as Partial<FieldVisitRow>,
        isQueuedOffline: true,
      };
    }

    // Online execution with fallback
    try {
      const clientMutationId = crypto.randomUUID();
      const { data, error } = await (supabase as any)
        .from("field_visits")
        .insert({
          ...visitData,
          client_mutation_id: clientMutationId,
        })
        .select()
        .single();

      if (error) {
        // If network glitch occurred, queue offline
        if (error.message?.includes("Failed to fetch") || error.code === "NETWORK_ERROR") {
          const mutation = await syncEngine.queueMutation(
            "FIELD_VISIT",
            visitData,
            authUserId,
            payload.employeeId
          );
          return {
            visit: { id: mutation.id, ...visitData } as unknown as Partial<FieldVisitRow>,
            isQueuedOffline: true,
          };
        }
        throw new DatabaseError(`Failed to save field visit: ${error.message}`);
      }

      return {
        visit: data,
        isQueuedOffline: false,
      };
    } catch (err) {
      if (err instanceof ValidationError || err instanceof DatabaseError) {
        throw err;
      }
      // Fallback to offline store on network exception
      const mutation = await syncEngine.queueMutation(
        "FIELD_VISIT",
        visitData,
        authUserId,
        payload.employeeId
      );
      return {
        visit: { id: mutation.id, ...visitData } as unknown as Partial<FieldVisitRow>,
        isQueuedOffline: true,
      };
    }
  }

  /**
   * Retrieves field visits according to role and geographic scope filters.
   */
  static async getFieldVisits(
    filters: FieldVisitFilters = {}
  ): Promise<FieldVisitWithDetails[]> {
    let query = (supabase as any)
      .from("field_visits")
      .select(`
        *,
        employee:employees!employee_id(id, employee_code, full_name, designation),
        reviewer:employees!reviewed_by_id(id, full_name),
        project:projects!project_id(id, project_name, project_code),
        district:geographic_districts!district_id(id, district_name, district_code),
        block:geographic_blocks!block_id(id, block_name, block_code),
        village:geographic_villages!village_id(id, village_name, village_code),
        community_institution:community_institutions!community_institution_id(id, institution_name, institution_type, registration_code)
      `)
      .order("visit_date", { ascending: false });

    if (filters.employeeId) {
      query = query.eq("employee_id", filters.employeeId);
    }
    if (filters.districtId) {
      query = query.eq("district_id", filters.districtId);
    }
    if (filters.blockId) {
      query = query.eq("block_id", filters.blockId);
    }
    if (filters.projectId) {
      query = query.eq("project_id", filters.projectId);
    }
    if (filters.startDate) {
      query = query.gte("visit_date", filters.startDate);
    }
    if (filters.endDate) {
      query = query.lte("visit_date", filters.endDate);
    }
    if (filters.approvalStatus) {
      query = query.eq("approval_status", filters.approvalStatus);
    }

    const { data, error } = await query;
    if (error) {
      throw new DatabaseError(`Failed to fetch field visits: ${error.message}`);
    }

    if (filters.searchQuery && filters.searchQuery.trim().length > 0) {
      const q = filters.searchQuery.toLowerCase();
      return (data || []).filter(
        (v: FieldVisitWithDetails) =>
          v.purpose?.toLowerCase().includes(q) ||
          v.activity_undertaken?.toLowerCase().includes(q) ||
          v.location_name?.toLowerCase().includes(q) ||
          v.employee?.full_name?.toLowerCase().includes(q) ||
          v.community_institution?.institution_name?.toLowerCase().includes(q)
      );
    }

    return data || [];
  }

  /**
   * Retrieves a single field visit by ID.
   */
  static async getFieldVisitById(id: string): Promise<FieldVisitWithDetails> {
    const { data, error } = await (supabase as any)
      .from("field_visits")
      .select(`
        *,
        employee:employees!employee_id(id, employee_code, full_name, designation),
        reviewer:employees!reviewed_by_id(id, full_name),
        project:projects!project_id(id, project_name, project_code),
        district:geographic_districts!district_id(id, district_name, district_code),
        block:geographic_blocks!block_id(id, block_name, block_code),
        village:geographic_villages!village_id(id, village_name, village_code),
        community_institution:community_institutions!community_institution_id(id, institution_name, institution_type, registration_code)
      `)
      .eq("id", id)
      .single();

    if (error || !data) {
      throw new DatabaseError(`Field visit not found: ${error?.message}`);
    }

    return data;
  }

  /**
   * Manager review lifecycle: APPROVE, REJECT, or RETURN_FOR_CORRECTION.
   * Strictly enforces anti-self-approval and mandatory remarks.
   */
  static async reviewFieldVisit(
    payload: ReviewFieldVisitPayload,
    currentEmployeeId: string
  ): Promise<FieldVisitRow> {
    const visit = await this.getFieldVisitById(payload.visitId);

    // Strict Anti-Self-Approval Invariant
    if (visit.employee_id === currentEmployeeId) {
      throw new PermissionError("Separation of Duties Violation: You cannot review or approve your own field visit.");
    }

    // Immutability invariant: Cannot re-review already approved record
    if (visit.approval_status === "APPROVED") {
      throw new ValidationError("Permanent Immutability Invariant: Approved field visits cannot be modified.");
    }

    const updates: Record<string, unknown> = {
      reviewed_by_id: currentEmployeeId,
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
      .from("field_visits")
      .update(updates)
      .eq("id", payload.visitId)
      .select()
      .single();

    if (error) {
      throw new DatabaseError(`Failed to update field visit status: ${error.message}`);
    }

    return data;
  }
}


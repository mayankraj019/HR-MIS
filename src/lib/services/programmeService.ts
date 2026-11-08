/**
 * BAIF Swayamshree Project 2.0 (SSP 2.0) HR MIS
 * Programme Linkage, Community Institutions & Beneficiary Management Service Layer
 *
 * Implements:
 * 1. Employee-to-project/programme mapping
 * 2. District and block mapping
 * 3. Community institution (SHG, FPO, VO) registration & linkage
 * 4. Beneficiary registration & linkage (Strict rural data protection)
 * 5. Activity-to-programme & beneficiary linkage (Field Visits, Daily Activities, Trainings)
 * 6. Programme Linkage reporting
 */

import { supabase } from "@/lib/supabase/client";
import {
  BeneficiaryCategory,
  BeneficiaryGender,
  ActivityLinkageType,
  EngagementType,
  BeneficiaryRecord,
  CommunityInstitutionRecord,
  ActivityBeneficiaryLinkageRecord,
  EmployeeProjectMappingWithDetails,
  EmployeeGeographyMappingWithDetails,
  ProgrammeLinkageSummaryReport,
} from "@/types/programmeLinkage";
import { CommunityInstitutionType } from "@/types/database";
import { ValidationError, DatabaseError } from "@/lib/errors";

export class ProgrammeService {
  // ==========================================================================
  // 1. PROJECTS & EMPLOYEE PROJECT MAPPINGS
  // ==========================================================================

  /**
   * Fetches all projects
   */
  static async getProjects(): Promise<Array<{ id: string; project_code: string; project_name: string; status: string }>> {
    try {
      const { data, error } = await (supabase as any)
        .from("projects")
        .select("id, project_code, project_name, status")
        .order("project_code", { ascending: true });

      if (error) {
        throw new DatabaseError(`Failed to fetch projects: ${error.message}`);
      }
      return data || [];
    } catch (err) {
      if (err instanceof DatabaseError) throw err;
      throw new DatabaseError("Error fetching projects", { original: err });
    }
  }

  /**
   * Fetches employee-to-project mappings
   */
  static async getEmployeeProjectMappings(filters?: {
    employeeId?: string;
    projectId?: string;
  }): Promise<EmployeeProjectMappingWithDetails[]> {
    try {
      let query = (supabase as any)
        .from("employee_project_mappings")
        .select(`
          id,
          employee_id,
          project_id,
          role_in_project,
          assigned_at,
          employees:employee_id (
            employee_code,
            full_name,
            primary_role,
            is_active
          ),
          projects:project_id (
            project_code,
            project_name,
            status
          )
        `)
        .order("assigned_at", { ascending: false });

      if (filters?.employeeId) {
        query = query.eq("employee_id", filters.employeeId);
      }
      if (filters?.projectId) {
        query = query.eq("project_id", filters.projectId);
      }

      const { data, error } = await query;
      if (error) {
        throw new DatabaseError(`Failed to fetch project mappings: ${error.message}`);
      }

      return (data || []).map((row: any) => ({
        id: row.id,
        employee_id: row.employee_id,
        project_id: row.project_id,
        role_in_project: row.role_in_project,
        assigned_at: row.assigned_at,
        employee_code: row.employees?.employee_code,
        employee_name: row.employees?.full_name,
        role: row.employees?.primary_role,
        project_code: row.projects?.project_code,
        project_name: row.projects?.project_name,
        status: row.projects?.status,
      }));
    } catch (err) {
      if (err instanceof DatabaseError) throw err;
      throw new DatabaseError("Error fetching employee project mappings", { original: err });
    }
  }

  /**
   * Assigns an employee to a project (multi-project support)
   */
  static async assignEmployeeProject(payload: {
    employeeId: string;
    projectId: string;
    roleInProject?: string;
  }): Promise<{ id: string; employee_id: string; project_id: string }> {
    if (!payload.employeeId) throw new ValidationError("Employee ID is required");
    if (!payload.projectId) throw new ValidationError("Project ID is required");

    try {
      // Check for duplicate mapping
      const { data: existing, error: checkError } = await (supabase as any)
        .from("employee_project_mappings")
        .select("id")
        .eq("employee_id", payload.employeeId)
        .eq("project_id", payload.projectId)
        .maybeSingle();

      if (checkError) {
        throw new DatabaseError(`Error checking existing mapping: ${checkError.message}`);
      }
      if (existing) {
        throw new ValidationError("Employee is already mapped to this project");
      }

      const { data, error } = await (supabase as any)
        .from("employee_project_mappings")
        .insert({
          employee_id: payload.employeeId,
          project_id: payload.projectId,
          role_in_project: payload.roleInProject ?? "FIELD_STAFF",
        })
        .select()
        .single();

      if (error) {
        throw new DatabaseError(`Failed to assign project mapping: ${error.message}`);
      }
      return data;
    } catch (err) {
      if (err instanceof ValidationError || err instanceof DatabaseError) throw err;
      throw new DatabaseError("Error assigning employee to project", { original: err });
    }
  }

  /**
   * Removes an employee project mapping
   */
  static async removeEmployeeProject(mappingId: string): Promise<void> {
    if (!mappingId) throw new ValidationError("Mapping ID is required");

    try {
      const { error } = await (supabase as any)
        .from("employee_project_mappings")
        .delete()
        .eq("id", mappingId);

      if (error) {
        throw new DatabaseError(`Failed to remove project mapping: ${error.message}`);
      }
    } catch (err) {
      if (err instanceof DatabaseError) throw err;
      throw new DatabaseError("Error deleting project mapping", { original: err });
    }
  }

  // ==========================================================================
  // 2. GEOGRAPHIC HIERARCHY & EMPLOYEE GEOGRAPHY MAPPINGS
  // ==========================================================================

  /**
   * Fetches geographic districts
   */
  static async getDistricts(): Promise<Array<{ id: string; district_name: string; district_code: string; state_name: string }>> {
    try {
      const { data, error } = await (supabase as any)
        .from("geographic_districts")
        .select("id, district_name, district_code, state_name")
        .order("district_name", { ascending: true });

      if (error) {
        throw new DatabaseError(`Failed to fetch districts: ${error.message}`);
      }
      return data || [];
    } catch (err) {
      if (err instanceof DatabaseError) throw err;
      throw new DatabaseError("Error fetching districts", { original: err });
    }
  }

  /**
   * Fetches geographic blocks
   */
  static async getBlocks(districtId?: string): Promise<Array<{ id: string; block_name: string; block_code: string; district_id: string }>> {
    try {
      let query = (supabase as any)
        .from("geographic_blocks")
        .select("id, block_name, block_code, district_id")
        .order("block_name", { ascending: true });

      if (districtId) {
        query = query.eq("district_id", districtId);
      }

      const { data, error } = await query;
      if (error) {
        throw new DatabaseError(`Failed to fetch blocks: ${error.message}`);
      }
      return data || [];
    } catch (err) {
      if (err instanceof DatabaseError) throw err;
      throw new DatabaseError("Error fetching blocks", { original: err });
    }
  }

  /**
   * Fetches geographic villages
   */
  static async getVillages(blockId?: string): Promise<Array<{ id: string; village_name: string; block_id: string }>> {
    try {
      let query = (supabase as any)
        .from("geographic_villages")
        .select("id, village_name, block_id")
        .order("village_name", { ascending: true });

      if (blockId) {
        query = query.eq("block_id", blockId);
      }

      const { data, error } = await query;
      if (error) {
        throw new DatabaseError(`Failed to fetch villages: ${error.message}`);
      }
      return data || [];
    } catch (err) {
      if (err instanceof DatabaseError) throw err;
      throw new DatabaseError("Error fetching villages", { original: err });
    }
  }

  /**
   * Fetches employee geography mappings (district and block)
   */
  static async getEmployeeGeographyMappings(filters?: {
    employeeId?: string;
    districtId?: string;
    blockId?: string;
  }): Promise<EmployeeGeographyMappingWithDetails[]> {
    try {
      let query = (supabase as any)
        .from("employee_geography_mappings")
        .select(`
          id,
          employee_id,
          district_id,
          block_id,
          created_at,
          employees:employee_id (
            employee_code,
            full_name,
            primary_role
          ),
          geographic_districts:district_id (
            district_name
          ),
          geographic_blocks:block_id (
            block_name
          )
        `)
        .order("created_at", { ascending: false });

      if (filters?.employeeId) {
        query = query.eq("employee_id", filters.employeeId);
      }
      if (filters?.districtId) {
        query = query.eq("district_id", filters.districtId);
      }
      if (filters?.blockId) {
        query = query.eq("block_id", filters.blockId);
      }

      const { data, error } = await query;
      if (error) {
        throw new DatabaseError(`Failed to fetch geography mappings: ${error.message}`);
      }

      return (data || []).map((row: any) => ({
        id: row.id,
        employee_id: row.employee_id,
        district_id: row.district_id,
        block_id: row.block_id,
        created_at: row.created_at,
        employee_code: row.employees?.employee_code,
        employee_name: row.employees?.full_name,
        role: row.employees?.primary_role,
        district_name: row.geographic_districts?.district_name,
        block_name: row.geographic_blocks?.block_name,
      }));
    } catch (err) {
      if (err instanceof DatabaseError) throw err;
      throw new DatabaseError("Error fetching employee geography mappings", { original: err });
    }
  }

  /**
   * Assigns an employee to a district/block geography
   */
  static async assignEmployeeGeography(payload: {
    employeeId: string;
    districtId: string;
    blockId?: string | null;
  }): Promise<{ id: string; employee_id: string; district_id: string; block_id: string | null }> {
    if (!payload.employeeId) throw new ValidationError("Employee ID is required");
    if (!payload.districtId) throw new ValidationError("District ID is required");

    try {
      // Check for duplicate mapping
      let checkQuery = (supabase as any)
        .from("employee_geography_mappings")
        .select("id")
        .eq("employee_id", payload.employeeId)
        .eq("district_id", payload.districtId);

      if (payload.blockId) {
        checkQuery = checkQuery.eq("block_id", payload.blockId);
      } else {
        checkQuery = checkQuery.is("block_id", null);
      }

      const { data: existing, error: checkError } = await checkQuery.maybeSingle();
      if (checkError) {
        throw new DatabaseError(`Error checking geography mapping: ${checkError.message}`);
      }
      if (existing) {
        throw new ValidationError("Employee is already mapped to this geographic district/block");
      }

      const { data, error } = await (supabase as any)
        .from("employee_geography_mappings")
        .insert({
          employee_id: payload.employeeId,
          district_id: payload.districtId,
          block_id: payload.blockId ?? null,
        })
        .select()
        .single();

      if (error) {
        throw new DatabaseError(`Failed to assign geography mapping: ${error.message}`);
      }
      return data;
    } catch (err) {
      if (err instanceof ValidationError || err instanceof DatabaseError) throw err;
      throw new DatabaseError("Error assigning geography mapping", { original: err });
    }
  }

  /**
   * Removes an employee geography mapping
   */
  static async removeEmployeeGeography(mappingId: string): Promise<void> {
    if (!mappingId) throw new ValidationError("Mapping ID is required");

    try {
      const { error } = await (supabase as any)
        .from("employee_geography_mappings")
        .delete()
        .eq("id", mappingId);

      if (error) {
        throw new DatabaseError(`Failed to remove geography mapping: ${error.message}`);
      }
    } catch (err) {
      if (err instanceof DatabaseError) throw err;
      throw new DatabaseError("Error deleting geography mapping", { original: err });
    }
  }

  // ==========================================================================
  // 3. COMMUNITY INSTITUTIONS (SHG, FPO, VO, FARMER CLUB, CLUSTER)
  // ==========================================================================

  /**
   * Fetches community institutions with optional filtering
   */
  static async getCommunityInstitutions(filters?: {
    projectId?: string;
    districtId?: string;
    blockId?: string;
    institutionType?: CommunityInstitutionType;
    isActive?: boolean;
    search?: string;
  }): Promise<CommunityInstitutionRecord[]> {
    try {
      let query = (supabase as any)
        .from("community_institutions")
        .select(`
          *,
          projects:project_id (
            project_code,
            project_name
          ),
          geographic_districts:district_id (
            district_name
          ),
          geographic_blocks:block_id (
            block_name
          ),
          geographic_villages:village_id (
            village_name
          )
        `)
        .order("institution_name", { ascending: true });

      if (filters?.projectId) {
        query = query.eq("project_id", filters.projectId);
      }
      if (filters?.districtId) {
        query = query.eq("district_id", filters.districtId);
      }
      if (filters?.blockId) {
        query = query.eq("block_id", filters.blockId);
      }
      if (filters?.institutionType) {
        query = query.eq("institution_type", filters.institutionType);
      }
      if (filters?.isActive !== undefined) {
        query = query.eq("is_active", filters.isActive);
      }
      if (filters?.search) {
        query = query.ilike("institution_name", `%${filters.search}%`);
      }

      const { data, error } = await query;
      if (error) {
        throw new DatabaseError(`Failed to fetch community institutions: ${error.message}`);
      }

      return (data || []).map((row: any) => ({
        ...row,
        project_name: row.projects?.project_name,
        project_code: row.projects?.project_code,
        district_name: row.geographic_districts?.district_name,
        block_name: row.geographic_blocks?.block_name,
        village_name: row.geographic_villages?.village_name,
      }));
    } catch (err) {
      if (err instanceof DatabaseError) throw err;
      throw new DatabaseError("Error fetching community institutions", { original: err });
    }
  }

  /**
   * Registers a new community institution (SHG, FPO, etc.)
   */
  static async createCommunityInstitution(payload: {
    projectId: string;
    districtId: string;
    blockId?: string | null;
    villageId?: string | null;
    institutionType: CommunityInstitutionType;
    institutionName: string;
    registrationCode: string;
    formationDate?: string | null;
    totalMembers?: number;
    createdById?: string | null;
  }): Promise<CommunityInstitutionRecord> {
    if (!payload.projectId) throw new ValidationError("Project is required");
    if (!payload.districtId) throw new ValidationError("District is required");
    if (!payload.institutionType) throw new ValidationError("Institution Type is required");
    if (!payload.institutionName?.trim()) throw new ValidationError("Institution Name is required");
    if (!payload.registrationCode?.trim()) throw new ValidationError("Registration Code is required");

    try {
      // Check duplicate registration code
      const { data: existing, error: checkError } = await (supabase as any)
        .from("community_institutions")
        .select("id")
        .eq("registration_code", payload.registrationCode.trim())
        .maybeSingle();

      if (checkError) {
        throw new DatabaseError(`Error checking registration code: ${checkError.message}`);
      }
      if (existing) {
        throw new ValidationError(`Community institution with code '${payload.registrationCode}' already exists`);
      }

      const { data, error } = await (supabase as any)
        .from("community_institutions")
        .insert({
          project_id: payload.projectId,
          district_id: payload.districtId,
          block_id: payload.blockId ?? null,
          village_id: payload.villageId ?? null,
          institution_type: payload.institutionType,
          institution_name: payload.institutionName.trim(),
          registration_code: payload.registrationCode.trim(),
          formation_date: payload.formationDate ?? null,
          total_members: payload.totalMembers ?? 0,
          created_by: payload.createdById ?? null,
          is_active: true,
        })
        .select()
        .single();

      if (error) {
        throw new DatabaseError(`Failed to create community institution: ${error.message}`);
      }
      return data;
    } catch (err) {
      if (err instanceof ValidationError || err instanceof DatabaseError) throw err;
      throw new DatabaseError("Error creating community institution", { original: err });
    }
  }

  /**
   * Updates community institution details
   */
  static async updateCommunityInstitution(
    id: string,
    updates: Partial<{
      institutionName: string;
      totalMembers: number;
      isActive: boolean;
      blockId: string | null;
      villageId: string | null;
    }>
  ): Promise<CommunityInstitutionRecord> {
    if (!id) throw new ValidationError("Institution ID is required");

    try {
      const payload: any = {};
      if (updates.institutionName !== undefined) payload.institution_name = updates.institutionName.trim();
      if (updates.totalMembers !== undefined) payload.total_members = updates.totalMembers;
      if (updates.isActive !== undefined) payload.is_active = updates.isActive;
      if (updates.blockId !== undefined) payload.block_id = updates.blockId;
      if (updates.villageId !== undefined) payload.village_id = updates.villageId;

      const { data, error } = await (supabase as any)
        .from("community_institutions")
        .update(payload)
        .eq("id", id)
        .select()
        .single();

      if (error) {
        throw new DatabaseError(`Failed to update community institution: ${error.message}`);
      }
      return data;
    } catch (err) {
      if (err instanceof ValidationError || err instanceof DatabaseError) throw err;
      throw new DatabaseError("Error updating community institution", { original: err });
    }
  }

  // ==========================================================================
  // 4. BENEFICIARIES (DATA PROTECTION COMPLIANT)
  // ==========================================================================

  /**
   * Fetches beneficiaries with joined geographic and institution details
   */
  static async getBeneficiaries(filters?: {
    projectId?: string;
    districtId?: string;
    blockId?: string;
    institutionId?: string;
    category?: BeneficiaryCategory;
    isActive?: boolean;
    search?: string;
  }): Promise<BeneficiaryRecord[]> {
    try {
      let query = (supabase as any)
        .from("beneficiaries")
        .select(`
          *,
          projects:project_id (
            project_code,
            project_name
          ),
          geographic_districts:district_id (
            district_name
          ),
          geographic_blocks:block_id (
            block_name
          ),
          geographic_villages:village_id (
            village_name
          ),
          community_institutions:community_institution_id (
            institution_name,
            institution_type
          )
        `)
        .order("full_name", { ascending: true });

      if (filters?.projectId) {
        query = query.eq("project_id", filters.projectId);
      }
      if (filters?.districtId) {
        query = query.eq("district_id", filters.districtId);
      }
      if (filters?.blockId) {
        query = query.eq("block_id", filters.blockId);
      }
      if (filters?.institutionId) {
        query = query.eq("community_institution_id", filters.institutionId);
      }
      if (filters?.category) {
        query = query.eq("category", filters.category);
      }
      if (filters?.isActive !== undefined) {
        query = query.eq("is_active", filters.isActive);
      }
      if (filters?.search) {
        query = query.or(`full_name.ilike.%${filters.search}%,beneficiary_code.ilike.%${filters.search}%`);
      }

      const { data, error } = await query;
      if (error) {
        throw new DatabaseError(`Failed to fetch beneficiaries: ${error.message}`);
      }

      return (data || []).map((row: any) => ({
        ...row,
        project_name: row.projects?.project_name,
        project_code: row.projects?.project_code,
        district_name: row.geographic_districts?.district_name,
        block_name: row.geographic_blocks?.block_name,
        village_name: row.geographic_villages?.village_name,
        institution_name: row.community_institutions?.institution_name,
        institution_type: row.community_institutions?.institution_type,
      }));
    } catch (err) {
      if (err instanceof DatabaseError) throw err;
      throw new DatabaseError("Error fetching beneficiaries", { original: err });
    }
  }

  /**
   * Registers a new rural beneficiary.
   * Conforms strictly to data protection guidelines: no sensitive PII.
   */
  static async createBeneficiary(payload: {
    beneficiaryCode: string;
    fullName: string;
    projectId: string;
    districtId: string;
    blockId: string;
    villageId?: string | null;
    communityInstitutionId?: string | null;
    contactPhone?: string | null;
    gender?: BeneficiaryGender | null;
    category?: BeneficiaryCategory;
    createdById?: string | null;
  }): Promise<BeneficiaryRecord> {
    if (!payload.beneficiaryCode?.trim()) throw new ValidationError("Beneficiary code is required");
    if (!payload.fullName?.trim()) throw new ValidationError("Full name is required");
    if (!payload.projectId) throw new ValidationError("Project is required");
    if (!payload.districtId) throw new ValidationError("District is required");
    if (!payload.blockId) throw new ValidationError("Block is required");

    try {
      // Check duplicate beneficiary code
      const { data: existing, error: checkError } = await (supabase as any)
        .from("beneficiaries")
        .select("id")
        .eq("beneficiary_code", payload.beneficiaryCode.trim())
        .maybeSingle();

      if (checkError) {
        throw new DatabaseError(`Error checking beneficiary code: ${checkError.message}`);
      }
      if (existing) {
        throw new ValidationError(`Beneficiary with code '${payload.beneficiaryCode}' already exists`);
      }

      const { data, error } = await (supabase as any)
        .from("beneficiaries")
        .insert({
          beneficiary_code: payload.beneficiaryCode.trim(),
          full_name: payload.fullName.trim(),
          project_id: payload.projectId,
          district_id: payload.districtId,
          block_id: payload.blockId,
          village_id: payload.villageId ?? null,
          community_institution_id: payload.communityInstitutionId ?? null,
          contact_phone: payload.contactPhone?.trim() ?? null,
          gender: payload.gender ?? null,
          category: payload.category ?? "LIVELIHOODS",
          created_by_id: payload.createdById ?? null,
          is_active: true,
        })
        .select()
        .single();

      if (error) {
        throw new DatabaseError(`Failed to create beneficiary: ${error.message}`);
      }
      return data;
    } catch (err) {
      if (err instanceof ValidationError || err instanceof DatabaseError) throw err;
      throw new DatabaseError("Error creating beneficiary", { original: err });
    }
  }

  /**
   * Updates beneficiary record
   */
  static async updateBeneficiary(
    id: string,
    updates: Partial<{
      fullName: string;
      contactPhone: string | null;
      category: BeneficiaryCategory;
      isActive: boolean;
      communityInstitutionId: string | null;
      villageId: string | null;
    }>
  ): Promise<BeneficiaryRecord> {
    if (!id) throw new ValidationError("Beneficiary ID is required");

    try {
      const payload: any = {};
      if (updates.fullName !== undefined) payload.full_name = updates.fullName.trim();
      if (updates.contactPhone !== undefined) payload.contact_phone = updates.contactPhone?.trim() ?? null;
      if (updates.category !== undefined) payload.category = updates.category;
      if (updates.isActive !== undefined) payload.is_active = updates.isActive;
      if (updates.communityInstitutionId !== undefined) payload.community_institution_id = updates.communityInstitutionId;
      if (updates.villageId !== undefined) payload.village_id = updates.villageId;

      const { data, error } = await (supabase as any)
        .from("beneficiaries")
        .update(payload)
        .eq("id", id)
        .select()
        .single();

      if (error) {
        throw new DatabaseError(`Failed to update beneficiary: ${error.message}`);
      }
      return data;
    } catch (err) {
      if (err instanceof ValidationError || err instanceof DatabaseError) throw err;
      throw new DatabaseError("Error updating beneficiary", { original: err });
    }
  }

  // ==========================================================================
  // 5. ACTIVITY-TO-BENEFICIARY LINKAGES
  // ==========================================================================

  /**
   * Links a beneficiary to an activity (Field Visit, Daily Activity, or Training)
   */
  static async linkActivityBeneficiary(payload: {
    activityType: ActivityLinkageType;
    activityId: string;
    beneficiaryId: string;
    engagementType?: EngagementType;
    notes?: string;
    recordedById: string;
  }): Promise<ActivityBeneficiaryLinkageRecord> {
    if (!payload.activityType) throw new ValidationError("Activity type is required");
    if (!payload.activityId) throw new ValidationError("Activity ID is required");
    if (!payload.beneficiaryId) throw new ValidationError("Beneficiary ID is required");
    if (!payload.recordedById) throw new ValidationError("Recorded By ID is required");

    try {
      const insertData: any = {
        activity_type: payload.activityType,
        beneficiary_id: payload.beneficiaryId,
        engagement_type: payload.engagementType ?? "DIRECT_INTERACTION",
        notes: payload.notes ?? null,
        recorded_by_id: payload.recordedById,
      };

      if (payload.activityType === "FIELD_VISIT") {
        insertData.field_visit_id = payload.activityId;
      } else if (payload.activityType === "DAILY_ACTIVITY") {
        insertData.daily_activity_id = payload.activityId;
      } else if (payload.activityType === "TRAINING") {
        insertData.training_id = payload.activityId;
      }

      // Check duplicate linkage
      let checkQuery = (supabase as any)
        .from("activity_beneficiary_linkages")
        .select("id")
        .eq("beneficiary_id", payload.beneficiaryId);

      if (payload.activityType === "FIELD_VISIT") {
        checkQuery = checkQuery.eq("field_visit_id", payload.activityId);
      } else if (payload.activityType === "DAILY_ACTIVITY") {
        checkQuery = checkQuery.eq("daily_activity_id", payload.activityId);
      } else if (payload.activityType === "TRAINING") {
        checkQuery = checkQuery.eq("training_id", payload.activityId);
      }

      const { data: existing, error: checkError } = await checkQuery.maybeSingle();
      if (checkError) {
        throw new DatabaseError(`Error checking existing linkage: ${checkError.message}`);
      }
      if (existing) {
        throw new ValidationError("Beneficiary is already linked to this activity");
      }

      const { data, error } = await (supabase as any)
        .from("activity_beneficiary_linkages")
        .insert(insertData)
        .select()
        .single();

      if (error) {
        throw new DatabaseError(`Failed to link beneficiary to activity: ${error.message}`);
      }
      return data;
    } catch (err) {
      if (err instanceof ValidationError || err instanceof DatabaseError) throw err;
      throw new DatabaseError("Error linking beneficiary to activity", { original: err });
    }
  }

  /**
   * Fetches activity-to-beneficiary linkages
   */
  static async getActivityBeneficiaryLinkages(filters?: {
    activityType?: ActivityLinkageType;
    activityId?: string;
    beneficiaryId?: string;
  }): Promise<ActivityBeneficiaryLinkageRecord[]> {
    try {
      let query = (supabase as any)
        .from("activity_beneficiary_linkages")
        .select(`
          *,
          beneficiaries:beneficiary_id (
            beneficiary_code,
            full_name,
            category
          ),
          employees:recorded_by_id (
            first_name,
            last_name
          )
        `)
        .order("created_at", { ascending: false });

      if (filters?.activityType) {
        query = query.eq("activity_type", filters.activityType);
      }
      if (filters?.activityId) {
        if (filters.activityType === "FIELD_VISIT") {
          query = query.eq("field_visit_id", filters.activityId);
        } else if (filters.activityType === "DAILY_ACTIVITY") {
          query = query.eq("daily_activity_id", filters.activityId);
        } else if (filters.activityType === "TRAINING") {
          query = query.eq("training_id", filters.activityId);
        }
      }
      if (filters?.beneficiaryId) {
        query = query.eq("beneficiary_id", filters.beneficiaryId);
      }

      const { data, error } = await query;
      if (error) {
        throw new DatabaseError(`Failed to fetch activity linkages: ${error.message}`);
      }

      return (data || []).map((row: any) => ({
        ...row,
        beneficiary_code: row.beneficiaries?.beneficiary_code,
        beneficiary_name: row.beneficiaries?.full_name,
        category: row.beneficiaries?.category,
        recorder_name: row.employees
          ? `${row.employees.first_name || ""} ${row.employees.last_name || ""}`.trim()
          : undefined,
      }));
    } catch (err) {
      if (err instanceof DatabaseError) throw err;
      throw new DatabaseError("Error fetching activity linkages", { original: err });
    }
  }

  /**
   * Removes an activity-to-beneficiary linkage
   */
  static async removeActivityBeneficiaryLinkage(linkageId: string): Promise<void> {
    if (!linkageId) throw new ValidationError("Linkage ID is required");

    try {
      const { error } = await (supabase as any)
        .from("activity_beneficiary_linkages")
        .delete()
        .eq("id", linkageId);

      if (error) {
        throw new DatabaseError(`Failed to remove linkage: ${error.message}`);
      }
    } catch (err) {
      if (err instanceof DatabaseError) throw err;
      throw new DatabaseError("Error removing activity beneficiary linkage", { original: err });
    }
  }

  // ==========================================================================
  // 6. PROGRAMME LINKAGE REPORTING & ACCURATE AGGREGATIONS
  // ==========================================================================

  /**
   * Generates comprehensive Programme Linkage Summary Report
   */
  static async getProgrammeLinkageReport(projectId?: string): Promise<ProgrammeLinkageSummaryReport[]> {
    try {
      // 1. Fetch target projects
      let projectQuery = (supabase as any)
        .from("projects")
        .select("id, project_code, project_name");

      if (projectId) {
        projectQuery = projectQuery.eq("id", projectId);
      }
      const { data: projects, error: pError } = await projectQuery;
      if (pError) throw new DatabaseError(`Failed to fetch projects: ${pError.message}`);

      // 2. Compute metrics for each project
      const reports: ProgrammeLinkageSummaryReport[] = [];

      for (const p of projects || []) {
        // Staff count
        const { count: staffCount, error: staffErr } = await (supabase as any)
          .from("employee_project_mappings")
          .select("id", { count: "exact", head: true })
          .eq("project_id", p.id);
        if (staffErr) throw new DatabaseError(`Staff count error: ${staffErr.message}`);

        // Community institutions breakdown
        const { data: instRows, error: instErr } = await (supabase as any)
          .from("community_institutions")
          .select("institution_type, district_id")
          .eq("project_id", p.id);
        if (instErr) throw new DatabaseError(`Institution fetch error: ${instErr.message}`);

        const coveredDistricts = new Set<string>();
        const instCounts = {
          shg: 0,
          fpo: 0,
          vo: 0,
          farmer_club: 0,
          cluster: 0,
          total: (instRows || []).length,
        };

        for (const inst of instRows || []) {
          if (inst.district_id) coveredDistricts.add(inst.district_id);
          const type = (inst.institution_type || "").toUpperCase();
          if (type === "SHG") instCounts.shg++;
          else if (type === "FPO") instCounts.fpo++;
          else if (type === "VO") instCounts.vo++;
          else if (type === "FARMER_CLUB") instCounts.farmer_club++;
          else if (type === "CLUSTER") instCounts.cluster++;
        }

        // Beneficiaries breakdown
        const { data: benRows, error: benErr } = await (supabase as any)
          .from("beneficiaries")
          .select("id, category, district_id")
          .eq("project_id", p.id);
        if (benErr) throw new DatabaseError(`Beneficiaries fetch error: ${benErr.message}`);

        for (const ben of benRows || []) {
          if (ben.district_id) coveredDistricts.add(ben.district_id);
        }

        const categoryCounts: Record<BeneficiaryCategory, number> = {
          LIVELIHOODS: 0,
          AGRICULTURE: 0,
          LIVESTOCK: 0,
          WATERSHED: 0,
          WOMEN_EMPOWERMENT: 0,
          SKILL_DEVELOPMENT: 0,
        };

        for (const b of benRows || []) {
          const cat = b.category as BeneficiaryCategory;
          if (categoryCounts[cat] !== undefined) {
            categoryCounts[cat]++;
          }
        }

        // Activities linked to beneficiaries of this project
        const benIds = (benRows || []).map((b: any) => b.id);
        let fieldVisitsCount = 0;
        let dailyActivitiesCount = 0;
        let trainingsCount = 0;

        if (benIds.length > 0) {
          const { data: linkRows, error: linkErr } = await (supabase as any)
            .from("activity_beneficiary_linkages")
            .select("activity_type")
            .in("beneficiary_id", benIds);

          if (!linkErr && linkRows) {
            for (const l of linkRows) {
              if (l.activity_type === "FIELD_VISIT") fieldVisitsCount++;
              else if (l.activity_type === "DAILY_ACTIVITY") dailyActivitiesCount++;
              else if (l.activity_type === "TRAINING") trainingsCount++;
            }
          }
        }

        reports.push({
          project_id: p.id,
          project_code: p.project_code,
          project_name: p.project_name,
          total_assigned_staff: staffCount || 0,
          covered_districts_count: coveredDistricts.size,
          community_institutions_count: instCounts,
          total_beneficiaries_count: (benRows || []).length,
          beneficiaries_by_category: categoryCounts,
          total_activity_linkages_count: fieldVisitsCount + dailyActivitiesCount + trainingsCount,
          field_visits_count: fieldVisitsCount,
          daily_activities_count: dailyActivitiesCount,
          trainings_count: trainingsCount,
        });
      }

      return reports;
    } catch (err) {
      if (err instanceof DatabaseError) throw err;
      throw new DatabaseError("Error generating programme linkage report", { original: err });
    }
  }
}

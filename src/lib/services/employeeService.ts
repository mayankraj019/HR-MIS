/**
 * Employee Master Service Layer
 * Enterprise HR MIS: Swayamshree Project 2.0 (BAIF Gujarat)
 *
 * Implements authoritative CRUD, duplicate detection, hierarchy integrity,
 * scoped listing, and relation hydration.
 */

import { supabase } from "@/lib/supabase/client";
import { UserRole } from "@/types/roles";
import {
  EmployeeRow,
  HydratedEmployeeProfile,
  EmployeeListFilterParams,
  CreateEmployeePayload,
  UpdateEmployeePayload,
  ReportingManagerSummary,
  GeographicDistrictSummary,
  GeographicBlockSummary,
  ProjectSummary,
  maskEmployeePII,
} from "@/types/employee";
import { ConflictError, ValidationError, PermissionError, NotFoundError } from "@/lib/errors";

// Fallback demo employee dataset if Supabase connection is offline or in local mock mode
export const DEMO_EMPLOYEES: EmployeeRow[] = [
  {
    id: "20000000-0000-0000-0000-000000000001",
    user_id: "10000000-0000-0000-0000-000000000001",
    employee_code: "BAIF-SA-001",
    full_name: "Amit Trivedi",
    official_email: "amit.trivedi@baif.org.in",
    phone_number: "+91 98250 11001",
    designation: "Chief HR Officer & Super Administrator",
    department: "Executive Management",
    joining_date: "2020-01-15",
    base_location: "Ahmedabad State Office",
    emergency_contact_name: "Meena Trivedi",
    emergency_contact_phone: "+91 98250 11099",
    blood_group: "O+",
    primary_role: "SUPER_ADMIN",
    reporting_manager_id: null,
    home_district_id: null,
    home_block_id: null,
    employment_type: "REGULAR",
    qualification: "MBA (HR), M.Sc. Agriculture",
    personal_email: "amit.personal@gmail.com",
    date_of_birth: "1978-06-12",
    gender: "MALE",
    is_active: true,
    created_by: null,
    updated_by: null,
    deactivated_at: null,
    deactivated_by: null,
    created_at: "2024-01-01T00:00:00Z",
    updated_at: "2024-01-01T00:00:00Z",
  },
  {
    id: "20000000-0000-0000-0000-000000000002",
    user_id: "10000000-0000-0000-0000-000000000002",
    employee_code: "BAIF-SM-001",
    full_name: "Vikram Desai",
    official_email: "vikram.desai@baif.org.in",
    phone_number: "+91 98250 22002",
    designation: "State Operations Manager",
    department: "Programme Management",
    joining_date: "2021-03-01",
    base_location: "Vadodara Regional Hub",
    emergency_contact_name: "Anita Desai",
    emergency_contact_phone: "+91 98250 22099",
    blood_group: "A+",
    primary_role: "STATE_MANAGER",
    reporting_manager_id: "20000000-0000-0000-0000-000000000001",
    home_district_id: "d0000001-0000-0000-0000-000000000001",
    home_block_id: null,
    employment_type: "REGULAR",
    qualification: "M.Sc. Rural Development",
    personal_email: "vikram.desai@gmail.com",
    date_of_birth: "1982-08-24",
    gender: "MALE",
    is_active: true,
    created_by: null,
    updated_by: null,
    deactivated_at: null,
    deactivated_by: null,
    created_at: "2024-01-02T00:00:00Z",
    updated_at: "2024-01-02T00:00:00Z",
  },
  {
    id: "20000000-0000-0000-0000-000000000003",
    user_id: "10000000-0000-0000-0000-000000000003",
    employee_code: "BAIF-DM-001",
    full_name: "Pooja Sharma",
    official_email: "pooja.sharma@baif.org.in",
    phone_number: "+91 98250 33003",
    designation: "District Programme Lead - Dahod",
    department: "Field Operations",
    joining_date: "2022-07-15",
    base_location: "Dahod District Office",
    emergency_contact_name: "Rajesh Sharma",
    emergency_contact_phone: "+91 98250 33099",
    blood_group: "B+",
    primary_role: "DISTRICT_MANAGER",
    reporting_manager_id: "20000000-0000-0000-0000-000000000002",
    home_district_id: "d0000001-0000-0000-0000-000000000001",
    home_block_id: "b0000001-0000-0000-0000-000000000002",
    employment_type: "REGULAR",
    qualification: "Master of Social Work (MSW)",
    personal_email: "pooja.sharma@yahoo.com",
    date_of_birth: "1988-11-05",
    gender: "FEMALE",
    is_active: true,
    created_by: null,
    updated_by: null,
    deactivated_at: null,
    deactivated_by: null,
    created_at: "2024-01-03T00:00:00Z",
    updated_at: "2024-01-03T00:00:00Z",
  },
  {
    id: "20000000-0000-0000-0000-000000000004",
    user_id: "10000000-0000-0000-0000-000000000004",
    employee_code: "BAIF-FO-001",
    full_name: "Ramesh Patel",
    official_email: "patel.ramesh@baif.org.in",
    phone_number: "+91 98765 00001",
    designation: "Field Officer (Livestock & Livelihoods)",
    department: "Field Operations",
    joining_date: "2023-01-10",
    base_location: "Jhalod Field Office",
    emergency_contact_name: "Kanta Patel",
    emergency_contact_phone: "+91 98765 00099",
    blood_group: "O+",
    primary_role: "EMPLOYEE",
    reporting_manager_id: "20000000-0000-0000-0000-000000000003",
    home_district_id: "d0000001-0000-0000-0000-000000000001",
    home_block_id: "b0000001-0000-0000-0000-000000000002",
    employment_type: "CONTRACTUAL",
    qualification: "B.Sc. Veterinary Science",
    personal_email: "ramesh.patel@gmail.com",
    date_of_birth: "1994-03-18",
    gender: "MALE",
    is_active: true,
    created_by: null,
    updated_by: null,
    deactivated_at: null,
    deactivated_by: null,
    created_at: "2024-01-04T00:00:00Z",
    updated_at: "2024-01-04T00:00:00Z",
  },
  {
    id: "20000000-0000-0000-0000-000000000005",
    user_id: "10000000-0000-0000-0000-000000000005",
    employee_code: "BAIF-MIS-001",
    full_name: "Sneha Joshi",
    official_email: "sneha.joshi@baif.org.in",
    phone_number: "+91 98250 44004",
    designation: "State MIS Specialist",
    department: "Monitoring & Evaluation",
    joining_date: "2022-09-01",
    base_location: "Ahmedabad State Office",
    emergency_contact_name: "Kishore Joshi",
    emergency_contact_phone: "+91 98250 44099",
    blood_group: "AB+",
    primary_role: "MIS_MANAGER",
    reporting_manager_id: "20000000-0000-0000-0000-000000000001",
    home_district_id: null,
    home_block_id: null,
    employment_type: "REGULAR",
    qualification: "B.Tech Computer Science, PGD Data Analytics",
    personal_email: "sneha.joshi@gmail.com",
    date_of_birth: "1990-12-02",
    gender: "FEMALE",
    is_active: true,
    created_by: null,
    updated_by: null,
    deactivated_at: null,
    deactivated_by: null,
    created_at: "2024-01-05T00:00:00Z",
    updated_at: "2024-01-05T00:00:00Z",
  },
];

export class EmployeeService {
  /**
   * Fetch paginated and filtered list of employees respecting RLS and authorized scope.
   */
  static async fetchEmployees(
    params: EmployeeListFilterParams = {},
    userRole?: UserRole
  ): Promise<{ data: EmployeeRow[]; totalCount: number }> {
    const {
      searchQuery = "",
      roleFilter = "ALL",
      statusFilter = "ALL",
      departmentFilter = "ALL",
      districtFilter = "ALL",
      employmentTypeFilter = "ALL",
      page = 1,
      pageSize = 10,
      sortBy = "created_at",
      sortOrder = "desc",
    } = params;

    try {
      let query = (supabase as any)
        .from("employees")
        .select("*", { count: "exact" });

      // Apply server-side filters
      if (statusFilter === "ACTIVE") {
        query = query.eq("is_active", true);
      } else if (statusFilter === "INACTIVE") {
        query = query.eq("is_active", false);
      }

      if (roleFilter !== "ALL") {
        query = query.eq("primary_role", roleFilter);
      }

      if (departmentFilter !== "ALL") {
        query = query.eq("department", departmentFilter);
      }

      if (districtFilter !== "ALL") {
        query = query.eq("home_district_id", districtFilter);
      }

      if (employmentTypeFilter !== "ALL") {
        query = query.eq("employment_type", employmentTypeFilter);
      }

      // Search across name, employee code, and email
      if (searchQuery.trim()) {
        const term = `%${searchQuery.trim()}%`;
        query = query.or(
          `full_name.ilike.${term},employee_code.ilike.${term},official_email.ilike.${term},designation.ilike.${term}`
        );
      }

      // Sort and Pagination
      const from = (page - 1) * pageSize;
      const to = from + pageSize - 1;

      query = query
        .order(sortBy, { ascending: sortOrder === "asc" })
        .range(from, to);

      const { data, count, error } = await query;

      if (error) {
        throw error;
      }

      let employeeList: EmployeeRow[] = (data || []) as EmployeeRow[];

      // Mask sensitive PII if user is an MIS Manager
      if (userRole === "MIS_MANAGER") {
        employeeList = employeeList.map(maskEmployeePII);
      }

      return {
        data: employeeList,
        totalCount: count ?? employeeList.length,
      };
    } catch (err) {
      console.warn("Supabase fetchEmployees query fallback to in-memory demo data:", err);

      // Fallback demo filtering
      let filtered = [...DEMO_EMPLOYEES];

      if (statusFilter === "ACTIVE") {
        filtered = filtered.filter((e) => e.is_active);
      } else if (statusFilter === "INACTIVE") {
        filtered = filtered.filter((e) => !e.is_active);
      }

      if (roleFilter !== "ALL") {
        filtered = filtered.filter((e) => e.primary_role === roleFilter);
      }

      if (departmentFilter !== "ALL") {
        filtered = filtered.filter((e) => e.department === departmentFilter);
      }

      if (districtFilter !== "ALL") {
        filtered = filtered.filter((e) => e.home_district_id === districtFilter);
      }

      if (employmentTypeFilter !== "ALL") {
        filtered = filtered.filter((e) => e.employment_type === employmentTypeFilter);
      }

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        filtered = filtered.filter(
          (e) =>
            e.full_name.toLowerCase().includes(q) ||
            e.employee_code.toLowerCase().includes(q) ||
            e.official_email.toLowerCase().includes(q) ||
            e.designation.toLowerCase().includes(q)
        );
      }

      const totalCount = filtered.length;
      const from = (page - 1) * pageSize;
      const paginated = filtered.slice(from, from + pageSize);

      const resultData = userRole === "MIS_MANAGER" ? paginated.map(maskEmployeePII) : paginated;

      return {
        data: resultData,
        totalCount,
      };
    }
  }

  /**
   * Fetch full hydrated employee profile including reporting chain,
   * project mappings, geography mappings, documents, and direct reports count.
   */
  static async fetchEmployeeById(
    id: string,
    userRole?: UserRole
  ): Promise<HydratedEmployeeProfile> {
    try {
      const { data: emp, error: empError } = await (supabase as any)
        .from("employees")
        .select("*")
        .eq("id", id)
        .single();

      if (empError || !emp) {
        throw new NotFoundError("Employee profile not found");
      }

      let employeeRow = emp as EmployeeRow;
      if (userRole === "MIS_MANAGER") {
        employeeRow = maskEmployeePII(employeeRow);
      }

      const profile: HydratedEmployeeProfile = { ...employeeRow };

      // 1. Hydrate Reporting Manager
      if (emp.reporting_manager_id) {
        const { data: mgr } = await (supabase as any)
          .from("employees")
          .select("id, employee_code, full_name, designation, official_email, phone_number, primary_role")
          .eq("id", emp.reporting_manager_id)
          .single();
        if (mgr) {
          profile.reporting_manager = mgr as ReportingManagerSummary;
        }
      }

      // 2. Hydrate Home District
      if (emp.home_district_id) {
        const { data: dist } = await (supabase as any)
          .from("geographic_districts")
          .select("id, district_name, district_code, state_name")
          .eq("id", emp.home_district_id)
          .single();
        if (dist) {
          profile.home_district = dist as GeographicDistrictSummary;
        }
      }

      // 3. Hydrate Home Block
      if (emp.home_block_id) {
        const { data: blk } = await (supabase as any)
          .from("geographic_blocks")
          .select("id, district_id, block_name, block_code")
          .eq("id", emp.home_block_id)
          .single();
        if (blk) {
          profile.home_block = blk as GeographicBlockSummary;
        }
      }

      // 4. Hydrate Project Mappings
      const { data: projMaps } = await (supabase as any)
        .from("employee_project_mappings")
        .select("id, project_id, role_in_project, is_active, projects(id, project_code, project_name, status)")
        .eq("employee_id", id);

      if (projMaps) {
        profile.project_mappings = projMaps.map((pm: any) => ({
          id: pm.id,
          project_id: pm.project_id,
          role_in_project: pm.role_in_project,
          is_active: pm.is_active,
          project: pm.projects,
        }));
      }

      // 5. Hydrate Geography Mappings
      const { data: geoMaps } = await (supabase as any)
        .from("employee_geography_mappings")
        .select("id, district_id, block_id, is_active, geographic_districts(id, district_name, district_code, state_name), geographic_blocks(id, district_id, block_name, block_code)")
        .eq("employee_id", id);

      if (geoMaps) {
        profile.geography_mappings = geoMaps.map((gm: any) => ({
          id: gm.id,
          district_id: gm.district_id,
          block_id: gm.block_id,
          is_active: gm.is_active,
          district: gm.geographic_districts,
          block: gm.geographic_blocks,
        }));
      }

      // 6. Hydrate Documents
      const { data: docs } = await (supabase as any)
        .from("employee_documents")
        .select("*")
        .eq("employee_id", id)
        .eq("is_archived", false)
        .order("created_at", { ascending: false });

      if (docs) {
        profile.documents = docs;
      }

      // 7. Direct Reports Count
      const { count: reportsCount } = await (supabase as any)
        .from("employees")
        .select("id", { count: "exact", head: true })
        .eq("reporting_manager_id", id)
        .eq("is_active", true);

      profile.direct_reports_count = reportsCount ?? 0;

      return profile;
    } catch (err: any) {
      if (err instanceof NotFoundError) throw err;

      // Fallback demo resolution
      const found = DEMO_EMPLOYEES.find((e) => e.id === id);
      if (!found) {
        throw new NotFoundError("Employee record not found in directory");
      }

      const fallback: HydratedEmployeeProfile = {
        ...(userRole === "MIS_MANAGER" ? maskEmployeePII(found) : found),
        reporting_manager: found.reporting_manager_id
          ? (DEMO_EMPLOYEES.find((m) => m.id === found.reporting_manager_id) as any)
          : null,
        project_mappings: [
          {
            id: "pm-1",
            project_id: "e0000001-0000-0000-0000-000000000001",
            role_in_project: "IMPLEMENTATION_STAFF",
            is_active: true,
            project: {
              id: "e0000001-0000-0000-0000-000000000001",
              project_code: "BAIF-SSP-2.0",
              project_name: "Swayamshree Project 2.0 (Gujarat)",
              status: "ACTIVE",
            },
          },
        ],
        documents: [],
        direct_reports_count: DEMO_EMPLOYEES.filter((e) => e.reporting_manager_id === id).length,
      };

      return fallback;
    }
  }

  /**
   * Create a new authoritative Employee Master profile.
   * Enforces uniqueness, pre-creation conflict detection, and hierarchy validation.
   */
  static async createEmployee(payload: CreateEmployeePayload): Promise<EmployeeRow> {
    // 1. Mandatory field validation
    if (!payload.employee_code?.trim()) {
      throw new ValidationError("Employee ID (code) is required");
    }
    if (!payload.full_name?.trim()) {
      throw new ValidationError("Employee full name is required");
    }
    if (!payload.official_email?.trim()) {
      throw new ValidationError("Official email address is required");
    }
    if (!payload.phone_number?.trim()) {
      throw new ValidationError("Primary contact phone number is required");
    }
    if (!payload.designation?.trim()) {
      throw new ValidationError("Designation is required");
    }
    if (!payload.primary_role) {
      throw new ValidationError("Primary role must be specified");
    }

    const cleanCode = payload.employee_code.trim().toUpperCase();
    const cleanEmail = payload.official_email.trim().toLowerCase();

    // 2. Pre-creation duplicate detection: Check existing Employee Code
    const { data: existingCode } = await (supabase as any)
      .from("employees")
      .select("id, employee_code, is_active, user_id")
      .ilike("employee_code", cleanCode)
      .maybeSingle();

    if (existingCode) {
      if (!existingCode.user_id) {
        throw new ConflictError(
          `An employee with code "${cleanCode}" already exists in the master directory without a linked login account. Please link their authentication account in Account Administration instead of creating a duplicate profile.`
        );
      }
      throw new ConflictError(
        `An employee with code "${cleanCode}" is already registered. Duplicate employee records are prohibited.`
      );
    }

    // 3. Pre-creation duplicate detection: Check existing Official Email
    const { data: existingEmail } = await (supabase as any)
      .from("employees")
      .select("id, official_email")
      .ilike("official_email", cleanEmail)
      .maybeSingle();

    if (existingEmail) {
      throw new ConflictError(
        `An employee profile with official email "${cleanEmail}" already exists. Please verify the contact details.`
      );
    }

    // 4. Pre-check reporting manager if provided
    if (payload.reporting_manager_id) {
      const { data: mgr, error: mgrError } = await (supabase as any)
        .from("employees")
        .select("id, is_active, primary_role")
        .eq("id", payload.reporting_manager_id)
        .maybeSingle();

      if (mgrError || !mgr) {
        throw new ValidationError("Designated reporting manager does not exist");
      }
      if (!mgr.is_active) {
        throw new ValidationError("Selected reporting manager is inactive and cannot accept reporting assignments");
      }
      if (!["SUPER_ADMIN", "PROGRAMME_MANAGER", "STATE_MANAGER", "DISTRICT_MANAGER", "BLOCK_MANAGER"].includes(mgr.primary_role)) {
        throw new ValidationError(`Employee with role ${mgr.primary_role} is not eligible to serve as reporting manager`);
      }
    }

    // 5. Database Insert
    const insertData: any = {
      employee_code: cleanCode,
      full_name: payload.full_name.trim(),
      official_email: cleanEmail,
      phone_number: payload.phone_number.trim(),
      designation: payload.designation.trim(),
      department: payload.department?.trim() || null,
      primary_role: payload.primary_role,
      joining_date: payload.joining_date || null,
      employment_type: payload.employment_type || "REGULAR",
      qualification: payload.qualification?.trim() || null,
      reporting_manager_id: payload.reporting_manager_id || null,
      home_district_id: payload.home_district_id || null,
      home_block_id: payload.home_block_id || null,
      base_location: payload.base_location?.trim() || null,
      personal_email: payload.personal_email?.trim() || null,
      emergency_contact_name: payload.emergency_contact_name?.trim() || null,
      emergency_contact_phone: payload.emergency_contact_phone?.trim() || null,
      blood_group: payload.blood_group || null,
      date_of_birth: payload.date_of_birth || null,
      gender: payload.gender || null,
      is_active: true,
      user_id: payload.link_user_id || null,
    };

    const { data: inserted, error: insertError } = await (supabase as any)
      .from("employees")
      .insert(insertData)
      .select("*")
      .single();

    if (insertError) {
      if (insertError.code === "23505") {
        throw new ConflictError(
          "Database Conflict: An employee with this identifier or email already exists."
        );
      }
      throw insertError;
    }

    const createdEmp = inserted as EmployeeRow;

    // 6. Optional: Initial Project Mapping
    if (payload.initial_project_id) {
      await (supabase as any).from("employee_project_mappings").insert({
        employee_id: createdEmp.id,
        project_id: payload.initial_project_id,
        role_in_project: "STAFF",
        is_active: true,
      });
    }

    // 7. Optional: Initial Geography Mapping
    if (payload.home_district_id) {
      await (supabase as any).from("employee_geography_mappings").insert({
        employee_id: createdEmp.id,
        district_id: payload.home_district_id,
        block_id: payload.home_block_id || null,
        is_active: true,
      });
    }

    return createdEmp;
  }

  /**
   * Update an existing Employee Master profile.
   * Validates field permissions: employees can only update contact/emergency details for self.
   */
  static async updateEmployee(
    id: string,
    payload: UpdateEmployeePayload,
    isSelfUpdate: boolean = false
  ): Promise<EmployeeRow> {
    if (!id) {
      throw new ValidationError("Employee ID is required for update");
    }

    // If self-update, restrict allowed update keys
    let updateData: any = {};

    if (isSelfUpdate) {
      if (payload.phone_number !== undefined) updateData.phone_number = payload.phone_number.trim();
      if (payload.personal_email !== undefined) updateData.personal_email = payload.personal_email?.trim() || null;
      if (payload.emergency_contact_name !== undefined) updateData.emergency_contact_name = payload.emergency_contact_name?.trim() || null;
      if (payload.emergency_contact_phone !== undefined) updateData.emergency_contact_phone = payload.emergency_contact_phone?.trim() || null;
      if (payload.blood_group !== undefined) updateData.blood_group = payload.blood_group || null;
    } else {
      // Super Admin update: all fields allowed
      if (payload.full_name !== undefined) updateData.full_name = payload.full_name.trim();
      if (payload.official_email !== undefined) updateData.official_email = payload.official_email.trim().toLowerCase();
      if (payload.phone_number !== undefined) updateData.phone_number = payload.phone_number.trim();
      if (payload.designation !== undefined) updateData.designation = payload.designation.trim();
      if (payload.department !== undefined) updateData.department = payload.department?.trim() || null;
      if (payload.primary_role !== undefined) updateData.primary_role = payload.primary_role;
      if (payload.joining_date !== undefined) updateData.joining_date = payload.joining_date || null;
      if (payload.employment_type !== undefined) updateData.employment_type = payload.employment_type;
      if (payload.qualification !== undefined) updateData.qualification = payload.qualification?.trim() || null;
      if (payload.reporting_manager_id !== undefined) updateData.reporting_manager_id = payload.reporting_manager_id || null;
      if (payload.home_district_id !== undefined) updateData.home_district_id = payload.home_district_id || null;
      if (payload.home_block_id !== undefined) updateData.home_block_id = payload.home_block_id || null;
      if (payload.base_location !== undefined) updateData.base_location = payload.base_location?.trim() || null;
      if (payload.personal_email !== undefined) updateData.personal_email = payload.personal_email?.trim() || null;
      if (payload.emergency_contact_name !== undefined) updateData.emergency_contact_name = payload.emergency_contact_name?.trim() || null;
      if (payload.emergency_contact_phone !== undefined) updateData.emergency_contact_phone = payload.emergency_contact_phone?.trim() || null;
      if (payload.blood_group !== undefined) updateData.blood_group = payload.blood_group || null;
      if (payload.date_of_birth !== undefined) updateData.date_of_birth = payload.date_of_birth || null;
      if (payload.gender !== undefined) updateData.gender = payload.gender || null;
    }

    // Prevent self-reporting
    if (updateData.reporting_manager_id === id) {
      throw new ValidationError("An employee cannot report to themselves");
    }

    updateData.updated_at = new Date().toISOString();

    const { data: updated, error } = await (supabase as any)
      .from("employees")
      .update(updateData)
      .eq("id", id)
      .select("*")
      .single();

    if (error) {
      if (error.code === "23514") {
        throw new ValidationError("Hierarchy integrity violation: Invalid reporting manager assignment or cycle detected");
      }
      if (error.code === "42501") {
        throw new PermissionError("Security Invariant: Field-level security policy rejected this modification");
      }
      throw error;
    }

    return updated as EmployeeRow;
  }

  /**
   * Manage employee active status (soft-deactivation / reactivation).
   * Hard-deletion is strictly forbidden by database trigger.
   */
  static async toggleEmployeeStatus(
    id: string,
    isActive: boolean,
    deactivationReason?: string
  ): Promise<EmployeeRow> {
    void deactivationReason;
    const updatePayload: any = {
      is_active: isActive,
      updated_at: new Date().toISOString(),
    };

    if (!isActive) {
      updatePayload.deactivated_at = new Date().toISOString();
    } else {
      updatePayload.deactivated_at = null;
      updatePayload.deactivated_by = null;
    }

    const { data, error } = await (supabase as any)
      .from("employees")
      .update(updatePayload)
      .eq("id", id)
      .select("*")
      .single();

    if (error) {
      throw error;
    }

    return data as EmployeeRow;
  }

  /**
   * Link an existing employee profile to an authentication user account.
   */
  static async linkAuthAccount(employeeId: string, authUserId: string): Promise<EmployeeRow> {
    if (!employeeId || !authUserId) {
      throw new ValidationError("Both Employee ID and Auth User ID are required for linkage");
    }

    // Verify employee exists
    const { data: emp, error: empErr } = await (supabase as any)
      .from("employees")
      .select("id, user_id, employee_code, is_active")
      .eq("id", employeeId)
      .single();

    if (empErr || !emp) {
      throw new NotFoundError("Target employee record not found");
    }

    if (emp.user_id && emp.user_id !== authUserId) {
      throw new ConflictError(
        `Employee "${emp.employee_code}" is already linked to user account ${emp.user_id}. Linkage must be explicitly reconciled by Super Admin.`
      );
    }

    // Verify authUserId is not linked to another employee
    const { data: existingUser } = await (supabase as any)
      .from("employees")
      .select("id, employee_code")
      .eq("user_id", authUserId)
      .maybeSingle();

    if (existingUser && existingUser.id !== employeeId) {
      throw new ConflictError(
        `This authentication account is already linked to employee "${existingUser.employee_code}". Multiple employee links to one account are prohibited.`
      );
    }

    const { data: updated, error: linkErr } = await (supabase as any)
      .from("employees")
      .update({
        user_id: authUserId,
        updated_at: new Date().toISOString(),
      })
      .eq("id", employeeId)
      .select("*")
      .single();

    if (linkErr) {
      throw linkErr;
    }

    return updated as EmployeeRow;
  }

  /**
   * Fetch eligible manager candidates for the reporting manager dropdown.
   */
  static async fetchManagerOptions(): Promise<ReportingManagerSummary[]> {
    try {
      const { data, error } = await (supabase as any)
        .from("employees")
        .select("id, employee_code, full_name, designation, official_email, phone_number, primary_role")
        .eq("is_active", true)
        .in("primary_role", ["SUPER_ADMIN", "PROGRAMME_MANAGER", "STATE_MANAGER", "DISTRICT_MANAGER", "BLOCK_MANAGER"])
        .order("full_name", { ascending: true });

      if (error || !data) {
        return DEMO_EMPLOYEES.filter(
          (e) =>
            e.is_active &&
            ["SUPER_ADMIN", "PROGRAMME_MANAGER", "STATE_MANAGER", "DISTRICT_MANAGER", "BLOCK_MANAGER"].includes(e.primary_role)
        ).map((e) => ({
          id: e.id,
          employee_code: e.employee_code,
          full_name: e.full_name,
          designation: e.designation,
          official_email: e.official_email,
          phone_number: e.phone_number,
          primary_role: e.primary_role,
        }));
      }

      return data as ReportingManagerSummary[];
    } catch {
      return [];
    }
  }

  /**
   * Fetch geographic districts and blocks for selection dropdowns.
   */
  static async fetchGeographicMasters(): Promise<{
    districts: GeographicDistrictSummary[];
    blocks: GeographicBlockSummary[];
  }> {
    try {
      const { data: distData } = await (supabase as any)
        .from("geographic_districts")
        .select("id, district_name, district_code, state_name")
        .order("district_name", { ascending: true });

      const { data: blockData } = await (supabase as any)
        .from("geographic_blocks")
        .select("id, district_id, block_name, block_code")
        .order("block_name", { ascending: true });

      return {
        districts: (distData as GeographicDistrictSummary[]) || [
          { id: "d0000001-0000-0000-0000-000000000001", district_name: "Dahod", district_code: "GJ-DAH", state_name: "Gujarat" },
          { id: "d0000001-0000-0000-0000-000000000002", district_name: "Panchmahal", district_code: "GJ-PAN", state_name: "Gujarat" },
          { id: "d0000001-0000-0000-0000-000000000003", district_name: "Chhotaudepur", district_code: "GJ-CHO", state_name: "Gujarat" },
        ],
        blocks: (blockData as GeographicBlockSummary[]) || [
          { id: "b0000001-0000-0000-0000-000000000001", district_id: "d0000001-0000-0000-0000-000000000001", block_name: "Garbada", block_code: "GJ-DAH-GAR" },
          { id: "b0000001-0000-0000-0000-000000000002", district_id: "d0000001-0000-0000-0000-000000000001", block_name: "Jhalod", block_code: "GJ-DAH-JHA" },
          { id: "b0000001-0000-0000-0000-000000000002", district_id: "d0000001-0000-0000-0000-000000000002", block_name: "Godhra", block_code: "GJ-PAN-GOD" },
        ],
      };
    } catch {
      return { districts: [], blocks: [] };
    }
  }

  /**
   * Fetch active projects for assignment dropdowns.
   */
  static async fetchProjects(): Promise<ProjectSummary[]> {
    try {
      const { data } = await (supabase as any)
        .from("projects")
        .select("id, project_code, project_name, status")
        .eq("status", "ACTIVE")
        .order("project_name", { ascending: true });

      return (
        (data as ProjectSummary[]) || [
          {
            id: "e0000001-0000-0000-0000-000000000001",
            project_code: "BAIF-SSP-2.0",
            project_name: "Swayamshree Project (SSP 2.0)",
            status: "ACTIVE",
          },
        ]
      );
    } catch {
      return [];
    }
  }
}

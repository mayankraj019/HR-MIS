"use client";

import React, { useState, useEffect } from "react";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { UserRole } from "@/types/roles";
import { EmploymentType, Gender } from "@/types/database";
import { CreateEmployeePayload, ReportingManagerSummary, GeographicDistrictSummary, GeographicBlockSummary, ProjectSummary } from "@/types/employee";
import { EmployeeService } from "@/lib/services/employeeService";
import { AlertCircle, UserPlus, Info } from "lucide-react";

interface CreateEmployeeModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export function CreateEmployeeModal({ isOpen, onClose, onSuccess }: CreateEmployeeModalProps) {
  // Form State
  const [employeeCode, setEmployeeCode] = useState("");
  const [fullName, setFullName] = useState("");
  const [officialEmail, setOfficialEmail] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [designation, setDesignation] = useState("");
  const [department, setDepartment] = useState("Field Operations");
  const [primaryRole, setPrimaryRole] = useState<UserRole>("EMPLOYEE");
  const [joiningDate, setJoiningDate] = useState(new Date().toISOString().split("T")[0]);
  const [employmentType, setEmploymentType] = useState<EmploymentType>("REGULAR");
  const [qualification, setQualification] = useState("");
  const [reportingManagerId, setReportingManagerId] = useState<string>("");
  const [homeDistrictId, setHomeDistrictId] = useState<string>("");
  const [homeBlockId, setHomeBlockId] = useState<string>("");
  const [baseLocation, setBaseLocation] = useState("");
  const [personalEmail, setPersonalEmail] = useState("");
  const [emergencyContactName, setEmergencyContactName] = useState("");
  const [emergencyContactPhone, setEmergencyContactPhone] = useState("");
  const [bloodGroup, setBloodGroup] = useState("");
  const [dateOfBirth, setDateOfBirth] = useState("");
  const [gender, setGender] = useState<Gender | "">("");
  const [initialProjectId, setInitialProjectId] = useState<string>("");

  // Masters
  const [managers, setManagers] = useState<ReportingManagerSummary[]>([]);
  const [districts, setDistricts] = useState<GeographicDistrictSummary[]>([]);
  const [blocks, setBlocks] = useState<GeographicBlockSummary[]>([]);
  const [projects, setProjects] = useState<ProjectSummary[]>([]);

  // Feedback & Loading
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Active section tab
  const [activeTab, setActiveTab] = useState<"official" | "employment" | "contact">("official");

  useEffect(() => {
    if (isOpen) {
      // Load dropdown masters
      Promise.all([
        EmployeeService.fetchManagerOptions(),
        EmployeeService.fetchGeographicMasters(),
        EmployeeService.fetchProjects(),
      ]).then(([mgrs, geo, projs]) => {
        setManagers(mgrs);
        setDistricts(geo.districts);
        setBlocks(geo.blocks);
        setProjects(projs);
        if (projs.length > 0) {
          setInitialProjectId((prev) => prev || projs[0].id);
        }
      });
      setErrorMsg(null);
    }
  }, [isOpen]);

  const filteredBlocks = blocks.filter((b) => !homeDistrictId || b.district_id === homeDistrictId);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    // Validation
    if (!employeeCode.trim()) {
      setErrorMsg("Employee ID (code) is mandatory.");
      setActiveTab("official");
      return;
    }
    if (!fullName.trim()) {
      setErrorMsg("Full Name is mandatory.");
      setActiveTab("official");
      return;
    }
    if (!officialEmail.trim()) {
      setErrorMsg("Official Email address is mandatory.");
      setActiveTab("official");
      return;
    }
    if (!phoneNumber.trim()) {
      setErrorMsg("Contact Phone number is mandatory.");
      setActiveTab("contact");
      return;
    }
    if (!designation.trim()) {
      setErrorMsg("Designation is mandatory.");
      setActiveTab("official");
      return;
    }

    try {
      setSubmitting(true);
      const payload: CreateEmployeePayload = {
        employee_code: employeeCode.trim().toUpperCase(),
        full_name: fullName.trim(),
        official_email: officialEmail.trim().toLowerCase(),
        phone_number: phoneNumber.trim(),
        designation: designation.trim(),
        department: department.trim() || null,
        primary_role: primaryRole,
        joining_date: joiningDate || null,
        employment_type: employmentType,
        qualification: qualification.trim() || null,
        reporting_manager_id: reportingManagerId || null,
        home_district_id: homeDistrictId || null,
        home_block_id: homeBlockId || null,
        base_location: baseLocation.trim() || null,
        personal_email: personalEmail.trim() || null,
        emergency_contact_name: emergencyContactName.trim() || null,
        emergency_contact_phone: emergencyContactPhone.trim() || null,
        blood_group: bloodGroup || null,
        date_of_birth: dateOfBirth || null,
        gender: (gender as Gender) || null,
        initial_project_id: initialProjectId || null,
      };

      await EmployeeService.createEmployee(payload);
      onSuccess();
      onClose();
    } catch (err: any) {
      setErrorMsg(err.message || "Failed to create employee profile.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Create Authoritative Employee Master Profile"
      description="Register an official employee in the master organizational directory. Enforces identifier uniqueness and hierarchy rules."
      maxWidth="xl"
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button onClick={handleSubmit} isLoading={submitting}>
            <UserPlus className="w-4 h-4 mr-2" />
            Create Employee Record
          </Button>
        </>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4 text-left">
        {/* Error notification banner */}
        {errorMsg && (
          <div className="p-3 bg-red-50 border border-red-200 rounded-lg flex items-start gap-2 text-xs text-red-800">
            <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
            <div className="flex-1 font-medium">{errorMsg}</div>
          </div>
        )}

        {/* Section Navigation Tabs */}
        <div className="flex items-center gap-1 border-b border-[#E2E8F0] pb-2 text-xs font-semibold">
          <button
            type="button"
            onClick={() => setActiveTab("official")}
            className={`px-3 py-1.5 rounded-md transition-colors ${
              activeTab === "official"
                ? "bg-[#122F53] text-white"
                : "text-[#64748B] hover:text-[#122F53] hover:bg-[#F1F5F9]"
            }`}
          >
            1. Official Identity & Role
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("employment")}
            className={`px-3 py-1.5 rounded-md transition-colors ${
              activeTab === "employment"
                ? "bg-[#122F53] text-white"
                : "text-[#64748B] hover:text-[#122F53] hover:bg-[#F1F5F9]"
            }`}
          >
            2. Employment & Location
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("contact")}
            className={`px-3 py-1.5 rounded-md transition-colors ${
              activeTab === "contact"
                ? "bg-[#122F53] text-white"
                : "text-[#64748B] hover:text-[#122F53] hover:bg-[#F1F5F9]"
            }`}
          >
            3. Hierarchy & Contacts
          </button>
        </div>

        {/* Tab 1: Official Identity & Role */}
        {activeTab === "official" && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 animate-in fade-in duration-100">
            <div>
              <label className="block text-xs font-semibold text-[#122F53] mb-1">
                Employee ID / Code <span className="text-red-500">*</span>
              </label>
              <Input
                placeholder="e.g. BAIF-FO-101"
                value={employeeCode}
                onChange={(e) => setEmployeeCode(e.target.value.toUpperCase())}
                required
              />
              <p className="text-[11px] text-[#64748B] mt-1">Must be unique across the organization.</p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#122F53] mb-1">
                Full Name <span className="text-red-500">*</span>
              </label>
              <Input
                placeholder="e.g. Rajesh Kumar Solanki"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#122F53] mb-1">
                Official Email <span className="text-red-500">*</span>
              </label>
              <Input
                type="email"
                placeholder="e.g. r.solanki@baif.org.in"
                value={officialEmail}
                onChange={(e) => setOfficialEmail(e.target.value)}
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#122F53] mb-1">
                Primary Application Role <span className="text-red-500">*</span>
              </label>
              <Select
                value={primaryRole}
                onChange={(e) => setPrimaryRole(e.target.value as UserRole)}
              >
                <option value="EMPLOYEE">EMPLOYEE (Field / Operational Staff)</option>
                <option value="BLOCK_MANAGER">BLOCK_MANAGER (Block Level Lead)</option>
                <option value="DISTRICT_MANAGER">DISTRICT_MANAGER (District Programme Lead)</option>
                <option value="PROGRAMME_MANAGER">PROGRAMME_MANAGER (Project Director)</option>
                <option value="STATE_MANAGER">STATE_MANAGER (State Operations Head)</option>
                <option value="MIS_MANAGER">MIS_MANAGER (Analytical & M&E Specialist)</option>
                <option value="SUPER_ADMIN">SUPER_ADMIN (Central HR Administrator)</option>
              </Select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#122F53] mb-1">
                Official Designation <span className="text-red-500">*</span>
              </label>
              <Input
                placeholder="e.g. Field Officer - Livestock"
                value={designation}
                onChange={(e) => setDesignation(e.target.value)}
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#122F53] mb-1">
                Department
              </label>
              <Select
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
              >
                <option value="Field Operations">Field Operations</option>
                <option value="Programme Management">Programme Management</option>
                <option value="Natural Resource Management">Natural Resource Management (NRM)</option>
                <option value="Livestock & Dairy">Livestock & Dairy Development</option>
                <option value="Monitoring & Evaluation">Monitoring & Evaluation (MIS)</option>
                <option value="Finance & Accounts">Finance & Accounts</option>
                <option value="Human Resources">Human Resources & Administration</option>
              </Select>
            </div>
          </div>
        )}

        {/* Tab 2: Employment & Location */}
        {activeTab === "employment" && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 animate-in fade-in duration-100">
            <div>
              <label className="block text-xs font-semibold text-[#122F53] mb-1">
                Joining Date
              </label>
              <Input
                type="date"
                value={joiningDate}
                onChange={(e) => setJoiningDate(e.target.value)}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#122F53] mb-1">
                Employment Type
              </label>
              <Select
                value={employmentType}
                onChange={(e) => setEmploymentType(e.target.value as EmploymentType)}
              >
                <option value="REGULAR">Regular (Permanent)</option>
                <option value="CONTRACTUAL">Contractual</option>
                <option value="CONSULTANT">Consultant</option>
                <option value="INTERN">Intern / Trainee</option>
                <option value="PROBATIONARY">Probationary</option>
              </Select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#122F53] mb-1">
                Highest Educational Qualification
              </label>
              <Input
                placeholder="e.g. B.Sc. Agriculture, MSW"
                value={qualification}
                onChange={(e) => setQualification(e.target.value)}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#122F53] mb-1">
                Primary Project / Programme
              </label>
              <Select
                value={initialProjectId}
                onChange={(e) => setInitialProjectId(e.target.value)}
              >
                <option value="">-- Select Project --</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.project_name} ({p.project_code})
                  </option>
                ))}
              </Select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#122F53] mb-1">
                Home District (Gujarat)
              </label>
              <Select
                value={homeDistrictId}
                onChange={(e) => {
                  setHomeDistrictId(e.target.value);
                  setHomeBlockId("");
                }}
              >
                <option value="">-- Select District --</option>
                {districts.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.district_name} ({d.district_code})
                  </option>
                ))}
              </Select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#122F53] mb-1">
                Home Block / Taluka
              </label>
              <Select
                value={homeBlockId}
                onChange={(e) => setHomeBlockId(e.target.value)}
                disabled={!homeDistrictId}
              >
                <option value="">-- Select Block --</option>
                {filteredBlocks.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.block_name}
                  </option>
                ))}
              </Select>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-[#122F53] mb-1">
                Base Office / Cluster Location
              </label>
              <Input
                placeholder="e.g. Limkheda Field Office, Dahod"
                value={baseLocation}
                onChange={(e) => setBaseLocation(e.target.value)}
              />
            </div>
          </div>
        )}

        {/* Tab 3: Hierarchy & Contacts */}
        {activeTab === "contact" && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 animate-in fade-in duration-100">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-[#122F53] mb-1">
                Reporting Manager
              </label>
              <Select
                value={reportingManagerId}
                onChange={(e) => setReportingManagerId(e.target.value)}
              >
                <option value="">-- No Direct Reporting Manager --</option>
                {managers.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.full_name} ({m.employee_code}) - {m.designation} [{m.primary_role}]
                  </option>
                ))}
              </Select>
              <p className="text-[11px] text-[#64748B] mt-1">
                Manager must hold a recognized managerial role. Self-reporting and circular assignments are blocked.
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#122F53] mb-1">
                Official Contact Phone <span className="text-red-500">*</span>
              </label>
              <Input
                type="tel"
                placeholder="+91 98765 00000"
                value={phoneNumber}
                onChange={(e) => setPhoneNumber(e.target.value)}
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#122F53] mb-1">
                Personal Email Address
              </label>
              <Input
                type="email"
                placeholder="e.g. personal@gmail.com"
                value={personalEmail}
                onChange={(e) => setPersonalEmail(e.target.value)}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#122F53] mb-1">
                Emergency Contact Name
              </label>
              <Input
                placeholder="e.g. Spouse / Parent Name"
                value={emergencyContactName}
                onChange={(e) => setEmergencyContactName(e.target.value)}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#122F53] mb-1">
                Emergency Contact Phone
              </label>
              <Input
                type="tel"
                placeholder="+91 98765 11111"
                value={emergencyContactPhone}
                onChange={(e) => setEmergencyContactPhone(e.target.value)}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#122F53] mb-1">
                Blood Group
              </label>
              <Select
                value={bloodGroup}
                onChange={(e) => setBloodGroup(e.target.value)}
              >
                <option value="">-- Select Blood Group --</option>
                <option value="A+">A+</option>
                <option value="A-">A-</option>
                <option value="B+">B+</option>
                <option value="B-">B-</option>
                <option value="AB+">AB+</option>
                <option value="AB-">AB-</option>
                <option value="O+">O+</option>
                <option value="O-">O-</option>
              </Select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#122F53] mb-1">
                Gender
              </label>
              <Select
                value={gender}
                onChange={(e) => setGender(e.target.value as Gender)}
              >
                <option value="">-- Select Gender --</option>
                <option value="MALE">Male</option>
                <option value="FEMALE">Female</option>
                <option value="OTHER">Other</option>
                <option value="PREFER_NOT_TO_SAY">Prefer not to say</option>
              </Select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#122F53] mb-1">
                Date of Birth
              </label>
              <Input
                type="date"
                value={dateOfBirth}
                onChange={(e) => setDateOfBirth(e.target.value)}
              />
            </div>
          </div>
        )}

        <div className="pt-2 flex items-center justify-between text-xs text-[#64748B]">
          <span className="flex items-center gap-1.5">
            <Info className="w-3.5 h-3.5 text-[#122F53]" />
            Creating an employee does not grant login access until an auth account is linked.
          </span>
        </div>
      </form>
    </Modal>
  );
}

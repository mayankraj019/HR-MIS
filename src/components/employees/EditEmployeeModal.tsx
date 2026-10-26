"use client";

import React, { useState, useEffect } from "react";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { UserRole } from "@/types/roles";
import { EmploymentType, Gender } from "@/types/database";
import { EmployeeRow, UpdateEmployeePayload, ReportingManagerSummary, GeographicDistrictSummary, GeographicBlockSummary } from "@/types/employee";
import { EmployeeService } from "@/lib/services/employeeService";
import { AlertCircle, Lock, Edit3 } from "lucide-react";

interface EditEmployeeModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  employee: EmployeeRow | null;
  isSelf?: boolean;
}

export function EditEmployeeModal({
  isOpen,
  onClose,
  onSuccess,
  employee,
  isSelf = false,
}: EditEmployeeModalProps) {
  // Form State
  const [fullName, setFullName] = useState("");
  const [officialEmail, setOfficialEmail] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [designation, setDesignation] = useState("");
  const [department, setDepartment] = useState("");
  const [primaryRole, setPrimaryRole] = useState<UserRole>("EMPLOYEE");
  const [joiningDate, setJoiningDate] = useState("");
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

  // Masters
  const [managers, setManagers] = useState<ReportingManagerSummary[]>([]);
  const [districts, setDistricts] = useState<GeographicDistrictSummary[]>([]);
  const [blocks, setBlocks] = useState<GeographicBlockSummary[]>([]);

  // Feedback & Loading
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen && employee) {
      setFullName(employee.full_name || "");
      setOfficialEmail(employee.official_email || "");
      setPhoneNumber(employee.phone_number || "");
      setDesignation(employee.designation || "");
      setDepartment(employee.department || "");
      setPrimaryRole(employee.primary_role);
      setJoiningDate(employee.joining_date || "");
      setEmploymentType(employee.employment_type || "REGULAR");
      setQualification(employee.qualification || "");
      setReportingManagerId(employee.reporting_manager_id || "");
      setHomeDistrictId(employee.home_district_id || "");
      setHomeBlockId(employee.home_block_id || "");
      setBaseLocation(employee.base_location || "");
      setPersonalEmail(employee.personal_email || "");
      setEmergencyContactName(employee.emergency_contact_name || "");
      setEmergencyContactPhone(employee.emergency_contact_phone || "");
      setBloodGroup(employee.blood_group || "");
      setDateOfBirth(employee.date_of_birth || "");
      setGender(employee.gender || "");
      setErrorMsg(null);

      // Load dropdown masters if admin
      if (!isSelf) {
        Promise.all([
          EmployeeService.fetchManagerOptions(),
          EmployeeService.fetchGeographicMasters(),
        ]).then(([mgrs, geo]) => {
          // Filter out the current employee from manager options to prevent self-reporting
          setManagers(mgrs.filter((m) => m.id !== employee.id));
          setDistricts(geo.districts);
          setBlocks(geo.blocks);
        });
      }
    }
  }, [isOpen, employee, isSelf]);

  if (!employee) return null;

  const filteredBlocks = blocks.filter((b) => !homeDistrictId || b.district_id === homeDistrictId);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    try {
      setSubmitting(true);
      const payload: UpdateEmployeePayload = isSelf
        ? {
            phone_number: phoneNumber.trim(),
            personal_email: personalEmail.trim() || null,
            emergency_contact_name: emergencyContactName.trim() || null,
            emergency_contact_phone: emergencyContactPhone.trim() || null,
            blood_group: bloodGroup || null,
          }
        : {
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
          };

      await EmployeeService.updateEmployee(employee.id, payload, isSelf);
      onSuccess();
      onClose();
    } catch (err: any) {
      setErrorMsg(err.message || "Failed to update employee profile.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={isSelf ? "Update My Personal Profile" : `Edit Employee: ${employee.full_name} (${employee.employee_code})`}
      description={
        isSelf
          ? "Update your personal contact details and emergency contacts. Official employment attributes are immutable."
          : "Modify employee master attributes. Organizational and hierarchy changes are audited."
      }
      maxWidth="xl"
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button onClick={handleSubmit} isLoading={submitting}>
            <Edit3 className="w-4 h-4 mr-2" />
            Save Profile Changes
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

        {/* Self-service restriction banner */}
        {isSelf && (
          <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg flex items-start gap-2 text-xs text-amber-800">
            <Lock className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <span className="font-semibold">Self-Service Policy Notice:</span> Under the BAIF HR MIS security model,
              employees can only update their personal phone, personal email, and emergency contact details. Official
              attributes (designation, department, employee code, manager) must be altered by Central HR.
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {/* Read-Only or Admin-Editable Header Fields */}
          <div>
            <label className="block text-xs font-semibold text-[#122F53] mb-1">
              Employee ID (Code)
            </label>
            <Input value={employee.employee_code} disabled className="bg-slate-50 cursor-not-allowed font-mono" />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#122F53] mb-1">
              Full Name {!isSelf && <span className="text-red-500">*</span>}
            </label>
            <Input
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              disabled={isSelf}
              required={!isSelf}
              className={isSelf ? "bg-slate-50 cursor-not-allowed" : ""}
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#122F53] mb-1">
              Official Email {!isSelf && <span className="text-red-500">*</span>}
            </label>
            <Input
              type="email"
              value={officialEmail}
              onChange={(e) => setOfficialEmail(e.target.value)}
              disabled={isSelf}
              required={!isSelf}
              className={isSelf ? "bg-slate-50 cursor-not-allowed" : ""}
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#122F53] mb-1">
              Primary Role
            </label>
            {isSelf ? (
              <Input value={employee.primary_role} disabled className="bg-slate-50 cursor-not-allowed" />
            ) : (
              <Select value={primaryRole} onChange={(e) => setPrimaryRole(e.target.value as UserRole)}>
                <option value="EMPLOYEE">EMPLOYEE</option>
                <option value="BLOCK_MANAGER">BLOCK_MANAGER</option>
                <option value="DISTRICT_MANAGER">DISTRICT_MANAGER</option>
                <option value="PROGRAMME_MANAGER">PROGRAMME_MANAGER</option>
                <option value="STATE_MANAGER">STATE_MANAGER</option>
                <option value="MIS_MANAGER">MIS_MANAGER</option>
                <option value="SUPER_ADMIN">SUPER_ADMIN</option>
              </Select>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#122F53] mb-1">
              Official Designation
            </label>
            <Input
              value={designation}
              onChange={(e) => setDesignation(e.target.value)}
              disabled={isSelf}
              className={isSelf ? "bg-slate-50 cursor-not-allowed" : ""}
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#122F53] mb-1">
              Department
            </label>
            {isSelf ? (
              <Input value={employee.department || "N/A"} disabled className="bg-slate-50 cursor-not-allowed" />
            ) : (
              <Select value={department} onChange={(e) => setDepartment(e.target.value)}>
                <option value="Field Operations">Field Operations</option>
                <option value="Programme Management">Programme Management</option>
                <option value="Natural Resource Management">Natural Resource Management (NRM)</option>
                <option value="Livestock & Dairy">Livestock & Dairy Development</option>
                <option value="Monitoring & Evaluation">Monitoring & Evaluation (MIS)</option>
                <option value="Finance & Accounts">Finance & Accounts</option>
                <option value="Human Resources">Human Resources & Administration</option>
              </Select>
            )}
          </div>

          {!isSelf && (
            <>
              <div>
                <label className="block text-xs font-semibold text-[#122F53] mb-1">
                  Joining Date
                </label>
                <Input type="date" value={joiningDate} onChange={(e) => setJoiningDate(e.target.value)} />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#122F53] mb-1">
                  Employment Type
                </label>
                <Select value={employmentType} onChange={(e) => setEmploymentType(e.target.value as EmploymentType)}>
                  <option value="REGULAR">Regular (Permanent)</option>
                  <option value="CONTRACTUAL">Contractual</option>
                  <option value="CONSULTANT">Consultant</option>
                  <option value="INTERN">Intern / Trainee</option>
                  <option value="PROBATIONARY">Probationary</option>
                </Select>
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-[#122F53] mb-1">
                  Reporting Manager
                </label>
                <Select value={reportingManagerId} onChange={(e) => setReportingManagerId(e.target.value)}>
                  <option value="">-- No Direct Reporting Manager --</option>
                  {managers.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.full_name} ({m.employee_code}) - {m.designation} [{m.primary_role}]
                    </option>
                  ))}
                </Select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#122F53] mb-1">
                  Home District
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
                <Select value={homeBlockId} onChange={(e) => setHomeBlockId(e.target.value)} disabled={!homeDistrictId}>
                  <option value="">-- Select Block --</option>
                  {filteredBlocks.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.block_name}
                    </option>
                  ))}
                </Select>
              </div>
            </>
          )}

          {/* Contact & Personal details (Editable by both Admin & Self) */}
          <div className="sm:col-span-2 border-t border-[#E2E8F0] pt-3 mt-1">
            <h4 className="text-xs font-bold uppercase tracking-wider text-[#122F53] mb-3">
              Contact & Emergency Information
            </h4>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#122F53] mb-1">
              Contact Phone <span className="text-red-500">*</span>
            </label>
            <Input type="tel" value={phoneNumber} onChange={(e) => setPhoneNumber(e.target.value)} required />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#122F53] mb-1">
              Personal Email
            </label>
            <Input type="email" value={personalEmail} onChange={(e) => setPersonalEmail(e.target.value)} />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#122F53] mb-1">
              Emergency Contact Name
            </label>
            <Input value={emergencyContactName} onChange={(e) => setEmergencyContactName(e.target.value)} />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#122F53] mb-1">
              Emergency Contact Phone
            </label>
            <Input type="tel" value={emergencyContactPhone} onChange={(e) => setEmergencyContactPhone(e.target.value)} />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#122F53] mb-1">
              Blood Group
            </label>
            <Select value={bloodGroup} onChange={(e) => setBloodGroup(e.target.value)}>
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

          {!isSelf && (
            <div>
              <label className="block text-xs font-semibold text-[#122F53] mb-1">
                Gender
              </label>
              <Select value={gender} onChange={(e) => setGender(e.target.value as Gender)}>
                <option value="">-- Select Gender --</option>
                <option value="MALE">Male</option>
                <option value="FEMALE">Female</option>
                <option value="OTHER">Other</option>
                <option value="PREFER_NOT_TO_SAY">Prefer not to say</option>
              </Select>
            </div>
          )}
        </div>
      </form>
    </Modal>
  );
}

"use client";

import React, { useState, useEffect, useCallback } from "react";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { AppShell } from "@/components/layout/AppShell";
import { useAuth } from "@/context/AuthContext";
import { Card, CardHeader, CardContent } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import {
  GitMerge,
  Users,
  Building2,
  HeartHandshake,
  Plus,
  CheckCircle2,
  AlertTriangle,
  Search,
  Filter,
  Layers,
  FileSpreadsheet,
  Link2,
  Trash2,
  ShieldCheck,
} from "lucide-react";
import { ProgrammeService } from "@/lib/services/programmeService";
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

const MANAGER_ROLES = new Set([
  "SUPER_ADMIN",
  "STATE_MANAGER",
  "PROGRAMME_MANAGER",
  "DISTRICT_MANAGER",
  "BLOCK_MANAGER",
]);

export default function ProgrammeLinkagePage() {
  const { employee, role, activeRole } = useAuth();
  const currentRole = (activeRole || role || "EMPLOYEE") as string;
  const isManager = MANAGER_ROLES.has(currentRole);

  // Active Tab
  const [activeTab, setActiveTab] = useState<
    "overview" | "staff_mapping" | "institutions" | "beneficiaries" | "linkages"
  >("overview");

  // Core Data
  const [projects, setProjects] = useState<Array<{ id: string; project_code: string; project_name: string; status: string }>>([]);
  const [districts, setDistricts] = useState<Array<{ id: string; district_name: string; district_code: string; state_name: string }>>([]);
  const [blocks, setBlocks] = useState<Array<{ id: string; block_name: string; block_code: string; district_id: string }>>([]);
  const [summaryReports, setSummaryReports] = useState<ProgrammeLinkageSummaryReport[]>([]);

  // Staff Mappings
  const [projectMappings, setProjectMappings] = useState<EmployeeProjectMappingWithDetails[]>([]);
  const [geographyMappings, setGeographyMappings] = useState<EmployeeGeographyMappingWithDetails[]>([]);

  // Community Institutions
  const [institutions, setInstitutions] = useState<CommunityInstitutionRecord[]>([]);
  const [institutionFilterType, setInstitutionFilterType] = useState<string>("ALL");
  const [institutionSearch, setInstitutionSearch] = useState("");

  // Beneficiaries
  const [beneficiaries, setBeneficiaries] = useState<BeneficiaryRecord[]>([]);
  const [beneficiarySearch, setBeneficiarySearch] = useState("");
  const [beneficiaryFilterCategory, setBeneficiaryFilterCategory] = useState<string>("ALL");

  // Activity Linkages
  const [activityLinkages, setActivityLinkages] = useState<ActivityBeneficiaryLinkageRecord[]>([]);
  const [linkageFilterType, setLinkageFilterType] = useState<string>("ALL");

  // Loading & Alerts
  const [isLoading, setIsLoading] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Modals State
  const [showProjectModal, setShowProjectModal] = useState(false);
  const [showGeoModal, setShowGeoModal] = useState(false);
  const [showInstitutionModal, setShowInstitutionModal] = useState(false);
  const [showBeneficiaryModal, setShowBeneficiaryModal] = useState(false);
  const [showLinkageModal, setShowLinkageModal] = useState(false);

  // Form States
  // 1. Project Mapping Form
  const [mapEmployeeId, setMapEmployeeId] = useState("");
  const [mapProjectId, setMapProjectId] = useState("");
  const [mapRoleInProject, setMapRoleInProject] = useState("FIELD_STAFF");

  // 2. Geography Mapping Form
  const [geoEmployeeId, setGeoEmployeeId] = useState("");
  const [geoDistrictId, setGeoDistrictId] = useState("");
  const [geoBlockId, setGeoBlockId] = useState("");

  // 3. Institution Form
  const [instProjectId, setInstProjectId] = useState("");
  const [instDistrictId, setInstDistrictId] = useState("");
  const [instBlockId, setInstBlockId] = useState("");
  const [instType, setInstType] = useState<CommunityInstitutionType>("SHG");
  const [instName, setInstName] = useState("");
  const [instCode, setInstCode] = useState("");
  const [instMembers, setInstMembers] = useState(10);
  const [instFormationDate, setInstFormationDate] = useState("");

  // 4. Beneficiary Form (Non-sensitive rural livelihood fields only)
  const [benCode, setBenCode] = useState("");
  const [benFullName, setBenFullName] = useState("");
  const [benProjectId, setBenProjectId] = useState("");
  const [benDistrictId, setBenDistrictId] = useState("");
  const [benBlockId, setBenBlockId] = useState("");
  const [benInstId, setBenInstId] = useState("");
  const [benContactPhone, setBenContactPhone] = useState("");
  const [benGender, setBenGender] = useState<BeneficiaryGender>("FEMALE");
  const [benCategory, setBenCategory] = useState<BeneficiaryCategory>("LIVELIHOODS");

  // 5. Activity Linkage Form
  const [linkActivityType, setLinkActivityType] = useState<ActivityLinkageType>("FIELD_VISIT");
  const [linkActivityId, setLinkActivityId] = useState("");
  const [linkBeneficiaryId, setLinkBeneficiaryId] = useState("");
  const [linkEngagementType, setLinkEngagementType] = useState<EngagementType>("DIRECT_INTERACTION");
  const [linkNotes, setLinkNotes] = useState("");

  // Load Initial Data
  const loadInitialData = useCallback(async () => {
    setIsLoading(true);
    setErrorMessage(null);

    try {
      // 1. Projects & Geographies
      const [pList, dList, bList] = await Promise.all([
        ProgrammeService.getProjects(),
        ProgrammeService.getDistricts(),
        ProgrammeService.getBlocks(),
      ]);
      setProjects(pList);
      setDistricts(dList);
      setBlocks(bList);

      if (pList.length > 0) {
        setInstProjectId(pList[0].id);
        setBenProjectId(pList[0].id);
        setMapProjectId(pList[0].id);
      }
      if (dList.length > 0) {
        setInstDistrictId(dList[0].id);
        setBenDistrictId(dList[0].id);
        setGeoDistrictId(dList[0].id);
      }

      // 2. Summary Report
      const reports = await ProgrammeService.getProgrammeLinkageReport();
      setSummaryReports(reports);

      // 3. Mappings
      const [pMaps, gMaps] = await Promise.all([
        ProgrammeService.getEmployeeProjectMappings(),
        ProgrammeService.getEmployeeGeographyMappings(),
      ]);
      setProjectMappings(pMaps);
      setGeographyMappings(gMaps);

      // 4. Institutions & Beneficiaries
      const [insts, bens, links] = await Promise.all([
        ProgrammeService.getCommunityInstitutions(),
        ProgrammeService.getBeneficiaries(),
        ProgrammeService.getActivityBeneficiaryLinkages(),
      ]);
      setInstitutions(insts);
      setBeneficiaries(bens);
      setActivityLinkages(links);
    } catch (err: any) {
      setErrorMessage(err.message || "Failed to load programme linkage data");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadInitialData();
  }, [loadInitialData]);

  // Handlers
  const handleAssignProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mapEmployeeId.trim() || !mapProjectId) {
      setErrorMessage("Please enter employee ID and select project");
      return;
    }
    setIsSubmitting(true);
    setErrorMessage(null);
    try {
      await ProgrammeService.assignEmployeeProject({
        employeeId: mapEmployeeId.trim(),
        projectId: mapProjectId,
        roleInProject: mapRoleInProject,
      });
      setSuccessMessage("Employee successfully mapped to project");
      setShowProjectModal(false);
      setMapEmployeeId("");
      await loadInitialData();
    } catch (err: any) {
      setErrorMessage(err.message || "Failed to assign project mapping");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleAssignGeography = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!geoEmployeeId.trim() || !geoDistrictId) {
      setErrorMessage("Please enter employee ID and select district");
      return;
    }
    setIsSubmitting(true);
    setErrorMessage(null);
    try {
      await ProgrammeService.assignEmployeeGeography({
        employeeId: geoEmployeeId.trim(),
        districtId: geoDistrictId,
        blockId: geoBlockId || null,
      });
      setSuccessMessage("Employee successfully mapped to geography");
      setShowGeoModal(false);
      setGeoEmployeeId("");
      await loadInitialData();
    } catch (err: any) {
      setErrorMessage(err.message || "Failed to assign geography mapping");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCreateInstitution = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!instName.trim() || !instCode.trim() || !instProjectId || !instDistrictId) {
      setErrorMessage("Please fill all required institution fields");
      return;
    }
    setIsSubmitting(true);
    setErrorMessage(null);
    try {
      await ProgrammeService.createCommunityInstitution({
        projectId: instProjectId,
        districtId: instDistrictId,
        blockId: instBlockId || null,
        institutionType: instType,
        institutionName: instName.trim(),
        registrationCode: instCode.trim(),
        totalMembers: instMembers,
        formationDate: instFormationDate || null,
        createdById: employee?.id,
      });
      setSuccessMessage("Community institution registered successfully");
      setShowInstitutionModal(false);
      setInstName("");
      setInstCode("");
      await loadInitialData();
    } catch (err: any) {
      setErrorMessage(err.message || "Failed to register community institution");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCreateBeneficiary = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!benFullName.trim() || !benCode.trim() || !benProjectId || !benDistrictId || !benBlockId) {
      setErrorMessage("Please fill all required beneficiary fields");
      return;
    }
    setIsSubmitting(true);
    setErrorMessage(null);
    try {
      await ProgrammeService.createBeneficiary({
        beneficiaryCode: benCode.trim(),
        fullName: benFullName.trim(),
        projectId: benProjectId,
        districtId: benDistrictId,
        blockId: benBlockId,
        communityInstitutionId: benInstId || null,
        contactPhone: benContactPhone.trim() || null,
        gender: benGender,
        category: benCategory,
        createdById: employee?.id,
      });
      setSuccessMessage("Beneficiary registered successfully");
      setShowBeneficiaryModal(false);
      setBenFullName("");
      setBenCode("");
      setBenContactPhone("");
      await loadInitialData();
    } catch (err: any) {
      setErrorMessage(err.message || "Failed to register beneficiary");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleLinkActivity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!linkActivityId.trim() || !linkBeneficiaryId) {
      setErrorMessage("Please select beneficiary and enter activity ID");
      return;
    }
    if (!employee?.id) {
      setErrorMessage("Authentication session required to record activity linkage");
      return;
    }
    setIsSubmitting(true);
    setErrorMessage(null);
    try {
      await ProgrammeService.linkActivityBeneficiary({
        activityType: linkActivityType,
        activityId: linkActivityId.trim(),
        beneficiaryId: linkBeneficiaryId,
        engagementType: linkEngagementType,
        notes: linkNotes.trim() || undefined,
        recordedById: employee.id,
      });
      setSuccessMessage("Activity successfully linked to beneficiary");
      setShowLinkageModal(false);
      setLinkActivityId("");
      setLinkNotes("");
      await loadInitialData();
    } catch (err: any) {
      setErrorMessage(err.message || "Failed to link activity to beneficiary");
    } finally {
      setIsSubmitting(false);
    }
  };

  // Filtered views
  const filteredInstitutions = institutions.filter((inst) => {
    if (institutionFilterType !== "ALL" && inst.institution_type !== institutionFilterType) {
      return false;
    }
    if (
      institutionSearch &&
      !inst.institution_name.toLowerCase().includes(institutionSearch.toLowerCase()) &&
      !inst.registration_code.toLowerCase().includes(institutionSearch.toLowerCase())
    ) {
      return false;
    }
    return true;
  });

  const filteredBeneficiaries = beneficiaries.filter((ben) => {
    if (beneficiaryFilterCategory !== "ALL" && ben.category !== beneficiaryFilterCategory) {
      return false;
    }
    if (
      beneficiarySearch &&
      !ben.full_name.toLowerCase().includes(beneficiarySearch.toLowerCase()) &&
      !ben.beneficiary_code.toLowerCase().includes(beneficiarySearch.toLowerCase())
    ) {
      return false;
    }
    return true;
  });

  const filteredLinkages = activityLinkages.filter((link) => {
    if (linkageFilterType !== "ALL" && link.activity_type !== linkageFilterType) {
      return false;
    }
    return true;
  });

  return (
    <ProtectedRoute>
      <AppShell>
        <div className="space-y-6 max-w-7xl mx-auto pb-12">
          {/* Header */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 pb-4">
            <div>
              <h1 className="text-2xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
                <GitMerge className="w-7 h-7 text-emerald-600" />
                Programme & Beneficiary Linkage
              </h1>
              <p className="text-sm text-slate-500 mt-1">
                Manage multi-project assignments, geographic boundaries, community institutions (SHGs/FPOs), and activity-beneficiary connections.
              </p>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              {isManager && (
                <>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setShowInstitutionModal(true)}
                    className="flex items-center gap-1.5"
                  >
                    <Building2 className="w-4 h-4 text-emerald-600" />
                    Register SHG/FPO
                  </Button>
                  <Button
                    size="sm"
                    onClick={() => setShowBeneficiaryModal(true)}
                    className="flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white"
                  >
                    <Plus className="w-4 h-4" />
                    Register Beneficiary
                  </Button>
                </>
              )}
            </div>
          </div>

          {/* Alert Messages */}
          {successMessage && (
            <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-between">
              <div className="flex items-center gap-2 text-emerald-800 text-sm">
                <CheckCircle2 className="w-5 h-5 flex-shrink-0 text-emerald-600" />
                <span>{successMessage}</span>
              </div>
              <button
                onClick={() => setSuccessMessage(null)}
                className="text-emerald-700 hover:text-emerald-900 text-xs font-semibold"
              >
                Dismiss
              </button>
            </div>
          )}

          {errorMessage && (
            <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 flex items-center justify-between">
              <div className="flex items-center gap-2 text-rose-800 text-sm">
                <AlertTriangle className="w-5 h-5 flex-shrink-0 text-rose-600" />
                <span>{errorMessage}</span>
              </div>
              <button
                onClick={() => setErrorMessage(null)}
                className="text-rose-700 hover:text-rose-900 text-xs font-semibold"
              >
                Dismiss
              </button>
            </div>
          )}

          {isLoading && (
            <div className="py-2 text-center text-xs text-slate-500 font-medium animate-pulse">
              Loading programme linkage records...
            </div>
          )}

          {/* Tab Navigation */}
          <div className="flex border-b border-slate-200 gap-2 overflow-x-auto">
            <button
              onClick={() => setActiveTab("overview")}
              className={`px-4 py-2.5 font-medium text-sm border-b-2 transition-colors whitespace-nowrap flex items-center gap-2 ${
                activeTab === "overview"
                  ? "border-emerald-600 text-emerald-700 font-semibold"
                  : "border-transparent text-slate-600 hover:text-slate-900"
              }`}
            >
              <FileSpreadsheet className="w-4 h-4" />
              Overview & Reports
            </button>
            <button
              onClick={() => setActiveTab("staff_mapping")}
              className={`px-4 py-2.5 font-medium text-sm border-b-2 transition-colors whitespace-nowrap flex items-center gap-2 ${
                activeTab === "staff_mapping"
                  ? "border-emerald-600 text-emerald-700 font-semibold"
                  : "border-transparent text-slate-600 hover:text-slate-900"
              }`}
            >
              <Users className="w-4 h-4" />
              Staff Mappings ({projectMappings.length})
            </button>
            <button
              onClick={() => setActiveTab("institutions")}
              className={`px-4 py-2.5 font-medium text-sm border-b-2 transition-colors whitespace-nowrap flex items-center gap-2 ${
                activeTab === "institutions"
                  ? "border-emerald-600 text-emerald-700 font-semibold"
                  : "border-transparent text-slate-600 hover:text-slate-900"
              }`}
            >
              <Building2 className="w-4 h-4" />
              Community Institutions ({institutions.length})
            </button>
            <button
              onClick={() => setActiveTab("beneficiaries")}
              className={`px-4 py-2.5 font-medium text-sm border-b-2 transition-colors whitespace-nowrap flex items-center gap-2 ${
                activeTab === "beneficiaries"
                  ? "border-emerald-600 text-emerald-700 font-semibold"
                  : "border-transparent text-slate-600 hover:text-slate-900"
              }`}
            >
              <HeartHandshake className="w-4 h-4" />
              Beneficiaries Registry ({beneficiaries.length})
            </button>
            <button
              onClick={() => setActiveTab("linkages")}
              className={`px-4 py-2.5 font-medium text-sm border-b-2 transition-colors whitespace-nowrap flex items-center gap-2 ${
                activeTab === "linkages"
                  ? "border-emerald-600 text-emerald-700 font-semibold"
                  : "border-transparent text-slate-600 hover:text-slate-900"
              }`}
            >
              <Link2 className="w-4 h-4" />
              Activity Linkages ({activityLinkages.length})
            </button>
          </div>

          {/* TAB 1: OVERVIEW & REPORTS */}
          {activeTab === "overview" && (
            <div className="space-y-6">
              {/* Metric Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <Card className="border border-slate-200">
                  <CardContent className="p-4 flex items-center gap-4">
                    <div className="p-3 bg-blue-50 text-blue-600 rounded-xl">
                      <Layers className="w-6 h-6" />
                    </div>
                    <div>
                      <span className="text-xs text-slate-500 font-medium">Active Projects</span>
                      <p className="text-2xl font-bold text-slate-900">{projects.length}</p>
                    </div>
                  </CardContent>
                </Card>

                <Card className="border border-slate-200">
                  <CardContent className="p-4 flex items-center gap-4">
                    <div className="p-3 bg-emerald-50 text-emerald-600 rounded-xl">
                      <Building2 className="w-6 h-6" />
                    </div>
                    <div>
                      <span className="text-xs text-slate-500 font-medium">Community Institutions</span>
                      <p className="text-2xl font-bold text-slate-900">{institutions.length}</p>
                    </div>
                  </CardContent>
                </Card>

                <Card className="border border-slate-200">
                  <CardContent className="p-4 flex items-center gap-4">
                    <div className="p-3 bg-purple-50 text-purple-600 rounded-xl">
                      <HeartHandshake className="w-6 h-6" />
                    </div>
                    <div>
                      <span className="text-xs text-slate-500 font-medium">Registered Beneficiaries</span>
                      <p className="text-2xl font-bold text-slate-900">{beneficiaries.length}</p>
                    </div>
                  </CardContent>
                </Card>

                <Card className="border border-slate-200">
                  <CardContent className="p-4 flex items-center gap-4">
                    <div className="p-3 bg-amber-50 text-amber-600 rounded-xl">
                      <Link2 className="w-6 h-6" />
                    </div>
                    <div>
                      <span className="text-xs text-slate-500 font-medium">Activity Connections</span>
                      <p className="text-2xl font-bold text-slate-900">{activityLinkages.length}</p>
                    </div>
                  </CardContent>
                </Card>
              </div>

              {/* Data Protection Banner */}
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 flex items-start gap-3">
                <ShieldCheck className="w-5 h-5 text-emerald-600 flex-shrink-0 mt-0.5" />
                <div className="text-xs text-slate-600 leading-relaxed">
                  <strong className="text-slate-900 font-semibold">Rural Data Protection Policy:</strong> Beneficiary records strictly exclude sensitive personal data (Aadhaar, PAN, Bank Accounts, Religion, Caste, and Health records). All activity linkages and geographic mappings are verified at the database layer with Row Level Security.
                </div>
              </div>

              {/* Project-by-Project Report Table */}
              <Card className="border border-slate-200">
                <CardHeader className="p-4 border-b border-slate-100 flex justify-between items-center">
                  <div>
                    <h3 className="font-semibold text-slate-900">Programme Linkage Coverage Report</h3>
                    <p className="text-xs text-slate-500">Cross-project summary of staff, geographic reach, institutions and beneficiary participation.</p>
                  </div>
                </CardHeader>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs text-slate-600">
                    <thead className="bg-slate-50 text-slate-700 uppercase font-semibold border-b border-slate-200">
                      <tr>
                        <th className="p-3">Project</th>
                        <th className="p-3">Assigned Staff</th>
                        <th className="p-3">Districts Covered</th>
                        <th className="p-3">SHGs</th>
                        <th className="p-3">FPOs</th>
                        <th className="p-3">Total Institutions</th>
                        <th className="p-3">Beneficiaries</th>
                        <th className="p-3">Linked Activities</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {summaryReports.map((report) => (
                        <tr key={report.project_id} className="hover:bg-slate-50/50">
                          <td className="p-3">
                            <div className="font-medium text-slate-900">{report.project_name}</div>
                            <div className="text-[11px] text-slate-500">{report.project_code}</div>
                          </td>
                          <td className="p-3 font-semibold text-slate-800">{report.total_assigned_staff}</td>
                          <td className="p-3">{report.covered_districts_count}</td>
                          <td className="p-3 text-emerald-700 font-medium">{report.community_institutions_count.shg}</td>
                          <td className="p-3 text-blue-700 font-medium">{report.community_institutions_count.fpo}</td>
                          <td className="p-3 font-semibold text-slate-900">{report.community_institutions_count.total}</td>
                          <td className="p-3 font-semibold text-slate-900">{report.total_beneficiaries_count}</td>
                          <td className="p-3">
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
                              {report.total_activity_linkages_count} activities
                            </span>
                          </td>
                        </tr>
                      ))}
                      {summaryReports.length === 0 && (
                        <tr>
                          <td colSpan={8} className="p-6 text-center text-slate-400">
                            No project reports available.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </Card>
            </div>
          )}

          {/* TAB 2: STAFF MAPPINGS */}
          {activeTab === "staff_mapping" && (
            <div className="space-y-6">
              {/* Project Assignments */}
              <Card className="border border-slate-200">
                <CardHeader className="p-4 border-b border-slate-100 flex flex-row items-center justify-between">
                  <div>
                    <h3 className="font-semibold text-slate-900">Employee Project Assignments</h3>
                    <p className="text-xs text-slate-500">Supports multi-project assignments per employee with Primary project designation.</p>
                  </div>
                  {isManager && (
                    <Button
                      size="sm"
                      onClick={() => setShowProjectModal(true)}
                      className="flex items-center gap-1.5"
                    >
                      <Plus className="w-4 h-4" />
                      Assign Project
                    </Button>
                  )}
                </CardHeader>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs text-slate-600">
                    <thead className="bg-slate-50 text-slate-700 uppercase font-semibold border-b border-slate-200">
                      <tr>
                        <th className="p-3">Employee</th>
                        <th className="p-3">Role</th>
                        <th className="p-3">Project</th>
                        <th className="p-3">Role in Project</th>
                        <th className="p-3">Assigned Date</th>
                        {isManager && <th className="p-3 text-right">Actions</th>}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {projectMappings.map((map) => (
                        <tr key={map.id} className="hover:bg-slate-50/50">
                          <td className="p-3">
                            <div className="font-medium text-slate-900">{map.employee_name || map.employee_id}</div>
                            <div className="text-[11px] text-slate-500">{map.employee_code}</div>
                          </td>
                          <td className="p-3 text-slate-700">{map.role || "EMPLOYEE"}</td>
                          <td className="p-3">
                            <div className="font-medium text-slate-900">{map.project_name}</div>
                            <div className="text-[11px] text-slate-500">{map.project_code}</div>
                          </td>
                          <td className="p-3">
                            <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200">
                              {map.role_in_project}
                            </span>
                          </td>
                          <td className="p-3">{new Date(map.assigned_at).toLocaleDateString()}</td>
                          {isManager && (
                            <td className="p-3 text-right">
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={async () => {
                                  if (confirm("Remove this project mapping?")) {
                                    try {
                                      await ProgrammeService.removeEmployeeProject(map.id);
                                      await loadInitialData();
                                    } catch (e: any) {
                                      setErrorMessage(e.message);
                                    }
                                  }
                                }}
                                className="text-rose-600 hover:text-rose-800 hover:bg-rose-50 h-7 w-7 p-0"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </Button>
                            </td>
                          )}
                        </tr>
                      ))}
                      {projectMappings.length === 0 && (
                        <tr>
                          <td colSpan={6} className="p-6 text-center text-slate-400">
                            No employee project mappings recorded.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </Card>

              {/* Geographic Assignments */}
              <Card className="border border-slate-200">
                <CardHeader className="p-4 border-b border-slate-100 flex flex-row items-center justify-between">
                  <div>
                    <h3 className="font-semibold text-slate-900">Employee Geographic Boundary Assignments</h3>
                    <p className="text-xs text-slate-500">Maps staff to responsible districts and blocks for geofenced activities and field visits.</p>
                  </div>
                  {isManager && (
                    <Button
                      size="sm"
                      onClick={() => setShowGeoModal(true)}
                      className="flex items-center gap-1.5"
                    >
                      <Plus className="w-4 h-4" />
                      Assign Geography
                    </Button>
                  )}
                </CardHeader>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs text-slate-600">
                    <thead className="bg-slate-50 text-slate-700 uppercase font-semibold border-b border-slate-200">
                      <tr>
                        <th className="p-3">Employee</th>
                        <th className="p-3">District</th>
                        <th className="p-3">Block</th>
                        <th className="p-3">Assigned Date</th>
                        {isManager && <th className="p-3 text-right">Actions</th>}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {geographyMappings.map((geo) => (
                        <tr key={geo.id} className="hover:bg-slate-50/50">
                          <td className="p-3">
                            <div className="font-medium text-slate-900">{geo.employee_name || geo.employee_id}</div>
                            <div className="text-[11px] text-slate-500">{geo.employee_code}</div>
                          </td>
                          <td className="p-3 font-medium text-slate-800">{geo.district_name || geo.district_id}</td>
                          <td className="p-3 text-slate-700">{geo.block_name || "All Blocks"}</td>
                          <td className="p-3">{new Date(geo.created_at).toLocaleDateString()}</td>
                          {isManager && (
                            <td className="p-3 text-right">
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={async () => {
                                  if (confirm("Remove this geography assignment?")) {
                                    try {
                                      await ProgrammeService.removeEmployeeGeography(geo.id);
                                      await loadInitialData();
                                    } catch (e: any) {
                                      setErrorMessage(e.message);
                                    }
                                  }
                                }}
                                className="text-rose-600 hover:text-rose-800 hover:bg-rose-50 h-7 w-7 p-0"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </Button>
                            </td>
                          )}
                        </tr>
                      ))}
                      {geographyMappings.length === 0 && (
                        <tr>
                          <td colSpan={6} className="p-6 text-center text-slate-400">
                            No employee geography mappings recorded.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </Card>
            </div>
          )}

          {/* TAB 3: COMMUNITY INSTITUTIONS */}
          {activeTab === "institutions" && (
            <div className="space-y-4">
              {/* Filter Bar */}
              <div className="flex flex-col sm:flex-row gap-3 items-center justify-between">
                <div className="relative w-full sm:w-72">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <Input
                    type="text"
                    placeholder="Search name or registration code..."
                    value={institutionSearch}
                    onChange={(e) => setInstitutionSearch(e.target.value)}
                    className="pl-9 h-9 text-xs"
                  />
                </div>
                <div className="flex items-center gap-2 w-full sm:w-auto">
                  <Filter className="w-4 h-4 text-slate-400" />
                  <select
                    value={institutionFilterType}
                    onChange={(e) => setInstitutionFilterType(e.target.value)}
                    className="h-9 text-xs border border-slate-200 rounded-lg px-2 bg-white text-slate-700"
                  >
                    <option value="ALL">All Institution Types</option>
                    <option value="SHG">Self Help Groups (SHG)</option>
                    <option value="FPO">Farmer Producer Orgs (FPO)</option>
                    <option value="VO">Village Orgs (VO)</option>
                    <option value="FARMER_CLUB">Farmer Clubs</option>
                    <option value="CLUSTER">Cluster Federations</option>
                  </select>
                </div>
              </div>

              {/* Institution List */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {filteredInstitutions.map((inst) => (
                  <Card key={inst.id} className="border border-slate-200 hover:border-slate-300 transition-all">
                    <CardHeader className="p-4 pb-2 border-b border-slate-100 flex flex-row items-start justify-between">
                      <div>
                        <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                          {inst.institution_type}
                        </span>
                        <h4 className="font-semibold text-slate-900 mt-1.5 leading-snug">{inst.institution_name}</h4>
                      </div>
                      <span className="text-[11px] font-mono text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded">
                        {inst.registration_code}
                      </span>
                    </CardHeader>
                    <CardContent className="p-4 pt-3 text-xs text-slate-600 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-slate-400">Project:</span>
                        <span className="font-medium text-slate-800">{inst.project_name || "SSP 2.0"}</span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-slate-400">Location:</span>
                        <span className="font-medium text-slate-800">
                          {inst.block_name ? `${inst.block_name}, ` : ""}{inst.district_name}
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-slate-400">Total Members:</span>
                        <span className="font-bold text-slate-900">{inst.total_members}</span>
                      </div>
                      {inst.formation_date && (
                        <div className="flex items-center justify-between">
                          <span className="text-slate-400">Formed:</span>
                          <span>{new Date(inst.formation_date).toLocaleDateString()}</span>
                        </div>
                      )}
                    </CardContent>
                  </Card>
                ))}
              </div>

              {filteredInstitutions.length === 0 && (
                <div className="p-8 text-center bg-slate-50 border border-slate-200 rounded-xl text-slate-400 text-xs">
                  No community institutions found matching current criteria.
                </div>
              )}
            </div>
          )}

          {/* TAB 4: BENEFICIARIES */}
          {activeTab === "beneficiaries" && (
            <div className="space-y-4">
              {/* Filter Bar */}
              <div className="flex flex-col sm:flex-row gap-3 items-center justify-between">
                <div className="relative w-full sm:w-72">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <Input
                    type="text"
                    placeholder="Search name or beneficiary code..."
                    value={beneficiarySearch}
                    onChange={(e) => setBeneficiarySearch(e.target.value)}
                    className="pl-9 h-9 text-xs"
                  />
                </div>
                <div className="flex items-center gap-2 w-full sm:w-auto">
                  <Filter className="w-4 h-4 text-slate-400" />
                  <select
                    value={beneficiaryFilterCategory}
                    onChange={(e) => setBeneficiaryFilterCategory(e.target.value)}
                    className="h-9 text-xs border border-slate-200 rounded-lg px-2 bg-white text-slate-700"
                  >
                    <option value="ALL">All Categories</option>
                    <option value="LIVELIHOODS">Livelihoods</option>
                    <option value="AGRICULTURE">Agriculture</option>
                    <option value="LIVESTOCK">Livestock</option>
                    <option value="WATERSHED">Watershed</option>
                    <option value="WOMEN_EMPOWERMENT">Women Empowerment</option>
                    <option value="SKILL_DEVELOPMENT">Skill Development</option>
                  </select>
                </div>
              </div>

              {/* Beneficiary Table */}
              <Card className="border border-slate-200">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs text-slate-600">
                    <thead className="bg-slate-50 text-slate-700 uppercase font-semibold border-b border-slate-200">
                      <tr>
                        <th className="p-3">Beneficiary Code</th>
                        <th className="p-3">Full Name</th>
                        <th className="p-3">Category</th>
                        <th className="p-3">Institution (SHG/FPO)</th>
                        <th className="p-3">District / Block</th>
                        <th className="p-3">Phone</th>
                        <th className="p-3">Registered At</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredBeneficiaries.map((ben) => (
                        <tr key={ben.id} className="hover:bg-slate-50/50">
                          <td className="p-3 font-mono text-[11px] font-semibold text-slate-800">
                            {ben.beneficiary_code}
                          </td>
                          <td className="p-3 font-medium text-slate-900">{ben.full_name}</td>
                          <td className="p-3">
                            <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-medium bg-slate-100 text-slate-800 border border-slate-200">
                              {ben.category}
                            </span>
                          </td>
                          <td className="p-3 text-emerald-800 font-medium">
                            {ben.institution_name || "Direct Individual"}
                          </td>
                          <td className="p-3">
                            {ben.block_name ? `${ben.block_name}, ` : ""}{ben.district_name}
                          </td>
                          <td className="p-3 text-slate-500">{ben.contact_phone || "—"}</td>
                          <td className="p-3">{new Date(ben.created_at).toLocaleDateString()}</td>
                        </tr>
                      ))}
                      {filteredBeneficiaries.length === 0 && (
                        <tr>
                          <td colSpan={7} className="p-6 text-center text-slate-400">
                            No beneficiaries found matching current search/filter.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </Card>
            </div>
          )}

          {/* TAB 5: ACTIVITY LINKAGES */}
          {activeTab === "linkages" && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row gap-3 items-center justify-between">
                <div className="flex items-center gap-2">
                  <Filter className="w-4 h-4 text-slate-400" />
                  <select
                    value={linkageFilterType}
                    onChange={(e) => setLinkageFilterType(e.target.value)}
                    className="h-9 text-xs border border-slate-200 rounded-lg px-2 bg-white text-slate-700"
                  >
                    <option value="ALL">All Activity Types</option>
                    <option value="FIELD_VISIT">Field Visits</option>
                    <option value="DAILY_ACTIVITY">Daily Activities (DAR)</option>
                    <option value="TRAINING">Trainings</option>
                  </select>
                </div>
                <Button
                  size="sm"
                  onClick={() => setShowLinkageModal(true)}
                  className="flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white"
                >
                  <Link2 className="w-4 h-4" />
                  Link Activity to Beneficiary
                </Button>
              </div>

              <Card className="border border-slate-200">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs text-slate-600">
                    <thead className="bg-slate-50 text-slate-700 uppercase font-semibold border-b border-slate-200">
                      <tr>
                        <th className="p-3">Activity Type</th>
                        <th className="p-3">Activity ID</th>
                        <th className="p-3">Beneficiary</th>
                        <th className="p-3">Engagement Type</th>
                        <th className="p-3">Notes</th>
                        <th className="p-3">Recorded At</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredLinkages.map((link) => (
                        <tr key={link.id} className="hover:bg-slate-50/50">
                          <td className="p-3 font-semibold text-slate-900">
                            <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] bg-blue-50 text-blue-700 border border-blue-200">
                              {link.activity_type}
                            </span>
                          </td>
                          <td className="p-3 font-mono text-[11px] text-slate-600">
                            {link.field_visit_id || link.daily_activity_id || link.training_id}
                          </td>
                          <td className="p-3">
                            <div className="font-medium text-slate-900">{link.beneficiary_name}</div>
                            <div className="text-[11px] text-slate-500">{link.beneficiary_code}</div>
                          </td>
                          <td className="p-3 text-slate-700">{link.engagement_type}</td>
                          <td className="p-3 text-slate-500 max-w-xs truncate">{link.notes || "—"}</td>
                          <td className="p-3">{new Date(link.created_at).toLocaleDateString()}</td>
                        </tr>
                      ))}
                      {filteredLinkages.length === 0 && (
                        <tr>
                          <td colSpan={6} className="p-6 text-center text-slate-400">
                            No activity linkages recorded yet.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </Card>
            </div>
          )}
        </div>

        {/* MODAL 1: ASSIGN PROJECT */}
        <Modal
          isOpen={showProjectModal}
          onClose={() => setShowProjectModal(false)}
          title="Assign Employee to Project"
          description="Map an employee to a project for programme linkage and task assignment."
        >
          <form onSubmit={handleAssignProject} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Employee ID (UUID)</label>
              <Input
                type="text"
                placeholder="e.g. 20000000-0000-0000-0000-000000000005"
                value={mapEmployeeId}
                onChange={(e) => setMapEmployeeId(e.target.value)}
                required
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Target Project</label>
              <select
                value={mapProjectId}
                onChange={(e) => setMapProjectId(e.target.value)}
                className="w-full h-9 text-xs border border-slate-200 rounded-lg px-2 bg-white"
                required
              >
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.project_name} ({p.project_code})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Role in Project</label>
              <select
                value={mapRoleInProject}
                onChange={(e) => setMapRoleInProject(e.target.value)}
                className="w-full h-9 text-xs border border-slate-200 rounded-lg px-2 bg-white"
              >
                <option value="FIELD_STAFF">Field Staff</option>
                <option value="PROJECT_COORDINATOR">Project Coordinator</option>
                <option value="TECHNICAL_SPECIALIST">Technical Specialist</option>
                <option value="COMMUNITY_MOBILIZER">Community Mobilizer</option>
              </select>
            </div>
            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <Button type="button" variant="outline" size="sm" onClick={() => setShowProjectModal(false)}>
                Cancel
              </Button>
              <Button type="submit" size="sm" disabled={isSubmitting}>
                {isSubmitting ? "Assigning..." : "Save Mapping"}
              </Button>
            </div>
          </form>
        </Modal>

        {/* MODAL 2: ASSIGN GEOGRAPHY */}
        <Modal
          isOpen={showGeoModal}
          onClose={() => setShowGeoModal(false)}
          title="Assign Employee Geographic Scope"
          description="Enforce geographic boundaries for field visits and daily activities."
        >
          <form onSubmit={handleAssignGeography} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Employee ID (UUID)</label>
              <Input
                type="text"
                placeholder="e.g. 20000000-0000-0000-0000-000000000005"
                value={geoEmployeeId}
                onChange={(e) => setGeoEmployeeId(e.target.value)}
                required
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">District</label>
                <select
                  value={geoDistrictId}
                  onChange={(e) => {
                    setGeoDistrictId(e.target.value);
                    setGeoBlockId("");
                  }}
                  className="w-full h-9 text-xs border border-slate-200 rounded-lg px-2 bg-white"
                  required
                >
                  {districts.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.district_name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Block (Optional)</label>
                <select
                  value={geoBlockId}
                  onChange={(e) => setGeoBlockId(e.target.value)}
                  className="w-full h-9 text-xs border border-slate-200 rounded-lg px-2 bg-white"
                >
                  <option value="">All Blocks in District</option>
                  {blocks
                    .filter((b) => b.district_id === geoDistrictId)
                    .map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.block_name}
                      </option>
                    ))}
                </select>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <Button type="button" variant="outline" size="sm" onClick={() => setShowGeoModal(false)}>
                Cancel
              </Button>
              <Button type="submit" size="sm" disabled={isSubmitting}>
                {isSubmitting ? "Assigning..." : "Save Scope"}
              </Button>
            </div>
          </form>
        </Modal>

        {/* MODAL 3: REGISTER COMMUNITY INSTITUTION */}
        <Modal
          isOpen={showInstitutionModal}
          onClose={() => setShowInstitutionModal(false)}
          title="Register Community Institution"
          description="Register a Self Help Group (SHG), Farmer Producer Org (FPO), or Village Org (VO)."
        >
          <form onSubmit={handleCreateInstitution} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Institution Type</label>
                <select
                  value={instType}
                  onChange={(e) => setInstType(e.target.value as CommunityInstitutionType)}
                  className="w-full h-9 text-xs border border-slate-200 rounded-lg px-2 bg-white"
                >
                  <option value="SHG">Self Help Group (SHG)</option>
                  <option value="FPO">Farmer Producer Org (FPO)</option>
                  <option value="VO">Village Org (VO)</option>
                  <option value="FARMER_CLUB">Farmer Club</option>
                  <option value="CLUSTER">Cluster Federation</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Total Members</label>
                <Input
                  type="number"
                  min={1}
                  value={instMembers}
                  onChange={(e) => setInstMembers(parseInt(e.target.value) || 0)}
                  required
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Institution Name</label>
              <Input
                type="text"
                placeholder="e.g. Saraswati Mahila Swayam Sahayata Samuh"
                value={instName}
                onChange={(e) => setInstName(e.target.value)}
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Registration Code</label>
              <Input
                type="text"
                placeholder="e.g. SHG-GJ-DAH-001"
                value={instCode}
                onChange={(e) => setInstCode(e.target.value)}
                required
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Project</label>
                <select
                  value={instProjectId}
                  onChange={(e) => setInstProjectId(e.target.value)}
                  className="w-full h-9 text-xs border border-slate-200 rounded-lg px-2 bg-white"
                >
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.project_name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">District</label>
                <select
                  value={instDistrictId}
                  onChange={(e) => {
                    setInstDistrictId(e.target.value);
                    setInstBlockId("");
                  }}
                  className="w-full h-9 text-xs border border-slate-200 rounded-lg px-2 bg-white"
                >
                  {districts.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.district_name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Block (Optional)</label>
                <select
                  value={instBlockId}
                  onChange={(e) => setInstBlockId(e.target.value)}
                  className="w-full h-9 text-xs border border-slate-200 rounded-lg px-2 bg-white"
                >
                  <option value="">None / Block-level</option>
                  {blocks
                    .filter((b) => b.district_id === instDistrictId)
                    .map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.block_name}
                      </option>
                    ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Formation Date (Optional)</label>
                <Input
                  type="date"
                  value={instFormationDate}
                  onChange={(e) => setInstFormationDate(e.target.value)}
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <Button type="button" variant="outline" size="sm" onClick={() => setShowInstitutionModal(false)}>
                Cancel
              </Button>
              <Button type="submit" size="sm" disabled={isSubmitting}>
                {isSubmitting ? "Registering..." : "Register Institution"}
              </Button>
            </div>
          </form>
        </Modal>

        {/* MODAL 4: REGISTER BENEFICIARY */}
        <Modal
          isOpen={showBeneficiaryModal}
          onClose={() => setShowBeneficiaryModal(false)}
          title="Register Rural Beneficiary"
          description="Complies with rural data protection policy. Non-sensitive operational attributes only."
        >
          <form onSubmit={handleCreateBeneficiary} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Beneficiary Code</label>
                <Input
                  type="text"
                  placeholder="e.g. BEN-GJ-DAH-005"
                  value={benCode}
                  onChange={(e) => setBenCode(e.target.value)}
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name</label>
                <Input
                  type="text"
                  placeholder="e.g. Shantaben Patel"
                  value={benFullName}
                  onChange={(e) => setBenFullName(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Livelihood Category</label>
                <select
                  value={benCategory}
                  onChange={(e) => setBenCategory(e.target.value as BeneficiaryCategory)}
                  className="w-full h-9 text-xs border border-slate-200 rounded-lg px-2 bg-white"
                >
                  <option value="LIVELIHOODS">Livelihoods</option>
                  <option value="AGRICULTURE">Agriculture</option>
                  <option value="LIVESTOCK">Livestock</option>
                  <option value="WATERSHED">Watershed</option>
                  <option value="WOMEN_EMPOWERMENT">Women Empowerment</option>
                  <option value="SKILL_DEVELOPMENT">Skill Development</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Gender</label>
                <select
                  value={benGender}
                  onChange={(e) => setBenGender(e.target.value as BeneficiaryGender)}
                  className="w-full h-9 text-xs border border-slate-200 rounded-lg px-2 bg-white"
                >
                  <option value="FEMALE">Female</option>
                  <option value="MALE">Male</option>
                  <option value="OTHER">Other</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">District</label>
                <select
                  value={benDistrictId}
                  onChange={(e) => {
                    setBenDistrictId(e.target.value);
                    setBenBlockId("");
                  }}
                  className="w-full h-9 text-xs border border-slate-200 rounded-lg px-2 bg-white"
                  required
                >
                  {districts.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.district_name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Block</label>
                <select
                  value={benBlockId}
                  onChange={(e) => setBenBlockId(e.target.value)}
                  className="w-full h-9 text-xs border border-slate-200 rounded-lg px-2 bg-white"
                  required
                >
                  <option value="">Select Block</option>
                  {blocks
                    .filter((b) => b.district_id === benDistrictId)
                    .map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.block_name}
                      </option>
                    ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Community Institution (SHG/FPO)</label>
                <select
                  value={benInstId}
                  onChange={(e) => setBenInstId(e.target.value)}
                  className="w-full h-9 text-xs border border-slate-200 rounded-lg px-2 bg-white"
                >
                  <option value="">Independent Beneficiary</option>
                  {institutions.map((i) => (
                    <option key={i.id} value={i.id}>
                      {i.institution_name} ({i.institution_type})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Contact Phone (Optional)</label>
                <Input
                  type="text"
                  placeholder="+919876543210"
                  value={benContactPhone}
                  onChange={(e) => setBenContactPhone(e.target.value)}
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <Button type="button" variant="outline" size="sm" onClick={() => setShowBeneficiaryModal(false)}>
                Cancel
              </Button>
              <Button type="submit" size="sm" disabled={isSubmitting}>
                {isSubmitting ? "Registering..." : "Save Beneficiary"}
              </Button>
            </div>
          </form>
        </Modal>

        {/* MODAL 5: LINK ACTIVITY TO BENEFICIARY */}
        <Modal
          isOpen={showLinkageModal}
          onClose={() => setShowLinkageModal(false)}
          title="Link Activity to Beneficiary"
          description="Establish auditable connection between a field visit, DAR entry, or training and a beneficiary."
        >
          <form onSubmit={handleLinkActivity} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Activity Type</label>
                <select
                  value={linkActivityType}
                  onChange={(e) => setLinkActivityType(e.target.value as ActivityLinkageType)}
                  className="w-full h-9 text-xs border border-slate-200 rounded-lg px-2 bg-white"
                >
                  <option value="FIELD_VISIT">Field Visit</option>
                  <option value="DAILY_ACTIVITY">Daily Activity (DAR)</option>
                  <option value="TRAINING">Training Session</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Engagement Type</label>
                <select
                  value={linkEngagementType}
                  onChange={(e) => setLinkEngagementType(e.target.value as EngagementType)}
                  className="w-full h-9 text-xs border border-slate-200 rounded-lg px-2 bg-white"
                >
                  <option value="DIRECT_INTERACTION">Direct Interaction</option>
                  <option value="TRAINING_PARTICIPATION">Training Participation</option>
                  <option value="FARM_INPUT_DISTRIBUTION">Farm Input Distribution</option>
                  <option value="SHG_MEETING">SHG Meeting</option>
                  <option value="ADVISORY_SUPPORT">Advisory Support</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Activity ID (UUID)</label>
              <Input
                type="text"
                placeholder="e.g. UUID of Field Visit, Daily Activity, or Training"
                value={linkActivityId}
                onChange={(e) => setLinkActivityId(e.target.value)}
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Select Beneficiary</label>
              <select
                value={linkBeneficiaryId}
                onChange={(e) => setLinkBeneficiaryId(e.target.value)}
                className="w-full h-9 text-xs border border-slate-200 rounded-lg px-2 bg-white"
                required
              >
                <option value="">Select a beneficiary...</option>
                {beneficiaries.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.full_name} ({b.beneficiary_code}) — {b.category}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Notes / Outcomes (Optional)</label>
              <Input
                type="text"
                placeholder="e.g. Conducted vermicompost demo and collected sapling request"
                value={linkNotes}
                onChange={(e) => setLinkNotes(e.target.value)}
              />
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <Button type="button" variant="outline" size="sm" onClick={() => setShowLinkageModal(false)}>
                Cancel
              </Button>
              <Button type="submit" size="sm" disabled={isSubmitting}>
                {isSubmitting ? "Linking..." : "Establish Linkage"}
              </Button>
            </div>
          </form>
        </Modal>
      </AppShell>
    </ProtectedRoute>
  );
}

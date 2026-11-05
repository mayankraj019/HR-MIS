"use client";

import React, { useState, useEffect, useCallback } from "react";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { AppShell } from "@/components/layout/AppShell";
import { useAuth } from "@/context/AuthContext";
import { Card, CardHeader, CardContent, CardFooter } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { GPSLocationCapture, LocationCaptureStatus } from "@/components/forms/GPSLocationCapture";
import { PhotoUploadCapture } from "@/components/forms/PhotoUploadCapture";
import { GPSCoordinate } from "@/types/ui";
import { FieldVisitWithDetails, FieldVisitFilters } from "@/types/fieldVisits";
import { FieldVisitService } from "@/lib/services/fieldVisitService";
import { supabase } from "@/lib/supabase/client";
import {
  Footprints,
  CheckCircle2,
  CloudUpload,
  ShieldCheck,
  MapPin,
  Calendar,
  AlertTriangle,
  Search,
  RotateCcw,
  Check,
  X,
  FileText,
} from "lucide-react";

export default function FieldVisitsPage() {
  const { employee, user } = useAuth();

  // Active view tab
  const [activeTab, setActiveTab] = useState<"record" | "logs">("record");

  // Form Fields
  const [visitDate, setVisitDate] = useState(new Date().toISOString().split("T")[0]);
  const [selectedDistrictId, setSelectedDistrictId] = useState("");
  const [selectedBlockId, setSelectedBlockId] = useState("");
  const [selectedVillageId, setSelectedVillageId] = useState("");
  const [locationName, setLocationName] = useState("");
  const [selectedProjectId, setSelectedProjectId] = useState("");
  const [selectedInstitutionId, setSelectedInstitutionId] = useState("");
  const [beneficiaryDetails, setBeneficiaryDetails] = useState("");
  const [beneficiariesCount, setBeneficiariesCount] = useState("0");
  const [purpose, setPurpose] = useState("");
  const [activity, setActivity] = useState("");
  const [personsMet, setPersonsMet] = useState("");
  const [outcome, setOutcome] = useState("");
  const [photoCaption, setPhotoCaption] = useState("");
  const [selectedPhotoFile, setSelectedPhotoFile] = useState<File | null>(null);

  // GPS State (OPTIONAL)
  const [coordinate, setCoordinate] = useState<GPSCoordinate | null>(null);
  const [locationCaptureStatus, setLocationCaptureStatus] = useState<LocationCaptureStatus>("UNAVAILABLE");

  // Masters
  const [districts, setDistricts] = useState<{ id: string; name: string }[]>([]);
  const [blocks, setBlocks] = useState<{ id: string; district_id: string; name: string }[]>([]);
  const [villages, setVillages] = useState<{ id: string; block_id: string; name: string }[]>([]);
  const [projects, setProjects] = useState<{ id: string; name: string }[]>([]);
  const [institutions, setInstitutions] = useState<{ id: string; name: string; type: string }[]>([]);

  // List & Filter State
  const [visits, setVisits] = useState<FieldVisitWithDetails[]>([]);
  const [isLoadingVisits, setIsLoadingVisits] = useState(false);
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [searchFilter, setSearchFilter] = useState("");

  // Submissions & Feedback
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [notice, setNotice] = useState<{ type: "success" | "warning" | "error"; message: string } | null>(null);

  // Review Modal State
  const [reviewModal, setReviewModal] = useState<{
    isOpen: boolean;
    visitId: string;
    action: "APPROVE" | "REJECT" | "RETURN_FOR_CORRECTION";
    remarks: string;
    isSubmitting: boolean;
  }>({
    isOpen: false,
    visitId: "",
    action: "APPROVE",
    remarks: "",
    isSubmitting: false,
  });

  // Load Geographic Masters
  useEffect(() => {
    async function loadMasters() {
      try {
        const [dRes, bRes, vRes, pRes, iRes] = await Promise.all([
          (supabase as any).from("geographic_districts").select("id, district_name"),
          (supabase as any).from("geographic_blocks").select("id, district_id, block_name"),
          (supabase as any).from("geographic_villages").select("id, block_id, village_name").limit(100),
          (supabase as any).from("projects").select("id, project_name"),
          (supabase as any).from("community_institutions").select("id, institution_name, institution_type").limit(100),
        ]);

        if (dRes.data) {
          setDistricts(dRes.data.map((d: any) => ({ id: d.id, name: d.district_name })));
          if (dRes.data.length > 0) {
            setSelectedDistrictId((prev) => prev || employee?.home_district_id || dRes.data[0].id);
          }
        }
        if (bRes.data) {
          setBlocks(bRes.data.map((b: any) => ({ id: b.id, district_id: b.district_id, name: b.block_name })));
        }
        if (vRes.data) {
          setVillages(vRes.data.map((v: any) => ({ id: v.id, block_id: v.block_id, name: v.village_name })));
        }
        if (pRes.data) {
          setProjects(pRes.data.map((p: any) => ({ id: p.id, name: p.project_name })));
          if (pRes.data.length > 0) setSelectedProjectId(pRes.data[0].id);
        }
        if (iRes.data) {
          setInstitutions(iRes.data.map((i: any) => ({ id: i.id, name: i.institution_name, type: i.institution_type })));
        }
      } catch {
        // Fallback for offline / disconnected
      }
    }
    loadMasters();
  }, [employee]);

  // Filter blocks by selected district
  const filteredBlocks = blocks.filter((b) => !selectedDistrictId || b.district_id === selectedDistrictId);

  // Set default block if none selected
  useEffect(() => {
    if (filteredBlocks.length > 0 && !selectedBlockId) {
      setSelectedBlockId(filteredBlocks[0].id);
    }
  }, [filteredBlocks, selectedBlockId]);

  // Filter villages by selected block
  const filteredVillages = villages.filter((v) => !selectedBlockId || v.block_id === selectedBlockId);

  // Load Visit History
  const fetchVisits = useCallback(async () => {
    setIsLoadingVisits(true);
    try {
      const filters: FieldVisitFilters = {};
      if (statusFilter !== "ALL") {
        filters.approvalStatus = statusFilter as any;
      }
      if (searchFilter.trim()) {
        filters.searchQuery = searchFilter.trim();
      }
      const data = await FieldVisitService.getFieldVisits(filters);
      setVisits(data);
    } catch {
      // In offline or staging mode
    } finally {
      setIsLoadingVisits(false);
    }
  }, [statusFilter, searchFilter]);

  useEffect(() => {
    if (activeTab === "logs") {
      fetchVisits();
    }
  }, [activeTab, fetchVisits]);

  // Handle Form Submission
  const handleSubmit = async (approvalStatus: "DRAFT" | "SUBMITTED" = "SUBMITTED") => {
    if (!employee || !user) return;

    if (!purpose.trim() || !activity.trim() || !personsMet.trim() || !outcome.trim()) {
      setNotice({
        type: "warning",
        message: "Please complete all mandatory visit documentation fields (Purpose, Activity, People Met, Outcome).",
      });
      return;
    }

    if (!selectedVillageId && !locationName.trim()) {
      setNotice({
        type: "warning",
        message: "Please select a village or enter a specific location name.",
      });
      return;
    }

    setIsSubmitting(true);
    setNotice(null);

    const targetDistrict = selectedDistrictId || employee.home_district_id || "a0000000-0000-0000-0000-000000000001";
    const targetBlock = selectedBlockId || filteredBlocks[0]?.id || "b0000000-0000-0000-0000-000000000001";

    try {
      const result = await FieldVisitService.recordFieldVisit(
        {
          employeeId: employee.id,
          projectId: selectedProjectId || undefined,
          visitDate,
          districtId: targetDistrict,
          blockId: targetBlock,
          villageId: selectedVillageId || null,
          locationName: locationName.trim() || null,
          purpose: purpose.trim(),
          activityUndertaken: activity.trim(),
          communityInstitutionId: selectedInstitutionId || null,
          beneficiaryDetails: beneficiaryDetails.trim() || null,
          beneficiariesMetCount: parseInt(beneficiariesCount, 10) || 0,
          personsMet: personsMet.trim(),
          outcome: outcome.trim(),
          latitude: coordinate ? coordinate.latitude : null,
          longitude: coordinate ? coordinate.longitude : null,
          accuracyRadiusMeters: coordinate ? coordinate.accuracyMeters : 0,
          locationCaptureStatus,
          photoFile: selectedPhotoFile,
          photoCaption: photoCaption.trim() || null,
          approvalStatus,
        },
        user.id
      );

      // Reset form
      setPurpose("");
      setActivity("");
      setPersonsMet("");
      setOutcome("");
      setLocationName("");
      setBeneficiaryDetails("");
      setBeneficiariesCount("0");
      setPhotoCaption("");
      setSelectedPhotoFile(null);
      setCoordinate(null);
      setLocationCaptureStatus("UNAVAILABLE");

      if (result.isQueuedOffline) {
        setNotice({
          type: "warning",
          message: "Field visit saved offline in local storage. Will automatically synchronize when online.",
        });
      } else {
        setNotice({
          type: "success",
          message:
            approvalStatus === "DRAFT"
              ? "Draft field visit saved successfully."
              : "Field visit recorded and submitted to line manager successfully.",
        });
      }
    } catch (err: unknown) {
      setNotice({
        type: "error",
        message: err instanceof Error ? err.message : "Failed to save field visit.",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  // Handle Review Execution
  const handleExecuteReview = async () => {
    if (!employee || !reviewModal.visitId) return;

    if (
      (reviewModal.action === "REJECT" || reviewModal.action === "RETURN_FOR_CORRECTION") &&
      reviewModal.remarks.trim().length < 5
    ) {
      alert("Mandatory Remarks Policy: Rejections and Return-for-Correction require at least 5 characters of instructions.");
      return;
    }

    setReviewModal((prev) => ({ ...prev, isSubmitting: true }));

    try {
      await FieldVisitService.reviewFieldVisit(
        {
          visitId: reviewModal.visitId,
          reviewerEmployeeId: employee.id,
          action: reviewModal.action,
          remarks: reviewModal.remarks.trim(),
        },
        employee.id
      );

      setReviewModal({
        isOpen: false,
        visitId: "",
        action: "APPROVE",
        remarks: "",
        isSubmitting: false,
      });

      fetchVisits();
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Failed to review field visit.");
      setReviewModal((prev) => ({ ...prev, isSubmitting: false }));
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "APPROVED":
        return <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#F0FDF4] text-[#15803D] border border-[#BBF7D0]">APPROVED</span>;
      case "SUBMITTED":
        return <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#EFF6FF] text-[#1D4ED8] border border-[#BFDBFE]">SUBMITTED</span>;
      case "RETURNED_FOR_CORRECTION":
        return <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#FFFBEB] text-[#B45309] border border-[#FDE68A]">RETURNED</span>;
      case "REJECTED":
        return <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#FEF2F2] text-[#B91C1C] border border-[#FECACA]">REJECTED</span>;
      case "DRAFT":
        return <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#F1F5F9] text-[#475569] border border-[#E2E8F0]">DRAFT</span>;
      default:
        return <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-gray-100 text-gray-700">{status}</span>;
    }
  };

  const isManager =
    employee &&
    ["BLOCK_MANAGER", "DISTRICT_MANAGER", "PROGRAMME_MANAGER", "STATE_MANAGER", "SUPER_ADMIN"].includes(
      employee.primary_role
    );

  return (
    <ProtectedRoute
      allowedRoles={[
        "EMPLOYEE",
        "BLOCK_MANAGER",
        "DISTRICT_MANAGER",
        "PROGRAMME_MANAGER",
        "STATE_MANAGER",
        "SUPER_ADMIN",
      ]}
    >
      <AppShell pageTitle="Field Visits Logging">
        <div className="space-y-6 max-w-4xl mx-auto">
          {/* Header Banner */}
          <div className="bg-white border border-[#CBD5E1] rounded-2xl p-6 shadow-sm">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-sky-50 text-sky-700 flex items-center justify-center">
                  <Footprints className="w-5 h-5" />
                </div>
                <div>
                  <h1 className="text-base font-bold text-[#122F53]">Field Visit Evidence Log</h1>
                  <p className="text-xs text-[#64748B]">
                    Record on-ground village and community visits with optional GPS & photo evidence.
                  </p>
                </div>
              </div>

              {/* View Switcher Tabs */}
              <div className="flex bg-[#F1F5F9] p-1 rounded-xl self-start sm:self-auto border border-[#E2E8F0]">
                <button
                  type="button"
                  onClick={() => setActiveTab("record")}
                  className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-all ${
                    activeTab === "record"
                      ? "bg-white text-[#122F53] shadow-sm"
                      : "text-[#64748B] hover:text-[#122F53]"
                  }`}
                >
                  Record Visit
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab("logs")}
                  className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-all flex items-center gap-1.5 ${
                    activeTab === "logs"
                      ? "bg-white text-[#122F53] shadow-sm"
                      : "text-[#64748B] hover:text-[#122F53]"
                  }`}
                >
                  <FileText className="w-3.5 h-3.5" />
                  Visit Logs & Approvals
                </button>
              </div>
            </div>
          </div>

          {/* User Feedback Notice */}
          {notice && (
            <div
              className={`p-4 rounded-xl text-xs flex items-start gap-2.5 border ${
                notice.type === "success"
                  ? "bg-[#F0FDF4] border-[#BBF7D0] text-[#166534]"
                  : notice.type === "error"
                  ? "bg-[#FEF2F2] border-[#FECACA] text-[#B91C1C]"
                  : "bg-[#FFFBEB] border-[#FDE68A] text-[#92400E]"
              }`}
            >
              {notice.type === "success" ? (
                <CheckCircle2 className="w-4 h-4 text-[#15803D] mt-0.5 shrink-0" />
              ) : notice.type === "error" ? (
                <AlertTriangle className="w-4 h-4 text-[#B91C1C] mt-0.5 shrink-0" />
              ) : (
                <CloudUpload className="w-4 h-4 text-[#B45309] mt-0.5 shrink-0" />
              )}
              <div className="leading-relaxed flex-1">{notice.message}</div>
              <button
                type="button"
                onClick={() => setNotice(null)}
                className="text-gray-400 hover:text-gray-600 font-bold ml-2"
              >
                ×
              </button>
            </div>
          )}

          {/* ================================================================ */}
          {/* TAB 1: RECORD VISIT FORM */}
          {/* ================================================================ */}
          {activeTab === "record" && (
            <Card className="border-[#CBD5E1]">
              <CardHeader>
                <h2 className="text-sm font-bold text-[#122F53]">Field Visit Verification Form</h2>
                <p className="text-xs text-[#64748B]">
                  Link field activity to appropriate project, geographic units, and community institutions.
                </p>
              </CardHeader>

              <form onSubmit={(e) => { e.preventDefault(); handleSubmit("SUBMITTED"); }}>
                <CardContent className="space-y-4">
                  {/* Row 1: Date & Project */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <Input
                      label="Visit Date"
                      type="date"
                      value={visitDate}
                      onChange={(e) => setVisitDate(e.target.value)}
                      requiredIndicator
                    />

                    <div>
                      <label className="text-xs font-semibold text-[#122F53] block mb-1.5">
                        Project / Programme <span className="text-[#B91C1C] font-bold">*</span>
                      </label>
                      <Select
                        value={selectedProjectId}
                        onChange={(e) => setSelectedProjectId(e.target.value)}
                        className="w-full text-xs"
                      >
                        {projects.map((p) => (
                          <option key={p.id} value={p.id}>{p.name}</option>
                        ))}
                      </Select>
                    </div>
                  </div>

                  {/* Row 2: Geography (District & Block) */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="text-xs font-semibold text-[#122F53] block mb-1.5">
                        District <span className="text-[#B91C1C] font-bold">*</span>
                      </label>
                      <Select
                        value={selectedDistrictId}
                        onChange={(e) => setSelectedDistrictId(e.target.value)}
                        className="w-full text-xs"
                      >
                        {districts.map((d) => (
                          <option key={d.id} value={d.id}>{d.name}</option>
                        ))}
                      </Select>
                    </div>

                    <div>
                      <label className="text-xs font-semibold text-[#122F53] block mb-1.5">
                        Block <span className="text-[#B91C1C] font-bold">*</span>
                      </label>
                      <Select
                        value={selectedBlockId}
                        onChange={(e) => setSelectedBlockId(e.target.value)}
                        className="w-full text-xs"
                      >
                        {filteredBlocks.map((b) => (
                          <option key={b.id} value={b.id}>{b.name}</option>
                        ))}
                      </Select>
                    </div>
                  </div>

                  {/* Row 3: Village & Free-Text Location */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="text-xs font-semibold text-[#122F53] block mb-1.5">
                        Master Village (Optional)
                      </label>
                      <Select
                        value={selectedVillageId}
                        onChange={(e) => setSelectedVillageId(e.target.value)}
                        className="w-full text-xs"
                      >
                        <option value="">-- Select Village from Master --</option>
                        {filteredVillages.map((v) => (
                          <option key={v.id} value={v.id}>{v.name}</option>
                        ))}
                      </Select>
                    </div>

                    <Input
                      label="Location / Village Name"
                      placeholder="e.g. Village Ambaji, Cluster Phala, Nursery Site"
                      value={locationName}
                      onChange={(e) => setLocationName(e.target.value)}
                      helperText="Specify if village is not in master list or visit occurred at a hamlet"
                    />
                  </div>

                  {/* Row 4: Community Institution & Beneficiaries */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 p-3.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl">
                    <div>
                      <label className="text-xs font-semibold text-[#122F53] block mb-1.5">
                        Community Institution
                      </label>
                      <Select
                        value={selectedInstitutionId}
                        onChange={(e) => setSelectedInstitutionId(e.target.value)}
                        className="w-full text-xs"
                      >
                        <option value="">-- None / General Public --</option>
                        {institutions.map((i) => (
                          <option key={i.id} value={i.id}>{i.name} ({i.type})</option>
                        ))}
                      </Select>
                    </div>

                    <Input
                      label="Beneficiaries / Group Met"
                      placeholder="e.g. 15 SHG women, WADI farmer cohort"
                      value={beneficiaryDetails}
                      onChange={(e) => setBeneficiaryDetails(e.target.value)}
                    />

                    <Input
                      label="Beneficiaries Count"
                      type="number"
                      min="0"
                      value={beneficiariesCount}
                      onChange={(e) => setBeneficiariesCount(e.target.value)}
                    />
                  </div>

                  {/* Row 5: Purpose & Activity */}
                  <Input
                    label="Visit Purpose"
                    placeholder="e.g. SHG group mobilization, nursery inspection, drip irrigation verification"
                    value={purpose}
                    onChange={(e) => setPurpose(e.target.value)}
                    requiredIndicator
                  />

                  <Input
                    label="Activity Undertaken"
                    placeholder="e.g. Facilitated monthly SHG savings meeting and audited passbooks"
                    value={activity}
                    onChange={(e) => setActivity(e.target.value)}
                    requiredIndicator
                  />

                  {/* Row 6: Stakeholders Met & Outcome */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <Input
                      label="Persons / Stakeholders Met"
                      placeholder="e.g. Sarpanch, SHG President Smt. Shantaben, 12 farmers"
                      value={personsMet}
                      onChange={(e) => setPersonsMet(e.target.value)}
                      requiredIndicator
                    />

                    <Input
                      label="Key Outcome / Next Steps"
                      placeholder="e.g. Approved 4 micro-irrigation applications, next audit on 15 Nov"
                      value={outcome}
                      onChange={(e) => setOutcome(e.target.value)}
                      requiredIndicator
                    />
                  </div>

                  {/* Section: Optional Mobile Evidence (GPS & Photo) */}
                  <div className="pt-2 space-y-4 border-t border-[#E2E8F0]">
                    <div className="text-xs font-bold text-[#122F53] flex items-center gap-2">
                      <MapPin className="w-4 h-4 text-sky-600" />
                      Location & Photo Verification (Optional)
                    </div>

                    <GPSLocationCapture
                      label="Field GPS Location Evidence"
                      required={false}
                      onLocationCaptured={(coord) => setCoordinate(coord)}
                      onStatusChanged={(st) => setLocationCaptureStatus(st)}
                    />

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <PhotoUploadCapture
                        label="Field Visit Photograph (Optional)"
                        helperText="Where authorized & culturally appropriate (Max 1MB)"
                        onPhotoSelected={(file) => setSelectedPhotoFile(file)}
                      />

                      <Input
                        label="Photograph Caption"
                        placeholder="e.g. Farmer demonstration plot in Limkheda"
                        value={photoCaption}
                        onChange={(e) => setPhotoCaption(e.target.value)}
                      />
                    </div>
                  </div>
                </CardContent>

                <CardFooter className="bg-[#F8FAFC] border-t border-[#E2E8F0] p-4 flex items-center justify-between gap-3">
                  <Button
                    type="button"
                    variant="outline"
                    disabled={isSubmitting}
                    onClick={() => handleSubmit("DRAFT")}
                    className="text-xs h-9"
                  >
                    Save as Draft
                  </Button>

                  <Button
                    type="submit"
                    variant="primary"
                    disabled={isSubmitting}
                    className="bg-[#122F53] hover:bg-[#0E2542] text-white text-xs h-9 px-4 gap-1.5"
                  >
                    <CheckCircle2 className="w-4 h-4" /> Submit Field Visit Record
                  </Button>
                </CardFooter>
              </form>
            </Card>
          )}

          {/* ================================================================ */}
          {/* TAB 2: VISIT LOGS & APPROVALS */}
          {/* ================================================================ */}
          {activeTab === "logs" && (
            <div className="space-y-4">
              {/* Filter bar */}
              <div className="bg-white border border-[#CBD5E1] rounded-xl p-4 flex flex-col sm:flex-row items-center justify-between gap-3 shadow-sm">
                <div className="flex items-center gap-2 w-full sm:w-auto">
                  <Search className="w-4 h-4 text-[#64748B]" />
                  <input
                    type="text"
                    placeholder="Search visits, villages, institutions..."
                    value={searchFilter}
                    onChange={(e) => setSearchFilter(e.target.value)}
                    className="text-xs bg-transparent border-0 focus:outline-none w-full sm:w-64 text-[#122F53]"
                  />
                </div>

                <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
                  <span className="text-[11px] font-semibold text-[#64748B]">Status:</span>
                  <Select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    className="text-xs py-1 px-2.5 h-8"
                  >
                    <option value="ALL">All Records</option>
                    <option value="SUBMITTED">Submitted</option>
                    <option value="APPROVED">Approved</option>
                    <option value="RETURNED_FOR_CORRECTION">Returned</option>
                    <option value="REJECTED">Rejected</option>
                    <option value="DRAFT">Draft</option>
                  </Select>

                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={fetchVisits}
                    className="h-8 px-2.5"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </Button>
                </div>
              </div>

              {/* Records List */}
              {isLoadingVisits ? (
                <div className="p-8 text-center text-xs text-[#64748B] bg-white rounded-xl border border-[#CBD5E1]">
                  Loading field visits...
                </div>
              ) : visits.length === 0 ? (
                <div className="p-8 text-center text-xs text-[#64748B] bg-white rounded-xl border border-[#CBD5E1]">
                  No field visit records found matching your filters.
                </div>
              ) : (
                <div className="space-y-3">
                  {visits.map((visit) => {
                    const isOwnRecord = employee?.id === visit.employee_id;
                    const canReview = isManager && !isOwnRecord && visit.approval_status === "SUBMITTED";

                    return (
                      <div
                        key={visit.id}
                        className="bg-white border border-[#CBD5E1] rounded-xl p-4 shadow-sm hover:border-[#87CEEB] transition-all space-y-3"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#F1F5F9] pb-3">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-bold text-[#122F53] flex items-center gap-1.5">
                              <Calendar className="w-3.5 h-3.5 text-sky-600" />
                              {visit.visit_date}
                            </span>
                            <span className="text-xs text-[#64748B]">•</span>
                            <span className="text-xs font-medium text-[#475569]">
                              {visit.employee?.full_name || "Employee"} ({visit.employee?.employee_code || "Code"})
                            </span>
                          </div>

                          <div className="flex items-center gap-2">
                            {getStatusBadge(visit.approval_status)}
                            {isOwnRecord && (
                              <span className="text-[10px] font-semibold text-[#64748B] bg-[#F1F5F9] px-2 py-0.5 rounded">
                                Self
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Visit Core Details */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                          <div>
                            <span className="text-[#64748B]">Location:</span>{" "}
                            <strong className="text-[#122F53]">
                              {visit.village?.village_name || visit.location_name || "Field Site"}
                            </strong>
                            <span className="text-[#64748B] ml-1">
                              ({visit.block?.block_name || "Block"}, {visit.district?.district_name || "District"})
                            </span>
                          </div>

                          {visit.community_institution && (
                            <div>
                              <span className="text-[#64748B]">Institution:</span>{" "}
                              <strong className="text-[#122F53]">
                                {visit.community_institution.institution_name}
                              </strong>{" "}
                              <span className="text-[10px] text-sky-700 font-semibold bg-sky-50 px-1.5 py-0.5 rounded">
                                {visit.community_institution.institution_type}
                              </span>
                            </div>
                          )}

                          <div className="sm:col-span-2">
                            <span className="text-[#64748B]">Purpose:</span>{" "}
                            <span className="text-[#122F53] font-medium">{visit.purpose}</span>
                          </div>

                          <div className="sm:col-span-2">
                            <span className="text-[#64748B]">Activity Undertaken:</span>{" "}
                            <span className="text-[#334155]">{visit.activity_undertaken}</span>
                          </div>

                          <div>
                            <span className="text-[#64748B]">Stakeholders Met:</span>{" "}
                            <span className="text-[#334155]">{visit.persons_met}</span>
                          </div>

                          <div>
                            <span className="text-[#64748B]">Outcome:</span>{" "}
                            <span className="text-[#15803D] font-medium">{visit.outcome}</span>
                          </div>
                        </div>

                        {/* Evidence & Remarks Strip */}
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#F1F5F9] text-[11px] text-[#64748B]">
                          <div className="flex items-center gap-3">
                            {visit.latitude && visit.longitude ? (
                              <span className="flex items-center gap-1 text-[#15803D] font-mono">
                                <MapPin className="w-3.5 h-3.5" />
                                {Number(visit.latitude).toFixed(4)}°, {Number(visit.longitude).toFixed(4)}°
                              </span>
                            ) : (
                              <span className="text-[#94A3B8] italic">No GPS coordinates</span>
                            )}

                            {visit.photo_storage_path && (
                              <span className="text-sky-700 bg-sky-50 px-2 py-0.5 rounded font-medium">
                                📷 Photo Attached
                              </span>
                            )}
                          </div>

                          {visit.review_remarks && (
                            <div className="text-[11px]">
                              <span className="text-[#64748B]">Remarks:</span>{" "}
                              <span className="italic text-[#122F53]">&ldquo;{visit.review_remarks}&rdquo;</span>
                            </div>
                          )}

                          {/* Review Action Buttons for Managers */}
                          {canReview && (
                            <div className="flex items-center gap-1.5 ml-auto">
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() =>
                                  setReviewModal({
                                    isOpen: true,
                                    visitId: visit.id,
                                    action: "APPROVE",
                                    remarks: "Approved",
                                    isSubmitting: false,
                                  })
                                }
                                className="h-7 text-[11px] bg-[#F0FDF4] hover:bg-[#DCFCE7] text-[#15803D] border-[#BBF7D0] px-2.5"
                              >
                                <Check className="w-3.5 h-3.5 mr-1" /> Approve
                              </Button>

                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() =>
                                  setReviewModal({
                                    isOpen: true,
                                    visitId: visit.id,
                                    action: "RETURN_FOR_CORRECTION",
                                    remarks: "",
                                    isSubmitting: false,
                                  })
                                }
                                className="h-7 text-[11px] bg-[#FFFBEB] hover:bg-[#FEF3C7] text-[#B45309] border-[#FDE68A] px-2.5"
                              >
                                Return
                              </Button>

                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() =>
                                  setReviewModal({
                                    isOpen: true,
                                    visitId: visit.id,
                                    action: "REJECT",
                                    remarks: "",
                                    isSubmitting: false,
                                  })
                                }
                                className="h-7 text-[11px] bg-[#FEF2F2] hover:bg-[#FEE2E2] text-[#B91C1C] border-[#FECACA] px-2.5"
                              >
                                <X className="w-3.5 h-3.5 mr-1" /> Reject
                              </Button>
                            </div>
                          )}

                          {isManager && isOwnRecord && visit.approval_status === "SUBMITTED" && (
                            <span className="text-[10px] text-[#64748B] italic">
                              Separation of duties: Awaiting supervisor approval
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Idempotency & Sync Security Footnote */}
          <div className="p-4 bg-[#EFF6FF] border border-[#BFDBFE] rounded-xl text-[11px] text-[#1E40AF] flex items-start gap-2.5">
            <ShieldCheck className="w-4 h-4 text-[#1D4ED8] mt-0.5 shrink-0" />
            <div>
              <strong>Duplicate Prevention & Verification:</strong> Field visits are cross-verified against
              approved Tour Reports and active daily visits. Unique client mutation keys ensure seamless offline-to-online
              resilience without duplicate server records.
            </div>
          </div>

          {/* ================================================================ */}
          {/* MANAGER REVIEW MODAL */}
          {/* ================================================================ */}
          {reviewModal.isOpen && (
            <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
              <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl space-y-4 border border-[#CBD5E1]">
                <h3 className="text-sm font-bold text-[#122F53]">
                  {reviewModal.action === "APPROVE"
                    ? "Approve Field Visit"
                    : reviewModal.action === "REJECT"
                    ? "Reject Field Visit"
                    : "Return Field Visit for Correction"}
                </h3>

                <p className="text-xs text-[#64748B]">
                  {reviewModal.action === "APPROVE"
                    ? "Confirm verification of on-ground field visit outcomes and evidence."
                    : "Mandatory instructions/remarks are required for audit trail."}
                </p>

                <div>
                  <label className="text-xs font-semibold text-[#122F53] block mb-1.5">
                    Review Remarks {reviewModal.action !== "APPROVE" && <span className="text-[#B91C1C]">*</span>}
                  </label>
                  <textarea
                    rows={3}
                    placeholder={
                      reviewModal.action === "APPROVE"
                        ? "Optional remarks (defaults to 'Approved')"
                        : "State reason for rejection or amendments required (min 5 chars)..."
                    }
                    value={reviewModal.remarks}
                    onChange={(e) => setReviewModal((prev) => ({ ...prev, remarks: e.target.value }))}
                    className="w-full text-xs p-2.5 border border-[#CBD5E1] rounded-xl focus:outline-none focus:border-[#87CEEB]"
                  />
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={reviewModal.isSubmitting}
                    onClick={() =>
                      setReviewModal({
                        isOpen: false,
                        visitId: "",
                        action: "APPROVE",
                        remarks: "",
                        isSubmitting: false,
                      })
                    }
                  >
                    Cancel
                  </Button>

                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    isLoading={reviewModal.isSubmitting}
                    onClick={handleExecuteReview}
                    className={
                      reviewModal.action === "APPROVE"
                        ? "bg-[#15803D] hover:bg-[#166534] text-white"
                        : reviewModal.action === "REJECT"
                        ? "bg-[#B91C1C] hover:bg-[#991B1B] text-white"
                        : "bg-[#B45309] hover:bg-[#92400E] text-white"
                    }
                  >
                    Confirm {reviewModal.action.replace(/_/g, " ")}
                  </Button>
                </div>
              </div>
            </div>
          )}
        </div>
      </AppShell>
    </ProtectedRoute>
  );
}

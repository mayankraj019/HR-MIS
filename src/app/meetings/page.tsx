"use client";

import React, { useState, useEffect, useCallback } from "react";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { AppShell } from "@/components/layout/AppShell";
import { useAuth } from "@/context/AuthContext";
import { Card, CardContent } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import {
  CalendarDays,
  CalendarClock,
  Users,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Search,
  Plus,
  RefreshCw,
  Eye,
  CheckSquare,
  Building,
  MapPin,
  AlertCircle,
  RotateCcw,
} from "lucide-react";
import { MeetingService } from "@/lib/services/meetingService";
import { ProgrammeService } from "@/lib/services/programmeService";
import { supabase } from "@/lib/supabase/client";
import {
  MeetingRecord,
  MeetingParticipantRecord,
  MeetingActionItemRecord,
  MeetingHistoryRecord,
  MeetingType,
  MeetingMode,
  ParticipantType,
  ActionItemPriority,
  ActionItemStatus,
  CreateMeetingPayload,
  CreateMeetingParticipantPayload,
  CreateActionItemPayload,
  MeetingSummaryMetrics,
} from "@/types/meeting";

const MANAGER_ROLES = new Set([
  "SUPER_ADMIN",
  "STATE_MANAGER",
  "PROGRAMME_MANAGER",
  "DISTRICT_MANAGER",
  "BLOCK_MANAGER",
]);

export default function MeetingsPage() {
  const { employee, role, activeRole } = useAuth();
  const currentRole = (activeRole || role || "EMPLOYEE") as string;
  const isManager = MANAGER_ROLES.has(currentRole);

  // Active Tab
  const [activeTab, setActiveTab] = useState<"meetings" | "actions">("meetings");

  // Core Data
  const [meetings, setMeetings] = useState<MeetingRecord[]>([]);
  const [actionItems, setActionItems] = useState<MeetingActionItemRecord[]>([]);
  const [metrics, setMetrics] = useState<MeetingSummaryMetrics>({
    total_meetings: 0,
    internal_meetings: 0,
    external_meetings: 0,
    scheduled_meetings: 0,
    completed_meetings: 0,
    total_action_items: 0,
    open_action_items: 0,
    overdue_action_items: 0,
    completed_action_items: 0,
  });

  // Reference Masters
  const [projects, setProjects] = useState<Array<{ id: string; project_code: string; project_name: string }>>([]);
  const [districts, setDistricts] = useState<Array<{ id: string; district_name: string }>>([]);
  const [blocks, setBlocks] = useState<Array<{ id: string; block_name: string; district_id: string }>>([]);
  const [employeesList, setEmployeesList] = useState<Array<{ id: string; full_name: string; employee_code: string }>>([]);

  // Filters
  const [meetingTypeFilter, setMeetingTypeFilter] = useState<string>("ALL");
  const [meetingStatusFilter, setMeetingStatusFilter] = useState<string>("ALL");
  const [meetingSearch, setMeetingSearch] = useState("");

  const [actionStatusFilter, setActionStatusFilter] = useState<string>("ALL");
  const [actionPriorityFilter, setActionPriorityFilter] = useState<string>("ALL");
  const [actionMyOnly, setActionMyOnly] = useState(false);
  const [actionOverdueOnly, setActionOverdueOnly] = useState(false);

  // Selected Meeting Details Modal
  const [selectedMeeting, setSelectedMeeting] = useState<MeetingRecord | null>(null);
  const [selectedMeetingParticipants, setSelectedMeetingParticipants] = useState<MeetingParticipantRecord[]>([]);
  const [selectedMeetingActions, setSelectedMeetingActions] = useState<MeetingActionItemRecord[]>([]);
  const [selectedMeetingHistory, setSelectedMeetingHistory] = useState<MeetingHistoryRecord[]>([]);
  const [activeModalTab, setActiveModalTab] = useState<"details" | "participants" | "actions" | "history">("details");

  // Creation & Action Modals
  const [showCreateMeetingModal, setShowCreateMeetingModal] = useState(false);
  const [showAddParticipantModal, setShowAddParticipantModal] = useState(false);
  const [showAddActionModal, setShowAddActionModal] = useState(false);
  const [showCloseMeetingModal, setShowCloseMeetingModal] = useState(false);
  const [showReopenMeetingModal, setShowReopenMeetingModal] = useState(false);
  const [showUpdateActionModal, setShowUpdateActionModal] = useState(false);
  const [targetActionItem, setTargetActionItem] = useState<MeetingActionItemRecord | null>(null);

  // Form States - Create Meeting
  const [formMeetingType, setFormMeetingType] = useState<MeetingType>("INTERNAL");
  const [formTitle, setFormTitle] = useState("");
  const [formScheduledAt, setFormScheduledAt] = useState("");
  const [formDurationMinutes, setFormDurationMinutes] = useState(60);
  const [formMode, setFormMode] = useState<MeetingMode>("IN_PERSON");
  const [formLocation, setFormLocation] = useState("");
  const [formProjectId, setFormProjectId] = useState("");
  const [formDistrictId, setFormDistrictId] = useState("");
  const [formBlockId, setFormBlockId] = useState("");
  const [formPurpose, setFormPurpose] = useState("");
  const [formAgenda, setFormAgenda] = useState("");

  // Form States - Add Participant
  const [formParticipantType, setFormParticipantType] = useState<ParticipantType>("INTERNAL");
  const [formParticipantEmpId, setFormParticipantEmpId] = useState("");
  const [formParticipantName, setFormParticipantName] = useState("");
  const [formParticipantOrg, setFormParticipantOrg] = useState("");
  const [formParticipantDesig, setFormParticipantDesig] = useState("");
  const [formParticipantPhone, setFormParticipantPhone] = useState("");
  const [formParticipantEmail, setFormParticipantEmail] = useState("");

  // Form States - Add Action Item
  const [formActionDescription, setFormActionDescription] = useState("");
  const [formActionAssignedEmpId, setFormActionAssignedEmpId] = useState("");
  const [formActionDueDate, setFormActionDueDate] = useState("");
  const [formActionPriority, setFormActionPriority] = useState<ActionItemPriority>("MEDIUM");

  // Form States - Meeting Closure / Reopen
  const [formClosureNotes, setFormClosureNotes] = useState("");
  const [formReopeningNotes, setFormReopeningNotes] = useState("");

  // Form States - Update Action Item
  const [formUpdateActionStatus, setFormUpdateActionStatus] = useState<ActionItemStatus>("IN_PROGRESS");
  const [formUpdateActionProgressNotes, setFormUpdateActionProgressNotes] = useState("");
  const [formUpdateActionCompletionNotes, setFormUpdateActionCompletionNotes] = useState("");

  // Loading & Feedback
  const [isLoading, setIsLoading] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Fetch Master Data
  const loadMasterData = useCallback(async () => {
    try {
      const [pList, dList, bList] = await Promise.all([
        ProgrammeService.getProjects(),
        ProgrammeService.getDistricts(),
        ProgrammeService.getBlocks(),
      ]);
      setProjects(pList);
      setDistricts(dList);
      setBlocks(bList);

      if (pList.length > 0 && !formProjectId) setFormProjectId(pList[0].id);
      if (dList.length > 0 && !formDistrictId) setFormDistrictId(dList[0].id);

      // Fetch employees for assignment
      const { data: emps } = await (supabase as any)
        .from("employees")
        .select("id, full_name, employee_code")
        .eq("is_active", true)
        .order("full_name", { ascending: true });

      if (emps) {
        setEmployeesList(emps);
        if (emps.length > 0) {
          setFormParticipantEmpId(emps[0].id);
          setFormActionAssignedEmpId(emps[0].id);
        }
      }
    } catch (err: any) {
      console.error("Error loading master data:", err);
    }
  }, [formProjectId, formDistrictId]);

  // Load Meetings & Actions
  const loadData = useCallback(async () => {
    setIsLoading(true);
    setErrorMessage(null);
    try {
      const [meetingsData, actionsData, metricsData] = await Promise.all([
        MeetingService.getMeetings(),
        MeetingService.getActionItems(),
        MeetingService.getDashboardMetrics(),
      ]);

      setMeetings(meetingsData);
      setActionItems(actionsData);
      setMetrics(metricsData);
    } catch (err: any) {
      setErrorMessage(err.message || "Failed to load meetings data");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadMasterData();
    loadData();
  }, [loadMasterData, loadData]);

  // Load Single Meeting Details
  const handleOpenMeetingDetails = async (meeting: MeetingRecord) => {
    setSelectedMeeting(meeting);
    setActiveModalTab("details");
    try {
      const details = await MeetingService.getMeetingById(meeting.id);
      setSelectedMeeting(details.meeting);
      setSelectedMeetingParticipants(details.participants);
      setSelectedMeetingActions(details.actionItems);
      setSelectedMeetingHistory(details.history);
    } catch (err: any) {
      setErrorMessage(err.message || "Failed to load meeting details");
    }
  };

  // Create Meeting
  const handleCreateMeeting = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formTitle.trim()) {
      setErrorMessage("Please enter a meeting title.");
      return;
    }
    if (!formScheduledAt) {
      setErrorMessage("Please select meeting scheduled date and time.");
      return;
    }

    setIsSubmitting(true);
    setErrorMessage(null);
    try {
      const payload: CreateMeetingPayload = {
        meeting_type: formMeetingType,
        title: formTitle.trim(),
        scheduled_at: new Date(formScheduledAt).toISOString(),
        duration_minutes: Number(formDurationMinutes) || null,
        meeting_mode: formMode,
        location: formLocation.trim() || null,
        project_id: formProjectId,
        district_id: formDistrictId,
        block_id: formBlockId || null,
        purpose: formPurpose.trim() || null,
        agenda: formAgenda.trim() || null,
        created_by_id: employee?.id,
      };

      await MeetingService.createMeeting(payload, employee?.id);
      setSuccessMessage("Meeting created and scheduled successfully.");
      setShowCreateMeetingModal(false);
      resetCreateMeetingForm();
      await loadData();
    } catch (err: any) {
      setErrorMessage(err.message || "Failed to schedule meeting.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const resetCreateMeetingForm = () => {
    setFormTitle("");
    setFormScheduledAt("");
    setFormLocation("");
    setFormPurpose("");
    setFormAgenda("");
    setFormBlockId("");
  };

  // Add Participant
  const handleAddParticipant = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedMeeting) return;

    setIsSubmitting(true);
    setErrorMessage(null);
    try {
      const payload: CreateMeetingParticipantPayload = {
        meeting_id: selectedMeeting.id,
        participant_type: formParticipantType,
        employee_id: formParticipantType === "INTERNAL" ? formParticipantEmpId : null,
        external_name: formParticipantType === "EXTERNAL" ? formParticipantName.trim() : null,
        external_organization: formParticipantType === "EXTERNAL" ? formParticipantOrg.trim() || null : null,
        external_designation: formParticipantType === "EXTERNAL" ? formParticipantDesig.trim() || null : null,
        external_contact_phone: formParticipantType === "EXTERNAL" ? formParticipantPhone.trim() || null : null,
        external_email: formParticipantType === "EXTERNAL" ? formParticipantEmail.trim() || null : null,
        attendance_status: "ATTENDED",
      };

      await MeetingService.addParticipant(payload);
      setSuccessMessage("Participant added successfully.");
      setShowAddParticipantModal(false);
      // Refresh selected meeting details
      await handleOpenMeetingDetails(selectedMeeting);
      await loadData();
    } catch (err: any) {
      setErrorMessage(err.message || "Failed to add participant.");
    } finally {
      setIsSubmitting(false);
    }
  };

  // Add Action Item
  const handleAddActionItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedMeeting) return;
    if (!formActionDescription.trim()) {
      setErrorMessage("Please enter an action description.");
      return;
    }
    if (!formActionDueDate) {
      setErrorMessage("Please select a due date.");
      return;
    }

    setIsSubmitting(true);
    setErrorMessage(null);
    try {
      const payload: CreateActionItemPayload = {
        meeting_id: selectedMeeting.id,
        action_description: formActionDescription.trim(),
        assigned_employee_id: formActionAssignedEmpId,
        assigned_by_id: employee?.id,
        due_date: formActionDueDate,
        priority: formActionPriority,
        status: "OPEN",
      };

      await MeetingService.createActionItem(payload, employee?.id);
      setSuccessMessage("Action item tracked successfully.");
      setShowAddActionModal(false);
      setFormActionDescription("");
      setFormActionDueDate("");
      // Refresh selected meeting details
      await handleOpenMeetingDetails(selectedMeeting);
      await loadData();
    } catch (err: any) {
      setErrorMessage(err.message || "Failed to create action item.");
    } finally {
      setIsSubmitting(false);
    }
  };

  // Close Meeting
  const handleCloseMeeting = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedMeeting) return;
    if (!formClosureNotes.trim()) {
      setErrorMessage("Closure notes are mandatory when marking meeting completed.");
      return;
    }

    setIsSubmitting(true);
    setErrorMessage(null);
    try {
      await MeetingService.closeMeeting({
        meeting_id: selectedMeeting.id,
        closure_notes: formClosureNotes.trim(),
        closed_by_id: employee?.id,
      });

      setSuccessMessage("Meeting marked completed and closed.");
      setShowCloseMeetingModal(false);
      setFormClosureNotes("");
      await handleOpenMeetingDetails(selectedMeeting);
      await loadData();
    } catch (err: any) {
      setErrorMessage(err.message || "Failed to close meeting.");
    } finally {
      setIsSubmitting(false);
    }
  };

  // Reopen Meeting
  const handleReopenMeeting = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedMeeting) return;
    if (!formReopeningNotes.trim()) {
      setErrorMessage("Reopening rationale is mandatory.");
      return;
    }

    setIsSubmitting(true);
    setErrorMessage(null);
    try {
      await MeetingService.reopenMeeting({
        meeting_id: selectedMeeting.id,
        reopening_notes: formReopeningNotes.trim(),
        reopened_by_id: employee?.id,
      });

      setSuccessMessage("Meeting reopened successfully for revisions.");
      setShowReopenMeetingModal(false);
      setFormReopeningNotes("");
      await handleOpenMeetingDetails(selectedMeeting);
      await loadData();
    } catch (err: any) {
      setErrorMessage(err.message || "Failed to reopen meeting.");
    } finally {
      setIsSubmitting(false);
    }
  };

  // Update Action Item
  const handleOpenUpdateActionModal = (actionItem: MeetingActionItemRecord) => {
    setTargetActionItem(actionItem);
    setFormUpdateActionStatus(actionItem.status);
    setFormUpdateActionProgressNotes(actionItem.progress_notes || "");
    setFormUpdateActionCompletionNotes(actionItem.completion_notes || "");
    setShowUpdateActionModal(true);
  };

  const handleUpdateActionItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetActionItem) return;

    setIsSubmitting(true);
    setErrorMessage(null);
    try {
      await MeetingService.updateActionItem(
        targetActionItem.id,
        {
          status: formUpdateActionStatus,
          progress_notes: formUpdateActionProgressNotes.trim() || null,
          completion_notes: formUpdateActionCompletionNotes.trim() || null,
          completed_by_id: employee?.id,
        },
        employee?.id
      );

      setSuccessMessage("Action item progress updated.");
      setShowUpdateActionModal(false);
      setTargetActionItem(null);
      if (selectedMeeting) {
        await handleOpenMeetingDetails(selectedMeeting);
      }
      await loadData();
    } catch (err: any) {
      setErrorMessage(err.message || "Failed to update action item.");
    } finally {
      setIsSubmitting(false);
    }
  };

  // Filtered Meetings
  const filteredMeetings = meetings.filter((m) => {
    if (meetingTypeFilter !== "ALL" && m.meeting_type !== meetingTypeFilter) return false;
    if (meetingStatusFilter !== "ALL" && m.status !== meetingStatusFilter) return false;
    if (meetingSearch.trim()) {
      const q = meetingSearch.toLowerCase();
      const matchTitle = m.title.toLowerCase().includes(q);
      const matchLoc = m.location?.toLowerCase().includes(q);
      const matchPurp = m.purpose?.toLowerCase().includes(q);
      const matchProj = m.project_name?.toLowerCase().includes(q);
      if (!matchTitle && !matchLoc && !matchPurp && !matchProj) return false;
    }
    return true;
  });

  // Filtered Action Items
  const filteredActions = actionItems.filter((a) => {
    if (actionStatusFilter !== "ALL" && a.status !== actionStatusFilter) return false;
    if (actionPriorityFilter !== "ALL" && a.priority !== actionPriorityFilter) return false;
    if (actionMyOnly && a.assigned_employee_id !== employee?.id) return false;
    if (actionOverdueOnly && !a.is_overdue) return false;
    return true;
  });

  return (
    <ProtectedRoute>
      <AppShell>
        <div className="space-y-6 max-w-7xl mx-auto pb-12">
          {/* Header */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-gray-200 pb-5">
            <div>
              <div className="flex items-center gap-2">
                <span className="p-2 bg-blue-50 text-blue-700 rounded-lg">
                  <CalendarClock className="w-6 h-6" />
                </span>
                <h1 className="text-2xl font-bold text-gray-900">
                  Meetings & Stakeholder Action Tracking
                </h1>
              </div>
              <p className="mt-1 text-sm text-gray-500">
                Manage internal project meetings, external stakeholder convergence sessions, and auditable action items.
              </p>
            </div>
            <div className="flex items-center gap-3">
              <Button
                variant="outline"
                size="sm"
                onClick={loadData}
                disabled={isLoading}
                className="flex items-center gap-1.5"
              >
                <RefreshCw className={`w-4 h-4 ${isLoading ? "animate-spin" : ""}`} />
                Refresh
              </Button>
              <Button
                onClick={() => setShowCreateMeetingModal(true)}
                className="flex items-center gap-1.5 bg-blue-600 hover:bg-blue-700 text-white"
              >
                <Plus className="w-4 h-4" />
                Schedule Meeting
              </Button>
            </div>
          </div>

          {/* Feedback Alerts */}
          {successMessage && (
            <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-lg text-emerald-800 text-sm flex items-center justify-between">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                <span>{successMessage}</span>
              </div>
              <button
                onClick={() => setSuccessMessage(null)}
                className="text-emerald-600 hover:text-emerald-800 font-bold ml-4"
              >
                ×
              </button>
            </div>
          )}

          {errorMessage && (
            <div className="p-4 bg-rose-50 border border-rose-200 rounded-lg text-rose-800 text-sm flex items-center justify-between">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0" />
                <span>{errorMessage}</span>
              </div>
              <button
                onClick={() => setErrorMessage(null)}
                className="text-rose-600 hover:text-rose-800 font-bold ml-4"
              >
                ×
              </button>
            </div>
          )}

          {/* KPI Summary Cards */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <Card className="bg-white border-l-4 border-l-blue-600">
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-gray-500 uppercase">Total Meetings</span>
                  <CalendarDays className="w-4 h-4 text-blue-600" />
                </div>
                <div className="mt-2 flex items-baseline gap-2">
                  <span className="text-2xl font-bold text-gray-900">{metrics.total_meetings}</span>
                  <span className="text-xs text-gray-500">
                    ({metrics.internal_meetings} Internal / {metrics.external_meetings} External)
                  </span>
                </div>
              </CardContent>
            </Card>

            <Card className="bg-white border-l-4 border-l-indigo-600">
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-gray-500 uppercase">Scheduled / Active</span>
                  <Clock className="w-4 h-4 text-indigo-600" />
                </div>
                <div className="mt-2 flex items-baseline gap-2">
                  <span className="text-2xl font-bold text-indigo-700">{metrics.scheduled_meetings}</span>
                  <span className="text-xs text-gray-500">({metrics.completed_meetings} Completed)</span>
                </div>
              </CardContent>
            </Card>

            <Card className="bg-white border-l-4 border-l-amber-500">
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-gray-500 uppercase">Open Action Items</span>
                  <CheckSquare className="w-4 h-4 text-amber-500" />
                </div>
                <div className="mt-2 flex items-baseline gap-2">
                  <span className="text-2xl font-bold text-amber-700">{metrics.open_action_items}</span>
                  <span className="text-xs text-gray-500">/ {metrics.total_action_items} total tracked</span>
                </div>
              </CardContent>
            </Card>

            <Card className="bg-white border-l-4 border-l-rose-500">
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-gray-500 uppercase">Overdue Actions</span>
                  <AlertCircle className="w-4 h-4 text-rose-500" />
                </div>
                <div className="mt-2 flex items-baseline gap-2">
                  <span className="text-2xl font-bold text-rose-700">{metrics.overdue_action_items}</span>
                  <span className="text-xs text-rose-600 font-medium">Require Urgent Focus</span>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Navigation Tabs */}
          <div className="border-b border-gray-200">
            <nav className="flex space-x-6">
              <button
                onClick={() => setActiveTab("meetings")}
                className={`py-3 px-1 border-b-2 font-medium text-sm flex items-center gap-2 ${
                  activeTab === "meetings"
                    ? "border-blue-600 text-blue-600"
                    : "border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300"
                }`}
              >
                <CalendarDays className="w-4 h-4" />
                Meetings Directory
                <span className="ml-1 px-2 py-0.5 rounded-full text-xs bg-gray-100 text-gray-600">
                  {meetings.length}
                </span>
              </button>

              <button
                onClick={() => setActiveTab("actions")}
                className={`py-3 px-1 border-b-2 font-medium text-sm flex items-center gap-2 ${
                  activeTab === "actions"
                    ? "border-blue-600 text-blue-600"
                    : "border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300"
                }`}
              >
                <CheckSquare className="w-4 h-4" />
                Action Items Tracker
                {metrics.overdue_action_items > 0 ? (
                  <span className="ml-1 px-2 py-0.5 rounded-full text-xs bg-rose-100 text-rose-700 font-semibold">
                    {metrics.overdue_action_items} Overdue
                  </span>
                ) : (
                  <span className="ml-1 px-2 py-0.5 rounded-full text-xs bg-gray-100 text-gray-600">
                    {actionItems.length}
                  </span>
                )}
              </button>
            </nav>
          </div>

          {/* ================================================================ */}
          {/* TAB 1: MEETINGS DIRECTORY */}
          {/* ================================================================ */}
          {activeTab === "meetings" && (
            <div className="space-y-4">
              {/* Filter Bar */}
              <div className="bg-white p-4 rounded-lg border border-gray-200 flex flex-col md:flex-row gap-4 items-center justify-between">
                <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">
                  <div className="relative w-full sm:w-64">
                    <Search className="w-4 h-4 absolute left-3 top-3 text-gray-400" />
                    <Input
                      placeholder="Search title, purpose, location..."
                      value={meetingSearch}
                      onChange={(e) => setMeetingSearch(e.target.value)}
                      className="pl-9 text-sm"
                    />
                  </div>

                  <select
                    value={meetingTypeFilter}
                    onChange={(e) => setMeetingTypeFilter(e.target.value)}
                    className="border border-gray-300 rounded-lg px-3 py-2 text-sm bg-white"
                  >
                    <option value="ALL">All Types</option>
                    <option value="INTERNAL">Internal Staff Meetings</option>
                    <option value="EXTERNAL">External Stakeholder / Convergence</option>
                  </select>

                  <select
                    value={meetingStatusFilter}
                    onChange={(e) => setMeetingStatusFilter(e.target.value)}
                    className="border border-gray-300 rounded-lg px-3 py-2 text-sm bg-white"
                  >
                    <option value="ALL">All Statuses</option>
                    <option value="SCHEDULED">Scheduled</option>
                    <option value="IN_PROGRESS">In Progress</option>
                    <option value="COMPLETED">Completed</option>
                    <option value="CANCELLED">Cancelled</option>
                  </select>
                </div>

                <div className="text-xs text-gray-500">
                  Showing {filteredMeetings.length} of {meetings.length} meetings
                </div>
              </div>

              {/* Meetings List */}
              {isLoading ? (
                <div className="text-center py-12 text-gray-500">Loading meetings...</div>
              ) : filteredMeetings.length === 0 ? (
                <div className="bg-white rounded-lg border border-dashed border-gray-300 p-12 text-center">
                  <CalendarClock className="w-12 h-12 text-gray-300 mx-auto mb-3" />
                  <h3 className="text-base font-semibold text-gray-900">No meetings found</h3>
                  <p className="text-sm text-gray-500 mt-1 max-w-sm mx-auto">
                    No meetings match the selected filter criteria. Schedule a new meeting to start tracking minutes and actions.
                  </p>
                  <Button
                    onClick={() => setShowCreateMeetingModal(true)}
                    className="mt-4 bg-blue-600 hover:bg-blue-700 text-white"
                  >
                    Schedule Meeting
                  </Button>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {filteredMeetings.map((meeting) => (
                    <Card
                      key={meeting.id}
                      className="hover:shadow-md transition-shadow duration-200 border border-gray-200 flex flex-col justify-between"
                    >
                      <CardContent className="p-5 space-y-4">
                        {/* Header Badges */}
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`px-2 py-0.5 rounded text-xs font-medium uppercase tracking-wider ${
                              meeting.meeting_type === "INTERNAL"
                                ? "bg-purple-100 text-purple-700"
                                : "bg-emerald-100 text-emerald-800"
                            }`}
                          >
                            {meeting.meeting_type === "INTERNAL" ? "Internal Team" : "External Convergence"}
                          </span>

                          <span
                            className={`px-2 py-0.5 rounded text-xs font-semibold ${
                              meeting.status === "COMPLETED"
                                ? "bg-emerald-100 text-emerald-800"
                                : meeting.status === "SCHEDULED"
                                ? "bg-blue-100 text-blue-800"
                                : meeting.status === "IN_PROGRESS"
                                ? "bg-amber-100 text-amber-800"
                                : "bg-gray-100 text-gray-600"
                            }`}
                          >
                            {meeting.status}
                          </span>
                        </div>

                        {/* Title & Mode */}
                        <div>
                          <h3 className="text-base font-semibold text-gray-900 line-clamp-1">{meeting.title}</h3>
                          <p className="text-xs text-gray-500 mt-1 flex items-center gap-1.5">
                            <Clock className="w-3.5 h-3.5" />
                            {new Date(meeting.scheduled_at).toLocaleString([], {
                              dateStyle: "medium",
                              timeStyle: "short",
                            })}
                            {meeting.duration_minutes && ` • ${meeting.duration_minutes} mins`}
                          </p>
                        </div>

                        {/* Location / Geo */}
                        <div className="text-xs text-gray-600 space-y-1 bg-gray-50 p-2.5 rounded-lg border border-gray-100">
                          {meeting.location && (
                            <div className="flex items-center gap-1.5 truncate">
                              <MapPin className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                              <span className="truncate">{meeting.location}</span>
                            </div>
                          )}
                          <div className="flex items-center gap-1.5 truncate">
                            <Building className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                            <span className="truncate font-medium">{meeting.project_code || "Project"}</span>
                            <span>•</span>
                            <span className="truncate">{meeting.district_name || "District"}</span>
                            {meeting.block_name && <span>({meeting.block_name})</span>}
                          </div>
                        </div>

                        {/* Counts & Creator */}
                        <div className="flex items-center justify-between text-xs text-gray-500 pt-1 border-t border-gray-100">
                          <span className="flex items-center gap-1">
                            <Users className="w-3.5 h-3.5" />
                            {meeting.participants_count || 0} participants
                          </span>
                          <span className="flex items-center gap-1">
                            <CheckSquare className="w-3.5 h-3.5 text-amber-600" />
                            <span className="font-semibold text-gray-700">{meeting.open_action_items_count || 0}</span> open actions
                          </span>
                        </div>
                      </CardContent>

                      {/* Card Footer Actions */}
                      <div className="px-5 py-3 bg-gray-50 border-t border-gray-100 rounded-b-lg flex items-center justify-between">
                        <span className="text-[11px] text-gray-400 truncate max-w-[140px]">
                          By {meeting.creator_name || "Staff"}
                        </span>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleOpenMeetingDetails(meeting)}
                          className="flex items-center gap-1 text-xs py-1 px-2.5 h-8 bg-white hover:bg-gray-100"
                        >
                          <Eye className="w-3.5 h-3.5 text-blue-600" />
                          View & Actions
                        </Button>
                      </div>
                    </Card>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* ================================================================ */}
          {/* TAB 2: ACTION ITEMS TRACKER */}
          {/* ================================================================ */}
          {activeTab === "actions" && (
            <div className="space-y-4">
              {/* Filter Bar */}
              <div className="bg-white p-4 rounded-lg border border-gray-200 flex flex-wrap gap-4 items-center justify-between">
                <div className="flex flex-wrap items-center gap-3">
                  <select
                    value={actionStatusFilter}
                    onChange={(e) => setActionStatusFilter(e.target.value)}
                    className="border border-gray-300 rounded-lg px-3 py-2 text-sm bg-white"
                  >
                    <option value="ALL">All Statuses</option>
                    <option value="OPEN">Open</option>
                    <option value="IN_PROGRESS">In Progress</option>
                    <option value="BLOCKED">Blocked</option>
                    <option value="COMPLETED">Completed</option>
                    <option value="CANCELLED">Cancelled</option>
                  </select>

                  <select
                    value={actionPriorityFilter}
                    onChange={(e) => setActionPriorityFilter(e.target.value)}
                    className="border border-gray-300 rounded-lg px-3 py-2 text-sm bg-white"
                  >
                    <option value="ALL">All Priorities</option>
                    <option value="URGENT">Urgent</option>
                    <option value="HIGH">High</option>
                    <option value="MEDIUM">Medium</option>
                    <option value="LOW">Low</option>
                  </select>

                  <label className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer ml-2">
                    <input
                      type="checkbox"
                      checked={actionOverdueOnly}
                      onChange={(e) => setActionOverdueOnly(e.target.checked)}
                      className="rounded border-gray-300 text-rose-600 focus:ring-rose-500 w-4 h-4"
                    />
                    <span className="font-medium text-rose-700">Overdue Only</span>
                  </label>

                  <label className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer ml-2">
                    <input
                      type="checkbox"
                      checked={actionMyOnly}
                      onChange={(e) => setActionMyOnly(e.target.checked)}
                      className="rounded border-gray-300 text-blue-600 focus:ring-blue-500 w-4 h-4"
                    />
                    <span>Assigned to Me</span>
                  </label>
                </div>

                <div className="text-xs text-gray-500">
                  Showing {filteredActions.length} of {actionItems.length} action items
                </div>
              </div>

              {/* Action Items List */}
              {isLoading ? (
                <div className="text-center py-12 text-gray-500">Loading action items...</div>
              ) : filteredActions.length === 0 ? (
                <div className="bg-white rounded-lg border border-dashed border-gray-300 p-12 text-center">
                  <CheckSquare className="w-12 h-12 text-gray-300 mx-auto mb-3" />
                  <h3 className="text-base font-semibold text-gray-900">No action items found</h3>
                  <p className="text-sm text-gray-500 mt-1 max-w-sm mx-auto">
                    All action items are either completed or match no filter parameters.
                  </p>
                </div>
              ) : (
                <div className="bg-white rounded-lg border border-gray-200 overflow-hidden divide-y divide-gray-100">
                  {filteredActions.map((action) => (
                    <div
                      key={action.id}
                      className={`p-4 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:bg-gray-50 transition-colors ${
                        action.is_overdue ? "bg-rose-50/40" : ""
                      }`}
                    >
                      <div className="space-y-1.5 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`px-2 py-0.5 rounded text-xs font-semibold ${
                              action.status === "COMPLETED"
                                ? "bg-emerald-100 text-emerald-800"
                                : action.status === "IN_PROGRESS"
                                ? "bg-blue-100 text-blue-800"
                                : action.status === "BLOCKED"
                                ? "bg-rose-100 text-rose-800"
                                : "bg-amber-100 text-amber-800"
                            }`}
                          >
                            {action.status}
                          </span>

                          <span
                            className={`px-2 py-0.5 rounded text-xs font-medium ${
                              action.priority === "URGENT"
                                ? "bg-red-100 text-red-800"
                                : action.priority === "HIGH"
                                ? "bg-orange-100 text-orange-800"
                                : "bg-gray-100 text-gray-700"
                            }`}
                          >
                            {action.priority}
                          </span>

                          {action.is_overdue && (
                            <span className="px-2 py-0.5 rounded text-xs font-bold bg-rose-600 text-white flex items-center gap-1">
                              <AlertCircle className="w-3 h-3" />
                              OVERDUE
                            </span>
                          )}

                          <span className="text-xs text-gray-400">
                            Due: {action.due_date}
                          </span>
                        </div>

                        <p className="text-sm font-medium text-gray-900">{action.action_description}</p>

                        <div className="flex flex-wrap items-center gap-3 text-xs text-gray-500">
                          <span>
                            Meeting: <span className="font-medium text-gray-700">{action.meeting_title || "Project Meeting"}</span>
                          </span>
                          <span>•</span>
                          <span>
                            Assigned to: <span className="font-semibold text-blue-600">{action.assigned_employee_name || "Staff"}</span>
                          </span>
                          {action.assigned_by_name && (
                            <>
                              <span>•</span>
                              <span>By: {action.assigned_by_name}</span>
                            </>
                          )}
                        </div>

                        {action.progress_notes && (
                          <p className="text-xs text-gray-600 italic bg-gray-100 p-2 rounded">
                            Progress: {action.progress_notes}
                          </p>
                        )}
                      </div>

                      <div className="shrink-0 flex items-center gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleOpenUpdateActionModal(action)}
                          className="text-xs flex items-center gap-1.5"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5 text-blue-600" />
                          Update Progress
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* ================================================================ */}
          {/* MODAL 1: SCHEDULE NEW MEETING */}
          {/* ================================================================ */}
          <Modal
            isOpen={showCreateMeetingModal}
            onClose={() => setShowCreateMeetingModal(false)}
            title="Schedule New Meeting"
          >
            <form onSubmit={handleCreateMeeting} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Meeting Type *
                  </label>
                  <select
                    value={formMeetingType}
                    onChange={(e) => setFormMeetingType(e.target.value as MeetingType)}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm bg-white"
                  >
                    <option value="INTERNAL">Internal Team Meeting</option>
                    <option value="EXTERNAL">External Stakeholder / Convergence</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Meeting Mode
                  </label>
                  <select
                    value={formMode}
                    onChange={(e) => setFormMode(e.target.value as MeetingMode)}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm bg-white"
                  >
                    <option value="IN_PERSON">In-Person Physical</option>
                    <option value="VIRTUAL">Virtual / Online</option>
                    <option value="HYBRID">Hybrid</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Meeting Title *
                </label>
                <Input
                  required
                  placeholder="e.g. Monthly SHG Convergence Review with NRLM"
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  className="text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Scheduled Date & Time *
                  </label>
                  <input
                    type="datetime-local"
                    required
                    value={formScheduledAt}
                    onChange={(e) => setFormScheduledAt(e.target.value)}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm bg-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Duration (Minutes)
                  </label>
                  <Input
                    type="number"
                    min={15}
                    step={15}
                    value={formDurationMinutes}
                    onChange={(e) => setFormDurationMinutes(Number(e.target.value))}
                    className="text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Location / Venue / Meeting Link
                </label>
                <Input
                  placeholder="e.g. Block Development Office / Google Meet link"
                  value={formLocation}
                  onChange={(e) => setFormLocation(e.target.value)}
                  className="text-sm"
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Project *
                  </label>
                  <select
                    value={formProjectId}
                    onChange={(e) => setFormProjectId(e.target.value)}
                    required
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm bg-white"
                  >
                    {projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.project_code} - {p.project_name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    District *
                  </label>
                  <select
                    value={formDistrictId}
                    onChange={(e) => setFormDistrictId(e.target.value)}
                    required
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm bg-white"
                  >
                    {districts.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.district_name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Block (Optional)
                  </label>
                  <select
                    value={formBlockId}
                    onChange={(e) => setFormBlockId(e.target.value)}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm bg-white"
                  >
                    <option value="">All Blocks / Headquarter</option>
                    {blocks
                      .filter((b) => !formDistrictId || b.district_id === formDistrictId)
                      .map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.block_name}
                        </option>
                      ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Purpose & Objectives
                </label>
                <textarea
                  rows={2}
                  placeholder="Summary of meeting purpose..."
                  value={formPurpose}
                  onChange={(e) => setFormPurpose(e.target.value)}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Agenda Items
                </label>
                <textarea
                  rows={2}
                  placeholder="Key discussion points..."
                  value={formAgenda}
                  onChange={(e) => setFormAgenda(e.target.value)}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
                />
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setShowCreateMeetingModal(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={isSubmitting}
                  className="bg-blue-600 hover:bg-blue-700 text-white"
                >
                  {isSubmitting ? "Scheduling..." : "Schedule Meeting"}
                </Button>
              </div>
            </form>
          </Modal>

          {/* ================================================================ */}
          {/* MODAL 2: MEETING FULL DETAILS & PARTICIPANTS/ACTIONS */}
          {/* ================================================================ */}
          {selectedMeeting && (
            <Modal
              isOpen={!!selectedMeeting}
              onClose={() => setSelectedMeeting(null)}
              title={selectedMeeting.title}
            >
              <div className="space-y-4">
                {/* Modal Sub-tabs */}
                <div className="flex border-b border-gray-200">
                  <button
                    onClick={() => setActiveModalTab("details")}
                    className={`py-2 px-3 text-xs font-medium border-b-2 ${
                      activeModalTab === "details"
                        ? "border-blue-600 text-blue-600"
                        : "border-transparent text-gray-500 hover:text-gray-700"
                    }`}
                  >
                    Overview & Notes
                  </button>
                  <button
                    onClick={() => setActiveModalTab("participants")}
                    className={`py-2 px-3 text-xs font-medium border-b-2 ${
                      activeModalTab === "participants"
                        ? "border-blue-600 text-blue-600"
                        : "border-transparent text-gray-500 hover:text-gray-700"
                    }`}
                  >
                    Participants ({selectedMeetingParticipants.length})
                  </button>
                  <button
                    onClick={() => setActiveModalTab("actions")}
                    className={`py-2 px-3 text-xs font-medium border-b-2 ${
                      activeModalTab === "actions"
                        ? "border-blue-600 text-blue-600"
                        : "border-transparent text-gray-500 hover:text-gray-700"
                    }`}
                  >
                    Action Items ({selectedMeetingActions.length})
                  </button>
                  <button
                    onClick={() => setActiveModalTab("history")}
                    className={`py-2 px-3 text-xs font-medium border-b-2 ${
                      activeModalTab === "history"
                        ? "border-blue-600 text-blue-600"
                        : "border-transparent text-gray-500 hover:text-gray-700"
                    }`}
                  >
                    Audit History
                  </button>
                </div>

                {/* Sub-tab 1: Details */}
                {activeModalTab === "details" && (
                  <div className="space-y-3 text-xs text-gray-700">
                    <div className="grid grid-cols-2 gap-2 bg-gray-50 p-3 rounded-lg border border-gray-100">
                      <div>
                        <span className="font-semibold text-gray-500">Status: </span>
                        <span className="font-bold">{selectedMeeting.status}</span>
                      </div>
                      <div>
                        <span className="font-semibold text-gray-500">Type: </span>
                        <span>{selectedMeeting.meeting_type}</span>
                      </div>
                      <div>
                        <span className="font-semibold text-gray-500">Scheduled: </span>
                        <span>{new Date(selectedMeeting.scheduled_at).toLocaleString()}</span>
                      </div>
                      <div>
                        <span className="font-semibold text-gray-500">Location: </span>
                        <span>{selectedMeeting.location || "N/A"}</span>
                      </div>
                      <div>
                        <span className="font-semibold text-gray-500">Project: </span>
                        <span>{selectedMeeting.project_name || selectedMeeting.project_code}</span>
                      </div>
                      <div>
                        <span className="font-semibold text-gray-500">District: </span>
                        <span>{selectedMeeting.district_name}</span>
                      </div>
                    </div>

                    {selectedMeeting.purpose && (
                      <div>
                        <span className="font-semibold text-gray-900 block mb-0.5">Purpose:</span>
                        <p className="bg-white p-2 border rounded text-gray-600">{selectedMeeting.purpose}</p>
                      </div>
                    )}

                    {selectedMeeting.agenda && (
                      <div>
                        <span className="font-semibold text-gray-900 block mb-0.5">Agenda:</span>
                        <p className="bg-white p-2 border rounded text-gray-600 whitespace-pre-line">{selectedMeeting.agenda}</p>
                      </div>
                    )}

                    {selectedMeeting.closure_notes && (
                      <div className="bg-emerald-50 p-3 rounded-lg border border-emerald-200 text-emerald-900">
                        <span className="font-bold block mb-1">Meeting Closure Details:</span>
                        <p>{selectedMeeting.closure_notes}</p>
                        <span className="text-[10px] text-emerald-700 mt-1 block">
                          Closed at: {new Date(selectedMeeting.closed_at || "").toLocaleString()} by {selectedMeeting.closer_name || "Manager"}
                        </span>
                      </div>
                    )}

                    {selectedMeeting.reopening_notes && (
                      <div className="bg-amber-50 p-3 rounded-lg border border-amber-200 text-amber-900">
                        <span className="font-bold block mb-1">Reopening Audit Details:</span>
                        <p>{selectedMeeting.reopening_notes}</p>
                        <span className="text-[10px] text-amber-700 mt-1 block">
                          Reopened at: {new Date(selectedMeeting.reopened_at || "").toLocaleString()} by {selectedMeeting.reopener_name || "Manager"}
                        </span>
                      </div>
                    )}

                    {/* Actions on Meeting */}
                    <div className="pt-3 border-t flex flex-wrap gap-2 justify-end">
                      {selectedMeeting.status !== "COMPLETED" && selectedMeeting.status !== "CANCELLED" && (
                        <Button
                          size="sm"
                          onClick={() => setShowCloseMeetingModal(true)}
                          className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs flex items-center gap-1"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Mark Meeting Completed & Close
                        </Button>
                      )}

                      {(selectedMeeting.status === "COMPLETED" || selectedMeeting.status === "CANCELLED") && isManager && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setShowReopenMeetingModal(true)}
                          className="text-amber-700 border-amber-300 hover:bg-amber-50 text-xs flex items-center gap-1"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          Reopen Meeting (Authorized Manager)
                        </Button>
                      )}
                    </div>
                  </div>
                )}

                {/* Sub-tab 2: Participants */}
                {activeModalTab === "participants" && (
                  <div className="space-y-3">
                    <div className="flex justify-between items-center">
                      <span className="text-xs font-semibold text-gray-700">Attendance & Stakeholders</span>
                      <Button
                        size="sm"
                        onClick={() => setShowAddParticipantModal(true)}
                        className="text-xs flex items-center gap-1 bg-blue-600 hover:bg-blue-700 text-white"
                      >
                        <Plus className="w-3 h-3" />
                        Add Participant
                      </Button>
                    </div>

                    {selectedMeetingParticipants.length === 0 ? (
                      <div className="text-center py-6 text-gray-400 text-xs">No participants recorded yet.</div>
                    ) : (
                      <div className="divide-y border rounded-lg overflow-hidden max-h-64 overflow-y-auto">
                        {selectedMeetingParticipants.map((p) => (
                          <div key={p.id} className="p-2.5 flex items-center justify-between text-xs bg-white">
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="font-semibold text-gray-900">
                                  {p.participant_type === "INTERNAL" ? p.employee_name : p.external_name}
                                </span>
                                <span
                                  className={`px-1.5 py-0.2 rounded text-[10px] font-semibold ${
                                    p.participant_type === "INTERNAL"
                                      ? "bg-purple-100 text-purple-700"
                                      : "bg-teal-100 text-teal-800"
                                  }`}
                                >
                                  {p.participant_type}
                                </span>
                              </div>
                              <p className="text-gray-500 mt-0.5">
                                {p.participant_type === "INTERNAL"
                                  ? `${p.employee_code} • ${p.employee_role || "Staff"}`
                                  : `${p.external_organization || "External Org"} • ${p.external_designation || "Stakeholder"}`}
                              </p>
                            </div>
                            <span className="px-2 py-0.5 rounded text-[10px] font-medium bg-emerald-100 text-emerald-800">
                              {p.attendance_status}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* Sub-tab 3: Action Items */}
                {activeModalTab === "actions" && (
                  <div className="space-y-3">
                    <div className="flex justify-between items-center">
                      <span className="text-xs font-semibold text-gray-700">Assigned Action Items</span>
                      <Button
                        size="sm"
                        onClick={() => setShowAddActionModal(true)}
                        className="text-xs flex items-center gap-1 bg-blue-600 hover:bg-blue-700 text-white"
                      >
                        <Plus className="w-3 h-3" />
                        Add Action Item
                      </Button>
                    </div>

                    {selectedMeetingActions.length === 0 ? (
                      <div className="text-center py-6 text-gray-400 text-xs">No action items recorded for this meeting.</div>
                    ) : (
                      <div className="divide-y border rounded-lg overflow-hidden max-h-64 overflow-y-auto">
                        {selectedMeetingActions.map((a) => (
                          <div key={a.id} className="p-2.5 flex items-center justify-between text-xs bg-white">
                            <div className="space-y-0.5">
                              <div className="flex items-center gap-2">
                                <span className="font-semibold text-gray-900">{a.action_description}</span>
                                <span
                                  className={`px-1.5 py-0.2 rounded text-[10px] font-bold ${
                                    a.status === "COMPLETED"
                                      ? "bg-emerald-100 text-emerald-800"
                                      : "bg-amber-100 text-amber-800"
                                  }`}
                                >
                                  {a.status}
                                </span>
                              </div>
                              <p className="text-gray-500">
                                Assigned to: <span className="font-medium">{a.assigned_employee_name}</span> • Due: {a.due_date}
                              </p>
                            </div>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => handleOpenUpdateActionModal(a)}
                              className="text-[11px] h-7 px-2"
                            >
                              Update
                            </Button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* Sub-tab 4: History */}
                {activeModalTab === "history" && (
                  <div className="space-y-2 max-h-64 overflow-y-auto">
                    {selectedMeetingHistory.length === 0 ? (
                      <div className="text-center py-6 text-gray-400 text-xs">No audit events logged.</div>
                    ) : (
                      selectedMeetingHistory.map((h) => (
                        <div key={h.id} className="p-2 bg-gray-50 rounded border text-xs space-y-0.5">
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-gray-900">{h.event_type}</span>
                            <span className="text-[10px] text-gray-400">
                              {new Date(h.created_at).toLocaleString()}
                            </span>
                          </div>
                          <p className="text-gray-500 text-[11px]">
                            Actor: {h.actor_name || "System"} • Details: {JSON.stringify(h.details)}
                          </p>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>
            </Modal>
          )}

          {/* ================================================================ */}
          {/* MODAL 3: ADD PARTICIPANT */}
          {/* ================================================================ */}
          <Modal
            isOpen={showAddParticipantModal}
            onClose={() => setShowAddParticipantModal(false)}
            title="Add Meeting Participant"
          >
            <form onSubmit={handleAddParticipant} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Participant Category *
                </label>
                <select
                  value={formParticipantType}
                  onChange={(e) => setFormParticipantType(e.target.value as ParticipantType)}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm bg-white"
                >
                  <option value="INTERNAL">Internal SSP 2.0 Staff</option>
                  <option value="EXTERNAL">External Stakeholder / Partner</option>
                </select>
              </div>

              {formParticipantType === "INTERNAL" ? (
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Select Staff Member *
                  </label>
                  <select
                    value={formParticipantEmpId}
                    onChange={(e) => setFormParticipantEmpId(e.target.value)}
                    required
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm bg-white"
                  >
                    {employeesList.map((emp) => (
                      <option key={emp.id} value={emp.id}>
                        {emp.full_name} ({emp.employee_code})
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <>
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 mb-1">
                      Full Name *
                    </label>
                    <Input
                      required
                      placeholder="e.g. Shri Rajesh Patel"
                      value={formParticipantName}
                      onChange={(e) => setFormParticipantName(e.target.value)}
                      className="text-sm"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-xs font-semibold text-gray-700 mb-1">
                        Organization
                      </label>
                      <Input
                        placeholder="e.g. Dept of Agriculture"
                        value={formParticipantOrg}
                        onChange={(e) => setFormParticipantOrg(e.target.value)}
                        className="text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-gray-700 mb-1">
                        Designation
                      </label>
                      <Input
                        placeholder="e.g. District Officer"
                        value={formParticipantDesig}
                        onChange={(e) => setFormParticipantDesig(e.target.value)}
                        className="text-sm"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-xs font-semibold text-gray-700 mb-1">
                        Contact Phone
                      </label>
                      <Input
                        placeholder="+919876543210"
                        value={formParticipantPhone}
                        onChange={(e) => setFormParticipantPhone(e.target.value)}
                        className="text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-gray-700 mb-1">
                        Contact Email
                      </label>
                      <Input
                        placeholder="officer@gov.in"
                        value={formParticipantEmail}
                        onChange={(e) => setFormParticipantEmail(e.target.value)}
                        className="text-sm"
                      />
                    </div>
                  </div>
                </>
              )}

              <div className="flex justify-end gap-2 pt-3 border-t">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setShowAddParticipantModal(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={isSubmitting}
                  className="bg-blue-600 hover:bg-blue-700 text-white"
                >
                  {isSubmitting ? "Adding..." : "Add Participant"}
                </Button>
              </div>
            </form>
          </Modal>

          {/* ================================================================ */}
          {/* MODAL 4: ADD ACTION ITEM */}
          {/* ================================================================ */}
          <Modal
            isOpen={showAddActionModal}
            onClose={() => setShowAddActionModal(false)}
            title="Create Meeting Action Item"
          >
            <form onSubmit={handleAddActionItem} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Action Description *
                </label>
                <textarea
                  required
                  rows={2}
                  placeholder="Specific task, deliverable or follow-up required..."
                  value={formActionDescription}
                  onChange={(e) => setFormActionDescription(e.target.value)}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Assign To Staff Member *
                </label>
                <select
                  value={formActionAssignedEmpId}
                  onChange={(e) => setFormActionAssignedEmpId(e.target.value)}
                  required
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm bg-white"
                >
                  {employeesList.map((emp) => (
                    <option key={emp.id} value={emp.id}>
                      {emp.full_name} ({emp.employee_code})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Due Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={formActionDueDate}
                    onChange={(e) => setFormActionDueDate(e.target.value)}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm bg-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Priority
                  </label>
                  <select
                    value={formActionPriority}
                    onChange={(e) => setFormActionPriority(e.target.value as ActionItemPriority)}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm bg-white"
                  >
                    <option value="LOW">Low</option>
                    <option value="MEDIUM">Medium</option>
                    <option value="HIGH">High</option>
                    <option value="URGENT">Urgent</option>
                  </select>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setShowAddActionModal(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={isSubmitting}
                  className="bg-blue-600 hover:bg-blue-700 text-white"
                >
                  {isSubmitting ? "Tracking..." : "Save Action Item"}
                </Button>
              </div>
            </form>
          </Modal>

          {/* ================================================================ */}
          {/* MODAL 5: CLOSE MEETING */}
          {/* ================================================================ */}
          <Modal
            isOpen={showCloseMeetingModal}
            onClose={() => setShowCloseMeetingModal(false)}
            title="Mark Meeting Completed & Close"
          >
            <form onSubmit={handleCloseMeeting} className="space-y-3">
              <p className="text-xs text-gray-500">
                Closing a meeting records formal minutes and outcomes. Action items will continue tracking independently until completed.
              </p>
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Closure Notes / Final Decisions *
                </label>
                <textarea
                  required
                  rows={3}
                  placeholder="Record summary of discussion, decisions reached, or closure reasoning..."
                  value={formClosureNotes}
                  onChange={(e) => setFormClosureNotes(e.target.value)}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setShowCloseMeetingModal(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={isSubmitting}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white"
                >
                  {isSubmitting ? "Closing..." : "Confirm Closure"}
                </Button>
              </div>
            </form>
          </Modal>

          {/* ================================================================ */}
          {/* MODAL 6: REOPEN MEETING */}
          {/* ================================================================ */}
          <Modal
            isOpen={showReopenMeetingModal}
            onClose={() => setShowReopenMeetingModal(false)}
            title="Reopen Meeting"
          >
            <form onSubmit={handleReopenMeeting} className="space-y-3">
              <p className="text-xs text-amber-700 bg-amber-50 p-2.5 rounded border border-amber-200">
                You are about to reopen a closed or cancelled meeting. This action is permanently audited in the meeting history.
              </p>
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Reopening Rationale *
                </label>
                <textarea
                  required
                  rows={3}
                  placeholder="Explain why this meeting is being reopened for modification..."
                  value={formReopeningNotes}
                  onChange={(e) => setFormReopeningNotes(e.target.value)}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setShowReopenMeetingModal(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={isSubmitting}
                  className="bg-amber-600 hover:bg-amber-700 text-white"
                >
                  {isSubmitting ? "Reopening..." : "Authorize Reopening"}
                </Button>
              </div>
            </form>
          </Modal>

          {/* ================================================================ */}
          {/* MODAL 7: UPDATE ACTION ITEM */}
          {/* ================================================================ */}
          {targetActionItem && (
            <Modal
              isOpen={showUpdateActionModal}
              onClose={() => {
                setShowUpdateActionModal(false);
                setTargetActionItem(null);
              }}
              title="Update Action Item Progress"
            >
              <form onSubmit={handleUpdateActionItem} className="space-y-3">
                <div className="bg-gray-50 p-2.5 rounded border text-xs">
                  <span className="font-semibold text-gray-900 block mb-0.5">Task Description:</span>
                  <p className="text-gray-600">{targetActionItem.action_description}</p>
                  <span className="text-gray-400 text-[10px] block mt-1">Due: {targetActionItem.due_date}</span>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Action Status *
                  </label>
                  <select
                    value={formUpdateActionStatus}
                    onChange={(e) => setFormUpdateActionStatus(e.target.value as ActionItemStatus)}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm bg-white"
                  >
                    <option value="OPEN">Open</option>
                    <option value="IN_PROGRESS">In Progress</option>
                    <option value="BLOCKED">Blocked</option>
                    <option value="COMPLETED">Completed</option>
                    <option value="CANCELLED">Cancelled</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Progress Notes
                  </label>
                  <textarea
                    rows={2}
                    placeholder="Work performed, current status, or obstacles..."
                    value={formUpdateActionProgressNotes}
                    onChange={(e) => setFormUpdateActionProgressNotes(e.target.value)}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
                  />
                </div>

                {formUpdateActionStatus === "COMPLETED" && (
                  <div>
                    <label className="block text-xs font-semibold text-emerald-800 mb-1">
                      Completion Summary Notes
                    </label>
                    <textarea
                      rows={2}
                      placeholder="Summary of completed deliverables or outcomes..."
                      value={formUpdateActionCompletionNotes}
                      onChange={(e) => setFormUpdateActionCompletionNotes(e.target.value)}
                      className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
                    />
                  </div>
                )}

                <div className="flex justify-end gap-2 pt-3 border-t">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      setShowUpdateActionModal(false);
                      setTargetActionItem(null);
                    }}
                  >
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    disabled={isSubmitting}
                    className="bg-blue-600 hover:bg-blue-700 text-white"
                  >
                    {isSubmitting ? "Updating..." : "Save Progress"}
                  </Button>
                </div>
              </form>
            </Modal>
          )}
        </div>
      </AppShell>
    </ProtectedRoute>
  );
}

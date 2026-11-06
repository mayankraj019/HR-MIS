"use client";

import React, { useState, useEffect, useCallback } from "react";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { AppShell } from "@/components/layout/AppShell";
import { useAuth } from "@/context/AuthContext";
import { Card, CardHeader, CardContent, CardFooter } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Textarea } from "@/components/ui/Textarea";
import {
  GraduationCap,
  Target,
  UserCheck,
  Award,
  BookOpen,
  Calendar,
  Clock,
  Plus,
  CheckCircle2,
  AlertTriangle,
  Lock,
  FileText,
} from "lucide-react";
import { PerformanceService } from "@/lib/services/performanceService";
import { TrainingService } from "@/lib/services/trainingService";
import {
  PerformancePeriodRow,
  EmployeeKraRow,
  PerformanceReviewWithDetails,
} from "@/types/performance";
import {
  TrainingWithDetails,
  TrainingNeedWithDetails,
} from "@/types/training";

const MANAGER_ROLES = new Set([
  "SUPER_ADMIN",
  "STATE_MANAGER",
  "PROGRAMME_MANAGER",
  "DISTRICT_MANAGER",
  "BLOCK_MANAGER",
]);

export default function PerformancePage() {
  const { employee, role, activeRole } = useAuth();
  const currentRole = (activeRole || role || "EMPLOYEE") as string;
  const isManager = MANAGER_ROLES.has(currentRole);

  // Navigation tab
  const [activeTab, setActiveTab] = useState<
    "kras" | "self_assessment" | "manager_reviews" | "trainings" | "participations" | "needs"
  >("kras");

  // Periods State
  const [periods, setPeriods] = useState<PerformancePeriodRow[]>([]);
  const [selectedPeriodId, setSelectedPeriodId] = useState<string>("");

  // KRA & Review State
  const [kras, setKras] = useState<EmployeeKraRow[]>([]);
  const [myReviews, setMyReviews] = useState<PerformanceReviewWithDetails[]>([]);
  const [subordinateReviews, setSubordinateReviews] = useState<PerformanceReviewWithDetails[]>([]);

  // Self Assessment Form State
  const [selfSummary, setSelfSummary] = useState("");
  const [selfComments, setSelfComments] = useState("");
  const [selfRating, setSelfRating] = useState("MEETS_EXPECTATIONS");
  const [kraAchievements, setKraAchievements] = useState<Record<string, string>>({});

  // Manager Review Form State
  const [selectedSubReview, setSelectedSubReview] = useState<PerformanceReviewWithDetails | null>(null);
  const [managerComments, setManagerComments] = useState("");
  const [managerRating] = useState("MEETS_EXPECTATIONS");

  // Training State
  const [trainings, setTrainings] = useState<TrainingWithDetails[]>([]);
  const [myParticipations, setMyParticipations] = useState<any[]>([]);
  const [trainingNeeds, setTrainingNeeds] = useState<TrainingNeedWithDetails[]>([]);

  // Modals & New Form State
  const [showNeedModal, setShowNeedModal] = useState(false);
  const [needTopic, setNeedTopic] = useState("");
  const [needJustification, setNeedJustification] = useState("");
  const [needPriority, setNeedPriority] = useState<"LOW" | "MEDIUM" | "HIGH" | "CRITICAL">("MEDIUM");

  // Loading & Error State
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Load Initial Data
  const loadInitialData = useCallback(async () => {
    if (!employee?.id) return;
    setErrorMessage(null);

    try {
      // 1. Periods
      const periodList = await PerformanceService.getPeriods();
      setPeriods(periodList);
      const defaultPeriod = periodList.find((p) => p.is_active) || periodList[0];
      if (defaultPeriod && !selectedPeriodId) {
        setSelectedPeriodId(defaultPeriod.id);
      }

      // 2. KRAs for current employee
      const employeeKras = await PerformanceService.getEmployeeKras(
        employee.id,
        defaultPeriod?.id
      );
      setKras(employeeKras);

      // 3. Employee Reviews
      const reviews = await PerformanceService.getEmployeeReviews(employee.id);
      setMyReviews(reviews);

      // If active review exists, populate self-assessment fields
      const currentReview = reviews.find((r) => r.period_id === defaultPeriod?.id);
      if (currentReview) {
        setSelfSummary(currentReview.self_achievements_summary || "");
        setSelfComments(currentReview.self_assessment_comments || "");
        setSelfRating(currentReview.self_rating || "MEETS_EXPECTATIONS");
      }

      // 4. Subordinate reviews if manager
      if (isManager) {
        const subReviews = await PerformanceService.getPendingReviewsForManager(
          employee.id,
          defaultPeriod?.id
        );
        setSubordinateReviews(subReviews);
      }

      // 5. Trainings
      const trainingList = await TrainingService.getTrainings();
      setTrainings(trainingList);

      // 6. Participations & Certificates
      const parts = await TrainingService.getEmployeeParticipations(employee.id);
      setMyParticipations(parts);

      // 7. Training Needs
      const needs = await TrainingService.getTrainingNeeds();
      setTrainingNeeds(needs);
    } catch (err: any) {
      console.error("Failed to load performance data:", err);
      setErrorMessage(err.message || "Failed to load performance & training data.");
    }
  }, [employee?.id, isManager, selectedPeriodId]);

  useEffect(() => {
    loadInitialData();
  }, [loadInitialData]);

  // Handle Self-Assessment Submission
  const handleSubmitSelfAssessment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!employee?.id || !selectedPeriodId) return;

    if (!selfSummary.trim() || selfSummary.trim().length < 5) {
      setErrorMessage("Please enter a substantive achievements summary (minimum 5 characters).");
      return;
    }

    setIsSubmitting(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      const achievementsList = Object.entries(kraAchievements).map(([kraId, val]) => ({
        kraId,
        achievement: val,
      }));

      await PerformanceService.submitSelfAssessment({
        employeeId: employee.id,
        periodId: selectedPeriodId,
        selfAchievementsSummary: selfSummary,
        selfAssessmentComments: selfComments,
        selfRating,
        kraAchievements: achievementsList,
      });

      setSuccessMessage("Self-assessment submitted successfully!");
      loadInitialData();
    } catch (err: any) {
      setErrorMessage(err.message || "Failed to submit self-assessment.");
    } finally {
      setIsSubmitting(false);
    }
  };

  // Handle Manager Review Submission
  const handleSubmitManagerReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!employee?.id || !selectedSubReview) return;

    if (!managerComments.trim() || managerComments.trim().length < 5) {
      setErrorMessage("Manager review comments must be at least 5 characters.");
      return;
    }

    if (selectedSubReview.employee_id === employee.id) {
      setErrorMessage("Separation of Duties Violation: You cannot review your own appraisal.");
      return;
    }

    setIsSubmitting(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      await PerformanceService.submitManagerReview({
        reviewId: selectedSubReview.id,
        reviewerId: employee.id,
        managerReviewComments: managerComments,
        managerRating,
      });

      setSuccessMessage("Managerial appraisal submitted successfully!");
      setSelectedSubReview(null);
      setManagerComments("");
      loadInitialData();
    } catch (err: any) {
      setErrorMessage(err.message || "Failed to submit managerial appraisal.");
    } finally {
      setIsSubmitting(false);
    }
  };

  // Handle Lock Review
  const handleLockReview = async (reviewId: string) => {
    if (!employee?.id) return;
    if (!confirm("Are you sure you want to lock this appraisal? Once locked, it cannot be modified.")) {
      return;
    }

    setIsSubmitting(true);
    try {
      await PerformanceService.lockPerformanceReview(reviewId, employee.id);
      setSuccessMessage("Appraisal record locked permanently.");
      loadInitialData();
    } catch (err: any) {
      setErrorMessage(err.message || "Failed to lock appraisal.");
    } finally {
      setIsSubmitting(false);
    }
  };

  // Handle Training Need Submission
  const handleCreateTrainingNeed = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!employee?.id) return;

    setIsSubmitting(true);
    setErrorMessage(null);

    try {
      await TrainingService.identifyTrainingNeed(
        {
          employeeId: employee.id,
          skillGapOrTopic: needTopic,
          justification: needJustification,
          priority: needPriority,
        },
        employee.id
      );

      setSuccessMessage("Training need submitted successfully for approval.");
      setShowNeedModal(false);
      setNeedTopic("");
      setNeedJustification("");
      loadInitialData();
    } catch (err: any) {
      setErrorMessage(err.message || "Failed to submit training need.");
    } finally {
      setIsSubmitting(false);
    }
  };

  // Handle Training Nomination
  const handleNominateSelf = async (trainingId: string) => {
    if (!employee?.id) return;
    setIsSubmitting(true);
    setErrorMessage(null);

    try {
      await TrainingService.nominateEmployee(
        {
          trainingId,
          employeeId: employee.id,
          justification: "Employee self-nomination for capacity building program.",
        },
        employee.id
      );

      setSuccessMessage("Successfully registered nomination for this training!");
      loadInitialData();
    } catch (err: any) {
      setErrorMessage(err.message || "Failed to register nomination.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <ProtectedRoute>
      <AppShell>
        <div className="space-y-6 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
          {/* Header Banner */}
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b pb-5">
            <div>
              <div className="flex items-center gap-2">
                <GraduationCap className="h-7 w-7 text-sky-600" />
                <h1 className="text-2xl font-bold text-[#122F53]">
                  Performance, KRA & Capacity Building
                </h1>
              </div>
              <p className="text-sm text-slate-500 mt-1">
                Annual and periodic KRAs, employee self-assessment, managerial appraisals & training catalog.
              </p>
            </div>

            {/* Period Selector */}
            <div className="flex items-center gap-3">
              <span className="text-xs font-semibold text-slate-600 uppercase tracking-wider">
                Appraisal Period:
              </span>
              <select
                value={selectedPeriodId}
                onChange={(e) => setSelectedPeriodId(e.target.value)}
                className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 shadow-sm focus:border-sky-500 focus:outline-none focus:ring-1 focus:ring-sky-500"
              >
                {periods.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.period_name} ({p.status})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Feedback alerts */}
          {successMessage && (
            <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-4 text-emerald-800 text-sm flex items-center justify-between">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                <span>{successMessage}</span>
              </div>
              <button
                onClick={() => setSuccessMessage(null)}
                className="text-emerald-600 hover:text-emerald-800 text-xs font-semibold"
              >
                Dismiss
              </button>
            </div>
          )}

          {errorMessage && (
            <div className="rounded-lg bg-rose-50 border border-rose-200 p-4 text-rose-800 text-sm flex items-center justify-between">
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-5 w-5 text-rose-600" />
                <span>{errorMessage}</span>
              </div>
              <button
                onClick={() => setErrorMessage(null)}
                className="text-rose-600 hover:text-rose-800 text-xs font-semibold"
              >
                Dismiss
              </button>
            </div>
          )}

          {/* Tab Navigation */}
          <div className="flex border-b border-slate-200 overflow-x-auto space-x-2">
            <button
              onClick={() => setActiveTab("kras")}
              className={`py-3 px-4 font-medium text-sm border-b-2 whitespace-nowrap transition-colors flex items-center gap-2 ${
                activeTab === "kras"
                  ? "border-sky-600 text-sky-600 font-semibold"
                  : "border-transparent text-slate-600 hover:text-slate-900"
              }`}
            >
              <Target className="h-4 w-4" />
              KRAs & Targets
            </button>

            <button
              onClick={() => setActiveTab("self_assessment")}
              className={`py-3 px-4 font-medium text-sm border-b-2 whitespace-nowrap transition-colors flex items-center gap-2 ${
                activeTab === "self_assessment"
                  ? "border-sky-600 text-sky-600 font-semibold"
                  : "border-transparent text-slate-600 hover:text-slate-900"
              }`}
            >
              <FileText className="h-4 w-4" />
              My Self-Assessment
            </button>

            {isManager && (
              <button
                onClick={() => setActiveTab("manager_reviews")}
                className={`py-3 px-4 font-medium text-sm border-b-2 whitespace-nowrap transition-colors flex items-center gap-2 ${
                  activeTab === "manager_reviews"
                    ? "border-sky-600 text-sky-600 font-semibold"
                    : "border-transparent text-slate-600 hover:text-slate-900"
                }`}
              >
                <UserCheck className="h-4 w-4" />
                Manager Reviews
                {subordinateReviews.length > 0 && (
                  <span className="ml-1.5 px-2 py-0.5 text-xs rounded-full bg-amber-100 text-amber-800 font-bold">
                    {subordinateReviews.length}
                  </span>
                )}
              </button>
            )}

            <button
              onClick={() => setActiveTab("trainings")}
              className={`py-3 px-4 font-medium text-sm border-b-2 whitespace-nowrap transition-colors flex items-center gap-2 ${
                activeTab === "trainings"
                  ? "border-sky-600 text-sky-600 font-semibold"
                  : "border-transparent text-slate-600 hover:text-slate-900"
              }`}
            >
              <BookOpen className="h-4 w-4" />
              Training Catalog
            </button>

            <button
              onClick={() => setActiveTab("participations")}
              className={`py-3 px-4 font-medium text-sm border-b-2 whitespace-nowrap transition-colors flex items-center gap-2 ${
                activeTab === "participations"
                  ? "border-sky-600 text-sky-600 font-semibold"
                  : "border-transparent text-slate-600 hover:text-slate-900"
              }`}
            >
              <Award className="h-4 w-4" />
              My Participations & Certificates
            </button>

            <button
              onClick={() => setActiveTab("needs")}
              className={`py-3 px-4 font-medium text-sm border-b-2 whitespace-nowrap transition-colors flex items-center gap-2 ${
                activeTab === "needs"
                  ? "border-sky-600 text-sky-600 font-semibold"
                  : "border-transparent text-slate-600 hover:text-slate-900"
              }`}
            >
              <Plus className="h-4 w-4" />
              Training Needs
            </button>
          </div>

          {/* TAB 1: KRAS & TARGETS */}
          {activeTab === "kras" && (
            <div className="space-y-6">
              <div className="flex justify-between items-center">
                <div>
                  <h3 className="text-base font-semibold text-slate-900">
                    Assigned Key Result Areas (KRAs)
                  </h3>
                  <p className="text-sm text-slate-500">
                    Measurable targets defined for the current appraisal period.
                  </p>
                </div>
              </div>

              {kras.length === 0 ? (
                <Card>
                  <CardContent className="py-8 text-center text-slate-500">
                    <Target className="h-10 w-10 text-slate-400 mx-auto mb-2" />
                    <p className="text-sm">No KRAs assigned for this period yet.</p>
                  </CardContent>
                </Card>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {kras.map((kra, index) => (
                    <Card key={kra.id} className="border-l-4 border-l-sky-500">
                      <CardHeader className="pb-2">
                        <div className="flex justify-between items-start">
                          <span className="text-xs font-bold text-sky-700 bg-sky-50 px-2.5 py-1 rounded-md">
                            KRA #{index + 1}
                          </span>
                          {kra.weightage && (
                            <span className="text-xs font-semibold text-slate-600">
                              Weightage: {kra.weightage}%
                            </span>
                          )}
                        </div>
                        <h4 className="text-base font-bold text-slate-900 mt-2">
                          {kra.kra_title}
                        </h4>
                      </CardHeader>
                      <CardContent className="space-y-2 text-sm text-slate-600">
                        {kra.description && <p>{kra.description}</p>}
                        <div className="rounded-md bg-slate-50 p-3 border border-slate-200">
                          <span className="text-xs font-semibold text-slate-500 block uppercase">
                            Measurable Target Metric
                          </span>
                          <span className="text-sm font-medium text-slate-900">
                            {kra.target_metric}
                          </span>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 2: MY SELF-ASSESSMENT */}
          {activeTab === "self_assessment" && (
            <div className="space-y-6">
              <Card>
                <CardHeader>
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-lg font-bold text-slate-900">
                        Employee Self-Assessment Submission
                      </h3>
                      <p className="text-sm text-slate-500">
                        Document your key achievements, challenges, and qualitative self-evaluation.
                      </p>
                    </div>
                    {myReviews.find((r) => r.period_id === selectedPeriodId)?.status && (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-sky-100 text-sky-800">
                        Status: {myReviews.find((r) => r.period_id === selectedPeriodId)?.status}
                      </span>
                    )}
                  </div>
                </CardHeader>
                <CardContent>
                  <form onSubmit={handleSubmitSelfAssessment} className="space-y-5">
                    <div>
                      <label className="text-sm font-semibold text-slate-800 block mb-1">
                        Key Achievements Summary *
                      </label>
                      <Textarea
                        value={selfSummary}
                        onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) => setSelfSummary(e.target.value)}
                        placeholder="Summarize key milestones achieved against assigned KRAs..."
                        rows={4}
                        required
                      />
                    </div>

                    <div>
                      <label className="text-sm font-semibold text-slate-800 block mb-1">
                        Self-Assessment Comments & Learning Needs
                      </label>
                      <Textarea
                        value={selfComments}
                        onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) => setSelfComments(e.target.value)}
                        placeholder="Reflect on operational challenges, support required, or training desires..."
                        rows={3}
                      />
                    </div>

                    {kras.length > 0 && (
                      <div className="space-y-3 pt-3 border-t">
                        <h4 className="text-sm font-bold text-slate-800 uppercase tracking-wider">
                          KRA-Specific Achievements
                        </h4>
                        {kras.map((k) => (
                          <div key={k.id} className="bg-slate-50 p-3 rounded-lg border space-y-2">
                            <span className="text-xs font-semibold text-sky-700">
                              {k.kra_title} (Target: {k.target_metric})
                            </span>
                            <Input
                              value={kraAchievements[k.id] || ""}
                              onChange={(e) =>
                                setKraAchievements({
                                  ...kraAchievements,
                                  [k.id]: e.target.value,
                                })
                              }
                              placeholder="Actual outcome / metric achieved..."
                            />
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="pt-4 flex justify-end">
                      <Button
                        type="submit"
                        disabled={isSubmitting}
                        className="bg-sky-600 hover:bg-sky-700 text-white font-medium px-6"
                      >
                        {isSubmitting ? "Submitting..." : "Submit Self-Assessment"}
                      </Button>
                    </div>
                  </form>
                </CardContent>
              </Card>
            </div>
          )}

          {/* TAB 3: MANAGER REVIEWS */}
          {activeTab === "manager_reviews" && isManager && (
            <div className="space-y-6">
              <div className="flex justify-between items-center">
                <div>
                  <h3 className="text-base font-semibold text-slate-900">
                    Subordinate Performance Appraisals
                  </h3>
                  <p className="text-sm text-slate-500">
                    Review and submit qualitative assessments for direct reports.
                  </p>
                </div>
              </div>

              {subordinateReviews.length === 0 ? (
                <Card>
                  <CardContent className="py-8 text-center text-slate-500">
                    <CheckCircle2 className="h-10 w-10 text-emerald-400 mx-auto mb-2" />
                    <p className="text-sm">No pending appraisals to review for this period.</p>
                  </CardContent>
                </Card>
              ) : (
                <div className="space-y-4">
                  {subordinateReviews.map((rev) => (
                    <Card key={rev.id} className="border border-slate-200">
                      <CardHeader className="pb-3 flex flex-row items-center justify-between">
                        <div>
                          <h4 className="text-base font-bold text-slate-900">
                            {rev.employee?.full_name} ({rev.employee?.employee_code})
                          </h4>
                          <p className="text-xs text-slate-500">{rev.employee?.designation}</p>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="px-2.5 py-1 text-xs font-semibold rounded-full bg-amber-50 text-amber-700">
                            {rev.status}
                          </span>
                          {rev.status !== "LOCKED" && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => handleLockReview(rev.id)}
                              className="text-xs text-rose-600 border-rose-200 hover:bg-rose-50"
                            >
                              <Lock className="h-3 w-3 mr-1" />
                              Lock
                            </Button>
                          )}
                        </div>
                      </CardHeader>
                      <CardContent className="space-y-3">
                        <div className="rounded-md bg-slate-50 p-3 text-sm">
                          <span className="text-xs font-bold text-slate-500 uppercase block mb-1">
                            Employee Self-Achievements
                          </span>
                          <p className="text-slate-800">
                            {rev.self_achievements_summary || "No summary provided."}
                          </p>
                        </div>

                        {selectedSubReview?.id === rev.id ? (
                          <form onSubmit={handleSubmitManagerReview} className="space-y-3 pt-3 border-t">
                            <label className="text-xs font-bold text-slate-700 block uppercase">
                              Manager Review Comments * (Min 5 chars)
                            </label>
                            <Textarea
                              value={managerComments}
                              onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) => setManagerComments(e.target.value)}
                              placeholder="Enter substantive performance feedback and developmental goals..."
                              rows={3}
                              required
                            />
                            <div className="flex justify-end gap-2">
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => setSelectedSubReview(null)}
                              >
                                Cancel
                              </Button>
                              <Button
                                type="submit"
                                size="sm"
                                disabled={isSubmitting}
                                className="bg-sky-600 text-white"
                              >
                                {isSubmitting ? "Saving..." : "Submit Manager Review"}
                              </Button>
                            </div>
                          </form>
                        ) : (
                          <div className="flex justify-end">
                            <Button
                              size="sm"
                              onClick={() => {
                                setSelectedSubReview(rev);
                                setManagerComments(rev.manager_review_comments || "");
                              }}
                              className="bg-sky-600 text-white text-xs"
                            >
                              Assess Employee
                            </Button>
                          </div>
                        )}
                      </CardContent>
                    </Card>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 4: TRAINING CATALOG */}
          {activeTab === "trainings" && (
            <div className="space-y-6">
              <div className="flex justify-between items-center">
                <div>
                  <h3 className="text-base font-semibold text-slate-900">
                    Capacity Building & Training Catalog
                  </h3>
                  <p className="text-sm text-slate-500">
                    Official training programs scheduled across Gujarat districts.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {trainings.map((tr) => (
                  <Card key={tr.id} className="flex flex-col justify-between">
                    <CardHeader className="pb-2">
                      <span className="text-xs font-semibold text-sky-700 bg-sky-50 px-2 py-0.5 rounded w-fit">
                        {tr.training_category || "GENERAL"}
                      </span>
                      <h4 className="text-base font-bold text-slate-900 mt-2">{tr.title}</h4>
                      <p className="text-xs text-slate-500 font-medium">Organizer: {tr.organizer}</p>
                    </CardHeader>
                    <CardContent className="space-y-2 text-xs text-slate-600">
                      <p className="line-clamp-2">{tr.description}</p>
                      <div className="pt-2 border-t space-y-1">
                        <div className="flex items-center gap-1.5">
                          <Calendar className="h-3.5 w-3.5 text-slate-400" />
                          <span>
                            {tr.start_date} to {tr.end_date}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <Clock className="h-3.5 w-3.5 text-slate-400" />
                          <span>
                            {tr.duration_days ? `${tr.duration_days} days` : "Duration TBD"} (
                            {tr.duration_hours || 0} hrs)
                          </span>
                        </div>
                        <div className="text-xs text-slate-700 font-medium mt-1">
                          Venue: {tr.venue}
                        </div>
                      </div>
                    </CardContent>
                    <CardFooter className="pt-2 border-t flex justify-end">
                      <Button
                        size="sm"
                        onClick={() => handleNominateSelf(tr.id)}
                        disabled={isSubmitting}
                        className="text-xs bg-sky-600 text-white"
                      >
                        Nominate Self
                      </Button>
                    </CardFooter>
                  </Card>
                ))}
              </div>
            </div>
          )}

          {/* TAB 5: MY PARTICIPATIONS & CERTIFICATES */}
          {activeTab === "participations" && (
            <div className="space-y-6">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  My Completed Trainings & Certificates
                </h3>
                <p className="text-sm text-slate-500">
                  Verified participation records and certificate vault.
                </p>
              </div>

              {myParticipations.length === 0 ? (
                <Card>
                  <CardContent className="py-8 text-center text-slate-500">
                    <Award className="h-10 w-10 text-slate-400 mx-auto mb-2" />
                    <p className="text-sm">No training participations recorded yet.</p>
                  </CardContent>
                </Card>
              ) : (
                <div className="space-y-3">
                  {myParticipations.map((part) => (
                    <Card key={part.id}>
                      <CardContent className="p-4 flex items-center justify-between">
                        <div>
                          <h4 className="text-sm font-bold text-slate-900">
                            {part.training?.title}
                          </h4>
                          <p className="text-xs text-slate-500">
                            {part.training?.start_date} • {part.training?.venue}
                          </p>
                          <div className="mt-1 flex items-center gap-2">
                            <span className="text-xs px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 font-medium">
                              {part.completion_status}
                            </span>
                            {part.completion_grade && (
                              <span className="text-xs text-slate-600">
                                Grade: <strong>{part.completion_grade}</strong>
                              </span>
                            )}
                          </div>
                        </div>
                        {part.certificate_storage_path && (
                          <Button size="sm" variant="outline" className="text-xs text-sky-700">
                            View Certificate
                          </Button>
                        )}
                      </CardContent>
                    </Card>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 6: TRAINING NEEDS */}
          {activeTab === "needs" && (
            <div className="space-y-6">
              <div className="flex justify-between items-center">
                <div>
                  <h3 className="text-base font-semibold text-slate-900">
                    Training Needs Identification
                  </h3>
                  <p className="text-sm text-slate-500">
                    Flag skill gaps and propose topics for upcoming capacity building programs.
                  </p>
                </div>
                <Button
                  size="sm"
                  onClick={() => setShowNeedModal(true)}
                  className="bg-sky-600 text-white text-xs flex items-center gap-1.5"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Identify Training Need
                </Button>
              </div>

              {showNeedModal && (
                <Card className="border border-sky-300 bg-sky-50/30">
                  <CardHeader className="pb-2">
                    <h4 className="text-sm font-bold text-slate-900">Identify New Training Need</h4>
                  </CardHeader>
                  <CardContent>
                    <form onSubmit={handleCreateTrainingNeed} className="space-y-3">
                      <div>
                        <label className="text-xs font-semibold text-slate-700 block mb-1">
                          Skill Gap / Proposed Topic *
                        </label>
                        <Input
                          value={needTopic}
                          onChange={(e) => setNeedTopic(e.target.value)}
                          placeholder="e.g. Micro-Irrigation Maintenance or FPO Financial Accounting"
                          required
                        />
                      </div>
                      <div>
                        <label className="text-xs font-semibold text-slate-700 block mb-1">
                          Substantive Justification * (Min 5 chars)
                        </label>
                        <Textarea
                          value={needJustification}
                          onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) => setNeedJustification(e.target.value)}
                          placeholder="Explain how this training addresses operational field challenges..."
                          rows={2}
                          required
                        />
                      </div>
                      <div>
                        <label className="text-xs font-semibold text-slate-700 block mb-1">
                          Priority Level
                        </label>
                        <select
                          value={needPriority}
                          onChange={(e) => setNeedPriority(e.target.value as any)}
                          className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-700 w-full"
                        >
                          <option value="LOW">LOW</option>
                          <option value="MEDIUM">MEDIUM</option>
                          <option value="HIGH">HIGH</option>
                          <option value="CRITICAL">CRITICAL</option>
                        </select>
                      </div>
                      <div className="flex justify-end gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => setShowNeedModal(false)}
                        >
                          Cancel
                        </Button>
                        <Button
                          type="submit"
                          size="sm"
                          disabled={isSubmitting}
                          className="bg-sky-600 text-white"
                        >
                          {isSubmitting ? "Submitting..." : "Submit Need"}
                        </Button>
                      </div>
                    </form>
                  </CardContent>
                </Card>
              )}

              {trainingNeeds.length === 0 ? (
                <Card>
                  <CardContent className="py-8 text-center text-slate-500">
                    <p className="text-sm">No training needs identified yet.</p>
                  </CardContent>
                </Card>
              ) : (
                <div className="space-y-3">
                  {trainingNeeds.map((need) => (
                    <Card key={need.id}>
                      <CardContent className="p-4 flex items-center justify-between">
                        <div>
                          <div className="flex items-center gap-2">
                            <h4 className="text-sm font-bold text-slate-900">
                              {need.skill_gap_or_topic}
                            </h4>
                            <span
                              className={`text-xs px-2 py-0.5 rounded font-semibold ${
                                need.priority === "CRITICAL"
                                  ? "bg-rose-100 text-rose-800"
                                  : need.priority === "HIGH"
                                  ? "bg-amber-100 text-amber-800"
                                  : "bg-slate-100 text-slate-700"
                              }`}
                            >
                              {need.priority}
                            </span>
                          </div>
                          <p className="text-xs text-slate-600 mt-1">{need.justification}</p>
                          <p className="text-xs text-slate-400 mt-1">
                            Identified for: {need.employee?.full_name} ({need.employee?.employee_code})
                          </p>
                        </div>
                        <span className="text-xs font-semibold px-2.5 py-1 rounded bg-slate-100 text-slate-700">
                          {need.status}
                        </span>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </AppShell>
    </ProtectedRoute>
  );
}

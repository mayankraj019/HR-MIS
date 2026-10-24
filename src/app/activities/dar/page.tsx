"use client";

import React, { useState } from "react";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { AppShell } from "@/components/layout/AppShell";
import { useAuth } from "@/context/AuthContext";
import { useSync } from "@/context/SyncContext";
import { PlatformBridge } from "@/lib/platform/bridge";
import { Card, CardHeader, CardContent, CardFooter } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { GPSLocationCapture } from "@/components/forms/GPSLocationCapture";
import { GPSCoordinate } from "@/types/ui";
import { CalendarClock, CheckCircle2, CloudUpload, ShieldCheck } from "lucide-react";

export default function DailyActivitiesPage() {
  const { employee } = useAuth();
  const { queueMutation } = useSync();

  const [activityType, setActivityType] = useState("COMMUNITY_MEETING");
  const [durationHours, setDurationHours] = useState("4.0");
  const [locationDescription, setLocationDescription] = useState("");
  const [quantifiableOutput, setQuantifiableOutput] = useState("");
  const [coordinate, setCoordinate] = useState<GPSCoordinate | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [notice, setNotice] = useState<{ type: "success" | "warning"; message: string } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!employee) return;

    const hours = parseFloat(durationHours);
    if (isNaN(hours) || hours <= 0 || hours > 24) {
      setNotice({
        type: "warning",
        message: "Duration must be between 0.5 and 24.0 hours.",
      });
      return;
    }

    if (!locationDescription.trim() || !quantifiableOutput.trim()) {
      setNotice({
        type: "warning",
        message: "Please complete location description and quantifiable output fields.",
      });
      return;
    }

    setIsSubmitting(true);
    setNotice(null);

    const now = new Date();
    const netStatus = await PlatformBridge.getNetworkStatus();
    const dummyProjectId = "00000000-0000-0000-0000-000000000001";

    const payload = {
      employee_id: employee.id,
      project_id: dummyProjectId,
      activity_date: now.toISOString().split("T")[0],
      activity_type: activityType,
      duration_hours: hours,
      location_description: locationDescription.trim(),
      quantifiable_output: quantifiableOutput.trim(),
      latitude: coordinate ? coordinate.latitude : null,
      longitude: coordinate ? coordinate.longitude : null,
      photo_storage_path: null,
    };

    try {
      await queueMutation("DAILY_ACTIVITY", payload);

      setLocationDescription("");
      setQuantifiableOutput("");
      setCoordinate(null);

      if (netStatus.connected) {
        setNotice({
          type: "success",
          message: "Daily Activity Report saved and syncing with BAIF server...",
        });
      } else {
        setNotice({
          type: "warning",
          message: "DAR entry saved to offline queue. Will synchronize automatically upon reconnection.",
        });
      }
    } catch (err: unknown) {
      setNotice({
        type: "warning",
        message: `Failed to save DAR entry: ${err instanceof Error ? err.message : String(err)}`,
      });
    } finally {
      setIsSubmitting(false);
    }
  };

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
      <AppShell pageTitle="Daily Activity Report (DAR)">
        <div className="space-y-6 max-w-3xl mx-auto">
          <div className="bg-white border border-[#CBD5E1] rounded-2xl p-6 shadow-sm">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center">
                <CalendarClock className="w-5 h-5" />
              </div>
              <div>
                <h1 className="text-base font-bold text-[#122F53]">Daily Activity Report</h1>
                <p className="text-xs text-[#64748B]">
                  Submit daily execution summary against assigned project targets.
                </p>
              </div>
            </div>
          </div>

          {notice && (
            <div
              className={`p-4 rounded-xl text-xs flex items-start gap-2.5 border ${
                notice.type === "success"
                  ? "bg-[#F0FDF4] border-[#BBF7D0] text-[#166534]"
                  : "bg-[#FFFBEB] border-[#FDE68A] text-[#92400E]"
              }`}
            >
              {notice.type === "success" ? (
                <CheckCircle2 className="w-4 h-4 text-[#15803D] mt-0.5 shrink-0" />
              ) : (
                <CloudUpload className="w-4 h-4 text-[#B45309] mt-0.5 shrink-0" />
              )}
              <div className="leading-relaxed">{notice.message}</div>
            </div>
          )}

          <Card className="border-[#CBD5E1]">
            <CardHeader>
              <h2 className="text-sm font-bold text-[#122F53]">Today&apos;s Work Summary</h2>
              <p className="text-xs text-[#64748B]">
                Queued in offline store with automated retry backoff on connectivity resumption.
              </p>
            </CardHeader>

            <form onSubmit={handleSubmit}>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Select
                    label="Activity Category"
                    value={activityType}
                    onChange={(e) => setActivityType(e.target.value)}
                    options={[
                      { label: "Community / SHG Meeting", value: "COMMUNITY_MEETING" },
                      { label: "Field Technical Training", value: "TRAINING" },
                      { label: "Demonstration & Input Distribution", value: "DEMONSTRATION" },
                      { label: "Asset Verification & Monitoring", value: "MONITORING" },
                      { label: "Office Review & M&E Reporting", value: "OFFICE_REVIEW" },
                    ]}
                  />

                  <Input
                    label="Duration (Hours)"
                    type="number"
                    step="0.5"
                    min="0.5"
                    max="24.0"
                    value={durationHours}
                    onChange={(e) => setDurationHours(e.target.value)}
                    requiredIndicator
                  />
                </div>

                <Input
                  label="Location / Village Description"
                  placeholder="e.g. Cluster office & Dahod village outreach"
                  value={locationDescription}
                  onChange={(e) => setLocationDescription(e.target.value)}
                  requiredIndicator
                />

                <div className="space-y-1.5">
                  <label className="text-sm font-medium text-[#122F53]">
                    Quantifiable Output / Beneficiaries Impacted <span className="text-[#B91C1C]">*</span>
                  </label>
                  <textarea
                    rows={3}
                    value={quantifiableOutput}
                    onChange={(e) => setQuantifiableOutput(e.target.value)}
                    placeholder="Provide specific metrics: e.g. Conducted soil health testing demo with 22 smallholder farmers..."
                    required
                    className="w-full rounded-md border border-[#E2E8F0] p-2.5 text-xs text-[#122F53] placeholder:text-[#64748B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#122F53]"
                  />
                </div>

                <div className="pt-2">
                  <GPSLocationCapture
                    label="Activity Location Fix (Optional)"
                    required={false}
                    onLocationCaptured={(coord) => setCoordinate(coord)}
                  />
                </div>
              </CardContent>

              <CardFooter className="bg-[#F8FAFC] border-t border-[#E2E8F0] p-4 flex justify-end">
                <Button
                  type="submit"
                  variant="primary"
                  disabled={isSubmitting}
                  className="bg-[#122F53] hover:bg-[#0E2542] text-white text-xs h-9 px-4 gap-1.5"
                >
                  <CheckCircle2 className="w-4 h-4" /> Submit Daily Activity Report
                </Button>
              </CardFooter>
            </form>
          </Card>

          <div className="p-4 bg-[#EFF6FF] border border-[#BFDBFE] rounded-xl text-[11px] text-[#1E40AF] flex items-start gap-2.5">
            <ShieldCheck className="w-4 h-4 text-[#1D4ED8] mt-0.5 shrink-0" />
            <div>
              <strong>Phase 1C Sync Invariant:</strong> Once submitted, your DAR entry is tracked in the
              offline mutation queue until confirmed by the database. If offline, the transaction is retained durably.
            </div>
          </div>
        </div>
      </AppShell>
    </ProtectedRoute>
  );
}

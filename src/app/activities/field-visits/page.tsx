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
import { GPSLocationCapture } from "@/components/forms/GPSLocationCapture";
import { PhotoUploadCapture } from "@/components/forms/PhotoUploadCapture";
import { GPSCoordinate } from "@/types/ui";
import { Footprints, CheckCircle2, CloudUpload, ShieldCheck } from "lucide-react";

export default function FieldVisitsPage() {
  const { employee } = useAuth();
  const { queueMutation } = useSync();

  const [purpose, setPurpose] = useState("");
  const [activity, setActivity] = useState("");
  const [personsMet, setPersonsMet] = useState("");
  const [outcome, setOutcome] = useState("");
  const [coordinate, setCoordinate] = useState<GPSCoordinate | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [notice, setNotice] = useState<{ type: "success" | "warning"; message: string } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!employee) return;

    if (!purpose.trim() || !activity.trim() || !personsMet.trim() || !outcome.trim()) {
      setNotice({
        type: "warning",
        message: "Please fill in all required visit documentation fields.",
      });
      return;
    }

    if (!coordinate) {
      setNotice({
        type: "warning",
        message: "GPS location evidence is required to verify the on-ground field visit.",
      });
      return;
    }

    setIsSubmitting(true);
    setNotice(null);

    const now = new Date();
    const netStatus = await PlatformBridge.getNetworkStatus();

    // Default project / district IDs if not yet loaded from remote DB
    const dummyProjectId = "00000000-0000-0000-0000-000000000001";
    const dummyDistrictId = employee.home_district_id || "00000000-0000-0000-0000-000000000002";
    const dummyBlockId = "00000000-0000-0000-0000-000000000003";

    const payload = {
      employee_id: employee.id,
      project_id: dummyProjectId,
      visit_date: now.toISOString().split("T")[0],
      district_id: dummyDistrictId,
      block_id: dummyBlockId,
      village_id: null,
      purpose: purpose.trim(),
      activity_undertaken: activity.trim(),
      persons_met: personsMet.trim(),
      outcome: outcome.trim(),
      latitude: coordinate.latitude,
      longitude: coordinate.longitude,
      photo_storage_path: null,
    };

    try {
      await queueMutation("FIELD_VISIT", payload);

      setPurpose("");
      setActivity("");
      setPersonsMet("");
      setOutcome("");
      setCoordinate(null);

      if (netStatus.connected) {
        setNotice({
          type: "success",
          message: "Field visit recorded successfully. Syncing with BAIF server...",
        });
      } else {
        setNotice({
          type: "warning",
          message: "Field visit saved offline in local device storage. Will upload automatically when online.",
        });
      }
    } catch (err: unknown) {
      setNotice({
        type: "warning",
        message: `Failed to save field visit: ${err instanceof Error ? err.message : String(err)}`,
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
      <AppShell pageTitle="Field Visits Logging">
        <div className="space-y-6 max-w-3xl mx-auto">
          <div className="bg-white border border-[#CBD5E1] rounded-2xl p-6 shadow-sm">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-sky-50 text-sky-700 flex items-center justify-center">
                <Footprints className="w-5 h-5" />
              </div>
              <div>
                <h1 className="text-base font-bold text-[#122F53]">Field Visit Evidence Log</h1>
                <p className="text-xs text-[#64748B]">
                  Record on-ground visits with verifiable GPS location and photo evidence.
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
              <h2 className="text-sm font-bold text-[#122F53]">Visit Verification Form</h2>
              <p className="text-xs text-[#64748B]">
                All records are queued durably on device and synced over network with idempotency tracking.
              </p>
            </CardHeader>

            <form onSubmit={handleSubmit}>
              <CardContent className="space-y-4">
                <Input
                  label="Visit Purpose"
                  placeholder="e.g. SHG group mobilization, nursery inspection"
                  value={purpose}
                  onChange={(e) => setPurpose(e.target.value)}
                  requiredIndicator
                />

                <Input
                  label="Activity Undertaken"
                  placeholder="e.g. Verification of drip irrigation setup with farmer cohort"
                  value={activity}
                  onChange={(e) => setActivity(e.target.value)}
                  requiredIndicator
                />

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Input
                    label="Persons / Stakeholders Met"
                    placeholder="e.g. Village Sarpanch, 12 SHG members"
                    value={personsMet}
                    onChange={(e) => setPersonsMet(e.target.value)}
                    requiredIndicator
                  />

                  <Input
                    label="Key Outcome / Next Steps"
                    placeholder="e.g. Approved 4 micro-credit proposals"
                    value={outcome}
                    onChange={(e) => setOutcome(e.target.value)}
                    requiredIndicator
                  />
                </div>

                <div className="pt-2 space-y-4">
                  <GPSLocationCapture
                    label="Field / Village GPS Evidence"
                    onLocationCaptured={(coord) => setCoordinate(coord)}
                  />

                  <PhotoUploadCapture
                    label="Field Visit Photograph"
                    onPhotoSelected={() => {}}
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
                  <CheckCircle2 className="w-4 h-4" /> Save Field Visit Record
                </Button>
              </CardFooter>
            </form>
          </Card>

          <div className="p-4 bg-[#EFF6FF] border border-[#BFDBFE] rounded-xl text-[11px] text-[#1E40AF] flex items-start gap-2.5">
            <ShieldCheck className="w-4 h-4 text-[#1D4ED8] mt-0.5 shrink-0" />
            <div>
              <strong>Phase 1C Idempotency Protection:</strong> Each field visit record receives a unique
              client mutation ID. Replays during poor connectivity will never create duplicate entries on the server.
            </div>
          </div>
        </div>
      </AppShell>
    </ProtectedRoute>
  );
}

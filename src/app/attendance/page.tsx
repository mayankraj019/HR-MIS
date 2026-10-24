"use client";

import React, { useState, useEffect } from "react";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { AppShell } from "@/components/layout/AppShell";
import { useAuth } from "@/context/AuthContext";
import { useSync } from "@/context/SyncContext";
import { PlatformBridge } from "@/lib/platform/bridge";
import { Card, CardHeader, CardContent, CardFooter } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { GPSLocationCapture } from "@/components/forms/GPSLocationCapture";
import { PhotoUploadCapture } from "@/components/forms/PhotoUploadCapture";
import { GPSCoordinate } from "@/types/ui";
import { MapPin, Clock, CheckCircle2, ShieldCheck, CloudUpload } from "lucide-react";

export default function AttendancePage() {
  const { employee } = useAuth();
  const { queueMutation } = useSync();

  const [capturedLocation, setCapturedLocation] = useState<GPSCoordinate | null>(null);
  const [punchStatus, setPunchStatus] = useState<"IDLE" | "PUNCHED_IN" | "PUNCHED_OUT">("IDLE");
  const [punchTimestamp, setPunchTimestamp] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<{ type: "success" | "warning"; message: string } | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Restore punch state from today's local date if already submitted
  useEffect(() => {
    const today = new Date().toISOString().split("T")[0];
    const savedPunch = localStorage.getItem(`baif_punch_${employee?.id}_${today}`);
    if (savedPunch) {
      try {
        const parsed = JSON.parse(savedPunch);
        setPunchStatus(parsed.status);
        setPunchTimestamp(parsed.time);
      } catch {
        // Ignore parsing errors
      }
    }
  }, [employee?.id]);

  const handlePunchIn = async () => {
    if (!employee) return;
    if (!capturedLocation) {
      setActionNotice({
        type: "warning",
        message: "High-accuracy GNSS coordinates are required to record morning attendance.",
      });
      return;
    }

    setIsSubmitting(true);
    setActionNotice(null);

    const now = new Date();
    const timeStr = now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    const today = now.toISOString().split("T")[0];
    const netStatus = await PlatformBridge.getNetworkStatus();

    const punchPayload = {
      employee_id: employee.id,
      attendance_date: today,
      attendance_type: "MORNING_CHECKIN" as const,
      status: "PRESENT" as const,
      check_in_time: now.toISOString(),
      latitude: capturedLocation.latitude,
      longitude: capturedLocation.longitude,
      accuracy_radius_meters: capturedLocation.accuracyMeters,
      is_mock_location: false,
      device_id: typeof navigator !== "undefined" ? navigator.userAgent.slice(0, 50) : "device",
      network_status_at_capture: netStatus.connected ? "ONLINE" : "OFFLINE",
    };

    try {
      await queueMutation("ATTENDANCE_PUNCH", punchPayload);

      setPunchStatus("PUNCHED_IN");
      setPunchTimestamp(timeStr);
      localStorage.setItem(
        `baif_punch_${employee.id}_${today}`,
        JSON.stringify({ status: "PUNCHED_IN", time: timeStr })
      );

      if (netStatus.connected) {
        setActionNotice({
          type: "success",
          message: `Morning Check-In captured at ${timeStr}. Syncing with server...`,
        });
      } else {
        setActionNotice({
          type: "warning",
          message: `Morning Check-In captured offline at ${timeStr}. Safely queued in local storage and will automatically synchronize when connectivity returns.`,
        });
      }
    } catch (err: unknown) {
      setActionNotice({
        type: "warning",
        message: `Failed to record punch: ${err instanceof Error ? err.message : String(err)}`,
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handlePunchOut = async () => {
    if (!employee) return;
    if (!capturedLocation) {
      setActionNotice({
        type: "warning",
        message: "High-accuracy GNSS coordinates are required to record checkout punch.",
      });
      return;
    }

    setIsSubmitting(true);
    setActionNotice(null);

    const now = new Date();
    const timeStr = now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    const today = now.toISOString().split("T")[0];
    const netStatus = await PlatformBridge.getNetworkStatus();

    const punchPayload = {
      employee_id: employee.id,
      attendance_date: today,
      attendance_type: "EVENING_CHECKOUT" as const,
      status: "PRESENT" as const,
      check_in_time: now.toISOString(),
      latitude: capturedLocation.latitude,
      longitude: capturedLocation.longitude,
      accuracy_radius_meters: capturedLocation.accuracyMeters,
      is_mock_location: false,
      device_id: typeof navigator !== "undefined" ? navigator.userAgent.slice(0, 50) : "device",
      network_status_at_capture: netStatus.connected ? "ONLINE" : "OFFLINE",
    };

    try {
      await queueMutation("ATTENDANCE_PUNCH", punchPayload);

      setPunchStatus("PUNCHED_OUT");
      setPunchTimestamp(timeStr);
      localStorage.setItem(
        `baif_punch_${employee.id}_${today}`,
        JSON.stringify({ status: "PUNCHED_OUT", time: timeStr })
      );

      if (netStatus.connected) {
        setActionNotice({
          type: "success",
          message: `Evening Check-Out recorded at ${timeStr}. Syncing with server...`,
        });
      } else {
        setActionNotice({
          type: "warning",
          message: `Evening Check-Out captured offline at ${timeStr}. Queued in local storage for automatic upload.`,
        });
      }
    } catch (err: unknown) {
      setActionNotice({
        type: "warning",
        message: `Failed to record checkout: ${err instanceof Error ? err.message : String(err)}`,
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
        "SUPER_ADMIN",
      ]}
    >
      <AppShell pageTitle="GPS Attendance Punch">
        <div className="space-y-6 max-w-3xl mx-auto">
          {/* Header Card */}
          <div className="bg-white border border-[#CBD5E1] rounded-2xl p-6 shadow-sm">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <span className="text-[10px] font-bold text-[#15803D] uppercase tracking-wider bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full">
                  Daily Attendance
                </span>
                <h1 className="text-lg font-bold text-[#122F53] mt-2">
                  Field Staff Attendance Verification
                </h1>
                <p className="text-xs text-[#64748B] mt-0.5">
                  Assigned Employee: <span className="font-semibold text-[#122F53]">{employee?.full_name}</span> (
                  <span className="font-mono">{employee?.employee_code}</span>)
                </p>
              </div>

              <div className="text-right">
                <div className="text-xs text-[#64748B]">Date:</div>
                <div className="text-sm font-bold text-[#122F53]">
                  {new Date().toLocaleDateString("en-IN", {
                    day: "2-digit",
                    month: "short",
                    year: "numeric",
                  })}
                </div>
              </div>
            </div>
          </div>

          {actionNotice && (
            <div
              className={`p-4 rounded-xl text-xs flex items-start gap-2.5 border ${
                actionNotice.type === "success"
                  ? "bg-[#F0FDF4] border-[#BBF7D0] text-[#166534]"
                  : "bg-[#FFFBEB] border-[#FDE68A] text-[#92400E]"
              }`}
            >
              {actionNotice.type === "success" ? (
                <CheckCircle2 className="w-4 h-4 text-[#15803D] mt-0.5 shrink-0" />
              ) : (
                <CloudUpload className="w-4 h-4 text-[#B45309] mt-0.5 shrink-0" />
              )}
              <div className="leading-relaxed">{actionNotice.message}</div>
            </div>
          )}

          {/* Punch Card */}
          <Card className="border-[#CBD5E1]">
            <CardHeader>
              <h2 className="text-sm font-bold text-[#122F53] flex items-center gap-2">
                <MapPin className="w-4 h-4 text-[#1D4ED8]" />
                Geotagged Location Evidence
              </h2>
              <p className="text-xs text-[#64748B]">
                High accuracy GNSS coordinates are captured and validated against your registered field cluster.
              </p>
            </CardHeader>

            <CardContent className="space-y-6">
              <GPSLocationCapture
                onLocationCaptured={(coord) => {
                  setCapturedLocation(coord);
                  setActionNotice(null);
                }}
              />

              <PhotoUploadCapture
                label="Selfie Photo Evidence (Optional)"
                onPhotoSelected={() => {}}
              />

              {/* Attendance Status Summary */}
              <div className="p-4 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl flex items-center justify-between">
                <div>
                  <div className="text-xs font-semibold text-[#122F53]">Attendance State</div>
                  <div className="text-[11px] text-[#64748B]">
                    {punchStatus === "IDLE"
                      ? "Awaiting morning punch"
                      : punchStatus === "PUNCHED_IN"
                      ? `Punched In at ${punchTimestamp}`
                      : `Completed work day (Punched Out at ${punchTimestamp})`}
                  </div>
                </div>

                <StatusBadge
                  status={punchStatus === "IDLE" ? "DRAFT" : punchStatus === "PUNCHED_IN" ? "PRESENT" : "CLOSED"}
                />
              </div>
            </CardContent>

            <CardFooter className="flex items-center gap-3 bg-[#F8FAFC] border-t border-[#E2E8F0] p-4">
              <Button
                variant="primary"
                disabled={punchStatus !== "IDLE" || !capturedLocation || isSubmitting}
                onClick={handlePunchIn}
                className="flex-1 bg-[#15803D] hover:bg-[#166534] text-white text-xs h-10 gap-1.5"
              >
                <CheckCircle2 className="w-4 h-4" />
                Punch In (Morning)
              </Button>

              <Button
                variant="secondary"
                disabled={punchStatus !== "PUNCHED_IN" || !capturedLocation || isSubmitting}
                onClick={handlePunchOut}
                className="flex-1 bg-[#122F53] hover:bg-[#0E2542] text-white text-xs h-10 gap-1.5"
              >
                <Clock className="w-4 h-4" />
                Punch Out (Evening)
              </Button>
            </CardFooter>
          </Card>

          {/* Database Security Policy Notice */}
          <div className="p-4 bg-[#EFF6FF] border border-[#BFDBFE] rounded-xl text-[11px] text-[#1E40AF] flex items-start gap-2.5">
            <ShieldCheck className="w-4 h-4 text-[#1D4ED8] mt-0.5 shrink-0" />
            <div>
              <strong>Phase 1C Offline Verification Invariant:</strong> Offline attendance punches record
              device timestamp (<code className="font-mono">check_in_time</code>) and server receipt timestamp
              (<code className="font-mono">server_received_at</code>) separately. Device coordinates and time are
              audited on synchronization and do not bypass PostgreSQL approval or anti-tamper triggers.
            </div>
          </div>
        </div>
      </AppShell>
    </ProtectedRoute>
  );
}

"use client";

import React, { useState, useEffect } from "react";
import { Card, CardHeader, CardContent, CardFooter } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { GPSLocationCapture } from "@/components/forms/GPSLocationCapture";
import { GPSCoordinate } from "@/types/ui";
import { WorkLocationType, TodayAttendanceSummary } from "@/types/attendance";
import { evaluateOfficeGeofence, ATTENDANCE_CONFIG } from "@/config/attendance";
import {
  Clock,
  CheckCircle2,
  Building2,
  Briefcase,
  AlertTriangle,
  CloudOff,
  FileEdit,
} from "lucide-react";
import { cn } from "@/lib/utils";

interface AttendancePunchCardProps {
  employeeName: string;
  employeeCode: string;
  summary: TodayAttendanceSummary;
  isOffline: boolean;
  isSubmitting: boolean;
  onCheckIn: (payload: {
    workLocationType: WorkLocationType;
    coord: GPSCoordinate;
    isWithinGeofence: boolean;
    distanceMeters?: number;
  }) => Promise<void>;
  onCheckOut: (coord: GPSCoordinate) => Promise<void>;
  onRequestRegularisation: () => void;
}

export function AttendancePunchCard({
  employeeName,
  employeeCode,
  summary,
  isOffline,
  isSubmitting,
  onCheckIn,
  onCheckOut,
  onRequestRegularisation,
}: AttendancePunchCardProps) {
  const [workLocationType, setWorkLocationType] = useState<WorkLocationType>("OFFICE");
  const [capturedLocation, setCapturedLocation] = useState<GPSCoordinate | null>(null);
  const [geofenceInfo, setGeofenceInfo] = useState<{
    isWithin: boolean;
    distance: number;
    officeName: string;
  } | null>(null);

  // When GPS location updates, evaluate geofence against registered offices
  useEffect(() => {
    if (capturedLocation) {
      const result = evaluateOfficeGeofence(
        capturedLocation.latitude,
        capturedLocation.longitude
      );
      setGeofenceInfo({
        isWithin: result.isWithinGeofence,
        distance: result.distanceMeters,
        officeName: result.officeName,
      });
    } else {
      setGeofenceInfo(null);
    }
  }, [capturedLocation]);

  const handlePunchInClick = async () => {
    if (!capturedLocation) return;
    await onCheckIn({
      workLocationType,
      coord: capturedLocation,
      isWithinGeofence: geofenceInfo ? geofenceInfo.isWithin : false,
      distanceMeters: geofenceInfo ? geofenceInfo.distance : undefined,
    });
  };

  const handlePunchOutClick = async () => {
    if (!capturedLocation) return;
    await onCheckOut(capturedLocation);
  };

  return (
    <Card className="border-[#CBD5E1] shadow-sm overflow-hidden">
      <CardHeader className="bg-gradient-to-r from-[#F8FAFC] to-[#EFF6FF] border-b border-[#E2E8F0] pb-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-bold text-[#15803D] uppercase tracking-wider bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full">
                Attendance Verification
              </span>
              {isOffline && (
                <span className="text-[10px] font-bold text-[#B45309] uppercase tracking-wider bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full flex items-center gap-1">
                  <CloudOff className="w-3 h-3" /> Offline Mode
                </span>
              )}
            </div>
            <h2 className="text-base font-bold text-[#122F53] mt-1.5">
              Daily Attendance Punch
            </h2>
            <p className="text-xs text-[#64748B]">
              Employee: <span className="font-semibold text-[#122F53]">{employeeName}</span> (
              <span className="font-mono text-[#1E40AF]">{employeeCode}</span>)
            </p>
          </div>

          <div className="text-left sm:text-right bg-white sm:bg-transparent p-2.5 sm:p-0 rounded-lg border sm:border-0 border-[#E2E8F0]">
            <div className="text-[11px] text-[#64748B]">Current Date</div>
            <div className="text-xs font-bold text-[#122F53]">
              {new Date().toLocaleDateString("en-IN", {
                weekday: "short",
                day: "2-digit",
                month: "short",
                year: "numeric",
              })}
            </div>
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-6 pt-6">
        {/* Offline Warning Banner */}
        {isOffline && (
          <div className="p-3.5 bg-[#FFFBEB] border border-[#FDE68A] rounded-xl text-xs text-[#92400E] flex items-start gap-2.5">
            <CloudOff className="w-4 h-4 text-[#B45309] shrink-0 mt-0.5" />
            <div>
              <strong>Offline Operation Active:</strong> Network connection is currently unavailable.
              Your attendance punch will be stored securely on your local device and automatically synchronized
              to the server as soon as connectivity is restored.
            </div>
          </div>
        )}

        {/* Work Location Type Selection (Office vs Field) */}
        {summary.canCheckIn && (
          <div>
            <label className="text-xs font-semibold text-[#122F53] block mb-2">
              Select Attendance Mode:
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setWorkLocationType("OFFICE")}
                className={cn(
                  "flex items-start gap-3 p-3.5 rounded-xl border text-left transition-all",
                  workLocationType === "OFFICE"
                    ? "bg-[#EFF6FF] border-[#3B82F6] ring-2 ring-[#3B82F6]/20 shadow-sm"
                    : "bg-white border-[#E2E8F0] hover:border-[#CBD5E1]"
                )}
              >
                <div
                  className={cn(
                    "w-8 h-8 rounded-lg flex items-center justify-center shrink-0",
                    workLocationType === "OFFICE"
                      ? "bg-[#1D4ED8] text-white"
                      : "bg-[#F1F5F9] text-[#64748B]"
                  )}
                >
                  <Building2 className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-bold text-[#122F53]">Office Attendance</div>
                  <div className="text-[11px] text-[#64748B] mt-0.5">
                    Punched from registered BAIF office with geofence perimeter validation (100m).
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setWorkLocationType("FIELD")}
                className={cn(
                  "flex items-start gap-3 p-3.5 rounded-xl border text-left transition-all",
                  workLocationType === "FIELD"
                    ? "bg-[#F0FDF4] border-[#16A34A] ring-2 ring-[#16A34A]/20 shadow-sm"
                    : "bg-white border-[#E2E8F0] hover:border-[#CBD5E1]"
                )}
              >
                <div
                  className={cn(
                    "w-8 h-8 rounded-lg flex items-center justify-center shrink-0",
                    workLocationType === "FIELD"
                      ? "bg-[#15803D] text-white"
                      : "bg-[#F1F5F9] text-[#64748B]"
                  )}
                >
                  <Briefcase className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-bold text-[#122F53]">Field Duty / Movement</div>
                  <div className="text-[11px] text-[#64748B] mt-0.5">
                    On-site village duty, farmer meetings, or cluster visits with GNSS audit trail.
                  </div>
                </div>
              </button>
            </div>
          </div>
        )}

        {/* GPS Hardware Capture */}
        <div>
          <GPSLocationCapture
            label="GNSS Location Telemetry"
            onLocationCaptured={(coord) => setCapturedLocation(coord)}
          />

          {/* Geofence Status Feedback for Office Attendance */}
          {capturedLocation && workLocationType === "OFFICE" && geofenceInfo && (
            <div
              className={cn(
                "mt-3 p-3 rounded-xl border text-xs flex items-start gap-2.5",
                geofenceInfo.isWithin
                  ? "bg-[#F0FDF4] border-[#BBF7D0] text-[#166534]"
                  : "bg-[#FFFBEB] border-[#FDE68A] text-[#92400E]"
              )}
            >
              {geofenceInfo.isWithin ? (
                <CheckCircle2 className="w-4 h-4 text-[#15803D] shrink-0 mt-0.5" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-[#B45309] shrink-0 mt-0.5" />
              )}
              <div>
                <span className="font-semibold">
                  {geofenceInfo.isWithin
                    ? "Office Geofence Verified"
                    : "Outside Registered Office Geofence"}
                </span>
                <p className="mt-0.5 text-[11px]">
                  Nearest Office: <strong>{geofenceInfo.officeName}</strong> (
                  {geofenceInfo.distance} meters away).
                  {!geofenceInfo.isWithin && (
                    <span className="block mt-1 text-[#B45309]">
                      Note: You are outside the standard 100m office perimeter. If you are on field
                      duty, please toggle <strong>Field Duty</strong> mode, or submit a regularisation
                      request if device location is drifting.
                    </span>
                  )}
                </p>
              </div>
            </div>
          )}

          {/* Accuracy Warning if GPS accuracy is poor (> 100m) */}
          {capturedLocation && capturedLocation.accuracyMeters > ATTENDANCE_CONFIG.MAX_ACCEPTABLE_ACCURACY_METERS && (
            <div className="mt-2 p-2.5 bg-[#FEF2F2] border border-[#FECACA] rounded-lg text-[11px] text-[#B91C1C] flex items-center gap-2">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              <span>
                Low GNSS Accuracy (±{capturedLocation.accuracyMeters}m). Please step outdoors or wait a few seconds
                for a stronger satellite fix.
              </span>
            </div>
          )}
        </div>

        {/* Today's Punch Summary Box */}
        <div className="p-4 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="text-xs font-semibold text-[#122F53] flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-[#1D4ED8]" />
              Today&apos;s Session Status
            </div>
            <div className="text-xs text-[#64748B] mt-1 space-y-0.5">
              {summary.state === "IDLE" && <span>Awaiting morning attendance punch.</span>}
              {summary.state === "PUNCHED_IN" && (
                <span>
                  Morning Check-In recorded at <strong>{summary.checkInTimeFormatted}</strong>.
                  Evening check-out is pending.
                </span>
              )}
              {summary.state === "PUNCHED_OUT" && (
                <span>
                  Check-In at <strong>{summary.checkInTimeFormatted}</strong> &middot; Check-Out at{" "}
                  <strong>{summary.checkOutTimeFormatted}</strong>
                  {summary.totalHours ? ` (${summary.totalHours} hrs logged)` : ""}
                </span>
              )}
              {summary.state === "REGULARISED" && (
                <span className="text-[#15803D] font-medium">
                  Attendance regularised and approved by manager.
                </span>
              )}
            </div>
          </div>

          <div className="shrink-0 flex items-center gap-2">
            <StatusBadge
              status={
                summary.state === "IDLE"
                  ? "DRAFT"
                  : summary.state === "PUNCHED_IN"
                  ? "PRESENT"
                  : summary.state === "PUNCHED_OUT"
                  ? "CLOSED"
                  : "APPROVED"
              }
            />
          </div>
        </div>
      </CardContent>

      <CardFooter className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 bg-[#F8FAFC] border-t border-[#E2E8F0] p-4">
        {summary.canCheckIn && (
          <Button
            variant="primary"
            disabled={!capturedLocation || isSubmitting}
            isLoading={isSubmitting}
            onClick={handlePunchInClick}
            className="flex-1 bg-[#15803D] hover:bg-[#166534] text-white text-xs h-10 gap-1.5"
          >
            <CheckCircle2 className="w-4 h-4" />
            Check In (Morning Punch)
          </Button>
        )}

        {summary.canCheckOut && (
          <Button
            variant="secondary"
            disabled={!capturedLocation || isSubmitting}
            isLoading={isSubmitting}
            onClick={handlePunchOutClick}
            className="flex-1 bg-[#122F53] hover:bg-[#0E2542] text-white text-xs h-10 gap-1.5"
          >
            <Clock className="w-4 h-4" />
            Check Out (Evening Punch)
          </Button>
        )}

        {summary.state === "PUNCHED_OUT" && (
          <div className="flex-1 text-center py-2 text-xs font-semibold text-[#15803D] bg-emerald-50 border border-emerald-200 rounded-lg">
            Daily work session completed successfully.
          </div>
        )}

        {summary.canRegularise && (
          <Button
            type="button"
            variant="outline"
            onClick={onRequestRegularisation}
            className="text-xs h-10 border-[#CBD5E1] text-[#122F53] hover:bg-slate-50 gap-1.5"
          >
            <FileEdit className="w-3.5 h-3.5 text-[#1D4ED8]" />
            Request Regularisation
          </Button>
        )}
      </CardFooter>
    </Card>
  );
}

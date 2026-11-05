"use client";

import React, { useState } from "react";
import { GPSCoordinate } from "@/types/ui";
import { Button } from "@/components/ui/Button";
import { MapPin, CheckCircle2, AlertTriangle, RefreshCw, XCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import { PlatformBridge } from "@/lib/platform/bridge";

export type LocationCaptureStatus = "CAPTURED" | "PERMISSION_DENIED" | "UNAVAILABLE" | "SKIPPED";

interface GPSLocationCaptureProps {
  label?: string;
  required?: boolean;
  onLocationCaptured?: (coord: GPSCoordinate | null) => void;
  onStatusChanged?: (status: LocationCaptureStatus) => void;
  className?: string;
}

export function GPSLocationCapture({
  label = "GPS Location Evidence",
  required = true,
  onLocationCaptured,
  onStatusChanged,
  className,
}: GPSLocationCaptureProps) {
  const [coordinate, setCoordinate] = useState<GPSCoordinate | null>(null);
  const [status, setStatus] = useState<LocationCaptureStatus>("UNAVAILABLE");
  const [isCapturing, setIsCapturing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const captureLocation = async () => {
    setIsCapturing(true);
    setError(null);

    try {
      const geo = await PlatformBridge.getCurrentLocation();
      const coord: GPSCoordinate = {
        latitude: Number(geo.latitude.toFixed(6)),
        longitude: Number(geo.longitude.toFixed(6)),
        accuracyMeters: Math.round(geo.accuracy),
        timestamp: geo.timestamp,
      };
      setCoordinate(coord);
      setStatus("CAPTURED");
      setIsCapturing(false);
      onLocationCaptured?.(coord);
      onStatusChanged?.("CAPTURED");
    } catch (err: unknown) {
      setIsCapturing(false);
      const message = err instanceof Error ? err.message : "Failed to obtain GNSS location fix.";
      setError(message);

      const resolvedStatus = message.toLowerCase().includes("permission")
        ? "PERMISSION_DENIED"
        : "UNAVAILABLE";
      setStatus(resolvedStatus);
      onStatusChanged?.(resolvedStatus);
    }
  };

  const handleSkipOrClear = () => {
    setCoordinate(null);
    setStatus("SKIPPED");
    setError(null);
    onLocationCaptured?.(null);
    onStatusChanged?.("SKIPPED");
  };

  const getAccuracyBadge = (acc: number) => {
    if (acc <= 25) {
      return {
        label: `High Accuracy (±${acc}m)`,
        style: "bg-[#F0FDF4] text-[#15803D] border-[#BBF7D0]",
      };
    } else if (acc <= 75) {
      return {
        label: `Acceptable (±${acc}m)`,
        style: "bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]",
      };
    } else {
      return {
        label: `Low Accuracy (±${acc}m)`,
        style: "bg-[#FEF3C7] text-[#B45309] border-[#FDE68A]",
      };
    }
  };

  return (
    <div className={cn("w-full flex flex-col gap-2 text-left", className)}>
      <div className="flex items-center justify-between">
        <label className="text-xs font-semibold text-[#122F53] flex items-center gap-1.5">
          <MapPin className="w-3.5 h-3.5 text-[#122F53]" />
          {label}
          {required ? (
            <span className="text-[#B91C1C] font-bold">*</span>
          ) : (
            <span className="text-[11px] font-normal text-[#64748B]">(Optional)</span>
          )}
        </label>
        {coordinate && (
          <span className="text-[11px] text-[#1D4ED8] font-medium">
            Acquired at {new Date(coordinate.timestamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })}
          </span>
        )}
      </div>

      <div className="p-3.5 bg-white border border-[#E2E8F0] rounded-xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-subtle hover:border-[#87CEEB] transition-colors">
        {coordinate ? (
          <div className="flex items-start sm:items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-[#F0FDF4] text-[#15803D] flex items-center justify-center shrink-0 border border-[#BBF7D0] shadow-sm">
              <CheckCircle2 className="w-4 h-4 text-[#15803D]" />
            </div>
            <div>
              <div className="text-xs font-semibold text-[#122F53] font-mono flex items-center gap-2">
                <span>{coordinate.latitude.toFixed(6)}° N, {coordinate.longitude.toFixed(6)}° E</span>
              </div>
              <div className="mt-1 flex items-center gap-2">
                <span
                  className={cn(
                    "px-2 py-0.5 text-[10px] font-semibold border rounded-full",
                    getAccuracyBadge(coordinate.accuracyMeters).style
                  )}
                >
                  {getAccuracyBadge(coordinate.accuracyMeters).label}
                </span>
                <span className="text-[10px] text-[#64748B] font-medium">GNSS Hardware Lock</span>
              </div>
            </div>
          </div>
        ) : status === "SKIPPED" ? (
          <div className="flex items-center gap-3 text-[#64748B]">
            <div className="w-9 h-9 rounded-full bg-[#F1F5F9] flex items-center justify-center shrink-0 text-[#64748B] border border-[#E2E8F0]">
              <XCircle className="w-4 h-4 text-[#64748B]" />
            </div>
            <div className="text-xs">
              <span className="font-semibold text-[#475569]">GPS skipped by user.</span>
              <p className="text-[11px] text-[#64748B]">Proceeding with village and location name only.</p>
            </div>
          </div>
        ) : (
          <div className="flex items-center gap-3 text-[#64748B]">
            <div className="w-9 h-9 rounded-full bg-[#EAF1F8] flex items-center justify-center shrink-0 text-[#122F53] border border-[#E2E8F0]">
              <MapPin className="w-4 h-4" />
            </div>
            <div className="text-xs">
              <span className="font-semibold text-[#122F53]">No GNSS coordinates acquired yet.</span>
              <p className="text-[11px] text-[#64748B]">
                {required
                  ? "Mandatory for official field visits & attendance proof."
                  : "Optional GPS evidence. You may proceed without GPS if unavailable."}
              </p>
            </div>
          </div>
        )}

        <div className="flex items-center gap-2 w-full sm:w-auto shrink-0">
          <Button
            type="button"
            size="sm"
            variant={coordinate ? "secondary" : "primary"}
            isLoading={isCapturing}
            onClick={captureLocation}
            className="flex-1 sm:flex-initial"
          >
            {coordinate ? (
              <>
                <RefreshCw className="w-3.5 h-3.5 mr-1" /> Re-acquire
              </>
            ) : (
              <>
                <MapPin className="w-3.5 h-3.5 mr-1" /> Acquire GPS
              </>
            )}
          </Button>

          {!required && (coordinate || error) && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={handleSkipOrClear}
              className="text-[#64748B]"
            >
              Skip GPS
            </Button>
          )}
        </div>
      </div>

      {error && (
        <div className="flex items-center justify-between gap-1.5 text-xs text-[#B91C1C] bg-[#FEF2F2] p-2.5 rounded-lg border border-[#FECACA]">
          <div className="flex items-center gap-1.5">
            <AlertTriangle className="w-4 h-4 shrink-0 text-[#B91C1C]" />
            <span>{error}</span>
          </div>
          {!required && (
            <button
              type="button"
              onClick={handleSkipOrClear}
              className="text-xs font-semibold underline text-[#991B1B] hover:text-[#7F1D1D] ml-2 shrink-0"
            >
              Proceed without GPS
            </button>
          )}
        </div>
      )}
    </div>
  );
}

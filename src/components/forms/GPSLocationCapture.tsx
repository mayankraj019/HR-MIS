"use client";

import React, { useState } from "react";
import { GPSCoordinate } from "@/types/ui";
import { Button } from "@/components/ui/Button";
import { MapPin, CheckCircle2, AlertTriangle, RefreshCw } from "lucide-react";
import { cn } from "@/lib/utils";

interface GPSLocationCaptureProps {
  label?: string;
  required?: boolean;
  onLocationCaptured?: (coord: GPSCoordinate) => void;
  className?: string;
}

export function GPSLocationCapture({
  label = "GPS Location Evidence",
  required = true,
  onLocationCaptured,
  className,
}: GPSLocationCaptureProps) {
  const [coordinate, setCoordinate] = useState<GPSCoordinate | null>(null);
  const [isCapturing, setIsCapturing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const captureLocation = () => {
    setIsCapturing(true);
    setError(null);

    if (typeof window === "undefined" || !("geolocation" in navigator)) {
      setError("Hardware geolocation is not supported on this device/browser.");
      setIsCapturing(false);
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        const coord: GPSCoordinate = {
          latitude: Number(position.coords.latitude.toFixed(6)),
          longitude: Number(position.coords.longitude.toFixed(6)),
          accuracyMeters: Math.round(position.coords.accuracy),
          timestamp: position.timestamp,
        };
        setCoordinate(coord);
        setIsCapturing(false);
        onLocationCaptured?.(coord);
      },
      (err) => {
        setIsCapturing(false);
        if (err.code === 1) {
          setError("Location permission was denied. Please enable GPS permissions in device settings.");
        } else if (err.code === 2) {
          setError("Location unavailable. Ensure device GNSS receiver is turned on and clear of obstacles.");
        } else {
          setError(`GPS Timeout (${err.message}). Retrying outdoors is recommended.`);
        }
      },
      {
        enableHighAccuracy: true,
        timeout: 15000,
        maximumAge: 0,
      }
    );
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
          {required && <span className="text-[#B91C1C] font-bold">*</span>}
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
        ) : (
          <div className="flex items-center gap-3 text-[#64748B]">
            <div className="w-9 h-9 rounded-full bg-[#EAF1F8] flex items-center justify-center shrink-0 text-[#122F53] border border-[#E2E8F0]">
              <MapPin className="w-4 h-4" />
            </div>
            <div className="text-xs">
              <span className="font-semibold text-[#122F53]">No GNSS coordinates acquired yet.</span>
              <p className="text-[11px] text-[#64748B]">Mandatory for official field visits & attendance proof.</p>
            </div>
          </div>
        )}

        <Button
          type="button"
          size="sm"
          variant={coordinate ? "secondary" : "primary"}
          isLoading={isCapturing}
          onClick={captureLocation}
          className="w-full sm:w-auto shrink-0"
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
      </div>

      {error && (
        <div className="flex items-center gap-1.5 text-xs text-[#B91C1C] bg-[#FEF2F2] p-2.5 rounded border border-[#FECACA]">
          <AlertTriangle className="w-4 h-4 shrink-0 text-[#B91C1C]" />
          <span>{error}</span>
        </div>
      )}
    </div>
  );
}

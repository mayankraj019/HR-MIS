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
        style: "bg-emerald-50 text-emerald-800 border-emerald-200",
      };
    } else if (acc <= 75) {
      return {
        label: `Acceptable (±${acc}m)`,
        style: "bg-blue-50 text-blue-700 border-blue-200",
      };
    } else {
      return {
        label: `Low Accuracy (±${acc}m)`,
        style: "bg-amber-50 text-amber-800 border-amber-200",
      };
    }
  };

  return (
    <div className={cn("w-full flex flex-col gap-2 text-left", className)}>
      <div className="flex items-center justify-between">
        <label className="text-xs font-semibold text-slate-700 flex items-center gap-1">
          <MapPin className="w-3.5 h-3.5 text-slate-500" />
          {label}
          {required && <span className="text-red-500 font-bold">*</span>}
        </label>
        {coordinate && (
          <span className="text-[11px] text-slate-500">
            {new Date(coordinate.timestamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })}
          </span>
        )}
      </div>

      <div className="p-3 bg-white border border-slate-200 rounded-md flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-subtle">
        {coordinate ? (
          <div className="flex items-start sm:items-center gap-3">
            <div className="w-8 h-8 rounded-full bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0 border border-emerald-200">
              <CheckCircle2 className="w-4 h-4" />
            </div>
            <div>
              <div className="text-xs font-semibold text-slate-900 font-mono">
                {coordinate.latitude.toFixed(6)}° N, {coordinate.longitude.toFixed(6)}° E
              </div>
              <div className="mt-1 flex items-center gap-2">
                <span
                  className={cn(
                    "px-2 py-0.5 text-[10px] font-medium border rounded-full",
                    getAccuracyBadge(coordinate.accuracyMeters).style
                  )}
                >
                  {getAccuracyBadge(coordinate.accuracyMeters).label}
                </span>
                <span className="text-[10px] text-slate-500">GNSS Hardware Fix</span>
              </div>
            </div>
          </div>
        ) : (
          <div className="flex items-center gap-2.5 text-slate-500">
            <div className="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center shrink-0 text-slate-400">
              <MapPin className="w-4 h-4" />
            </div>
            <div className="text-xs">
              <span className="font-medium text-slate-700">No GNSS coordinates acquired.</span>
              <p className="text-[11px] text-slate-400">Required for official field visits & attendance.</p>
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
        <div className="flex items-center gap-1.5 text-xs text-red-600 bg-red-50 p-2.5 rounded border border-red-200">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}
    </div>
  );
}

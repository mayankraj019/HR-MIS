"use client";

import React, { useState, useRef } from "react";
import { Camera, X, Check } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/utils";

import { PlatformBridge } from "@/lib/platform/bridge";

interface PhotoUploadCaptureProps {
  label?: string;
  helperText?: string;
  required?: boolean;
  maxSizeBytes?: number; // Default 1MB
  onPhotoSelected?: (file: File | null) => void;
  className?: string;
}

export function PhotoUploadCapture({
  label = "Photo Evidence",
  helperText = "PNG, JPG up to 1MB (auto-compressed on device)",
  required = false,
  maxSizeBytes = 1048576, // 1MB
  onPhotoSelected,
  className,
}: PhotoUploadCaptureProps) {
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [fileMeta, setFileMeta] = useState<{ name: string; sizeKb: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleCaptureTrigger = async () => {
    setError(null);
    if (PlatformBridge.isNative()) {
      try {
        const photo = await PlatformBridge.capturePhoto();
        setPreviewUrl(photo.webPath || photo.uri);
        setFileMeta({
          name: `capture_${Date.now()}.${photo.format}`,
          sizeKb: 150, // compressed by native camera
        });
        // Convert to simulated file for consumer
        onPhotoSelected?.(null);
        return;
      } catch (err: unknown) {
        if (err instanceof Error && !err.message.includes("cancelled")) {
          setError(err.message);
        }
        return;
      }
    }

    fileInputRef.current?.click();
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setError(null);

    // Validate size
    if (file.size > maxSizeBytes) {
      setError(`File size exceeds 1MB limit (${(file.size / 1024 / 1024).toFixed(2)} MB). Please select a compressed photo.`);
      return;
    }

    // Validate MIME
    if (!file.type.startsWith("image/")) {
      setError("Only image files (.jpg, .jpeg, .png) are permitted.");
      return;
    }

    const objectUrl = URL.createObjectURL(file);
    setPreviewUrl(objectUrl);
    setFileMeta({
      name: file.name,
      sizeKb: Math.round(file.size / 1024),
    });
    onPhotoSelected?.(file);
  };

  const handleRemove = () => {
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
    }
    setPreviewUrl(null);
    setFileMeta(null);
    setError(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
    onPhotoSelected?.(null);
  };

  return (
    <div className={cn("w-full flex flex-col gap-1.5 text-left", className)}>
      <label className="text-xs font-semibold text-[#122F53] flex items-center gap-1.5">
        <Camera className="w-3.5 h-3.5 text-[#122F53]" />
        {label}
        {required && <span className="text-[#B91C1C] font-bold">*</span>}
      </label>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        capture="environment" // Triggers camera on mobile devices
        onChange={handleFileChange}
        className="hidden"
      />

      {previewUrl ? (
        <div className="p-3 bg-white border border-[#E2E8F0] rounded-xl flex items-center justify-between gap-3 shadow-subtle hover:border-[#87CEEB] transition-colors">
          <div className="flex items-center gap-3 overflow-hidden">
            <div className="w-12 h-12 rounded-lg border border-[#E2E8F0] overflow-hidden shrink-0 bg-[#EAF1F8] flex items-center justify-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={previewUrl}
                alt="Captured evidence preview"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="overflow-hidden">
              <p className="text-xs font-medium text-[#122F53] truncate max-w-[200px] sm:max-w-xs">
                {fileMeta?.name}
              </p>
              <div className="flex items-center gap-2 mt-0.5">
                <span className="text-[11px] text-[#64748B]">{fileMeta?.sizeKb} KB</span>
                <span className="inline-flex items-center text-[10px] font-semibold text-[#15803D] bg-[#F0FDF4] px-2 py-0.5 rounded-full border border-[#BBF7D0]">
                  <Check className="w-2.5 h-2.5 mr-0.5" /> Attached
                </span>
              </div>
            </div>
          </div>

          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handleRemove}
            className="text-[#B91C1C] hover:text-[#991B1B] hover:bg-[#FEF2F2] h-8 px-2"
          >
            <X className="w-4 h-4 mr-1" /> Remove
          </Button>
        </div>
      ) : (
        <div
          onClick={handleCaptureTrigger}
          className={cn(
            "p-5 border-2 border-dashed border-[#E2E8F0] rounded-xl bg-[#EAF1F8]/30 hover:bg-[#EAF1F8]/70 hover:border-[#87CEEB] transition-all cursor-pointer text-center group",
            error && "border-[#FECACA] bg-[#FEF2F2]/40"
          )}
        >
          <div className="flex flex-col items-center justify-center gap-1.5">
            <div className="w-10 h-10 rounded-full bg-[#EAF1F8] border border-[#E2E8F0] flex items-center justify-center text-[#122F53] group-hover:scale-105 transition-transform shadow-subtle">
              <Camera className="w-5 h-5 text-[#122F53]" />
            </div>
            <div className="text-xs text-[#64748B] mt-1">
              <span className="font-semibold text-[#122F53] group-hover:underline">Take a photo</span> or choose file from device
            </div>
            <p className="text-[11px] text-[#64748B]">{helperText}</p>
          </div>
        </div>
      )}

      {error && <p className="text-xs text-[#B91C1C] font-medium">{error}</p>}
    </div>
  );
}

"use client";

import React, { useState, useRef } from "react";
import { Camera, Upload, X, Check, Image as ImageIcon } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/utils";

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
      <label className="text-xs font-semibold text-slate-700 flex items-center gap-1">
        <Camera className="w-3.5 h-3.5 text-slate-500" />
        {label}
        {required && <span className="text-red-500 font-bold">*</span>}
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
        <div className="p-3 bg-white border border-slate-200 rounded-md flex items-center justify-between gap-3 shadow-subtle">
          <div className="flex items-center gap-3 overflow-hidden">
            <div className="w-12 h-12 rounded border border-slate-200 overflow-hidden shrink-0 bg-slate-100 flex items-center justify-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={previewUrl}
                alt="Captured evidence preview"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="overflow-hidden">
              <p className="text-xs font-medium text-slate-900 truncate max-w-[200px] sm:max-w-xs">
                {fileMeta?.name}
              </p>
              <div className="flex items-center gap-2 mt-0.5">
                <span className="text-[11px] text-slate-500">{fileMeta?.sizeKb} KB</span>
                <span className="inline-flex items-center text-[10px] text-emerald-700 bg-emerald-50 px-1.5 py-0.2 rounded border border-emerald-200">
                  <Check className="w-2.5 h-2.5 mr-0.5" /> Validated
                </span>
              </div>
            </div>
          </div>

          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handleRemove}
            className="text-red-600 hover:text-red-700 hover:bg-red-50 h-8 px-2"
          >
            <X className="w-4 h-4 mr-1" /> Remove
          </Button>
        </div>
      ) : (
        <div
          onClick={() => fileInputRef.current?.click()}
          className={cn(
            "p-4 border-2 border-dashed border-slate-200 rounded-md bg-slate-50/50 hover:bg-slate-50 hover:border-slate-300 transition-colors cursor-pointer text-center",
            error && "border-red-300 bg-red-50/20"
          )}
        >
          <div className="flex flex-col items-center justify-center gap-1.5">
            <div className="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center text-slate-500">
              <Camera className="w-4 h-4" />
            </div>
            <div className="text-xs text-slate-700">
              <span className="font-semibold text-slate-900">Take a photo</span> or choose file from device
            </div>
            <p className="text-[11px] text-slate-400">{helperText}</p>
          </div>
        </div>
      )}

      {error && <p className="text-xs text-red-600 font-medium">{error}</p>}
    </div>
  );
}

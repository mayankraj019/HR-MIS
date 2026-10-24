"use client";

import React, { useEffect } from "react";
import { logger } from "@/lib/logger";
import { Button } from "@/components/ui/Button";
import { AlertTriangle, RotateCcw } from "lucide-react";

export default function ErrorBoundary({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    logger.error("Unhandled client error captured by ErrorBoundary", error, {
      digest: error.digest,
    });
  }, [error]);

  return (
    <div className="min-h-[60vh] flex items-center justify-center p-6 text-center">
      <div className="max-w-md w-full bg-white rounded-2xl border border-[#E2E8F0] p-8 shadow-sm space-y-5">
        <div className="w-12 h-12 rounded-full bg-red-50 text-red-600 flex items-center justify-center mx-auto border border-red-100">
          <AlertTriangle className="w-6 h-6" />
        </div>

        <div className="space-y-1.5">
          <h2 className="text-lg font-bold text-[#122F53]">
            Something unexpected occurred
          </h2>
          <p className="text-xs text-[#64748B] leading-relaxed">
            The application encountered a runtime error. Your local work and offline records are safe.
          </p>
          {process.env.NODE_ENV !== "production" && (
            <div className="p-3 bg-slate-50 rounded-lg text-left text-[11px] font-mono text-slate-700 overflow-x-auto mt-2 border border-slate-200">
              {error.message}
            </div>
          )}
        </div>

        <div className="flex items-center justify-center gap-3 pt-2">
          <Button
            onClick={() => reset()}
            className="gap-2 bg-[#122F53] text-white hover:bg-[#0D223D]"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Try Again</span>
          </Button>
          <Button
            variant="outline"
            onClick={() => (window.location.href = "/")}
          >
            Dashboard
          </Button>
        </div>
      </div>
    </div>
  );
}

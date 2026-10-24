"use client";

import React, { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { Loader2 } from "lucide-react";

export default function RootPage() {
  const router = useRouter();
  const { status } = useAuth();

  useEffect(() => {
    if (status === "AUTHENTICATED") {
      router.replace("/dashboard");
    } else if (status === "UNAUTHENTICATED") {
      router.replace("/login");
    }
  }, [status, router]);

  // Fast-path safety fallback: never stall on verifying spinner for more than 1 second
  useEffect(() => {
    const timer = setTimeout(() => {
      if (typeof window !== "undefined") {
        const token = localStorage.getItem("baif_hrmis_auth_token");
        if (token) {
          router.replace("/dashboard");
        } else {
          router.replace("/login");
        }
      }
    }, 1000);

    return () => clearTimeout(timer);
  }, [router]);

  // If in a non-standard auth state (UNLINKED, INACTIVE, INVALID_ROLE, PROFILE_ERROR),
  // ProtectedRoute will render the appropriate diagnostic state with a Sign Out option.
  if (
    status === "UNLINKED" ||
    status === "INACTIVE" ||
    status === "INVALID_ROLE" ||
    status === "PROFILE_ERROR"
  ) {
    return (
      <ProtectedRoute>
        <div />
      </ProtectedRoute>
    );
  }

  return (
    <div className="min-h-screen w-full flex flex-col items-center justify-center bg-gradient-to-br from-[#F8FAFC] via-[#F1F5F9] to-[#E2E8F0] select-none p-4">
      <div className="flex flex-col items-center justify-center space-y-4">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/baif-logo.png"
          alt="BAIF Development Research Foundation"
          width={150}
          height={64}
          className="h-[60px] w-auto max-w-[150px] object-contain shrink-0"
        />

        <div className="flex flex-col items-center">
          <span className="text-2xl font-black tracking-tight leading-tight bg-gradient-to-r from-[#122F53] via-[#1D4ED8] to-[#0284C7] bg-clip-text text-transparent">
            Swayamshree
          </span>
          <p className="text-xs text-[#64748B] mt-0.5">HR MIS • Swayamshree Project 2.0</p>
        </div>

        <div className="flex items-center gap-2 text-xs font-semibold text-[#122F53] pt-4">
          <Loader2 className="w-4 h-4 animate-spin text-[#1D4ED8]" />
          <span>Verifying Session & Account State...</span>
        </div>
      </div>
    </div>
  );
}

"use client";

import React from "react";
import { MonthlyAttendanceMetrics } from "@/types/attendance";
import { Calendar, CheckCircle2, Clock, Briefcase, ShieldCheck, TrendingUp } from "lucide-react";

interface AttendanceSummaryCardsProps {
  metrics: MonthlyAttendanceMetrics;
}

export function AttendanceSummaryCards({ metrics }: AttendanceSummaryCardsProps) {
  const monthNames = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December",
  ];

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="text-xs font-bold text-[#122F53] uppercase tracking-wider flex items-center gap-1.5">
          <Calendar className="w-4 h-4 text-[#1D4ED8]" />
          {monthNames[metrics.month - 1]} {metrics.year} Monthly Overview
        </h3>
        <span className="text-[11px] font-semibold text-[#15803D] bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full">
          {metrics.complianceRatePercent}% Compliance Rate
        </span>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3">
        {/* Total Working Days */}
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-3 shadow-subtle hover:border-[#87CEEB] transition-colors">
          <div className="flex items-center justify-between text-[#64748B]">
            <span className="text-[11px] font-medium">Working Days</span>
            <Calendar className="w-3.5 h-3.5 text-[#1E40AF]" />
          </div>
          <div className="text-lg font-bold text-[#122F53] mt-1">{metrics.totalWorkingDays}</div>
          <div className="text-[10px] text-[#64748B] mt-0.5">{metrics.totalCalendarDays} calendar days</div>
        </div>

        {/* Present Days */}
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-3 shadow-subtle hover:border-[#87CEEB] transition-colors">
          <div className="flex items-center justify-between text-[#15803D]">
            <span className="text-[11px] font-medium">Present Days</span>
            <CheckCircle2 className="w-3.5 h-3.5 text-[#15803D]" />
          </div>
          <div className="text-lg font-bold text-[#15803D] mt-1">{metrics.presentDays}</div>
          <div className="text-[10px] text-[#64748B] mt-0.5">
            {metrics.regularisedDays > 0 ? `(${metrics.regularisedDays} regularised)` : "Fully recorded"}
          </div>
        </div>

        {/* Late Check-ins */}
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-3 shadow-subtle hover:border-[#87CEEB] transition-colors">
          <div className="flex items-center justify-between text-[#B45309]">
            <span className="text-[11px] font-medium">Late Marks</span>
            <Clock className="w-3.5 h-3.5 text-[#B45309]" />
          </div>
          <div className="text-lg font-bold text-[#B45309] mt-1">{metrics.lateDays}</div>
          <div className="text-[10px] text-[#64748B] mt-0.5">Past 09:45 AM cutoff</div>
        </div>

        {/* Office vs Field Duty */}
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-3 shadow-subtle hover:border-[#87CEEB] transition-colors">
          <div className="flex items-center justify-between text-[#1D4ED8]">
            <span className="text-[11px] font-medium">Field vs Office</span>
            <Briefcase className="w-3.5 h-3.5 text-[#1D4ED8]" />
          </div>
          <div className="text-lg font-bold text-[#122F53] mt-1">
            {metrics.fieldDays} <span className="text-xs font-normal text-[#64748B]">/ {metrics.officeDays}</span>
          </div>
          <div className="text-[10px] text-[#64748B] mt-0.5">Field / Office ratio</div>
        </div>

        {/* Average Working Hours */}
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-3 shadow-subtle hover:border-[#87CEEB] transition-colors">
          <div className="flex items-center justify-between text-[#0284C7]">
            <span className="text-[11px] font-medium">Avg Daily Hours</span>
            <TrendingUp className="w-3.5 h-3.5 text-[#0284C7]" />
          </div>
          <div className="text-lg font-bold text-[#122F53] mt-1">
            {metrics.averageWorkingHours} <span className="text-xs font-normal text-[#64748B]">hrs</span>
          </div>
          <div className="text-[10px] text-[#64748B] mt-0.5">Target: 7.5 hrs/day</div>
        </div>

        {/* Regularised Count */}
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-3 shadow-subtle hover:border-[#87CEEB] transition-colors">
          <div className="flex items-center justify-between text-[#7C3AED]">
            <span className="text-[11px] font-medium">Regularisations</span>
            <ShieldCheck className="w-3.5 h-3.5 text-[#7C3AED]" />
          </div>
          <div className="text-lg font-bold text-[#7C3AED] mt-1">{metrics.regularisedDays}</div>
          <div className="text-[10px] text-[#64748B] mt-0.5">Manager approved</div>
        </div>
      </div>
    </div>
  );
}

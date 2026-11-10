"use client";

import React, { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { AppShell } from "@/components/layout/AppShell";
import { useAuth } from "@/context/AuthContext";
import { useSync } from "@/context/SyncContext";
import { Card, CardHeader, CardContent } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Select } from "@/components/ui/Select";
import { ROLES } from "@/types/roles";
import {
  User,
  Globe,
  Bell,
  Wifi,
  Shield,
  KeyRound,
  CheckCircle2,
  RefreshCw,
  Trash2,
} from "lucide-react";

interface UserPreferences {
  language: "en" | "gu" | "hi";
  dateFormat: "DD/MM/YYYY" | "YYYY-MM-DD";
  syncInterval: "5" | "15" | "30" | "manual";
  notifyEmail: boolean;
  notifySms: boolean;
  notifyInApp: boolean;
  notifyDailyReminder: boolean;
}

const DEFAULT_PREFERENCES: UserPreferences = {
  language: "en",
  dateFormat: "DD/MM/YYYY",
  syncInterval: "15",
  notifyEmail: true,
  notifySms: false,
  notifyInApp: true,
  notifyDailyReminder: true,
};

export default function SettingsPage() {
  const router = useRouter();
  const { user, employee, role, activeRole, signOut } = useAuth();
  const { syncStatus, pendingCount, syncNow } = useSync();

  const [preferences, setPreferences] = useState<UserPreferences>(DEFAULT_PREFERENCES);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [purgingCache, setPurgingCache] = useState(false);
  const [purgeSuccess, setPurgeSuccess] = useState(false);

  const currentRole = activeRole || role || "EMPLOYEE";
  const roleDef = ROLES[currentRole] || ROLES.EMPLOYEE;

  // Load Preferences from localStorage
  useEffect(() => {
    if (typeof window !== "undefined") {
      try {
        const stored = localStorage.getItem("baif_hrmis_user_preferences");
        if (stored) {
          setPreferences({ ...DEFAULT_PREFERENCES, ...JSON.parse(stored) });
        }
      } catch {
        // Use default
      }
    }
  }, []);

  // Save Preferences
  const handleSavePreferences = () => {
    if (typeof window !== "undefined") {
      try {
        localStorage.setItem(
          "baif_hrmis_user_preferences",
          JSON.stringify(preferences)
        );
        setSaveSuccess(true);
        setTimeout(() => setSaveSuccess(false), 3000);
      } catch (err) {
        console.warn("Failed to persist user preferences:", err);
      }
    }
  };

  // Purge local offline cache
  const handlePurgeOfflineCache = () => {
    if (typeof window !== "undefined") {
      try {
        setPurgingCache(true);
        localStorage.removeItem("baif_offline_mutation_queue");
        localStorage.removeItem("baif_offline_cache_metadata");
        setPurgeSuccess(true);
        setTimeout(() => setPurgeSuccess(false), 3000);
      } finally {
        setPurgingCache(false);
      }
    }
  };

  return (
    <ProtectedRoute
      allowedRoles={[
        "SUPER_ADMIN",
        "PROGRAMME_MANAGER",
        "STATE_MANAGER",
        "DISTRICT_MANAGER",
        "BLOCK_MANAGER",
        "MIS_MANAGER",
        "EMPLOYEE",
      ]}
    >
      <AppShell pageTitle="Settings & Preferences">
        <div className="space-y-6 max-w-4xl mx-auto text-left">
          {/* Header Banner */}
          <div className="bg-gradient-to-r from-[#122F53] via-[#1E3A8A] to-[#0284C7] rounded-2xl p-6 text-white shadow-md flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-white/20 uppercase tracking-wider">
                  Personal Preferences
                </span>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold border border-white/30">
                  {roleDef.title}
                </span>
              </div>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight">
                Account Settings & Preferences
              </h1>
              <p className="text-xs sm:text-sm text-blue-100/90 leading-relaxed">
                Configure your display language, offline synchronization behavior, and notification preferences.
              </p>
            </div>

            <Button
              size="sm"
              variant="outline"
              onClick={() => router.push("/employees/me")}
              className="bg-white/10 hover:bg-white/20 text-white border-white/30 text-xs gap-1.5 self-start sm:self-auto shrink-0"
            >
              <User className="w-3.5 h-3.5" />
              View Full Profile
            </Button>
          </div>

          {/* Success Alert */}
          {saveSuccess && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-xs flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>Preferences saved successfully to local device storage.</span>
            </div>
          )}

          {/* User Profile Card */}
          <Card className="border-[#CBD5E1]">
            <CardHeader className="py-3 px-4 border-b border-[#E2E8F0]">
              <div className="flex items-center gap-2">
                <User className="w-4 h-4 text-slate-600" />
                <h2 className="text-sm font-bold text-[#122F53]">Authenticated User Identity</h2>
              </div>
            </CardHeader>
            <CardContent className="p-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                <div className="p-2.5 bg-slate-50 rounded-lg border border-slate-200">
                  <span className="text-[10px] font-semibold text-slate-500 block">Full Name</span>
                  <span className="font-bold text-slate-900">{employee?.full_name || "Staff Member"}</span>
                </div>
                <div className="p-2.5 bg-slate-50 rounded-lg border border-slate-200">
                  <span className="text-[10px] font-semibold text-slate-500 block">Employee Code</span>
                  <span className="font-bold font-mono text-slate-900">{employee?.employee_code || "Pending"}</span>
                </div>
                <div className="p-2.5 bg-slate-50 rounded-lg border border-slate-200">
                  <span className="text-[10px] font-semibold text-slate-500 block">Official Email</span>
                  <span className="font-bold text-slate-900 truncate block">{employee?.official_email || user?.email || "N/A"}</span>
                </div>
                <div className="p-2.5 bg-slate-50 rounded-lg border border-slate-200">
                  <span className="text-[10px] font-semibold text-slate-500 block">Assigned Designation</span>
                  <span className="font-bold text-slate-900">{employee?.designation || roleDef.title}</span>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Regional & Language Preferences */}
          <Card className="border-[#CBD5E1]">
            <CardHeader className="py-3 px-4 border-b border-[#E2E8F0]">
              <div className="flex items-center gap-2">
                <Globe className="w-4 h-4 text-blue-600" />
                <h2 className="text-sm font-bold text-[#122F53]">Language & Regional Settings</h2>
              </div>
            </CardHeader>
            <CardContent className="p-4 space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Interface Language
                  </label>
                  <Select
                    value={preferences.language}
                    onChange={(e) =>
                      setPreferences((prev) => ({
                        ...prev,
                        language: e.target.value as any,
                      }))
                    }
                    className="text-xs"
                  >
                    <option value="en">English (Default)</option>
                    <option value="gu">Gujarati (ગુજરાતી)</option>
                    <option value="hi">Hindi (हिन्दी)</option>
                  </Select>
                  <p className="text-[10px] text-slate-500 mt-1">
                    Select your preferred language for navigation labels and summary cards.
                  </p>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Date Display Format
                  </label>
                  <Select
                    value={preferences.dateFormat}
                    onChange={(e) =>
                      setPreferences((prev) => ({
                        ...prev,
                        dateFormat: e.target.value as any,
                      }))
                    }
                    className="text-xs"
                  >
                    <option value="DD/MM/YYYY">DD/MM/YYYY (Indian Standard)</option>
                    <option value="YYYY-MM-DD">YYYY-MM-DD (ISO Standard)</option>
                  </Select>
                  <p className="text-[10px] text-slate-500 mt-1">
                    Controls date presentation across tables and export documents.
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Offline Sync Configuration */}
          <Card className="border-[#CBD5E1]">
            <CardHeader className="py-3 px-4 border-b border-[#E2E8F0]">
              <div className="flex items-center gap-2">
                <Wifi className="w-4 h-4 text-emerald-600" />
                <h2 className="text-sm font-bold text-[#122F53]">Offline Operation & Synchronization</h2>
              </div>
            </CardHeader>
            <CardContent className="p-4 space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Background Auto-Sync Interval
                  </label>
                  <Select
                    value={preferences.syncInterval}
                    onChange={(e) =>
                      setPreferences((prev) => ({
                        ...prev,
                        syncInterval: e.target.value as any,
                      }))
                    }
                    className="text-xs"
                  >
                    <option value="5">Every 5 minutes</option>
                    <option value="15">Every 15 minutes (Recommended)</option>
                    <option value="30">Every 30 minutes</option>
                    <option value="manual">Manual trigger only</option>
                  </Select>
                  <p className="text-[10px] text-slate-500 mt-1">
                    Controls how frequently queued offline mutations are sent to Supabase.
                  </p>
                </div>

                <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 flex flex-col justify-between">
                  <div>
                    <span className="font-semibold text-slate-700 block">Queue & Cache Diagnostics</span>
                    <span className="text-[11px] text-slate-500">
                      Sync Status: <strong className="text-slate-800">{syncStatus}</strong> &bull; Pending Mutations:{" "}
                      <strong className="text-[#122F53]">{pendingCount}</strong>
                    </span>
                  </div>
                  <div className="flex items-center gap-2 mt-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => syncNow()}
                      className="text-xs h-7 px-2.5 gap-1"
                    >
                      <RefreshCw className="w-3 h-3" />
                      Sync Now
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={handlePurgeOfflineCache}
                      disabled={purgingCache}
                      className="text-xs h-7 px-2.5 text-rose-600 border-rose-200 hover:bg-rose-50 gap-1"
                    >
                      <Trash2 className="w-3 h-3" />
                      {purgeSuccess ? "Cleared!" : "Clear Cache"}
                    </Button>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Notification Preferences */}
          <Card className="border-[#CBD5E1]">
            <CardHeader className="py-3 px-4 border-b border-[#E2E8F0]">
              <div className="flex items-center gap-2">
                <Bell className="w-4 h-4 text-amber-600" />
                <h2 className="text-sm font-bold text-[#122F53]">Notification Channels</h2>
              </div>
            </CardHeader>
            <CardContent className="p-4 space-y-3 text-xs">
              <label className="flex items-center justify-between p-2.5 rounded-lg border border-slate-200 hover:bg-slate-50 cursor-pointer">
                <div>
                  <span className="font-bold text-slate-800 block">In-App Alerts & Push Banners</span>
                  <span className="text-[10px] text-slate-500">
                    Receive operational approval and compliance reminders in the application header.
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={preferences.notifyInApp}
                  onChange={(e) =>
                    setPreferences((prev) => ({
                      ...prev,
                      notifyInApp: e.target.checked,
                    }))
                  }
                  className="w-4 h-4 rounded text-[#122F53]"
                />
              </label>

              <label className="flex items-center justify-between p-2.5 rounded-lg border border-slate-200 hover:bg-slate-50 cursor-pointer">
                <div>
                  <span className="font-bold text-slate-800 block">Email Notifications</span>
                  <span className="text-[10px] text-slate-500">
                    Receive daily digest and urgent escalations on your registered official email.
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={preferences.notifyEmail}
                  onChange={(e) =>
                    setPreferences((prev) => ({
                      ...prev,
                      notifyEmail: e.target.checked,
                    }))
                  }
                  className="w-4 h-4 rounded text-[#122F53]"
                />
              </label>

              <label className="flex items-center justify-between p-2.5 rounded-lg border border-slate-200 hover:bg-slate-50 cursor-pointer">
                <div>
                  <span className="font-bold text-slate-800 block">SMS Alerts (Commercial DLT)</span>
                  <span className="text-[10px] text-slate-500">
                    Receive emergency announcements via registered BAIF SMS header (when enabled).
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={preferences.notifySms}
                  onChange={(e) =>
                    setPreferences((prev) => ({
                      ...prev,
                      notifySms: e.target.checked,
                    }))
                  }
                  className="w-4 h-4 rounded text-[#122F53]"
                />
              </label>
            </CardContent>
          </Card>

          {/* Security & Session Actions */}
          <Card className="border-[#CBD5E1]">
            <CardHeader className="py-3 px-4 border-b border-[#E2E8F0]">
              <div className="flex items-center gap-2">
                <Shield className="w-4 h-4 text-violet-600" />
                <h2 className="text-sm font-bold text-[#122F53]">Security & Session Management</h2>
              </div>
            </CardHeader>
            <CardContent className="p-4 space-y-3 text-xs">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 bg-slate-50 rounded-lg border border-slate-200">
                <div>
                  <span className="font-bold text-slate-800 block">Password & Credentials</span>
                  <span className="text-[10px] text-slate-500">
                    Change your account password or trigger secure email recovery.
                  </span>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => router.push("/login?type=recovery")}
                  className="text-xs text-[#122F53] border-slate-300 self-start sm:self-auto gap-1"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  Reset Password
                </Button>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 bg-red-50/50 rounded-lg border border-red-200">
                <div>
                  <span className="font-bold text-red-900 block">Active Device Session</span>
                  <span className="text-[10px] text-red-700">
                    End your active session on this device and clear local cached tokens.
                  </span>
                </div>
                <Button
                  size="sm"
                  variant="destructive"
                  onClick={() => signOut()}
                  className="text-xs bg-red-600 hover:bg-red-700 self-start sm:self-auto"
                >
                  Sign Out Now
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* Save Action Bar */}
          <div className="flex items-center justify-end gap-3 pt-2">
            <Button
              size="sm"
              variant="outline"
              onClick={() => router.push("/dashboard")}
              className="text-xs"
            >
              Cancel
            </Button>
            <Button
              size="sm"
              variant="primary"
              onClick={handleSavePreferences}
              className="text-xs bg-[#122F53] hover:bg-[#0E2442] px-6"
            >
              Save Preferences
            </Button>
          </div>
        </div>
      </AppShell>
    </ProtectedRoute>
  );
}

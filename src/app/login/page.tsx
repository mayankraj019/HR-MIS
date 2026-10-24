"use client";

import React, { useState, useEffect, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { UserRole } from "@/types/roles";
import { Input } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";
import { Card, CardHeader, CardContent, CardFooter } from "@/components/ui/Card";
import { Modal } from "@/components/ui/Modal";
import {
  AlertCircle,
  Lock,
  Loader2,
  ShieldCheck,
  Info,
  KeyRound,
  UserPlus,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Shield,
  HelpCircle,
  Eye,
  EyeOff,
} from "lucide-react";
import { env } from "@/config/env";
import { cn } from "@/lib/utils";

interface RoleOption {
  role: UserRole;
  title: string;
  email: string;
  badge: string;
  badgeStyle: string;
  description: string;
}

const LOGIN_OPTIONS: RoleOption[] = [
  {
    role: "SUPER_ADMIN",
    title: "Super Admin",
    email: "swayamshree.guj@baif.org.in",
    badge: "Full Governance",
    badgeStyle: "bg-red-50 text-red-700 border-red-200",
    description: "System governance, user provisioning & global audit log",
  },
  {
    role: "PROGRAMME_MANAGER",
    title: "Programme Manager",
    email: "pm.ssp@baif-ssp.org.in",
    badge: "Project Scope",
    badgeStyle: "bg-amber-50 text-amber-700 border-amber-200",
    description: "SSP 2.0 project oversight, tour reviews & approvals",
  },
  {
    role: "STATE_MANAGER",
    title: "State Manager",
    email: "state.gujarat@baif-ssp.org.in",
    badge: "State Scope",
    badgeStyle: "bg-blue-50 text-blue-700 border-blue-200",
    description: "State-level operations & cross-district management",
  },
  {
    role: "DISTRICT_MANAGER",
    title: "District Manager",
    email: "dm.dahod@baif-ssp.org.in",
    badge: "District Scope",
    badgeStyle: "bg-emerald-50 text-emerald-700 border-emerald-200",
    description: "District attendance, field visits & approval queue",
  },
  {
    role: "BLOCK_MANAGER",
    title: "Block Manager",
    email: "bm.jhalod@baif-ssp.org.in",
    badge: "Block Scope",
    badgeStyle: "bg-purple-50 text-purple-700 border-purple-200",
    description: "Field staff management, daily activities & DAR review",
  },
  {
    role: "MIS_MANAGER",
    title: "MIS Manager",
    email: "mis.lead@baif-ssp.org.in",
    badge: "Read-Only M&E",
    badgeStyle: "bg-orange-50 text-orange-700 border-orange-200",
    description: "State-wide reports, data analytics & compliance",
  },
  {
    role: "EMPLOYEE",
    title: "Employee",
    email: "emp.ramesh@baif-ssp.org.in",
    badge: "Field Staff",
    badgeStyle: "bg-slate-100 text-slate-700 border-slate-300",
    description: "GPS attendance, DAR submission, field visits & leave",
  },
];

function LoginFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const {
    status,
    isSessionExpired,
    signIn,
    resetPassword,
    updatePassword,
    submitAccountRequest,
    errorMessage: authErrorMessage,
  } = useAuth();

  // Core Login State
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [selectedRoleOption, setSelectedRoleOption] = useState<UserRole | null>(null);
  const [showRoleOptions, setShowRoleOptions] = useState(true);

  // Recovery & Password Reset Modal State
  const [isResetModalOpen, setIsResetModalOpen] = useState(false);
  const [resetEmail, setResetEmail] = useState("");
  const [resetLoading, setResetLoading] = useState(false);
  const [resetSuccessMessage, setResetSuccessMessage] = useState<string | null>(null);
  const [resetError, setResetError] = useState<string | null>(null);

  // New Password Setting State (from recovery link)
  const isRecoveryMode = searchParams.get("type") === "recovery";
  const [newPassword, setNewPassword] = useState("");
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [updatePasswordLoading, setUpdatePasswordLoading] = useState(false);
  const [updatePasswordSuccess, setUpdatePasswordSuccess] = useState(false);
  const [updatePasswordError, setUpdatePasswordError] = useState<string | null>(null);

  // Account Request Modal State
  const [isRequestModalOpen, setIsRequestModalOpen] = useState(false);
  const [reqFullName, setReqFullName] = useState("");
  const [reqEmail, setReqEmail] = useState("");
  const [reqPassword, setReqPassword] = useState("");
  const [showReqPassword, setShowReqPassword] = useState(false);
  const [reqConfirmPassword, setReqConfirmPassword] = useState("");
  const [showReqConfirmPassword, setShowReqConfirmPassword] = useState(false);
  const [reqRole, setReqRole] = useState<UserRole>("EMPLOYEE");
  const [requestLoading, setRequestLoading] = useState(false);
  const [requestSuccess, setRequestSuccess] = useState(false);
  const [requestError, setRequestError] = useState<string | null>(null);

  // Session expired query flag
  const isUrlSessionExpired = searchParams.get("session_expired") === "true";
  const sessionExpiredNotice = isSessionExpired || isUrlSessionExpired;

  // Redirect if already authenticated
  useEffect(() => {
    if (status === "AUTHENTICATED" && !isRecoveryMode) {
      router.replace("/dashboard");
    }
  }, [status, router, isRecoveryMode]);

  const handleSelectRoleOption = (opt: RoleOption) => {
    setSelectedRoleOption(opt.role);
    setEmail(opt.email);
    setPassword("");
    setValidationError(null);
    setLoginError(null);
  };

  const handleStandardLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setValidationError(null);
    setLoginError(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setValidationError("Please enter your official email address.");
      return;
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(trimmedEmail)) {
      setValidationError("Please enter a valid email address (e.g. yourname@baif.org.in).");
      return;
    }

    if (!password) {
      setValidationError("Please enter your account password.");
      return;
    }

    setIsLoading(true);

    try {
      const { error } = await signIn(trimmedEmail, password);

      if (error) {
        if (error.message.toLowerCase().includes("invalid login credentials")) {
          setLoginError("Invalid email or password. Please verify your credentials or contact your administrator.");
        } else if (
          error.message.toLowerCase().includes("network") ||
          error.message.toLowerCase().includes("failed to fetch")
        ) {
          setLoginError(
            "Network connectivity error. Unable to connect to authentication server. Please check your internet connection."
          );
        } else {
          setLoginError(error.message);
        }
        setIsLoading(false);
        return;
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "An unexpected error occurred during sign in.";
      setLoginError(message);
      setIsLoading(false);
    }
  };

  const handleRequestPasswordReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setResetError(null);
    setResetSuccessMessage(null);

    const trimmed = resetEmail.trim();
    if (!trimmed || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      setResetError("Please enter a valid official email address.");
      return;
    }

    setResetLoading(true);
    try {
      await resetPassword(trimmed);
      // Security Invariant: Always return non-enumerating generic confirmation
      setResetSuccessMessage(
        "If an active account exists for this official email, a secure password recovery link has been dispatched."
      );
    } catch {
      setResetSuccessMessage(
        "If an active account exists for this official email, a secure password recovery link has been dispatched."
      );
    } finally {
      setResetLoading(false);
    }
  };

  const handleSetNewPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setUpdatePasswordError(null);

    if (newPassword.length < 8) {
      setUpdatePasswordError("Password must be at least 8 characters long.");
      return;
    }

    if (newPassword !== confirmPassword) {
      setUpdatePasswordError("Passwords do not match.");
      return;
    }

    setUpdatePasswordLoading(true);
    try {
      const { error } = await updatePassword(newPassword);
      if (error) {
        setUpdatePasswordError(error.message);
      } else {
        setUpdatePasswordSuccess(true);
        setTimeout(() => {
          router.replace("/dashboard");
        }, 1500);
      }
    } catch (err: unknown) {
      setUpdatePasswordError(err instanceof Error ? err.message : "Failed to update password.");
    } finally {
      setUpdatePasswordLoading(false);
    }
  };

  const handleSubmitAccountRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setRequestError(null);

    if (!reqFullName.trim()) {
      setRequestError("Full name is required.");
      return;
    }
    if (!reqEmail.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(reqEmail.trim())) {
      setRequestError("A valid official email is required.");
      return;
    }
    if (!reqPassword || reqPassword.length < 8) {
      setRequestError("Password must be at least 8 characters long.");
      return;
    }
    if (reqPassword !== reqConfirmPassword) {
      setRequestError("Passwords do not match. Please re-type your password.");
      return;
    }

    setRequestLoading(true);
    try {
      const { error } = await submitAccountRequest({
        fullName: reqFullName.trim(),
        officialEmail: reqEmail.trim(),
        password: reqPassword,
        requestedRole: reqRole,
      });

      if (error) {
        setRequestError(error.message);
      } else {
        setRequestSuccess(true);
      }
    } catch (err: unknown) {
      setRequestError(err instanceof Error ? err.message : "Failed to submit request.");
    } finally {
      setRequestLoading(false);
    }
  };

  return (
    <div className="min-h-screen w-full flex flex-col justify-between bg-gradient-to-br from-[#F8FAFC] via-[#F1F5F9] to-[#E2E8F0] px-4 py-8 select-none">
      {/* Top Banner / System Environment Bar */}
      <div className="max-w-lg mx-auto w-full flex items-center justify-between text-[11px] text-[#64748B] mb-2 px-1">
        <span className="flex items-center gap-1.5 font-medium">
          <ShieldCheck className="w-3.5 h-3.5 text-[#15803D]" />
          BAIF Secure Gateway (SSP 2.0)
        </span>
        <span className="uppercase tracking-wider font-semibold text-[10px] bg-white border border-[#CBD5E1] px-2 py-0.5 rounded-full text-[#122F53]">
          {env.target === "mobile" ? "Mobile Client" : "Web Portal"}
        </span>
      </div>

      {/* Main Authentication Card */}
      <div className="max-w-lg mx-auto w-full">
        <Card className="border border-[#CBD5E1] shadow-xl rounded-2xl overflow-hidden bg-white">
          {/* Header with BAIF Logo and Swayamshree title */}
          <CardHeader className="bg-gradient-to-b from-[#FAFBFD] to-white pb-4 border-b border-[#E2E8F0] text-center pt-6">
            <div className="flex flex-col items-center justify-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/baif-logo.png"
                alt="BAIF Development Research Foundation"
                width={160}
                height={68}
                className="h-[60px] w-auto max-w-[160px] object-contain shrink-0 mb-2"
              />

              <div className="relative flex flex-col items-center">
                <span className="text-2xl sm:text-3xl font-black tracking-tight leading-tight bg-gradient-to-r from-[#122F53] via-[#1D4ED8] to-[#0284C7] bg-clip-text text-transparent drop-shadow-xs">
                  Swayamshree
                </span>
                <div className="flex items-center gap-1.5 mt-1">
                  <span className="w-8 h-[2px] rounded-full bg-[#1D4ED8]" />
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500 shadow-xs" />
                  <span className="w-8 h-[2px] rounded-full bg-[#1D4ED8]" />
                </div>
              </div>

              <p className="text-xs font-semibold text-[#122F53] mt-2">
                Human Resources Management Information System
              </p>
            </div>
          </CardHeader>

          <CardContent className="pt-5 px-5 sm:px-7 space-y-4">
            {/* Session Expiration Warning */}
            {sessionExpiredNotice && (
              <div className="p-3 bg-[#FFFBEB] border border-[#FDE68A] rounded-xl flex items-start gap-2.5 text-left text-xs text-[#92400E] animate-in fade-in duration-200">
                <AlertCircle className="w-4 h-4 text-[#D97706] mt-0.5 shrink-0" />
                <div className="leading-relaxed">
                  <strong>Session Expired:</strong> Your previous session has timed out or was terminated.
                  Please sign in again to continue securely.
                </div>
              </div>
            )}

            {/* General Feedback / Error Banners */}
            {(validationError || loginError || authErrorMessage) && (
              <div className="p-3 bg-[#FEF2F2] border border-[#FECACA] rounded-xl flex items-start gap-2.5 text-left text-xs animate-in fade-in duration-200">
                <AlertCircle className="w-4 h-4 text-[#B91C1C] mt-0.5 shrink-0" />
                <div className="text-[#991B1B] font-medium leading-relaxed">
                  {validationError || loginError || authErrorMessage}
                </div>
              </div>
            )}

            {/* Recovery Mode View: Set New Password */}
            {isRecoveryMode ? (
              <form onSubmit={handleSetNewPassword} className="space-y-4 text-left">
                <div className="p-3 bg-[#EFF6FF] border border-[#BFDBFE] rounded-xl text-xs text-[#1E40AF]">
                  <strong>Password Recovery:</strong> Please enter a new secure password for your BAIF HR MIS account.
                </div>

                {updatePasswordSuccess && (
                  <div className="p-3 bg-[#F0FDF4] border border-[#BBF7D0] rounded-xl text-xs text-[#166534] flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-[#15803D]" />
                    <span>Password updated successfully! Redirecting...</span>
                  </div>
                )}

                {updatePasswordError && (
                  <div className="p-3 bg-[#FEF2F2] border border-[#FECACA] rounded-xl text-xs text-[#991B1B]">
                    {updatePasswordError}
                  </div>
                )}

                <div className="space-y-1.5">
                  <label htmlFor="new-password" className="text-sm font-medium text-[#122F53] flex items-center gap-1">
                    New Account Password <span className="text-[#B91C1C]">*</span>
                  </label>
                  <div className="relative">
                    <Input
                      id="new-password"
                      type={showNewPassword ? "text" : "password"}
                      placeholder="Minimum 8 characters"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      disabled={updatePasswordLoading || updatePasswordSuccess}
                      className="pr-10"
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewPassword((prev) => !prev)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-[#122F53] focus:outline-none p-1 transition-colors"
                      aria-label={showNewPassword ? "Hide password" : "Show password"}
                      tabIndex={-1}
                    >
                      {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="confirm-password" className="text-sm font-medium text-[#122F53] flex items-center gap-1">
                    Confirm New Password <span className="text-[#B91C1C]">*</span>
                  </label>
                  <div className="relative">
                    <Input
                      id="confirm-password"
                      type={showConfirmPassword ? "text" : "password"}
                      placeholder="Re-enter new password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      disabled={updatePasswordLoading || updatePasswordSuccess}
                      className="pr-10"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword((prev) => !prev)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-[#122F53] focus:outline-none p-1 transition-colors"
                      aria-label={showConfirmPassword ? "Hide password" : "Show password"}
                      tabIndex={-1}
                    >
                      {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <Button
                  type="submit"
                  variant="primary"
                  size="lg"
                  disabled={updatePasswordLoading || updatePasswordSuccess}
                  className="w-full h-11 text-sm font-bold bg-[#122F53] hover:bg-[#0E2542] text-white shadow-md rounded-xl flex items-center justify-center gap-2"
                >
                  {updatePasswordLoading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Updating Password...</span>
                    </>
                  ) : (
                    <>
                      <KeyRound className="w-4 h-4" />
                      <span>Save New Password & Sign In</span>
                    </>
                  )}
                </Button>
              </form>
            ) : (
              /* Standard Sign-In Form */
              <div className="space-y-4 text-left">
                {/* Accordion / Drawer for the 7 Agreed Login Options */}
                <div className="border border-[#E2E8F0] rounded-xl overflow-hidden bg-[#F8FAFC]">
                  <button
                    type="button"
                    onClick={() => setShowRoleOptions(!showRoleOptions)}
                    className="w-full px-3.5 py-2.5 flex items-center justify-between text-xs font-semibold text-[#122F53] bg-white hover:bg-[#F1F5F9] transition-colors border-b border-[#E2E8F0]"
                  >
                    <div className="flex items-center gap-2">
                      <Shield className="w-3.5 h-3.5 text-[#1D4ED8]" />
                      <span>Agreed Login Options (7 Roles)</span>
                      <span className="text-[10px] bg-[#E2E8F0] text-[#475569] px-1.5 py-0.2 rounded-md font-mono">
                        Unified Auth
                      </span>
                    </div>
                    {showRoleOptions ? (
                      <ChevronUp className="w-4 h-4 text-[#64748B]" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-[#64748B]" />
                    )}
                  </button>

                  {showRoleOptions && (
                    <div className="p-2 space-y-1.5 max-h-[220px] overflow-y-auto">
                      <p className="text-[11px] text-[#64748B] px-1 pb-1">
                        Select a role option to quick-fill verified official credentials for testing & evaluation:
                      </p>
                      <div className="grid grid-cols-1 gap-1.5">
                        {LOGIN_OPTIONS.map((opt) => {
                          const isSelected = selectedRoleOption === opt.role && email === opt.email;
                          return (
                            <button
                              key={opt.role}
                              type="button"
                              onClick={() => handleSelectRoleOption(opt)}
                              className={cn(
                                "w-full text-left p-2 rounded-lg border text-xs transition-all flex items-center justify-between",
                                isSelected
                                  ? "bg-[#EFF6FF] border-[#3B82F6] ring-1 ring-[#3B82F6]"
                                  : "bg-white border-[#E2E8F0] hover:bg-[#FAFBFD] hover:border-[#CBD5E1]"
                              )}
                            >
                              <div className="min-w-0 pr-2">
                                <div className="flex items-center gap-1.5">
                                  <span className="font-semibold text-[#122F53] text-[12px] truncate">
                                    {opt.title}
                                  </span>
                                  <span
                                    className={cn(
                                      "text-[9px] px-1.5 py-0.2 rounded font-medium border uppercase tracking-wider shrink-0",
                                      opt.badgeStyle
                                    )}
                                  >
                                    {opt.badge}
                                  </span>
                                </div>
                                <p className="text-[10px] text-[#64748B] truncate mt-0.5">
                                  {opt.description}
                                </p>
                              </div>
                              <span className="font-mono text-[10px] text-[#3B82F6] shrink-0 font-medium">
                                Select →
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>

                <form onSubmit={handleStandardLogin} className="space-y-3.5">
                  <div className="space-y-1">
                    <Input
                      id="email-input"
                      label="Official Email Address"
                      type="email"
                      placeholder="name@baif.org.in"
                      value={email}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        setSelectedRoleOption(null);
                      }}
                      disabled={isLoading}
                      requiredIndicator
                      autoComplete="email"
                    />
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <label
                        htmlFor="password-input"
                        className="text-xs font-medium text-[#122F53]"
                      >
                        Account Password <span className="text-red-500">*</span>
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setResetEmail(email);
                          setResetSuccessMessage(null);
                          setResetError(null);
                          setIsResetModalOpen(true);
                        }}
                        className="text-[11px] text-[#1D4ED8] hover:text-[#1E40AF] hover:underline font-medium"
                      >
                        Forgot Password?
                      </button>
                    </div>
                    <div className="relative">
                      <Input
                        id="password-input"
                        type={showPassword ? "text" : "password"}
                        placeholder="••••••••••••"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        disabled={isLoading}
                        autoComplete="current-password"
                        className="pr-10"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-[#122F53] focus:outline-none p-1 transition-colors"
                        aria-label={showPassword ? "Hide password" : "Show password"}
                        tabIndex={-1}
                      >
                        {showPassword ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Informational Guidance regarding Unified Auth */}
                  <div className="p-2.5 bg-[#F0FDF4] border border-[#BBF7D0] rounded-xl text-[11px] text-[#166534] flex items-start gap-2">
                    <Info className="w-3.5 h-3.5 text-[#15803D] mt-0.5 shrink-0" />
                    <div className="leading-relaxed">
                      <strong>Unified Authentication:</strong> Roles, projects, and geographic scopes
                      are strictly resolved on the server from the employee master record.
                    </div>
                  </div>

                  <Button
                    type="submit"
                    variant="primary"
                    size="lg"
                    disabled={isLoading}
                    className="w-full h-11 text-sm font-bold bg-[#122F53] hover:bg-[#0E2542] text-white shadow-md hover:shadow-lg transition-all rounded-xl flex items-center justify-center gap-2"
                  >
                    {isLoading ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Verifying Credentials...</span>
                      </>
                    ) : (
                      <>
                        <Lock className="w-4 h-4" />
                        <span>Sign In to HR MIS</span>
                      </>
                    )}
                  </Button>
                </form>
              </div>
            )}
          </CardContent>

          <CardFooter className="bg-[#F8FAFC] border-t border-[#E2E8F0] py-3.5 px-5 sm:px-7 text-center flex flex-col sm:flex-row items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                setRequestSuccess(false);
                setRequestError(null);
                setIsRequestModalOpen(true);
              }}
              className="text-[11px] text-[#1D4ED8] hover:text-[#1E40AF] font-semibold flex items-center gap-1"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>Request Account Access</span>
            </button>
            <span className="text-[11px] text-[#64748B]">
              Need help? Contact District HR Coordinator
            </span>
          </CardFooter>
        </Card>
      </div>

      {/* Password Recovery Modal */}
      <Modal
        isOpen={isResetModalOpen}
        onClose={() => setIsResetModalOpen(false)}
        title="Secure Password Recovery"
        description="Enter your official BAIF email to receive a password reset link."
        maxWidth="md"
      >
        <form onSubmit={handleRequestPasswordReset} className="space-y-4">
          {resetSuccessMessage ? (
            <div className="p-3 bg-[#F0FDF4] border border-[#BBF7D0] rounded-xl text-xs text-[#166534] flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-[#15803D] mt-0.5 shrink-0" />
              <div>
                <p className="font-semibold">Reset Link Dispatched</p>
                <p className="mt-0.5 leading-relaxed">{resetSuccessMessage}</p>
              </div>
            </div>
          ) : (
            <>
              {resetError && (
                <div className="p-3 bg-[#FEF2F2] border border-[#FECACA] rounded-xl text-xs text-[#991B1B]">
                  {resetError}
                </div>
              )}
              <div className="space-y-1">
                <Input
                  id="reset-email"
                  label="Official Email Address"
                  type="email"
                  placeholder="name@baif.org.in"
                  value={resetEmail}
                  onChange={(e) => setResetEmail(e.target.value)}
                  disabled={resetLoading}
                  requiredIndicator
                />
              </div>
              <div className="p-2.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg text-[11px] text-[#64748B]">
                For security reasons, password reset links expire after 60 minutes and can only be used once.
              </div>
              <div className="flex items-center justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setIsResetModalOpen(false)}
                  disabled={resetLoading}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  disabled={resetLoading}
                  className="bg-[#122F53] text-white gap-1.5"
                >
                  {resetLoading ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <KeyRound className="w-3.5 h-3.5" />
                  )}
                  <span>Send Recovery Link</span>
                </Button>
              </div>
            </>
          )}
        </form>
      </Modal>

      {/* Account Request Modal */}
      <Modal
        isOpen={isRequestModalOpen}
        onClose={() => {
          setIsRequestModalOpen(false);
          setRequestSuccess(false);
          setRequestError(null);
          setReqFullName("");
          setReqEmail("");
          setReqPassword("");
          setReqConfirmPassword("");
        }}
        title="Request HR MIS Account Access"
        description="Provide your legal full name, official email, create your password, and choose your requested role. Once approved by the Super Admin, you can log in immediately."
        maxWidth="md"
      >
        <form onSubmit={handleSubmitAccountRequest} className="space-y-4">
          {requestSuccess ? (
            <div className="p-4 bg-[#F0FDF4] border border-[#BBF7D0] rounded-xl text-xs text-[#166534] space-y-2.5">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-5 h-5 text-[#15803D]" />
                <span className="font-bold text-sm">Account Request Submitted!</span>
              </div>
              <p className="leading-relaxed">
                Hello <strong>{reqFullName}</strong>, your account request for (<strong>{reqEmail}</strong>) and password have been securely registered.
              </p>
              <div className="p-2.5 bg-white border border-[#BBF7D0] rounded-lg text-[11px] text-[#166534]">
                <strong>Next Step:</strong> As soon as the Super Admin approves your request in the administration portal, you will be able to log in directly using this exact email and password!
              </div>
              <div className="pt-2">
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  onClick={() => {
                    setIsRequestModalOpen(false);
                    setRequestSuccess(false);
                    setEmail(reqEmail);
                    setPassword(reqPassword);
                  }}
                  className="w-full bg-[#122F53] text-white"
                >
                  Return to Sign In
                </Button>
              </div>
            </div>
          ) : (
            <>
              {requestError && (
                <div className="p-2.5 bg-[#FEF2F2] border border-[#FECACA] rounded-xl text-xs text-[#991B1B]">
                  {requestError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Input
                  id="req-full-name"
                  label="Full Legal Name"
                  placeholder="e.g. Anand Sharma"
                  value={reqFullName}
                  onChange={(e) => setReqFullName(e.target.value)}
                  disabled={requestLoading}
                  requiredIndicator
                />
                <Input
                  id="req-email"
                  label="Official Email Address"
                  type="email"
                  placeholder="name@baif-ssp.org.in"
                  value={reqEmail}
                  onChange={(e) => setReqEmail(e.target.value)}
                  disabled={requestLoading}
                  requiredIndicator
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label htmlFor="req-password" className="text-sm font-medium text-[#122F53] flex items-center gap-1">
                    Create Password <span className="text-[#B91C1C]">*</span>
                  </label>
                  <div className="relative">
                    <Input
                      id="req-password"
                      type={showReqPassword ? "text" : "password"}
                      placeholder="Min. 8 characters"
                      value={reqPassword}
                      onChange={(e) => setReqPassword(e.target.value)}
                      disabled={requestLoading}
                      className="pr-10"
                    />
                    <button
                      type="button"
                      onClick={() => setShowReqPassword((prev) => !prev)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-[#122F53] focus:outline-none p-1 transition-colors"
                      aria-label={showReqPassword ? "Hide password" : "Show password"}
                      tabIndex={-1}
                    >
                      {showReqPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="req-confirm-password" className="text-sm font-medium text-[#122F53] flex items-center gap-1">
                    Confirm Password <span className="text-[#B91C1C]">*</span>
                  </label>
                  <div className="relative">
                    <Input
                      id="req-confirm-password"
                      type={showReqConfirmPassword ? "text" : "password"}
                      placeholder="Re-enter password"
                      value={reqConfirmPassword}
                      onChange={(e) => setReqConfirmPassword(e.target.value)}
                      disabled={requestLoading}
                      className="pr-10"
                    />
                    <button
                      type="button"
                      onClick={() => setShowReqConfirmPassword((prev) => !prev)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-[#122F53] focus:outline-none p-1 transition-colors"
                      aria-label={showReqConfirmPassword ? "Hide password" : "Show password"}
                      tabIndex={-1}
                    >
                      {showReqConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              </div>

              <div className="space-y-1">
                <label htmlFor="req-role" className="text-xs font-medium text-[#122F53]">
                  Requested Role <span className="text-red-500">*</span>
                </label>
                <select
                  id="req-role"
                  value={reqRole}
                  onChange={(e) => setReqRole(e.target.value as UserRole)}
                  disabled={requestLoading}
                  className="w-full h-9 rounded-md border border-[#CBD5E1] bg-white px-3 py-1 text-xs text-[#122F53] focus:border-[#122F53] focus:outline-none focus:ring-1 focus:ring-[#122F53]"
                >
                  <option value="EMPLOYEE">Employee / Field Staff</option>
                  <option value="BLOCK_MANAGER">Block Manager</option>
                  <option value="DISTRICT_MANAGER">District Manager</option>
                  <option value="STATE_MANAGER">State Manager</option>
                  <option value="PROGRAMME_MANAGER">Programme Manager</option>
                  <option value="MIS_MANAGER">MIS Manager</option>
                </select>
                <p className="text-[10px] text-[#64748B]">
                  Select the operational tier matching your role at BAIF.
                </p>
              </div>

              <div className="p-2.5 bg-[#FFFBEB] border border-[#FDE68A] rounded-lg text-[11px] text-[#92400E] flex items-start gap-1.5">
                <HelpCircle className="w-3.5 h-3.5 text-[#D97706] mt-0.5 shrink-0" />
                <span>
                  Super Admin role cannot be requested publicly. Initial Super Admin accounts are
                  provisioned directly through enterprise bootstrap procedures.
                </span>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setIsRequestModalOpen(false)}
                  disabled={requestLoading}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  disabled={requestLoading}
                  className="bg-[#122F53] text-white hover:bg-[#1a3f6f] gap-1.5"
                >
                  {requestLoading ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" /> Submitting...
                    </>
                  ) : (
                    <>
                      <UserPlus className="w-3.5 h-3.5" /> Submit Access Request
                    </>
                  )}
                </Button>
              </div>
            </>
          )}
        </form>
      </Modal>

      {/* Footer System Notice */}
      <footer className="max-w-lg mx-auto w-full text-center text-[10px] text-[#94A3B8] mt-6">
        <p>© 2026 BAIF Development Research Foundation. All rights reserved.</p>
        <p className="mt-0.5">Confidential & Proprietary • Swayamshree Project 2.0</p>
      </footer>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen w-full flex items-center justify-center bg-gradient-to-br from-[#F8FAFC] via-[#F1F5F9] to-[#E2E8F0]">
          <Loader2 className="w-8 h-8 animate-spin text-[#122F53]" />
        </div>
      }
    >
      <LoginFormContent />
    </Suspense>
  );
}

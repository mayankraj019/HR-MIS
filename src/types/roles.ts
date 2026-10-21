export type UserRole =
  | "EMPLOYEE"
  | "REPORTING_MANAGER"
  | "HR_ADMIN"
  | "PROJECT_COORDINATOR"
  | "GEOGRAPHY_COORDINATOR"
  | "SENIOR_MANAGEMENT"
  | "SYSTEM_ADMIN";

export interface RoleDefinition {
  id: UserRole;
  title: string;
  scopeDescription: string;
  badgeColor: string;
}

export const ROLES: Record<UserRole, RoleDefinition> = {
  EMPLOYEE: {
    id: "EMPLOYEE",
    title: "Employee / Field Staff",
    scopeDescription: "Own records, assigned projects & villages",
    badgeColor: "bg-slate-100 text-slate-800 border-slate-300",
  },
  REPORTING_MANAGER: {
    id: "REPORTING_MANAGER",
    title: "Reporting Manager",
    scopeDescription: "Direct reports and team operational approvals",
    badgeColor: "bg-blue-50 text-blue-700 border-blue-200",
  },
  HR_ADMIN: {
    id: "HR_ADMIN",
    title: "HR Officer / Administrator",
    scopeDescription: "Organization-wide employee master, policies & compliance",
    badgeColor: "bg-purple-50 text-purple-700 border-purple-200",
  },
  PROJECT_COORDINATOR: {
    id: "PROJECT_COORDINATOR",
    title: "Project Coordinator (SSP 2.0)",
    scopeDescription: "Assigned projects, activities, and SHG/FPO linkages",
    badgeColor: "bg-amber-50 text-amber-700 border-amber-200",
  },
  GEOGRAPHY_COORDINATOR: {
    id: "GEOGRAPHY_COORDINATOR",
    title: "State / District / Block Team",
    scopeDescription: "Assigned administrative geography oversight",
    badgeColor: "bg-teal-50 text-teal-700 border-teal-200",
  },
  SENIOR_MANAGEMENT: {
    id: "SENIOR_MANAGEMENT",
    title: "Senior Management",
    scopeDescription: "Executive oversight, cross-district MIS & trend analytics",
    badgeColor: "bg-indigo-50 text-indigo-700 border-indigo-200",
  },
  SYSTEM_ADMIN: {
    id: "SYSTEM_ADMIN",
    title: "System Administrator",
    scopeDescription: "IAM, system audit logs, master configurations",
    badgeColor: "bg-rose-50 text-rose-700 border-rose-200",
  },
};

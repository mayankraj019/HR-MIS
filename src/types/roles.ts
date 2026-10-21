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
    badgeColor: "bg-[#EAF1F8] text-[#122F53] border-[#E2E8F0]",
  },
  REPORTING_MANAGER: {
    id: "REPORTING_MANAGER",
    title: "Reporting Manager",
    scopeDescription: "Direct reports and team operational approvals",
    badgeColor: "bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]",
  },
  HR_ADMIN: {
    id: "HR_ADMIN",
    title: "HR Officer / Administrator",
    scopeDescription: "Organization-wide employee master, policies & compliance",
    badgeColor: "bg-[#EAF1F8] text-[#122F53] border-[#CBD5E1]",
  },
  PROJECT_COORDINATOR: {
    id: "PROJECT_COORDINATOR",
    title: "Project Coordinator (SSP 2.0)",
    scopeDescription: "Assigned projects, activities, and SHG/FPO linkages",
    badgeColor: "bg-[#FEF3C7] text-[#B45309] border-[#FDE68A]",
  },
  GEOGRAPHY_COORDINATOR: {
    id: "GEOGRAPHY_COORDINATOR",
    title: "State / District / Block Team",
    scopeDescription: "Assigned administrative geography oversight",
    badgeColor: "bg-[#F0FDF4] text-[#15803D] border-[#BBF7D0]",
  },
  SENIOR_MANAGEMENT: {
    id: "SENIOR_MANAGEMENT",
    title: "Senior Management",
    scopeDescription: "Executive oversight, cross-district MIS & trend analytics",
    badgeColor: "bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]",
  },
  SYSTEM_ADMIN: {
    id: "SYSTEM_ADMIN",
    title: "System Administrator",
    scopeDescription: "IAM, system audit logs, master configurations",
    badgeColor: "bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]",
  },
};

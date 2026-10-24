/**
 * BAIF Swayamshree Project (SSP 2.0) HR MIS
 * Authorized Role Definitions (7 Agreed Account Types)
 *
 * Invariant:
 * These seven role identifiers are strictly consistent across PostgreSQL,
 * Row Level Security (RLS) policies, TypeScript schemas, and application logic.
 */

export type UserRole =
  | "SUPER_ADMIN"
  | "PROGRAMME_MANAGER"
  | "STATE_MANAGER"
  | "DISTRICT_MANAGER"
  | "BLOCK_MANAGER"
  | "MIS_MANAGER"
  | "EMPLOYEE";

export interface RoleDefinition {
  id: UserRole;
  title: string;
  scopeDescription: string;
  badgeColor: string;
}

export const ROLES: Record<UserRole, RoleDefinition> = {
  SUPER_ADMIN: {
    id: "SUPER_ADMIN",
    title: "Super Admin",
    scopeDescription: "Organization-wide governance, IAM, audit trail & configuration",
    badgeColor: "bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]",
  },
  PROGRAMME_MANAGER: {
    id: "PROGRAMME_MANAGER",
    title: "Programme Manager",
    scopeDescription: "Assigned project/programme oversight (SSP 2.0) & approvals",
    badgeColor: "bg-[#FEF3C7] text-[#B45309] border-[#FDE68A]",
  },
  STATE_MANAGER: {
    id: "STATE_MANAGER",
    title: "State Manager",
    scopeDescription: "State-level operational oversight & cross-district management",
    badgeColor: "bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]",
  },
  DISTRICT_MANAGER: {
    id: "DISTRICT_MANAGER",
    title: "District Manager",
    scopeDescription: "Assigned district field operations, attendance & approvals",
    badgeColor: "bg-[#F0FDF4] text-[#15803D] border-[#BBF7D0]",
  },
  BLOCK_MANAGER: {
    id: "BLOCK_MANAGER",
    title: "Block Manager",
    scopeDescription: "Cluster/block staff management, daily activities & tasks",
    badgeColor: "bg-[#F5F3FF] text-[#6D28D9] border-[#DDD6FE]",
  },
  MIS_MANAGER: {
    id: "MIS_MANAGER",
    title: "MIS Manager",
    scopeDescription: "Organization-wide M&E data access, reporting & analytics (read-only)",
    badgeColor: "bg-[#FFF7ED] text-[#C2410C] border-[#FFEDD5]",
  },
  EMPLOYEE: {
    id: "EMPLOYEE",
    title: "Employee / Field Staff",
    scopeDescription: "Own field visits, DAR, attendance punches & leave requests",
    badgeColor: "bg-[#EAF1F8] text-[#122F53] border-[#CBD5E1]",
  },
};

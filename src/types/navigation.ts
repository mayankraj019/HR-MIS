import { UserRole } from "./roles";

export interface NavItem {
  id: string;
  title: string;
  href: string;
  iconName: string;
  allowedRoles: UserRole[];
  badge?: string | number;
  badgeVariant?: "default" | "success" | "warning" | "danger";
  isMobilePrimary?: boolean; // Appears on mobile bottom navigation
}

export interface NavGroup {
  id: string;
  title: string;
  items: NavItem[];
  allowedRoles: UserRole[];
}

import {
  LayoutDashboard,
  Globe,
  FileSignature,
  Package,
  MessageSquare,
  Users,
  FolderOpen,
  Inbox,
  Target,
  Activity,
  PenLine,
  ShieldCheck,
  BarChart3,
  type LucideIcon,
} from "lucide-react"

export type DashboardNavItem = {
  label: string
  href: string
  icon: LucideIcon
  /** Optional group label shown above the first item of a new section. */
  section?: string
}

export const clientNav: DashboardNavItem[] = [
  { label: "Overview", href: "/dashboard", icon: LayoutDashboard },
  { label: "My Site", href: "/dashboard/my-site", icon: Globe },
  { label: "Progress", href: "/dashboard/progress", icon: Target },
  { label: "Contracts", href: "/dashboard/contracts", icon: FileSignature },
  { label: "Packages", href: "/dashboard/packages", icon: Package },
  { label: "Support", href: "/dashboard/support", icon: MessageSquare },
  { label: "Account", href: "/dashboard/account", icon: ShieldCheck, section: "Cont" },
]

export const adminNav: DashboardNavItem[] = [
  { label: "Overview", href: "/admin", icon: LayoutDashboard },
  { label: "Clients", href: "/admin/clients", icon: Users },
  { label: "Packages", href: "/admin/packages", icon: Package },
  { label: "Contracts", href: "/admin/contracts", icon: FileSignature, section: "Contracte" },
  { label: "Templates", href: "/admin/contracts/templates", icon: FolderOpen },
  { label: "Signature", href: "/admin/contracts/signature", icon: PenLine },
  { label: "Sites", href: "/admin/sites", icon: Globe, section: "Operațional" },
  { label: "Analytics", href: "/admin/analytics", icon: BarChart3 },
  { label: "Feedback", href: "/admin/feedback", icon: Inbox },
  { label: "Activity", href: "/admin/activity", icon: Activity },
  { label: "Account", href: "/admin/account", icon: ShieldCheck, section: "Cont" },
]

export function getDashboardNav(role: "admin" | "client") {
  return role === "admin" ? adminNav : clientNav
}

export function isDashboardNavActive(pathname: string, href: string) {
  if (href === "/admin" || href === "/dashboard") return pathname === href
  return pathname === href || pathname.startsWith(`${href}/`)
}

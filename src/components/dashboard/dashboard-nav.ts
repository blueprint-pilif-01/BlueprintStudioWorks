import {
  CalendarCheck,
  FileSignature,
  Globe,
  History,
  Home,
  Inbox,
  ListChecks,
  MessageSquare,
  Package,
  UserCog,
  Users,
  type LucideIcon,
} from "lucide-react"

/** Which live number a menu entry shows beside its name. */
export type NavCountKey = "todo" | "messages" | "contracts" | "sites"

export type DashboardNavItem = {
  label: string
  /** Shorter name for the phone tab bar. */
  short?: string
  href: string
  icon: LucideIcon
  /** Other addresses that belong to this entry (tabs that are pages of their own). */
  also?: string[]
  count?: NavCountKey
  /** Starts the second, quieter group of the menu. */
  secondary?: boolean
  /** Shown in the client's phone tab bar. */
  tab?: boolean
}

export const adminNav: DashboardNavItem[] = [
  { label: "Azi", href: "/admin", icon: CalendarCheck, count: "todo" },
  { label: "Clienți", href: "/admin/clients", icon: Users },
  { label: "Mesaje", href: "/admin/feedback", icon: Inbox, count: "messages" },
  { label: "Contracte", href: "/admin/contracts", icon: FileSignature, count: "contracts" },
  { label: "Site-uri", href: "/admin/sites", icon: Globe, also: ["/admin/analytics", "/admin/monitoring"], count: "sites" },
  { label: "Pachete și prețuri", href: "/admin/packages", icon: Package, secondary: true },
  { label: "Jurnal", href: "/admin/activity", icon: History, secondary: true },
  { label: "Contul meu", href: "/admin/account", icon: UserCog, secondary: true },
]

export const clientNav: DashboardNavItem[] = [
  { label: "Acasă", href: "/dashboard", icon: Home, tab: true },
  { label: "Site-ul meu", short: "Site", href: "/dashboard/my-site", icon: Globe, tab: true },
  { label: "Etapele proiectului", short: "Etape", href: "/dashboard/progress", icon: ListChecks, tab: true },
  { label: "Contracte", href: "/dashboard/contracts", icon: FileSignature, count: "contracts", tab: true },
  { label: "Mesaje", href: "/dashboard/support", icon: MessageSquare, count: "messages", tab: true },
  { label: "Pachete", href: "/dashboard/packages", icon: Package, secondary: true },
  { label: "Contul meu", href: "/dashboard/account", icon: UserCog, secondary: true },
]

export function getDashboardNav(role: "admin" | "client") {
  return role === "admin" ? adminNav : clientNav
}

export function isDashboardNavActive(pathname: string, item: DashboardNavItem) {
  if (item.href === "/admin" || item.href === "/dashboard") return pathname === item.href || pathname === `${item.href}/`
  return [item.href, ...(item.also || [])].some((href) => pathname === href || pathname.startsWith(`${href}/`))
}

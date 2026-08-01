import { Fragment } from "react"
import { Link, useLocation } from "react-router-dom"
import { ChevronLeft, ChevronRight } from "lucide-react"
import { cn } from "@/lib/utils"
import { useAuth } from "@/contexts/auth-context"
import { BlueprintBrand } from "@/components/ui/blueprint-brand"
import { dashCard } from "./dashboard-ui"
import { getDashboardNav, isDashboardNavActive } from "./dashboard-nav"

type SidebarProps = {
  role: "admin" | "client"
  collapsed: boolean
  onToggle: () => void
  mobile?: boolean
  onNavigate?: () => void
}

export function Sidebar({ role, collapsed, onToggle, mobile = false, onNavigate }: SidebarProps) {
  const location = useLocation()
  const nav = getDashboardNav(role)
  const { user } = useAuth()

  return (
    <aside
      className={cn(
        "flex h-screen min-h-0 flex-col border-r transition-all duration-300 ease-in-out",
        mobile
          ? "w-[min(280px,88vw)] border-[#0f1730]/10 bg-[#f4f7fb] shadow-[8px_0_40px_-12px_rgba(15,23,48,0.28)] dark:border-white/10 dark:bg-gray-950"
          : cn(
              "border-white/50 bg-white/72 backdrop-blur-xl dark:border-white/10 dark:bg-gray-900/72",
              collapsed ? "w-[72px]" : "w-[260px]"
            )
      )}
    >
      <div
        className={cn(
          "flex h-16 items-center border-b",
          mobile
            ? "border-[#0f1730]/8 bg-white dark:border-white/10 dark:bg-gray-900"
            : "border-white/45 dark:border-white/10",
          collapsed ? "justify-center px-2" : "justify-between px-5"
        )}
      >
        {!collapsed && (
          <Link to={role === "admin" ? "/admin" : "/dashboard"} className="text-[#07101f] dark:text-gray-100">
            <BlueprintBrand logoClassName="h-6" textClassName="text-[15px]" />
          </Link>
        )}
        <button
          onClick={onToggle}
          aria-label={mobile ? "Close menu" : collapsed ? "Expand sidebar" : "Collapse sidebar"}
          className={cn(
            "rounded-lg p-1.5 transition-colors",
            mobile
              ? "text-[#0f1730]/70 hover:bg-[#0f1730]/6 hover:text-[#0f1730] dark:text-gray-300 dark:hover:bg-gray-800 dark:hover:text-white"
              : "text-[#0f1730]/45 hover:bg-white/70 hover:text-[#0f1730] dark:text-gray-400 dark:hover:bg-gray-800 dark:hover:text-gray-200"
          )}
        >
          {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
        </button>
      </div>

      {!collapsed && (
        <div className="px-5 pb-2 pt-5">
          <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-[#2c5ab4]/70 dark:text-primary-400/75">
            {role === "admin" ? "Administration" : "Client portal"}
          </p>
        </div>
      )}

      <nav className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-2" data-lenis-prevent>
        <ul className="space-y-0.5">
          {nav.map((item, index) => {
            const active = isDashboardNavActive(location.pathname, item.href)
            const Icon = item.icon
            const prevSection = index > 0 ? nav[index - 1].section : undefined
            const showSection = !collapsed && !!item.section && item.section !== prevSection
            return (
              <Fragment key={item.href}>
                {showSection && (
                  <li className="px-3 pb-1 pt-4">
                    <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-[#0f1730]/35 dark:text-gray-500">
                      {item.section}
                    </p>
                  </li>
                )}
                <li>
                <Link
                  to={item.href}
                  onClick={mobile ? onNavigate : undefined}
                  className={cn(
                    "relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-[13px] font-medium transition-all",
                    active
                      ? "bg-primary-500/12 text-primary-700 dark:text-primary-300"
                      : mobile
                        ? "text-[#07101f] hover:bg-white hover:text-[#07101f] dark:text-gray-200 dark:hover:bg-gray-800 dark:hover:text-white"
                        : "text-[#4b5567] hover:bg-white/55 hover:text-[#07101f] dark:text-gray-400 dark:hover:bg-gray-800/70 dark:hover:text-white"
                  )}
                >
                  {active && (
                    <div className="absolute left-0 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-r-full bg-primary-500" />
                  )}
                  <Icon
                    className={cn(
                      "h-[18px] w-[18px] flex-shrink-0",
                      active
                        ? "text-primary-600 dark:text-primary-400"
                        : mobile
                          ? "text-[#0f1730]/55 dark:text-gray-400"
                          : "text-[#0f1730]/35 dark:text-gray-500"
                    )}
                  />
                  {!collapsed && <span>{item.label}</span>}
                </Link>
                </li>
              </Fragment>
            )
          })}
        </ul>
      </nav>

      {!collapsed && user && (
        <div
          className={cn(
            "border-t px-4 py-4",
            mobile ? "border-[#0f1730]/8 bg-white dark:border-white/10 dark:bg-gray-900" : "border-white/45 dark:border-white/10"
          )}
        >
          <div className={cn(dashCard, "flex items-center gap-3 p-3")}>
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary-500/12 text-xs font-bold text-primary-700 dark:bg-primary-500/20 dark:text-primary-300">
              {(user.name || user.email)?.[0]?.toUpperCase()}
            </div>
            <div className="min-w-0">
              <p className="truncate text-xs font-medium text-[#07101f] dark:text-gray-300">{user.name || user.email}</p>
              <p className="text-[10px] capitalize text-[#0f1730]/45 dark:text-gray-500">{role}</p>
            </div>
          </div>
        </div>
      )}
    </aside>
  )
}

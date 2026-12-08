import { useEffect, useRef, useState } from "react"
import { Link, Outlet, useLocation, useNavigate } from "react-router-dom"
import { ExternalLink, LogOut, Menu, Moon, Sun, X } from "lucide-react"
import { cn } from "@/lib/utils"
import { useAuth } from "@/contexts/auth-context"
import { useTheme } from "@/contexts/theme-context"
import { getDashboardNav, isDashboardNavActive, type DashboardNavItem } from "./dashboard-nav"
import { PulseProvider, usePulse } from "./pulse"
import { ModalLayer } from "./modal-layer"
import "./dashboard.css"
import "./dashboard-admin.css"
import "./dashboard-contracts.css"
import "./dashboard-client.css"
import "./dashboard-monitor.css"
import "./dashboard-sites.css"

type Role = "admin" | "client"

type DashboardLayoutProps = {
  role: Role
}

export function DashboardLayout({ role }: DashboardLayoutProps) {
  return (
    <PulseProvider role={role}>
      <Shell role={role} />
    </PulseProvider>
  )
}

function Shell({ role }: { role: Role }) {
  const [menuOpen, setMenuOpen] = useState(false)
  const { theme } = useTheme()
  const location = useLocation()
  const scrollRef = useRef<HTMLElement>(null)
  const nav = getDashboardNav(role)
  const tabs = nav.filter((item) => (role === "client" ? item.tab : !item.secondary))

  // A new page starts at its top and closes the phone menu.
  useEffect(() => {
    setMenuOpen(false)
    scrollRef.current?.scrollTo({ top: 0 })
  }, [location.pathname])

  useEffect(() => {
    if (!menuOpen) return
    const desktop = window.matchMedia("(min-width: 900px)")
    const closeOnDesktop = () => {
      if (desktop.matches) setMenuOpen(false)
    }
    closeOnDesktop()
    desktop.addEventListener("change", closeOnDesktop)
    return () => desktop.removeEventListener("change", closeOnDesktop)
  }, [menuOpen])

  return (
    <div className={cn("bp bp-shell bp-shell--tabs", theme === "dark" && "dark")}>
      <a href="#continut" className="bp-skip">
        Sari la conținut
      </a>

      <Rail role={role} nav={nav} />

      <div className="bp-topbar">
        <Brand role={role} />
        <span className="flex-1" />
        <button type="button" className="bp-icon-btn" onClick={() => setMenuOpen(true)} aria-label="Deschide meniul" aria-expanded={menuOpen}>
          <Menu className="h-5 w-5" aria-hidden />
        </button>
      </div>

      {menuOpen && (
        <ModalLayer className="bp-menu" label="Meniu principal" onClose={() => setMenuOpen(false)}>
          <Rail role={role} nav={nav} onClose={() => setMenuOpen(false)} />
        </ModalLayer>
      )}

      <div className="bp-main">
        <main id="continut" ref={scrollRef} className="bp-scroll" data-lenis-prevent tabIndex={-1}>
          <Outlet />
        </main>
        <TabBar tabs={tabs} />
      </div>
    </div>
  )
}

function Brand({ role }: { role: Role }) {
  return (
    <Link to={role === "admin" ? "/admin" : "/dashboard"} className="bp-stamp" aria-label="Blueprint Studio Works, prima pagină">
      <img src="/dashboard-wordmark.webp" alt="Blueprint" width={320} height={70} />
      <span className="bp-stamp-role">{role === "admin" ? "Admin" : "Client"}</span>
    </Link>
  )
}

function NavEntry({ item, onNavigate }: { item: DashboardNavItem; onNavigate?: () => void }) {
  const location = useLocation()
  const { counts } = usePulse()
  const active = isDashboardNavActive(location.pathname, item)
  const count = item.count ? counts[item.count] || 0 : 0
  const Icon = item.icon
  return (
    <li>
      <Link to={item.href} className="bp-nav-item" aria-current={active ? "page" : undefined} onClick={onNavigate}>
        <Icon aria-hidden strokeWidth={1.75} />
        <span>{item.label}</span>
        {count > 0 && (
          <span className="bp-count">
            {count}
            <span className="sr-only"> de rezolvat</span>
          </span>
        )}
      </Link>
    </li>
  )
}

function Rail({ role, nav, onClose }: { role: Role; nav: DashboardNavItem[]; onClose?: () => void }) {
  const { user, logout } = useAuth()
  const { theme, toggleTheme } = useTheme()
  const navigate = useNavigate()
  const isDark = theme === "dark"
  const primary = nav.filter((item) => !item.secondary)
  const secondary = nav.filter((item) => item.secondary)

  function handleLogout() {
    logout()
    navigate(role === "admin" ? "/admin/login" : "/login")
  }

  return (
    <aside className="bp-rail" aria-label="Meniu">
      <div className="flex items-center">
        <div className="min-w-0 flex-1">
          <Brand role={role} />
        </div>
        {onClose && (
          <button type="button" className="bp-icon-btn mr-2" onClick={onClose} aria-label="Închide meniul" autoFocus>
            <X className="h-5 w-5" aria-hidden />
          </button>
        )}
      </div>

      <nav className="bp-nav" data-lenis-prevent aria-label={role === "admin" ? "Administrare" : "Portal client"}>
        <ul>
          {primary.map((item) => (
            <NavEntry key={item.href} item={item} onNavigate={onClose} />
          ))}
        </ul>
        <div className="bp-nav-sep" role="separator" />
        <ul>
          {secondary.map((item) => (
            <NavEntry key={item.href} item={item} onNavigate={onClose} />
          ))}
        </ul>
      </nav>

      <div className="bp-rail-foot">
        {user && (
          <div className="bp-rail-user">
            <strong>{user.name || user.email}</strong>
            {user.name && <span>{user.email}</span>}
          </div>
        )}
        <div className="bp-rail-tools">
          <button
            type="button"
            className="bp-rail-tool"
            onClick={toggleTheme}
            aria-label={isDark ? "Treci pe tema deschisă" : "Treci pe tema închisă"}
            title={isDark ? "Temă deschisă" : "Temă închisă"}
          >
            {isDark ? <Sun aria-hidden /> : <Moon aria-hidden />}
          </button>
          <Link to="/" className="bp-rail-tool" title="Deschide site-ul public" aria-label="Deschide site-ul public">
            <ExternalLink aria-hidden />
          </Link>
          <button type="button" className="bp-rail-tool bp-rail-tool--grow" onClick={handleLogout}>
            <LogOut aria-hidden />
            Ieși din cont
          </button>
        </div>
      </div>
    </aside>
  )
}

function TabBar({ tabs }: { tabs: DashboardNavItem[] }) {
  const location = useLocation()
  const { counts } = usePulse()
  return (
    <nav className="bp-tabbar" aria-label="Secțiuni principale">
      {tabs.map((item) => {
        const active = isDashboardNavActive(location.pathname, item)
        const count = item.count ? counts[item.count] || 0 : 0
        const Icon = item.icon
        return (
          <Link key={item.href} to={item.href} className="bp-tab" aria-current={active ? "page" : undefined}>
            <Icon aria-hidden strokeWidth={1.75} />
            <span>{item.short || item.label}</span>
            {count > 0 && <span className="bp-count">{count}</span>}
          </Link>
        )
      })}
    </nav>
  )
}

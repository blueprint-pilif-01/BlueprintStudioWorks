import { useState } from "react"
import { Link, Outlet, useNavigate } from "react-router-dom"
import { motion, AnimatePresence } from "framer-motion"
import { LogOut, Menu, ExternalLink, Sun, Moon } from "lucide-react"
import { cn } from "@/lib/utils"
import { useAuth } from "@/contexts/auth-context"
import { useTheme } from "@/contexts/theme-context"
import { DashboardAmbient } from "./dashboard-ambient"
import { Sidebar } from "./sidebar"

type DashboardLayoutProps = {
  role: "admin" | "client"
}

export function DashboardLayout({ role }: DashboardLayoutProps) {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const { logout } = useAuth()
  const { theme, toggleTheme } = useTheme()
  const navigate = useNavigate()
  const isDark = theme === "dark"

  function handleLogout() {
    logout()
    navigate(role === "admin" ? "/admin/login" : "/login")
  }

  return (
    <div className={cn("relative flex h-screen min-h-0 overflow-hidden text-[#0f1730] dark:text-white", isDark && "dark")}>
      <DashboardAmbient />

      <div className="relative z-[1] hidden md:flex">
        <Sidebar role={role} collapsed={sidebarCollapsed} onToggle={() => setSidebarCollapsed(!sidebarCollapsed)} />
      </div>

      <AnimatePresence>
        {mobileMenuOpen && (
          <>
            <motion.div
              key="overlay"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm md:hidden"
              onClick={() => setMobileMenuOpen(false)}
            />
            <motion.aside
              key="mobile-sidebar"
              initial={{ x: -280 }}
              animate={{ x: 0 }}
              exit={{ x: -280 }}
              transition={{ type: "spring", damping: 25, stiffness: 300 }}
              className="fixed left-0 top-0 z-50 h-full md:hidden"
            >
              <Sidebar
                mobile
                role={role}
                collapsed={false}
                onToggle={() => setMobileMenuOpen(false)}
                onNavigate={() => setMobileMenuOpen(false)}
              />
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      <div className="relative z-[1] flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        <header className="flex h-16 flex-shrink-0 items-center justify-between border-b border-white/50 bg-white/72 px-4 backdrop-blur-xl md:px-8 dark:border-white/10 dark:bg-gray-900/72">
          <button
            onClick={() => setMobileMenuOpen(true)}
            className="rounded-lg p-2 -ml-2 hover:bg-white/60 md:hidden dark:hover:bg-gray-800"
          >
            <Menu className="h-5 w-5 text-[#4b5567] dark:text-gray-300" />
          </button>
          <div className="flex-1" />
          <div className="flex items-center gap-2">
            <button
              onClick={toggleTheme}
              className="rounded-lg p-2 text-[#4b5567] transition-colors hover:bg-white/60 hover:text-[#07101f] dark:text-gray-400 dark:hover:bg-gray-800 dark:hover:text-gray-200"
              title={isDark ? "Switch to light mode" : "Switch to dark mode"}
            >
              {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
            <Link
              to="/"
              className="hidden items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium text-[#4b5567] transition-colors hover:bg-white/60 hover:text-[#07101f] sm:inline-flex dark:text-gray-400 dark:hover:bg-gray-800 dark:hover:text-gray-200"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Main site
            </Link>
            <div className="mx-1 hidden h-5 w-px bg-white/60 sm:block dark:bg-gray-600" />
            <button
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium text-[#4b5567] transition-colors hover:bg-red-50 hover:text-red-600 dark:text-gray-400 dark:hover:bg-red-900/20 dark:hover:text-red-400"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Logout</span>
            </button>
          </div>
        </header>

        <main className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 md:p-8" data-lenis-prevent>
          <Outlet />
        </main>
      </div>
    </div>
  )
}

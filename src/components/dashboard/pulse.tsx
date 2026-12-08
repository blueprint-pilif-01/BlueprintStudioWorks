import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react"
import { useLocation } from "react-router-dom"
import { api } from "@/lib/api"
import { errorText } from "./format"
import type { NavCountKey } from "./dashboard-nav"

/*
 * What waits for an answer right now. The menu shows it as counts beside its
 * entries and the first page of each role ("Azi" / "Acasă") lists it, both
 * from the same load, so the two can never disagree.
 */

export type TodayContract = {
  id: number
  contract_number: string | null
  created_at: string
  client_id: number | null
  template_title: string
  client_name: string | null
  client_email: string | null
  package_name_ro: string | null
}

export type TodayMessage = {
  id: number
  client_id: number
  site_slug: string | null
  subject: string | null
  message: string
  created_at: string
  client_name: string | null
  client_email: string | null
}

export type TodayInvite = { id: number; email: string; created_at: string; expires_at: string | null; expired: boolean }

export type ProjectStage = { title: string; status: "pending" | "in_progress" | "completed"; completed_at: string | null }

export type TodayProject = {
  client_id: number
  client_name: string | null
  client_email: string | null
  stages: ProjectStage[]
  total: number
  done: number
  current_title: string | null
}

export type AdminToday = {
  pendingContracts: TodayContract[]
  newMessages: TodayMessage[]
  pendingInvites: TodayInvite[]
  projects: TodayProject[]
}

export type MonitorSiteBrief = {
  id: number
  slug: string
  name: string
  paused: boolean
  state: "ok" | "degraded" | "down" | "unknown"
  lastError: string | null
  lastCheckAt: number | null
  failingChecks: { id?: string; name?: string; label?: string; detail?: string }[]
}

export type PortalStats = { sitesCount: number; pendingContracts: number; activePackages: number; progressPercent: number }

type PulseValue = {
  role: "admin" | "client"
  today: AdminToday | null
  /** null when monitoring could not be read; the rest of the page still works. */
  monitorSites: MonitorSiteBrief[] | null
  portal: PortalStats | null
  loading: boolean
  error: string | null
  counts: Partial<Record<NavCountKey, number>>
  reload: () => void
}

const PulseContext = createContext<PulseValue | null>(null)

const STALE_MS = 60 * 1000

export function siteHasProblem(site: MonitorSiteBrief) {
  return !site.paused && (site.state === "down" || site.state === "degraded")
}

export function PulseProvider({ role, children }: { role: "admin" | "client"; children: ReactNode }) {
  const [today, setToday] = useState<AdminToday | null>(null)
  const [monitorSites, setMonitorSites] = useState<MonitorSiteBrief[] | null>(null)
  const [portal, setPortal] = useState<PortalStats | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [tick, setTick] = useState(0)
  const loadedAt = useRef(0)
  const location = useLocation()

  useEffect(() => {
    let alive = true
    const run = async () => {
      try {
        if (role === "admin") {
          const [todayResult, monitorResult] = await Promise.allSettled([
            api<AdminToday>("/api/clients/today"),
            api<{ sites: MonitorSiteBrief[] }>("/api/admin/monitor"),
          ])
          if (!alive) return
          if (todayResult.status === "rejected") throw todayResult.reason
          setToday(todayResult.value)
          setMonitorSites(monitorResult.status === "fulfilled" ? monitorResult.value.sites : null)
        } else {
          const result = await api<{ stats: PortalStats }>("/api/portal/dashboard")
          if (!alive) return
          setPortal(result.stats)
        }
        setError(null)
      } catch (err) {
        if (alive) setError(errorText(err, "Nu am putut încărca datele. Încearcă din nou."))
      } finally {
        if (alive) {
          loadedAt.current = Date.now()
          setLoading(false)
        }
      }
    }
    run()
    return () => {
      alive = false
    }
  }, [role, tick])

  const reload = useCallback(() => setTick((value) => value + 1), [])

  // Moving to another page or coming back to the tab refreshes numbers older than a minute.
  useEffect(() => {
    if (loadedAt.current && Date.now() - loadedAt.current > STALE_MS) reload()
  }, [location.pathname, reload])

  useEffect(() => {
    const onFocus = () => {
      if (loadedAt.current && Date.now() - loadedAt.current > STALE_MS) reload()
    }
    window.addEventListener("focus", onFocus)
    return () => window.removeEventListener("focus", onFocus)
  }, [reload])

  const counts = useMemo<Partial<Record<NavCountKey, number>>>(() => {
    if (role === "client") return { contracts: portal?.pendingContracts || 0 }
    const messages = today?.newMessages.length || 0
    const contracts = today?.pendingContracts.length || 0
    const invites = today?.pendingInvites.length || 0
    const sites = (monitorSites || []).filter(siteHasProblem).length
    return { messages, contracts, sites, todo: messages + contracts + invites + sites }
  }, [role, today, monitorSites, portal])

  const value = useMemo<PulseValue>(
    () => ({ role, today, monitorSites, portal, loading, error, counts, reload }),
    [role, today, monitorSites, portal, loading, error, counts, reload]
  )

  return <PulseContext.Provider value={value}>{children}</PulseContext.Provider>
}

export function usePulse() {
  const value = useContext(PulseContext)
  if (!value) throw new Error("usePulse must be used inside the dashboard layout")
  return value
}

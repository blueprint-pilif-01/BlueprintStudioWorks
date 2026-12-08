import siteTrackerConfig from "@config/site-tracker.json"
import { api } from "@/lib/api"
import type { Tone } from "@/components/dashboard/kit"

/* What the client portal pages share: the shapes the server sends and the words used for them. */

export type PortalSite = { slug: string; url: string | null; label: string | null }

export type PortalContract = {
  id: number
  contract_number: string | null
  template_title: string
  package_name_ro?: string | null
  status: "pending" | "signed" | "disabled"
  created_at: string
}

export type Milestone = {
  id: number
  title: string
  description: string | null
  status: "pending" | "in_progress" | "completed"
  sort_order: number
  completed_at: string | null
  created_at: string
}

export type PortalMessage = {
  id: number
  site_slug: string | null
  subject: string | null
  message: string
  status: string
  admin_reply: string | null
  created_at: string
}

const previewNames = new Map(
  ((siteTrackerConfig as { sites?: { slug: string; name: string }[] }).sites ?? []).map((site) => [site.slug, site.name])
)

/** The name a client recognises: the label set for them, the project name, and only then the internal code. */
export function siteName(site: { slug: string; label?: string | null }): string {
  return site.label || previewNames.get(site.slug) || site.slug
}

/** www.exemplu.ro for a site that is live at its own address; null for a preview kept in the account. */
export function siteAddress(site: PortalSite): string | null {
  if (!site.url) return null
  return site.url.replace(/^https?:\/\//i, "").replace(/\/$/, "")
}

export function loadMySites(): Promise<PortalSite[]> {
  return api<{ sites?: PortalSite[]; siteSlugs?: string[] }>("/api/portal/my-sites").then(
    (result) => result.sites || (result.siteSlugs || []).map((slug) => ({ slug, url: null, label: null }))
  )
}

export function loadMyContracts(): Promise<PortalContract[]> {
  return api<{ contracts: PortalContract[] }>("/api/portal/my-contracts").then((result) => result.contracts || [])
}

export function loadMyStages(): Promise<Milestone[]> {
  return api<{ milestones: Milestone[] }>("/api/portal/milestones").then((result) => result.milestones || [])
}

export function loadMyMessages(): Promise<PortalMessage[]> {
  return api<{ feedback: PortalMessage[] }>("/api/portal/feedback").then((result) => result.feedback || [])
}

/** Where a message stands, in the client's words. */
export function messageState(message: PortalMessage): { tone: Tone; label: string } {
  if (message.status === "resolved") return { tone: "ok", label: "Rezolvat" }
  if (message.admin_reply) return { tone: "ok", label: "Ți-am răspuns" }
  if (message.status === "read") return { tone: "info", label: "Citit de noi" }
  return { tone: "neutral", label: "Trimis" }
}

const PERIOD_WORDS: Record<string, string> = {
  month: "pe lună",
  day: "pe zi",
  year: "pe an",
}

/** "pe lună" for a recurring service; empty for a one-time price. */
export function periodWords(period: string | null | undefined): string {
  if (!period) return ""
  return PERIOD_WORDS[period] || `pe ${period}`
}

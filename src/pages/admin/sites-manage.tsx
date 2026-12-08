import { useMemo, useState } from "react"
import { Link } from "react-router-dom"
import { ExternalLink } from "lucide-react"
import siteTrackerConfig from "@config/site-tracker.json"
import { api } from "@/lib/api"
import { clientLabel, fmtAgo, fmtNumber } from "@/components/dashboard/format"
import { DataTable, Empty, Field, Input, LinkButton, Loaded, Page, Segmented, Sheet, Status, TitleBlock, type Column, type Tone } from "@/components/dashboard/kit"
import { siteHasProblem, usePulse, type MonitorSiteBrief } from "@/components/dashboard/pulse"
import { useLoad } from "@/components/dashboard/use-load"
import { SitesTabs } from "./sites-tabs"

type Client = { id: number; email: string; name: string | null; site_slugs: string[] | null }

type VisitSite = {
  slug: string
  label: string | null
  isOwnSite: boolean
  assigned: boolean
  pageViews: number
  latestEvent: string | null
}

type SiteRow = {
  slug: string
  name: string
  /** Built in this repository and served as a preview under /client-sites/. */
  hasPreview: boolean
  isOwnSite: boolean
  clients: Client[]
  pageViews: number | null
  latestEvent: string | null
  monitor: MonitorSiteBrief | null
}

type Filter = "toate" | "cu-client" | "fara-client"

const previewSites = (siteTrackerConfig as { sites?: { slug: string; name: string }[] }).sites ?? []

function previewUrl(slug: string) {
  const base = import.meta.env.BASE_URL ?? "/"
  return `${base.replace(/\/$/, "")}/client-sites/${slug}/index.html`
}

function monitorStatus(site: MonitorSiteBrief | null): { tone: Tone; label: string } {
  if (!site) return { tone: "neutral", label: "neurmărit" }
  if (site.paused) return { tone: "neutral", label: "în pauză" }
  if (site.state === "ok") return { tone: "ok", label: "funcționează" }
  if (site.state === "degraded") return { tone: "wait", label: "are o problemă" }
  if (site.state === "down") return { tone: "bad", label: "nu răspunde" }
  return { tone: "neutral", label: "necunoscut" }
}

export function AdminSitesManagePage() {
  const { monitorSites } = usePulse()
  const [filter, setFilter] = useState<Filter>("toate")
  const [query, setQuery] = useState("")

  const state = useLoad(async () => {
    const [clients, visits] = await Promise.all([
      api<{ clients: Client[] }>("/api/clients"),
      // The list still works when the visit statistics cannot be read.
      api<{ ownSiteSlug: string; sites: VisitSite[] }>("/api/admin/analytics/sites").catch(() => null),
    ])
    return { clients: clients.clients || [], visits }
  })

  const rows = useMemo<SiteRow[]>(() => {
    if (!state.data) return []
    const bySlug = new Map<string, SiteRow>()
    const row = (slug: string) => {
      let found = bySlug.get(slug)
      if (!found) {
        found = { slug, name: slug, hasPreview: false, isOwnSite: false, clients: [], pageViews: null, latestEvent: null, monitor: null }
        bySlug.set(slug, found)
      }
      return found
    }
    for (const site of previewSites) {
      const entry = row(site.slug)
      entry.name = site.name || site.slug
      entry.hasPreview = true
    }
    for (const client of state.data.clients) {
      for (const slug of client.site_slugs || []) {
        if (slug) row(slug).clients.push(client)
      }
    }
    for (const site of state.data.visits?.sites || []) {
      const entry = row(site.slug)
      if (site.label && entry.name === entry.slug) entry.name = site.label
      entry.isOwnSite = site.isOwnSite
      entry.pageViews = site.pageViews
      entry.latestEvent = site.latestEvent
    }
    for (const site of monitorSites || []) {
      const entry = row(site.slug)
      if (entry.name === entry.slug) entry.name = site.name
      entry.monitor = site
    }
    return [...bySlug.values()].sort((a, b) => {
      // Sites with a problem first, then sites that belong to a client, then by name.
      const aBad = a.monitor && siteHasProblem(a.monitor) ? 0 : 1
      const bBad = b.monitor && siteHasProblem(b.monitor) ? 0 : 1
      if (aBad !== bBad) return aBad - bBad
      const aOwned = a.clients.length || a.isOwnSite ? 0 : 1
      const bOwned = b.clients.length || b.isOwnSite ? 0 : 1
      if (aOwned !== bOwned) return aOwned - bOwned
      return a.name.localeCompare(b.name, "ro")
    })
  }, [state.data, monitorSites])

  const needle = query.trim().toLowerCase()
  const shown = rows.filter((site) => {
    if (filter === "cu-client" && site.clients.length === 0) return false
    if (filter === "fara-client" && (site.clients.length > 0 || site.isOwnSite)) return false
    if (!needle) return true
    return (
      site.name.toLowerCase().includes(needle) ||
      site.slug.includes(needle) ||
      site.clients.some((client) => clientLabel(client).toLowerCase().includes(needle))
    )
  })

  const withClient = rows.filter((site) => site.clients.length > 0).length
  const problems = rows.filter((site) => site.monitor && siteHasProblem(site.monitor)).length

  const columns: Column<SiteRow>[] = [
    {
      key: "site",
      header: "Site",
      cell: (site) => (
        <span className="block min-w-0">
          <span className="block font-semibold">{site.name}</span>
          <span className="bp-mono bp-note block break-all">{site.slug}</span>
        </span>
      ),
    },
    {
      key: "client",
      header: "Client",
      cell: (site) =>
        site.clients.length > 0 ? (
          <span className="flex flex-wrap gap-x-3 gap-y-1">
            {site.clients.map((client) => (
              <Link key={client.id} to={`/admin/clients/${client.id}?tab=site-uri`} className="bp-link">
                {clientLabel(client)}
              </Link>
            ))}
          </span>
        ) : site.isOwnSite ? (
          <span className="bp-ink-2">site-ul Blueprint</span>
        ) : (
          <span className="bp-ink-3">fără client</span>
        ),
    },
    {
      key: "vizite",
      header: "Vizite",
      align: "num",
      cell: (site) =>
        site.pageViews ? (
          <Link to={`/admin/analytics?site=${encodeURIComponent(site.slug)}`} className="bp-link" title={site.latestEvent ? `Ultima vizită: ${fmtAgo(site.latestEvent)}` : undefined}>
            {fmtNumber(site.pageViews)}
          </Link>
        ) : (
          <span className="bp-ink-3">—</span>
        ),
    },
    {
      key: "stare",
      header: "Stare",
      cell: (site) => {
        const status = monitorStatus(site.monitor)
        return <Status tone={status.tone}>{status.label}</Status>
      },
    },
    {
      key: "actiuni",
      header: "",
      align: "end",
      bare: true,
      cell: (site) =>
        site.hasPreview ? (
          <LinkButton href={previewUrl(site.slug)} external size="sm" icon={ExternalLink}>
            Previzualizare
          </LinkButton>
        ) : null,
    },
  ]

  return (
    <Page>
      <TitleBlock
        code="A-05"
        title="Site-uri"
        subtitle="Fiecare site, al cui este, câte vizite are și dacă funcționează. Un site se leagă de un client din pagina clientului."
        cells={[
          { label: "Site-uri", value: state.data ? rows.length : "—" },
          { label: "Cu client", value: state.data ? withClient : "—" },
          { label: "Cu probleme", value: monitorSites ? problems : "—", tone: problems > 0 ? "bad" : undefined },
        ]}
      />
      <SitesTabs />

      <Sheet
        title="Toate site-urile"
        count={state.data ? shown.length : undefined}
        flush
        actions={
          <Segmented<Filter>
            label="Arată"
            value={filter}
            onChange={setFilter}
            options={[
              { id: "toate", label: "Toate" },
              { id: "cu-client", label: "Cu client" },
              { id: "fara-client", label: "Fără client" },
            ]}
          />
        }
      >
        <div className="border-b border-[var(--bp-rule-2)] p-4">
          <Field label="Caută un site sau un client" className="max-w-sm">
            {(control) => <Input {...control} type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="de exemplu: florărie" />}
          </Field>
        </div>
        <Loaded state={state} rows={6}>
          {() =>
            shown.length === 0 ? (
              <Empty title={rows.length === 0 ? "Niciun site încă" : "Niciun site nu se potrivește"}>
                {rows.length === 0
                  ? "Aici apar site-urile de previzualizare din proiect, adresele adăugate la clienți și site-urile care trimit statistici de vizite."
                  : "Schimbă filtrul sau șterge textul căutat ca să vezi din nou toate site-urile."}
              </Empty>
            ) : (
              <DataTable caption="Toate site-urile" columns={columns} rows={shown} rowKey={(site) => site.slug} />
            )
          }
        </Loaded>
      </Sheet>

      <p className="bp-note">
        „Neurmărit” înseamnă că site-ul nu este adăugat în <Link to="/admin/monitoring" className="bp-link">Monitorizare</Link>. Vizitele se numără doar pe site-urile care au instalat codul de statistici.
      </p>
    </Page>
  )
}

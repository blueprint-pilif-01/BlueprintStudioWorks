import { useId, useEffect, useMemo, useRef, useState, type PointerEvent, type ReactNode } from "react"
import { Copy, TrendingDown, TrendingUp } from "lucide-react"
import { api } from "@/lib/api"
import { fmtAgo, fmtNumber, plural } from "./format"
import { Button, LoadError, Notice, Segmented, Sheet, SkeletonRows, Status, TabPanel, Tabs, copyText, useFlash, type Tone } from "./kit"
import { useLoad } from "./use-load"

/*
 * Visit statistics for one site, shared by the client's "Site-ul meu" and the admin's "Vizite".
 * One sheet divided into ruled fields; the data and the endpoints are the tracker's, unchanged.
 */

export type SiteEntry = { slug: string; url: string | null; label: string | null }

type Period = "7d" | "30d" | "90d"
type View = "summary" | "sources" | "behavior" | "health"
type Trend = { previous: number; change: number; percentChange: number | null }

type AnalyticsResponse = {
  hasData: boolean
  periodDays: number
  summary: {
    pageViews: number
    visitors: number
    sessions: number
    newVisitors: number
    returningVisitors: number
    conversions: number
    ctaClicks: number
    formSubmits: number
    jsErrors: number
    avgEngagementSeconds: number
    latestEvent?: string | null
  }
  comparison?: Partial<Record<keyof AnalyticsResponse["summary"], Trend>>
  daily?: { day: string; pageViews: number; visitors: number }[]
  topPages?: { page: string; views: number }[]
  referrers?: { source: string; views: number }[]
  searchKeywords?: { keyword: string; source: string; views: number }[]
  entryPages?: { page: string; sessions: number }[]
  exitPages?: { page: string; sessions: number }[]
  visitorPaths?: { path: string; pages: string[]; sessions: number; pageViews: number; latestEvent?: string | null }[]
  countries?: { country: string; visitors: number; views: number }[]
  contactClicksByPage?: { page: string; clicks: number }[]
  goals?: { goal: string; conversions: number }[]
  campaigns?: { source: string; medium: string; campaign: string; content: string; term: string; views: number; visitors: number; sessions: number }[]
  scrollDepth?: { threshold: number; events: number; sessions: number }[]
  formFunnel?: { form: string; starts: number; progress: number; abandons: number; submits: number }[]
  outboundClicks?: { destinationType: string; source: string; clicks: number }[]
  performance?: {
    samples: number
    avgLcpMs: number
    avgCls: number
    avgInpMs: number
    avgLoadTimeMs: number
    pages: { page: string; samples: number; avgLcpMs: number; avgCls: number; avgInpMs: number; avgLoadTimeMs: number }[]
  }
  jsErrors?: { message: string; source: string; count: number; latestEvent?: string | null }[]
  consent?: { state: string; count: number }[]
  botTraffic?: { events: number; pageViews: number }
  alerts?: { type: string; severity: "info" | "warning" | "critical"; title: string; detail: string }[]
  devices?: { device: string; views: number }[]
}

/* ---------- Addresses ---------- */

/** Where the preview of a site lives: its own address, or the copy built in this project. */
export function resolveSiteUrl(site: SiteEntry) {
  if (site.url) return site.url
  const base = import.meta.env.BASE_URL ?? "/"
  return `${base.replace(/\/$/, "")}/client-sites/${site.slug}/index.html`
}

export function resolveAbsoluteSiteUrl(site: SiteEntry) {
  const url = resolveSiteUrl(site)
  if (typeof window === "undefined") return url
  if (/^https?:\/\//i.test(url)) return url
  return new URL(url, window.location.origin).href
}

function trackerSnippet(site: SiteEntry) {
  return `<script defer src="https://api.blueprint-studio-works.ro/tracker.js" data-blueprint-tracker data-site="${site.slug}" data-endpoint="https://api.blueprint-studio-works.ro/api/analytics/event"></script>`
}

/* ---------- Words and figures ---------- */

const PERIODS: { id: Period; label: string }[] = [
  { id: "7d", label: "7 zile" },
  { id: "30d", label: "30 de zile" },
  { id: "90d", label: "90 de zile" },
]

const VIEWS: { id: View; label: string }[] = [
  { id: "summary", label: "Pe scurt" },
  { id: "sources", label: "De unde vin" },
  { id: "behavior", label: "Ce fac pe site" },
  { id: "health", label: "Cum merge site-ul" },
]

const GOALS: Record<string, string> = {
  contact_page_visit: "A deschis pagina de contact",
  contact_form_submit: "A trimis formularul de contact",
  whatsapp_click: "A apăsat pe WhatsApp",
  phone_click: "A apăsat pe numărul de telefon",
  email_click: "A apăsat pe adresa de e-mail",
  contact_click: "A apăsat pe un buton de contact",
  quote_request: "A cerut o ofertă",
}

const DEVICES: Record<string, string> = {
  mobile: "Telefon",
  desktop: "Calculator",
  tablet: "Tabletă",
}

const DESTINATIONS: Record<string, string> = {
  phone: "număr de telefon",
  email: "adresă de e-mail",
  whatsapp: "WhatsApp",
  maps: "hartă",
  download: "fișier descărcat",
  social: "rețea de socializare",
  external: "alt site",
}

const SCROLL_STEPS: { threshold: number; label: string }[] = [
  { threshold: 25, label: "Un sfert din pagină" },
  { threshold: 50, label: "Jumătate de pagină" },
  { threshold: 75, label: "Trei sferturi" },
  { threshold: 100, label: "Până la capăt" },
]

function percent(part: number, total: number) {
  if (!total) return 0
  return Math.round((part / total) * 100)
}

function fmtDuration(seconds: number) {
  if (!seconds) return "0 s"
  if (seconds < 60) return `${Math.round(seconds)} s`
  const minutes = Math.floor(seconds / 60)
  const rest = Math.round(seconds % 60)
  return rest ? `${minutes} min ${rest} s` : `${minutes} min`
}

function fmtMs(value: number) {
  if (!value) return "—"
  if (value >= 1000) return `${(value / 1000).toLocaleString("ro-RO", { maximumFractionDigits: value >= 10000 ? 0 : 1 })} s`
  return `${Math.round(value)} ms`
}

function goalLabel(goal: string) {
  if (GOALS[goal]) return GOALS[goal]
  const words = goal.replace(/_/g, " ").trim()
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : "Fără nume"
}

function countryLabel(code: string) {
  const normalized = String(code || "").toUpperCase()
  if (!normalized || normalized === "UNKNOWN") return "Țară necunoscută"
  try {
    return new Intl.DisplayNames(["ro"], { type: "region" }).of(normalized) || normalized
  } catch {
    return normalized
  }
}

function sourceLabel(source: string) {
  const value = String(source || "").trim()
  if (!value || /^\(?direct\)?$/i.test(value)) return "Direct (adresa scrisă sau salvată)"
  return value
}

function dayShort(day: string) {
  return `${day.slice(8, 10)}.${day.slice(5, 7)}`
}

function dayLong(day: string) {
  const date = new Date(`${day}T00:00:00`)
  if (Number.isNaN(date.getTime())) return day
  return date.toLocaleDateString("ro-RO", { day: "numeric", month: "short", year: "numeric" })
}

/** The speed thresholds browsers publish for real visitors (good / needs work / slow). */
function verdict(value: number, good: number, fair: number): { tone: Tone; word: string } | null {
  if (!value) return null
  if (value <= good) return { tone: "ok", word: "bine" }
  if (value <= fair) return { tone: "wait", word: "de îmbunătățit" }
  return { tone: "bad", word: "lent" }
}

function shiftVerdict(value: number): { tone: Tone; word: string } {
  if (value <= 0.1) return { tone: "ok", word: "bine" }
  if (value <= 0.25) return { tone: "wait", word: "de îmbunătățit" }
  return { tone: "bad", word: "sare mult" }
}

/* ---------- Small building blocks ---------- */

function FieldBlock({ title, aside, wide, children }: { title: string; aside?: ReactNode; wide?: boolean; children: ReactNode }) {
  return (
    <section className={wide ? "bp-st-field bp-st-field--wide" : "bp-st-field"}>
      <div className="bp-st-field-head">
        <h3 className="bp-h">{title}</h3>
        {aside && <span className="bp-note">{aside}</span>}
      </div>
      {children}
    </section>
  )
}

type RankRow = { key: string; label: string; meta?: string; value: number; display?: string }

function Ranking({ rows, empty, limit = 8 }: { rows: RankRow[]; empty: string; limit?: number }) {
  if (rows.length === 0) return <p className="bp-st-none">{empty}</p>
  const max = Math.max(...rows.map((row) => row.value), 1)
  return (
    <ol className="bp-st-rank">
      {rows.slice(0, limit).map((row) => (
        <li key={row.key}>
          <div className="bp-st-rank-line">
            <span className="bp-st-rank-label">
              {row.label}
              {row.meta && <small>{row.meta}</small>}
            </span>
            <span className="bp-st-rank-value">{row.display ?? fmtNumber(row.value)}</span>
          </div>
          <span className="bp-st-bar" data-empty={row.value > 0 ? undefined : "true"} aria-hidden="true">
            <span style={{ width: `${(row.value / max) * 100}%` }} />
          </span>
        </li>
      ))}
    </ol>
  )
}

function TrendMark({ trend, lowerIsBetter }: { trend?: Trend; lowerIsBetter?: boolean }) {
  if (!trend || trend.percentChange === null || trend.change === 0) {
    return (
      <span className="bp-st-trend" data-tone="none">
        fără schimbare
      </span>
    )
  }
  const up = trend.change > 0
  const good = lowerIsBetter ? !up : up
  const Icon = up ? TrendingUp : TrendingDown
  return (
    <span className="bp-st-trend" data-tone={good ? "ok" : "bad"} title={`În perioada dinainte: ${fmtNumber(trend.previous)}`}>
      <Icon aria-hidden />
      {up ? "+" : "−"}
      {Math.abs(trend.percentChange)} %<span className="sr-only"> față de perioada dinainte</span>
    </span>
  )
}

/* ---------- The visits chart ---------- */

function niceCeil(value: number) {
  if (value <= 4) return 4
  if (value <= 8) return 8
  if (value <= 12) return 12
  if (value <= 20) return 20
  const pow = 10 ** Math.floor(Math.log10(value))
  const unit = value / pow
  const step = unit <= 1 ? 1 : unit <= 2 ? 2 : unit <= 4 ? 4 : unit <= 6 ? 6 : unit <= 8 ? 8 : 10
  return step * pow
}

function axisLabel(value: number) {
  if (value >= 10000) return `${(value / 1000).toLocaleString("ro-RO", { maximumFractionDigits: 1 })} mii`
  return fmtNumber(value)
}

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  const [width, setWidth] = useState(0)
  useEffect(() => {
    const node = ref.current
    if (!node) return
    const observer = new ResizeObserver(([entry]) => setWidth(Math.round(entry.contentRect.width)))
    observer.observe(node)
    return () => observer.disconnect()
  }, [])
  return [ref, width] as const
}

type DayRow = { day: string; pageViews: number; visitors: number }

function VisitsChart({ rows }: { rows: DayRow[] }) {
  const [boxRef, width] = useWidth<HTMLDivElement>()
  const [hover, setHover] = useState<number | null>(null)

  const totals = useMemo(
    () => rows.reduce((sum, row) => ({ pageViews: sum.pageViews + row.pageViews, visitors: sum.visitors + row.visitors }), { pageViews: 0, visitors: 0 }),
    [rows]
  )

  if (rows.length === 0) {
    return <p className="bp-st-none">Încă nu sunt vizite în perioada aleasă.</p>
  }

  const height = width > 0 && width < 480 ? 184 : 220
  const pad = { left: 44, right: 10, top: 10, bottom: 24 }
  const plotW = Math.max(width - pad.left - pad.right, 10)
  const plotH = height - pad.top - pad.bottom
  const top = niceCeil(Math.max(...rows.map((row) => Math.max(row.pageViews, row.visitors)), 1))
  const xAt = (index: number) => (rows.length === 1 ? pad.left + plotW / 2 : pad.left + (index / (rows.length - 1)) * plotW)
  const yAt = (value: number) => pad.top + (1 - value / top) * plotH
  const path = (key: "pageViews" | "visitors") => rows.map((row, index) => `${index === 0 ? "M" : "L"}${xAt(index).toFixed(1)} ${yAt(row[key]).toFixed(1)}`).join(" ")

  const maxLabels = Math.max(2, Math.floor(plotW / 64))
  const every = Math.max(1, Math.ceil(rows.length / maxLabels))
  const shown = hover !== null ? rows[hover] : null
  const showDots = rows.length <= 14

  function onMove(event: PointerEvent<SVGSVGElement>) {
    const box = event.currentTarget.getBoundingClientRect()
    const x = event.clientX - box.left
    const index = rows.length === 1 ? 0 : Math.round(((x - pad.left) / plotW) * (rows.length - 1))
    setHover(Math.min(rows.length - 1, Math.max(0, index)))
  }

  return (
    <>
      <ul className="bp-st-legend">
        <li>
          <span className="bp-st-swatch" data-series="1" aria-hidden="true" />
          Afișări de pagini <b>{fmtNumber(shown ? shown.pageViews : totals.pageViews)}</b>
        </li>
        <li>
          <span className="bp-st-swatch" data-series="2" aria-hidden="true" />
          Vizitatori <b>{fmtNumber(shown ? shown.visitors : totals.visitors)}</b>
        </li>
        <li className="bp-st-legend-day">{shown ? dayLong(shown.day) : "toată perioada"}</li>
      </ul>
      <div ref={boxRef} className="bp-st-chart">
        {width > 0 && (
          <svg
            viewBox={`0 0 ${width} ${height}`}
            role="img"
            aria-label={`Vizite pe zile: ${fmtNumber(totals.pageViews)} afișări de pagini și ${fmtNumber(totals.visitors)} vizitatori în ${plural(rows.length, "zi", "zile")}. Cifrele pe zile sunt în tabelul de sub grafic.`}
            onPointerMove={onMove}
            onPointerDown={onMove}
            onPointerLeave={() => setHover(null)}
          >
            {[0, 1, 2, 3, 4].map((step) => {
              const value = (top / 4) * step
              const y = Math.round(yAt(value)) + 0.5
              return (
                <g key={step}>
                  <line className={step === 0 ? "bp-st-baseline" : "bp-st-gridline"} x1={pad.left} x2={width - pad.right} y1={y} y2={y} />
                  <text x={pad.left - 8} y={y + 3.5} textAnchor="end">
                    {axisLabel(value)}
                  </text>
                </g>
              )
            })}
            {rows.map((row, index) => {
              if (index % every !== 0) return null
              // The last label is dropped when it would run past the sheet's edge.
              if (index !== 0 && xAt(index) > width - pad.right - 14) return null
              return (
                <text key={row.day} x={xAt(index)} y={height - 6} textAnchor={index === 0 ? "start" : "middle"}>
                  {dayShort(row.day)}
                </text>
              )
            })}
            {hover !== null && <line className="bp-st-cross" x1={Math.round(xAt(hover)) + 0.5} x2={Math.round(xAt(hover)) + 0.5} y1={pad.top} y2={pad.top + plotH} />}
            {rows.length > 1 && <path className="bp-st-line" data-series="2" d={path("visitors")} />}
            {rows.length > 1 && <path className="bp-st-line" data-series="1" d={path("pageViews")} />}
            {rows.map((row, index) => {
              const active = hover === index
              if (!active && !showDots && rows.length > 1) return null
              return (
                <g key={row.day}>
                  <circle className="bp-st-dot" data-series="2" cx={xAt(index)} cy={yAt(row.visitors)} r={active ? 4.5 : 3} />
                  <circle className="bp-st-dot" data-series="1" cx={xAt(index)} cy={yAt(row.pageViews)} r={active ? 4.5 : 3} />
                </g>
              )
            })}
          </svg>
        )}
      </div>
      <details className="bp-st-days">
        <summary>Arată cifrele pe zile</summary>
        <div className="bp-st-days-scroll" data-lenis-prevent>
          <table>
            <thead>
              <tr>
                <th scope="col">Ziua</th>
                <th scope="col">Afișări de pagini</th>
                <th scope="col">Vizitatori</th>
              </tr>
            </thead>
            <tbody>
              {[...rows].reverse().map((row) => (
                <tr key={row.day}>
                  <td>{dayLong(row.day)}</td>
                  <td>{fmtNumber(row.pageViews)}</td>
                  <td>{fmtNumber(row.visitors)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </>
  )
}

/* ---------- The four views ---------- */

type Alert = { key: string; tone: Tone; word: string; title: string; detail: string }

/** The tracker's warnings, said in plain words with the figures this page already has. */
function readAlerts(data: AnalyticsResponse): Alert[] {
  return (data.alerts || []).map((alert) => {
    const tone: Tone = alert.severity === "critical" ? "bad" : alert.severity === "warning" ? "wait" : "info"
    const word = alert.severity === "critical" ? "urgent" : alert.severity === "warning" ? "atenție" : "de știut"
    const base = { key: `${alert.type}-${alert.title}`, tone, word }
    const drop = data.comparison?.pageViews?.percentChange
    switch (alert.type) {
      case "no_data_24h":
        return { ...base, title: "Nicio vizită de peste o zi", detail: "Site-ul nu a mai trimis date în ultimele 24 de ore. Merită verificat că funcționează și că are codul de statistici." }
      case "traffic_drop":
        return {
          ...base,
          title: "Vizitele au scăzut",
          detail: typeof drop === "number" && drop < 0 ? `Sunt cu ${Math.abs(drop)} % mai puține afișări decât în perioada dinainte.` : "Sunt vizibil mai puține afișări decât în perioada dinainte.",
        }
      case "forms_missing":
        return { ...base, title: "Niciun formular trimis", detail: "Au fost vizite, dar nimeni nu a trimis formularul în această perioadă. Merită verificat că formularul funcționează." }
      case "js_errors":
        return { ...base, title: "Au apărut erori pe site", detail: `${plural(data.summary.jsErrors, "eroare apărută", "erori apărute")} la vizitatori. Le găsești la „Cum merge site-ul”.` }
      case "slow_lcp":
        return {
          ...base,
          title: "Site-ul se încarcă încet",
          detail: `Conținutul principal apare, în medie, după ${fmtMs(data.performance?.avgLcpMs || 0)}. Ținta este sub 2,5 secunde.`,
        }
      default:
        return { ...base, title: alert.title, detail: alert.detail }
    }
  })
}

function SummaryView({ data }: { data: AnalyticsResponse }) {
  const s = data.summary
  const c = data.comparison || {}
  const alerts = readAlerts(data)
  const figures: { label: string; value: string; trend?: Trend; lowerIsBetter?: boolean }[] = [
    { label: "Afișări de pagini", value: fmtNumber(s.pageViews), trend: c.pageViews },
    { label: "Vizitatori", value: fmtNumber(s.visitors), trend: c.visitors },
    { label: "Vizite", value: fmtNumber(s.sessions), trend: c.sessions },
    { label: "Vizitatori noi", value: fmtNumber(s.newVisitors), trend: c.newVisitors },
    { label: "Au revenit", value: fmtNumber(s.returningVisitors), trend: c.returningVisitors },
    { label: "Contacte și cereri", value: fmtNumber(s.conversions), trend: c.conversions },
    { label: "Apăsări pe butoane", value: fmtNumber(s.ctaClicks), trend: c.ctaClicks },
    { label: "Formulare trimise", value: fmtNumber(s.formSubmits), trend: c.formSubmits },
    { label: "Timp mediu pe pagină", value: fmtDuration(s.avgEngagementSeconds), trend: c.avgEngagementSeconds },
    { label: "Erori pe site", value: fmtNumber(s.jsErrors), trend: c.jsErrors, lowerIsBetter: true },
  ]
  const funnel: RankRow[] = [
    { key: "views", label: "Au văzut o pagină", value: s.pageViews },
    { key: "cta", label: "Au apăsat pe un buton", value: s.ctaClicks },
    { key: "forms", label: "Au trimis un formular", value: s.formSubmits },
  ]

  return (
    <>
      <dl className="bp-st-figs">
        {figures.map((figure) => (
          <div key={figure.label} className="bp-st-fig">
            <dt>{figure.label}</dt>
            <dd className="bp-st-fig-value">{figure.value}</dd>
            <dd>
              <TrendMark trend={figure.trend} lowerIsBetter={figure.lowerIsBetter} />
            </dd>
          </div>
        ))}
      </dl>
      <div className="bp-st-grid">
        <FieldBlock title="Vizite pe zile" wide>
          <VisitsChart rows={data.daily || []} />
        </FieldBlock>
        <FieldBlock title="Drumul până la contact" aside={`${percent(s.formSubmits, s.pageViews)} % ajung să trimită formularul`}>
          <Ranking rows={funnel} empty="Încă nu sunt vizite." />
        </FieldBlock>
        <FieldBlock title="Ce au făcut vizitatorii">
          <Ranking
            rows={(data.goals || []).map((row) => ({ key: row.goal, label: goalLabel(row.goal), value: row.conversions }))}
            empty="Încă nimeni nu a apăsat pe contact și nu a trimis formularul."
          />
        </FieldBlock>
        <FieldBlock title="De urmărit">
          {alerts.length === 0 ? (
            <p className="bp-st-none">Nimic de semnalat în această perioadă.</p>
          ) : (
            <ul className="bp-st-list">
              {alerts.map((alert) => (
                <li key={alert.key}>
                  <div className="bp-st-list-main">
                    <strong>{alert.title}</strong>
                    <span>{alert.detail}</span>
                  </div>
                  <Status tone={alert.tone}>{alert.word}</Status>
                </li>
              ))}
            </ul>
          )}
        </FieldBlock>
      </div>
    </>
  )
}

function SourcesView({ data }: { data: AnalyticsResponse }) {
  const devices = data.devices || []
  const deviceTotal = devices.reduce((sum, row) => sum + row.views, 0)
  const campaigns = data.campaigns || []

  return (
    <div className="bp-st-grid">
      <FieldBlock title="De unde au ajuns pe site">
        <Ranking rows={(data.referrers || []).map((row) => ({ key: row.source, label: sourceLabel(row.source), value: row.views }))} empty="Încă nu se știe de unde vin vizitatorii." />
      </FieldBlock>
      <FieldBlock title="Din ce țări">
        <Ranking
          rows={(data.countries || []).map((row) => ({ key: row.country, label: countryLabel(row.country), value: row.visitors }))}
          empty="Încă nu sunt date despre țări."
        />
      </FieldBlock>
      <FieldBlock title="De pe ce dispozitive">
        <Ranking
          rows={devices.map((row) => ({
            key: row.device,
            label: DEVICES[row.device] || row.device,
            meta: `${plural(row.views, "afișare", "afișări")}`,
            value: row.views,
            display: `${percent(row.views, deviceTotal)} %`,
          }))}
          empty="Încă nu sunt date despre dispozitive."
        />
      </FieldBlock>
      <FieldBlock title="Cuvinte căutate">
        <Ranking
          rows={(data.searchKeywords || []).map((row) => ({ key: `${row.keyword}-${row.source}`, label: row.keyword, meta: row.source, value: row.views }))}
          empty="Niciun cuvânt căutat prins până acum."
        />
        <p className="bp-note">Google ascunde de cele mai multe ori cuvântul căutat, așa că lista este doar o parte din adevăr.</p>
      </FieldBlock>
      <FieldBlock title="Campanii și reclame" wide={campaigns.length > 3}>
        {campaigns.length === 0 ? (
          <p className="bp-st-none">Nicio vizită venită dintr-o campanie cu link marcat.</p>
        ) : (
          <ul className="bp-st-list">
            {campaigns.map((row) => (
              <li key={`${row.source}-${row.medium}-${row.campaign}-${row.content}-${row.term}`}>
                <div className="bp-st-list-main">
                  <strong>{row.campaign || "Fără nume"}</strong>
                  <span>{[row.source, row.medium, row.content, row.term].filter(Boolean).join(" · ")}</span>
                </div>
                <span className="bp-st-rank-value">{plural(row.visitors, "vizitator", "vizitatori")}</span>
              </li>
            ))}
          </ul>
        )}
      </FieldBlock>
    </div>
  )
}

function BehaviorView({ data }: { data: AnalyticsResponse }) {
  const scroll = data.scrollDepth || []
  const paths = data.visitorPaths || []

  return (
    <div className="bp-st-grid">
      <FieldBlock title="Cele mai văzute pagini">
        <Ranking rows={(data.topPages || []).map((row) => ({ key: row.page, label: row.page, value: row.views }))} empty="Încă nu sunt pagini văzute." />
      </FieldBlock>
      <FieldBlock title="Pagina pe care intră">
        <Ranking rows={(data.entryPages || []).map((row) => ({ key: row.page, label: row.page, value: row.sessions }))} empty="Încă nu sunt date." />
      </FieldBlock>
      <FieldBlock title="Pagina de pe care pleacă">
        <Ranking rows={(data.exitPages || []).map((row) => ({ key: row.page, label: row.page, value: row.sessions }))} empty="Încă nu sunt date." />
      </FieldBlock>
      <FieldBlock title="De pe ce pagină apasă pe contact">
        <Ranking
          rows={(data.contactClicksByPage || []).map((row) => ({ key: row.page, label: row.page, value: row.clicks }))}
          empty="Încă nimeni nu a apăsat pe contact."
        />
      </FieldBlock>
      <FieldBlock title="Cât de jos ajung pe pagină">
        <Ranking
          rows={SCROLL_STEPS.map((step) => ({
            key: String(step.threshold),
            label: step.label,
            value: scroll.find((row) => row.threshold === step.threshold)?.sessions || 0,
          }))}
          empty="Încă nu sunt date."
        />
      </FieldBlock>
      <FieldBlock title="Linkuri apăsate spre în afară">
        <Ranking
          rows={(data.outboundClicks || []).map((row) => ({
            key: `${row.destinationType}-${row.source}`,
            label: row.source,
            meta: DESTINATIONS[row.destinationType] || row.destinationType,
            value: row.clicks,
          }))}
          empty="Încă nimeni nu a apăsat pe un link care duce în afara site-ului."
        />
      </FieldBlock>
      <FieldBlock title="Drumuri prin site" aside="paginile, în ordinea în care au fost deschise" wide>
        {paths.length === 0 ? (
          <p className="bp-st-none">Încă nu sunt vizite cu mai multe pagini.</p>
        ) : (
          <ul className="bp-st-list">
            {paths.map((row) => (
              <li key={row.path || row.pages.join(">")}>
                <div className="bp-st-list-main bp-st-route">
                  {row.pages.map((page, index) => (
                    <span key={`${page}-${index}`}>
                      {index > 0 && <i aria-hidden="true">→</i>}
                      {page}
                    </span>
                  ))}
                </div>
                <span className="bp-st-rank-value">{plural(row.sessions, "vizită", "vizite")}</span>
              </li>
            ))}
          </ul>
        )}
      </FieldBlock>
    </div>
  )
}

function HealthView({ data }: { data: AnalyticsResponse }) {
  const speed = data.performance || { samples: 0, avgLcpMs: 0, avgCls: 0, avgInpMs: 0, avgLoadTimeMs: 0, pages: [] }
  const forms = data.formFunnel || []
  const errors = data.jsErrors || []
  const consent = data.consent || []
  const bots = data.botTraffic || { events: 0, pageViews: 0 }
  const consentTotal = consent.reduce((sum, row) => sum + row.count, 0)
  const accepted = consent.find((row) => row.state === "accepted")?.count || 0
  const declined = consent.find((row) => row.state === "declined")?.count || 0

  const measures: { name: string; hint: string; value: string; verdict: ReturnType<typeof verdict> }[] = [
    { name: "Apare conținutul principal", hint: "ținta: sub 2,5 secunde", value: fmtMs(speed.avgLcpMs), verdict: verdict(speed.avgLcpMs, 2500, 4000) },
    { name: "Răspunde la apăsări", hint: "ținta: sub 200 de milisecunde", value: fmtMs(speed.avgInpMs), verdict: verdict(speed.avgInpMs, 200, 500) },
    {
      name: "Pagina stă pe loc cât se încarcă",
      hint: "cât sar elementele; ținta: sub 0,1",
      value: speed.samples ? speed.avgCls.toLocaleString("ro-RO", { maximumFractionDigits: 2 }) : "—",
      verdict: speed.samples ? shiftVerdict(speed.avgCls) : null,
    },
    { name: "Se încarcă de tot", hint: "cu toate imaginile", value: fmtMs(speed.avgLoadTimeMs), verdict: null },
  ]

  return (
    <div className="bp-st-grid">
      <FieldBlock title="Viteza, măsurată la vizitatori" aside={speed.samples ? plural(speed.samples, "măsurătoare", "măsurători") : undefined}>
        {speed.samples === 0 ? (
          <p className="bp-st-none">Încă nu sunt măsurători de la vizitatori.</p>
        ) : (
          <dl className="bp-st-measures">
            {measures.map((measure) => (
              <div key={measure.name} className="bp-st-measure">
                <dt>
                  {measure.name}
                  <small>{measure.hint}</small>
                </dt>
                <dd className="bp-st-rank-value">{measure.value}</dd>
                <dd>{measure.verdict ? <Status tone={measure.verdict.tone}>{measure.verdict.word}</Status> : null}</dd>
              </div>
            ))}
          </dl>
        )}
      </FieldBlock>
      <FieldBlock title="Cele mai lente pagini" aside="până apare conținutul">
        <Ranking
          rows={[...speed.pages].sort((a, b) => b.avgLcpMs - a.avgLcpMs).map((row) => ({ key: row.page, label: row.page, value: row.avgLcpMs, display: fmtMs(row.avgLcpMs) }))}
          empty="Încă nu sunt măsurători pe pagini."
          limit={6}
        />
      </FieldBlock>
      <FieldBlock title="Formulare">
        {forms.length === 0 ? (
          <p className="bp-st-none">Încă nimeni nu a început să completeze un formular.</p>
        ) : (
          forms.map((form) => (
            <div key={form.form} className="bp-st-form">
              <h4 className="bp-h">{form.form}</h4>
              <Ranking
                rows={[
                  { key: "starts", label: "Au început să completeze", value: form.starts },
                  { key: "progress", label: "Au completat mai multe câmpuri", value: form.progress },
                  { key: "abandons", label: "Au renunțat", value: form.abandons },
                  { key: "submits", label: "Au trimis", value: form.submits },
                ]}
                empty=""
              />
            </div>
          ))
        )}
      </FieldBlock>
      <FieldBlock title="Acordul pentru statistici și roboți">
        <dl className="bp-dl">
          <dt>Au acceptat statisticile</dt>
          <dd>{consentTotal ? `${percent(accepted, consentTotal)} % (${fmtNumber(accepted)} din ${fmtNumber(consentTotal)})` : "—"}</dd>
          <dt>Au refuzat</dt>
          <dd>{fmtNumber(declined)}</dd>
          <dt>Afișări de la roboți</dt>
          <dd>{fmtNumber(bots.pageViews)}</dd>
        </dl>
        <p className="bp-note">Vizitele roboților (motoare de căutare, scanere) sunt lăsate deoparte și nu intră în cifrele de mai sus.</p>
      </FieldBlock>
      <FieldBlock title="Erori apărute la vizitatori" wide>
        {errors.length === 0 ? (
          <p className="bp-st-none">Nicio eroare în această perioadă.</p>
        ) : (
          <ul className="bp-st-list">
            {errors.map((row) => (
              <li key={`${row.message}-${row.source}`}>
                <div className="bp-st-list-main">
                  <strong className="bp-mono">{row.message}</strong>
                  <span>
                    {row.source}
                    {row.latestEvent ? ` · ultima dată ${fmtAgo(row.latestEvent)}` : ""}
                  </span>
                </div>
                <span className="bp-st-rank-value">{row.count === 1 ? "o dată" : `de ${fmtNumber(row.count)} ori`}</span>
              </li>
            ))}
          </ul>
        )}
      </FieldBlock>
    </div>
  )
}

/* ---------- The panel ---------- */

type AnalyticsPanelProps = {
  site: SiteEntry
  endpoint?: string
  /** Shows the line of code that starts the statistics on a site (for the admin only). */
  showTrackerSnippet?: boolean
  emptyTitle?: string
  emptyDescription?: string
}

export function AnalyticsPanel({
  site,
  endpoint = "/api/portal/analytics",
  showTrackerSnippet = false,
  emptyTitle = "Încă nu sunt vizite înregistrate pentru acest site.",
  emptyDescription = "Statisticile pornesc după ce site-ul este publicat și vizitatorii acceptă cookie-urile de statistică.",
}: AnalyticsPanelProps) {
  const [period, setPeriod] = useState<Period>("30d")
  const panelId = useId()
  const [view, setView] = useState<View>("summary")
  const [copied, flash] = useFlash()
  const state = useLoad(() => api<AnalyticsResponse>(`${endpoint}?site=${encodeURIComponent(site.slug)}&period=${period}`), [endpoint, site.slug, period])
  const data = state.data
  const name = site.label || site.slug

  return (
    <Sheet
      flush
      title={`Vizite pe ${name}`}
      actions={<Segmented label="Perioada" options={PERIODS} value={period} onChange={setPeriod} />}
      footer={
        data?.hasData ? (
          <p className="bp-note" style={{ margin: 0 }}>
            Săgețile compară cu cele {data.periodDays || 30} zile dinainte.
            {data.summary.latestEvent ? ` Ultima vizită înregistrată: ${fmtAgo(data.summary.latestEvent)}.` : ""}
          </p>
        ) : undefined
      }
    >
      {data === null ? (
        state.error ? (
          <div className="p-4">
            <LoadError message={state.error} onRetry={state.reload} />
          </div>
        ) : (
          <div role="status" aria-label="Se încarcă statisticile">
            <SkeletonRows rows={5} />
          </div>
        )
      ) : (
        <div aria-busy={state.loading}>
          {state.error && (
            <div className="p-4">
              <LoadError message={state.error} onRetry={state.reload} />
            </div>
          )}
          {!data.hasData ? (
            <div className="p-4">
              <Notice tone="wait" title={emptyTitle}>
                <p style={{ margin: 0 }}>{emptyDescription}</p>
                {showTrackerSnippet && (
                  <>
                    <p style={{ margin: "0.75rem 0 0" }}>Codul care pornește statisticile, de pus în pagina site-ului înainte de &lt;/head&gt;:</p>
                    <code className="bp-st-code">{trackerSnippet(site)}</code>
                    <div className="bp-actions" style={{ marginTop: "0.75rem" }}>
                      <Button
                        size="sm"
                        icon={Copy}
                        onClick={async () => flash((await copyText(trackerSnippet(site))) ? "Cod copiat." : "Nu am putut copia. Selectează codul și copiază-l de mână.")}
                      >
                        Copiază codul
                      </Button>
                      {copied && (
                        <span className="bp-note" role="status">
                          {copied}
                        </span>
                      )}
                    </div>
                  </>
                )}
              </Notice>
            </div>
          ) : (
            <>
              <div className="bp-st-tabs">
                <Tabs panelId={panelId} label="Ce arată statisticile" tabs={VIEWS} value={view} onChange={setView} />
              </div>
              <TabPanel id={panelId} value={view}>
                {view === "summary" && <SummaryView data={data} />}
                {view === "sources" && <SourcesView data={data} />}
                {view === "behavior" && <BehaviorView data={data} />}
                {view === "health" && <HealthView data={data} />}
              </TabPanel>
            </>
          )}
        </div>
      )}
    </Sheet>
  )
}

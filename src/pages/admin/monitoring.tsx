import { useCallback, useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from "react"
import { Check, ChevronDown, ChevronUp, Copy, KeyRound, Pause, Play, Plus, Radar, RefreshCw, Send, Trash2 } from "lucide-react"
import { ApiError, api } from "@/lib/api"
import { errorText } from "@/components/dashboard/format"
import {
  Button,
  ConfirmButton,
  Empty,
  Field,
  Input,
  Loaded,
  Mono,
  Notice,
  Page,
  Sheet,
  Status,
  TitleBlock,
  copyText,
  type Tone,
} from "@/components/dashboard/kit"
import { siteHasProblem, usePulse, type MonitorSiteBrief } from "@/components/dashboard/pulse"
import type { LoadState } from "@/components/dashboard/use-load"
import { SitesTabs } from "./sites-tabs"

type SiteState = MonitorSiteBrief["state"]

type Incident = {
  id: number
  kind: string
  kindLabel: string
  summary: string
  detail: string
  count: number
  lastAt: number
}

type Site = MonitorSiteBrief & {
  healthUrl: string
  summaryUrl: string | null
  hasSummary: boolean
  since: number | null
  checksCount: number | null
  incidents: Incident[]
}

type ChannelResult = "sent" | "failed" | "off"

type AlertEntry = {
  id: number
  siteName: string | null
  type: string
  subject: string
  email: ChannelResult
  telegram: ChannelResult
  at: number
}

/** A site found without being asked for: known from the client files or the visit statistics, and answering like the monitoring piece. */
type Found = { host: string; siteUrl: string; slug: string; name: string }

type Discovery = { at: number | null; looked: number; found: Found[]; due: boolean }

type Overview = {
  now: number
  sites: Site[]
  discovery: Discovery
  poller: { lastRunAt: number | null; never: boolean; stale: boolean; timedOut: boolean }
  channels: {
    email: { on: boolean; addressSet: boolean; smtpReady: boolean; to: string[] }
    telegram: { on: boolean; tokenSet: boolean; linked: boolean; chatLabel: string | null; botUsername: string | null }
  }
  secretReady: boolean
  alerts: AlertEntry[]
  defaults: { healthPath: string; summaryPath: string }
}

type NewKey = { siteName: string; slug: string; envLine: string; renewed: boolean }

type TelegramLink = { botUsername: string; code: string; expiresAt: number; openUrl: string }

/** Where on the page the answer to an action is shown: beside the thing that was pressed. */
type Area = "found" | "add" | "email" | "telegram" | `site-${number}`

type Feedback = { area: Area; tone: "ok" | "bad"; text: string }

type Busy = { id: number; what: "check" | "pause" | "key" | "remove" }

const REFRESH_MS = 60_000

const STATE_LABEL: Record<SiteState, string> = {
  ok: "funcționează",
  degraded: "are o problemă",
  down: "nu răspunde",
  unknown: "încă neverificat",
}

const STATE_TONE: Record<SiteState, Tone> = {
  ok: "ok",
  degraded: "wait",
  down: "bad",
  unknown: "neutral",
}

const STATE_SINCE: Record<SiteState, string> = {
  ok: "merge de",
  degraded: "cu probleme de",
  down: "nu răspunde de",
  unknown: "",
}

// Romanian counts: 1 minut, 2 minute, 20 de minute.
function count(n: number, one: string, many: string) {
  if (n === 1) return one
  const tail = n % 100
  return `${n} ${n >= 20 && (tail === 0 || tail >= 20) ? "de " : ""}${many}`
}

function duration(ms: number) {
  const minutes = Math.floor(Math.max(0, ms) / 60_000)
  if (minutes < 1) return "mai puțin de un minut"
  if (minutes < 60) return count(minutes, "un minut", "minute")
  const hours = Math.floor(minutes / 60)
  if (hours < 48) return count(hours, "o oră", "ore")
  return count(Math.floor(hours / 24), "o zi", "zile")
}

function ago(at: number | null, now: number) {
  if (!at) return "niciodată"
  const ms = now - at
  return ms < 60_000 ? "chiar acum" : `acum ${duration(ms)}`
}

const clock = new Intl.DateTimeFormat("ro-RO", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })

function slugify(value: string) {
  return value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
}

function hostOf(url: string) {
  try {
    return new URL(url).host
  } catch {
    return url
  }
}

/**
 * The monitoring API answers in Romanian with the exact reason, also when the
 * status is 5xx (a test message that could not leave, a missing table), so its
 * sentence is kept; everything else goes through the common wording.
 */
function monitorError(error: unknown) {
  if (
    error instanceof ApiError &&
    error.status !== 401 &&
    error.status !== 403 &&
    error.message &&
    error.message !== "Internal server error" &&
    !error.message.startsWith("Request failed")
  ) {
    return error.message
  }
  return errorText(error, "Cererea nu a reușit. Încearcă din nou.")
}

function reveal(id: string) {
  document.getElementById(id)?.scrollIntoView({ block: "start" })
}

function Code({ children }: { children: ReactNode }) {
  return <code className="bp-mon-code">{children}</code>
}

function AreaFeedback({ feedback, area, className }: { feedback: Feedback | null; area: Area; className?: string }) {
  if (!feedback || feedback.area !== area) return null
  return (
    <div className={className}>
      <Notice tone={feedback.tone}>{feedback.text}</Notice>
    </div>
  )
}

function CopyLine({ value }: { value: string }) {
  const [result, setResult] = useState<"copied" | "failed" | null>(null)
  const timer = useRef<number | undefined>(undefined)
  useEffect(() => () => window.clearTimeout(timer.current), [])

  async function copy() {
    const copied = await copyText(value)
    setResult(copied ? "copied" : "failed")
    window.clearTimeout(timer.current)
    if (copied) timer.current = window.setTimeout(() => setResult(null), 2000)
  }

  return (
    <div className="grid gap-2">
      <code className="bp-mon-key">{value}</code>
      <div className="bp-actions">
        <Button size="sm" icon={result === "copied" ? Check : Copy} onClick={() => void copy()}>
          {result === "copied" ? "Copiat" : "Copiază linia"}
        </Button>
        {result === "failed" && (
          <span className="bp-note" role="status">
            Nu am putut copia. Selectează linia și copiaz-o de mână.
          </span>
        )}
      </div>
    </div>
  )
}

/** A key is shown once, right after it is made; it stays on the page until the admin says it is put away. */
function KeySheet({ entry, onDone }: { entry: NewKey; onDone: () => void }) {
  return (
    <Sheet
      title={`Cheia pentru ${entry.siteName}`}
      footer={
        <Button variant="primary" onClick={onDone}>
          Am pus-o deoparte
        </Button>
      }
    >
      <div className="bp-mon-text">
        {entry.renewed && <Notice tone="wait">Cheia veche nu mai este bună. Site-ul apare „cu probleme” până primește cheia nouă.</Notice>}
        <p>
          Pune linia de mai jos în mediul site-ului (în cPanel, la aplicația Node, secțiunea „Environment variables”, sau în fișierul{" "}
          <Code>.env</Code> al site-ului), apoi repornește aplicația lui.
        </p>
        <CopyLine value={entry.envLine} />
        <p>
          Numele scurt al site-ului aici este <Code>{entry.slug}</Code>.
        </p>
        <p className="bp-note">
          Cheia se arată o singură dată: după ce apeși „Am pus-o deoparte” nu mai poate fi văzută nicăieri. Dacă o pierzi, apeși „Cheie
          nouă” și o înlocuiești în site. Nu o trimite pe chat sau pe e-mail.
        </p>
      </div>
    </Sheet>
  )
}

function SiteRow({
  site,
  now,
  busy,
  feedback,
  onCheck,
  onPause,
  onNewKey,
  onRemove,
}: {
  site: Site
  now: number
  busy: Busy | null
  feedback: Feedback | null
  onCheck: () => void
  onPause: () => void
  onNewKey: () => Promise<void>
  onRemove: () => Promise<void>
}) {
  const [open, setOpen] = useState(false)
  const incidentsId = useId()
  const troubled = site.state === "degraded" || site.state === "down"
  const checking = busy?.what === "check"

  const meta = [
    site.since && site.state !== "unknown" ? `${STATE_SINCE[site.state]} ${duration(now - site.since)}` : null,
    site.lastCheckAt ? `verificat ${ago(site.lastCheckAt, now)}` : null,
    site.hasSummary ? null : "fără sumar (doar merge / nu răspunde)",
  ].filter(Boolean)

  return (
    <li className="bp-row bp-mon-site">
      <div className="bp-mon-site-head">
        <div className="bp-row-main">
          <div className="bp-mon-site-name">
            <h3 className="bp-h">{site.name}</h3>
            <Status tone={STATE_TONE[site.state]}>{STATE_LABEL[site.state]}</Status>
            {site.paused && <Status>în pauză: nu anunță</Status>}
          </div>
          <span className="bp-row-meta">
            <Mono title={site.healthUrl}>{hostOf(site.healthUrl)}</Mono>
            {meta.length > 0 ? ` · ${meta.join(" · ")}` : ""}
          </span>
        </div>
        <div className="bp-actions bp-mon-site-actions">
          <Button size="sm" icon={RefreshCw} loading={checking} disabled={Boolean(busy)} onClick={onCheck}>
            {checking ? "Se verifică…" : "Verifică acum"}
          </Button>
          <Button size="sm" icon={site.paused ? Play : Pause} loading={busy?.what === "pause"} disabled={Boolean(busy)} onClick={onPause}>
            {site.paused ? "Reia" : "Pauză"}
          </Button>
          {site.hasSummary && (
            <ConfirmButton
              label="Cheie nouă"
              icon={KeyRound}
              variant="secondary"
              question="Cheia veche nu va mai fi bună: până pui cheia nouă în site, el apare „cu probleme”. Generezi alta?"
              confirmLabel="Da, generează"
              onConfirm={onNewKey}
            />
          )}
          <ConfirmButton
            label="Șterge"
            icon={Trash2}
            question="Se șterge și istoricul lui de erori. Sigur?"
            confirmLabel="Da, șterge"
            onConfirm={onRemove}
          />
        </div>
      </div>

      {troubled && (site.failingChecks.length > 0 || site.lastError) && (
        <ul className="bp-mon-faults" data-tone={site.state === "down" ? "bad" : "wait"} aria-label={`Ce nu merge la ${site.name}`}>
          {site.failingChecks.map((check, index) => {
            const label = check.label || check.name || check.id
            return (
              <li key={check.id || `${check.name || "check"}-${index}`}>
                {label && <strong>{label}</strong>}
                {label && check.detail && ": "}
                {check.detail}
              </li>
            )
          })}
          {site.lastError && !site.failingChecks.some((check) => check.detail === site.lastError) && <li>{site.lastError}</li>}
        </ul>
      )}

      <AreaFeedback feedback={feedback} area={`site-${site.id}`} className="mt-3" />

      {site.incidents.length > 0 && (
        <div className="bp-mon-more">
          <Button
            variant="ghost"
            size="sm"
            icon={open ? ChevronUp : ChevronDown}
            aria-expanded={open}
            aria-controls={incidentsId}
            onClick={() => setOpen((value) => !value)}
          >
            Erori recente ({site.incidents.length})
          </Button>
          {open && (
            <ul id={incidentsId} className="bp-mon-incidents">
              {site.incidents.map((incident) => (
                <li key={incident.id}>
                  <strong>{incident.summary}</strong>{" "}
                  <span className="bp-note">
                    {incident.kindLabel} · {incident.count === 1 ? "o dată" : `de ${count(incident.count, "o dată", "ori")}`} · ultima{" "}
                    {ago(incident.lastAt, now)}
                  </span>
                  {incident.detail && <p className="bp-mono bp-note">{incident.detail}</p>}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </li>
  )
}

/** Which channels an alert left on, and which it could not leave on. */
function channelWords(entry: AlertEntry) {
  const channels = [
    { name: "e-mail", result: entry.email },
    { name: "Telegram", result: entry.telegram },
  ]
  return {
    sent: channels.filter((channel) => channel.result === "sent").map((channel) => `${channel.name} trimis`),
    failed: channels.filter((channel) => channel.result === "failed").map((channel) => `${channel.name} netrimis`),
  }
}

export function AdminMonitoringPage() {
  const { monitorSites: pulseSites, reload: reloadPulse } = usePulse()

  const [data, setData] = useState<Overview | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<Feedback | null>(null)
  const [busy, setBusy] = useState<Busy | null>(null)
  const [busyChannel, setBusyChannel] = useState("")

  // The add form. null = "as the server proposes", so the defaults follow the loaded settings without copying them.
  const [name, setName] = useState("")
  const [siteUrl, setSiteUrl] = useState("")
  const [slug, setSlug] = useState("")
  const [slugTouched, setSlugTouched] = useState(false)
  const [withSummary, setWithSummary] = useState<boolean | null>(null)
  const [healthPath, setHealthPath] = useState<string | null>(null)
  const [summaryPath, setSummaryPath] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const nameRef = useRef<HTMLInputElement>(null)

  const [keys, setKeys] = useState<NewKey[]>([])
  const [keysShown, setKeysShown] = useState(0)
  const keysRef = useRef<HTMLDivElement>(null)

  const [link, setLink] = useState<TelegramLink | null>(null)
  const [linkNote, setLinkNote] = useState("")

  const [searching, setSearching] = useState(false)
  const searchedOnce = useRef(false)

  const load = useCallback(async () => {
    try {
      setData(await api<Overview>("/api/admin/monitor"))
      setLoadError(null)
    } catch (e) {
      setLoadError(monitorError(e))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void load()
    }, REFRESH_MS)
    return () => window.clearInterval(timer)
  }, [load])

  const state: LoadState<Overview> = { data, loading, error: loadError, reload: () => void load(), setData }

  const now = data?.now ?? 0
  const problems = data ? data.sites.filter(siteHasProblem).length : null
  const pulseProblems = pulseSites ? pulseSites.filter(siteHasProblem).length : null

  // The menu counter and the "Azi" page read the same sites; when this page sees another number of problems, they are refreshed.
  useEffect(() => {
    if (problems === null || pulseProblems === null) return
    if (problems !== pulseProblems) reloadPulse()
  }, [problems, pulseProblems, reloadPulse])

  // A key that is still on screen would be lost by closing or reloading the tab.
  const keysOpen = keys.length > 0
  useEffect(() => {
    if (!keysOpen) return
    const warn = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener("beforeunload", warn)
    return () => window.removeEventListener("beforeunload", warn)
  }, [keysOpen])

  useEffect(() => {
    if (keysShown === 0) return
    keysRef.current?.scrollIntoView({ block: "start" })
    keysRef.current?.focus({ preventScroll: true })
  }, [keysShown])

  /** Runs one action, shows its error beside what was pressed, and reloads the page's data. */
  async function act(area: Area, run: () => Promise<void>, sitesChanged = false) {
    setFeedback(null)
    try {
      await run()
    } catch (e) {
      setFeedback({ area, tone: "bad", text: monitorError(e) })
    }
    await load()
    if (sitesChanged) reloadPulse()
  }

  function showKey(entry: NewKey) {
    setKeys((list) => [...list.filter((item) => item.slug !== entry.slug), entry])
    setKeysShown((value) => value + 1)
  }

  const summaryOn = withSummary ?? data?.secretReady ?? true
  const healthValue = healthPath ?? data?.defaults.healthPath ?? "/api/health"
  const summaryValue = summaryPath ?? data?.defaults.summaryPath ?? "/api/monitor/summary"
  const formTouched = Boolean(name || siteUrl || slug) || withSummary !== null || healthPath !== null || summaryPath !== null

  function resetForm() {
    setName("")
    setSiteUrl("")
    setSlug("")
    setSlugTouched(false)
    setWithSummary(null)
    setHealthPath(null)
    setSummaryPath(null)
  }

  /** Brings the form into view: as it is, or filled in from a site that was found automatically. */
  function openAdd(found?: Found) {
    if (found) {
      resetForm()
      setName(found.name)
      setSiteUrl(found.siteUrl)
      setSlug(found.slug)
      setSlugTouched(true)
      setFeedback(null)
    }
    window.requestAnimationFrame(() => {
      reveal("adauga-site")
      nameRef.current?.focus({ preventScroll: true })
    })
  }

  async function addSite(event: FormEvent) {
    event.preventDefault()
    setSaving(true)
    setFeedback(null)
    try {
      const created = await api<{ site: Site; envLine: string | null }>("/api/admin/monitor/sites", {
        method: "POST",
        body: { name, siteUrl, slug, withSummary: summaryOn, healthPath: healthValue, summaryPath: summaryValue },
      })
      await load()
      reloadPulse()
      resetForm()
      if (created.envLine) {
        showKey({ siteName: created.site.name, slug: created.site.slug, envLine: created.envLine, renewed: false })
      } else {
        setFeedback({ area: "add", tone: "ok", text: `${created.site.name} a fost adăugat. Va fi verificat la următoarea rulare automată.` })
      }
    } catch (e) {
      setFeedback({ area: "add", tone: "bad", text: monitorError(e) })
    } finally {
      setSaving(false)
    }
  }

  /** Looks for sites that could be watched. The page does it by itself now and then; the button does it on demand. */
  const search = useCallback(async (asked: boolean) => {
    setSearching(true)
    if (asked) setFeedback(null)
    try {
      const result = await api<{ discovery: Discovery }>("/api/admin/monitor/discover", { method: "POST" })
      setData((current) => (current ? { ...current, discovery: result.discovery } : current))
    } catch (e) {
      // A search nobody asked for fails quietly; the next one is tried later.
      if (asked) setFeedback({ area: "found", tone: "bad", text: monitorError(e) })
    } finally {
      setSearching(false)
    }
  }, [])

  const searchDue = data?.discovery.due ?? false
  useEffect(() => {
    if (!searchDue || searchedOnce.current) return
    searchedOnce.current = true
    void search(false)
  }, [searchDue, search])

  async function hideFound(found: Found) {
    await act("found", async () => {
      await api("/api/admin/monitor/discover/hide", { method: "POST", body: { host: found.host } })
    })
  }

  async function checkNow(site: Site) {
    setBusy({ id: site.id, what: "check" })
    await act(
      `site-${site.id}`,
      async () => {
        await api(`/api/admin/monitor/sites/${site.id}/check`, { method: "POST" })
      },
      true
    )
    setBusy(null)
  }

  async function togglePause(site: Site) {
    setBusy({ id: site.id, what: "pause" })
    await act(
      `site-${site.id}`,
      async () => {
        await api(`/api/admin/monitor/sites/${site.id}`, { method: "PUT", body: { paused: !site.paused } })
      },
      true
    )
    setBusy(null)
  }

  async function renewKey(site: Site) {
    setBusy({ id: site.id, what: "key" })
    await act(
      `site-${site.id}`,
      async () => {
        const renewed = await api<{ envLine: string }>(`/api/admin/monitor/sites/${site.id}/key`, { method: "POST" })
        showKey({ siteName: site.name, slug: site.slug, envLine: renewed.envLine, renewed: true })
      },
      true
    )
    setBusy(null)
  }

  async function removeSite(site: Site) {
    setBusy({ id: site.id, what: "remove" })
    await act(
      `site-${site.id}`,
      async () => {
        await api(`/api/admin/monitor/sites/${site.id}`, { method: "DELETE" })
      },
      true
    )
    setBusy(null)
  }

  async function sendTest(channel: "email" | "telegram") {
    setBusyChannel(`test-${channel}`)
    await act(channel, async () => {
      await api("/api/admin/monitor/test", { method: "POST", body: { channel } })
      setFeedback({
        area: channel,
        tone: "ok",
        text: channel === "email" ? "Mesajul de probă a plecat pe e-mail." : "Mesajul de probă a plecat pe Telegram.",
      })
    })
    setBusyChannel("")
  }

  async function startLink() {
    setBusyChannel("link")
    setLinkNote("")
    await act("telegram", async () => {
      setLink(await api<TelegramLink>("/api/admin/monitor/telegram/link", { method: "POST" }))
    })
    setBusyChannel("")
  }

  async function verifyLink() {
    setBusyChannel("verify")
    setLinkNote("")
    await act("telegram", async () => {
      const result = await api<{ linked: boolean; chatLabel?: string; message?: string }>("/api/admin/monitor/telegram/verify", {
        method: "POST",
      })
      if (result.linked) {
        setLink(null)
        setFeedback({
          area: "telegram",
          tone: "ok",
          text: `Telegram este legat (${result.chatLabel}). Botul a trimis acolo un mesaj de confirmare.`,
        })
      } else {
        setLinkNote(result.message || "Mesajul cu codul nu a ajuns încă la bot.")
      }
    })
    setBusyChannel("")
  }

  async function unlink() {
    setBusyChannel("unlink")
    await act("telegram", async () => {
      await api("/api/admin/monitor/telegram", { method: "DELETE" })
      setLink(null)
    })
    setBusyChannel("")
  }

  const email = data?.channels.email
  const telegram = data?.channels.telegram
  const anyChannel = Boolean(email?.on || telegram?.on)
  const channelBusy = busyChannel !== ""

  return (
    <Page>
      <TitleBlock
        code="A-05"
        title="Site-uri"
        subtitle="Site-urile clienților sunt întrebate la cinci minute dacă merg. Ce se strică apare aici și pleacă pe e-mail și pe Telegram."
        cells={[
          { label: "Urmărite", value: data ? data.sites.length : "—" },
          { label: "Cu probleme", value: problems === null ? "—" : problems, tone: problems ? "bad" : undefined },
          {
            label: "Verificare automată",
            value: data ? ago(data.poller.lastRunAt, now) : "—",
            tone: data?.poller.stale ? "wait" : undefined,
          },
        ]}
        actions={
          <Button variant="primary" icon={Plus} onClick={() => openAdd()} disabled={!data}>
            Adaugă un site
          </Button>
        }
      />
      <SitesTabs />

      {data && data.poller.never && (
        <Notice tone="wait" title="Verificarea automată nu a rulat încă.">
          Până pui linia de cron în cPanel (este în <Code>docs/monitoring.md</Code>), site-urile sunt verificate doar când apeși „Verifică
          acum” și nimeni nu este anunțat singur.
        </Notice>
      )}
      {data && !data.poller.never && data.poller.stale && (
        <Notice tone="wait" title={`Verificarea automată nu a mai rulat de ${duration(now - (data.poller.lastRunAt ?? now))}.`}>
          Ultima a fost pe {clock.format(new Date(data.poller.lastRunAt ?? now))}. Cât timp nu rulează, nimeni nu este anunțat de nimic,
          nici măcar că verificarea s-a oprit. Uită-te la linia de cron din cPanel.
        </Notice>
      )}
      {data && !anyChannel && data.sites.length > 0 && (
        <Notice
          tone="wait"
          action={
            <Button size="sm" onClick={() => reveal("alerte")}>
              Vezi canalele
            </Button>
          }
        >
          Niciun canal de alertă nu este pornit: problemele apar doar pe această pagină. Pornește e-mailul sau Telegramul, mai jos.
        </Notice>
      )}

      {keys.length > 0 && (
        <div ref={keysRef} tabIndex={-1} role="region" className="bp-stack bp-mon-anchor" aria-label="Chei de pus în site-uri">
          {keys.map((entry) => (
            <KeySheet key={entry.slug} entry={entry} onDone={() => setKeys((list) => list.filter((item) => item.slug !== entry.slug))} />
          ))}
        </div>
      )}

      <Sheet
        title="Site-uri urmărite"
        count={data ? data.sites.length : undefined}
        flush
        footer={
          data && !data.poller.never && !data.poller.stale && data.poller.timedOut ? (
            <p className="bp-note">Ultima verificare automată nu a apucat să întrebe toate site-urile.</p>
          ) : undefined
        }
      >
        <Loaded state={state} rows={3}>
          {(overview) =>
            overview.sites.length === 0 ? (
              <Empty
                title="Niciun site urmărit încă"
                action={
                  <Button size="sm" variant="primary" icon={Plus} onClick={() => openAdd()}>
                    Adaugă primul site
                  </Button>
                }
              >
                Îi dai un nume și adresa, iar pagina îți arată cheia pe care o pui în site. De atunci este întrebat la cinci minute dacă
                merge.
              </Empty>
            ) : (
              <ul className="bp-rows">
                {overview.sites.map((site) => (
                  <SiteRow
                    key={site.id}
                    site={site}
                    now={overview.now}
                    busy={busy?.id === site.id ? busy : null}
                    feedback={feedback}
                    onCheck={() => void checkNow(site)}
                    onPause={() => void togglePause(site)}
                    onNewKey={() => renewKey(site)}
                    onRemove={() => removeSite(site)}
                  />
                ))}
              </ul>
            )
          }
        </Loaded>
      </Sheet>

      {data && (
        <>
          <Sheet
            title="Găsite automat"
            count={data.discovery.found.length}
            flush
            actions={
              <Button size="sm" icon={Radar} loading={searching} onClick={() => void search(true)}>
                {searching ? "Se caută…" : "Caută acum"}
              </Button>
            }
            footer={
              <p className="bp-note">
                Site-urile din fișele clienților și cele care trimit statistici de vizite sunt întrebate din când în când dacă au piesa de
                monitorizare. {data.discovery.at ? `Ultima căutare: ${ago(data.discovery.at, now)}.` : "Încă nu s-a căutat."}
              </p>
            }
          >
            <AreaFeedback feedback={feedback} area="found" className="border-b border-[var(--bp-rule-2)] p-4" />
            {data.discovery.found.length === 0 ? (
              <Empty title="Niciun site nou de adăugat">
                Când un site care are piesa de monitorizare apare în fișa unui client sau trimite statistici de vizite, îl găsești aici,
                gata de adăugat.
              </Empty>
            ) : (
              <ul className="bp-rows">
                {data.discovery.found.map((found) => (
                  <li key={found.host} className="bp-row bp-row--stack">
                    <div className="bp-row-main">
                      <span className="bp-row-title">{found.name}</span>
                      <span className="bp-row-meta">
                        <Mono>{hostOf(found.siteUrl)}</Mono> · nume scurt <Mono>{found.slug}</Mono>
                      </span>
                    </div>
                    <span className="bp-actions">
                      <Button size="sm" variant="primary" icon={Plus} onClick={() => openAdd(found)}>
                        Adaugă
                      </Button>
                      <Button size="sm" onClick={() => void hideFound(found)}>
                        Ascunde
                      </Button>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Sheet>

          <Sheet title="Adaugă un site" id="adauga-site" className="bp-mon-anchor">
            <form onSubmit={addSite} className="bp-form max-w-3xl">
              <AreaFeedback feedback={feedback} area="add" />
              <div className="bp-form-row">
                <Field label="Nume">
                  {(control) => (
                    <Input
                      {...control}
                      ref={nameRef}
                      value={name}
                      onChange={(event) => {
                        setName(event.target.value)
                        if (!slugTouched) setSlug(slugify(event.target.value))
                      }}
                      placeholder="Calul Alb"
                      maxLength={80}
                      required
                    />
                  )}
                </Field>
                <Field label="Adresa site-ului">
                  {(control) => (
                    <Input
                      {...control}
                      className="bp-mono"
                      value={siteUrl}
                      onChange={(event) => setSiteUrl(event.target.value)}
                      placeholder="https://exemplu.ro"
                      inputMode="url"
                      autoCapitalize="none"
                      spellCheck={false}
                      required
                    />
                  )}
                </Field>
              </div>
              <div className="bp-form-row">
                <Field
                  label="Nume scurt"
                  optional
                  hint="Litere mici, cifre și cratimă. De preferat numele pe care și-l dă site-ul în piesa de monitorizare."
                >
                  {(control) => (
                    <Input
                      {...control}
                      className="bp-mono"
                      value={slug}
                      onChange={(event) => {
                        setSlug(event.target.value.toLowerCase())
                        setSlugTouched(true)
                      }}
                      placeholder="calul-alb"
                      maxLength={40}
                      autoCapitalize="none"
                      spellCheck={false}
                    />
                  )}
                </Field>
                <Field label="Calea de sănătate" hint="Adresa la care site-ul răspunde că merge. De obicei rămâne așa.">
                  {(control) => (
                    <Input
                      {...control}
                      className="bp-mono"
                      value={healthValue}
                      onChange={(event) => setHealthPath(event.target.value)}
                      autoCapitalize="none"
                      spellCheck={false}
                      required
                    />
                  )}
                </Field>
              </div>
              <label className="bp-check">
                <input type="checkbox" checked={summaryOn} onChange={(event) => setWithSummary(event.target.checked)} />
                <span>
                  Site-ul are sumarul cu erori (piesa comună de monitorizare).
                  <span className="bp-note block">Fără el, site-ul este urmărit doar ca „merge / nu răspunde” și nu primește cheie.</span>
                </span>
              </label>
              {summaryOn && (
                <div className="bp-form-row">
                  <Field label="Calea sumarului">
                    {(control) => (
                      <Input
                        {...control}
                        className="bp-mono"
                        value={summaryValue}
                        onChange={(event) => setSummaryPath(event.target.value)}
                        autoCapitalize="none"
                        spellCheck={false}
                        required
                      />
                    )}
                  </Field>
                </div>
              )}
              {summaryOn && !data.secretReady && (
                <Notice tone="wait">
                  Lipsește <Code>MONITOR_SECRET</Code> din <Code>backend/.env</Code>, așa că nu se pot păstra chei. Completează-l sau adaugă
                  site-ul fără sumar.
                </Notice>
              )}
              <div className="bp-actions">
                <Button type="submit" variant="primary" icon={Plus} loading={saving}>
                  {saving ? "Se adaugă…" : "Adaugă site-ul"}
                </Button>
                {formTouched && !saving && (
                  <Button variant="ghost" onClick={resetForm}>
                    Golește formularul
                  </Button>
                )}
              </div>
            </form>
          </Sheet>

          <div id="alerte" className="bp-cols bp-cols--2 bp-mon-anchor">
            <Sheet
              title="Alerte pe e-mail"
              actions={<Status tone={email?.on ? "ok" : "neutral"}>{email?.on ? "pornit" : "oprit"}</Status>}
            >
              <div className="bp-mon-text">
                <AreaFeedback feedback={feedback} area="email" />
                {email?.on ? (
                  <>
                    <p>
                      Alertele merg la <Mono>{email.to.join(", ")}</Mono>.
                    </p>
                    <div className="bp-actions">
                      <Button size="sm" icon={Send} loading={busyChannel === "test-email"} disabled={channelBusy} onClick={() => void sendTest("email")}>
                        {busyChannel === "test-email" ? "Se trimite…" : "Trimite un mesaj de probă"}
                      </Button>
                    </div>
                  </>
                ) : email?.addressSet ? (
                  <p>
                    Adresa de alertă este completată, dar trimiterea de e-mailuri (SMTP) nu este configurată în <Code>backend/.env</Code>.
                  </p>
                ) : (
                  <p>
                    Ca să primești alertele pe e-mail, completează <Code>MONITOR_ALERT_EMAIL</Code> în <Code>backend/.env</Code> și repornește
                    aplicația.
                  </p>
                )}
              </div>
            </Sheet>

            <Sheet
              title="Alerte pe Telegram"
              actions={
                <Status tone={telegram?.on ? "ok" : telegram?.tokenSet ? "wait" : "neutral"}>
                  {telegram?.on ? "legat" : telegram?.tokenSet ? "nelegat" : "oprit"}
                </Status>
              }
            >
              <div className="bp-mon-text">
                <AreaFeedback feedback={feedback} area="telegram" />
                {!telegram?.tokenSet ? (
                  <>
                    <p>Opțional și gratuit. Ca să-l pornești:</p>
                    <ol className="bp-mon-steps">
                      <li>
                        În Telegram, deschide <strong>@BotFather</strong> și trimite-i <Code>/newbot</Code>.
                      </li>
                      <li>Alege un nume și un nume de utilizator care se termină în „bot”.</li>
                      <li>
                        Pune tokenul primit în <Code>backend/.env</Code>, pe linia <Code>TELEGRAM_BOT_TOKEN=</Code>, și repornește aplicația.
                      </li>
                    </ol>
                    <p className="bp-note">Tokenul stă doar în fișierul .env: nu se scrie în chat și nici în cod.</p>
                  </>
                ) : telegram.linked ? (
                  <>
                    <p>
                      Alertele ajung în chatul {telegram.chatLabel}
                      {telegram.botUsername ? `, prin @${telegram.botUsername}` : ""}.
                    </p>
                    <div className="bp-actions">
                      <Button
                        size="sm"
                        icon={Send}
                        loading={busyChannel === "test-telegram"}
                        disabled={channelBusy}
                        onClick={() => void sendTest("telegram")}
                      >
                        {busyChannel === "test-telegram" ? "Se trimite…" : "Trimite un mesaj de probă"}
                      </Button>
                      <ConfirmButton
                        label="Dezleagă"
                        variant="secondary"
                        question="Alertele nu vor mai ajunge pe Telegram. Sigur?"
                        confirmLabel="Da, dezleagă"
                        onConfirm={unlink}
                      />
                    </div>
                  </>
                ) : link ? (
                  <>
                    <ol className="bp-mon-steps">
                      <li>
                        Deschide botul{" "}
                        <a href={link.openUrl} target="_blank" rel="noopener noreferrer" className="bp-link">
                          @{link.botUsername}
                        </a>{" "}
                        în Telegram.
                      </li>
                      <li>
                        Apasă „Start” sau trimite-i codul <Code>{link.code}</Code>
                      </li>
                      <li>Întoarce-te aici și apasă „Verifică”.</li>
                    </ol>
                    <p className="bp-note">
                      Codul este valabil 10 minute, până pe <Mono>{clock.format(new Date(link.expiresAt))}</Mono>.
                    </p>
                    {linkNote && <Notice tone="wait">{linkNote}</Notice>}
                    <div className="bp-actions">
                      <Button size="sm" variant="primary" loading={busyChannel === "verify"} disabled={channelBusy} onClick={() => void verifyLink()}>
                        {busyChannel === "verify" ? "Se verifică…" : "Verifică"}
                      </Button>
                      <Button size="sm" onClick={() => setLink(null)}>
                        Renunță
                      </Button>
                    </div>
                  </>
                ) : (
                  <>
                    <p>Botul este configurat. Leagă-l de contul tău de Telegram, ca să știe cui să scrie.</p>
                    <div className="bp-actions">
                      <Button size="sm" loading={busyChannel === "link"} disabled={channelBusy} onClick={() => void startLink()}>
                        {busyChannel === "link" ? "Se pregătește…" : "Leagă Telegram"}
                      </Button>
                    </div>
                  </>
                )}
              </div>
            </Sheet>
          </div>

          <Sheet title="Ultimele alerte trimise" count={data.alerts.length} flush>
            {data.alerts.length === 0 ? (
              <Empty title="Nicio alertă trimisă încă">
                Când un site se strică sau își revine, mesajul trimis apare aici, cu ora și canalul pe care a plecat.
              </Empty>
            ) : (
              <ul className="bp-rows">
                {data.alerts.map((entry) => {
                  const { sent, failed } = channelWords(entry)
                  return (
                    <li key={entry.id} className="bp-row bp-row--stack">
                      <div className="bp-row-main">
                        <span className="block">{entry.subject}</span>
                        <span className="bp-row-meta bp-mon-sent">
                          {sent.length > 0 ? <span>{sent.join(", ")}</span> : failed.length > 0 ? null : <span>niciun canal pornit</span>}
                          {failed.map((word) => (
                            <Status key={word} tone="bad">
                              {word}
                            </Status>
                          ))}
                        </span>
                      </div>
                      <Mono className="bp-note shrink-0">{clock.format(new Date(entry.at))}</Mono>
                    </li>
                  )
                })}
              </ul>
            )}
          </Sheet>
        </>
      )}
    </Page>
  )
}

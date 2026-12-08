import { useId, useEffect, useRef, useState, type CSSProperties, type FormEvent } from "react"
import { Link, useParams, useSearchParams } from "react-router-dom"
import { ArrowDown, ArrowUp, Copy, Download, ExternalLink, Mail, Plus, Send } from "lucide-react"
import siteTrackerConfig from "@config/site-tracker.json"
import { api } from "@/lib/api"
import { contractPdfName, downloadFile } from "@/components/dashboard/download"
import { clientLabel, errorText, fmtAgo, fmtDate, fmtDateShort, fmtMoney } from "@/components/dashboard/format"
import {
  Button,
  ConfirmButton,
  DataTable,
  Empty,
  Field,
  Input,
  LinkButton,
  Loaded,
  LoadError,
  Mono,
  Notice,
  Page,
  Select,
  Sheet,
  SkeletonRows,
  StageLine,
  Status,
  TabPanel,
  Tabs,
  TitleBlock,
  copyText,
  useFlash,
  withCurrentStage,
  type Column,
  type Tone,
} from "@/components/dashboard/kit"
import { usePulse } from "@/components/dashboard/pulse"
import { useLoad, type LoadState } from "@/components/dashboard/use-load"
import { MessageItem, type Message } from "./message-item"

type Client = { id: number; email: string; name: string | null; created_at: string; last_login: string | null; site_slugs: (string | null)[] | null }
type Pkg = { id: number; name_ro: string; price: number; period: string | null }
type ClientPkg = { id: number; status: string; package_id: number; name_ro: string; price: number; period: string | null; created_at: string }
type Template = { id: number; title: string }
type Milestone = { id: number; title: string; description: string | null; status: string; sort_order: number; completed_at: string | null; created_at: string }
type ExternalSite = { id: number; site_slug: string; site_url: string; site_label: string | null }
type Contract = {
  id: number
  contract_number: string | null
  created_at: string
  template_title: string
  package_name_ro: string | null
  signed_at: string | null
  status: "pending" | "signed" | "disabled"
}

const TAB_IDS = ["rezumat", "site-uri", "contracte", "etape", "mesaje"] as const
type TabId = (typeof TAB_IDS)[number]

const previewSites = (siteTrackerConfig as { sites?: { slug: string; name?: string }[] }).sites ?? []
const previewNames = new Map(previewSites.map((site) => [site.slug, site.name || site.slug]))

function previewUrl(slug: string) {
  const base = import.meta.env.BASE_URL ?? "/"
  return `${base.replace(/\/$/, "")}/client-sites/${slug}/index.html`
}

/** Only real web addresses become links; anything else stays plain text. */
function isWebAddress(url: string) {
  return /^https?:\/\//i.test(url)
}

const LOCAL_ERRORS: Record<string, string> = {
  "External site not found": "Site-ul nu mai este în listă.",
  "Package already assigned to this client": "Clientul are deja acest pachet.",
  "Contract not found or not signed": "Contractul nu este semnat încă, deci nu are PDF.",
}

function sayError(error: unknown, fallback?: string) {
  if (error instanceof Error && LOCAL_ERRORS[error.message]) return LOCAL_ERRORS[error.message]
  return errorText(error, fallback)
}

function packageStatus(status: string): { tone: Tone; label: string } {
  if (status === "active") return { tone: "ok", label: "activ" }
  if (status === "pending_signature") return { tone: "wait", label: "așteaptă semnătura" }
  if (status === "cancelled") return { tone: "neutral", label: "anulat" }
  return { tone: "neutral", label: status.replace(/_/g, " ") }
}

function contractStatus(status: Contract["status"]): { tone: Tone; label: string } {
  if (status === "signed") return { tone: "ok", label: "semnat" }
  if (status === "disabled") return { tone: "neutral", label: "retras" }
  return { tone: "wait", label: "așteaptă semnătura" }
}

function priceText(price: number, period: string | null) {
  const words: Record<string, string> = { month: "pe lună", day: "pe zi", year: "pe an" }
  return period ? `${fmtMoney(price)} ${words[period] || `pe ${period}`}` : fmtMoney(price)
}

/** Slugs linked as Blueprint previews: everything on the client that is not a site with its own address. */
function previewSlugsOf(client: Client, external: ExternalSite[]) {
  const externalSlugs = new Set(external.map((site) => site.site_slug))
  return (client.site_slugs || []).filter((slug): slug is string => Boolean(slug) && !externalSlugs.has(slug as string))
}

/* ====================================================================== */

export function AdminClientDetailPage() {
  const { id } = useParams<{ id: string }>()
  const panelId = useId()
  const clientId = Number.parseInt(id || "", 10)
  const pulse = usePulse()
  const [params, setParams] = useSearchParams()
  const requested = params.get("tab")
  const tab: TabId = (TAB_IDS as readonly string[]).includes(requested || "") ? (requested as TabId) : "rezumat"

  const client = useLoad(() => api<{ client: Client }>(`/api/clients/${clientId}`).then((result) => result.client), [clientId])
  const stages = useLoad(() => api<{ milestones: Milestone[] }>(`/api/clients/${clientId}/milestones`).then((result) => result.milestones || []), [clientId])
  const externalSites = useLoad(() => api<{ sites: ExternalSite[] }>(`/api/clients/${clientId}/site-urls`).then((result) => result.sites || []), [clientId])
  const clientPackages = useLoad(() => api<{ packages: ClientPkg[] }>(`/api/clients/${clientId}/packages`).then((result) => result.packages || []), [clientId])
  const contracts = useLoad(() => api<{ contracts: Contract[] }>(`/api/contracts?clientId=${clientId}`).then((result) => result.contracts || []), [clientId])
  const messages = useLoad(
    () => api<{ feedback: Message[] }>("/api/clients/feedback").then((result) => (result.feedback || []).filter((message) => message.client_id === clientId)),
    [clientId]
  )

  function setTab(next: TabId) {
    const search = new URLSearchParams()
    if (next !== "rezumat") search.set("tab", next)
    setParams(search, { replace: true })
  }

  const tabHref = (next: TabId, extra = "") => `/admin/clients/${clientId}?tab=${next}${extra}`

  if (client.data === null) {
    return (
      <Page>
        <TitleBlock code="A-02" title="Client" back={{ to: "/admin/clients", label: "Clienți" }} />
        {client.error ? (
          <LoadError message={client.error} onRetry={client.reload} />
        ) : (
          <Sheet flush>
            <div role="status" aria-label="Se încarcă">
              <SkeletonRows rows={5} />
            </div>
          </Sheet>
        )}
      </Page>
    )
  }

  const person = client.data
  const stageList = stages.data || []
  const stagesDone = stageList.filter((stage) => stage.status === "completed").length
  const pendingContracts = (contracts.data || []).filter((contract) => contract.status === "pending").length
  const newMessages = (messages.data || []).filter((message) => message.status === "new").length
  const siteCount = (person.site_slugs || []).filter(Boolean).length

  return (
    <Page>
      <TitleBlock
        code="A-02"
        back={{ to: "/admin/clients", label: "Clienți" }}
        title={clientLabel(person)}
        subtitle={person.name ? person.email : undefined}
        cells={[
          { label: "Client din", value: fmtDateShort(person.created_at) },
          { label: "Ultima intrare", value: person.last_login ? fmtAgo(person.last_login) : "niciodată" },
          { label: "Etape", value: stages.data ? (stageList.length > 0 ? `${stagesDone} din ${stageList.length}` : "fără") : "—" },
        ]}
        actions={
          <>
            <LinkButton to={`/admin/activity?client=${clientId}`} variant="ghost">
              Jurnalul clientului
            </LinkButton>
            <LinkButton href={`mailto:${person.email}`} icon={Mail}>
              Scrie-i un e-mail
            </LinkButton>
          </>
        }
      />

      <Tabs<TabId>
        panelId={panelId}
        label="Secțiunile clientului"
        value={tab}
        onChange={setTab}
        tabs={[
          { id: "rezumat", label: "Rezumat" },
          { id: "site-uri", label: "Site-uri", count: siteCount },
          { id: "contracte", label: "Pachete și contracte", count: pendingContracts, hot: true },
          { id: "etape", label: "Etape" },
          { id: "mesaje", label: "Mesaje", count: newMessages, hot: true },
        ]}
      />

      <TabPanel id={panelId} value={tab} className="min-w-0">
        {tab === "rezumat" && (
          <SummaryTab
            client={person}
            stages={stages}
            externalSites={externalSites}
            clientPackages={clientPackages}
            contracts={contracts}
            messages={messages}
            tabHref={tabHref}
          />
        )}

        {tab === "site-uri" && (
          <SitesTab
            clientId={clientId}
            client={person}
            externalSites={externalSites}
            onChanged={() => {
              client.reload()
              externalSites.reload()
            }}
          />
        )}

        {tab === "contracte" && (
          <PackagesTab
            clientId={clientId}
            clientPackages={clientPackages}
            contracts={contracts}
            onChanged={() => {
              clientPackages.reload()
              contracts.reload()
              pulse.reload()
            }}
          />
        )}

        {tab === "etape" && (
          <StagesTab
            clientId={clientId}
            stages={stages}
            onChanged={() => {
              stages.reload()
              pulse.reload()
            }}
          />
        )}

        {tab === "mesaje" && (
          <MessagesTab
            messages={messages}
            onChanged={() => {
              messages.reload()
              pulse.reload()
            }}
          />
        )}
      </TabPanel>
    </Page>
  )
}

/* ====================================================================== */
/* Rezumat                                                                 */

type Todo = { key: string; tone: Tone; kind: string; title: string; meta: string; action: string; to: string }

function SummaryTab({
  client,
  stages,
  externalSites,
  clientPackages,
  contracts,
  messages,
  tabHref,
}: {
  client: Client
  stages: LoadState<Milestone[]>
  externalSites: LoadState<ExternalSite[]>
  clientPackages: LoadState<ClientPkg[]>
  contracts: LoadState<Contract[]>
  messages: LoadState<Message[]>
  tabHref: (tab: TabId, extra?: string) => string
}) {
  const loads = [stages, externalSites, clientPackages, contracts, messages]
  const ready = loads.every((load) => load.data !== null)
  const failed = loads.find((load) => load.data === null && load.error)

  const stageList = stages.data || []
  const external = externalSites.data || []
  const packages = clientPackages.data || []
  const contractList = contracts.data || []
  const messageList = messages.data || []

  const done = stageList.filter((stage) => stage.status === "completed").length
  const current = withCurrentStage(stageList).find((stage) => stage.status === "in_progress")
  const sites = [
    ...previewSlugsOf(client, external).map((slug) => ({
      key: `p-${slug}`,
      name: previewNames.get(slug) || slug,
      meta: previewNames.has(slug) ? "previzualizare Blueprint" : slug,
      url: previewNames.has(slug) ? previewUrl(slug) : null,
    })),
    ...external.map((site) => ({
      key: `e-${site.id}`,
      name: site.site_label || site.site_url,
      meta: site.site_url,
      url: isWebAddress(site.site_url) ? site.site_url : null,
    })),
  ]
  const livePackages = packages.filter((pkg) => pkg.status !== "cancelled")
  const pendingContracts = contractList.filter((contract) => contract.status === "pending")

  const todos: Todo[] = []
  for (const contract of pendingContracts) {
    todos.push({
      key: `contract-${contract.id}`,
      tone: "wait",
      kind: "Contract",
      title: `Contractul ${contract.contract_number || ""} nu e semnat încă`.replace("  ", " "),
      meta: [contract.package_name_ro || contract.template_title, `trimis ${fmtAgo(contract.created_at)}`].filter(Boolean).join(" · "),
      action: "Vezi contractul",
      to: tabHref("contracte"),
    })
  }
  for (const message of messageList.filter((item) => item.status === "new")) {
    todos.push({
      key: `mesaj-${message.id}`,
      tone: "info",
      kind: "Mesaj",
      title: message.subject || "Mesaj fără subiect",
      meta: `primit ${fmtAgo(message.created_at)}`,
      action: "Răspunde",
      to: tabHref("mesaje", `&mesaj=${message.id}`),
    })
  }
  for (const pkg of packages.filter((item) => item.status === "pending_signature")) {
    if (pendingContracts.some((contract) => contract.package_name_ro === pkg.name_ro)) continue
    todos.push({
      key: `pachet-${pkg.id}`,
      tone: "wait",
      kind: "Pachet",
      title: `Pachetul „${pkg.name_ro}” nu are contract`,
      meta: "Devine activ după ce clientul semnează contractul.",
      action: "Trimite contractul",
      to: tabHref("contracte"),
    })
  }
  if (ready && stageList.length === 0) {
    todos.push({
      key: "etape",
      tone: "neutral",
      kind: "De pregătit",
      title: "Proiectul nu are încă etape",
      meta: "Clientul le vede în contul lui, ca să știe unde a ajuns lucrul.",
      action: "Adaugă etape",
      to: tabHref("etape"),
    })
  }
  if (ready && sites.length === 0) {
    todos.push({
      key: "site",
      tone: "neutral",
      kind: "De pregătit",
      title: "Niciun site legat de acest client",
      meta: "Fără un site legat, clientul nu vede previzualizarea și nici vizitele.",
      action: "Leagă un site",
      to: tabHref("site-uri"),
    })
  }

  if (failed) {
    return <LoadError message={failed.error || "Nu am putut încărca datele. Încearcă din nou."} onRetry={() => loads.forEach((load) => load.reload())} />
  }

  return (
    <div className="bp-cols bp-cols--main-side">
      <div className="bp-stack">
        <Sheet title="Ce așteaptă" count={ready ? todos.length : undefined} flush>
          {!ready ? (
            <SkeletonRows rows={3} />
          ) : todos.length === 0 ? (
            <Empty title="Nimic de rezolvat">Contractele trimise sunt semnate, mesajele au răspuns, iar proiectul are etape și un site legat.</Empty>
          ) : (
            <ul className="bp-rows">
              {todos.map((todo) => (
                <li key={todo.key} className="bp-row bp-row--stack">
                  <Status tone={todo.tone} className="min-[600px]:w-[6.5rem]">
                    {todo.kind}
                  </Status>
                  <div className="bp-row-main">
                    <span className="bp-row-title">{todo.title}</span>
                    <span className="bp-row-meta">{todo.meta}</span>
                  </div>
                  <LinkButton to={todo.to} size="sm">
                    {todo.action}
                  </LinkButton>
                </li>
              ))}
            </ul>
          )}
        </Sheet>

        <Sheet
          title="Proiect"
          count={stages.data && stageList.length > 0 ? `${done} din ${stageList.length}` : undefined}
          flush
          actions={
            stageList.length > 0 ? (
              <LinkButton to={tabHref("etape")} variant="ghost" size="sm">
                Schimbă etapele
              </LinkButton>
            ) : undefined
          }
        >
          {!stages.data ? (
            <SkeletonRows rows={2} />
          ) : stageList.length === 0 ? (
            <Empty
              title="Proiectul nu are etape"
              action={
                <LinkButton to={tabHref("etape")} size="sm">
                  Adaugă etape
                </LinkButton>
              }
            >
              Etapele îi arată clientului, în contul lui, ce s-a terminat, ce e în lucru și ce urmează.
            </Empty>
          ) : (
            <div className="bp-adm-block">
              <StageLine stages={stageList} variant="full" label={`Etapele proiectului ${clientLabel(client)}`} />
              <p className="mt-4">{current ? <>Acum: <strong>{current.title}</strong></> : "Toate etapele sunt încheiate."}</p>
            </div>
          )}
        </Sheet>
      </div>

      <div className="bp-stack">
        <Sheet
          title="Site-uri"
          count={ready ? sites.length : undefined}
          flush
          actions={
            <LinkButton to={tabHref("site-uri")} variant="ghost" size="sm">
              Schimbă
            </LinkButton>
          }
        >
          {!externalSites.data ? (
            <SkeletonRows rows={2} />
          ) : sites.length === 0 ? (
            <Empty title="Niciun site legat">Leagă o previzualizare făcută de Blueprint sau adresa unui site deja publicat.</Empty>
          ) : (
            <ul className="bp-rows">
              {sites.map((site) => (
                <li key={site.key} className="bp-row">
                  <div className="bp-row-main">
                    <span className="bp-row-title">{site.name}</span>
                    <span className="bp-row-meta">{site.meta}</span>
                  </div>
                  {site.url && (
                    <LinkButton href={site.url} external size="sm" icon={ExternalLink} aria-label={`Deschide ${site.name}`}>
                      Deschide
                    </LinkButton>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Sheet>

        <Sheet
          title="Pachete"
          count={clientPackages.data ? livePackages.length : undefined}
          flush
          actions={
            <LinkButton to={tabHref("contracte")} variant="ghost" size="sm">
              Schimbă
            </LinkButton>
          }
        >
          {!clientPackages.data ? (
            <SkeletonRows rows={2} />
          ) : livePackages.length === 0 ? (
            <Empty title="Niciun pachet">Adaugă-i clientului un pachet, apoi trimite-i contractul de semnat.</Empty>
          ) : (
            <ul className="bp-rows">
              {livePackages.map((pkg) => {
                const status = packageStatus(pkg.status)
                return (
                  <li key={pkg.id} className="bp-row">
                    <div className="bp-row-main">
                      <span className="bp-row-title">{pkg.name_ro}</span>
                      <span className="bp-row-meta">{priceText(pkg.price, pkg.period)}</span>
                    </div>
                    <Status tone={status.tone}>{status.label}</Status>
                  </li>
                )
              })}
            </ul>
          )}
        </Sheet>
      </div>
    </div>
  )
}

/* ====================================================================== */
/* Site-uri                                                                */

function SitesTab({
  clientId,
  client,
  externalSites,
  onChanged,
}: {
  clientId: number
  client: Client
  externalSites: LoadState<ExternalSite[]>
  onChanged: () => void
}) {
  // null = nothing touched yet: the checkboxes show what is saved.
  const [draft, setDraft] = useState<string[] | null>(null)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [saved, flashSaved] = useFlash()

  const [url, setUrl] = useState("")
  const [label, setLabel] = useState("")
  const [slug, setSlug] = useState("")
  const [urlError, setUrlError] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)
  const [listError, setListError] = useState<string | null>(null)

  const external = externalSites.data || []
  const savedSlugs = previewSlugsOf(client, external)
  const selected = draft ?? savedSlugs
  const dirty = draft !== null && (draft.length !== savedSlugs.length || draft.some((item) => !savedSlugs.includes(item)))
  const options = [
    ...previewSites.map((site) => ({ slug: site.slug, name: site.name || site.slug })),
    // Linked earlier but no longer among the previews: still shown, so it can be unlinked.
    ...savedSlugs.filter((item) => !previewNames.has(item)).map((item) => ({ slug: item, name: item })),
  ]

  function toggle(item: string) {
    setDraft(selected.includes(item) ? selected.filter((other) => other !== item) : [...selected, item])
  }

  async function save() {
    setSaving(true)
    setSaveError(null)
    try {
      await api(`/api/clients/${clientId}/sites`, { method: "PUT", body: { siteSlugs: selected } })
      flashSaved("Site-urile au fost salvate.")
      onChanged()
    } catch (err) {
      setSaveError(sayError(err))
    } finally {
      setSaving(false)
    }
  }

  async function addSite(event: FormEvent) {
    event.preventDefault()
    let address = url.trim()
    if (!address) {
      setUrlError("Scrie adresa site-ului.")
      return
    }
    if (!isWebAddress(address)) address = `https://${address}`
    try {
      if (!new URL(address).hostname.includes(".")) throw new Error("incomplete")
    } catch {
      setUrlError("Adresa nu pare corectă. Exemplu: https://florariaana.ro")
      return
    }
    setAdding(true)
    setUrlError(null)
    setListError(null)
    try {
      await api(`/api/clients/${clientId}/site-url`, {
        method: "POST",
        body: { url: address, label: label.trim() || null, slug: slug.trim() || null },
      })
      setUrl("")
      setLabel("")
      setSlug("")
      onChanged()
    } catch (err) {
      setUrlError(sayError(err))
    } finally {
      setAdding(false)
    }
  }

  async function removeSite(site: ExternalSite) {
    setListError(null)
    try {
      await api(`/api/clients/${clientId}/site-url/${site.id}`, { method: "DELETE" })
    } catch (err) {
      setListError(sayError(err))
    } finally {
      onChanged()
    }
  }

  return (
    <div className="bp-stack">
      <Sheet
        title="Previzualizări Blueprint"
        count={externalSites.data ? selected.length : undefined}
        flush
        footer={
          externalSites.data ? (
            <div className="bp-actions">
              <Button variant="primary" loading={saving} disabled={!dirty} onClick={() => void save()}>
                Salvează site-urile
              </Button>
              <span className="bp-note" role="status">
                {saved || (dirty ? "Ai schimbări nesalvate." : "")}
              </span>
            </div>
          ) : undefined
        }
      >
        <p className="bp-adm-intro">Bifează site-urile construite de Blueprint pe care clientul le vede în contul lui, la „Site-ul meu”.</p>
        {saveError && (
          <div className="p-4">
            <Notice tone="bad">{saveError}</Notice>
          </div>
        )}
        <Loaded state={externalSites} rows={4}>
          {() => (
            <div className="bp-adm-sites" role="group" aria-label="Previzualizări Blueprint">
              {options.map((site) => {
                const on = selected.includes(site.slug)
                return (
                  <label key={site.slug} className="bp-adm-site" data-on={on ? "true" : undefined}>
                    <input type="checkbox" checked={on} onChange={() => toggle(site.slug)} />
                    <span className="bp-adm-site-text">
                      <strong>{site.name}</strong>
                      <span>{site.slug}</span>
                    </span>
                  </label>
                )
              })}
            </div>
          )}
        </Loaded>
      </Sheet>

      <Sheet title="Site-uri publicate, la adresa lor" count={externalSites.data ? external.length : undefined} flush>
        <p className="bp-adm-intro">Pentru un site care e deja pe internet, la domeniul lui. Clientul îl vede în cont, cu tot cu vizite.</p>
        {listError && (
          <div className="p-4">
            <Notice tone="bad">{listError}</Notice>
          </div>
        )}
        <Loaded state={externalSites} rows={2}>
          {() =>
            external.length === 0 ? (
              <Empty title="Nicio adresă adăugată">Adaugă mai jos adresa site-ului, după ce a fost publicat.</Empty>
            ) : (
              <ul className="bp-rows">
                {external.map((site) => (
                  <li key={site.id} className="bp-row bp-row--stack">
                    <div className="bp-row-main">
                      <span className="bp-row-title">{site.site_label || site.site_url}</span>
                      <span className="bp-row-meta">
                        {site.site_url} · cod pentru vizite: <Mono>{site.site_slug}</Mono>
                      </span>
                    </div>
                    <div className="bp-actions">
                      {isWebAddress(site.site_url) && (
                        <LinkButton href={site.site_url} external size="sm" icon={ExternalLink} aria-label={`Deschide ${site.site_label || site.site_url}`}>
                          Deschide
                        </LinkButton>
                      )}
                      <LinkButton to={`/admin/analytics?site=${encodeURIComponent(site.site_slug)}`} size="sm">
                        Vizite
                      </LinkButton>
                      <ConfirmButton label="Scoate" confirmLabel="Da, scoate" question="Scoți site-ul de la client?" onConfirm={() => removeSite(site)} />
                    </div>
                  </li>
                ))}
              </ul>
            )
          }
        </Loaded>
        <div className="bp-adm-block">
          <h3 className="bp-h">Adaugă un site publicat</h3>
          <form className="bp-adm-inline" style={{ "--bp-adm-fields": 3 } as CSSProperties} onSubmit={addSite} noValidate>
            <Field label="Adresa site-ului" error={urlError}>
              {(control) => (
                <Input
                  {...control}
                  type="url"
                  inputMode="url"
                  placeholder="https://florariaana.ro"
                  value={url}
                  onChange={(event) => {
                    setUrl(event.target.value)
                    if (urlError) setUrlError(null)
                  }}
                />
              )}
            </Field>
            <Field label="Nume afișat" optional>
              {(control) => <Input {...control} placeholder="Florăria Ana" value={label} onChange={(event) => setLabel(event.target.value)} />}
            </Field>
            <Field label="Cod pentru vizite" optional hint="Același cod ca în scriptul de statistici de pe site. Gol = îl facem din nume.">
              {(control) => <Input {...control} className="bp-mono" placeholder="florariaana" value={slug} onChange={(event) => setSlug(event.target.value)} />}
            </Field>
            <Button type="submit" icon={Plus} loading={adding}>
              Adaugă site-ul
            </Button>
          </form>
        </div>
      </Sheet>
    </div>
  )
}

/* ====================================================================== */
/* Pachete și contracte                                                    */

function PackagesTab({
  clientId,
  clientPackages,
  contracts,
  onChanged,
}: {
  clientId: number
  clientPackages: LoadState<ClientPkg[]>
  contracts: LoadState<Contract[]>
  onChanged: () => void
}) {
  const catalog = useLoad(() => api<{ packages: Pkg[] }>("/api/packages").then((result) => result.packages || []))
  const templates = useLoad(() => api<{ templates: Template[] }>("/api/contracts/templates").then((result) => result.templates || []))
  // Only to warn when there is no saved signature; the page works the same if this cannot be read.
  const signatures = useLoad(() =>
    api<{ signatures: { id: number }[] }>("/api/contracts/signatures")
      .then((result) => (result.signatures || []).length)
      .catch(() => -1)
  )

  const [addChoice, setAddChoice] = useState("")
  const [addError, setAddError] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)
  const [added, flashAdded] = useFlash()

  // null = not chosen by hand yet: the form proposes the package that waits for a signature and the only template.
  const [contractPkg, setContractPkg] = useState<string | null>(null)
  const [contractTemplate, setContractTemplate] = useState<string | null>(null)
  const [contractError, setContractError] = useState<string | null>(null)
  const [sending, setSending] = useState(false)
  const [sent, setSent] = useState<{ number: string; signUrl: string } | null>(null)
  const [copied, flashCopied] = useFlash()

  const [rowError, setRowError] = useState<string | null>(null)
  const [downloading, setDownloading] = useState<number | null>(null)

  const packages = clientPackages.data || []
  const contractList = contracts.data || []
  const templateList = templates.data || []
  const waitingPackages = packages.filter((pkg) => pkg.status === "pending_signature")

  const pkgChoice = contractPkg ?? (waitingPackages[0] ? String(waitingPackages[0].package_id) : "")
  const templateChoice = contractTemplate ?? (templateList.length === 1 ? String(templateList[0].id) : "")
  const pkgNotWaiting = pkgChoice !== "" && clientPackages.data !== null && !waitingPackages.some((pkg) => String(pkg.package_id) === pkgChoice)

  async function addPackage(event: FormEvent) {
    event.preventDefault()
    if (!addChoice) {
      setAddError("Alege un pachet din listă.")
      return
    }
    setAdding(true)
    setAddError(null)
    try {
      await api(`/api/clients/${clientId}/packages`, { method: "POST", body: { packageId: Number.parseInt(addChoice, 10) } })
      setContractPkg(addChoice)
      setAddChoice("")
      flashAdded("Pachet adăugat. Trimite acum contractul, mai jos.")
      onChanged()
    } catch (err) {
      setAddError(sayError(err))
    } finally {
      setAdding(false)
    }
  }

  async function sendContract(event: FormEvent) {
    event.preventDefault()
    if (!pkgChoice || !templateChoice) {
      setContractError("Alege pachetul și șablonul de contract.")
      return
    }
    setSending(true)
    setContractError(null)
    setSent(null)
    try {
      const result = await api<{ invite: { contract_number: string | null; id: number }; signUrl: string }>("/api/contracts/generate", {
        method: "POST",
        body: { clientId, packageId: Number.parseInt(pkgChoice, 10), templateId: Number.parseInt(templateChoice, 10) },
      })
      setSent({ number: result.invite.contract_number || String(result.invite.id), signUrl: result.signUrl })
      setContractPkg(null)
      onChanged()
    } catch (err) {
      setContractError(sayError(err))
    } finally {
      setSending(false)
    }
  }

  async function copySignLink(link: string) {
    if (await copyText(link)) flashCopied("copiat")
  }

  async function download(contract: Contract) {
    setRowError(null)
    setDownloading(contract.id)
    try {
      await downloadFile(`/api/contracts/${contract.id}/pdf`, contractPdfName(contract.contract_number, contract.id))
    } catch (err) {
      setRowError(sayError(err, "Nu am putut descărca PDF-ul. Încearcă din nou."))
    } finally {
      setDownloading(null)
    }
  }

  async function cancel(contract: Contract) {
    setRowError(null)
    try {
      await api(`/api/contracts/${contract.id}/cancel`, { method: "POST" })
    } catch (err) {
      setRowError(sayError(err))
    } finally {
      onChanged()
    }
  }

  const contractColumns: Column<Contract>[] = [
    { key: "numar", header: "Număr", cell: (contract) => <Mono>{contract.contract_number || `#${contract.id}`}</Mono> },
    { key: "pachet", header: "Pachet", cell: (contract) => contract.package_name_ro || contract.template_title },
    {
      key: "stare",
      header: "Stare",
      cell: (contract) => {
        const status = contractStatus(contract.status)
        return <Status tone={status.tone}>{status.label}</Status>
      },
    },
    {
      key: "data",
      header: "Când",
      cell: (contract) =>
        contract.status === "signed" && contract.signed_at ? `semnat ${fmtDateShort(contract.signed_at)}` : `trimis ${fmtAgo(contract.created_at)}`,
    },
    {
      key: "actiuni",
      header: "",
      align: "end",
      bare: true,
      cell: (contract) =>
        contract.status === "signed" ? (
          <Button size="sm" icon={Download} loading={downloading === contract.id} onClick={() => void download(contract)}>
            Descarcă PDF
          </Button>
        ) : contract.status === "pending" ? (
          <ConfirmButton label="Retrage" confirmLabel="Da, retrage" question="Retragi contractul?" onConfirm={() => cancel(contract)} />
        ) : null,
    },
  ]

  return (
    <div className="bp-stack">
      <Sheet title="Pachete" count={clientPackages.data ? packages.length : undefined} flush>
        <Loaded state={clientPackages} rows={2}>
          {() =>
            packages.length === 0 ? (
              <Empty title="Niciun pachet">Alege mai jos pachetul pe care l-a cumpărat clientul. Devine activ după ce semnează contractul.</Empty>
            ) : (
              <ul className="bp-rows">
                {packages.map((pkg) => {
                  const status = packageStatus(pkg.status)
                  return (
                    <li key={pkg.id} className="bp-row">
                      <div className="bp-row-main">
                        <span className="bp-row-title">{pkg.name_ro}</span>
                        <span className="bp-row-meta">
                          {priceText(pkg.price, pkg.period)} · adăugat {fmtAgo(pkg.created_at)}
                        </span>
                      </div>
                      <Status tone={status.tone}>{status.label}</Status>
                    </li>
                  )
                })}
              </ul>
            )
          }
        </Loaded>
        <div className="bp-adm-block">
          <h3 className="bp-h">Adaugă un pachet</h3>
          <form className="bp-adm-inline max-w-3xl" onSubmit={addPackage} noValidate>
            <Field label="Pachet" error={addError} hint="Clientul este anunțat pe e-mail. Pachetul rămâne „așteaptă semnătura” până semnează contractul.">
              {(control) => (
                <Select
                  {...control}
                  value={addChoice}
                  onChange={(event) => {
                    setAddChoice(event.target.value)
                    if (addError) setAddError(null)
                  }}
                >
                  <option value="">Alege un pachet</option>
                  {(catalog.data || []).map((pkg) => (
                    <option key={pkg.id} value={pkg.id}>
                      {pkg.name_ro} — {priceText(pkg.price, pkg.period)}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            <Button type="submit" icon={Plus} loading={adding}>
              Adaugă pachetul
            </Button>
          </form>
          {catalog.error && <p className="bp-field-error mt-2">{catalog.error}</p>}
          <p className="bp-note mt-2" role="status">
            {added}
          </p>
        </div>
      </Sheet>

      <Sheet title="Contracte" count={contracts.data ? contractList.length : undefined} flush>
        {rowError && (
          <div className="p-4">
            <Notice tone="bad">{rowError}</Notice>
          </div>
        )}
        <Loaded state={contracts} rows={2}>
          {() =>
            contractList.length === 0 ? (
              <Empty title="Niciun contract trimis">Trimite primul contract din formularul de mai jos. Clientul îl semnează din contul lui.</Empty>
            ) : (
              <DataTable caption="Contractele clientului" columns={contractColumns} rows={contractList} rowKey={(contract) => contract.id} />
            )
          }
        </Loaded>
      </Sheet>

      <Sheet title="Contract nou">
        {templates.data !== null && templateList.length === 0 ? (
          <Notice
            tone="wait"
            title="Nu ai niciun șablon de contract"
            action={
              <LinkButton to="/admin/contracts/templates/new" size="sm">
                Fă un șablon
              </LinkButton>
            }
          >
            Un contract se face dintr-un șablon. Scrie întâi șablonul, apoi revino aici.
          </Notice>
        ) : (
          <form className="bp-form" onSubmit={sendContract} noValidate>
            {signatures.data === 0 && (
              <Notice
                tone="wait"
                title="Nu ai o semnătură salvată"
                action={
                  <LinkButton to="/admin/contracts/signature" size="sm">
                    Adaugă semnătura
                  </LinkButton>
                }
              >
                Contractul se poate trimite și așa, dar PDF-ul semnat va ieși fără semnătura ta.
              </Notice>
            )}
            <div className="bp-form-row max-w-3xl">
              <Field
                label="Pachet"
                hint={
                  pkgNotWaiting
                    ? "Clientul nu are acest pachet în așteptare. Adaugă-i întâi pachetul, altfel semnătura nu activează nimic."
                    : "Pachetul pentru care se semnează. După semnare devine activ."
                }
              >
                {(control) => (
                  <Select {...control} value={pkgChoice} onChange={(event) => setContractPkg(event.target.value)}>
                    <option value="">Alege pachetul</option>
                    {(catalog.data || []).map((pkg) => (
                      <option key={pkg.id} value={pkg.id}>
                        {pkg.name_ro}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>
              <Field label="Șablon de contract" hint="Textul contractului, completat automat cu datele clientului.">
                {(control) => (
                  <Select {...control} value={templateChoice} onChange={(event) => setContractTemplate(event.target.value)}>
                    <option value="">Alege șablonul</option>
                    {templateList.map((template) => (
                      <option key={template.id} value={template.id}>
                        {template.title}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>
            </div>
            {contractError && <Notice tone="bad">{contractError}</Notice>}
            {templates.error && <Notice tone="bad">{templates.error}</Notice>}
            <div className="bp-actions">
              <Button type="submit" variant="primary" icon={Send} loading={sending}>
                Trimite contractul
              </Button>
              <span className="bp-note">Clientul este anunțat pe e-mail și îl semnează din contul lui.</span>
            </div>
            {sent && (
              <Notice
                tone="ok"
                title={`Contractul ${sent.number} a fost trimis`}
                action={
                  <Button size="sm" icon={Copy} onClick={() => void copySignLink(sent.signUrl)}>
                    {copied ? "Link copiat" : "Copiază linkul de semnare"}
                  </Button>
                }
              >
                Clientul îl găsește în contul lui, la Contracte. Dacă vrei să i-l trimiți și tu, copiază linkul de semnare.
              </Notice>
            )}
          </form>
        )}
      </Sheet>
    </div>
  )
}

/* ====================================================================== */
/* Etape                                                                   */

const STAGE_OPTIONS = [
  { value: "pending", label: "urmează" },
  { value: "in_progress", label: "în lucru" },
  { value: "completed", label: "încheiată" },
]

function StagesTab({ clientId, stages, onChanged }: { clientId: number; stages: LoadState<Milestone[]>; onChanged: () => void }) {
  const [title, setTitle] = useState("")
  const [description, setDescription] = useState("")
  const [titleError, setTitleError] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const list = stages.data || []
  const done = list.filter((stage) => stage.status === "completed").length
  const current = withCurrentStage(list).find((stage) => stage.status === "in_progress")

  async function addStage(event: FormEvent) {
    event.preventDefault()
    const name = title.trim()
    if (!name) {
      setTitleError("Scrie numele etapei.")
      return
    }
    setAdding(true)
    setTitleError(null)
    try {
      await api(`/api/clients/${clientId}/milestones`, { method: "POST", body: { title: name, description: description.trim() || null } })
      setTitle("")
      setDescription("")
      onChanged()
    } catch (err) {
      setTitleError(sayError(err))
    } finally {
      setAdding(false)
    }
  }

  async function setStatus(stage: Milestone, status: string) {
    setBusy(true)
    setError(null)
    // Shown at once; the reload below brings the saved truth either way.
    stages.setData((items) => (items ? items.map((item) => (item.id === stage.id ? { ...item, status } : item)) : items))
    try {
      await api(`/api/clients/${clientId}/milestones/${stage.id}`, { method: "PUT", body: { status } })
    } catch (err) {
      setError(sayError(err))
    } finally {
      setBusy(false)
      onChanged()
    }
  }

  async function move(index: number, delta: -1 | 1) {
    const target = index + delta
    if (target < 0 || target >= list.length) return
    const next = [...list]
    const moved = next[index]
    next[index] = next[target]
    next[target] = moved
    setBusy(true)
    setError(null)
    stages.setData(next)
    try {
      for (let position = 0; position < next.length; position += 1) {
        if (next[position].sort_order !== position + 1) {
          await api(`/api/clients/${clientId}/milestones/${next[position].id}`, { method: "PUT", body: { sort_order: position + 1 } })
        }
      }
    } catch (err) {
      setError(sayError(err))
    } finally {
      setBusy(false)
      onChanged()
    }
  }

  async function removeStage(stage: Milestone) {
    setError(null)
    try {
      await api(`/api/clients/${clientId}/milestones/${stage.id}`, { method: "DELETE" })
    } catch (err) {
      setError(sayError(err))
    } finally {
      onChanged()
    }
  }

  return (
    <div className="bp-stack">
      <Sheet title="Etapele proiectului" count={stages.data && list.length > 0 ? `${done} din ${list.length}` : undefined} flush>
        <p className="bp-adm-intro">
          Clientul vede aceste etape în contul lui, în ordinea de aici. Etapa „în lucru” este cea afișată ca etapă curentă.
        </p>
        {error && (
          <div className="p-4">
            <Notice tone="bad">{error}</Notice>
          </div>
        )}
        <Loaded state={stages} rows={4}>
          {() =>
            list.length === 0 ? (
              <Empty title="Proiectul nu are etape">
                Adaugă mai jos pașii proiectului, în ordine: de exemplu Design, Dezvoltare, Conținut, Lansare.
              </Empty>
            ) : (
              <>
                <div className="bp-adm-block">
                  <StageLine stages={list} variant="full" />
                  <p className="mt-4">{current ? <>Acum: <strong>{current.title}</strong></> : "Toate etapele sunt încheiate."}</p>
                </div>
                <ul className="bp-rows">
                  {list.map((stage, index) => (
                    <li key={stage.id} className="bp-adm-stage">
                      <span className="bp-adm-order">
                        <button type="button" disabled={busy || index === 0} onClick={() => void move(index, -1)} aria-label={`Mută etapa „${stage.title}” mai sus`}>
                          <ArrowUp aria-hidden />
                        </button>
                        <button
                          type="button"
                          disabled={busy || index === list.length - 1}
                          onClick={() => void move(index, 1)}
                          aria-label={`Mută etapa „${stage.title}” mai jos`}
                        >
                          <ArrowDown aria-hidden />
                        </button>
                      </span>
                      <div className="bp-row-main">
                        <span className="bp-row-title">{stage.title}</span>
                        {(stage.description || (stage.status === "completed" && stage.completed_at)) && (
                          <span className="bp-row-meta">
                            {[stage.description, stage.status === "completed" && stage.completed_at ? `încheiată la ${fmtDate(stage.completed_at)}` : null]
                              .filter(Boolean)
                              .join(" · ")}
                          </span>
                        )}
                      </div>
                      <Select value={stage.status} disabled={busy} onChange={(event) => void setStatus(stage, event.target.value)} aria-label={`Starea etapei „${stage.title}”`}>
                        {STAGE_OPTIONS.map((option) => (
                          <option key={option.value} value={option.value}>
                            {option.label}
                          </option>
                        ))}
                      </Select>
                      <ConfirmButton label="Șterge" confirmLabel="Da, șterge" question="Ștergi etapa?" onConfirm={() => removeStage(stage)} />
                    </li>
                  ))}
                </ul>
              </>
            )
          }
        </Loaded>
        <div className="bp-adm-block">
          <h3 className="bp-h">Adaugă o etapă</h3>
          <form className="bp-adm-inline" style={{ "--bp-adm-fields": 2 } as CSSProperties} onSubmit={addStage} noValidate>
            <Field label="Numele etapei" error={titleError}>
              {(control) => (
                <Input
                  {...control}
                  placeholder="de exemplu: Design aprobat"
                  value={title}
                  onChange={(event) => {
                    setTitle(event.target.value)
                    if (titleError) setTitleError(null)
                  }}
                />
              )}
            </Field>
            <Field label="Descriere" optional>
              {(control) => (
                <Input {...control} placeholder="ce primește clientul la finalul etapei" value={description} onChange={(event) => setDescription(event.target.value)} />
              )}
            </Field>
            <Button type="submit" icon={Plus} loading={adding}>
              Adaugă etapa
            </Button>
          </form>
        </div>
      </Sheet>
    </div>
  )
}

/* ====================================================================== */
/* Mesaje                                                                  */

function MessagesTab({ messages, onChanged }: { messages: LoadState<Message[]>; onChanged: () => void }) {
  const [params, setParams] = useSearchParams()
  const openParam = Number.parseInt(params.get("mesaj") || "", 10)
  const openId = Number.isInteger(openParam) ? openParam : null
  const list = messages.data || []

  // Arriving with ?mesaj=ID (from the summary) brings that message into view, once.
  const settled = useRef(false)
  useEffect(() => {
    if (settled.current || messages.data === null) return
    settled.current = true
    if (openId !== null) document.getElementById(`mesaj-${openId}`)?.scrollIntoView({ block: "center" })
  }, [messages.data, openId])

  function toggle(id: number) {
    const next = new URLSearchParams(params)
    if (openId === id) next.delete("mesaj")
    else next.set("mesaj", String(id))
    setParams(next, { replace: true })
  }

  return (
    <div>
      <Sheet
        title="Mesajele clientului"
        count={messages.data ? list.length : undefined}
        flush
        actions={
          <Link to="/admin/feedback" className="bp-link text-[0.8125rem]">
            Mesajele tuturor clienților
          </Link>
        }
      >
        <Loaded state={messages} rows={3}>
          {() =>
            list.length === 0 ? (
              <Empty title="Niciun mesaj de la acest client">Când clientul îți scrie din contul lui, mesajul apare aici și în pagina Mesaje.</Empty>
            ) : (
              <ul className="bp-adm-msgs">
                {list.map((message) => (
                  <MessageItem
                    key={message.id}
                    message={message}
                    open={message.id === openId}
                    onToggle={() => toggle(message.id)}
                    onChanged={onChanged}
                    showClient={false}
                  />
                ))}
              </ul>
            )
          }
        </Loaded>
      </Sheet>
    </div>
  )
}

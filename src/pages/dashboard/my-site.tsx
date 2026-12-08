import { useId, useState, type FormEvent } from "react"
import { Link, useSearchParams } from "react-router-dom"
import { ExternalLink, Send } from "lucide-react"
import { api } from "@/lib/api"
import { AnalyticsPanel, resolveAbsoluteSiteUrl, resolveSiteUrl, type SiteEntry } from "@/components/dashboard/analytics-panel"
import { errorText } from "@/components/dashboard/format"
import { Button, Empty, Field, Input, LinkButton, Loaded, Notice, Page, Segmented, Select, Sheet, TabPanel, Tabs, Textarea, TitleBlock } from "@/components/dashboard/kit"
import { usePulse } from "@/components/dashboard/pulse"
import { useLoad } from "@/components/dashboard/use-load"

type MySites = { sites?: SiteEntry[]; siteSlugs?: string[] }
type Tab = "previzualizare" | "vizite"
type Device = "desktop" | "phone"

function siteName(site: SiteEntry) {
  return site.label || site.slug
}

/** A short note about the site, sent as a message tied to it. */
function SiteNote({ site }: { site: SiteEntry }) {
  const { reload } = usePulse()
  const [subject, setSubject] = useState("")
  const [message, setMessage] = useState("")
  const [sending, setSending] = useState(false)
  const [sent, setSent] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!message.trim()) {
      setError("Scrie mesajul înainte să îl trimiți.")
      return
    }
    setSending(true)
    setError(null)
    try {
      await api("/api/portal/feedback", {
        method: "POST",
        body: { site_slug: site.slug, subject: subject.trim() || null, message: message.trim() },
      })
      setSubject("")
      setMessage("")
      setSent(true)
      reload()
    } catch (err) {
      setError(errorText(err, "Mesajul nu a plecat. Încearcă din nou."))
    } finally {
      setSending(false)
    }
  }

  return (
    <Sheet title="Ai ceva de schimbat pe site?">
      <form className="bp-form" onSubmit={submit} noValidate>
        <p className="bp-ink-2" style={{ margin: 0, maxWidth: "62ch" }}>
          Scrie-ne ce ai observat: un text de corectat, o poză de înlocuit, ceva ce nu arată bine. Mesajul ajunge direct la noi, legat de {siteName(site)}.
        </p>
        {sent && (
          <Notice tone="ok" title="Am primit mesajul.">
            Îți răspundem în pagina{" "}
            <Link to="/dashboard/support" className="bp-link">
              Mesaje
            </Link>
            .
          </Notice>
        )}
        <Field label="Despre ce este vorba" optional>
          {(control) => (
            <Input {...control} value={subject} onChange={(event) => setSubject(event.target.value)} placeholder="de exemplu: textul din pagina Despre noi" maxLength={160} />
          )}
        </Field>
        <Field label="Mesajul tău" error={error}>
          {(control) => (
            <Textarea
              {...control}
              rows={4}
              value={message}
              onChange={(event) => {
                setMessage(event.target.value)
                if (sent) setSent(false)
                if (error) setError(null)
              }}
              placeholder="Descrie ce ai vrea să schimbăm și pe ce pagină."
            />
          )}
        </Field>
        <div className="bp-actions">
          <Button type="submit" variant="primary" icon={Send} loading={sending}>
            Trimite mesajul
          </Button>
        </div>
      </form>
    </Sheet>
  )
}

function SitePreview({ site }: { site: SiteEntry }) {
  const [device, setDevice] = useState<Device>("desktop")
  const address = resolveAbsoluteSiteUrl(site)

  return (
    <Sheet
      flush
      title="Așa arată acum"
      actions={
        <>
          <span className="bp-site-device">
            <Segmented
              label="Lățimea previzualizării"
              options={[
                { id: "desktop", label: "Calculator" },
                { id: "phone", label: "Telefon" },
              ]}
              value={device}
              onChange={setDevice}
            />
          </span>
          <LinkButton href={address} external size="sm" icon={ExternalLink}>
            Deschide într-o filă nouă
          </LinkButton>
        </>
      }
    >
      <div className="bp-site-frame" data-device={device}>
        <iframe
          key={site.slug}
          src={resolveSiteUrl(site)}
          title={`Previzualizarea site-ului ${siteName(site)}`}
          allow={site.slug === "biserica-vertical" ? "accelerometer 'self'; gyroscope 'self'" : undefined}
          sandbox="allow-scripts allow-same-origin allow-popups"
          referrerPolicy="no-referrer"
        />
      </div>
    </Sheet>
  )
}

export function DashboardMySitePage() {
  const panelId = useId()
  const [params, setParams] = useSearchParams()
  const state = useLoad(async () => {
    const response = await api<MySites>("/api/portal/my-sites")
    return response.sites || (response.siteSlugs || []).map((slug) => ({ slug, url: null, label: null }))
  })

  const sites = state.data || []
  const active = sites.find((site) => site.slug === params.get("site")) || sites[0] || null
  const tab: Tab = params.get("tab") === "vizite" ? "vizite" : "previzualizare"

  function update(changes: Record<string, string | null>) {
    const next = new URLSearchParams(params)
    for (const [key, value] of Object.entries(changes)) {
      if (value === null) next.delete(key)
      else next.set(key, value)
    }
    setParams(next, { replace: true })
  }

  return (
    <Page wide>
      <TitleBlock
        code="C-02"
        title="Site-ul meu"
        subtitle={
          active
            ? "Vezi cum arată site-ul în acest moment și câți oameni îl vizitează."
            : "Aici apare site-ul tău imediat ce avem o primă variantă de arătat."
        }
        cells={
          state.data && active
            ? [
                { label: sites.length > 1 ? "Site-uri" : "Site", value: sites.length > 1 ? sites.length : siteName(active) },
              ]
            : undefined
        }
      />

      <Loaded state={state} rows={5}>
        {(list) =>
          list.length === 0 || !active ? (
            <Sheet>
              <Empty
                title="Încă nu ai un site legat de cont"
                action={
                  <LinkButton to="/dashboard/progress" variant="primary">
                    Vezi etapele proiectului
                  </LinkButton>
                }
              >
                Când prima variantă este gata, o găsești aici, cu tot cu statisticile de vizite. Până atunci poți urmări în ce etapă este proiectul.
              </Empty>
            </Sheet>
          ) : (
            <div className="bp-stack">
              <div className="bp-site-bar">
                <Tabs
                  panelId={panelId}
                  label="Site-ul meu"
                  tabs={[
                    { id: "previzualizare", label: "Previzualizare" },
                    { id: "vizite", label: "Vizite" },
                  ]}
                  value={tab}
                  onChange={(id) => update({ tab: id === "vizite" ? "vizite" : null })}
                />
                {list.length > 1 && (
                  <Field label="Site">
                    {(control) => (
                      <Select {...control} value={active.slug} onChange={(event) => update({ site: event.target.value })}>
                        {list.map((site) => (
                          <option key={site.slug} value={site.slug}>
                            {siteName(site)}
                          </option>
                        ))}
                      </Select>
                    )}
                  </Field>
                )}
              </div>

              <TabPanel id={panelId} value={tab} className="bp-stack">
                {tab === "previzualizare" ? (
                  <>
                    <SitePreview site={active} />
                    <SiteNote key={active.slug} site={active} />
                  </>
                ) : (
                  <AnalyticsPanel key={active.slug} site={active} />
                )}
              </TabPanel>
            </div>
          )
        }
      </Loaded>
    </Page>
  )
}

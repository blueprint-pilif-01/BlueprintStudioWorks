import { Link, useSearchParams } from "react-router-dom"
import { api } from "@/lib/api"
import { ACTIVITY_LABELS, activitySentence, type ActivityEntry } from "@/components/dashboard/activity-text"
import { clientLabel, fmtAgo, fmtTime } from "@/components/dashboard/format"
import { Button, Empty, Field, Loaded, Page, Select, Sheet, TitleBlock } from "@/components/dashboard/kit"
import { useLoad } from "@/components/dashboard/use-load"

type ClientOption = { id: number; email: string; name: string | null }

type Day = { key: string; label: string; entries: ActivityEntry[] }

const LIMIT = 100

function dayLabel(date: Date): string {
  const today = new Date()
  const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1)
  if (date.toDateString() === today.toDateString()) return "Azi"
  if (date.toDateString() === yesterday.toDateString()) return "Ieri"
  const text = date.toLocaleDateString("ro-RO", { weekday: "long", day: "numeric", month: "long", year: "numeric" })
  return text.charAt(0).toUpperCase() + text.slice(1)
}

/** The entries arrive newest first; this keeps that order and cuts it into days. */
function groupByDay(entries: ActivityEntry[]): Day[] {
  const days: Day[] = []
  for (const entry of entries) {
    const date = new Date(entry.created_at)
    const key = date.toDateString()
    const last = days[days.length - 1]
    if (last && last.key === key) last.entries.push(entry)
    else days.push({ key, label: dayLabel(date), entries: [entry] })
  }
  return days
}

export function AdminActivityPage() {
  const [params, setParams] = useSearchParams()
  const clientId = params.get("client") || ""
  const action = params.get("actiune") || ""
  const filtered = Boolean(clientId || action)

  const clients = useLoad(() => api<{ clients: ClientOption[] }>("/api/clients").then((result) => result.clients || []))
  const activity = useLoad(() => {
    const query = new URLSearchParams()
    if (clientId) query.set("clientId", clientId)
    if (action) query.set("action", action)
    const suffix = query.toString()
    return api<{ activity: ActivityEntry[] }>(`/api/clients/activity${suffix ? `?${suffix}` : ""}`).then((result) => result.activity || [])
  }, [clientId, action])

  function setFilter(name: "client" | "actiune", value: string) {
    const next = new URLSearchParams(params)
    if (value) next.set(name, value)
    else next.delete(name)
    setParams(next, { replace: true })
  }

  function clearFilters() {
    setParams(new URLSearchParams(), { replace: true })
  }

  const entries = activity.data || []
  const days = groupByDay(entries)

  return (
    <Page>
      <TitleBlock
        code="A-07"
        title="Jurnal"
        subtitle="Tot ce s-a întâmplat în conturile clienților, de la cel mai nou: contracte, mesaje, pachete și etape."
        cells={[
          { label: "Înregistrări", value: activity.data ? (entries.length >= LIMIT ? `${LIMIT}+` : entries.length) : "—" },
          { label: "Ultima mișcare", value: activity.data ? (entries[0] ? fmtAgo(entries[0].created_at) : "niciuna") : "—" },
        ]}
      />

      <Sheet
        title="Mișcări"
        count={activity.data ? entries.length : undefined}
        flush
        actions={
          filtered ? (
            <Button variant="ghost" size="sm" onClick={clearFilters}>
              Șterge filtrele
            </Button>
          ) : undefined
        }
        footer={
          entries.length >= LIMIT ? (
            <p className="bp-note">
              Se văd cele mai recente {LIMIT} de înregistrări. Alege un client sau un tip de mișcare ca să ajungi mai departe în urmă.
            </p>
          ) : undefined
        }
      >
        <div className="bp-adm-filters">
          <Field label="Client">
            {(control) => (
              <Select {...control} value={clientId} onChange={(event) => setFilter("client", event.target.value)}>
                <option value="">Toți clienții</option>
                {(clients.data || []).map((client) => (
                  <option key={client.id} value={client.id}>
                    {clientLabel(client)}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label="Tip de mișcare">
            {(control) => (
              <Select {...control} value={action} onChange={(event) => setFilter("actiune", event.target.value)}>
                <option value="">Toate</option>
                {Object.entries(ACTIVITY_LABELS).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        </div>

        <Loaded state={activity} rows={8}>
          {() =>
            entries.length === 0 ? (
              filtered ? (
                <Empty
                  title="Nimic pentru filtrele alese"
                  action={
                    <Button size="sm" onClick={clearFilters}>
                      Șterge filtrele
                    </Button>
                  }
                >
                  Schimbă clientul sau tipul de mișcare ca să vezi alte înregistrări.
                </Empty>
              ) : (
                <Empty title="Jurnalul e gol">
                  Semnăturile, mesajele, pachetele adăugate și etapele schimbate se notează aici singure, pe măsură ce se întâmplă.
                </Empty>
              )
            ) : (
              <div className="bp-adm-days" aria-busy={activity.loading}>
                {days.map((day) => (
                  <section key={day.key} aria-label={day.label}>
                    <h3 className="bp-adm-day">{day.label}</h3>
                    <ul className="bp-rows">
                      {day.entries.map((entry) => (
                        <li key={entry.id} className="bp-adm-log">
                          <time className="bp-adm-log-time" dateTime={entry.created_at}>
                            {fmtTime(entry.created_at)}
                          </time>
                          <span>{activitySentence(entry)}</span>
                          <span className="bp-adm-log-who">
                            {entry.client_id ? (
                              <Link to={`/admin/clients/${entry.client_id}`} className="hover:underline hover:underline-offset-4">
                                {entry.client_name || entry.client_email || "Client"}
                              </Link>
                            ) : (
                              "Blueprint"
                            )}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </section>
                ))}
              </div>
            )
          }
        </Loaded>
      </Sheet>
    </Page>
  )
}

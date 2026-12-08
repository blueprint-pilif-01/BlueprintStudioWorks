import { useEffect, useRef, useState, type FormEvent } from "react"
import { useLocation, useSearchParams } from "react-router-dom"
import { Copy, UserPlus } from "lucide-react"
import { api } from "@/lib/api"
import { clientLabel, errorText, fmtAgo, fmtUntil } from "@/components/dashboard/format"
import {
  Button,
  ConfirmButton,
  DataTable,
  Empty,
  Field,
  Input,
  Loaded,
  Notice,
  Page,
  Sheet,
  Status,
  TitleBlock,
  copyText,
  useFlash,
  type Column,
} from "@/components/dashboard/kit"
import { usePulse } from "@/components/dashboard/pulse"
import { useLoad } from "@/components/dashboard/use-load"

type Client = {
  id: number
  email: string
  name: string | null
  created_at: string
  last_login: string | null
  site_slugs: string[] | null
  stages_total: number
  stages_done: number
  current_stage: string | null
  active_packages: number
  pending_contracts: number
  new_messages: number
}

type Invite = {
  id: number
  email: string
  created_at: string
  expires_at: string | null
  expired: boolean
  inviteUrl: string
}

function waiting(client: Client) {
  return client.pending_contracts + client.new_messages
}

function inWork(client: Client) {
  return client.stages_total > 0 && client.stages_done < client.stages_total
}

const columns: Column<Client>[] = [
  {
    key: "client",
    header: "Client",
    cell: (client) => (
      <span className="block min-w-0">
        <span className="block">{clientLabel(client)}</span>
        {client.name && <span className="bp-note block break-all font-normal">{client.email}</span>}
      </span>
    ),
  },
  {
    key: "proiect",
    header: "Proiect",
    cell: (client) => {
      if (client.stages_total === 0) return <span className="bp-ink-3">fără etape</span>
      if (!inWork(client)) return <Status tone="ok">încheiat</Status>
      return (
        <span>
          {client.current_stage || "în lucru"}{" "}
          <span className="bp-mono bp-note whitespace-nowrap">
            · {client.stages_done} din {client.stages_total}
          </span>
        </span>
      )
    },
  },
  {
    key: "site-uri",
    header: "Site-uri",
    align: "num",
    cell: (client) => (Array.isArray(client.site_slugs) ? client.site_slugs.filter(Boolean).length : 0),
  },
  {
    key: "de-rezolvat",
    header: "De rezolvat",
    cell: (client) =>
      waiting(client) === 0 ? (
        <span className="bp-ink-3">nimic</span>
      ) : (
        <span className="bp-adm-chips">
          {client.pending_contracts > 0 && (
            <Status tone="wait">{client.pending_contracts === 1 ? "contract nesemnat" : `${client.pending_contracts} contracte nesemnate`}</Status>
          )}
          {client.new_messages > 0 && <Status tone="info">{client.new_messages === 1 ? "mesaj nou" : `${client.new_messages} mesaje noi`}</Status>}
        </span>
      ),
  },
  {
    key: "ultima-intrare",
    header: "Ultima intrare",
    cell: (client) => (client.last_login ? fmtAgo(client.last_login) : <span className="bp-ink-3">niciodată</span>),
  },
]

export function AdminClientsPage() {
  const pulse = usePulse()
  const location = useLocation()
  const [params, setParams] = useSearchParams()
  const inviteOpen = params.get("invita") === "1"

  const clients = useLoad(() => api<{ clients: Client[] }>("/api/clients").then((result) => result.clients || []))
  const invites = useLoad(() => api<{ invites: Invite[] }>("/api/clients/invites").then((result) => result.invites || []))

  const [query, setQuery] = useState("")
  const [email, setEmail] = useState("")
  const [formError, setFormError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [created, setCreated] = useState<{ email: string; url: string } | null>(null)
  const [listError, setListError] = useState<string | null>(null)
  /** A link the browser would not copy by itself, shown so it can be copied by hand. */
  const [manual, setManual] = useState<{ id: number; url: string } | null>(null)
  const [copied, flashCopied] = useFlash()
  const emailInput = useRef<HTMLInputElement>(null)

  const all = clients.data || []
  const openInvites = invites.data || []

  // Clients with something waiting come first; the rest keep the newest-first order.
  const sorted = [...all].sort((a, b) => Number(waiting(b) > 0) - Number(waiting(a) > 0))
  const needle = query.trim().toLowerCase()
  const shown = needle ? sorted.filter((client) => `${client.name || ""} ${client.email}`.toLowerCase().includes(needle)) : sorted

  // The link from "Azi" (#invitatii) lands on the invitations, once both lists have their final height.
  const jumped = useRef(false)
  useEffect(() => {
    if (jumped.current || location.hash !== "#invitatii" || clients.data === null || invites.data === null) return
    jumped.current = true
    document.getElementById("invitatii")?.scrollIntoView({ block: "start" })
  }, [location.hash, clients.data, invites.data])

  function setInviteOpen(open: boolean) {
    const next = new URLSearchParams(params)
    if (open) next.set("invita", "1")
    else next.delete("invita")
    setParams(next, { replace: true })
    if (!open) {
      setFormError(null)
      setCreated(null)
    }
  }

  function startInvite(prefill = "") {
    setEmail(prefill)
    setCreated(null)
    setFormError(null)
    // Focus brings the form into view: directly when it is open, through autoFocus when it opens now.
    if (inviteOpen) emailInput.current?.focus()
    else setInviteOpen(true)
  }

  async function createInvite(event: FormEvent) {
    event.preventDefault()
    const address = email.trim().toLowerCase()
    if (!address) {
      setFormError("Scrie adresa de e-mail a clientului.")
      return
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) {
      setFormError("Adresa nu pare completă. Verifică să aibă @ și un domeniu, de exemplu nume@firma.ro.")
      return
    }
    if (all.some((client) => client.email.toLowerCase() === address)) {
      setFormError("Există deja un cont de client cu această adresă.")
      return
    }
    if (openInvites.some((invite) => !invite.expired && invite.email.toLowerCase() === address)) {
      setFormError("Ai deja o invitație valabilă pentru această adresă. O găsești mai jos, la Invitații deschise.")
      return
    }
    setBusy(true)
    setFormError(null)
    try {
      const result = await api<{ inviteUrl: string }>("/api/clients/invites", { method: "POST", body: { email: address } })
      setCreated({ email: address, url: result.inviteUrl })
      setEmail("")
      invites.reload()
      pulse.reload()
    } catch (err) {
      setFormError(errorText(err))
    } finally {
      setBusy(false)
    }
  }

  async function copyLink(key: string, url: string, inviteId?: number) {
    const done = await copyText(url)
    if (done) {
      flashCopied(key)
      setManual(null)
    } else if (inviteId !== undefined) {
      setManual({ id: inviteId, url })
    }
  }

  async function revoke(invite: Invite) {
    setListError(null)
    try {
      await api(`/api/clients/invites/${invite.id}`, { method: "DELETE" })
      invites.reload()
      pulse.reload()
    } catch (err) {
      setListError(errorText(err))
      invites.reload()
    }
  }

  return (
    <Page>
      <TitleBlock
        code="A-02"
        title="Clienți"
        subtitle="Toți clienții, cu etapa la care a ajuns proiectul fiecăruia și ce așteaptă un răspuns de la tine."
        cells={[
          { label: "Clienți", value: clients.data ? all.length : "—" },
          { label: "În lucru", value: clients.data ? all.filter(inWork).length : "—" },
          { label: "Invitații deschise", value: invites.data ? openInvites.length : "—" },
        ]}
        actions={
          <Button variant="primary" icon={UserPlus} onClick={() => startInvite()}>
            Invită un client
          </Button>
        }
      />

      {inviteOpen && (
        <Sheet
          id="invita"
          title="Invită un client"
          actions={
            <Button variant="ghost" size="sm" onClick={() => setInviteOpen(false)}>
              Închide
            </Button>
          }
        >
          <form className="bp-adm-inline max-w-3xl" onSubmit={createInvite} noValidate>
            <Field
              label="E-mailul clientului"
              hint="Primești un link pe care i-l trimiți tu clientului, pe e-mail sau pe WhatsApp. Linkul e valabil 7 zile; nu pleacă niciun e-mail automat."
              error={formError}
            >
              {(control) => (
                <Input
                  {...control}
                  ref={emailInput}
                  type="email"
                  autoFocus
                  autoComplete="off"
                  placeholder="nume@firma.ro"
                  value={email}
                  onChange={(event) => {
                    setEmail(event.target.value)
                    if (formError) setFormError(null)
                  }}
                />
              )}
            </Field>
            <Button type="submit" variant="primary" loading={busy}>
              Creează invitația
            </Button>
          </form>

          {created && (
            <Notice tone="ok" title={`Invitația pentru ${created.email} e gata`} className="mt-4">
              Trimite-i clientului linkul de mai jos. După ce își alege parola, apare în lista de clienți.
              <div className="bp-adm-copy">
                <Input readOnly value={created.url} aria-label="Linkul de invitație" onFocus={(event) => event.currentTarget.select()} />
                <Button icon={Copy} onClick={() => void copyLink("nou", created.url)}>
                  {copied === "nou" ? "Link copiat" : "Copiază linkul"}
                </Button>
              </div>
            </Notice>
          )}
        </Sheet>
      )}

      <Sheet title="Toți clienții" count={clients.data ? shown.length : undefined} flush>
        <div className="border-b border-[var(--bp-rule-2)] p-4">
          <Field label="Caută un client" className="max-w-sm">
            {(control) => <Input {...control} type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="nume sau e-mail" />}
          </Field>
        </div>
        <Loaded state={clients} rows={6}>
          {() =>
            all.length === 0 ? (
              <Empty
                title="Încă nu ai niciun client"
                action={
                  <Button size="sm" icon={UserPlus} onClick={() => startInvite()}>
                    Invită un client
                  </Button>
                }
              >
                Trimite o invitație: clientul își creează contul, iar aici îi urmărești proiectul, site-urile, contractele și mesajele.
              </Empty>
            ) : shown.length === 0 ? (
              <Empty
                title="Niciun client nu se potrivește"
                action={
                  <Button size="sm" onClick={() => setQuery("")}>
                    Șterge căutarea
                  </Button>
                }
              >
                Niciun nume și niciun e-mail nu conține „{query.trim()}”.
              </Empty>
            ) : (
              <DataTable caption="Toți clienții" columns={columns} rows={shown} rowKey={(client) => client.id} rowHref={(client) => `/admin/clients/${client.id}`} />
            )
          }
        </Loaded>
      </Sheet>

      <Sheet id="invitatii" title="Invitații deschise" count={invites.data ? openInvites.length : undefined} flush>
        {listError && (
          <div className="p-4">
            <Notice tone="bad">{listError}</Notice>
          </div>
        )}
        <Loaded state={invites} rows={2}>
          {() =>
            openInvites.length === 0 ? (
              <Empty title="Nicio invitație în așteptare">
                Invitațiile trimise și încă nefolosite stau aici, ca să le poți copia din nou linkul sau să le retragi.
              </Empty>
            ) : (
              <ul className="bp-rows">
                {openInvites.map((invite) => (
                  <li key={invite.id}>
                    <div className="bp-row bp-row--stack">
                      <div className="bp-row-main">
                        <span className="bp-row-title break-all">{invite.email}</span>
                        <span className="bp-row-meta">
                          trimisă {fmtAgo(invite.created_at)}
                          {invite.expired ? "" : ` · expiră ${fmtUntil(invite.expires_at)}`}
                        </span>
                      </div>
                      {invite.expired && <Status tone="bad">expirată</Status>}
                      <div className="bp-actions">
                        {invite.expired ? (
                          <Button size="sm" onClick={() => startInvite(invite.email)}>
                            Trimite alta
                          </Button>
                        ) : (
                          <Button size="sm" icon={Copy} onClick={() => void copyLink(`invitatie-${invite.id}`, invite.inviteUrl, invite.id)}>
                            {copied === `invitatie-${invite.id}` ? "Link copiat" : "Copiază linkul"}
                          </Button>
                        )}
                        <ConfirmButton label="Retrage" confirmLabel="Da, retrage" question="Retragi invitația?" onConfirm={() => revoke(invite)} />
                      </div>
                    </div>
                    {manual?.id === invite.id && (
                      <div className="px-4 pb-4">
                        <Field label="Copiază linkul de aici" hint="Nu l-am putut copia automat. Selectează-l și copiază-l cu Ctrl+C.">
                          {(control) => <Input {...control} readOnly value={manual.url} className="bp-mono" onFocus={(event) => event.currentTarget.select()} />}
                        </Field>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )
          }
        </Loaded>
        <span className="sr-only" role="status">
          {copied ? "Link copiat" : ""}
        </span>
      </Sheet>
    </Page>
  )
}

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react"
import { Link, useSearchParams } from "react-router-dom"
import { Copy, Download, FilePlus2, Send } from "lucide-react"
import { api } from "@/lib/api"
import { contractPdfName, downloadFile } from "@/components/dashboard/download"
import { clientLabel, errorText, fmtDateShort } from "@/components/dashboard/format"
import {
  Button,
  ConfirmButton,
  DataTable,
  Empty,
  Field,
  LinkButton,
  Loaded,
  Mono,
  Notice,
  Page,
  Panel,
  Segmented,
  Select,
  Sheet,
  Status,
  TitleBlock,
  copyText,
  useFlash,
  type Column,
  type Tone,
} from "@/components/dashboard/kit"
import { usePulse } from "@/components/dashboard/pulse"
import { useLoad, type LoadState } from "@/components/dashboard/use-load"
import { ContractsTabs } from "./contracts-tabs"

type Contract = {
  id: number
  contract_number: string | null
  template_title: string
  client_id: number | null
  client_name: string | null
  client_email: string | null
  package_name_ro: string | null
  status: "pending" | "signed" | "disabled"
  created_at: string
  signed_at: string | null
}

type Client = { id: number; email: string; name: string | null }
type Template = { id: number; title: string; nickname?: string | null }
type Pkg = { id: number; name_ro: string }
type ClientPackage = { id: number; status: string; package_id: number }
type SignatureRow = { id: number; is_default: boolean; has_image: boolean }

type Choices = {
  clients: Client[]
  templates: Template[]
  packages: Pkg[]
  /** null when the list of signatures could not be read: then nothing is said about it. */
  hasSignature: boolean | null
}

type Filter = "toate" | "asteptare" | "semnate" | "retrase"

const FILTER_STATUS: Record<Exclude<Filter, "toate">, Contract["status"]> = {
  asteptare: "pending",
  semnate: "signed",
  retrase: "disabled",
}

const STATUS_VIEW: Record<Contract["status"], { tone: Tone; label: string }> = {
  pending: { tone: "wait", label: "așteaptă semnătura" },
  signed: { tone: "ok", label: "semnat" },
  disabled: { tone: "neutral", label: "retras" },
}

function contractName(contract: Contract) {
  return contract.contract_number ? `Contractul ${contract.contract_number}` : "Contractul"
}

export function AdminContractsManagePage() {
  const pulse = usePulse()
  const [params, setParams] = useSearchParams()
  const panelOpen = params.get("nou") === "1"
  const presetClient = params.get("client") || ""

  const contracts = useLoad(() => api<{ contracts: Contract[] }>("/api/contracts").then((result) => result.contracts || []))
  const choices = useLoad<Choices>(async () => {
    const [clients, templates, packages, signatures] = await Promise.all([
      api<{ clients: Client[] }>("/api/clients").then((result) => result.clients || []),
      api<{ templates: Template[] }>("/api/contracts/templates").then((result) => result.templates || []),
      api<{ packages: Pkg[] }>("/api/packages").then((result) => result.packages || []),
      api<{ signatures: SignatureRow[] }>("/api/contracts/signatures")
        .then((result) => (result.signatures || []).some((signature) => signature.has_image))
        .catch(() => null),
    ])
    return { clients, templates, packages, hasSignature: signatures }
  })

  const [filter, setFilter] = useState<Filter>("toate")
  const [clientFilter, setClientFilter] = useState("toti")
  const [sent, setSent] = useState<{ number: string | null; signUrl: string } | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [downloading, setDownloading] = useState<number | null>(null)
  const [flash, showFlash] = useFlash()
  const [copyNote, showCopyNote] = useFlash()

  const all = contracts.data || []
  const pending = all.filter((contract) => contract.status === "pending").length
  const signed = all.filter((contract) => contract.status === "signed").length

  const shown = all.filter((contract) => {
    if (filter !== "toate" && contract.status !== FILTER_STATUS[filter]) return false
    if (clientFilter !== "toti" && String(contract.client_id) !== clientFilter) return false
    return true
  })

  // Clients that have at least one contract, for the filter.
  const clientsWithContracts = Array.from(
    new Map(
      all
        .filter((contract) => contract.client_id !== null)
        .map((contract) => [contract.client_id as number, clientLabel(contract)])
    )
  ).sort((a, b) => a[1].localeCompare(b[1], "ro"))

  // The panel's Escape and focus handling restarts whenever its onClose changes, so this one must stay the same function.
  const paramsRef = useRef({ params, setParams })
  useEffect(() => {
    paramsRef.current = { params, setParams }
  })
  const closePanel = useCallback(() => {
    const next = new URLSearchParams(paramsRef.current.params)
    next.delete("nou")
    next.delete("client")
    paramsRef.current.setParams(next, { replace: true })
  }, [])

  function openPanel() {
    const next = new URLSearchParams(params)
    next.set("nou", "1")
    setParams(next)
  }

  async function downloadPdf(contract: Contract) {
    setActionError(null)
    setDownloading(contract.id)
    try {
      await downloadFile(`/api/contracts/${contract.id}/pdf`, contractPdfName(contract.contract_number, contract.id))
    } catch (error) {
      setActionError(errorText(error, "Nu am putut descărca PDF-ul. Încearcă din nou."))
    } finally {
      setDownloading(null)
    }
  }

  async function withdraw(contract: Contract) {
    setActionError(null)
    try {
      await api(`/api/contracts/${contract.id}/cancel`, { method: "POST" })
      showFlash(`${contractName(contract)} a fost retras. Clientul nu îl mai poate semna.`)
      contracts.reload()
      pulse.reload()
    } catch (error) {
      setActionError(errorText(error, "Nu am putut retrage contractul. Încearcă din nou."))
    }
  }

  const columns: Column<Contract>[] = [
    {
      key: "numar",
      header: "Număr",
      cell: (contract) => (
        <span className="bp-ctr-cell">
          <Mono className="font-semibold">{contract.contract_number || `#${contract.id}`}</Mono>
          <span className="bp-note">{contract.template_title}</span>
        </span>
      ),
    },
    {
      key: "client",
      header: "Client",
      cell: (contract) =>
        contract.client_id ? (
          <Link to={`/admin/clients/${contract.client_id}?tab=contracte`} className="bp-link">
            {clientLabel(contract)}
          </Link>
        ) : (
          <span className="bp-ink-3">client șters</span>
        ),
    },
    {
      key: "pachet",
      header: "Pachet",
      cell: (contract) => contract.package_name_ro || <span className="bp-ink-3">fără pachet</span>,
    },
    {
      key: "stare",
      header: "Stare",
      cell: (contract) => <Status tone={STATUS_VIEW[contract.status].tone}>{STATUS_VIEW[contract.status].label}</Status>,
    },
    {
      key: "trimis",
      header: "Trimis",
      align: "num",
      cell: (contract) => fmtDateShort(contract.created_at),
    },
    {
      key: "semnat",
      header: "Semnat",
      align: "num",
      cell: (contract) => (contract.signed_at ? fmtDateShort(contract.signed_at) : "—"),
    },
    {
      key: "actiuni",
      header: "",
      align: "end",
      bare: true,
      cell: (contract) =>
        contract.status === "signed" ? (
          <Button size="sm" icon={Download} loading={downloading === contract.id} onClick={() => downloadPdf(contract)} aria-label={`Descarcă PDF-ul pentru ${contractName(contract).toLowerCase()}`}>
            PDF
          </Button>
        ) : contract.status === "pending" ? (
          <ConfirmButton label="Retrage" confirmLabel="Da, retrage" question="Retragi contractul?" onConfirm={() => withdraw(contract)} />
        ) : null,
    },
  ]

  return (
    <Page>
      <TitleBlock
        code="A-04"
        title="Contracte"
        subtitle="Trimite un contract la semnat, vezi cine a semnat și descarcă exemplarul semnat."
        cells={[
          { label: "În așteptare", value: contracts.data ? pending : "—", tone: pending > 0 ? "wait" : undefined },
          { label: "Semnate", value: contracts.data ? signed : "—" },
        ]}
        actions={
          <Button variant="primary" icon={FilePlus2} onClick={openPanel}>
            Contract nou
          </Button>
        }
      />
      <ContractsTabs />

      {sent && (
        <Notice
          tone="ok"
          title={sent.number ? `Contractul ${sent.number} a plecat spre client` : "Contractul a plecat spre client"}
          action={
            <span className="bp-actions">
              <Button
                size="sm"
                icon={Copy}
                onClick={async () => {
                  const ok = await copyText(sent.signUrl)
                  showCopyNote(ok ? "Linkul de semnare a fost copiat." : "Linkul nu a putut fi copiat de aici. Clientul îl are în e-mail și în contul lui.")
                }}
              >
                Copiază linkul de semnare
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setSent(null)}>
                Am înțeles
              </Button>
            </span>
          }
        >
          {copyNote || "Clientul a primit linkul de semnare pe e-mail și îl găsește și în contul lui, la Contracte."}
        </Notice>
      )}

      <Sheet
        title="Contracte"
        count={contracts.data ? shown.length : undefined}
        flush
        actions={
          <Segmented<Filter>
            label="Arată"
            value={filter}
            onChange={setFilter}
            options={[
              { id: "toate", label: "Toate" },
              { id: "asteptare", label: "În așteptare" },
              { id: "semnate", label: "Semnate" },
              { id: "retrase", label: "Retrase" },
            ]}
          />
        }
      >
        {clientsWithContracts.length > 1 && (
          <div className="bp-ctr-filters">
            <Field label="Client">
              {(control) => (
                <Select {...control} value={clientFilter} onChange={(event) => setClientFilter(event.target.value)}>
                  <option value="toti">Toți clienții</option>
                  {clientsWithContracts.map(([id, label]) => (
                    <option key={id} value={String(id)}>
                      {label}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
          </div>
        )}
        {(actionError || flash) && (
          <div className="bp-ctr-inline-notice">
            {actionError ? <Notice tone="bad">{actionError}</Notice> : <Notice tone="ok">{flash}</Notice>}
          </div>
        )}
        <Loaded state={contracts} rows={5}>
          {() =>
            shown.length === 0 ? (
              all.length === 0 ? (
                <Empty
                  title="Niciun contract încă"
                  action={
                    <Button size="sm" variant="primary" icon={FilePlus2} onClick={openPanel}>
                      Contract nou
                    </Button>
                  }
                >
                  Alegi clientul, pachetul și șablonul, iar clientul primește pe e-mail linkul de semnare. Aici vezi apoi cine a semnat și cine nu.
                </Empty>
              ) : (
                <Empty title="Niciun contract nu se potrivește">Schimbă filtrul de sus sau alege „Toți clienții” ca să vezi din nou toate contractele.</Empty>
              )
            ) : (
              <DataTable caption="Contracte" columns={columns} rows={shown} rowKey={(contract) => contract.id} />
            )
          }
        </Loaded>
      </Sheet>

      <p className="bp-note">
        Un contract retras nu mai poate fi semnat, iar pachetul legat de el nu mai așteaptă semnătura. Contractele semnate nu se pot retrage.
      </p>

      {panelOpen && (
        <NewContractPanel
          choices={choices}
          presetClient={presetClient}
          onClose={closePanel}
          onSent={(result) => {
            setSent(result)
            setActionError(null)
            closePanel()
            contracts.reload()
            pulse.reload()
          }}
        />
      )}
    </Page>
  )
}

function NewContractPanel({
  choices,
  presetClient,
  onClose,
  onSent,
}: {
  choices: LoadState<Choices>
  presetClient: string
  onClose: () => void
  onSent: (result: { number: string | null; signUrl: string }) => void
}) {
  const clients = choices.data?.clients || []
  const templates = choices.data?.templates || []
  const packages = choices.data?.packages || []

  // Only what the person picked is kept; until then the address (?client=) or the only template decides.
  const [clientChoice, setClientChoice] = useState<string | null>(null)
  const [packageId, setPackageId] = useState("")
  const [templateChoice, setTemplateChoice] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const clientId = clientChoice ?? (clients.some((client) => String(client.id) === presetClient) ? presetClient : "")
  const templateId = templateChoice ?? (templates.length === 1 ? String(templates[0].id) : "")

  const clientPackages = useLoad<ClientPackage[] | null>(
    () => (clientId ? api<{ packages: ClientPackage[] }>(`/api/clients/${clientId}/packages`).then((result) => result.packages || []) : Promise.resolve(null)),
    [clientId]
  )
  const packagesKnown = Boolean(clientId) && !clientPackages.loading && clientPackages.data !== null
  const waitingIds = new Set(
    packagesKnown ? (clientPackages.data || []).filter((entry) => entry.status === "pending_signature").map((entry) => String(entry.package_id)) : []
  )
  const waitingPackages = packages.filter((pkg) => waitingIds.has(String(pkg.id)))
  const otherPackages = packages.filter((pkg) => !waitingIds.has(String(pkg.id)))

  const canSend = Boolean(clientId && packageId && templateId)

  async function send(event: FormEvent) {
    event.preventDefault()
    if (!canSend || busy) return
    setBusy(true)
    setError(null)
    try {
      const result = await api<{ signUrl: string; invite?: { contract_number?: string | null } }>("/api/contracts/generate", {
        method: "POST",
        body: {
          clientId: Number.parseInt(clientId, 10),
          packageId: Number.parseInt(packageId, 10),
          templateId: Number.parseInt(templateId, 10),
        },
      })
      onSent({ number: result.invite?.contract_number || null, signUrl: result.signUrl })
    } catch (err) {
      setError(errorText(err, "Contractul nu a putut fi generat. Încearcă din nou."))
      setBusy(false)
    }
  }

  const formId = "contract-nou"

  return (
    <Panel
      open
      onClose={onClose}
      title="Contract nou"
      description="Alege clientul, pachetul și șablonul. Clientul primește pe e-mail linkul de semnare."
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            Renunță
          </Button>
          <Button type="submit" form={formId} variant="primary" icon={Send} loading={busy} disabled={!canSend}>
            Generează și trimite
          </Button>
        </>
      }
    >
      <Loaded state={choices} rows={3} padded>
        {(data) => (
          <form id={formId} className="bp-form" onSubmit={send}>
            {data.clients.length === 0 && (
              <Notice
                tone="wait"
                title="Nu ai niciun client încă"
                action={
                  <LinkButton to="/admin/clients?invita=1" size="sm">
                    Invită un client
                  </LinkButton>
                }
              >
                Un contract se trimite unui client care are deja cont.
              </Notice>
            )}
            {data.templates.length === 0 && (
              <Notice
                tone="wait"
                title="Nu ai niciun șablon de contract"
                action={
                  <LinkButton to="/admin/contracts/templates/new" size="sm">
                    Fă un șablon
                  </LinkButton>
                }
              >
                Șablonul este textul contractului. Fără el nu ai ce trimite.
              </Notice>
            )}
            {data.hasSignature === false && (
              <Notice
                tone="wait"
                title="Nu ai salvat semnătura ta"
                action={
                  <LinkButton to="/admin/contracts/signature" size="sm">
                    Adaugă semnătura
                  </LinkButton>
                }
              >
                Poți trimite contractul, dar exemplarul semnat va purta doar semnătura clientului.
              </Notice>
            )}

            <Field label="Client">
              {(control) => (
                <Select {...control} value={clientId} onChange={(event) => setClientChoice(event.target.value)} required>
                  <option value="">Alege clientul</option>
                  {data.clients.map((client) => (
                    <option key={client.id} value={String(client.id)}>
                      {client.name ? `${client.name} (${client.email})` : client.email}
                    </option>
                  ))}
                </Select>
              )}
            </Field>

            <Field
              label="Pachet"
              hint={
                packagesKnown && packageId && !waitingIds.has(packageId)
                  ? "Pachetul acesta nu este atribuit clientului, așa că semnarea contractului nu îl pornește. Îl atribui din pagina clientului, apoi trimiți contractul."
                  : "Dacă pachetul este atribuit clientului și așteaptă semnătura, semnarea contractului îl pornește."
              }
            >
              {(control) => (
                <Select {...control} value={packageId} onChange={(event) => setPackageId(event.target.value)} required>
                  <option value="">Alege pachetul</option>
                  {waitingPackages.length > 0 ? (
                    <>
                      <optgroup label="Atribuite clientului, de semnat">
                        {waitingPackages.map((pkg) => (
                          <option key={pkg.id} value={String(pkg.id)}>
                            {pkg.name_ro}
                          </option>
                        ))}
                      </optgroup>
                      <optgroup label="Celelalte pachete">
                        {otherPackages.map((pkg) => (
                          <option key={pkg.id} value={String(pkg.id)}>
                            {pkg.name_ro}
                          </option>
                        ))}
                      </optgroup>
                    </>
                  ) : (
                    data.packages.map((pkg) => (
                      <option key={pkg.id} value={String(pkg.id)}>
                        {pkg.name_ro}
                      </option>
                    ))
                  )}
                </Select>
              )}
            </Field>

            <Field label="Șablon de contract">
              {(control) => (
                <Select {...control} value={templateId} onChange={(event) => setTemplateChoice(event.target.value)} required>
                  <option value="">Alege șablonul</option>
                  {data.templates.map((template) => (
                    <option key={template.id} value={String(template.id)}>
                      {template.nickname ? `${template.title} (${template.nickname})` : template.title}
                    </option>
                  ))}
                </Select>
              )}
            </Field>

            {error && <Notice tone="bad">{error}</Notice>}
            <p className="bp-note">Numărul contractului se dă singur, în ordine.</p>
          </form>
        )}
      </Loaded>
    </Panel>
  )
}

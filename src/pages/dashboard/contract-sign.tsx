import { useId, useState, type FormEvent } from "react"
import { Link, useParams } from "react-router-dom"
import { Download, FileSignature } from "lucide-react"
import { api, ApiError } from "@/lib/api"
import { mergeContractContent } from "@/lib/contract-content"
import { ContractContentPreview } from "@/components/dashboard/contract-content-preview"
import { contractPdfName, downloadFile } from "@/components/dashboard/download"
import { errorText, fmtDateTime } from "@/components/dashboard/format"
import { Button, Field, Input, LinkButton, Loaded, Notice, Page, Sheet, TitleBlock } from "@/components/dashboard/kit"
import { usePulse } from "@/components/dashboard/pulse"
import { SignaturePad } from "@/components/dashboard/signature-pad"
import { useLoad } from "@/components/dashboard/use-load"

type ContractDetail = {
  id: number
  contract_number: string | null
  title: string
  raw_text: string
  fields: { key?: string; name?: string; label?: string; type?: string }[] | null
  client_name?: string | null
  client_email?: string | null
  already_signed: boolean
  signed_at?: string | null
}

/** Either the contract, or the reason it cannot be opened any more (withdrawn or removed). */
type Opened = { contract: ContractDetail; gone?: undefined } | { gone: string; contract?: undefined }

type ContractField = { key: string; label: string; type: string }

const BACK = { to: "/dashboard/contracts", label: "Contracte" }
const INPUT_TYPES = new Set(["text", "email", "tel", "date", "number"])

function fieldsOf(contract: ContractDetail): ContractField[] {
  return (contract.fields || []).flatMap((field) => {
    const key = field.key || field.name
    return key ? [{ key, label: field.label || field.name || key, type: INPUT_TYPES.has(field.type || "") ? (field.type as string) : "text" }] : []
  })
}

export function DashboardContractSignPage() {
  const { id } = useParams<{ id: string }>()
  const pulse = usePulse()
  const signatureLabelId = useId()

  const state = useLoad<Opened>(async () => {
    try {
      const result = await api<{ contract: ContractDetail }>(`/api/portal/contracts/${id}`)
      return { contract: result.contract }
    } catch (error) {
      // A withdrawn or missing contract is an answer, not a failure worth retrying.
      if (error instanceof ApiError && (error.status === 400 || error.status === 404)) return { gone: errorText(error) }
      throw error
    }
  }, [id])

  const [edits, setEdits] = useState<Record<string, string>>({})
  const [signature, setSignature] = useState("")
  const [consent, setConsent] = useState(false)
  const [problems, setProblems] = useState<{ signature?: string; consent?: string }>({})
  const [failure, setFailure] = useState<string | null>(null)
  const [signing, setSigning] = useState(false)
  const [justSigned, setJustSigned] = useState(false)
  const [downloading, setDownloading] = useState(false)
  const [downloadError, setDownloadError] = useState<string | null>(null)

  const opened = state.data

  if (!opened) {
    return (
      <Page>
        <TitleBlock code="C-04" title="Contract" back={BACK} />
        <Sheet flush>
          <Loaded state={state} rows={5}>
            {() => null}
          </Loaded>
        </Sheet>
      </Page>
    )
  }

  if (opened.gone !== undefined) {
    return (
      <Page>
        <TitleBlock code="C-04" title="Contract" back={BACK} />
        <Notice
          tone="wait"
          title="Acest contract nu mai poate fi deschis"
          action={
            <LinkButton to="/dashboard/contracts" size="sm">
              Înapoi la contracte
            </LinkButton>
          }
        >
          {opened.gone} Dacă ai nelămuriri, scrie-ne din pagina Mesaje.
        </Notice>
      </Page>
    )
  }

  const contract = opened.contract

  if (contract.already_signed || justSigned) {
    const downloadPdf = async () => {
      setDownloading(true)
      setDownloadError(null)
      try {
        await downloadFile(`/api/portal/contracts/${contract.id}/pdf`, contractPdfName(contract.contract_number, contract.id))
      } catch (error) {
        setDownloadError(errorText(error, "Nu am putut descărca contractul. Încearcă din nou."))
      } finally {
        setDownloading(false)
      }
    }
    return (
      <Page>
        <TitleBlock
          code="C-04"
          title={contract.title}
          back={BACK}
          cells={[
            { label: "Număr", value: contract.contract_number || "—" },
            { label: "Stare", value: "Semnat", tone: "ok" },
            { label: "Semnat la", value: fmtDateTime(contract.signed_at) },
          ]}
        />
        <Sheet title="Contract semnat">
          <div className="bp-form">
            <Notice tone="ok" title={justSigned ? "Mulțumim, contractul este semnat" : "Acest contract este semnat"}>
              Îl poți descărca oricând ca PDF, de aici sau din pagina Contracte. Nu mai ai nimic de făcut pentru el.
            </Notice>
            {downloadError && <Notice tone="bad">{downloadError}</Notice>}
            <div className="bp-actions">
              <Button variant="primary" icon={Download} loading={downloading} onClick={downloadPdf}>
                Descarcă PDF
              </Button>
              <LinkButton to="/dashboard/contracts">Înapoi la contracte</LinkButton>
            </div>
          </div>
        </Sheet>
      </Page>
    )
  }

  const fields = fieldsOf(contract)
  const values: Record<string, string> = {}
  for (const field of fields) {
    if (field.key === "client_name") values[field.key] = contract.client_name || ""
    if (field.key === "client_email") values[field.key] = contract.client_email || ""
  }
  Object.assign(values, edits)

  // In the text, a field not filled in yet shows as a blank line, never as its code.
  const shown: Record<string, string> = { ...values }
  for (const field of fields) {
    if (!(shown[field.key] || "").trim()) shown[field.key] = "__________"
  }
  const preview = mergeContractContent(contract.raw_text, shown, {
    name: contract.client_name || undefined,
    email: contract.client_email || undefined,
  })
  const emptyFields = fields.filter((field) => !(values[field.key] || "").trim())
  const signStep = fields.length > 0 ? 3 : 2

  async function sign(event: FormEvent) {
    event.preventDefault()
    const found = {
      signature: signature ? undefined : "Desenează semnătura în chenarul de mai sus.",
      consent: consent ? undefined : "Bifează acordul ca să poți semna.",
    }
    setProblems(found)
    if (found.signature || found.consent) return

    setSigning(true)
    setFailure(null)
    try {
      await api(`/api/portal/contracts/${id}/sign`, {
        method: "POST",
        body: { filled_fields: values, signature_data: signature, electronic_consent: true },
      })
      setJustSigned(true)
      pulse.reload()
      state.reload()
    } catch (error) {
      // Signed meanwhile (another tab, a double press): show the signed contract instead of an error.
      if (error instanceof ApiError && error.message === "Contract already signed") state.reload()
      else setFailure(errorText(error, "Încearcă din nou peste puțin."))
    } finally {
      setSigning(false)
    }
  }

  return (
    <Page>
      <TitleBlock
        code="C-04"
        title={contract.title}
        subtitle={
          fields.length > 0
            ? "Citește contractul, completează datele cerute și semnează. Durează câteva minute."
            : "Citește contractul și semnează. Durează câteva minute."
        }
        back={BACK}
        cells={[
          { label: "Număr", value: contract.contract_number || "—" },
          { label: "Stare", value: "De semnat", tone: "wait" },
        ]}
      />

      <form onSubmit={sign} noValidate className="bp-cols bp-cols--main-side">
        <Sheet
          title="1. Citește contractul"
          flush
          footer={
            <p className="bp-note">
              Derulează în chenar ca să citești tot.{fields.length > 0 ? " Datele pe care le completezi apar direct în text." : ""}
            </p>
          }
        >
          <div className="bp-cl-paper" tabIndex={0} role="region" aria-label="Textul contractului" data-lenis-prevent>
            <ContractContentPreview content={preview} />
          </div>
        </Sheet>

        <div className="bp-stack">
          {fields.length > 0 && (
            <Sheet title="2. Completează datele">
              <div className="bp-form">
                {fields.map((field) => (
                  <Field key={field.key} label={field.label}>
                    {(control) => (
                      <Input
                        {...control}
                        type={field.type}
                        value={values[field.key] ?? ""}
                        onChange={(event) => setEdits((previous) => ({ ...previous, [field.key]: event.target.value }))}
                      />
                    )}
                  </Field>
                ))}
              </div>
            </Sheet>
          )}

          <Sheet title={`${signStep}. Semnează`}>
            <div className="bp-form">
              <div className="bp-field" role="group" aria-labelledby={signatureLabelId}>
                <span id={signatureLabelId} className="bp-field-label">
                  Semnătura ta
                </span>
                <SignaturePad
                  onCapture={(dataUrl) => {
                    setSignature(dataUrl)
                    setProblems((previous) => ({ ...previous, signature: undefined }))
                  }}
                />
                <span className="bp-field-hint">Semnează cu degetul sau cu mouse-ul, ca pe hârtie.</span>
                {problems.signature && (
                  <span className="bp-field-error" role="alert">
                    {problems.signature}
                  </span>
                )}
              </div>

              <div className="bp-field">
                <label className="bp-check">
                  <input
                    type="checkbox"
                    checked={consent}
                    onChange={(event) => {
                      setConsent(event.target.checked)
                      setProblems((previous) => ({ ...previous, consent: undefined }))
                    }}
                  />
                  <span>
                    Declar că am citit contractul și accept semnarea electronică, conform{" "}
                    <Link to="/terms#semnatura-electronica" target="_blank" rel="noopener noreferrer" className="bp-link">
                      Termenilor și Condițiilor
                    </Link>
                    .
                  </span>
                </label>
                {problems.consent && (
                  <span className="bp-field-error" role="alert">
                    {problems.consent}
                  </span>
                )}
              </div>

              {emptyFields.length > 0 && (
                <Notice tone="wait" title="Ai lăsat date necompletate">
                  {emptyFields.map((field) => field.label).join(", ")}. În contract, locul lor rămâne gol.
                </Notice>
              )}

              {failure && (
                <Notice tone="bad" title="Contractul nu a fost semnat">
                  {failure} Ce ai completat și semnătura au rămas pe pagină. Dacă se repetă, scrie-ne din pagina Mesaje.
                </Notice>
              )}

              <Button type="submit" variant="primary" block icon={FileSignature} loading={signing}>
                Semnează contractul
              </Button>
              <p className="bp-note">După semnare contractul nu mai poate fi schimbat. Îl poți descărca oricând ca PDF.</p>
            </div>
          </Sheet>
        </div>
      </form>
    </Page>
  )
}

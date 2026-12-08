import { useEffect, useState } from "react"
import { useLocation, useNavigate, useParams } from "react-router-dom"
import { Copy, Save } from "lucide-react"
import { api } from "@/lib/api"
import { ContractRichEditor } from "@/components/dashboard/contract-rich-editor"
import { errorText } from "@/components/dashboard/format"
import {
  Button,
  Field,
  Input,
  LoadError,
  Notice,
  Page,
  Sheet,
  SkeletonRows,
  Status,
  Textarea,
  TitleBlock,
  copyText,
  useFlash,
} from "@/components/dashboard/kit"
import { useLoad } from "@/components/dashboard/use-load"
import { ContractsTabs } from "./contracts-tabs"

type FieldDef = { key: string; label?: string; name?: string }

type Template = {
  id: number
  title: string
  nickname: string | null
  raw_text: string
  fields?: FieldDef[] | string
}

const TEMPLATES_PATH = "/admin/contracts/templates"
const BACK = { to: TEMPLATES_PATH, label: "Șabloane" }

/** The words between double braces that the contract fills in by itself. */
const TOKENS: { token: string; meaning: string }[] = [
  { token: "{{client_name}}", meaning: "numele clientului" },
  { token: "{{client_email}}", meaning: "adresa de e-mail a clientului" },
  { token: "{{contract_date}}", meaning: "data la care clientul semnează" },
  { token: "{{provider_name}}", meaning: "Blueprint Studio Works" },
  { token: "{{provider_signature}}", meaning: "locul semnăturii tale, cea salvată la „Semnătura mea”" },
]

function parseFields(raw: FieldDef[] | string | undefined): FieldDef[] {
  if (!raw) return []
  if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw)
      return Array.isArray(parsed) ? parsed : []
    } catch {
      return []
    }
  }
  return raw
}

function fieldsToLines(fields: FieldDef[]) {
  return fields.map((field) => `${field.key}|${field.label || field.name || field.key}`).join("\n")
}

function linesToFields(text: string): FieldDef[] {
  return text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const [key, ...rest] = line.split("|")
      const label = rest.join("|").trim()
      return { key: key.trim(), label: label || key.trim() }
    })
    .filter((field) => field.key)
}

const DEFAULT_RAW = `<p><strong>CONTRACT</strong></p><p>Între Blueprint Studio Works și {{client_name}} ({{client_email}}), la data de {{contract_date}}.</p><p>[Completează clauzele contractului aici.]</p><p>Semnătură client: ___________________</p><p>Semnătură furnizor:<br>{{provider_signature}}</p>`

export function AdminContractTemplateEditorPage() {
  const { id } = useParams<{ id: string }>()
  const isNew = !id || id === "new"
  // Set by the form right after it creates a template and moves to its address.
  const location = useLocation()
  const justCreated = Boolean((location.state as { creat?: boolean } | null)?.creat)

  const template = useLoad<Template | null>(async () => {
    if (isNew) return null
    const result = await api<{ templates: Template[] }>("/api/contracts/templates")
    const found = (result.templates || []).find((entry) => entry.id === Number.parseInt(id!, 10))
    if (!found) throw new Error("Template not found")
    return found
  }, [id, isNew])

  if (isNew) return <TemplateForm key="nou" template={null} justCreated={false} />
  if (template.data && String(template.data.id) === id) return <TemplateForm key={template.data.id} template={template.data} justCreated={justCreated} />

  return (
    <Page>
      <TitleBlock code="A-04" title="Șablon de contract" back={BACK} />
      <ContractsTabs />
      {template.error ? (
        <LoadError message={template.error} onRetry={template.reload} />
      ) : (
        <Sheet title="Textul contractului" flush>
          <div role="status" aria-label="Se încarcă">
            <SkeletonRows rows={5} />
          </div>
        </Sheet>
      )}
    </Page>
  )
}

function TemplateForm({ template, justCreated }: { template: Template | null; justCreated: boolean }) {
  const navigate = useNavigate()
  const isNew = template === null

  const [title, setTitle] = useState(template?.title || "")
  const [nickname, setNickname] = useState(template?.nickname || "")
  const [rawText, setRawText] = useState(template ? template.raw_text || "" : DEFAULT_RAW)
  const [fieldLines, setFieldLines] = useState(template ? fieldsToLines(parseFields(template.fields)) : "")
  const [dirty, setDirty] = useState(false)
  const [saving, setSaving] = useState(false)
  const [titleError, setTitleError] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [saved, showSaved] = useFlash()
  const [copied, showCopied] = useFlash(1800)

  // Closing the tab or reloading with unsaved text asks first.
  useEffect(() => {
    if (!dirty) return
    const warn = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener("beforeunload", warn)
    return () => window.removeEventListener("beforeunload", warn)
  }, [dirty])

  const savedNote = saved || (justCreated && !dirty ? "Salvat" : null)

  function change<T>(setter: (value: T) => void) {
    return (value: T) => {
      setter(value)
      setDirty(true)
    }
  }

  async function save() {
    setError(null)
    setTitleError(null)
    if (!title.trim()) {
      setTitleError("Scrie un titlu, ca să recunoști șablonul în listă.")
      return
    }
    if (!rawText.replace(/<[^>]*>/g, "").trim()) {
      setError("Scrie textul contractului înainte să salvezi.")
      return
    }
    setSaving(true)
    const body = {
      title: title.trim(),
      nickname: nickname.trim() || null,
      raw_text: rawText,
      fields: linesToFields(fieldLines),
    }
    try {
      if (isNew) {
        const result = await api<{ template: { id: number } }>("/api/contracts/templates", { method: "POST", body })
        navigate(`${TEMPLATES_PATH}/${result.template.id}/edit`, { replace: true, state: { creat: true } })
        return
      }
      await api(`/api/contracts/templates/${template.id}`, { method: "PUT", body })
      setDirty(false)
      showSaved("Salvat")
    } catch (err) {
      setError(errorText(err, "Șablonul nu a putut fi salvat. Încearcă din nou."))
    } finally {
      setSaving(false)
    }
  }

  const customFields = linesToFields(fieldLines)

  return (
    <Page>
      <TitleBlock
        code="A-04"
        title={isNew ? "Șablon nou" : title.trim() || "Șablon fără titlu"}
        subtitle="Textul contractului. Ce scrii între acolade duble se completează singur la fiecare contract."
        back={BACK}
        actions={
          <>
            {(savedNote || dirty) && (
              <span className="self-center !flex-none" role="status">
                {dirty ? <Status tone="wait">modificări nesalvate</Status> : <Status tone="ok">{savedNote}</Status>}
              </span>
            )}
            <Button variant="primary" icon={Save} loading={saving} onClick={save}>
              {isNew ? "Salvează șablonul" : "Salvează"}
            </Button>
          </>
        }
      />
      <ContractsTabs />

      {error && <Notice tone="bad">{error}</Notice>}

      <div className="bp-cols bp-cols--main-side">
        <Sheet title="Textul contractului">
          <div className="bp-form">
            <div className="bp-form-row">
              <Field label="Titlu" error={titleError}>
                {(control) => (
                  <Input {...control} value={title} onChange={(event) => change(setTitle)(event.target.value)} placeholder="de exemplu: Contract de realizare site" />
                )}
              </Field>
              <Field label="Notă pentru tine" optional hint="Apare doar în lista ta de șabloane.">
                {(control) => (
                  <Input {...control} value={nickname} onChange={(event) => change(setNickname)(event.target.value)} placeholder="de exemplu: varianta cu mentenanță" />
                )}
              </Field>
            </div>
            <div className="bp-field">
              <span className="bp-field-label">Text</span>
              <ContractRichEditor initialContent={rawText} onChange={change(setRawText)} />
              <span className="bp-field-hint">Poți lipi textul direct din Word: îngroșările, listele și titlurile se păstrează.</span>
            </div>
          </div>
        </Sheet>

        <div className="bp-stack">
          <Sheet title="Se completează singure">
            <p className="bp-note mb-3">Apasă pe un cuvânt ca să îl copiezi, apoi lipește-l în text acolo unde trebuie să apară.</p>
            <ul className="bp-ctr-tokens">
              {TOKENS.map((entry) => (
                <li key={entry.token}>
                  <button
                    type="button"
                    className="bp-ctr-token"
                    onClick={async () => {
                      const ok = await copyText(entry.token)
                      showCopied(ok ? `Am copiat ${entry.token}` : "Nu am putut copia. Selectează cuvântul și copiază-l de mână.")
                    }}
                  >
                    {entry.token}
                    <Copy aria-hidden />
                  </button>
                  <span>{entry.meaning}</span>
                </li>
              ))}
            </ul>
            <p className="bp-note mt-2 min-h-[1.25rem]" role="status">
              {copied}
            </p>
          </Sheet>

          <Sheet title="Completate de client">
            <div className="bp-form">
              <Field
                label="Câmpuri cerute clientului la semnare"
                optional
                hint="Câte un rând pentru fiecare: numele scurt (fără spații), o bară verticală, apoi întrebarea pe care o vede clientul."
              >
                {(control) => (
                  <Textarea
                    {...control}
                    className="bp-ctr-code"
                    value={fieldLines}
                    onChange={(event) => change(setFieldLines)(event.target.value)}
                    placeholder={"nume_firma|Numele firmei\ncui|Codul fiscal (CUI)"}
                    rows={4}
                    spellCheck={false}
                  />
                )}
              </Field>
              {customFields.length > 0 && (
                <p className="bp-note">
                  În text le pui așa:{" "}
                  {customFields.map((field, index) => (
                    <span key={`${field.key}-${index}`}>
                      {index > 0 && ", "}
                      <span className="bp-mono">{`{{${field.key}}}`}</span>
                    </span>
                  ))}
                  . Clientul le completează înainte să semneze.
                </p>
              )}
            </div>
          </Sheet>
        </div>
      </div>

      {!isNew && (
        <p className="bp-note">
          Dacă schimbi șablonul, se schimbă și contractele trimise cu el care nu au fost încă semnate. Contractele semnate rămân așa cum au fost semnate. Un șablon nu se
          poate șterge deocamdată.
        </p>
      )}
    </Page>
  )
}

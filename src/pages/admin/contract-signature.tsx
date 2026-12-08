import { useEffect, useState, type FormEvent } from "react"
import { Save, Trash2 } from "lucide-react"
import { api, getAuthHeaders } from "@/lib/api"
import { SignaturePad } from "@/components/dashboard/signature-pad"
import { errorText, fmtDateShort } from "@/components/dashboard/format"
import { Button, ConfirmButton, Empty, Field, Input, Loaded, Notice, Page, Sheet, Status, TitleBlock, useFlash } from "@/components/dashboard/kit"
import { useLoad } from "@/components/dashboard/use-load"
import { ContractsTabs } from "./contracts-tabs"

type SignatureRow = {
  id: number
  label: string
  is_default: boolean
  has_image: boolean
  created_at: string
  updated_at: string
}

const API_BASE = import.meta.env.VITE_API_URL || "http://localhost:3001"
const DEFAULT_LABEL = "Semnătura mea"

/** The image needs the signed-in session, so it is fetched and shown from memory. */
async function loadSignaturePreview(id: number): Promise<string | null> {
  try {
    const res = await fetch(`${API_BASE}/api/contracts/signatures/${id}/image`, { headers: getAuthHeaders() })
    if (!res.ok) return null
    return URL.createObjectURL(await res.blob())
  } catch {
    return null
  }
}

function shortLabel(label: string) {
  return label.length > 24 ? `${label.slice(0, 23)}…` : label
}

export function AdminContractSignaturePage() {
  const signatures = useLoad(() => api<{ signatures: SignatureRow[] }>("/api/contracts/signatures").then((result) => result.signatures || []))
  const [previews, setPreviews] = useState<Record<number, string>>({})

  const [label, setLabel] = useState(DEFAULT_LABEL)
  const [signatureData, setSignatureData] = useState("")
  const [padKey, setPadKey] = useState(0)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [listError, setListError] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<number | null>(null)
  const [flash, showFlash] = useFlash()

  const rows = signatures.data
  useEffect(() => {
    if (!rows) return
    let alive = true
    const made: string[] = []
    Promise.all(
      rows
        .filter((row) => row.has_image)
        .map(async (row) => {
          const url = await loadSignaturePreview(row.id)
          if (url) made.push(url)
          return [row.id, url] as const
        })
    ).then((entries) => {
      if (!alive) {
        made.forEach((url) => URL.revokeObjectURL(url))
        return
      }
      const next: Record<number, string> = {}
      for (const [id, url] of entries) if (url) next[id] = url
      setPreviews(next)
    })
    return () => {
      alive = false
      made.forEach((url) => URL.revokeObjectURL(url))
    }
  }, [rows])

  const all = rows || []
  const current = all.find((row) => row.is_default) || null

  async function save(event: FormEvent) {
    event.preventDefault()
    if (!signatureData) {
      setFormError("Desenează mai întâi semnătura în casetă.")
      return
    }
    setSaving(true)
    setFormError(null)
    try {
      await api("/api/contracts/signatures", {
        method: "POST",
        body: { label: label.trim() || DEFAULT_LABEL, signature_data: signatureData, is_default: all.length === 0 },
      })
      setSignatureData("")
      setLabel(DEFAULT_LABEL)
      setPadKey((value) => value + 1)
      showFlash(all.length === 0 ? "Semnătura a fost salvată și va fi pusă pe contracte." : "Semnătura a fost salvată.")
      signatures.reload()
    } catch (error) {
      setFormError(errorText(error, "Semnătura nu a putut fi salvată. Încearcă din nou."))
    } finally {
      setSaving(false)
    }
  }

  async function makeDefault(row: SignatureRow) {
    setListError(null)
    setBusyId(row.id)
    try {
      await api(`/api/contracts/signatures/${row.id}`, { method: "PUT", body: { is_default: true } })
      showFlash(`De acum pe contracte se pune „${row.label}”.`)
      signatures.reload()
    } catch (error) {
      setListError(errorText(error, "Nu am putut schimba semnătura folosită. Încearcă din nou."))
    } finally {
      setBusyId(null)
    }
  }

  async function remove(row: SignatureRow) {
    setListError(null)
    try {
      await api(`/api/contracts/signatures/${row.id}`, { method: "DELETE" })
      showFlash(`Am șters „${row.label}”.`)
      signatures.reload()
    } catch (error) {
      setListError(errorText(error, "Semnătura nu a putut fi ștearsă. Încearcă din nou."))
    }
  }

  return (
    <Page>
      <TitleBlock
        code="A-04"
        title="Contracte"
        subtitle="Semnătura ta, pusă pe fiecare contract lângă semnătura clientului, în clipa în care el semnează."
        cells={[
          { label: "Semnături salvate", value: rows ? all.length : "—" },
          {
            label: "Folosită pe contracte",
            value: rows ? (current ? shortLabel(current.label) : "niciuna") : "—",
            tone: rows && !current ? "wait" : undefined,
          },
        ]}
      />
      <ContractsTabs />

      {flash && <Notice tone="ok">{flash}</Notice>}

      <div className="bp-cols bp-cols--main-side">
        <Sheet title="Semnături salvate" count={rows ? all.length : undefined} flush>
          {listError && (
            <div className="bp-ctr-inline-notice">
              <Notice tone="bad">{listError}</Notice>
            </div>
          )}
          <Loaded state={signatures} rows={2}>
            {(list) =>
              list.length === 0 ? (
                <Empty title="Nicio semnătură salvată">
                  Desenează-ți semnătura în caseta „Adaugă o semnătură”. Până atunci, contractele semnate de clienți poartă doar semnătura lor.
                </Empty>
              ) : (
                <ul className="bp-rows">
                  {list.map((row) => (
                    <li key={row.id} className="bp-row bp-row--stack">
                      {previews[row.id] ? (
                        <img src={previews[row.id]} alt={`Semnătura „${row.label}”`} className="bp-ctr-sig" />
                      ) : (
                        <span className="bp-ctr-sig bp-ctr-sig--none" aria-hidden="true" />
                      )}
                      <div className="bp-row-main">
                        <span className="bp-row-title">{row.label}</span>
                        <span className="bp-row-meta">salvată în {fmtDateShort(row.updated_at || row.created_at)}</span>
                      </div>
                      <span className="bp-actions">
                        {row.is_default ? (
                          <Status tone="ok">folosită pe contracte</Status>
                        ) : (
                          <Button size="sm" loading={busyId === row.id} onClick={() => makeDefault(row)}>
                            Folosește-o pe aceasta
                          </Button>
                        )}
                        <ConfirmButton label="Șterge" confirmLabel="Da, șterge" question="Ștergi semnătura?" icon={Trash2} onConfirm={() => remove(row)} />
                      </span>
                    </li>
                  ))}
                </ul>
              )
            }
          </Loaded>
        </Sheet>

        <Sheet title="Adaugă o semnătură">
          <form className="bp-form" onSubmit={save}>
            <Field label="Nume" hint="Ca să o recunoști în listă, de exemplu „Semnătura mea” sau „Administrator”.">
              {(control) => <Input {...control} value={label} onChange={(event) => setLabel(event.target.value)} maxLength={80} />}
            </Field>
            <div className="bp-field">
              <span className="bp-field-label">Semnătura</span>
              <SignaturePad key={padKey} onCapture={setSignatureData} />
            </div>
            {formError && <Notice tone="bad">{formError}</Notice>}
            <div className="bp-actions">
              <Button type="submit" variant="primary" icon={Save} loading={saving} disabled={!signatureData}>
                Salvează semnătura
              </Button>
            </div>
          </form>
        </Sheet>
      </div>

      <p className="bp-note">
        Pe un contract ajunge semnătura marcată „folosită pe contracte” în clipa semnării. Contractele deja semnate păstrează semnătura pe care au primit-o atunci.
      </p>
    </Page>
  )
}

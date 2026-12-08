import { useId, useState, type FormEvent } from "react"
import { Pencil, Save } from "lucide-react"
import { api } from "@/lib/api"
import type { Package } from "@/hooks/use-api"
import { errorText, fmtMoney } from "@/components/dashboard/format"
import {
  Button,
  Empty,
  Field,
  Input,
  LoadError,
  Mono,
  Notice,
  Page,
  Sheet,
  SkeletonRows,
  Status,
  Textarea,
  TitleBlock,
  useFlash,
} from "@/components/dashboard/kit"
import { useLoad } from "@/components/dashboard/use-load"

type PackageChanges = Pick<
  Package,
  "name_ro" | "name_en" | "price" | "description_ro" | "description_en" | "features_ro" | "features_en" | "note_ro" | "note_en" | "is_popular"
>

const PERIOD_WORDS: Record<string, string> = {
  month: "pe lună",
  day: "pe zi",
  year: "pe an",
}

function periodText(period: string | null | undefined) {
  if (!period) return ""
  return PERIOD_WORDS[period] || `pe ${period}`
}

function toLines(text: string) {
  return text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
}

export function AdminPackagesManagePage() {
  const packages = useLoad(() => api<{ packages: Package[] }>("/api/packages").then((result) => result.packages || []))

  const all = packages.data || []
  const plans = all.filter((pkg) => pkg.type === "plan")
  const addons = all.filter((pkg) => pkg.type === "addon")

  function applySaved(id: number, changes: PackageChanges) {
    packages.setData((previous) => (previous ? previous.map((pkg) => (pkg.id === id ? { ...pkg, ...changes } : pkg)) : previous))
  }

  return (
    <Page>
      <TitleBlock
        code="A-06"
        title="Pachete și prețuri"
        subtitle="Numele, prețul și ce include fiecare pachet. Ce salvezi aici apare pe pagina publică de prețuri și în contul clienților."
        cells={[
          { label: "Planuri", value: packages.data ? plans.length : "—" },
          { label: "Servicii suplimentare", value: packages.data ? addons.length : "—" },
        ]}
      />

      {packages.error && <LoadError message={packages.error} onRetry={packages.reload} />}

      <Sheet title="Planuri" count={packages.data ? plans.length : undefined} flush>
        <PackageList
          ready={packages.data !== null}
          failed={Boolean(packages.error)}
          items={plans}
          skeletonRows={4}
          emptyTitle="Niciun plan încă"
          emptyText="Planurile apar aici după ce sunt adăugate în proiect. De aici le schimbi numele, prețul și ce includ."
          onSaved={applySaved}
        />
      </Sheet>

      <Sheet title="Servicii suplimentare" count={packages.data ? addons.length : undefined} flush>
        <PackageList
          ready={packages.data !== null}
          failed={Boolean(packages.error)}
          items={addons}
          skeletonRows={3}
          emptyTitle="Niciun serviciu suplimentar încă"
          emptyText="Serviciile care se adaugă peste un plan, cum ar fi mentenanța, apar aici după ce sunt adăugate în proiect."
          onSaved={applySaved}
        />
      </Sheet>

      <p className="bp-note">
        Site-ul public este în română și în engleză, de aceea fiecare text are două variante. Nimic nu se schimbă până nu apeși „Salvează” la pachetul respectiv.
      </p>
    </Page>
  )
}

/** The two sheets share one load: a failure is said once above them, each sheet shows its rows or its skeleton. */
function PackageList({
  ready,
  failed,
  items,
  skeletonRows,
  emptyTitle,
  emptyText,
  onSaved,
}: {
  ready: boolean
  failed: boolean
  items: Package[]
  skeletonRows: number
  emptyTitle: string
  emptyText: string
  onSaved: (id: number, changes: PackageChanges) => void
}) {
  if (!ready) {
    if (failed) return null
    return (
      <div role="status" aria-label="Se încarcă">
        <SkeletonRows rows={skeletonRows} />
      </div>
    )
  }
  if (items.length === 0) return <Empty title={emptyTitle}>{emptyText}</Empty>
  return (
    <ul className="bp-rows">
      {items.map((pkg) => (
        <PackageRow key={pkg.id} pkg={pkg} onSaved={onSaved} />
      ))}
    </ul>
  )
}

function PackageRow({ pkg, onSaved }: { pkg: Package; onSaved: (id: number, changes: PackageChanges) => void }) {
  const [open, setOpen] = useState(false)
  const [saved, showSaved] = useFlash()
  const formId = useId()
  const period = periodText(pkg.period)

  return (
    <li>
      <div className="bp-row">
        <div className="bp-row-main">
          <span className="bp-row-title">{pkg.name_ro}</span>
          <span className="bp-row-meta">
            <Mono>{fmtMoney(pkg.price)}</Mono>
            {period && ` ${period}`}
          </span>
        </div>
        {pkg.is_popular && <Status tone="info">recomandat</Status>}
        {saved && (
          <span role="status">
            <Status tone="ok">{saved}</Status>
          </span>
        )}
        <Button size="sm" icon={open ? undefined : Pencil} aria-expanded={open} aria-controls={formId} onClick={() => setOpen((value) => !value)}>
          {open ? "Închide" : "Modifică"}
        </Button>
      </div>
      {open && (
        <PackageForm
          id={formId}
          pkg={pkg}
          onCancel={() => setOpen(false)}
          onSaved={(changes) => {
            onSaved(pkg.id, changes)
            setOpen(false)
            showSaved("salvat")
          }}
        />
      )}
    </li>
  )
}

function PackageForm({
  id,
  pkg,
  onCancel,
  onSaved,
}: {
  id: string
  pkg: Package
  onCancel: () => void
  onSaved: (changes: PackageChanges) => void
}) {
  const [nameRo, setNameRo] = useState(pkg.name_ro)
  const [nameEn, setNameEn] = useState(pkg.name_en)
  const [price, setPrice] = useState(String(pkg.price ?? ""))
  const [popular, setPopular] = useState(Boolean(pkg.is_popular))
  const [descRo, setDescRo] = useState(pkg.description_ro || "")
  const [descEn, setDescEn] = useState(pkg.description_en || "")
  const [featuresRo, setFeaturesRo] = useState((pkg.features_ro || []).join("\n"))
  const [featuresEn, setFeaturesEn] = useState((pkg.features_en || []).join("\n"))
  const [noteRo, setNoteRo] = useState(pkg.note_ro || "")
  const [noteEn, setNoteEn] = useState(pkg.note_en || "")
  const [saving, setSaving] = useState(false)
  const [nameError, setNameError] = useState<string | null>(null)
  const [priceError, setPriceError] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const period = periodText(pkg.period)

  async function save(event: FormEvent) {
    event.preventDefault()
    setError(null)
    const priceValue = Number.parseFloat(price.replace(",", "."))
    const badName = !nameRo.trim()
    const badPrice = !Number.isFinite(priceValue) || priceValue < 0
    setNameError(badName ? "Scrie numele pachetului." : null)
    setPriceError(badPrice ? "Scrie prețul cu cifre, de exemplu 1490." : null)
    if (badName || badPrice) return

    const changes: PackageChanges = {
      name_ro: nameRo.trim(),
      name_en: nameEn.trim() || nameRo.trim(),
      price: priceValue,
      is_popular: popular,
      description_ro: descRo.trim(),
      description_en: descEn.trim(),
      features_ro: toLines(featuresRo),
      features_en: toLines(featuresEn),
      note_ro: noteRo.trim() || null,
      note_en: noteEn.trim() || null,
    }
    setSaving(true)
    try {
      await api(`/api/packages/${pkg.id}`, { method: "PUT", body: changes })
      onSaved(changes)
    } catch (err) {
      setError(errorText(err, "Pachetul nu a putut fi salvat. Încearcă din nou."))
      setSaving(false)
    }
  }

  return (
    <form id={id} className="bp-ctr-pkg-form bp-form" onSubmit={save} noValidate>
      <div className="bp-form-row">
        <Field label="Nume în română" error={nameError}>
          {(control) => <Input {...control} value={nameRo} onChange={(event) => setNameRo(event.target.value)} />}
        </Field>
        <Field label="Nume în engleză" hint="Dacă îl lași gol, se folosește numele în română.">
          {(control) => <Input {...control} value={nameEn} onChange={(event) => setNameEn(event.target.value)} />}
        </Field>
      </div>

      <div className="bp-form-row">
        <Field label="Preț, în euro" error={priceError}>
          {(control) => (
            <span className="bp-ctr-price">
              <Input {...control} inputMode="decimal" value={price} onChange={(event) => setPrice(event.target.value)} className="bp-mono" />
              {period && <span className="bp-note">{period}</span>}
            </span>
          )}
        </Field>
        <label className="bp-check self-end pb-2">
          <input type="checkbox" checked={popular} onChange={(event) => setPopular(event.target.checked)} />
          <span>Evidențiază-l ca recomandat pe pagina de prețuri</span>
        </label>
      </div>

      <div className="bp-form-row">
        <Field label="Descriere scurtă în română" optional>
          {(control) => <Input {...control} value={descRo} onChange={(event) => setDescRo(event.target.value)} />}
        </Field>
        <Field label="Descriere scurtă în engleză" optional>
          {(control) => <Input {...control} value={descEn} onChange={(event) => setDescEn(event.target.value)} />}
        </Field>
      </div>

      <div className="bp-form-row">
        <Field label="Ce include, în română" hint="Câte un rând pentru fiecare lucru inclus.">
          {(control) => <Textarea {...control} value={featuresRo} onChange={(event) => setFeaturesRo(event.target.value)} rows={6} />}
        </Field>
        <Field label="Ce include, în engleză" hint="Câte un rând pentru fiecare lucru inclus.">
          {(control) => <Textarea {...control} value={featuresEn} onChange={(event) => setFeaturesEn(event.target.value)} rows={6} />}
        </Field>
      </div>

      <div className="bp-form-row">
        <Field label="Notă sub preț, în română" optional>
          {(control) => <Input {...control} value={noteRo} onChange={(event) => setNoteRo(event.target.value)} />}
        </Field>
        <Field label="Notă sub preț, în engleză" optional>
          {(control) => <Input {...control} value={noteEn} onChange={(event) => setNoteEn(event.target.value)} />}
        </Field>
      </div>

      {error && <Notice tone="bad">{error}</Notice>}

      <div className="bp-actions">
        <Button type="submit" variant="primary" icon={Save} loading={saving}>
          Salvează
        </Button>
        <Button variant="ghost" onClick={onCancel} disabled={saving}>
          Renunță
        </Button>
      </div>
    </form>
  )
}

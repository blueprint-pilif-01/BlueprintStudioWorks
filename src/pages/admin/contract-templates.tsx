import { useState } from "react"
import { FilePlus2, Pencil } from "lucide-react"
import { api } from "@/lib/api"
import { fmtAgo } from "@/components/dashboard/format"
import { DataTable, Empty, Field, Input, LinkButton, Loaded, Page, Sheet, TitleBlock, type Column } from "@/components/dashboard/kit"
import { useLoad } from "@/components/dashboard/use-load"
import { ContractsTabs } from "./contracts-tabs"

type Template = {
  id: number
  title: string
  nickname: string | null
  created_at: string
  updated_at: string
}

function editPath(template: Template) {
  return `/admin/contracts/templates/${template.id}/edit`
}

export function AdminContractTemplatesPage() {
  const templates = useLoad(() => api<{ templates: Template[] }>("/api/contracts/templates").then((result) => result.templates || []))
  const [query, setQuery] = useState("")

  const all = templates.data || []
  const needle = query.trim().toLowerCase()
  const shown = needle ? all.filter((template) => `${template.title} ${template.nickname || ""}`.toLowerCase().includes(needle)) : all

  const columns: Column<Template>[] = [
    {
      key: "sablon",
      header: "Șablon",
      cell: (template) => template.title,
    },
    {
      key: "nota",
      header: "Notă pentru tine",
      cell: (template) => template.nickname || <span className="bp-ink-3">—</span>,
    },
    {
      key: "modificat",
      header: "Modificat",
      cell: (template) => <span className="bp-ink-2">{fmtAgo(template.updated_at || template.created_at)}</span>,
    },
    {
      key: "actiuni",
      header: "",
      align: "end",
      bare: true,
      cell: (template) => (
        <LinkButton to={editPath(template)} size="sm" icon={Pencil} aria-label={`Deschide șablonul ${template.title}`}>
          Deschide
        </LinkButton>
      ),
    },
  ]

  return (
    <Page>
      <TitleBlock
        code="A-04"
        title="Contracte"
        subtitle="Șablonul este textul contractului, scris o singură dată. La fiecare contract nou, numele clientului și data se completează singure."
        cells={[{ label: "Șabloane", value: templates.data ? all.length : "—" }]}
        actions={
          <LinkButton to="/admin/contracts/templates/new" variant="primary" icon={FilePlus2}>
            Șablon nou
          </LinkButton>
        }
      />
      <ContractsTabs />

      <Sheet title="Șabloane" count={templates.data ? shown.length : undefined} flush>
        {all.length > 5 && (
          <div className="bp-ctr-filters">
            <Field label="Caută un șablon">
              {(control) => <Input {...control} type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="de exemplu: mentenanță" />}
            </Field>
          </div>
        )}
        <Loaded state={templates} rows={4}>
          {() =>
            shown.length === 0 ? (
              all.length === 0 ? (
                <Empty
                  title="Niciun șablon încă"
                  action={
                    <LinkButton to="/admin/contracts/templates/new" size="sm" variant="primary" icon={FilePlus2}>
                      Fă primul șablon
                    </LinkButton>
                  }
                >
                  Lipești textul contractului din Word, marchezi locurile unde vin numele clientului și data, apoi îl folosești la fiecare contract nou.
                </Empty>
              ) : (
                <Empty title="Niciun șablon nu se potrivește">Șterge textul căutat ca să vezi din nou toate șabloanele.</Empty>
              )
            ) : (
              <DataTable caption="Șabloane de contract" columns={columns} rows={shown} rowKey={(template) => template.id} rowHref={editPath} />
            )
          }
        </Loaded>
      </Sheet>

      <p className="bp-note">
        Dacă schimbi un șablon, se schimbă și contractele trimise cu el care nu au fost încă semnate. Contractele semnate rămân așa cum au fost semnate.
      </p>
    </Page>
  )
}

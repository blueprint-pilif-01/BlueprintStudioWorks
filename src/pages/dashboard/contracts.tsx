import { useState } from "react"
import { Download, FileSignature } from "lucide-react"
import { ApiError } from "@/lib/api"
import { contractPdfName, downloadFile } from "@/components/dashboard/download"
import { errorText, fmtAgo, fmtDate } from "@/components/dashboard/format"
import { Button, Empty, LinkButton, Loaded, Mono, Notice, Page, Sheet, Status, TitleBlock } from "@/components/dashboard/kit"
import { useLoad } from "@/components/dashboard/use-load"
import { loadMyContracts, type PortalContract } from "./portal"

function ContractLine({ contract, when }: { contract: PortalContract; when: string }) {
  return (
    <div className="bp-row-main">
      <span className="bp-row-title">{contract.template_title}</span>
      <span className="bp-row-meta">
        {contract.package_name_ro ? `${contract.package_name_ro} · ` : ""}
        {contract.contract_number && (
          <>
            <Mono>{contract.contract_number}</Mono> ·{" "}
          </>
        )}
        {when}
      </span>
    </div>
  )
}

export function DashboardContractsPage() {
  const contracts = useLoad(loadMyContracts)
  const [downloading, setDownloading] = useState<number | null>(null)
  const [downloadError, setDownloadError] = useState<string | null>(null)

  const all = contracts.data || []
  const toSign = all.filter((contract) => contract.status === "pending")
  const signed = all.filter((contract) => contract.status === "signed")
  const withdrawn = all.filter((contract) => contract.status === "disabled")

  async function download(contract: PortalContract) {
    setDownloading(contract.id)
    setDownloadError(null)
    try {
      await downloadFile(`/api/portal/contracts/${contract.id}/pdf`, contractPdfName(contract.contract_number, contract.id))
    } catch (error) {
      setDownloadError(
        error instanceof ApiError && error.status === 404
          ? "Nu am găsit contractul semnat. Scrie-ne din pagina Mesaje și ți-l trimitem noi."
          : errorText(error, "Nu am putut descărca contractul. Încearcă din nou.")
      )
    } finally {
      setDownloading(null)
    }
  }

  let subtitle = "Contractele pe care ți le trimitem spre semnare și cele deja semnate."
  if (contracts.data) {
    if (toSign.length === 1) subtitle = "Ai un contract de semnat. Îl citești și îl semnezi direct de aici, în câteva minute."
    else if (toSign.length > 1) subtitle = `Ai ${toSign.length} contracte de semnat. Le citești și le semnezi direct de aici.`
    else if (signed.length > 0) subtitle = "Nu ai nimic de semnat. Contractele semnate le poți descărca oricând."
    else subtitle = "Când îți trimitem un contract spre semnare, îl găsești aici."
  }

  return (
    <Page>
      <TitleBlock
        code="C-04"
        title="Contracte"
        subtitle={subtitle}
        cells={[
          { label: "De semnat", value: contracts.data ? toSign.length : "—", tone: toSign.length > 0 ? "wait" : undefined },
          { label: "Semnate", value: contracts.data ? signed.length : "—" },
        ]}
      />

      {downloadError && <Notice tone="bad">{downloadError}</Notice>}

      {contracts.data && all.length === 0 ? (
        <Sheet flush>
          <Empty title="Încă nu ai niciun contract">
            Când îți trimitem un contract spre semnare, apare aici și primești și un e-mail. După ce îl semnezi, îl poți descărca oricând ca PDF.
          </Empty>
        </Sheet>
      ) : (
        <>
          <Sheet title="De semnat" count={contracts.data ? toSign.length : undefined} flush>
            <Loaded state={contracts} rows={2}>
              {() =>
                toSign.length === 0 ? (
                  <Empty title="Nu ai nimic de semnat">Dacă apare un contract nou, îl vezi aici și te anunțăm și pe e-mail.</Empty>
                ) : (
                  <ul className="bp-rows">
                    {toSign.map((contract) => (
                      <li key={contract.id} className="bp-row bp-row--stack">
                        <Status tone="wait">De semnat</Status>
                        <ContractLine contract={contract} when={`primit ${fmtAgo(contract.created_at)}`} />
                        <LinkButton to={`/dashboard/contracts/${contract.id}/sign`} variant="primary" size="sm" icon={FileSignature}>
                          Citește și semnează
                        </LinkButton>
                      </li>
                    ))}
                  </ul>
                )
              }
            </Loaded>
          </Sheet>

          {signed.length > 0 && (
            <Sheet title="Semnate" count={signed.length} flush>
              <ul className="bp-rows">
                {signed.map((contract) => (
                  <li key={contract.id} className="bp-row bp-row--stack">
                    <Status tone="ok">Semnat</Status>
                    <ContractLine contract={contract} when={`din ${fmtDate(contract.created_at)}`} />
                    <Button size="sm" icon={Download} loading={downloading === contract.id} onClick={() => download(contract)}>
                      Descarcă PDF
                    </Button>
                  </li>
                ))}
              </ul>
            </Sheet>
          )}

          {withdrawn.length > 0 && (
            <Sheet
              title="Retrase"
              count={withdrawn.length}
              flush
              footer={<p className="bp-note">Contractele retrase nu mai trebuie semnate și nu au niciun efect.</p>}
            >
              <ul className="bp-rows">
                {withdrawn.map((contract) => (
                  <li key={contract.id} className="bp-row bp-row--stack">
                    <Status>Retras</Status>
                    <ContractLine contract={contract} when={`din ${fmtDate(contract.created_at)}`} />
                  </li>
                ))}
              </ul>
            </Sheet>
          )}
        </>
      )}
    </Page>
  )
}

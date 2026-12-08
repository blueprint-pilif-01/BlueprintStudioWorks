import { Link } from "react-router-dom"
import { FileSignature, MessageSquare } from "lucide-react"
import { api } from "@/lib/api"
import { useAuth } from "@/contexts/auth-context"
import { activitySentence, type ActivityEntry } from "@/components/dashboard/activity-text"
import { fmtAgo } from "@/components/dashboard/format"
import { Empty, LinkButton, Loaded, Mono, Page, Sheet, StageLine, Status, TitleBlock, withCurrentStage } from "@/components/dashboard/kit"
import { useLoad } from "@/components/dashboard/use-load"
import { loadMyContracts, loadMyMessages, loadMySites, loadMyStages, messageState, siteAddress, siteName } from "./portal"

export function DashboardOverviewPage() {
  const { user } = useAuth()
  const stages = useLoad(loadMyStages)
  const contracts = useLoad(loadMyContracts)
  const sites = useLoad(loadMySites)
  const messages = useLoad(loadMyMessages)
  const activity = useLoad(() =>
    api<{ activity: ActivityEntry[] }>("/api/portal/activity").then((result) => (result.activity || []).slice(0, 6))
  )

  const toSign = (contracts.data || []).filter((contract) => contract.status === "pending")
  const stageList = withCurrentStage(stages.data || [])
  const total = stageList.length
  const done = stageList.filter((stage) => stage.status === "completed").length
  const current = stageList.find((stage) => stage.status === "in_progress")

  // The one thing that matters now: a signature first, otherwise where the work is.
  let headline = "Aici vezi unde a ajuns proiectul tău și ce ai de făcut."
  if (contracts.data && stages.data) {
    if (toSign.length === 1) headline = "Ai un contract de semnat. După semnătură mergem mai departe cu proiectul."
    else if (toSign.length > 1) headline = `Ai ${toSign.length} contracte de semnat. După semnături mergem mai departe cu proiectul.`
    else if (total === 0) headline = "Nu ai nimic de făcut acum. Pregătim planul proiectului, iar etapele apar aici imediat ce le stabilim."
    else if (done === total) headline = "Toate etapele proiectului sunt încheiate. Dacă vrei să schimbi ceva, scrie-ne."
    else if (current) headline = `Nu ai nimic de făcut acum. Lucrăm la etapa „${current.title}”.`
  }

  return (
    <Page>
      <TitleBlock
        code="C-01"
        title={user?.name ? `Bună, ${user.name}` : "Bine ai venit"}
        subtitle={headline}
        cells={[
          { label: "Etape încheiate", value: stages.data ? (total > 0 ? `${done} din ${total}` : "—") : "—" },
          { label: "De semnat", value: contracts.data ? toSign.length : "—", tone: toSign.length > 0 ? "wait" : undefined },
          { label: "Site-uri", value: sites.data ? sites.data.length : "—" },
        ]}
        actions={
          <LinkButton to="/dashboard/support" icon={MessageSquare}>
            Scrie-ne un mesaj
          </LinkButton>
        }
      />

      <div className="bp-cols bp-cols--main-side">
        <div className="bp-stack">
          <Sheet title="Ce ai de făcut" count={contracts.data ? toSign.length : undefined} flush>
            <Loaded state={contracts} rows={2}>
              {() =>
                toSign.length === 0 ? (
                  <Empty title="Nu ai nimic de făcut acum">
                    Când avem nevoie de tine, de obicei pentru semnătura pe un contract, apare aici și te anunțăm și pe e-mail.
                  </Empty>
                ) : (
                  <ul className="bp-rows">
                    {toSign.map((contract) => (
                      <li key={contract.id} className="bp-row bp-row--stack">
                        <Status tone="wait">De semnat</Status>
                        <div className="bp-row-main">
                          <span className="bp-row-title">{contract.template_title}</span>
                          <span className="bp-row-meta">
                            {[contract.package_name_ro, `primit ${fmtAgo(contract.created_at)}`].filter(Boolean).join(" · ")}
                          </span>
                        </div>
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

          <Sheet
            title="Unde a ajuns proiectul"
            flush
            actions={
              total > 0 ? (
                <LinkButton to="/dashboard/progress" variant="ghost" size="sm">
                  Toate etapele
                </LinkButton>
              ) : undefined
            }
          >
            <Loaded state={stages} rows={2}>
              {() =>
                total === 0 ? (
                  <Empty title="Încă nu am stabilit etapele">
                    După ce punem la punct planul, vezi aici fiecare etapă a proiectului și care dintre ele este în lucru.
                  </Empty>
                ) : (
                  <div className="bp-sheet-body">
                    <p className="bp-cl-now">
                      <span>
                        {current ? (
                          <>
                            Acum lucrăm la <strong>{current.title}</strong>
                          </>
                        ) : (
                          <strong>Toate etapele sunt încheiate</strong>
                        )}
                      </span>
                      <Mono className="bp-note">
                        {done} din {total} încheiate
                      </Mono>
                    </p>
                    <StageLine stages={stageList} variant="full" />
                  </div>
                )
              }
            </Loaded>
          </Sheet>
        </div>

        <div className="bp-stack">
          <Sheet title={sites.data && sites.data.length > 1 ? "Site-urile tale" : "Site-ul tău"} flush>
            <Loaded state={sites} rows={1}>
              {(list) =>
                list.length === 0 ? (
                  <Empty title="Site-ul nu este încă disponibil">
                    Imediat ce avem o primă versiune de arătat, o găsești aici și o poți deschide direct din cont.
                  </Empty>
                ) : (
                  <ul className="bp-rows">
                    {list.map((site) => (
                      <li key={site.slug} className="bp-row">
                        <div className="bp-row-main">
                          <span className="bp-row-title">{siteName(site)}</span>
                          <span className="bp-row-meta">{siteAddress(site) || "Versiune de previzualizare"}</span>
                        </div>
                        <LinkButton to="/dashboard/my-site" size="sm">
                          Deschide
                        </LinkButton>
                      </li>
                    ))}
                  </ul>
                )
              }
            </Loaded>
          </Sheet>

          <Sheet
            title="Mesaje"
            flush
            actions={
              messages.data && messages.data.length > 0 ? (
                <LinkButton to="/dashboard/support" variant="ghost" size="sm">
                  Toate mesajele
                </LinkButton>
              ) : undefined
            }
          >
            <Loaded state={messages} rows={2}>
              {(list) =>
                list.length === 0 ? (
                  <Empty
                    title="Niciun mesaj încă"
                    action={
                      <LinkButton to="/dashboard/support" size="sm">
                        Scrie un mesaj
                      </LinkButton>
                    }
                  >
                    Ai o întrebare sau vrei să schimbi ceva pe site? Scrie-ne și îți răspundem aici.
                  </Empty>
                ) : (
                  <ul className="bp-rows">
                    {list.slice(0, 3).map((message) => {
                      const state = messageState(message)
                      return (
                        <li key={message.id}>
                          <Link to="/dashboard/support" className="bp-row">
                            <div className="bp-row-main">
                              <span className="bp-row-title">{message.subject || "Mesaj fără subiect"}</span>
                              <span className="bp-row-meta">{fmtAgo(message.created_at)}</span>
                            </div>
                            <Status tone={state.tone}>{state.label}</Status>
                          </Link>
                        </li>
                      )
                    })}
                  </ul>
                )
              }
            </Loaded>
          </Sheet>
        </div>
      </div>

      <Sheet title="Ultimele mișcări" flush>
        <Loaded state={activity} rows={3}>
          {(rows) =>
            rows.length === 0 ? (
              <Empty title="Încă nu s-a întâmplat nimic">
                Semnăturile, mesajele și etapele încheiate se adună aici, pe măsură ce apar.
              </Empty>
            ) : (
              <ul className="bp-rows">
                {rows.map((entry) => (
                  <li key={entry.id} className="bp-row">
                    <div className="bp-row-main">{activitySentence(entry, true)}</div>
                    <span className="bp-note shrink-0">{fmtAgo(entry.created_at)}</span>
                  </li>
                ))}
              </ul>
            )
          }
        </Loaded>
      </Sheet>
    </Page>
  )
}

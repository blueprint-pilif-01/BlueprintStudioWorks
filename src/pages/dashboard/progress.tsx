import { Link } from "react-router-dom"
import { fmtDate, fmtDateShort } from "@/components/dashboard/format"
import { Empty, LinkButton, Loaded, Mono, Page, Sheet, StageLine, Status, TitleBlock, withCurrentStage, type Tone } from "@/components/dashboard/kit"
import { useLoad } from "@/components/dashboard/use-load"
import { loadMyStages } from "./portal"

const STAGE_STATE: Record<string, { tone: Tone; label: string }> = {
  completed: { tone: "ok", label: "Încheiată" },
  in_progress: { tone: "info", label: "În lucru" },
  pending: { tone: "neutral", label: "Urmează" },
}

export function DashboardProgressPage() {
  const stages = useLoad(loadMyStages)

  const list = withCurrentStage(stages.data || [])
  const total = list.length
  const done = list.filter((stage) => stage.status === "completed").length
  const current = list.find((stage) => stage.status === "in_progress")
  const lastDone = list
    .map((stage) => stage.completed_at)
    .filter((value): value is string => Boolean(value))
    .sort()
    .pop()

  let subtitle = "Fiecare etapă a proiectului tău, de la plan până la lansare."
  if (stages.data) {
    if (total === 0) subtitle = "Etapele apar aici după ce stabilim împreună planul proiectului."
    else if (done === total) subtitle = "Toate etapele proiectului sunt încheiate."
    else if (current) subtitle = `Acum lucrăm la etapa „${current.title}”. Mai jos vezi ce s-a încheiat și ce urmează.`
  }

  return (
    <Page>
      <TitleBlock
        code="C-03"
        title="Etapele proiectului"
        subtitle={subtitle}
        cells={[
          { label: "Încheiate", value: stages.data && total > 0 ? `${done} din ${total}` : "—", tone: total > 0 && done === total ? "ok" : undefined },
          { label: "Rămase", value: stages.data && total > 0 ? total - done : "—" },
          { label: "Ultima încheiată", value: fmtDateShort(lastDone) },
        ]}
      />

      <Sheet
        title="Mersul proiectului"
        flush
        footer={
          total > 0 ? (
            <p className="bp-note">
              Ai o întrebare despre o etapă?{" "}
              <Link to="/dashboard/support?subiect=Întrebare%20despre%20etapele%20proiectului" className="bp-link">
                Scrie-ne
              </Link>
              .
            </p>
          ) : undefined
        }
      >
        <Loaded state={stages} rows={5}>
          {() =>
            total === 0 ? (
              <Empty
                title="Încă nu am stabilit etapele"
                action={
                  <LinkButton to="/dashboard/support" size="sm">
                    Scrie-ne un mesaj
                  </LinkButton>
                }
              >
                După ce punem la punct planul, vezi aici fiecare etapă a proiectului, care este în lucru și ce urmează. Dacă ai întrebări între timp, scrie-ne.
              </Empty>
            ) : (
              <>
                <div className="bp-sheet-body">
                  <StageLine stages={list} variant="full" />
                </div>
                <ol className="bp-steps bp-cl-steps">
                  {list.map((stage, index) => {
                    const state = STAGE_STATE[stage.status] || STAGE_STATE.pending
                    return (
                      <li key={stage.id} className="bp-step" data-status={stage.status}>
                        <span className="bp-step-mark" aria-hidden="true" />
                        <div className="min-w-0">
                          <span className="bp-row-title">
                            <Mono className="bp-ink-3 mr-2 font-normal">{String(index + 1).padStart(2, "0")}</Mono>
                            {stage.title}
                          </span>
                          {stage.description && <span className="bp-row-meta">{stage.description}</span>}
                          {stage.status === "completed" && stage.completed_at && (
                            <span className="bp-row-meta">Încheiată pe {fmtDate(stage.completed_at)}</span>
                          )}
                        </div>
                        <Status tone={state.tone}>{state.label}</Status>
                      </li>
                    )
                  })}
                </ol>
              </>
            )
          }
        </Loaded>
      </Sheet>
    </Page>
  )
}

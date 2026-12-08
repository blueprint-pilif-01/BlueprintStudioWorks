import { Link } from "react-router-dom"
import { FilePlus2, UserPlus } from "lucide-react"
import { api } from "@/lib/api"
import { activitySentence, type ActivityEntry } from "@/components/dashboard/activity-text"
import { clientLabel, fmtAgo, fmtDateShort, fmtMoney, fmtUntil } from "@/components/dashboard/format"
import {
  Empty,
  LinkButton,
  Loaded,
  LoadError,
  Mono,
  Page,
  Sheet,
  SkeletonRows,
  StageLine,
  Status,
  TitleBlock,
  type Tone,
} from "@/components/dashboard/kit"
import { siteHasProblem, usePulse } from "@/components/dashboard/pulse"
import { useLoad } from "@/components/dashboard/use-load"

type Stats = {
  clientsCount: number
  pendingContracts: number
  activePackages: number
  totalRevenue: number
}

type Todo = {
  key: string
  tone: Tone
  kind: string
  title: string
  meta: string
  action: string
  to: string
}

export function AdminOverviewPage() {
  const pulse = usePulse()
  const stats = useLoad(() => api<Stats>("/api/clients/stats"))
  const activity = useLoad(() => api<{ activity: ActivityEntry[] }>("/api/clients/activity").then((result) => result.activity.slice(0, 7)))

  const today = pulse.today
  const todos: Todo[] = []

  for (const site of (pulse.monitorSites || []).filter(siteHasProblem)) {
    const reason = site.failingChecks[0]?.detail || site.failingChecks[0]?.label || site.lastError
    todos.push({
      key: `site-${site.id}`,
      tone: "bad",
      kind: "Site",
      title: site.state === "down" ? `${site.name} nu răspunde` : `${site.name} are o problemă`,
      meta: [reason, site.lastCheckAt ? `verificat ${fmtAgo(site.lastCheckAt)}` : null].filter(Boolean).join(" · "),
      action: "Vezi verificările",
      to: "/admin/monitoring",
    })
  }
  for (const message of today?.newMessages || []) {
    todos.push({
      key: `mesaj-${message.id}`,
      tone: "info",
      kind: "Mesaj",
      title: message.subject || "Mesaj fără subiect",
      meta: `${clientLabel(message)} · ${fmtAgo(message.created_at)}`,
      action: "Răspunde",
      to: `/admin/feedback?mesaj=${message.id}`,
    })
  }
  for (const contract of today?.pendingContracts || []) {
    todos.push({
      key: `contract-${contract.id}`,
      tone: "wait",
      kind: "Contract",
      title: `${clientLabel(contract)} nu a semnat încă`,
      meta: [contract.package_name_ro || contract.template_title, `trimis ${fmtAgo(contract.created_at)}`].filter(Boolean).join(" · "),
      action: "Vezi contractul",
      to: contract.client_id ? `/admin/clients/${contract.client_id}?tab=contracte` : "/admin/contracts",
    })
  }
  for (const invite of today?.pendingInvites || []) {
    todos.push({
      key: `invitatie-${invite.id}`,
      tone: "neutral",
      kind: "Invitație",
      title: `${invite.email} nu și-a creat contul`,
      meta: invite.expired ? `invitația a expirat · trimisă ${fmtAgo(invite.created_at)}` : `trimisă ${fmtAgo(invite.created_at)} · expiră ${fmtUntil(invite.expires_at)}`,
      action: invite.expired ? "Trimite alta" : "Copiază linkul",
      to: "/admin/clients#invitatii",
    })
  }

  const projects = today?.projects || []
  const working = projects.filter((project) => project.done < project.total)
  const finished = projects.filter((project) => project.total > 0 && project.done === project.total)

  const subtitle = !today
    ? "Ce așteaptă un răspuns de la tine și unde a ajuns fiecare proiect."
    : todos.length === 0
      ? "Nimic nu așteaptă un răspuns de la tine acum."
      : todos.length === 1
        ? "Un singur lucru așteaptă un răspuns de la tine."
        : `${todos.length} lucruri așteaptă un răspuns de la tine.`

  return (
    <Page>
      <TitleBlock
        code="A-01"
        title="Azi"
        subtitle={subtitle}
        cells={[
          { label: "Data", value: fmtDateShort(new Date()) },
          { label: "De făcut", value: today ? todos.length : "—", tone: todos.length > 0 ? "wait" : undefined },
          { label: "Clienți", value: stats.data ? stats.data.clientsCount : "—" },
          {
            label: "Pachete active",
            value: stats.data ? `${stats.data.activePackages} · ${fmtMoney(stats.data.totalRevenue)}` : "—",
          },
        ]}
        actions={
          <>
            <LinkButton to="/admin/contracts?nou=1" icon={FilePlus2}>
              Contract nou
            </LinkButton>
            <LinkButton to="/admin/clients?invita=1" variant="primary" icon={UserPlus}>
              Invită un client
            </LinkButton>
          </>
        }
      />

      {pulse.error && <LoadError message={pulse.error} onRetry={pulse.reload} />}

      <div className="bp-cols bp-cols--main-side">
        <Sheet title="De făcut" count={today ? todos.length : undefined} flush>
          {!today ? (
            pulse.error ? null : (
              <SkeletonRows rows={5} />
            )
          ) : todos.length === 0 ? (
            <Empty title="Ești la zi">
              Aici apar contractele trimise și nesemnate, mesajele noi de la clienți, site-urile care au o problemă și invitațiile neacceptate.
            </Empty>
          ) : (
            <ul className="bp-rows">
              {todos.map((todo) => (
                <li key={todo.key} className="bp-row bp-row--stack">
                  <Status tone={todo.tone} className="min-[600px]:w-[5.75rem]">
                    {todo.kind}
                  </Status>
                  <div className="bp-row-main">
                    <span className="bp-row-title">{todo.title}</span>
                    <span className="bp-row-meta">{todo.meta}</span>
                  </div>
                  <LinkButton to={todo.to} size="sm">
                    {todo.action}
                  </LinkButton>
                </li>
              ))}
            </ul>
          )}
        </Sheet>

        <div className="bp-stack">
          <Sheet
            title="Proiecte în lucru"
            count={today ? working.length : undefined}
            flush
            footer={
              finished.length > 0 ? (
                <p className="bp-note">
                  Încheiate: {finished.map((project) => clientLabel(project)).join(", ")}.
                </p>
              ) : undefined
            }
          >
            {!today ? (
              pulse.error ? null : (
                <SkeletonRows rows={3} />
              )
            ) : working.length === 0 ? (
              <Empty title="Niciun proiect în lucru" action={<LinkButton to="/admin/clients" size="sm">Deschide clienții</LinkButton>}>
                Un proiect apare aici după ce îi adaugi etape, din pagina clientului.
              </Empty>
            ) : (
              <ul className="bp-rows">
                {working.map((project) => (
                  <li key={project.client_id}>
                    <Link to={`/admin/clients/${project.client_id}?tab=etape`} className="bp-row !block">
                      <span className="flex items-baseline justify-between gap-3">
                        <span className="bp-row-title">{clientLabel(project)}</span>
                        <Mono className="bp-note shrink-0">
                          {project.done} din {project.total}
                        </Mono>
                      </span>
                      <span className="bp-row-meta mb-2.5">{project.current_title ? `Acum: ${project.current_title}` : "Toate etapele sunt încheiate"}</span>
                      <StageLine stages={project.stages} label={`Etapele proiectului ${clientLabel(project)}`} />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Sheet>
        </div>
      </div>

      <Sheet
        title="Ultimele mișcări"
        flush
        actions={
          <LinkButton to="/admin/activity" variant="ghost" size="sm">
            Tot jurnalul
          </LinkButton>
        }
      >
        <Loaded state={activity} rows={4}>
          {(rows) =>
            rows.length === 0 ? (
              <Empty title="Încă nu s-a întâmplat nimic">Semnăturile, mesajele și etapele încheiate se adună aici, pe măsură ce apar.</Empty>
            ) : (
              <ul className="bp-rows">
                {rows.map((entry) => (
                  <li key={entry.id} className="bp-row">
                    <div className="bp-row-main">
                      <span className="block">{activitySentence(entry)}</span>
                      <span className="bp-row-meta">{entry.client_name || entry.client_email || "Blueprint"}</span>
                    </div>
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

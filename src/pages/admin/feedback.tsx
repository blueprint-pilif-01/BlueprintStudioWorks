import { useEffect, useRef, useState } from "react"
import { useSearchParams } from "react-router-dom"
import { api } from "@/lib/api"
import { Empty, Loaded, Notice, Page, Segmented, Sheet, TitleBlock } from "@/components/dashboard/kit"
import { usePulse } from "@/components/dashboard/pulse"
import { useLoad } from "@/components/dashboard/use-load"
import { MessageItem, type Message } from "./message-item"

type Filter = "noi" | "citite" | "rezolvate" | "toate"

const FILTERS: { id: Filter; label: string }[] = [
  { id: "noi", label: "Noi" },
  { id: "citite", label: "Citite" },
  { id: "rezolvate", label: "Rezolvate" },
  { id: "toate", label: "Toate" },
]

function filterOf(status: string): Filter {
  if (status === "new") return "noi"
  if (status === "resolved") return "rezolvate"
  return "citite"
}

const EMPTY_TEXT: Record<Filter, { title: string; text: string }> = {
  noi: { title: "Niciun mesaj nou", text: "Ai văzut tot ce ți s-a scris. Mesajele mai vechi sunt la Citite, Rezolvate sau Toate." },
  citite: { title: "Niciun mesaj citit și nerezolvat", text: "Aici stau mesajele pe care le-ai deschis, dar la care nu ai răspuns încă." },
  rezolvate: { title: "Niciun mesaj rezolvat", text: "Un mesaj ajunge aici după ce îi răspunzi sau îl marchezi ca rezolvat." },
  toate: {
    title: "Niciun mesaj încă",
    text: "Clienții îți pot scrie din contul lor, de la Mesaje sau din pagina site-ului lor. Tot ce scriu apare aici.",
  },
}

export function AdminFeedbackPage() {
  const pulse = usePulse()
  const [params, setParams] = useSearchParams()
  const openParam = Number.parseInt(params.get("mesaj") || "", 10)
  const openId = Number.isInteger(openParam) ? openParam : null

  // The first list decides the starting filter: the one holding the message asked for, or the new ones when there are any.
  const [filter, setFilter] = useState<Filter | null>(null)
  const state = useLoad(async () => {
    const result = await api<{ feedback: Message[] }>("/api/clients/feedback")
    const list = result.feedback || []
    const asked = openId !== null ? list.find((message) => message.id === openId) : undefined
    setFilter((current) => current ?? (asked ? filterOf(asked.status) : list.some((message) => message.status === "new") ? "noi" : "toate"))
    return list
  })

  const all = state.data || []
  const active: Filter = filter ?? "toate"
  // The open message stays in the list after it is answered, even if it no longer matches the filter.
  const shown = all.filter((message) => active === "toate" || filterOf(message.status) === active || message.id === openId)

  const newCount = all.filter((message) => message.status === "new").length
  const unanswered = all.filter((message) => !message.admin_reply && message.status !== "resolved").length
  const missing = state.data !== null && openId !== null && !all.some((message) => message.id === openId)

  // Arriving from "Azi" with ?mesaj=ID brings that message into view, once.
  const settled = useRef(false)
  useEffect(() => {
    if (settled.current || state.data === null) return
    settled.current = true
    if (openId !== null) document.getElementById(`mesaj-${openId}`)?.scrollIntoView({ block: "center" })
  }, [state.data, openId])

  function toggle(id: number) {
    const next = new URLSearchParams(params)
    if (openId === id) next.delete("mesaj")
    else next.set("mesaj", String(id))
    setParams(next, { replace: true })
  }

  // Choosing another filter closes the open message, so the list shows exactly what the filter says.
  function chooseFilter(next: Filter) {
    setFilter(next)
    if (openId !== null) {
      const rest = new URLSearchParams(params)
      rest.delete("mesaj")
      setParams(rest, { replace: true })
    }
  }

  function changed() {
    state.reload()
    pulse.reload()
  }

  const empty = EMPTY_TEXT[all.length === 0 ? "toate" : active]

  return (
    <Page>
      <TitleBlock
        code="A-03"
        title="Mesaje"
        subtitle="Ce ți-au scris clienții din contul lor. Răspunsul tău ajunge la client pe e-mail și în contul lui."
        cells={[
          { label: "Noi", value: state.data ? newCount : "—", tone: newCount > 0 ? "wait" : undefined },
          { label: "Fără răspuns", value: state.data ? unanswered : "—" },
          { label: "Total", value: state.data ? all.length : "—" },
        ]}
      />

      {missing && <Notice tone="wait">Mesajul căutat nu mai există. Mai jos sunt celelalte mesaje.</Notice>}

      <Sheet
        title="Mesaje primite"
        count={state.data ? shown.length : undefined}
        flush
        actions={<Segmented<Filter> label="Arată" value={active} onChange={chooseFilter} options={FILTERS} />}
      >
        <Loaded state={state} rows={5}>
          {() =>
            shown.length === 0 ? (
              <Empty title={empty.title}>{empty.text}</Empty>
            ) : (
              <ul className="bp-adm-msgs">
                {shown.map((message) => (
                  <MessageItem key={message.id} message={message} open={message.id === openId} onToggle={() => toggle(message.id)} onChanged={changed} />
                ))}
              </ul>
            )
          }
        </Loaded>
      </Sheet>
    </Page>
  )
}

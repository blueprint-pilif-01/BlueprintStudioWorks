import { useEffect, useRef, useState, type FormEvent } from "react"
import { useSearchParams } from "react-router-dom"
import { Send } from "lucide-react"
import { api } from "@/lib/api"
import { errorText, fmtAgo } from "@/components/dashboard/format"
import { Button, Empty, Field, Input, Loaded, Notice, Page, Select, Sheet, Status, Textarea, TitleBlock, useFlash } from "@/components/dashboard/kit"
import { usePulse } from "@/components/dashboard/pulse"
import { useLoad } from "@/components/dashboard/use-load"
import { loadMyMessages, loadMySites, messageState, siteName } from "./portal"

export function DashboardSupportPage() {
  const [params] = useSearchParams()
  const askedSubject = params.get("subiect") || ""
  const pulse = usePulse()
  const messages = useLoad(loadMyMessages)
  const sites = useLoad(loadMySites)

  // null = the client has not chosen; then the first site is offered, unless the message came with a subject of its own.
  const [siteChoice, setSiteChoice] = useState<string | null>(askedSubject ? "" : null)
  const [subject, setSubject] = useState(askedSubject)
  const [text, setText] = useState("")
  const [textError, setTextError] = useState<string | null>(null)
  const [failure, setFailure] = useState<string | null>(null)
  const [sending, setSending] = useState(false)
  const [sent, flashSent] = useFlash(8000)
  const textRef = useRef<HTMLTextAreaElement>(null)

  // Arriving with a subject already written ("Întrebare despre…"): the next thing to do is type the message.
  useEffect(() => {
    if (askedSubject) textRef.current?.focus()
  }, [askedSubject])

  const siteList = sites.data || []
  const site = siteChoice ?? siteList[0]?.slug ?? ""
  const list = messages.data || []
  const answered = list.filter((message) => message.admin_reply).length
  const waiting = list.filter((message) => !message.admin_reply && message.status !== "resolved").length

  function nameOf(slug: string) {
    return siteName(siteList.find((entry) => entry.slug === slug) || { slug })
  }

  async function send(event: FormEvent) {
    event.preventDefault()
    if (!text.trim()) {
      setTextError("Scrie mesajul înainte să-l trimiți.")
      textRef.current?.focus()
      return
    }
    setSending(true)
    setFailure(null)
    try {
      await api("/api/portal/feedback", {
        method: "POST",
        body: { site_slug: site || null, subject: subject.trim() || null, message: text.trim() },
      })
      setText("")
      setSubject("")
      flashSent("Mesaj trimis. Răspunsul nostru apare aici și îl primești și pe e-mail.")
      messages.reload()
      pulse.reload()
    } catch (error) {
      setFailure(`${errorText(error, "Mesajul nu a fost trimis.")} Textul a rămas în formular.`)
    } finally {
      setSending(false)
    }
  }

  return (
    <Page>
      <TitleBlock
        code="C-05"
        title="Mesaje"
        subtitle="Întreabă orice sau spune-ne ce vrei să schimbăm. Răspunsurile noastre apar tot aici."
        cells={[
          { label: "Trimise", value: messages.data ? list.length : "—" },
          { label: "Cu răspuns", value: messages.data ? answered : "—" },
          { label: "În așteptare", value: messages.data ? waiting : "—" },
        ]}
      />

      <div className="bp-cols bp-cl-compose-cols">
        <Sheet title="Mesaj nou">
          <form onSubmit={send} noValidate className="bp-form">
            {siteList.length > 0 && (
              <Field label="Despre ce este vorba">
                {(control) => (
                  <Select {...control} value={site} onChange={(event) => setSiteChoice(event.target.value)}>
                    {siteList.map((entry) => (
                      <option key={entry.slug} value={entry.slug}>
                        Site-ul {siteName(entry)}
                      </option>
                    ))}
                    <option value="">Altceva, nu ține de un site</option>
                  </Select>
                )}
              </Field>
            )}
            <Field label="Subiect" optional>
              {(control) => (
                <Input
                  {...control}
                  value={subject}
                  maxLength={200}
                  onChange={(event) => setSubject(event.target.value)}
                  placeholder="De exemplu: text nou pe prima pagină"
                />
              )}
            </Field>
            <Field label="Mesaj" error={textError}>
              {(control) => (
                <Textarea
                  {...control}
                  ref={textRef}
                  rows={6}
                  value={text}
                  onChange={(event) => {
                    setText(event.target.value)
                    if (textError) setTextError(null)
                  }}
                  placeholder="Spune-ne ce vrei să schimbăm, să reparăm sau să adăugăm."
                />
              )}
            </Field>
            {failure && <Notice tone="bad">{failure}</Notice>}
            {sent && <Notice tone="ok">{sent}</Notice>}
            <div className="bp-actions">
              <Button type="submit" variant="primary" icon={Send} loading={sending}>
                Trimite mesajul
              </Button>
            </div>
          </form>
        </Sheet>

        <Sheet title="Mesajele tale" count={messages.data ? list.length : undefined} flush>
          <Loaded state={messages} rows={4}>
            {() =>
              list.length === 0 ? (
                <Empty title="Nu ne-ai scris încă">
                  Mesajele pe care ni le trimiți și răspunsurile noastre rămân aici, ca să le ai la îndemână oricând.
                </Empty>
              ) : (
                <ul className="bp-cl-thread">
                  {list.map((message) => {
                    const state = messageState(message)
                    return (
                      <li key={message.id} className="bp-cl-msg">
                        <div className="bp-cl-msg-head">
                          <span className="bp-row-title">{message.subject || "Mesaj fără subiect"}</span>
                          <Status tone={state.tone}>{state.label}</Status>
                        </div>
                        <span className="bp-row-meta">
                          {[`trimis ${fmtAgo(message.created_at)}`, message.site_slug ? `despre site-ul ${nameOf(message.site_slug)}` : null]
                            .filter(Boolean)
                            .join(" · ")}
                        </span>
                        <p className="bp-cl-msg-text">{message.message}</p>
                        {message.admin_reply && (
                          <div className="bp-cl-reply">
                            <span className="bp-cl-reply-from">Răspuns de la Blueprint</span>
                            <p className="bp-cl-msg-text">{message.admin_reply}</p>
                          </div>
                        )}
                      </li>
                    )
                  })}
                </ul>
              )
            }
          </Loaded>
        </Sheet>
      </div>
    </Page>
  )
}

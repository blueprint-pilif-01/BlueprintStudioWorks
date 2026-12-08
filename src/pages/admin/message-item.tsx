import { useId, useState, type FormEvent } from "react"
import { Link } from "react-router-dom"
import { ChevronDown, Send } from "lucide-react"
import { api } from "@/lib/api"
import { clientLabel, errorText, fmtAgo, fmtDateTime } from "@/components/dashboard/format"
import { Button, Field, Mono, Notice, Status, Textarea, type Tone } from "@/components/dashboard/kit"

/*
 * One client message that opens in place: the text, the answer already sent or
 * the form to answer it. Used by the Mesaje page and by the client's own page.
 */

export type Message = {
  id: number
  client_id: number
  client_name: string | null
  client_email: string
  site_slug: string | null
  subject: string | null
  message: string
  status: string
  admin_reply: string | null
  created_at: string
}

export function messageStatus(status: string): { tone: Tone; label: string } {
  if (status === "new") return { tone: "info", label: "nou" }
  if (status === "resolved") return { tone: "ok", label: "rezolvat" }
  return { tone: "neutral", label: "citit" }
}

type Busy = "reply" | "read" | "resolved" | "reopen" | null

export function MessageItem({
  message,
  open,
  onToggle,
  onChanged,
  showClient = true,
}: {
  message: Message
  open: boolean
  onToggle: () => void
  /** Called after the message was answered or its state changed, so lists and counters refresh. */
  onChanged: () => void
  showClient?: boolean
}) {
  const bodyId = useId()
  const [reply, setReply] = useState("")
  const [replyError, setReplyError] = useState<string | null>(null)
  const [busy, setBusy] = useState<Busy>(null)
  const [error, setError] = useState<string | null>(null)

  const status = messageStatus(message.status)
  const where = [showClient ? clientLabel(message) : null, message.site_slug ? `site: ${message.site_slug}` : null].filter(Boolean).join(" · ")

  async function update(kind: Exclude<Busy, null>, body: Record<string, string>) {
    setBusy(kind)
    setError(null)
    try {
      await api(`/api/clients/feedback/${message.id}`, { method: "PUT", body })
      if (kind === "reply") setReply("")
      onChanged()
    } catch (err) {
      setError(errorText(err))
    } finally {
      setBusy(null)
    }
  }

  function sendReply(event: FormEvent) {
    event.preventDefault()
    const text = reply.trim()
    if (!text) {
      setReplyError("Scrie răspunsul înainte să îl trimiți.")
      return
    }
    setReplyError(null)
    void update("reply", { admin_reply: text })
  }

  return (
    <li id={`mesaj-${message.id}`} className="bp-adm-msg" data-open={open ? "true" : undefined}>
      <button type="button" className="bp-adm-msg-head" aria-expanded={open} aria-controls={bodyId} onClick={onToggle}>
        <Status tone={status.tone}>{status.label}</Status>
        <span className="bp-row-main">
          <span className="bp-row-title">{message.subject || "Mesaj fără subiect"}</span>
          {where && <span className="bp-row-meta">{where}</span>}
          {!open && <span className="bp-adm-msg-excerpt">{message.message}</span>}
        </span>
        <span className="bp-adm-msg-time">{fmtAgo(message.created_at)}</span>
        <ChevronDown className="bp-adm-msg-mark" aria-hidden />
      </button>

      {open && (
        <div id={bodyId} className="bp-adm-msg-body">
          <p className="bp-adm-msg-text">{message.message}</p>

          <p className="bp-note">
            Primit {fmtDateTime(message.created_at)}
            {message.site_slug && (
              <>
                {" · despre site-ul "}
                <Mono>{message.site_slug}</Mono>
              </>
            )}
            {showClient && (
              <>
                {" · "}
                <Link to={`/admin/clients/${message.client_id}?tab=mesaje`} className="bp-link">
                  Deschide clientul
                </Link>
              </>
            )}
          </p>

          {error && <Notice tone="bad">{error}</Notice>}

          {message.admin_reply ? (
            <div className="bp-adm-reply">
              <span className="bp-field-label">Răspunsul tău</span>
              <p>{message.admin_reply}</p>
            </div>
          ) : (
            <form className="bp-form" onSubmit={sendReply} noValidate>
              <Field
                label="Răspunsul tău"
                hint="Clientul este anunțat pe e-mail și vede răspunsul în contul lui, la Mesaje. După trimitere, mesajul trece la rezolvate."
                error={replyError}
              >
                {(control) => (
                  <Textarea
                    {...control}
                    rows={4}
                    value={reply}
                    onChange={(event) => {
                      setReply(event.target.value)
                      if (replyError) setReplyError(null)
                    }}
                  />
                )}
              </Field>
              <div className="bp-actions">
                <Button type="submit" variant="primary" icon={Send} loading={busy === "reply"} disabled={busy !== null}>
                  Trimite răspunsul
                </Button>
                {message.status === "new" && (
                  <Button loading={busy === "read"} disabled={busy !== null} onClick={() => void update("read", { status: "read" })}>
                    Marchează ca citit
                  </Button>
                )}
                {message.status !== "resolved" ? (
                  <Button loading={busy === "resolved"} disabled={busy !== null} onClick={() => void update("resolved", { status: "resolved" })}>
                    Rezolvat, fără răspuns
                  </Button>
                ) : (
                  <Button loading={busy === "reopen"} disabled={busy !== null} onClick={() => void update("reopen", { status: "read" })}>
                    Redeschide
                  </Button>
                )}
              </div>
            </form>
          )}
        </div>
      )}
    </li>
  )
}

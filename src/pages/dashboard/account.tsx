import { useState, type FormEvent } from "react"
import { Link } from "react-router-dom"
import { ApiError, getAuthHeaders } from "@/lib/api"
import { useAuth } from "@/contexts/auth-context"
import { errorText } from "@/components/dashboard/format"
import { Button, Field, Input, Notice, Page, Sheet, TitleBlock } from "@/components/dashboard/kit"

const API_BASE = import.meta.env.VITE_API_URL || "http://localhost:3001"
const MIN_LENGTH = 10
const WRONG_PASSWORD = "Current password is incorrect"

/** What the server answers to a refused password, in words a person can act on. */
const PASSWORD_ERRORS: Record<string, string> = {
  [WRONG_PASSWORD]: "Parola actuală nu este corectă.",
  "Current and new password are required": "Completează parola actuală și parola nouă.",
  "New password must be different from the current one": "Parola nouă trebuie să fie diferită de cea actuală.",
  [`Password must be at least ${MIN_LENGTH} characters`]: `Parola nouă trebuie să aibă cel puțin ${MIN_LENGTH} caractere.`,
  "Password is too long (max 72 bytes)": "Parola nouă este prea lungă. Alege una mai scurtă.",
  "Password cannot start or end with a space": "Parola nu poate începe sau se termina cu un spațiu.",
  "Password cannot be only numbers": "Parola nu poate fi formată doar din cifre.",
  "Password is too repetitive": "Parola repetă același caracter. Alege una mai variată.",
  "This password has appeared in a known data breach. Please choose a different one.":
    "Parola aceasta apare în liste de parole furate de pe alte site-uri. Alege alta.",
  "Account not found": "Contul nu a fost găsit. Ieși din cont și intră din nou.",
}

/**
 * Sent on its own, not through api(): there a 401 means "session expired" and signs the person out,
 * while here it also means "the current password was mistyped", which must only show a message.
 */
async function changePassword(currentPassword: string, newPassword: string) {
  const response = await fetch(`${API_BASE}/api/auth/change-password`, {
    method: "POST",
    headers: getAuthHeaders(),
    body: JSON.stringify({ currentPassword, newPassword }),
  })
  if (response.ok) return
  const payload = await response.json().catch(() => ({ error: response.statusText }))
  const message = payload.error || payload.message || `Request failed ${response.status}`
  if (response.status === 401 && message !== WRONG_PASSWORD) {
    window.dispatchEvent(new CustomEvent("blueprint-auth:unauthorized", { detail: { path: "/api/auth/change-password", message } }))
  }
  throw new ApiError(message, response.status, payload)
}

type Problems = { current?: string; next?: string; confirm?: string }

export function AccountSecurityPage() {
  const { user } = useAuth()
  const isAdmin = user?.role === "admin"

  const [current, setCurrent] = useState("")
  const [next, setNext] = useState("")
  const [confirm, setConfirm] = useState("")
  const [problems, setProblems] = useState<Problems>({})
  const [failure, setFailure] = useState<string | null>(null)
  const [changed, setChanged] = useState(false)
  const [saving, setSaving] = useState(false)

  async function submit(event: FormEvent) {
    event.preventDefault()
    setFailure(null)
    setChanged(false)

    const found: Problems = {}
    if (!current) found.current = "Scrie parola cu care intri acum în cont."
    if ([...next].length < MIN_LENGTH) found.next = `Parola nouă trebuie să aibă cel puțin ${MIN_LENGTH} caractere.`
    else if (next === current) found.next = "Parola nouă trebuie să fie diferită de cea actuală."
    if (confirm !== next) found.confirm = "Cele două parole noi nu sunt la fel."
    setProblems(found)
    if (found.current || found.next || found.confirm) return

    setSaving(true)
    try {
      await changePassword(current, next)
      setChanged(true)
      setCurrent("")
      setNext("")
      setConfirm("")
    } catch (error) {
      const known = error instanceof Error ? PASSWORD_ERRORS[error.message] : undefined
      if (error instanceof Error && error.message === WRONG_PASSWORD) setProblems({ current: known })
      else setFailure(known || errorText(error, "Parola nu a fost schimbată. Încearcă din nou."))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Page>
      <TitleBlock
        code={isAdmin ? "A-08" : "C-07"}
        title="Contul meu"
        subtitle="Datele cu care intri în cont și parola ta."
        cells={[{ label: "Tip de cont", value: isAdmin ? "Administrator" : "Client" }]}
      />

      <div className="bp-cols bp-cols--2">
        <Sheet
          title="Datele contului"
          footer={
            isAdmin ? undefined : (
              <p className="bp-note">
                Vrei să schimbi numele sau adresa de e-mail?{" "}
                <Link to="/dashboard/support?subiect=Schimbare%20date%20cont" className="bp-link">
                  Scrie-ne
                </Link>{" "}
                și le actualizăm noi.
              </p>
            )
          }
        >
          <dl className="bp-dl">
            <dt>Nume</dt>
            <dd>{user?.name || "—"}</dd>
            <dt>E-mail</dt>
            <dd>{user?.email || "—"}</dd>
            <dt>Tip de cont</dt>
            <dd>{isAdmin ? "Administrator" : "Client"}</dd>
          </dl>
        </Sheet>

        <Sheet title="Schimbă parola">
          <form onSubmit={submit} noValidate className="bp-form">
            <Field label="Parola actuală" error={problems.current}>
              {(control) => (
                <Input
                  {...control}
                  type="password"
                  autoComplete="current-password"
                  value={current}
                  onChange={(event) => setCurrent(event.target.value)}
                />
              )}
            </Field>
            <Field
              label="Parola nouă"
              hint={`Cel puțin ${MIN_LENGTH} caractere. Parolele furate de pe alte site-uri și făcute publice sunt refuzate automat.`}
              error={problems.next}
            >
              {(control) => (
                <Input {...control} type="password" autoComplete="new-password" value={next} onChange={(event) => setNext(event.target.value)} />
              )}
            </Field>
            <Field label="Parola nouă, încă o dată" error={problems.confirm}>
              {(control) => (
                <Input
                  {...control}
                  type="password"
                  autoComplete="new-password"
                  value={confirm}
                  onChange={(event) => setConfirm(event.target.value)}
                />
              )}
            </Field>

            {failure && <Notice tone="bad">{failure}</Notice>}
            {changed && (
              <Notice tone="ok" title="Parola a fost schimbată">
                De acum intri în cont cu parola nouă. Ți-am trimis și o confirmare pe e-mail.
              </Notice>
            )}

            <div className="bp-actions">
              <Button type="submit" variant="primary" loading={saving}>
                Schimbă parola
              </Button>
            </div>
          </form>
        </Sheet>
      </div>
    </Page>
  )
}

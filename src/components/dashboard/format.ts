import { ApiError } from "@/lib/api"

type DateInput = string | number | Date | null | undefined

function toDate(value: DateInput): Date | null {
  if (value === null || value === undefined || value === "") return null
  const date = value instanceof Date ? value : new Date(value)
  return Number.isNaN(date.getTime()) ? null : date
}

const DAY = 24 * 60 * 60 * 1000

function startOfDay(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime()
}

/** 7 dec. 2026 */
export function fmtDate(value: DateInput, fallback = "—"): string {
  const date = toDate(value)
  if (!date) return fallback
  return date.toLocaleDateString("ro-RO", { day: "numeric", month: "short", year: "numeric" })
}

/** 07.12.2026 — the compact form used in title blocks and tables */
export function fmtDateShort(value: DateInput, fallback = "—"): string {
  const date = toDate(value)
  if (!date) return fallback
  return date.toLocaleDateString("ro-RO", { day: "2-digit", month: "2-digit", year: "numeric" })
}

/** 7 dec. 2026, 09:12 */
export function fmtDateTime(value: DateInput, fallback = "—"): string {
  const date = toDate(value)
  if (!date) return fallback
  return `${fmtDate(date)}, ${fmtTime(date)}`
}

export function fmtTime(value: DateInput): string {
  const date = toDate(value)
  if (!date) return ""
  return date.toLocaleTimeString("ro-RO", { hour: "2-digit", minute: "2-digit" })
}

/** azi, 09:12 · ieri, 17:40 · acum 3 zile · 7 dec. 2026 */
export function fmtAgo(value: DateInput, fallback = "—"): string {
  const date = toDate(value)
  if (!date) return fallback
  const now = new Date()
  const days = Math.round((startOfDay(now) - startOfDay(date)) / DAY)
  if (days <= 0) {
    const minutes = Math.round((now.getTime() - date.getTime()) / 60000)
    if (minutes < 1) return "chiar acum"
    if (minutes < 60) return minutes === 1 ? "acum un minut" : `acum ${minutes} ${minutes < 20 ? "minute" : "de minute"}`
    return `azi, ${fmtTime(date)}`
  }
  if (days === 1) return `ieri, ${fmtTime(date)}`
  if (days < 20) return `acum ${days} zile`
  if (days < 31) return `acum ${days} de zile`
  return fmtDate(date)
}

/** peste 2 zile · mâine · azi · a expirat */
export function fmtUntil(value: DateInput, fallback = "—"): string {
  const date = toDate(value)
  if (!date) return fallback
  const now = new Date()
  if (date.getTime() < now.getTime()) return "a expirat"
  const days = Math.round((startOfDay(date) - startOfDay(now)) / DAY)
  if (days <= 0) return "azi"
  if (days === 1) return "mâine"
  if (days < 20) return `peste ${days} zile`
  return fmtDate(date)
}

/** 3.980 EUR (no decimals when there are none) */
export function fmtMoney(amount: number | string | null | undefined, currency = "EUR"): string {
  const value = typeof amount === "string" ? Number.parseFloat(amount) : amount
  if (value === null || value === undefined || Number.isNaN(value)) return "—"
  return new Intl.NumberFormat("ro-RO", {
    style: "currency",
    currency,
    minimumFractionDigits: Number.isInteger(value) ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(value)
}

export function fmtNumber(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—"
  return new Intl.NumberFormat("ro-RO").format(value)
}

/** Romanian plural: plural(3, "contract", "contracte") → "3 contracte"; 20+ takes "de". */
export function plural(count: number, one: string, many: string): string {
  if (count === 1) return `1 ${one}`
  const tail = count % 100
  const needsDe = count >= 20 && (tail === 0 || tail >= 20)
  return `${fmtNumber(count)} ${needsDe ? "de " : ""}${many}`
}

/** The name people see for a client: the name when there is one, otherwise the e-mail. */
export function clientLabel(client: { name?: string | null; email?: string | null; client_name?: string | null; client_email?: string | null }): string {
  return client.name || client.client_name || client.email || client.client_email || "Client fără nume"
}

const KNOWN_ERRORS: Record<string, string> = {
  "Email required": "Completează adresa de e-mail.",
  "Internal server error": "Serverul a întâmpinat o problemă. Încearcă din nou peste puțin.",
  "Client not found": "Clientul nu mai există.",
  "Contract not found": "Contractul nu mai există.",
  "Contract already signed": "Contractul este deja semnat.",
  "Contract is no longer available for signing": "Contractul a fost retras și nu mai poate fi semnat.",
  "Signature required": "Lipsește semnătura.",
  "Invite not found": "Invitația nu mai există.",
  "Feedback not found": "Mesajul nu mai există.",
  "Milestone not found": "Etapa nu mai există.",
  "Title required": "Scrie un titlu.",
  "url is required": "Scrie adresa site-ului.",
  "Template not found": "Șablonul nu mai există.",
  "Package not found": "Pachetul nu mai există.",
  "Failed to fetch": "Nu am putut ajunge la server. Verifică legătura la internet și încearcă din nou.",
}

/** A sentence a person can act on, whatever was thrown. */
export function errorText(error: unknown, fallback = "Ceva nu a mers. Încearcă din nou."): string {
  if (error instanceof ApiError) {
    if (KNOWN_ERRORS[error.message]) return KNOWN_ERRORS[error.message]
    if (error.status >= 500) return KNOWN_ERRORS["Internal server error"]
    if (error.status === 401) return "Sesiunea a expirat. Intră din nou în cont."
    if (error.status === 403) return "Nu ai acces la această secțiune."
    if (error.status === 429) return "Prea multe încercări într-un timp scurt. Așteaptă un minut și încearcă din nou."
    return error.message || fallback
  }
  if (error instanceof Error) {
    if (KNOWN_ERRORS[error.message]) return KNOWN_ERRORS[error.message]
    if (error.name === "TypeError") return KNOWN_ERRORS["Failed to fetch"]
    return error.message || fallback
  }
  return fallback
}

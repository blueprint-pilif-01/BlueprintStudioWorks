/** The journal, in words: what each recorded action means for a person reading it. */

export type ActivityEntry = {
  id: number
  client_id?: number | null
  admin_id?: number | null
  action: string
  description?: string | null
  metadata?: Record<string, unknown> | null
  created_at: string
  client_email?: string | null
  client_name?: string | null
}

export const ACTIVITY_LABELS: Record<string, string> = {
  contract_generated: "Contract trimis",
  contract_signed: "Contract semnat",
  contract_cancelled: "Contract retras",
  feedback_sent: "Mesaj primit",
  feedback_replied: "Răspuns trimis",
  package_assigned: "Pachet adăugat",
  milestone_created: "Etapă adăugată",
  milestone_updated: "Etapă actualizată",
  client_invite_accepted: "Cont creat",
  password_changed: "Parolă schimbată",
  password_reset: "Parolă resetată",
}

const STAGE_STATUS: Record<string, string> = {
  completed: "încheiată",
  in_progress: "în lucru",
  pending: "pusă în așteptare",
}

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : ""
}

export function activityLabel(action: string): string {
  return ACTIVITY_LABELS[action] || action.replace(/_/g, " ")
}

/** One sentence for a journal row. `forClient` speaks to the client ("ai semnat"), otherwise about them. */
export function activitySentence(entry: ActivityEntry, forClient = false): string {
  const meta = entry.metadata || {}
  const number = text(meta.contract_number)
  const quoted = /"([^"]+)"/.exec(entry.description || "")?.[1] || text(meta.title)

  switch (entry.action) {
    case "contract_generated": {
      const pkg = text(meta.package_name)
      return `Contractul ${number} a fost trimis spre semnare${pkg ? ` (${pkg})` : ""}`.replace("  ", " ")
    }
    case "contract_signed":
      return forClient ? `Ai semnat contractul ${number}`.trim() : `Contractul ${number} a fost semnat`.replace("  ", " ")
    case "contract_cancelled":
      return `Contractul ${number} a fost retras`.replace("  ", " ")
    case "feedback_sent": {
      const subject = text(meta.subject)
      const lead = forClient ? "Ai trimis un mesaj" : "Mesaj nou"
      return subject ? `${lead}: „${subject}”` : lead
    }
    case "feedback_replied":
      return forClient ? "Ai primit un răspuns la mesajul tău" : "Ai răspuns la un mesaj"
    case "package_assigned": {
      const pkg = text(meta.package_name)
      return pkg ? `Pachetul „${pkg}” a fost adăugat` : "Un pachet a fost adăugat"
    }
    case "milestone_created":
      return quoted ? `Etapă nouă în proiect: ${quoted}` : "Etapă nouă în proiect"
    case "milestone_updated": {
      const status = STAGE_STATUS[text(meta.status)] || "actualizată"
      return quoted ? `Etapa „${quoted}” este ${status}` : `O etapă este ${status}`
    }
    case "client_invite_accepted":
      return forClient ? "Ți-ai creat contul" : "Și-a creat contul"
    case "password_changed":
      return "Parola a fost schimbată"
    case "password_reset":
      return "Parola a fost resetată prin e-mail"
    default:
      return entry.description || activityLabel(entry.action)
  }
}

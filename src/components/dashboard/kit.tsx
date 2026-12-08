import {
  forwardRef,
  useEffect,
  useId,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type ComponentType,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from "react"
import { Link } from "react-router-dom"
import { AlertTriangle, ArrowLeft, CheckCircle2, Info, Loader2, X, XCircle } from "lucide-react"
import { cn } from "@/lib/utils"
import type { LoadState } from "./use-load"
import { ModalLayer } from "./modal-layer"

/*
 * The dashboard kit: every admin and client page is built from these pieces,
 * so a button, a field or an empty state looks and behaves the same everywhere.
 * Styles live in dashboard.css (classes prefixed bp-).
 */

export type Tone = "neutral" | "info" | "ok" | "wait" | "bad"
type IconType = ComponentType<{ className?: string; "aria-hidden"?: boolean | "true" | "false" }>

/* ---------- Page and title block ---------- */

export function Page({ children, wide, className }: { children: ReactNode; wide?: boolean; className?: string }) {
  return <div className={cn("bp-page", wide && "bp-page--wide", className)}>{children}</div>
}

export type TitleCell = { label: string; value: ReactNode; tone?: Exclude<Tone, "neutral" | "info"> }

type TitleBlockProps = {
  /** Sheet code: A-01 for admin pages, C-01 for client pages. */
  code: string
  title: ReactNode
  subtitle?: ReactNode
  cells?: TitleCell[]
  actions?: ReactNode
  back?: { to: string; label: string }
}

/** The page header: a drawing title block with the sheet code, the title and the page's key figures. */
export function TitleBlock({ code, title, subtitle, cells, actions, back }: TitleBlockProps) {
  return (
    <header className="bp-tb">
      <div className="bp-tb-code">
        <span className="bp-tb-label">Planșa</span>
        <strong>{code}</strong>
      </div>
      <div className="bp-tb-main">
        <div className="bp-tb-text">
          {back && (
            <Link to={back.to} className="bp-tb-back">
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden />
              {back.label}
            </Link>
          )}
          <h1 className="bp-tb-title">{title}</h1>
          {subtitle && <p className="bp-tb-sub">{subtitle}</p>}
        </div>
        {actions && <div className="bp-tb-actions">{actions}</div>}
      </div>
      {cells && cells.length > 0 && (
        <dl className="bp-tb-cells">
          {cells.map((cell) => (
            <div key={cell.label} className="bp-tb-cell">
              <dt className="bp-tb-label">{cell.label}</dt>
              <dd className="bp-tb-value" data-tone={cell.tone}>
                {cell.value}
              </dd>
            </div>
          ))}
        </dl>
      )}
    </header>
  )
}

/* ---------- Sheets ---------- */

type SheetProps = {
  title?: ReactNode
  count?: ReactNode
  actions?: ReactNode
  footer?: ReactNode
  /** No inner padding: for lists and tables that run edge to edge. */
  flush?: boolean
  children: ReactNode
  className?: string
  id?: string
  labelledBy?: string
}

export function Sheet({ title, count, actions, footer, flush, children, className, id }: SheetProps) {
  const headingId = useId()
  return (
    <section id={id} className={cn("bp-sheet", className)} aria-labelledby={title ? headingId : undefined}>
      {(title || actions) && (
        <div className="bp-sheet-head">
          <h2 id={headingId} className="bp-sheet-title">
            {title}
            {count !== undefined && count !== null && <span className="bp-sheet-count">{count}</span>}
          </h2>
          {actions && <div className="bp-actions">{actions}</div>}
        </div>
      )}
      {flush ? children : <div className="bp-sheet-body">{children}</div>}
      {footer && <div className="bp-sheet-foot">{footer}</div>}
    </section>
  )
}

/* ---------- Buttons ---------- */

type ButtonVariant = "primary" | "secondary" | "ghost" | "danger"

type ButtonLook = {
  variant?: ButtonVariant
  size?: "sm" | "md"
  icon?: IconType
  block?: boolean
}

function buttonClass({ variant = "secondary", size = "md", block }: ButtonLook, className?: string) {
  return cn(
    "bp-btn",
    variant !== "secondary" && `bp-btn--${variant}`,
    size === "sm" && "bp-btn--sm",
    block && "bp-btn--block",
    className
  )
}

type ButtonProps = ButtonLook & ButtonHTMLAttributes<HTMLButtonElement> & { loading?: boolean }

export function Button({ variant, size, icon: Icon, block, loading, disabled, className, children, type = "button", ...rest }: ButtonProps) {
  return (
    <button
      type={type}
      className={buttonClass({ variant, size, block }, className)}
      disabled={disabled || loading}
      data-loading={loading ? "true" : undefined}
      {...rest}
    >
      {loading ? <Loader2 className="bp-spin" aria-hidden /> : Icon ? <Icon aria-hidden /> : null}
      {children}
    </button>
  )
}

type LinkButtonProps = ButtonLook & {
  to?: string
  href?: string
  /** Opens in a new tab (external addresses and previews). */
  external?: boolean
  download?: string
  className?: string
  children: ReactNode
  "aria-label"?: string
}

export function LinkButton({ to, href, external, download, variant, size, icon: Icon, block, className, children, ...rest }: LinkButtonProps) {
  const content = (
    <>
      {Icon ? <Icon aria-hidden /> : null}
      {children}
    </>
  )
  const classes = buttonClass({ variant, size, block }, className)
  if (to) {
    return (
      <Link to={to} className={classes} {...rest}>
        {content}
      </Link>
    )
  }
  return (
    <a href={href} className={classes} download={download} {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})} {...rest}>
      {content}
    </a>
  )
}

/**
 * A destructive action that asks once, in place: the first press arms it and
 * shows "yes / no" beside it, so nothing is lost to a slip and no dialog opens.
 */
export function ConfirmButton({
  label,
  confirmLabel,
  question = "Sigur?",
  onConfirm,
  icon,
  size = "sm",
  variant = "danger",
}: {
  label: string
  confirmLabel: string
  question?: string
  onConfirm: () => Promise<void> | void
  icon?: IconType
  size?: "sm" | "md"
  variant?: ButtonVariant
}) {
  const [armed, setArmed] = useState(false)
  const [busy, setBusy] = useState(false)

  if (!armed) {
    return (
      <Button variant={variant} size={size} icon={icon} onClick={() => setArmed(true)}>
        {label}
      </Button>
    )
  }
  return (
    <span className="bp-actions" role="group" aria-label={question}>
      <span className="bp-note">{question}</span>
      <Button
        variant="danger"
        size={size}
        loading={busy}
        onClick={async () => {
          setBusy(true)
          try {
            await onConfirm()
          } finally {
            setBusy(false)
            setArmed(false)
          }
        }}
      >
        {confirmLabel}
      </Button>
      <Button size={size} onClick={() => setArmed(false)} disabled={busy}>
        Nu
      </Button>
    </span>
  )
}

/* ---------- Fields ---------- */

type FieldProps = {
  label: string
  hint?: ReactNode
  error?: string | null
  optional?: boolean
  /** Receives the id and aria attributes to put on the control. */
  children: (control: { id: string; "aria-describedby"?: string; "aria-invalid"?: boolean }) => ReactNode
  className?: string
}

export function Field({ label, hint, error, optional, children, className }: FieldProps) {
  const id = useId()
  const hintId = `${id}-hint`
  const errorId = `${id}-error`
  const describedBy = [hint ? hintId : null, error ? errorId : null].filter(Boolean).join(" ") || undefined
  return (
    <div className={cn("bp-field", className)}>
      <label htmlFor={id} className="bp-field-label">
        {label}
        {optional && <small>opțional</small>}
      </label>
      {children({ id, "aria-describedby": describedBy, "aria-invalid": error ? true : undefined })}
      {hint && (
        <span id={hintId} className="bp-field-hint">
          {hint}
        </span>
      )}
      {error && (
        <span id={errorId} className="bp-field-error" role="alert">
          {error}
        </span>
      )}
    </div>
  )
}

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(function Input({ className, ...rest }, ref) {
  return <input ref={ref} className={cn("bp-input", className)} {...rest} />
})

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(function Textarea(
  { className, ...rest },
  ref
) {
  return <textarea ref={ref} className={cn("bp-input", className)} {...rest} />
})

export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement>>(function Select({ className, children, ...rest }, ref) {
  return (
    <select ref={ref} className={cn("bp-input", className)} {...rest}>
      {children}
    </select>
  )
})

/* ---------- Status, notices ---------- */

export function Status({ tone = "neutral", children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return (
    <span className={cn("bp-status", className)} data-tone={tone === "neutral" ? undefined : tone}>
      {children}
    </span>
  )
}

const NOTICE_ICONS: Record<Tone, IconType> = {
  neutral: Info,
  info: Info,
  ok: CheckCircle2,
  wait: AlertTriangle,
  bad: XCircle,
}

export function Notice({
  tone = "info",
  title,
  children,
  action,
  className,
}: {
  tone?: Tone
  title?: ReactNode
  children?: ReactNode
  action?: ReactNode
  className?: string
}) {
  const Icon = NOTICE_ICONS[tone]
  return (
    <div className={cn("bp-notice", className)} data-tone={tone === "neutral" ? undefined : tone} role={tone === "bad" ? "alert" : "status"}>
      <Icon aria-hidden />
      <div className="bp-notice-body">
        {title && <strong>{title}</strong>}
        {children}
      </div>
      {action}
    </div>
  )
}

/* ---------- Tabs ---------- */

export { Tabs, TabLinks, TabPanel, type TabItem, type TabLink } from "./dashboard-tabs"

/** A small set of exclusive filters. */
export function Segmented<Id extends string>({
  options,
  value,
  onChange,
  label,
}: {
  options: { id: Id; label: string }[]
  value: Id
  onChange: (id: Id) => void
  label: string
}) {
  return (
    <div className="bp-seg" role="group" aria-label={label}>
      {options.map((option) => (
        <button key={option.id} type="button" aria-pressed={option.id === value} onClick={() => onChange(option.id)}>
          {option.label}
        </button>
      ))}
    </div>
  )
}

/* ---------- Table ---------- */

export type Column<T> = {
  key: string
  header: string
  cell: (row: T) => ReactNode
  /** num = monospaced figures, right aligned; end = right aligned (actions). */
  align?: "num" | "end"
  /** Hide the label in the stacked phone layout (for the leading cell and for actions). */
  bare?: boolean
  width?: string
}

type DataTableProps<T> = {
  columns: Column<T>[]
  rows: T[]
  rowKey: (row: T) => string | number
  /** Makes the whole row a link (the first column carries the real link for keyboards). */
  rowHref?: (row: T) => string | undefined
  caption: string
}

/** A table on wide screens; on phones each row becomes a block of label–value lines. */
export function DataTable<T>({ columns, rows, rowKey, rowHref, caption }: DataTableProps<T>) {
  const [lead, ...rest] = columns
  return (
    <>
      <div className="bp-table-wrap" data-stack="true">
        <table className="bp-table">
          <caption className="sr-only">{caption}</caption>
          <thead>
            <tr>
              {columns.map((column) => (
                <th key={column.key} scope="col" style={column.width ? { width: column.width } : undefined} className={cn(column.align === "num" && "bp-num", column.align === "end" && "bp-end")}>
                  {column.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const href = rowHref?.(row)
              return (
                <tr key={rowKey(row)}>
                  {columns.map((column, index) => (
                    <td key={column.key} className={cn(column.align === "num" && "bp-num", column.align === "end" && "bp-end")}>
                      {index === 0 && href ? (
                        <Link to={href} className="font-semibold hover:underline hover:underline-offset-4">
                          {column.cell(row)}
                        </Link>
                      ) : (
                        column.cell(row)
                      )}
                    </td>
                  ))}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <ul className="bp-cards" aria-label={caption}>
        {rows.map((row) => {
          const href = rowHref?.(row)
          // A card can be one big link only when nothing inside it is a control of its own.
          const wholeCardLinks = Boolean(href) && rest.every((column) => !column.bare)
          const lines = rest.map((column) =>
            column.bare ? (
              <div key={column.key}>{column.cell(row)}</div>
            ) : (
              <div key={column.key} className="bp-card-line">
                <span>{column.header}</span>
                <span className={column.align === "num" ? "bp-mono" : undefined}>{column.cell(row)}</span>
              </div>
            )
          )
          return (
            <li key={rowKey(row)}>
              {wholeCardLinks && href ? (
                <Link to={href} className="bp-card">
                  <div className="bp-card-lead">{lead.cell(row)}</div>
                  {lines}
                </Link>
              ) : (
                <div className="bp-card">
                  {href ? (
                    <Link to={href} className="bp-card-lead hover:underline hover:underline-offset-4">
                      {lead.cell(row)}
                    </Link>
                  ) : (
                    <div className="bp-card-lead">{lead.cell(row)}</div>
                  )}
                  {lines}
                </div>
              )}
            </li>
          )
        })}
      </ul>
    </>
  )
}

/* ---------- Empty, loading, error ---------- */

export function Empty({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="bp-empty">
      <p className="bp-empty-title">{title}</p>
      {children && <p>{children}</p>}
      {action && <div className="bp-empty-action">{action}</div>}
    </div>
  )
}

export function SkeletonRows({ rows = 4 }: { rows?: number }) {
  return (
    <div aria-hidden="true">
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className="bp-row">
          <div className="bp-row-main">
            <span className="bp-skel" style={{ width: `${58 - (index % 3) * 12}%` }} />
            <span className="bp-skel" style={{ width: `${34 + (index % 2) * 10}%`, marginTop: "0.5rem", height: "0.625rem" }} />
          </div>
          <span className="bp-skel" style={{ width: "4.5rem", height: "1.5rem" }} />
        </div>
      ))}
    </div>
  )
}

/**
 * One way to show "loading / failed / ready" for a part of a page.
 * While there is no data yet it shows skeleton rows; a failed load says so and offers a retry.
 */
export function Loaded<T>({
  state,
  children,
  rows = 4,
  padded,
}: {
  state: LoadState<T>
  children: (data: T) => ReactNode
  rows?: number
  /** The error sits inside a padded sheet body (true) or directly in a flush sheet (false). */
  padded?: boolean
}) {
  if (state.data !== null) {
    return (
      <>
        {state.error && (
          <div className={padded ? "mb-4" : "p-4"}>
            <LoadError message={state.error} onRetry={state.reload} />
          </div>
        )}
        {children(state.data)}
      </>
    )
  }
  if (state.error) {
    return (
      <div className={padded ? undefined : "p-4"}>
        <LoadError message={state.error} onRetry={state.reload} />
      </div>
    )
  }
  return (
    <div role="status" aria-label="Se încarcă">
      <SkeletonRows rows={rows} />
    </div>
  )
}

export function LoadError({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <Notice
      tone="bad"
      action={
        onRetry ? (
          <Button size="sm" onClick={onRetry}>
            Încearcă din nou
          </Button>
        ) : undefined
      }
    >
      {message}
    </Notice>
  )
}

/* ---------- Stage line ---------- */

export type Stage = { title: string; status: "pending" | "in_progress" | "completed" | string }

const STAGE_WORD: Record<string, string> = {
  completed: "încheiată",
  in_progress: "în lucru",
  pending: "urmează",
}

/** Marks the first unfinished stage as the one in work when none is flagged, so the line always shows where the project is. */
export function withCurrentStage<T extends Stage>(stages: T[]): T[] {
  if (stages.some((stage) => stage.status === "in_progress")) return stages
  const next = stages.findIndex((stage) => stage.status !== "completed")
  if (next === -1) return stages
  return stages.map((stage, index) => (index === next ? { ...stage, status: "in_progress" } : stage))
}

/**
 * The project's stages as a ruled bar: filled = done, hatched = in work, empty = to come.
 * `full` writes each stage's name under its segment (hidden on phones, where the page lists them).
 */
export function StageLine({ stages, variant = "compact", label }: { stages: Stage[]; variant?: "compact" | "full"; label?: string }) {
  if (stages.length === 0) return null
  const shown = withCurrentStage(stages)
  return (
    <ol className={cn("bp-stages", variant === "full" && "bp-stages--full")} aria-label={label || "Etapele proiectului"}>
      {shown.map((stage, index) => (
        <li key={`${index}-${stage.title}`} className="bp-stage" data-status={stage.status}>
          <span className="bp-stage-bar" />
          {variant === "full" ? (
            <span className="bp-stage-name">
              {stage.title}
              <span className="sr-only">, {STAGE_WORD[stage.status] || stage.status}</span>
            </span>
          ) : (
            <span className="sr-only">
              {stage.title}, {STAGE_WORD[stage.status] || stage.status}
            </span>
          )}
        </li>
      ))}
    </ol>
  )
}

/* ---------- Side panel ---------- */

type PanelProps = {
  open: boolean
  onClose: () => void
  title: string
  description?: ReactNode
  footer?: ReactNode
  children: ReactNode
  size?: "md" | "lg"
}

/** A panel from the right for a short task that needs the list behind it kept in place. */
export function Panel({ open, onClose, title, description, footer, children, size = "md" }: PanelProps) {
  if (!open) return null
  return (
    <ModalLayer className="bp-panel-root" label={title} onClose={onClose}>
      <div className={cn("bp-panel", size === "lg" && "bp-panel--lg")}>
        <div className="bp-panel-head">
          <div className="min-w-0">
            <h2 className="bp-sheet-title">
              {title}
            </h2>
            {description && <p className="bp-note mt-1">{description}</p>}
          </div>
          <button type="button" className="bp-x" onClick={onClose} aria-label="Închide">
            <X aria-hidden />
          </button>
        </div>
        <div className="bp-panel-body" data-lenis-prevent>
          {children}
        </div>
        {footer && <div className="bp-panel-foot">{footer}</div>}
      </div>
    </ModalLayer>
  )
}

/* ---------- Small pieces ---------- */

/** A date or code set in the monospaced figures the sheets use for measurements. */
export function Mono({ children, className, title }: { children: ReactNode; className?: string; title?: string }) {
  return (
    <span className={cn("bp-mono", className)} title={title}>
      {children}
    </span>
  )
}

/** A short-lived confirmation after an action ("Salvat", "Link copiat"). */
export function useFlash(ms = 2600): [string | null, (message: string) => void] {
  const [message, setMessage] = useState<string | null>(null)
  const timer = useRef<number | undefined>(undefined)
  useEffect(() => () => window.clearTimeout(timer.current), [])
  const flash = (text: string) => {
    setMessage(text)
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setMessage(null), ms)
  }
  return [message, flash]
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    return false
  }
}

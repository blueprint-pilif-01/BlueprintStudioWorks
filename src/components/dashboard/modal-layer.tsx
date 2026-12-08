import { useLayoutEffect, useRef, type KeyboardEvent, type ReactNode } from "react"

type ModalLayerProps = {
  label: string
  className: string
  onClose: () => void
  children: ReactNode
}

function cycleFocus(event: KeyboardEvent<HTMLDialogElement>) {
  if (event.key !== "Tab") return
  const dialog = event.currentTarget
  const controls = Array.from(dialog.querySelectorAll<HTMLElement>("a[href], button, input, select, textarea, [tabindex]"))
    .filter((element) => element.tabIndex >= 0 && !element.matches(":disabled") && element.getClientRects().length > 0)
  const first = controls[0]
  const last = controls[controls.length - 1]
  if (!first) return
  const edge = event.shiftKey ? first : last
  if (document.activeElement === edge || document.activeElement === dialog) {
    event.preventDefault()
    const destination = event.shiftKey ? last : first
    destination.focus()
  }
}

export function ModalLayer({ label, className, onClose, children }: ModalLayerProps) {
  const ref = useRef<HTMLDialogElement>(null)

  useLayoutEffect(() => {
    const dialog = ref.current
    dialog?.showModal()
    return () => dialog?.close()
  }, [])

  return (
    <dialog
      ref={ref}
      className={`bp-overlay ${className}`}
      aria-label={label}
      onKeyDown={cycleFocus}
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      {children}
    </dialog>
  )
}

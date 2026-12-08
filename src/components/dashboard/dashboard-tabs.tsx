import { useLayoutEffect, useRef, type ReactNode } from "react"
import { NavLink, useLocation } from "react-router-dom"

/** Reveal the active item in its strip without scrolling the surrounding page. */
function useVisibleTab<T extends HTMLElement>(value: string) {
  const ref = useRef<T>(null)
  useLayoutEffect(() => {
    const strip = ref.current
    const active = strip?.querySelector<HTMLElement>('[aria-selected="true"], [aria-current="page"]')
    if (!strip || !active) return
    const reveal = () => {
      const item = active.getBoundingClientRect()
      const bounds = strip.getBoundingClientRect()
      if (item.left < bounds.left) strip.scrollLeft += item.left - bounds.left
      else if (item.right > bounds.right) strip.scrollLeft += item.right - bounds.right
    }
    reveal()
    const observer = new ResizeObserver(reveal)
    observer.observe(strip)
    // Counts and loaded fonts can move the selected item without changing its own width.
    for (const item of strip.children) observer.observe(item)
    return () => observer.disconnect()
  }, [value])
  return ref
}

export type TabItem<Id extends string = string> = { id: Id; label: string; count?: number; hot?: boolean }

/** Tabs that switch a part of the page (state lives in the page, usually in ?tab=). */
export function Tabs<Id extends string>({
  tabs,
  panelId,
  value,
  onChange,
  label,
}: {
  panelId: string
  tabs: TabItem<Id>[]
  value: Id
  onChange: (id: Id) => void
  label: string
}) {
  const strip = useVisibleTab<HTMLDivElement>(value)
  return (
    <div ref={strip} className="bp-tabs" role="tablist" aria-label={label}>
      {tabs.map((tab, index) => (
        <button
          key={tab.id}
          type="button"
          role="tab"
          id={`${panelId}-${tab.id}`}
          aria-controls={panelId}
          aria-selected={tab.id === value}
          tabIndex={tab.id === value ? 0 : -1}
          onKeyDown={(event) => {
            const last = tabs.length - 1
            const destinations: Record<string, number> = {
              ArrowLeft: index === 0 ? last : index - 1,
              ArrowRight: index === last ? 0 : index + 1,
              Home: 0,
              End: last,
            }
            const next = destinations[event.key]
            if (next === undefined) return
            event.preventDefault()
            strip.current?.querySelectorAll<HTMLButtonElement>('[role="tab"]')[next]?.focus()
          }}
          className="bp-tabs-item"
          onClick={() => onChange(tab.id)}
        >
          {tab.label}
          {tab.count !== undefined && tab.count > 0 && (
            <span className="bp-tabs-count" data-hot={tab.hot ? "true" : undefined}>
              {tab.count}
            </span>
          )}
        </button>
      ))}
    </div>
  )
}

export type TabLink = { to: string; label: string; count?: number; hot?: boolean; end?: boolean }

/** Tabs that are pages of their own (each has an address). */
export function TabLinks({ tabs, label }: { tabs: TabLink[]; label: string }) {
  const { pathname } = useLocation()
  const strip = useVisibleTab<HTMLElement>(pathname)
  return (
    <nav ref={strip} className="bp-tabs" aria-label={label}>
      {tabs.map((tab) => (
        <NavLink key={tab.to} to={tab.to} end={tab.end} className="bp-tabs-item">
          {tab.label}
          {tab.count !== undefined && tab.count > 0 && (
            <span className="bp-tabs-count" data-hot={tab.hot ? "true" : undefined}>
              {tab.count}
            </span>
          )}
        </NavLink>
      ))}
    </nav>
  )
}

export function TabPanel({ id, value, className, children }: { id: string; value: string; className?: string; children: ReactNode }) {
  return (
    <div role="tabpanel" id={id} aria-labelledby={`${id}-${value}`} tabIndex={0} className={className}>
      {children}
    </div>
  )
}

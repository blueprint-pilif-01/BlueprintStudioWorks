import type { ReactNode } from "react"
import { cn } from "@/lib/utils"

/**
 * Libre Baskerville italic accent — same treatment as Blueprint Working Claude
 * hero ("refuse" in Sites that refuse to blend in).
 */
export function Accent({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <em
      className={cn(
        "hero-tagline-accent font-accent font-normal italic leading-[1.1] pb-[0.08em]",
        className
      )}
    >
      {children}
    </em>
  )
}

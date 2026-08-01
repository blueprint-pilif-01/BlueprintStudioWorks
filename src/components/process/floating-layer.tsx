import type { ReactNode } from "react"
import { cn } from "@/lib/utils"

type FloatingLayerProps = {
  children: ReactNode
  reducedMotion?: boolean
  className?: string
  depth?: number
  phase?: number
}

/** Slow ambient depth shared by the Process story's text surfaces. */
export function FloatingLayer({
  children,
  className,
}: FloatingLayerProps) {
  return (
    <div className={cn(className)}>
      {children}
    </div>
  )
}

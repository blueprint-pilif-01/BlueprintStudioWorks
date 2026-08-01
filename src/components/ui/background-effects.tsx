import { cn } from "@/lib/utils"

interface BackgroundEffectsProps {
  variant?: "hero" | "edge" | "minimal" | "portfolio" | "divine"
  className?: string
}

export function BackgroundEffects({ variant = "hero", className }: BackgroundEffectsProps) {
  if (variant === "edge") {
    return (
      <div className={cn("fixed inset-0 pointer-events-none -z-10", className)}>
        <div className="grid-bg" />
        <div className="dots-field" aria-hidden="true" />
        <div className="blob-stage-edge" aria-hidden="true">
          <div className="blob blob-edge-left" />
          <div className="blob blob-edge-right" />
        </div>
      </div>
    )
  }

  if (variant === "minimal") {
    return (
      <div className={cn("fixed inset-0 pointer-events-none -z-10", className)}>
        <div className="grid-bg" />
        <div className="dots-field" aria-hidden="true" />
      </div>
    )
  }

  if (variant === "portfolio") {
    return (
      <div className={cn("fixed inset-0 pointer-events-none -z-10", className)}>
        <div className="grid-bg" />
        <div className="dots-field" aria-hidden="true" />
        <div className="blob-stage-portfolio" aria-hidden="true">
          <div className="blob-portfolio-1" />
          <div className="blob-portfolio-2" />
          <div className="blob-portfolio-3" />
          <div className="blob-portfolio-4" />
          <div className="blob-portfolio-5" />
        </div>
      </div>
    )
  }

  if (variant === "divine") {
    return (
      <div className={cn("fixed inset-0 pointer-events-none -z-10", className)}>
        <div className="grid-bg" />
        <div className="dots-field" aria-hidden="true" />
        <div className="blob-stage-divine" aria-hidden="true">
          <div className="blob-divine-1" />
          <div className="blob-divine-2" />
        </div>
      </div>
    )
  }

  return (
    <div className={cn("fixed inset-0 pointer-events-none -z-10", className)}>
      <div className="grid-bg" />
      <div className="dots-field" aria-hidden="true" />
    </div>
  )
}

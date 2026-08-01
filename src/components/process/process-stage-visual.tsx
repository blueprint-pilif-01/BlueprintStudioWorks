import { lazy, Suspense } from "react"
import type { ProcessStageVisual as ProcessStageVisualName } from "./process-story-state"

const ProcessStageVisualCanvas = lazy(() =>
  import("./process-stage-visual-canvas").then((module) => ({
    default: module.ProcessStageVisualCanvas,
  }))
)

type ProcessStageVisualProps = {
  variant: ProcessStageVisualName
  active: boolean
  reducedMotion: boolean
}

export function ProcessStageVisual({
  variant,
  active,
  reducedMotion,
}: ProcessStageVisualProps) {
  if (!active) return null

  return (
    <div className="h-full w-full" aria-hidden>
      <Suspense fallback={null}>
        <ProcessStageVisualCanvas
          variant={variant}
          active={active}
          reducedMotion={reducedMotion}
        />
      </Suspense>
    </div>
  )
}

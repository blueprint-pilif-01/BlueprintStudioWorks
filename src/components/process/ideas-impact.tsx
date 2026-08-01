import { lazy, Suspense, useEffect, type RefObject } from "react"

const loadIdeasImpactCanvas = () =>
  import("./ideas-impact-canvas").then((module) => ({ default: module.IdeasImpactCanvas }))

const IdeasImpactCanvas = lazy(loadIdeasImpactCanvas)

type IdeasImpactProps = {
  active: boolean
  preload: boolean
  reducedMotion: boolean
  canvasRef: RefObject<HTMLElement | null>
  yourRRef: RefObject<HTMLSpanElement | null>
  ideasIRef: RefObject<HTMLSpanElement | null>
}

export function IdeasImpact({
  active,
  preload,
  reducedMotion,
  canvasRef,
  yourRRef,
  ideasIRef,
}: IdeasImpactProps) {
  useEffect(() => {
    if (preload) void loadIdeasImpactCanvas()
  }, [preload])

  if (!active) return null

  return (
    <div className="h-full w-full overflow-visible" aria-hidden>
      <Suspense fallback={null}>
        <IdeasImpactCanvas
          active={active}
          reducedMotion={reducedMotion}
          canvasRef={canvasRef}
          yourRRef={yourRRef}
          ideasIRef={ideasIRef}
        />
      </Suspense>
    </div>
  )
}

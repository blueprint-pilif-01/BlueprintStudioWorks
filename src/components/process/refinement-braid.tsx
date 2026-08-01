import { lazy, Suspense, useEffect } from "react"

const loadRefinementBraidCanvas = () =>
  import("./refinement-braid-canvas").then((module) => ({
    default: module.RefinementBraidCanvas,
  }))

const RefinementBraidCanvas = lazy(loadRefinementBraidCanvas)

type RefinementBraidProps = {
  progress: number
  active: boolean
  preload: boolean
  reducedMotion: boolean
}

export function RefinementBraid({
  progress,
  active,
  preload,
  reducedMotion,
}: RefinementBraidProps) {
  useEffect(() => {
    if (preload) void loadRefinementBraidCanvas()
  }, [preload])

  if (!active) return null

  return (
    <div className="h-full w-full" aria-hidden>
      <Suspense fallback={null}>
        <RefinementBraidCanvas
          progress={progress}
          active={active}
          reducedMotion={reducedMotion}
        />
      </Suspense>
    </div>
  )
}

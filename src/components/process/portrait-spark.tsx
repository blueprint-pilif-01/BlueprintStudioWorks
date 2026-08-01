import { Suspense, lazy } from "react"
import { useReducedMotion } from "framer-motion"

const PortraitSparkCanvas = lazy(() =>
  import("./portrait-spark-canvas").then((m) => ({ default: m.PortraitSparkCanvas }))
)

/** Chrome 3D spark — same star as the hero scroll story, pinned on the portrait. */
export function PortraitSpark() {
  const reduce = useReducedMotion()

  return (
    <div
      className="pointer-events-none absolute right-0 top-0 z-30 h-[5.25rem] w-[5.25rem] translate-x-[38%] -translate-y-[38%] sm:h-[6rem] sm:w-[6rem]"
      aria-hidden
    >
      <Suspense fallback={null}>
        <PortraitSparkCanvas reducedMotion={!!reduce} />
      </Suspense>
    </div>
  )
}

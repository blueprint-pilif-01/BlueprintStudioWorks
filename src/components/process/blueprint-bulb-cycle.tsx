import { lazy, Suspense } from "react"

const BlueprintBulbCanvas = lazy(() =>
  import("./blueprint-bulb-canvas").then((m) => ({ default: m.BlueprintBulbCanvas }))
)

type BlueprintBulbProps = {
  active: boolean
  reducedMotion: boolean
}

/** The single 3D idea-bulb — it flickers on when the Blueprint chapter arrives,
 *  then holds a steady glow. Mounted only while visible so its WebGL context is
 *  released when the chapter scrolls away. */
export function BlueprintBulb({ active, reducedMotion }: BlueprintBulbProps) {
  if (!active) return null

  return (
    <div className="h-full w-full" aria-hidden>
      <Suspense fallback={null}>
        <BlueprintBulbCanvas lit reducedMotion={reducedMotion} />
      </Suspense>
    </div>
  )
}

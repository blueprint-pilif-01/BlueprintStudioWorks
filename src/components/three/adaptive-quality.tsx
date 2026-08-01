import { useThree } from "@react-three/fiber"
import { PerformanceMonitor } from "@react-three/drei"
import { useEffect } from "react"
import { sceneDprFloor } from "@/lib/device"

/**
 * Runtime-adaptive resolution. Sits inside a <Canvas> and continuously scales
 * the renderer's pixel ratio between [min, max] based on the *measured* frame
 * rate — so a device that struggles drops resolution instead of dropping
 * frames, and one that copes climbs back to full sharpness. This is the piece
 * the old static "tier computed once at load" approach was missing.
 *
 * `min` defaults to the tier's {@link sceneDprFloor}, which on weaker tiers dips
 * below native resolution so struggling integrated GPUs get real fill-rate
 * relief — but only under measured load; capable machines stay at full `max`.
 */
export function AdaptiveQuality({ min = sceneDprFloor(), max }: { min?: number; max: number }) {
  const setDpr = useThree((state) => state.setDpr)
  const floor = Math.min(min, max)

  useEffect(() => {
    setDpr(max)
  }, [max, setDpr])

  return (
    <PerformanceMonitor
      flipflops={3}
      onChange={({ factor }) => setDpr(floor + factor * (max - floor))}
      onFallback={() => setDpr(floor)}
    />
  )
}

import { lazy, Suspense } from "react"
import { useReducedMotion } from "framer-motion"

const RotaryPhoneCanvas = lazy(() =>
  import("./rotary-phone-canvas").then((m) => ({ default: m.RotaryPhoneCanvas }))
)

type RotaryPhoneProps = {
  active: boolean
  reducedMotion?: boolean
}

/** Vintage rotary phone — client conversation metaphor for Ch. 01. */
export function RotaryPhone({ active, reducedMotion }: RotaryPhoneProps) {
  const reduce = useReducedMotion()
  const motionOff = reducedMotion ?? !!reduce

  if (!active) return null

  return (
    <div
      className="h-full w-full overflow-visible"
      role="img"
      aria-label="A floating iridescent rotary telephone, representing the first conversation with a client"
    >
      <Suspense fallback={<div className="h-full w-full" aria-hidden />}>
        <RotaryPhoneCanvas reducedMotion={motionOff} />
      </Suspense>
    </div>
  )
}

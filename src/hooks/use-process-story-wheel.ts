import { useEffect, useRef, useState } from "react"
import { PROCESS_STORY_MAX } from "@/components/process/process-chapters"

// Momentum scroll. A wheel notch or swipe injects velocity that then coasts and
// eases out on its own, so one deliberate flick carries the story smoothly
// forward instead of forcing you to scroll over and over. Higher sensitivity =
// further per flick; FRICTION closer to 1 = a longer, smoother glide.
const SCROLL_SENSITIVITY = 0.0001 // wheel pixels → injected velocity
const TOUCH_SENSITIVITY = 0.00028 // touch pixels → injected velocity
const FRICTION = 0.955 // per-frame velocity decay (closer to 1 = longer glide)
const MAX_VELOCITY = 0.022 // caps how far a single flick can fling
const MAX_WHEEL_VELOCITY = 0.014 // mouse wheels should feel controlled, not flingy
const MIN_VELOCITY = 0.00035 // below this the glide has effectively stopped

const MAX_WHEEL_DELTA_PX = 180

function smoothstep(edge0: number, edge1: number, x: number) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)))
  return t * t * (3 - 2 * t)
}

/**
 * Felt-scroll equalizer. The four chapter stages (Direction→Launch) each span
 * ~2.0 units of story progress, while the earlier beats (Discovery, Ideas,
 * Blueprint) span only ~1.0–1.5 — so the stages used to demand far more
 * scrolling for the same amount of story, and the page felt lopsided. We make
 * progress advance faster through the later regions to even out the per-section
 * scroll distance. Crucially this lives in the *input* layer: it does NOT retime
 * any scene, so the choreography thresholds duplicated across the WebGL canvases
 * (e.g. the refinement braid's 8.0–11.78 range) stay perfectly in sync.
 */
function progressSpeed(p: number) {
  const blueprint = smoothstep(2.4, 2.7, p) * (1 - smoothstep(3.9, 4.2, p))
  const stages = smoothstep(3.9, 4.2, p) * (1 - smoothstep(11.9, 12.2, p))
  return 1 + 0.16 * blueprint + 0.28 * stages
}

function clampProgress(value: number) {
  return Math.max(0, Math.min(PROCESS_STORY_MAX, value))
}

function normalizedWheelDelta(event: WheelEvent) {
  const pixels =
    event.deltaMode === 1
      ? event.deltaY * 16
      : event.deltaMode === 2
        ? event.deltaY * window.innerHeight
        : event.deltaY

  return Math.max(-MAX_WHEEL_DELTA_PX, Math.min(MAX_WHEEL_DELTA_PX, pixels))
}

export function useProcessStoryScroll() {
  const qaProgress = import.meta.env.DEV
    ? clampProgress(Number(new URLSearchParams(window.location.search).get("__story")) || 0)
    : 0
  const [progress, setProgress] = useState(qaProgress)
  const currentRef = useRef(qaProgress)
  const velocityRef = useRef(0)
  const rafRef = useRef(0)

  useEffect(() => {
    const tick = () => {
      rafRef.current = 0
      let velocity = velocityRef.current
      const current = currentRef.current
      // The felt-scroll equalizer scales the *advance*, so the same flick covers
      // more raw progress through the denser stage region (keeping the feel even).
      let next = current + velocity * progressSpeed(current)

      if (next <= 0) {
        next = 0
        velocity = 0
      } else if (next >= PROCESS_STORY_MAX) {
        next = PROCESS_STORY_MAX
        velocity = 0
      } else {
        velocity *= FRICTION
      }

      if (Math.abs(velocity) < MIN_VELOCITY) velocity = 0
      velocityRef.current = velocity
      currentRef.current = next
      setProgress(next)

      if (velocity !== 0) rafRef.current = requestAnimationFrame(tick)
    }

    const schedule = () => {
      if (rafRef.current === 0) rafRef.current = requestAnimationFrame(tick)
    }

    const addVelocity = (delta: number, maxVelocity = MAX_VELOCITY) => {
      let velocity = Math.max(
        -maxVelocity,
        Math.min(maxVelocity, velocityRef.current + delta)
      )
      // Don't let velocity pile up against either end of the story.
      if (currentRef.current <= 0 && velocity < 0) velocity = 0
      if (currentRef.current >= PROCESS_STORY_MAX && velocity > 0) velocity = 0
      velocityRef.current = velocity
      schedule()
    }

    const onWheel = (event: WheelEvent) => {
      event.preventDefault()
      event.stopPropagation()
      addVelocity(
        normalizedWheelDelta(event) * SCROLL_SENSITIVITY,
        MAX_WHEEL_VELOCITY
      )
    }

    let touchStartY = 0

    const onTouchStart = (event: TouchEvent) => {
      touchStartY = event.touches[0]?.clientY ?? 0
    }

    const onTouchMove = (event: TouchEvent) => {
      const currentY = event.touches[0]?.clientY ?? touchStartY
      const delta = touchStartY - currentY
      touchStartY = currentY
      if (Math.abs(delta) < 0.5) return
      event.preventDefault()
      event.stopPropagation()
      addVelocity(delta * TOUCH_SENSITIVITY)
    }

    const jumpTo = (next: number) => {
      const clamped = clampProgress(next)
      velocityRef.current = 0
      currentRef.current = clamped
      setProgress(clamped)
    }

    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target
      if (
        target instanceof HTMLElement &&
        target.closest("a, button, input, textarea, select, [contenteditable='true']")
      ) {
        return
      }

      if (event.key === "Home") {
        event.preventDefault()
        jumpTo(0)
        return
      }
      if (event.key === "End") {
        event.preventDefault()
        jumpTo(PROCESS_STORY_MAX)
        return
      }

      const forward =
        event.key === "ArrowDown" ||
        event.key === "PageDown" ||
        (event.key === " " && !event.shiftKey)
      const backward =
        event.key === "ArrowUp" ||
        event.key === "PageUp" ||
        (event.key === " " && event.shiftKey)

      if (!forward && !backward) return
      event.preventDefault()
      addVelocity((forward ? 1 : -1) * 0.014)
    }

    document.addEventListener("wheel", onWheel, { passive: false, capture: true })
    window.addEventListener("touchstart", onTouchStart, { passive: true })
    window.addEventListener("touchmove", onTouchMove, { passive: false })
    window.addEventListener("keydown", onKeyDown)

    return () => {
      document.removeEventListener("wheel", onWheel, { capture: true })
      window.removeEventListener("touchstart", onTouchStart)
      window.removeEventListener("touchmove", onTouchMove)
      window.removeEventListener("keydown", onKeyDown)
      cancelAnimationFrame(rafRef.current)
    }
  }, [])

  return progress
}

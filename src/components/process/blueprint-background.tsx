import { useEffect, useMemo, useRef, useState } from "react"
import { useLocation } from "react-router-dom"
import {
  logoLayoutRef,
  subscribeLogoLayout,
} from "@/components/hero/logo-layout-context"
import { useReducedMotion } from "@/hooks/use-reduced-motion"
import { isBlueprintBackgroundRoute } from "@/lib/process-like-routes"

const BLUE = "oklch(22% 0.072 255)"
const LINE = "rgba(239, 246, 255, 0.46)"
const LINE_SOFT = "rgba(239, 246, 255, 0.16)"

const CELL = 32
const MAJOR_EVERY = 5
const FRAME = 22
const DIRECT_ENTRY_DURATION = 1600
/** Final resting opacity of the grid layer. */
const GRID_OPACITY = 0.85
/** Opacity reaches full this early in the draw, so lines appear then finish
 * sketching their length — matches the "draw-facade" feel from CalulAlb. */
const OPACITY_LEAD = 0.35

type GridLine = {
  key: string
  x1: number
  y1: number
  x2: number
  y2: number
  len: number
  major: boolean
}

function smoothstep(edge0: number, edge1: number, x: number) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)))
  return t * t * (3 - 2 * t)
}

/** cubic-bezier(p1x,p1y,p2x,p2y) → easing fn, solved via Newton's method.
 * Mirrors CalulAlb's `cubic-bezier(0.33, 0, 0.2, 1)` draw curve. */
function cubicBezier(p1x: number, p1y: number, p2x: number, p2y: number) {
  const cx = 3 * p1x
  const bx = 3 * (p2x - p1x) - cx
  const ax = 1 - cx - bx
  const cy = 3 * p1y
  const by = 3 * (p2y - p1y) - cy
  const ay = 1 - cy - by
  const sampleX = (t: number) => ((ax * t + bx) * t + cx) * t
  const sampleY = (t: number) => ((ay * t + by) * t + cy) * t
  const slopeX = (t: number) => (3 * ax * t + 2 * bx) * t + cx
  return (x: number) => {
    let t = x
    for (let i = 0; i < 6; i += 1) {
      const err = sampleX(t) - x
      if (Math.abs(err) < 1e-4) break
      const d = slopeX(t)
      if (Math.abs(d) < 1e-6) break
      t -= err / d
    }
    return sampleY(t)
  }
}

const easeDraw = cubicBezier(0.33, 0, 0.2, 1)

function useViewportSize() {
  const [size, setSize] = useState(() => ({
    w: typeof window === "undefined" ? 1440 : window.innerWidth,
    h: typeof window === "undefined" ? 900 : window.innerHeight,
  }))

  useEffect(() => {
    let frame = 0
    const onResize = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() =>
        setSize({ w: window.innerWidth, h: window.innerHeight })
      )
    }
    window.addEventListener("resize", onResize)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener("resize", onResize)
    }
  }, [])

  return size
}

function buildLines(w: number, h: number): GridLine[] {
  const lines: GridLine[] = []
  const halfCols = Math.ceil(w / CELL / 2) + 1
  const halfRows = Math.ceil(h / CELL / 2) + 1
  const centerX = Math.round(w / 2) + 0.5
  const centerY = Math.round(h / 2) + 0.5

  // Both axes share one integer pixel step and originate at the viewport
  // centre. Every complete cell is therefore exactly CELL × CELL at any
  // viewport size; only the unavoidable edge fragments are clipped.
  for (let i = -halfCols; i <= halfCols; i += 1) {
    const x = centerX + i * CELL
    lines.push({
      key: `v-${i}`,
      x1: x,
      y1: 0,
      x2: x,
      y2: h,
      len: h,
      major: Math.abs(i) % MAJOR_EVERY === 0,
    })
  }
  for (let j = -halfRows; j <= halfRows; j += 1) {
    const y = centerY + j * CELL
    lines.push({
      key: `h-${j}`,
      x1: 0,
      y1: y,
      x2: w,
      y2: y,
      len: w,
      major: Math.abs(j) % MAJOR_EVERY === 0,
    })
  }
  return lines
}

export function BlueprintBackground() {
  const { pathname } = useLocation()
  const reducedMotion = useReducedMotion()
  const rootRef = useRef<HTMLDivElement>(null)
  const gridWrapRef = useRef<HTMLDivElement>(null)
  const frameRef = useRef<SVGRectElement>(null)
  const cornersRef = useRef<SVGGElement>(null)
  const lineRefs = useRef<Map<string, SVGLineElement>>(new Map())
  // `done` latches once the one-shot direct draw has played, so it can never
  // re-arm and replay while we stay on /process.
  const directEntryRef = useRef({ active: false, start: 0, progress: 1, done: false })

  const { w, h } = useViewportSize()
  const lines = useMemo(() => buildLines(w, h), [w, h])
  const framePerimeter = (w - FRAME * 2 + (h - FRAME * 2)) * 2

  useEffect(() => {
    // Reset when we leave /process so a future direct visit can draw in again.
    if (!isBlueprintBackgroundRoute(pathname)) {
      directEntryRef.current = { active: false, start: 0, progress: 1, done: false }
      return
    }

    // Play the one-shot draw once per visit. A direct visit (reload / deep link
    // / history nav) has an idle morph, so nothing else is animating the grid.
    // Arriving via the home→process transition has morphDirection "to-process"
    // and is skipped here — gridProgress drives that reveal instead.
    if (directEntryRef.current.done) return
    if (!reducedMotion && logoLayoutRef.current.morphDirection === "idle") {
      directEntryRef.current = { active: true, start: 0, progress: 0, done: false }
    }
  }, [pathname, reducedMotion])

  useEffect(() => {
    let raf = 0

    const renderFrame = (now: number) => {
      raf = 0
      const { morphT, mode, gridProgress } = logoLayoutRef.current
      const entry = directEntryRef.current
      if (entry.active) {
        if (entry.start === 0) entry.start = now
        const time = Math.min(1, (now - entry.start) / DIRECT_ENTRY_DURATION)
        entry.progress = easeDraw(time)
        if (time >= 1) {
          entry.active = false
          entry.done = true
        }
      }

      // Draw amount 0..1 — every line sketches in together (no stagger, no
      // trace). The line draws its full length while the opacity leads in early.
      const draw = entry.active ? Math.min(gridProgress, entry.progress) : gridProgress
      const fade = Math.min(1, draw / OPACITY_LEAD)
      // Keep drawing while gridProgress > 0 — including after the route swaps to
      // home mid-transition, so /process → home can finish the blueprint draw-out.
      const active = gridProgress > 0.001 && (mode === "process" || draw > 0.001)
      const root = rootRef.current

      if (root) {
        root.style.visibility = active ? "visible" : "hidden"
        root.style.pointerEvents = "none"
        if (active) {
          root.style.opacity = String(Math.min(1, Math.max(morphT, fade) * 1.15))
        }
      }

      if (active) {
        const gridWrap = gridWrapRef.current
        if (gridWrap) gridWrap.style.opacity = String(GRID_OPACITY)

        for (const line of lines) {
          const el = lineRefs.current.get(line.key)
          if (!el) continue
          el.style.strokeDashoffset = String(line.len * (1 - draw))
          el.style.opacity = String(fade)
        }

        if (frameRef.current) {
          frameRef.current.style.strokeDashoffset = String(framePerimeter * (1 - draw))
          frameRef.current.style.opacity = String(fade)
        }
        if (cornersRef.current) {
          cornersRef.current.style.opacity = String(smoothstep(0.55, 1, draw))
        }

        // Latch once fully drawn (whether via the transition or the direct
        // draw) so the arm-effect can never mistake the resting grid for a
        // fresh entry and replay it.
        if (draw >= 0.999) entry.done = true
      }

      // Keep a rAF loop alive while the direct draw plays, and as a bootstrap
      // until the grid first resolves on /process (the layout system doesn't
      // always re-notify on a fresh load). Once drawn, stop — no idle loop.
      if (entry.active || gridProgress > 0.001 || (isBlueprintBackgroundRoute(pathname) && !entry.done)) schedule()
    }

    // GSAP updates several layout values per tick. Render the SVG once per
    // browser frame, and stop scheduling entirely while the blueprint is idle.
    const schedule = () => {
      if (raf === 0) raf = requestAnimationFrame(renderFrame)
    }

    const unsubscribe = subscribeLogoLayout(schedule)
    schedule()
    return () => {
      unsubscribe()
      cancelAnimationFrame(raf)
    }
  }, [lines, framePerimeter, pathname, reducedMotion])

  const corner = 14

  return (
    <div
      ref={rootRef}
      className="pointer-events-none fixed inset-0 z-[5]"
      style={{ visibility: "hidden" }}
      aria-hidden="true"
    >
      <div className="absolute inset-0" style={{ backgroundColor: BLUE }} />
      <div
        className="absolute inset-0"
        style={{
          background:
            "radial-gradient(80% 72% at 18% 8%, oklch(36% 0.11 252 / 0.42), transparent 64%), radial-gradient(76% 68% at 88% 88%, oklch(13% 0.045 258 / 0.48), transparent 70%)",
        }}
      />

      <div ref={gridWrapRef} className="absolute inset-0" style={{ willChange: "opacity" }}>
        <svg
          className="absolute inset-0 h-full w-full"
          viewBox={`0 0 ${w} ${h}`}
          preserveAspectRatio="xMidYMid slice"
        >
          <g>
            {lines.map((line) => (
              <line
                key={line.key}
                ref={(el) => {
                  if (el) lineRefs.current.set(line.key, el)
                  else lineRefs.current.delete(line.key)
                }}
                x1={line.x1}
                y1={line.y1}
                x2={line.x2}
                y2={line.y2}
                stroke={line.major ? LINE : LINE_SOFT}
                strokeWidth={line.major ? 1 : 0.75}
                vectorEffect="non-scaling-stroke"
                strokeDasharray={line.len}
                strokeDashoffset={line.len}
                opacity={0}
              />
            ))}
          </g>

          <rect
            ref={frameRef}
            x={FRAME}
            y={FRAME}
            width={w - FRAME * 2}
            height={h - FRAME * 2}
            fill="none"
            stroke={LINE}
            strokeWidth={1.1}
            vectorEffect="non-scaling-stroke"
            strokeDasharray={framePerimeter}
            strokeDashoffset={framePerimeter}
            opacity={0}
          />

          <g ref={cornersRef} opacity={0}>
            {[
              [FRAME, FRAME],
              [w - FRAME, FRAME],
              [FRAME, h - FRAME],
              [w - FRAME, h - FRAME],
            ].map(([cx, cy], index) => (
              <g key={`corner-${index}`}>
                <line
                  x1={cx - corner}
                  y1={cy}
                  x2={cx + corner}
                  y2={cy}
                  stroke={LINE}
                  strokeWidth={1.1}
                  vectorEffect="non-scaling-stroke"
                />
                <line
                  x1={cx}
                  y1={cy - corner}
                  x2={cx}
                  y2={cy + corner}
                  stroke={LINE}
                  strokeWidth={1.1}
                  vectorEffect="non-scaling-stroke"
                />
              </g>
            ))}
          </g>
        </svg>
      </div>
    </div>
  )
}

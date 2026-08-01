import { useEffect, useRef } from "react"
import { onScrollProgress } from "./scroll-stage"

/**
 * Full-page fixed background that continuously morphs from daylight to deep
 * ink as the page scrolls. No section seams — every value is interpolated
 * from one scroll progress number.
 */

type Stop = {
  at: number
  base: [number, number, number]
  glowA: [number, number, number]
  glowB: [number, number, number]
  glowC: [number, number, number]
}

// Brand daylight — same hues as before, drawn softer (not washed to grey).
const STOPS: Stop[] = [
  { at: 0.0, base: [228, 236, 252], glowA: [72, 218, 255], glowB: [255, 128, 205], glowC: [168, 132, 255] },
  { at: 0.5, base: [194, 196, 238], glowA: [98, 200, 248], glowB: [238, 148, 218], glowC: [148, 118, 238] },
  { at: 0.64, base: [55, 48, 105], glowA: [60, 164, 211], glowB: [163, 82, 207], glowC: [100, 80, 207] },
  { at: 0.82, base: [16, 16, 38], glowA: [35, 116, 166], glowB: [111, 58, 157], glowC: [76, 57, 177] },
  { at: 1.0, base: [7, 9, 18], glowA: [21, 65, 92], glowB: [66, 31, 83], glowC: [47, 38, 109] },
]

function lerp(a: number, b: number, t: number) {
  return a + (b - a) * t
}

function sampleStops(p: number) {
  let lo = STOPS[0]
  let hi = STOPS[STOPS.length - 1]
  for (let i = 0; i < STOPS.length - 1; i += 1) {
    if (p >= STOPS[i].at && p <= STOPS[i + 1].at) {
      lo = STOPS[i]
      hi = STOPS[i + 1]
      break
    }
  }
  const span = hi.at - lo.at || 1
  const t = Math.max(0, Math.min(1, (p - lo.at) / span))
  const mix = (k: "base" | "glowA" | "glowB" | "glowC") =>
    `rgb(${Math.round(lerp(lo[k][0], hi[k][0], t))}, ${Math.round(
      lerp(lo[k][1], hi[k][1], t)
    )}, ${Math.round(lerp(lo[k][2], hi[k][2], t))})`
  return {
    base: mix("base"),
    glowA: mix("glowA"),
    glowB: mix("glowB"),
    glowC: mix("glowC"),
  }
}

export function MorphingBackground() {
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const paint = (p: number) => {
      const el = ref.current
      if (!el) return
      const { base, glowA, glowB, glowC } = sampleStops(p)
      const ax = 20 + p * 18
      const ay = 24 + p * 10
      const bx = 82 - p * 16
      const by = 70 - p * 18
      const cx = 52 - p * 8
      const cy = 12 + p * 22
      el.style.background = `
        radial-gradient(60vw 60vw at ${ax}% ${ay}%, color-mix(in srgb, ${glowA} 48%, transparent) 0%, transparent 64%),
        radial-gradient(58vw 58vw at ${bx}% ${by}%, color-mix(in srgb, ${glowB} 42%, transparent) 0%, transparent 65%),
        radial-gradient(52vw 52vw at ${cx}% ${cy}%, color-mix(in srgb, ${glowC} 40%, transparent) 0%, transparent 68%),
        ${base}
      `
    }

    const unsubscribe = onScrollProgress(paint)

    return () => {
      unsubscribe()
    }
  }, [])

  return (
    <div
      ref={ref}
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
      style={{ background: "rgb(228,236,252)" }}
      aria-hidden="true"
    >
      <div className="ambient-dots-field" aria-hidden />
      <div className="home-color-vignette" />
    </div>
  )
}

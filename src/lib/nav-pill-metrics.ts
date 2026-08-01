/** Live navbar dock geometry — updated by ProcessNavPill / LogoNavBar for 3D logo alignment. */
export type NavDockMetrics = {
  centerX: number
  centerY: number
  height: number
  width: number
  ready: boolean
}

export const navPillMetricsRef: { current: NavDockMetrics } = {
  current: { centerX: 0, centerY: 0, height: 56, width: 280, ready: false },
}

export const navHeaderMetricsRef: { current: NavDockMetrics } = {
  current: { centerX: 0, centerY: 0, height: 56, width: 0, ready: false },
}

function readRem() {
  if (typeof window === "undefined") return 16
  return parseFloat(getComputedStyle(document.documentElement).fontSize) || 16
}

/** CSS-matched estimate when the pill isn't mounted yet (early morph). */
export function estimateNavPillCenterY(): number {
  if (typeof window === "undefined") return 48
  const rem = readRem()
  const top = Math.max(0.85 * rem, 0)
  const pillH = window.matchMedia("(min-width: 640px)").matches ? 3.3 * rem : 3.2 * rem
  return top + pillH / 2
}

export function estimateHeaderBarCenterY(): number {
  if (typeof window === "undefined") return 28
  const rem = readRem()
  // Bar content is 3.5rem tall below safe-area padding — approximate center.
  return 1.75 * rem
}

export function estimateDockHeightPx(kind: "pill" | "header"): number {
  const rem = readRem()
  if (kind === "header") return 3.5 * rem
  return window.matchMedia("(min-width: 640px)").matches ? 3.3 * rem : 3.2 * rem
}

export function measureNavDockElement(
  el: HTMLElement | null,
  target: { current: NavDockMetrics }
) {
  if (!el) {
    target.current = { ...target.current, ready: false }
    return
  }
  const rect = el.getBoundingClientRect()
  target.current = {
    centerX: rect.left + rect.width / 2,
    centerY: rect.top + rect.height / 2,
    height: rect.height,
    width: rect.width,
    ready: rect.height > 0,
  }
}

export function measureNavPillElement(el: HTMLElement | null) {
  measureNavDockElement(el, navPillMetricsRef)
}

/** Screen Y → R3F viewport Y (root position). */
export function screenYToViewportY(screenY: number, viewportHeight: number, canvasHeight: number) {
  return viewportHeight * (0.5 - screenY / canvasHeight)
}

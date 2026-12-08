import { useEffect, useRef, useState } from "react"
import { createPortal } from "react-dom"
import { useReducedMotion } from "framer-motion"
import { useLocation } from "react-router-dom"

const INTERACTIVE_SELECTOR = [
  "a[href]",
  "button:not(:disabled)",
  "input:not(:disabled)",
  "textarea:not(:disabled)",
  "select:not(:disabled)",
  "[role='button']",
  "[role='link']",
  "label[for]",
  "summary",
  "[data-cursor='pointer']",
  "[data-cursor='portfolio']",
].join(",")

const DISABLED_PREFIXES = ["/dashboard", "/admin"] as const

const BASE_SIZE = 10
const HOVER_SIZE = 32
const PORTFOLIO_SIZE = 44
const FOLLOW = 0.2
const SCALE_FOLLOW = 0.16
// Velocity-driven squash & stretch ("pressure"): the faster the cursor travels,
// the more the dot elongates along its direction of motion and thins across it.
const STRETCH_PER_PX = 0.02
const MAX_STRETCH = 0.6
const VELOCITY_SMOOTH = 0.3

function canUseCustomCursor() {
  if (typeof window === "undefined") return false
  return window.matchMedia("(hover: hover) and (pointer: fine)").matches
}

function isRouteDisabled(pathname: string) {
  return DISABLED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  )
}

function isInteractiveTarget(target: Element | null) {
  if (!target) return false
  if (target.closest("[data-cursor='native']")) return false
  return !!target.closest(INTERACTIVE_SELECTOR)
}

function isPortfolioTarget(target: Element | null) {
  if (!target) return false
  if (target.closest("[data-cursor='native']")) return false
  return !!target.closest("[data-cursor='portfolio']")
}

function targetSizeFor(element: Element | null) {
  if (isPortfolioTarget(element)) return PORTFOLIO_SIZE
  if (isInteractiveTarget(element)) return HOVER_SIZE
  return BASE_SIZE
}

function lerp(current: number, target: number, amount: number) {
  return current + (target - current) * amount
}

export function CustomCursor() {
  const { pathname } = useLocation()
  const reducedMotion = useReducedMotion()
  const dotRef = useRef<HTMLDivElement>(null)
  const pos = useRef({ x: -100, y: -100 })
  const target = useRef({ x: -100, y: -100 })
  const size = useRef(BASE_SIZE)
  const targetSize = useRef(BASE_SIZE)
  const velocity = useRef(0)
  const angle = useRef(0)
  const portfolioMode = useRef(false)
  const visible = useRef(false)
  const raf = useRef(0)

  const [pointerAvailable, setPointerAvailable] = useState(false)
  useEffect(() => setPointerAvailable(canUseCustomCursor()), [])
  const enabled = !isRouteDisabled(pathname) && !reducedMotion && pointerAvailable

  useEffect(() => {
    if (!enabled) {
      document.documentElement.classList.remove("custom-cursor-active")
      return
    }

    document.documentElement.classList.add("custom-cursor-active")

    const onMove = (event: MouseEvent) => {
      target.current = { x: event.clientX, y: event.clientY }
      visible.current = true
      const hit = document.elementFromPoint(event.clientX, event.clientY)
      portfolioMode.current = isPortfolioTarget(hit)
      targetSize.current = targetSizeFor(hit)
    }

    const onLeave = () => {
      visible.current = false
    }

    const tick = () => {
      const dot = dotRef.current
      if (dot) {
        const prevX = pos.current.x
        const prevY = pos.current.y
        pos.current.x = lerp(prevX, target.current.x, FOLLOW)
        pos.current.y = lerp(prevY, target.current.y, FOLLOW)
        size.current = lerp(size.current, targetSize.current, SCALE_FOLLOW)

        // Per-frame travel of the (already eased) dot is our pressure signal —
        // it naturally decays to zero as the cursor settles, easing the dot
        // back to a circle without any extra spring.
        const dx = pos.current.x - prevX
        const dy = pos.current.y - prevY
        const speed = Math.hypot(dx, dy)
        velocity.current = lerp(velocity.current, speed, VELOCITY_SMOOTH)
        if (speed > 0.4) angle.current = Math.atan2(dy, dx)

        // Keep the larger hover/portfolio rings calmer than the tiny dot.
        const calm = size.current > BASE_SIZE * 1.6 ? 0.5 : 1
        const stretch = Math.min(velocity.current * STRETCH_PER_PX, MAX_STRETCH) * calm
        const scaleX = 1 + stretch
        const scaleY = 1 - stretch * 0.6

        dot.style.transform = `translate3d(${pos.current.x}px, ${pos.current.y}px, 0) rotate(${angle.current}rad) scale(${scaleX}, ${scaleY}) translate(-50%, -50%)`
        dot.style.width = `${size.current}px`
        dot.style.height = `${size.current}px`
        dot.style.opacity = visible.current ? "1" : "0"
        dot.classList.toggle("custom-cursor-dot--portfolio", portfolioMode.current)
      }
      raf.current = requestAnimationFrame(tick)
    }

    window.addEventListener("mousemove", onMove, { passive: true })
    document.documentElement.addEventListener("mouseleave", onLeave)
    raf.current = requestAnimationFrame(tick)

    return () => {
      document.documentElement.classList.remove("custom-cursor-active")
      window.removeEventListener("mousemove", onMove)
      document.documentElement.removeEventListener("mouseleave", onLeave)
      cancelAnimationFrame(raf.current)
    }
  }, [enabled])

  if (!enabled || typeof document === "undefined") return null

  return createPortal(
    <div
      ref={dotRef}
      aria-hidden
      className="custom-cursor-dot pointer-events-none fixed left-0 top-0 z-[2147483646] rounded-full will-change-[transform,width,height,opacity]"
      style={{
        width: BASE_SIZE,
        height: BASE_SIZE,
        opacity: 0,
        transformOrigin: "0 0",
      }}
    />,
    document.body
  )
}

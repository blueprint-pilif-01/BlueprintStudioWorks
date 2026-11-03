import { useEffect } from "react"
import { useLocation } from "react-router-dom"
import type Lenis from "lenis"
import { useReducedMotion } from "@/hooks/use-reduced-motion"
import { getPerformanceTier } from "@/lib/device"

let lenisInstance: Lenis | null = null

const ANCHOR_OFFSET = -120

export function getLenis() {
  return lenisInstance
}

export function useSmoothScroll() {
  const reducedMotion = useReducedMotion()
  const { pathname } = useLocation()
  // Dashboards are data-heavy (tables, forms, modals) where momentum scrolling
  // feels wrong — keep them on native scroll. Everything else gets Lenis.
  const isDashboardRoute =
    pathname.startsWith("/dashboard") ||
    (pathname.startsWith("/admin") && pathname !== "/admin/login")

  useEffect(() => {
    // The home hero cannot scroll and lite/mobile devices deliberately use
    // native scrolling. Avoid parsing Lenis + ScrollTrigger on their critical
    // path; desktop content routes load them only when they are actually useful.
    if (
      reducedMotion ||
      isDashboardRoute ||
      pathname === "/" ||
      getPerformanceTier() === "lite"
    ) {
      return
    }

    let cancelled = false
    let dispose: (() => void) | undefined

    const setup = async () => {
      const [{ default: LenisRuntime }, { gsap }, { ScrollTrigger }] = await Promise.all([
        import("lenis"),
        import("gsap"),
        import("gsap/ScrollTrigger"),
      ])
      if (cancelled) return

      gsap.registerPlugin(ScrollTrigger)

      const lenis = new LenisRuntime({
        duration: 1.4,
        easing: (t) => Math.min(1, 1.001 - 2 ** (-10 * t)),
        smoothWheel: true,
        wheelMultiplier: 1.0,
        touchMultiplier: 1.4,
      })

      lenisInstance = lenis
      lenis.on("scroll", ScrollTrigger.update)

      ScrollTrigger.scrollerProxy(document.documentElement, {
        scrollTop(value) {
          if (arguments.length) {
            lenis.scrollTo(value ?? 0, { immediate: true })
          }
          return lenis.scroll
        },
        getBoundingClientRect() {
          return {
            top: 0,
            left: 0,
            width: window.innerWidth,
            height: window.innerHeight,
          }
        },
        pinType: document.documentElement.style.transform ? "transform" : "fixed",
      })

      const onTick = (time: number) => {
        lenis.raf(time * 1000)
      }

      gsap.ticker.add(onTick)
      gsap.ticker.lagSmoothing(0)

      const onRefresh = () => lenis.resize()
      ScrollTrigger.addEventListener("refresh", onRefresh)
      ScrollTrigger.refresh()

      const onVisibility = () => {
        if (document.hidden) lenis.stop()
        else lenis.start()
      }
      document.addEventListener("visibilitychange", onVisibility)

      const handleClick = (event: Event) => {
        const link = (event.target as HTMLElement).closest(
          'a[href^="#"]'
        ) as HTMLAnchorElement | null
        if (!link) return

        const href = link.getAttribute("href")
        if (!href || href === "#") return

        const target = document.querySelector<HTMLElement>(href)
        if (!target) return

        event.preventDefault()
        lenis.scrollTo(target, { offset: ANCHOR_OFFSET })
      }

      document.addEventListener("click", handleClick)

      dispose = () => {
        document.removeEventListener("click", handleClick)
        document.removeEventListener("visibilitychange", onVisibility)
        ScrollTrigger.removeEventListener("refresh", onRefresh)
        gsap.ticker.remove(onTick)
        lenis.destroy()
        if (lenisInstance === lenis) lenisInstance = null
        ScrollTrigger.scrollerProxy(document.documentElement, {})
        ScrollTrigger.clearScrollMemory()
        ScrollTrigger.refresh()
      }
    }

    void setup()

    return () => {
      cancelled = true
      dispose?.()
    }
  }, [reducedMotion, isDashboardRoute, pathname])

  useEffect(() => {
    if (!reducedMotion) return

    const handleClick = (event: Event) => {
      const link = (event.target as HTMLElement).closest(
        'a[href^="#"]'
      ) as HTMLAnchorElement | null
      if (!link) return

      const href = link.getAttribute("href")
      if (!href || href === "#") return

      const target = document.querySelector<HTMLElement>(href)
      if (!target) return

      event.preventDefault()
      target.scrollIntoView({ behavior: "auto", block: "start" })
    }

    document.addEventListener("click", handleClick)
    return () => document.removeEventListener("click", handleClick)
  }, [reducedMotion])
}

export function scrollToTop(immediate = false) {
  if (lenisInstance) {
    lenisInstance.scrollTo(0, { immediate })
    return
  }

  window.scrollTo({ top: 0, behavior: immediate ? "auto" : "smooth" })
}

export function scrollToElement(elementId: string) {
  const element = document.getElementById(elementId)
  if (!element) return

  if (lenisInstance) {
    lenisInstance.scrollTo(element, { offset: ANCHOR_OFFSET })
    return
  }

  element.scrollIntoView({ behavior: "smooth", block: "start" })
}

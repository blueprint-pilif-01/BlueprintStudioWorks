import { useEffect, useLayoutEffect, useRef, useState } from "react"
import { useReducedMotion } from "framer-motion"
import {
  logoLayoutRef,
  subscribeLogoLayout,
} from "@/components/hero/logo-layout-context"

/** Shared easing — matches portfolio entrance. */
export const ENTRANCE_EASE = [0.16, 1, 0.3, 1] as const

function smoothstep(edge0: number, edge1: number, x: number) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)))
  return t * t * (3 - 2 * t)
}

type UseFixedPageRevealOptions = {
  /** When true, page opacity follows the late portfolio morph window. */
  lateMorphReveal?: boolean
  failsafeMs?: number
}

/**
 * Fixed full-viewport pages (portfolio, contact) — sync opacity with logo morph
 * and defer content entrance until the morph has settled.
 */
export function useFixedPageReveal(options: UseFixedPageRevealOptions = {}) {
  const { lateMorphReveal = false, failsafeMs = 1500 } = options
  const rootRef = useRef<HTMLDivElement>(null)
  const [revealed, setRevealed] = useState(false)
  const reduce = useReducedMotion()

  useEffect(() => {
    if (reduce) {
      setRevealed(true)
      return
    }

    let cancelled = false
    let raf = 0
    let triggered = false

    const reveal = () => {
      if (cancelled || triggered) return
      triggered = true
      setRevealed(true)
    }

    const settled = () => {
      const { morphT, morphDirection } = logoLayoutRef.current
      return morphDirection === "idle" || morphT >= 0.98
    }

    raf = requestAnimationFrame(() => {
      if (settled()) reveal()
    })

    const unsubscribe = subscribeLogoLayout(() => {
      if (settled()) reveal()
    })

    const failsafe = window.setTimeout(reveal, failsafeMs)

    return () => {
      cancelled = true
      cancelAnimationFrame(raf)
      window.clearTimeout(failsafe)
      unsubscribe()
    }
  }, [reduce, failsafeMs])

  useLayoutEffect(() => {
    let raf = 0

    const apply = () => {
      const el = rootRef.current
      if (!el) return
      const { morphT, morphDirection } = logoLayoutRef.current

      if (morphDirection === "to-hero") {
        el.style.opacity = String(Math.min(1, morphT * 1.08 + 0.02))
        el.style.transform = ""
      } else if (morphDirection === "to-process") {
        const revealT = lateMorphReveal
          ? smoothstep(0.86, 1, morphT)
          : smoothstep(0.02, 0.28, morphT)
        el.style.opacity = String(Math.min(1, revealT))
        el.style.transform =
          revealT >= 0.99 ? "" : `translateY(${(1 - revealT) * 8}px)`
      } else {
        el.style.opacity = "1"
        el.style.transform = ""
      }
    }

    const schedule = () => {
      if (raf === 0) {
        raf = requestAnimationFrame(() => {
          raf = 0
          apply()
        })
      }
    }

    apply()
    const unsubscribe = subscribeLogoLayout(schedule)
    return () => {
      unsubscribe()
      cancelAnimationFrame(raf)
    }
  }, [lateMorphReveal])

  return { rootRef, revealed, reduce, entranceEase: ENTRANCE_EASE }
}

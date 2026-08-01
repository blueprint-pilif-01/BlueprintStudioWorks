import {
  createContext,
  useCallback,
  useContext,
  useLayoutEffect,
  useRef,
  useState,
  type MutableRefObject,
  type ReactNode,
} from "react"
import { flushSync } from "react-dom"
import { gsap } from "gsap"
import { useLocation, useNavigationType } from "react-router-dom"
import { layoutForPath, logoLayoutRef, patchLogoLayout } from "@/components/hero/logo-layout-context"
import { useReducedMotion } from "@/hooks/use-reduced-motion"
import { scrollToTop } from "@/hooks/use-smooth-scroll"
import {
  isBlueprintTransition,
  shouldAnimateRouteChange,
} from "@/hooks/use-process-navigate"
import { blueprintTransition } from "./process-transition-motion"
import { whiteFadeEnter, whiteFadeLeave, resetPageStyles } from "./page-transition-motion"

export type TransitionSnapshot = {
  active: boolean
  /** 0 idle, 0–1 optional progress for future effects */
  progress: number
  origin: [number, number]
}

type StartTransitionOptions = {
  to: string
  from: string
  origin: [number, number]
  onNavigate: () => void
}

type PageTransitionContextValue = {
  snapshotRef: MutableRefObject<TransitionSnapshot>
  isTransitioning: boolean
  startTransition: (options: StartTransitionOptions) => void
}

const PageTransitionContext = createContext<PageTransitionContextValue | null>(null)

export const pageTransitionRef: MutableRefObject<TransitionSnapshot> = {
  current: {
    active: false,
    progress: 0,
    origin: [0.5, 0.5],
  },
}

function PageTransitionHistorySync({
  startTransition,
}: {
  startTransition: (options: StartTransitionOptions) => void
}) {
  const location = useLocation()
  const navigationType = useNavigationType()
  const reducedMotion = useReducedMotion()
  const prevPathRef = useRef(location.pathname)

  useLayoutEffect(() => {
    const from = prevPathRef.current
    const to = location.pathname
    prevPathRef.current = to

    if (navigationType !== "POP" || from === to || pageTransitionRef.current.active) {
      return
    }

    if (!shouldAnimateRouteChange(from, to)) {
      return
    }

    if (reducedMotion) {
      const target = layoutForPath(to)
      if (target) patchLogoLayout(target)
      return
    }

    const fromLayout = layoutForPath(from)
    if (fromLayout) patchLogoLayout(fromLayout)

    startTransition({
      from,
      to,
      origin: [0.5, 0.5],
      onNavigate: () => {},
    })
  }, [location.pathname, navigationType, reducedMotion, startTransition])

  return null
}

export function PageTransitionProvider({ children }: { children: ReactNode }) {
  const [isTransitioning, setIsTransitioning] = useState(false)
  const snapshotRef = useRef<TransitionSnapshot>({
    active: false,
    progress: 0,
    origin: [0.5, 0.5],
  })
  const tweenRef = useRef<gsap.core.Timeline | null>(null)

  const sync = useCallback((patch: Partial<TransitionSnapshot>) => {
    snapshotRef.current = { ...snapshotRef.current, ...patch }
    pageTransitionRef.current = snapshotRef.current
  }, [])

  const startTransition = useCallback(
    ({ to, from, origin, onNavigate }: StartTransitionOptions) => {
      if (snapshotRef.current.active) return

      tweenRef.current?.kill()

      const blueprint = isBlueprintTransition(from, to)

      if (!blueprint) {
        resetPageStyles()
      }

      setIsTransitioning(true)
      sync({ active: true, progress: 0, origin })

      document.documentElement.classList.add("is-page-transitioning")

      const tl = gsap.timeline({
        onComplete: () => {
          sync({ active: false, progress: 0 })
          setIsTransitioning(false)
          document.documentElement.classList.remove("is-page-transitioning")
          if (!blueprint) resetPageStyles()
        },
      })

      tweenRef.current = tl

      if (blueprint) {
        tl.add(
          blueprintTransition({
            direction: to === "/" ? "to-hero" : "to-process",
            destination: to,
            snapshotRef: logoLayoutRef,
            onSync: patchLogoLayout,
            onNavigate: () => {
              flushSync(() => {
                onNavigate()
              })
              scrollToTop(true)
            },
          }),
          0
        )
        return
      }

      // Simple white fade for menu / standard route changes
      tl.add(whiteFadeLeave(), 0)

      tl.call(
        () => {
          flushSync(() => {
            onNavigate()
          })
          scrollToTop(true)
        },
        undefined,
        ">"
      )

      tl.call(() => whiteFadeEnter(), undefined, ">")
    },
    [sync]
  )

  return (
    <PageTransitionContext.Provider value={{ snapshotRef, isTransitioning, startTransition }}>
      <PageTransitionHistorySync startTransition={startTransition} />
      {children}
    </PageTransitionContext.Provider>
  )
}

export function usePageTransition() {
  const ctx = useContext(PageTransitionContext)
  if (!ctx) {
    return {
      snapshotRef: pageTransitionRef,
      isTransitioning: false,
      startTransition: () => {},
    }
  }
  return ctx
}

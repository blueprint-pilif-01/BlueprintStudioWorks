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
import { useLocation, useNavigationType } from "react-router-dom"
import { layoutForPath, patchLogoLayout } from "@/components/hero/logo-layout-context"
import { useReducedMotion } from "@/hooks/use-reduced-motion"
import {
  shouldAnimateRouteChange,
} from "@/hooks/use-process-navigate"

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

type KillableTransition = { kill: () => void }
let transitionRuntimePromise: ReturnType<typeof importTransitionRuntime> | null = null

function importTransitionRuntime() {
  return import("./page-transition-runtime")
}

export function preloadPageTransitionRuntime() {
  transitionRuntimePromise ??= importTransitionRuntime()
  return transitionRuntimePromise
}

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
  const tweenRef = useRef<KillableTransition | null>(null)
  const transitionIdRef = useRef(0)

  const sync = useCallback((patch: Partial<TransitionSnapshot>) => {
    snapshotRef.current = { ...snapshotRef.current, ...patch }
    pageTransitionRef.current = snapshotRef.current
  }, [])

  const startTransition = useCallback(
    ({ to, from, origin, onNavigate }: StartTransitionOptions) => {
      if (snapshotRef.current.active) return

      tweenRef.current?.kill()
      const transitionId = ++transitionIdRef.current

      setIsTransitioning(true)
      sync({ active: true, progress: 0, origin })

      document.documentElement.classList.add("is-page-transitioning")

      void preloadPageTransitionRuntime()
        .then(({ runPageTransition }) => {
          if (transitionIdRef.current !== transitionId || !snapshotRef.current.active) return
          tweenRef.current = runPageTransition({
            to,
            from,
            onNavigate,
            onComplete: () => {
              if (transitionIdRef.current !== transitionId) return
              tweenRef.current = null
              sync({ active: false, progress: 0 })
              setIsTransitioning(false)
              document.documentElement.classList.remove("is-page-transitioning")
            },
          })
        })
        .catch(() => {
          if (transitionIdRef.current !== transitionId) return
          onNavigate()
          sync({ active: false, progress: 0 })
          setIsTransitioning(false)
          document.documentElement.classList.remove("is-page-transitioning")
        })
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

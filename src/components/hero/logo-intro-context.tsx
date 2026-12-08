import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type MutableRefObject,
  type ReactNode,
} from "react"
import { useLocation } from "react-router-dom"
import { useReducedMotion } from "@/hooks/use-reduced-motion"
import { getPerformanceTier } from "@/lib/device"

// Set true by the 3D logo canvas once its gradient mask has loaded and it is
// rendering — the real signal that the hero is on screen, so the loader gates
// on this instead of a timer. Module-level so the canvas can flip it without
// React context tunneling.
let logoSceneReady = false

/** Called from inside the logo canvas when the hero is actually live. */
export function markLogoSceneReady() {
  logoSceneReady = true
}

export function isLogoSceneReady() {
  return logoSceneReady
}

export type LogoIntroPhase = "preload" | "loading" | "reveal" | "complete"

export type LogoIntroSnapshot = {
  phase: LogoIntroPhase
  /** B build-up 0..1 — drives flat→3D, black→colour, still→playful */
  progress: number
  /** Sibling letters + framing settle 0..1 */
  revealT: number
  /** White curtain opacity 1..0 */
  whiteOpacity: number
}

type LogoIntroContextValue = LogoIntroSnapshot & {
  setSceneReady: (ready: boolean) => void
  setAssetProgress: (value: number) => void
  snapshotRef: MutableRefObject<LogoIntroSnapshot>
}

const LogoIntroContext = createContext<LogoIntroContextValue | null>(null)

/** Shared ref readable inside the R3F canvas without React context tunneling */
export const introSnapshotRef: MutableRefObject<LogoIntroSnapshot> = {
  current: {
    phase: "loading",
    progress: 0,
    revealT: 0,
    whiteOpacity: 1,
  },
}

const introListeners = new Set<() => void>()

export function subscribeIntroSnapshot(listener: () => void) {
  introListeners.add(listener)
  return () => {
    introListeners.delete(listener)
  }
}

function notifyIntroSnapshot() {
  introListeners.forEach((listener) => listener())
}

// preload: a real loading screen (logo hidden) that fills the bar while the 3D
// assets actually load. Only once everything is in memory does the B appear and
// build up. loading: the black→colour build-up. reveal: the siblings settle in.
const LOAD_MS = 1450
const REVEAL_MS = 850
/** Minimum loading-screen duration, so the load always reads as deliberate. */
const MIN_PRELOAD_MS = 1200
/** The loading screen can never wait longer than this, even if an asset stalls. */
const MAX_WAIT_MS = 3600
/** Leave the final stretch for the B build-up so the bar never appears frozen at 90%. */
const PRELOAD_BAR_CAP = 0.82

function smoothstep(edge0: number, edge1: number, x: number) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)))
  return t * t * (3 - 2 * t)
}

function LogoLoadingBar({
  progress,
  phase,
}: {
  progress: number
  phase: LogoIntroPhase
}) {
  // Up through the loading screen and the build-up, then fades as letters take over.
  const visible = phase === "preload" || phase === "loading"
  const pct = Math.round(progress * 100)

  return (
    <div
      data-site-intro=""
      className="pointer-events-none fixed inset-0 z-[60] flex translate-y-[-3.5vh] items-end justify-center pb-[12vh] transition-opacity duration-400 ease-out"
      style={{ opacity: visible ? 1 : 0 }}
      aria-hidden="true"
    >
      <div
        className="w-[min(300px,66vw)]"
        role="progressbar"
        aria-valuenow={pct}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label="Loading logo"
      >
        <div className="h-[4px] w-full overflow-hidden rounded-full bg-[#0b1020]/10">
          <div
            className="h-full w-full origin-left rounded-full bg-[#0b1020] transition-transform duration-100 ease-out"
            style={{ transform: `scaleX(${progress})` }}
          />
        </div>
      </div>
    </div>
  )
}

export function LogoIntroProvider({ children }: { children: ReactNode }) {
  const { pathname } = useLocation()
  const reducedMotion = useReducedMotion()
  const lite = getPerformanceTier() === "lite"
  const skip = reducedMotion || pathname !== "/"
  // Mobile keeps the same choreography, compressed into a snappier cadence.
  // The scene-ready gate above still prevents it from outrunning the 3D asset.
  const preloadMs = lite ? 500 : MIN_PRELOAD_MS
  const loadMs = lite ? 700 : LOAD_MS
  const revealMs = lite ? 500 : REVEAL_MS

  const [phase, setPhase] = useState<LogoIntroPhase>(skip ? "complete" : "preload")
  const [progress, setProgress] = useState(skip ? 1 : 0)
  const [barProgress, setBarProgress] = useState(skip ? 1 : 0)
  const [revealT, setRevealT] = useState(skip ? 1 : 0)
  const [whiteOpacity, setWhiteOpacity] = useState(skip ? 0 : 1)
  const loadingBarStartRef = useRef(PRELOAD_BAR_CAP)

  const snapshotRef = useRef<LogoIntroSnapshot>({
    phase: skip ? "complete" : "preload",
    progress: skip ? 1 : 0,
    revealT: skip ? 1 : 0,
    whiteOpacity: skip ? 0 : 1,
  })

  const syncSnapshot = useCallback((next: Partial<LogoIntroSnapshot>, notify = true) => {
    snapshotRef.current = { ...snapshotRef.current, ...next }
    introSnapshotRef.current = snapshotRef.current
    if (notify) notifyIntroSnapshot()
  }, [])

  // Assets no longer gate the timeline — kept as a no-op so the drei progress
  // reporter can stay mounted without affecting pacing.
  const setAssetProgress = useCallback(() => {}, [])
  const setSceneReady = useCallback(() => {}, [])

  const contextValue = useMemo(
    () => ({
      phase,
      progress,
      revealT,
      whiteOpacity,
      setSceneReady,
      setAssetProgress,
      snapshotRef,
    }),
    [phase, progress, revealT, whiteOpacity, setSceneReady, setAssetProgress]
  )

  useEffect(() => {
    syncSnapshot({ phase, progress, revealT, whiteOpacity })
  }, [phase, progress, revealT, whiteOpacity, syncSnapshot])

  // Phase 0 — preload: the logo stays hidden while the bar fills with REAL load
  // progress. We hold here until the 3D logo is on screen AND every heavy asset
  // is in memory (and a minimum, so it always reads as a deliberate load),
  // bounded by MAX_WAIT_MS so a stalled asset can't strand the visitor.
  useEffect(() => {
    if (phase !== "preload" || skip) return

    let raf = 0
    let start: number | null = null
    let lastBarPaint = -1

    const tick = (now: number) => {
      if (start === null) start = now
      const elapsed = now - start
      const timeP = Math.min(1, elapsed / preloadMs)
      // Time-driven while the hero mask initializes. Secondary routes are
      // intentionally not downloaded until this intro has finished.
      const paced = smoothstep(0, 1, timeP) * PRELOAD_BAR_CAP
      const stallCreep =
        elapsed > preloadMs
          ? smoothstep(preloadMs, MAX_WAIT_MS, elapsed) * 0.12
          : 0
      const nextBarProgress = Math.min(0.94, paced + stallCreep)
      if (Math.abs(nextBarProgress - lastBarPaint) >= 0.008) {
        lastBarPaint = nextBarProgress
        setBarProgress(nextBarProgress)
      }

      const ready = elapsed >= preloadMs && isLogoSceneReady()
      if (ready || elapsed >= MAX_WAIT_MS) {
        loadingBarStartRef.current = nextBarProgress
        setPhase("loading")
        return
      }
      raf = window.requestAnimationFrame(tick)
    }

    raf = window.requestAnimationFrame(tick)
    return () => window.cancelAnimationFrame(raf)
  }, [phase, preloadMs, skip])

  // Phase 1 — loading: now that everything is loaded, reveal the B and let it
  // build up (flat black → colour) over a clean main thread, finishing the bar.
  useEffect(() => {
    if (phase !== "loading" || skip) return

    let raf = 0
    let start: number | null = null
    let lastBarPaint = -1

    const tick = (now: number) => {
      if (start === null) start = now
      const timeP = Math.min(1, (now - start) / loadMs)
      const eased = smoothstep(0, 1, timeP)

      syncSnapshot({ progress: eased }, false)
      const barStart = loadingBarStartRef.current
      const nextBarProgress = barStart + (1 - barStart) * eased
      if (Math.abs(nextBarProgress - lastBarPaint) >= 0.008) {
        lastBarPaint = nextBarProgress
        setBarProgress(nextBarProgress)
      }

      if (timeP >= 1) {
        setProgress(1)
        setBarProgress(1)
        syncSnapshot({ progress: 1 })
        setPhase("reveal")
        return
      }
      raf = window.requestAnimationFrame(tick)
    }

    raf = window.requestAnimationFrame(tick)
    return () => window.cancelAnimationFrame(raf)
  }, [loadMs, phase, skip, syncSnapshot])

  // Phase 2 — reveal: letters pop in, framing settles into place, white fades.
  useEffect(() => {
    if (phase !== "reveal" || skip) return

    setRevealT(0)
    syncSnapshot({ revealT: 0 })

    let raf = 0
    const start = performance.now()

    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / revealMs)
      const eased = 1 - (1 - t) ** 2.4
      const white = 1 - smoothstep(0.12, 0.82, eased)

      syncSnapshot({ revealT: eased, whiteOpacity: white }, false)

      if (t >= 1) {
        setRevealT(1)
        setWhiteOpacity(0)
        setPhase("complete")
        syncSnapshot({ revealT: 1, whiteOpacity: 0, phase: "complete" })
        return
      }
      raf = window.requestAnimationFrame(tick)
    }

    raf = window.requestAnimationFrame(tick)
    return () => window.cancelAnimationFrame(raf)
  }, [phase, revealMs, skip, syncSnapshot])

  return (
    <LogoIntroContext.Provider value={contextValue}>
      {children}
      <LogoLoadingBar progress={barProgress} phase={phase} />
    </LogoIntroContext.Provider>
  )
}

export function useLogoIntro() {
  const ctx = useContext(LogoIntroContext)
  const snapshot = useSyncExternalStore(
    subscribeIntroSnapshot,
    () => introSnapshotRef.current,
    () => introSnapshotRef.current
  )

  if (ctx) return ctx

  return {
    phase: snapshot.phase,
    progress: snapshot.progress,
    revealT: snapshot.revealT,
    whiteOpacity: snapshot.whiteOpacity,
    setSceneReady: () => {},
    setAssetProgress: () => {},
    snapshotRef: introSnapshotRef,
  }
}

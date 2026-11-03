import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type MutableRefObject,
  type ReactNode,
} from "react"
import { useLocation } from "react-router-dom"
import { isLogoRoute } from "@/lib/logo-routes"
import {
  isLightDockedRoute,
  isProcessRoute,
} from "@/lib/process-like-routes"

export type LogoLayoutMode = "hero" | "process" | "header"

export type MorphDirection = "idle" | "to-process" | "to-hero"

export type LogoLayoutSnapshot = {
  mode: LogoLayoutMode
  /** 0 hero framing → 1 process header framing */
  morphT: number
  /** 0 hidden → 1 blueprint grid fully drawn */
  gridProgress: number
  /** 0 brand gradient → 1 solid white logo */
  whiteMix: number
  /** 0 brand gradient → 1 solid black logo (portfolio / light process beats) */
  blackMix: number
  /** Letter stagger direction during blueprint morph */
  morphDirection: MorphDirection
}

/** Per-frame kinematics for per-letter morph — written by Logo3DScene. */
export const logoMorphKinematicsRef = {
  current: {
    morphT: 0,
    travelY: 0,
    finalScale: 1,
    heroScale: 1,
    processScale: 1,
    morphDirection: "idle" as MorphDirection,
    /** Max per-letter world-space lift during morph (keeps letters on screen). */
    letterLiftCap: 0.08,
  },
}

type LogoLayoutContextValue = LogoLayoutSnapshot & {
  snapshotRef: MutableRefObject<LogoLayoutSnapshot>
  setSnapshot: (patch: Partial<LogoLayoutSnapshot>) => void
}

const PROCESS_STATE: LogoLayoutSnapshot = {
  mode: "process",
  morphT: 1,
  gridProgress: 1,
  whiteMix: 1,
  blackMix: 0,
  morphDirection: "idle",
}

const HERO_STATE: LogoLayoutSnapshot = {
  mode: "hero",
  morphT: 0,
  gridProgress: 0,
  whiteMix: 0,
  blackMix: 0,
  morphDirection: "idle",
}

const HEADER_STATE: LogoLayoutSnapshot = {
  mode: "header",
  morphT: 1,
  gridProgress: 0,
  whiteMix: 0,
  blackMix: 0,
  morphDirection: "idle",
}

/** Docked in the nav pill like /process, but no blueprint grid and a black logo. */
const PORTFOLIO_STATE: LogoLayoutSnapshot = {
  mode: "process",
  morphT: 1,
  gridProgress: 0,
  whiteMix: 0,
  blackMix: 1,
  morphDirection: "idle",
}

let logoColorTween: { kill: () => void } | null = null

function power2InOut(t: number) {
  return t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2
}

function tweenLogoColorMix(
  from: Pick<LogoLayoutSnapshot, "whiteMix" | "blackMix">,
  to: Pick<LogoLayoutSnapshot, "whiteMix" | "blackMix">,
  onComplete: () => void
) {
  logoColorTween?.kill()
  const startedAt = performance.now()
  let frame = 0
  let killed = false

  const tick = (now: number) => {
    if (killed) return
    const progress = Math.min(1, (now - startedAt) / 900)
    const eased = power2InOut(progress)
    patchLogoLayoutAnim({
      whiteMix: from.whiteMix + (to.whiteMix - from.whiteMix) * eased,
      blackMix: from.blackMix + (to.blackMix - from.blackMix) * eased,
    })

    if (progress < 1) {
      frame = requestAnimationFrame(tick)
      return
    }

    logoColorTween = null
    onComplete()
  }

  frame = requestAnimationFrame(tick)
  logoColorTween = {
    kill: () => {
      killed = true
      cancelAnimationFrame(frame)
    },
  }
}

function layoutForPath(pathname: string): LogoLayoutSnapshot | null {
  if (!isLogoRoute(pathname)) return null
  if (isProcessRoute(pathname)) return PROCESS_STATE
  if (isLightDockedRoute(pathname)) return PORTFOLIO_STATE
  if (pathname === "/") return HERO_STATE
  return HEADER_STATE
}

export { layoutForPath }

const LogoLayoutContext = createContext<LogoLayoutContextValue | null>(null)

export const logoLayoutRef: MutableRefObject<LogoLayoutSnapshot> = {
  current: { ...HERO_STATE },
}

let applyLogoLayout: ((patch: Partial<LogoLayoutSnapshot>) => void) | null = null

export function registerLogoLayoutApplier(
  fn: ((patch: Partial<LogoLayoutSnapshot>) => void) | null
) {
  applyLogoLayout = fn
}

/** Milestone updates — also re-render the provider so route-level structure follows. */
export function patchLogoLayout(patch: Partial<LogoLayoutSnapshot>) {
  logoLayoutRef.current = { ...logoLayoutRef.current, ...patch }
  if (applyLogoLayout) {
    applyLogoLayout(patch)
    return
  }
  notifyLogoLayout()
}

/**
 * GSAP per-frame updates. Writes the live ref and notifies the external store so
 * lightweight `useLogoLayout()` subscribers re-render in sync — but does NOT call
 * the provider's setState, so the heavy route tree is not re-rendered every frame.
 */
export function patchLogoLayoutAnim(patch: Partial<LogoLayoutSnapshot>) {
  logoLayoutRef.current = { ...logoLayoutRef.current, ...patch }
  notifyLogoLayout()
}

/** Push the live ref snapshot into React after a morph finishes (provider sync). */
export function commitLogoLayoutToReact() {
  if (applyLogoLayout) {
    applyLogoLayout(logoLayoutRef.current)
    return
  }
  notifyLogoLayout()
}

const layoutListeners = new Set<() => void>()

export function subscribeLogoLayout(listener: () => void) {
  layoutListeners.add(listener)
  return () => {
    layoutListeners.delete(listener)
  }
}

function notifyLogoLayout() {
  layoutListeners.forEach((listener) => listener())
}

export function LogoLayoutProvider({ children }: { children: ReactNode }) {
  const { pathname } = useLocation()
  const [snapshot, setSnapshotState] = useState<LogoLayoutSnapshot>(() => {
    const target = layoutForPath(pathname)
    return target ?? HERO_STATE
  })
  const snapshotRef = useRef<LogoLayoutSnapshot>(snapshot)

  const setSnapshot = useCallback((patch: Partial<LogoLayoutSnapshot>) => {
    // Merge onto the live module ref so per-frame anim values are never lost.
    logoLayoutRef.current = { ...logoLayoutRef.current, ...patch }
    snapshotRef.current = logoLayoutRef.current
    setSnapshotState(logoLayoutRef.current)
    notifyLogoLayout()
  }, [])

  useEffect(() => {
    registerLogoLayoutApplier(setSnapshot)
    return () => registerLogoLayoutApplier(null)
  }, [setSnapshot])

  useEffect(() => {
    snapshotRef.current = snapshot
    logoLayoutRef.current = snapshotRef.current
  }, [snapshot])

  useEffect(() => {
    const root = document.documentElement
    if (snapshot.mode === "process" || snapshot.morphT > 0.02) {
      root.classList.add("is-process-layout")
    } else {
      root.classList.remove("is-process-layout")
    }
    return () => root.classList.remove("is-process-layout")
  }, [snapshot.mode, snapshot.morphT])

  // Self-correct on any navigation that didn't run the blueprint transition
  // (browser back/forward, deep links, etc.). Without this the logo can stay
  // stuck in the docked white "process" framing and become invisible on the
  // light home background. Skip while a transition is actively animating.
  useEffect(() => {
    if (document.documentElement.classList.contains("is-page-transitioning")) return

    const target = layoutForPath(pathname)
    if (!target) return

    const cur = snapshotRef.current
    if (
      cur.mode === target.mode &&
      cur.morphT === target.morphT &&
      cur.gridProgress === target.gridProgress &&
      cur.whiteMix === target.whiteMix &&
      cur.blackMix === target.blackMix &&
      cur.morphDirection === target.morphDirection
    ) {
      return
    }

    const colorChanged =
      cur.whiteMix !== target.whiteMix || cur.blackMix !== target.blackMix
    const structureMatches =
      cur.mode === target.mode &&
      cur.morphT === target.morphT &&
      cur.gridProgress === target.gridProgress &&
      cur.morphDirection === target.morphDirection

    if (colorChanged && structureMatches) {
      tweenLogoColorMix(
        { whiteMix: cur.whiteMix, blackMix: cur.blackMix },
        { whiteMix: target.whiteMix, blackMix: target.blackMix },
        () => setSnapshot({ whiteMix: target.whiteMix, blackMix: target.blackMix })
      )
      return
    }

    logoColorTween?.kill()
    logoColorTween = null
    setSnapshot(target)
  }, [pathname, setSnapshot])

  return (
    <LogoLayoutContext.Provider value={{ ...snapshot, snapshotRef, setSnapshot }}>
      {children}
    </LogoLayoutContext.Provider>
  )
}

export function useLogoLayout() {
  const ctx = useContext(LogoLayoutContext)
  const snapshot = useSyncExternalStore(
    subscribeLogoLayout,
    () => logoLayoutRef.current,
    () => logoLayoutRef.current
  )

  if (ctx) return { ...ctx, ...snapshot }

  return {
    ...snapshot,
    snapshotRef: logoLayoutRef,
    setSnapshot: () => {},
  }
}

export { HERO_STATE, PROCESS_STATE, HEADER_STATE, PORTFOLIO_STATE }

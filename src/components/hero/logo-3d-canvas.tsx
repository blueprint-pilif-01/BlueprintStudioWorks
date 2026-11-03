import { Suspense, useEffect, useState } from "react"
import { Canvas, useThree } from "@react-three/fiber"
import * as THREE from "three"
import {
  logoCanvasDprProp,
  sceneAntialias,
  type PerformanceTier,
} from "@/lib/device"
import { Logo3DScene } from "./logo-3d-scene"
import { introSnapshotRef } from "./logo-intro-context"
import { logoLayoutRef } from "./logo-layout-context"

const MOBILE_IDLE_FRAME_INTERVAL_MS = 1000 / 30
const MOBILE_MOTION_FRAME_INTERVAL_MS = 1000 / 60
const SLOW_FRAME_THRESHOLD_MS = 24
const SLOW_FRAME_LIMIT = 5
const QUALITY_RECOVERY_FRAMES = 90
const INTERACTION_BOOST_MS = 260

function MobileFrameLoop({
  active,
  tier,
}: {
  active: boolean
  tier: PerformanceTier
}) {
  const invalidate = useThree((state) => state.invalidate)

  useEffect(() => {
    if (!active) return

    let raf = 0
    let lastFrame = -Infinity
    let lastRaf = -Infinity
    let interactionUntil = 0
    let slowFrameScore = 0
    let recoveryFrames = 0
    let constrained = false
    const canBoostMotion = tier === "balanced" || window.devicePixelRatio >= 2

    const boostMotion = () => {
      interactionUntil = performance.now() + INTERACTION_BOOST_MS
    }

    const tick = (now: number) => {
      const rafDelta = now - lastRaf
      lastRaf = now

      // A capable phone gets native-refresh motion during the short intro and
      // interactions. If the browser cannot sustain it, fall back to the same
      // stable 30 fps budget instead of producing an uneven 35–45 fps cadence.
      if (rafDelta > 0 && rafDelta < 100) {
        if (rafDelta >= SLOW_FRAME_THRESHOLD_MS) {
          slowFrameScore += 1
          recoveryFrames = 0
        } else {
          slowFrameScore = Math.max(0, slowFrameScore - 0.25)
          if (constrained && rafDelta < 20) recoveryFrames += 1
        }
      }
      if (slowFrameScore >= SLOW_FRAME_LIMIT) constrained = true
      if (constrained && recoveryFrames >= QUALITY_RECOVERY_FRAMES) {
        constrained = false
        slowFrameScore = 0
        recoveryFrames = 0
      }

      const introPhase = introSnapshotRef.current.phase
      const motionCritical =
        introPhase === "loading" ||
        introPhase === "reveal" ||
        logoLayoutRef.current.morphDirection !== "idle" ||
        now < interactionUntil
      const frameInterval =
        motionCritical && canBoostMotion && !constrained
          ? MOBILE_MOTION_FRAME_INTERVAL_MS
          : MOBILE_IDLE_FRAME_INTERVAL_MS

      if (
        document.visibilityState === "visible" &&
        now - lastFrame >= frameInterval - 1
      ) {
        lastFrame = now
        invalidate()
      }
      raf = window.requestAnimationFrame(tick)
    }

    window.addEventListener("scroll", boostMotion, { passive: true })
    window.addEventListener("pointerdown", boostMotion, { passive: true })
    window.addEventListener("touchstart", boostMotion, { passive: true })
    raf = window.requestAnimationFrame(tick)
    return () => {
      window.cancelAnimationFrame(raf)
      window.removeEventListener("scroll", boostMotion)
      window.removeEventListener("pointerdown", boostMotion)
      window.removeEventListener("touchstart", boostMotion)
    }
  }, [active, invalidate, tier])

  return null
}

function useLogoDpr(highQuality: boolean) {
  const [dpr, setDpr] = useState<number | [number, number]>(() =>
    logoCanvasDprProp(highQuality)
  )

  useEffect(() => {
    const update = () => setDpr(logoCanvasDprProp(highQuality))
    update()
    window.addEventListener("resize", update)
    window.matchMedia("(resolution: 1dppx)").addEventListener?.("change", update)
    return () => window.removeEventListener("resize", update)
  }, [highQuality])

  return dpr
}

/** Fixed camera for the whole sequence — the logo animates, not the camera. */
export function Logo3DCanvas({
  active,
  highQuality,
  tier = "full",
}: {
  active: boolean
  highQuality: boolean
  tier?: PerformanceTier
}) {
  const dpr = useLogoDpr(highQuality)
  const liteGpu = tier !== "full"

  return (
    <Canvas
      gl={{
        alpha: true,
        // Real high-DPI phones can afford MSAA at the capped canvas DPR; the
        // lower-DPR PageSpeed profile and weaker devices retain the cheap path.
        antialias: !liteGpu || sceneAntialias(),
        powerPreference: liteGpu ? "default" : "high-performance",
        toneMapping: THREE.ACESFilmicToneMapping,
        toneMappingExposure: 1.08,
      }}
      camera={{ position: [0, 0, 6], fov: 32 }}
      dpr={dpr}
      frameloop={active && !liteGpu ? "always" : "demand"}
      style={{ width: "100%", height: "100%", pointerEvents: "none" }}
      onCreated={({ gl }) => gl.setClearColor(0xffffff, 0)}
    >
      {liteGpu ? <MobileFrameLoop active={active} tier={tier} /> : null}
      <Suspense fallback={null}>
        <Logo3DScene highQuality={highQuality && tier === "full"} tier={tier} />
      </Suspense>
    </Canvas>
  )
}

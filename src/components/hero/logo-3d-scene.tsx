import { lazy, Suspense, useMemo, useRef, type RefObject } from "react"
import { useFrame } from "@react-three/fiber"
import * as THREE from "three"
import { useReducedMotion } from "@/hooks/use-reduced-motion"
import type { PerformanceTier } from "@/lib/device"
import { scrollStageRef } from "@/components/landing/scroll-stage"
import { logoLayoutRef, logoMorphKinematicsRef } from "./logo-layout-context"
import { readLogoGeometry } from "./logo-geometry-loader"
import type { BuiltLetter, BuiltSubtitle } from "./logo-geometry-types"
import {
  introSnapshotRef,
  useLogoIntro,
  type LogoIntroPhase,
} from "./logo-intro-context"
import { useLogoGradientMaterial } from "./use-logo-gradient-material"
import {
  projectInnerPoint,
  projectWorldPoint,
  worldBottomCenterOf,
} from "./logo-nav-anchors"
import {
  logoNavAnchorsRef,
  notifyLogoNavAnchors,
} from "./logo-nav-anchor-store"
import {
  estimateDockHeightPx,
  estimateHeaderBarCenterY,
  estimateNavPillCenterY,
  navHeaderMetricsRef,
  navPillMetricsRef,
  screenYToViewportY,
} from "@/lib/nav-pill-metrics"

const LazyLogoSpark = lazy(() =>
  import("./logo-spark").then((module) => ({ default: module.LogoSpark }))
)
const LazySparkEnvironment = lazy(() =>
  import("./spark-environment").then((module) => ({ default: module.SparkEnvironment }))
)

/** Extra space below the logo/subtitle before hero nav buttons sit. */
const HERO_NAV_Y_OFFSET = 22
const MOBILE_ANCHOR_FPS = 15
const DESKTOP_ANCHOR_FPS = 30
const ANCHOR_NOTIFY_THRESHOLD_PX = 1.5

// Framing — fraction of the visible viewport the logo should occupy.
const B_FILL_H = 0.5 // tall B during the loading build-up
const WORD_FIT_W = 0.82 // word width once settled
const WORD_FIT_H = 0.46 // word height cap once settled

// 3D build-up — how far the B tilts to reveal its extruded depth.
const BUILD_TILT_Y = 0.5
const BUILD_TILT_X = 0.16

// Idle float once the logo has settled.
const ROOT_BOB_SPEED = 0.28
const ROOT_BOB_AMOUNT = 0.105
/** Nudges logo + nav anchors upward on the hero (menu stays put). */
const HERO_CONTENT_LIFT = 0.28
/** Word width cap when docked inside the navbar. */
const PROCESS_FIT_W = 0.09
/** Logo height as a fraction of the measured navbar height. */
const DOCK_HEIGHT_RATIO = 0.54
/** Playful per-letter rise — fraction of hero→header travel (not the full jump). */
const MORPH_LETTER_WOBBLE = 0.028
/** Tighter spread + wider window = letters travel more together and settle
 * smoothly, instead of each snapping through its own quick rise (jitter). */
const LETTER_STAGGER_SPREAD = 0.55
const LETTER_STAGGER_WINDOW = 0.46
/** Float arc weights — restrained enough to keep the word readable and calm. */
const FLOAT_ARC = 0.82
const FLOAT_DRIFT = 0.03
const FLOAT_SQUASH = 0.018
const FLOAT_DEPTH = 0.07
const LETTER_BOB = 0.065
const LETTER_DRIFT_Z = 0.055
const LETTER_ROT_Z = 0.03
const LETTER_ROT_X = 0.026

function smoothstep(edge0: number, edge1: number, x: number) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)))
  return t * t * (3 - 2 * t)
}

/**
 * Per-letter morph 0..1.
 * B → l → … → . as morphT rises. Letting the same curve run backwards
 * naturally produces . → … → B on the return trip.
 */
function letterMorphProgress(
  index: number,
  letterCount: number,
  morphT: number
) {
  if (letterCount <= 1) return morphT
  const slot = index / (letterCount - 1)
  const start = slot * LETTER_STAGGER_SPREAD
  const end = Math.min(1, start + LETTER_STAGGER_WINDOW)
  return smoothstep(start, end, morphT)
}

/** One broad lift plus a very small phase drift — float, never bounce. */
function letterFloatArc(letterP: number, index: number, cap: number) {
  const arc = Math.sin(letterP * Math.PI) * FLOAT_ARC
  const drift =
    Math.sin(letterP * Math.PI * 2 + index * 0.48) * (1 - letterP) * FLOAT_DRIFT
  return (arc + drift) * cap
}

/** Letters reveal left-to-right with a staggered, overlapping pop. */
function letterRevealAmount(index: number, revealT: number, letterCount: number) {
  if (index === 0) return 1
  const slots = Math.max(letterCount - 1, 1)
  const start = ((index - 1) / slots) * 0.66
  return smoothstep(start, start + 0.4, revealT)
}

function computeLayout(
  letters: { geometry: THREE.BufferGeometry }[],
  positions: number[]
) {
  const bBox = new THREE.Box3()
  letters[0].geometry.computeBoundingBox()
  const bBounds = letters[0].geometry.boundingBox
  if (bBounds) bBox.copy(bBounds).translate(new THREE.Vector3(positions[0], 0, 0))

  const wordBox = new THREE.Box3()
  letters.forEach((letter, index) => {
    letter.geometry.computeBoundingBox()
    const bounds = letter.geometry.boundingBox
    if (!bounds) return
    wordBox.union(bounds.clone().translate(new THREE.Vector3(positions[index], 0, 0)))
  })

  const bSize = bBox.getSize(new THREE.Vector3())
  const wordSize = wordBox.getSize(new THREE.Vector3())
  const wordCenter = wordBox.getCenter(new THREE.Vector3())

  return {
    bCenter: bBox.getCenter(new THREE.Vector3()),
    bSize,
    wordCenter,
    wordSize,
    // Right edge of the word — STUDIO WORKS is right-aligned to it.
    wordRight: wordBox.max.x,
    subtitleBaseY: wordCenter.y - wordSize.y / 2 - 0.17,
  }
}

type FloatingLetterProps = {
  index: number
  letterCount: number
  x: number
  centerOffsetX: number
  geometry: THREE.BufferGeometry
  material: THREE.Material
  reducedMotion: boolean
}

function FloatingLetter({
  index,
  letterCount,
  x,
  centerOffsetX,
  geometry,
  material,
  reducedMotion,
}: FloatingLetterProps) {
  const revealRef = useRef<THREE.Group>(null)
  const floatRef = useRef<THREE.Group>(null)
  const meshRef = useRef<THREE.Mesh>(null)

  useFrame((state) => {
    if (!revealRef.current || !floatRef.current) return
    const t = state.clock.elapsedTime
    const intro = introSnapshotRef.current
    const revealAmount =
      intro.phase === "complete"
        ? 1
        : intro.phase === "loading"
          ? index === 0
            ? 1
            : 0
          : intro.phase === "reveal"
            ? letterRevealAmount(index, intro.revealT, letterCount)
            : 0
    const idle = intro.phase === "complete" && !reducedMotion
    const buildT = intro.progress
    const pop = Math.max(0.001, revealAmount)
    const popScale = pop < 1 ? 0.45 + pop * 0.55 + Math.sin(pop * Math.PI) * 0.14 : 1
    revealRef.current.visible = intro.phase !== "preload" && (index === 0 || revealAmount > 0.001)
    revealRef.current.position.y = index > 0 ? (1 - pop) * 0.5 : 0
    revealRef.current.rotation.z = index > 0 ? (1 - pop) * 0.28 : 0
    revealRef.current.scale.setScalar(popScale)
    const {
      morphT,
      travelY,
      finalScale,
      heroScale,
      processScale,
      morphDirection,
      letterLiftCap,
    } = logoMorphKinematicsRef.current
    const layoutE = smoothstep(0.04, 0.96, morphT)
    const reverse = morphDirection === "to-hero"
    const letterP = letterMorphProgress(index, letterCount, morphT)

    // Extrusion: the B grows from flat to full depth during the build-up;
    // the sibling letters arrive already extruded.
    if (meshRef.current) {
      meshRef.current.scale.z =
        index === 0
          ? THREE.MathUtils.lerp(0.01, 1, smoothstep(0.06, 0.9, buildT))
          : 1
    }

    // Idle float — amplitude fades out as the morph begins, so there is never a
    // hard snap between the floating hero word and the docking morph.
    const idleAmt = idle && revealAmount >= 1 ? 1 - smoothstep(0.0, 0.12, morphT) : 0
    const phase = index * 0.62
    const idleY = Math.sin(t * 0.74 + phase) * LETTER_BOB * idleAmt
    const idleZ = Math.sin(t * 0.58 + phase * 1.15) * LETTER_DRIFT_Z * idleAmt
    const idleRotX = Math.sin(t * 0.36 + phase * 0.85) * LETTER_ROT_X * idleAmt
    const idleRotZ = Math.sin(t * 0.42 + phase) * LETTER_ROT_Z * idleAmt

    // Morph contribution — only while a blueprint transition is running.
    const morphing = morphDirection !== "idle" && Math.abs(travelY) > 0.001
    let morphX = 0
    let morphY = 0
    let morphZ = 0
    let morphRotY = 0
    let morphRotZ = 0
    let morphScaleX = 1
    let morphScaleY = 1
    let blend = 0

    if (morphing) {
      // Eased in/out window keeps the crossfade continuous at both ends.
      blend =
        smoothstep(0.015, 0.12, morphT) * (reverse ? smoothstep(1, 0.86, morphT) : 1)

      // Keep the denominator numerically safe without clamping above the real
      // dock scale. A visual floor here made the glyphs undershoot at the end
      // of the morph, then pop back to their correct navbar size.
      const scale = Math.max(finalScale, 0.0001)
      const floatCap = letterLiftCap * 0.94
      const dir = morphDirection === "to-process" ? -1 : 1

      // The scene root still describes the global start/end framing, but each
      // glyph cancels that movement until its own slot starts. This makes the
      // word travel as individual letters instead of one rigid block.
      const letterLayoutE = smoothstep(0.04, 0.96, letterP)
      const desiredScale = THREE.MathUtils.lerp(heroScale, processScale, letterLayoutE)
      const relativeScale = desiredScale / scale
      const worldStagger = (letterLayoutE - layoutE) * travelY
      const floatY = dir * letterFloatArc(letterP, index, floatCap)
      morphY = (worldStagger + floatY) / scale

      const arc = Math.sin(letterP * Math.PI)
      morphScaleY = relativeScale * (1 + arc * FLOAT_SQUASH)
      morphScaleX = relativeScale * (1 - arc * FLOAT_SQUASH * 0.3)
      morphZ = arc * FLOAT_DEPTH * (0.82 + (index % 3) * 0.09)
      morphRotY = arc * 0.028 * (index % 2 === 0 ? 1 : -1)

      const wobbleZ =
        (1 - letterP) * MORPH_LETTER_WOBBLE * (index % 2 === 0 ? 1 : -1) * layoutE
      const tiltZ = arc * 0.02 * (index % 2 === 0 ? 1 : -1)
      morphX =
        (centerOffsetX * (desiredScale - scale)) / scale +
        arc * 0.035 * Math.sin(index * 1.7 + 0.6) +
        (1 - letterP) * 0.008 * Math.sin(index * 2.2 + 0.5) * layoutE
      morphRotZ = wobbleZ + tiltZ
    }

    const inv = 1 - blend
    floatRef.current.position.set(
      morphX * blend,
      idleY * inv + morphY * blend,
      idleZ * inv + morphZ * blend
    )
    floatRef.current.rotation.set(
      idleRotX * inv,
      morphRotY * blend,
      idleRotZ * inv + morphRotZ * blend
    )
    floatRef.current.scale.set(
      THREE.MathUtils.lerp(1, morphScaleX, blend),
      THREE.MathUtils.lerp(1, morphScaleY, blend),
      1
    )
  })

  return (
    <group ref={revealRef} position={[x, 0, 0]} scale={0.001} visible={index === 0}>
      <group ref={floatRef}>
        <mesh ref={meshRef} geometry={geometry} material={material} dispose={null} />
      </group>
    </group>
  )
}

type LogoWordContentProps = {
  letters: BuiltLetter[]
  subtitle: BuiltSubtitle
  positions: number[]
  wordCenterX: number
  wordRight: number
  subtitleBaseY: number
  phase: LogoIntroPhase
  reducedMotion: boolean
  lite: boolean
  subtitleRef: RefObject<THREE.Group | null>
}

function LogoWordContent({
  letters,
  subtitle,
  positions,
  wordCenterX,
  wordRight,
  subtitleBaseY,
  phase,
  reducedMotion,
  lite,
  subtitleRef,
}: LogoWordContentProps) {
  const wordMaterial = useLogoGradientMaterial(lite)
  const logoVisible = phase !== "preload"

  if (!logoVisible) return null

  return (
    <>
      {letters.map((letter, index) => {
        return (
          <FloatingLetter
            key={letter.char + index}
            index={index}
            letterCount={letters.length}
            x={positions[index]}
            centerOffsetX={positions[index] - wordCenterX}
            geometry={letter.geometry}
            material={wordMaterial}
            reducedMotion={reducedMotion}
          />
        )
      })}

      {(phase === "reveal" || phase === "complete") && (
        <group
          ref={subtitleRef}
          position={[wordRight - subtitle.width / 2, subtitleBaseY, 0]}
          scale={0.001}
        >
          <mesh geometry={subtitle.geometry} dispose={null}>
            <meshPhysicalMaterial
              color="#2e2a6e"
              roughness={0.5}
              metalness={0}
              clearcoat={0.15}
              clearcoatRoughness={0.6}
            />
          </mesh>
        </group>
      )}
    </>
  )
}

export function Logo3DScene({
  highQuality,
  tier = "full",
}: {
  highQuality: boolean
  tier?: PerformanceTier
}) {
  const rootRef = useRef<THREE.Group>(null)
  const innerRef = useRef<THREE.Group>(null)
  const subtitleRef = useRef<THREE.Group>(null)
  const lastAnchorUpdateRef = useRef(-Infinity)
  const reducedMotion = useReducedMotion()
  const { phase, snapshotRef } = useLogoIntro()
  const showSpark = tier === "full"
  const showEnv = tier !== "lite"

  const geometryQuality = tier === "lite" ? "lite" : "full"
  const { word, subtitle } = readLogoGeometry(geometryQuality)
  const { letters, positions } = word
  const { bCenter, bSize, wordCenter, wordSize, wordRight, subtitleBaseY } = useMemo(
    () => computeLayout(letters, positions),
    [letters, positions]
  )

  useFrame((state) => {
    if (!innerRef.current || !rootRef.current) return

    const {
      phase: livePhase,
      progress: buildT,
      revealT: liveReveal,
    } = snapshotRef.current
    const layoutMorph = logoLayoutRef.current.morphT
    const layoutE = smoothstep(0.04, 0.96, layoutMorph)

    // settleT eases the framing from the big centred B to the full word.
    const settleT = livePhase === "complete" ? 1 : smoothstep(0, 1, liveReveal)

    // Responsive fit using the live viewport, so it works at any aspect.
    const vp = state.viewport
    const bScale = (vp.height * B_FILL_H) / bSize.y
    const wordScale = Math.min(
      (vp.width * WORD_FIT_W) / wordSize.x,
      (vp.height * WORD_FIT_H) / wordSize.y
    )
    const scale = THREE.MathUtils.lerp(bScale, wordScale, settleT)
    const layoutMode = logoLayoutRef.current.mode
    const dockMetrics =
      layoutMode === "header" ? navHeaderMetricsRef.current : navPillMetricsRef.current
    const { height: canvasH, width: canvasW } = state.size
    const dockCenterY = dockMetrics.ready
      ? dockMetrics.centerY
      : layoutMode === "header"
        ? estimateHeaderBarCenterY()
        : estimateNavPillCenterY()
    const dockHeightVp = dockMetrics.ready
      ? (dockMetrics.height / canvasH) * vp.height
      : (estimateDockHeightPx(layoutMode === "header" ? "header" : "pill") / canvasH) * vp.height
    const isMobileDock = canvasW < 768
    const processFitW = isMobileDock ? 0.3 : PROCESS_FIT_W
    const dockHeightRatio = isMobileDock ? 0.96 : DOCK_HEIGHT_RATIO
    const processScale = Math.min(
      (vp.width * processFitW) / wordSize.x,
      (dockHeightVp * dockHeightRatio) / wordSize.y
    )
    const finalScale = THREE.MathUtils.lerp(scale, processScale, layoutE)

    const cx = THREE.MathUtils.lerp(bCenter.x, wordCenter.x, settleT)
    const cy = THREE.MathUtils.lerp(bCenter.y, wordCenter.y, settleT)
    const cz = THREE.MathUtils.lerp(bCenter.z, wordCenter.z, settleT)

    // Lift slightly once settled so the subtitle has breathing room.
    const yLift = THREE.MathUtils.lerp(0, 0.16, settleT) * (1 - layoutE)

    innerRef.current.scale.setScalar(finalScale)
    innerRef.current.position.set(-cx * finalScale, -cy * finalScale + yLift, -cz * finalScale)

    // Build emphasis (tilt + bob to show 3D) gives way to a gentle idle float.
    const t = state.clock.elapsedTime
    const buildEnv = reducedMotion ? 0 : smoothstep(0.12, 0.92, buildT) * (1 - settleT)
    const idleEnv = reducedMotion ? 0 : settleT

    rootRef.current.rotation.y =
      (buildEnv * BUILD_TILT_Y + idleEnv * Math.sin(t * 0.26) * 0.05) * (1 - layoutE)
    rootRef.current.rotation.x =
      (buildEnv * BUILD_TILT_X + idleEnv * Math.sin(t * 0.32) * 0.03) * (1 - layoutE)

    const heroRootY =
      buildEnv * Math.sin(t * 1.4) * 0.05 +
      idleEnv * Math.sin(t * ROOT_BOB_SPEED) * ROOT_BOB_AMOUNT +
      HERO_CONTENT_LIFT * settleT
    const processRootY = screenYToViewportY(dockCenterY, vp.height, canvasH)
    const dockCenterX = dockMetrics.ready ? dockMetrics.centerX : canvasW / 2
    const dockOffsetX = ((dockCenterX - canvasW / 2) / canvasW) * vp.width
    const travelY = processRootY - heroRootY
    const letterLiftCap = Math.min(Math.abs(travelY) * 0.3, vp.height * 0.064)
    rootRef.current.position.y = THREE.MathUtils.lerp(heroRootY, processRootY, layoutE)
    rootRef.current.position.x = THREE.MathUtils.lerp(
      idleEnv * Math.sin(t * 0.21) * 0.018,
      dockOffsetX,
      layoutE
    )

    logoMorphKinematicsRef.current = {
      morphT: layoutMorph,
      travelY,
      finalScale,
      heroScale: scale,
      processScale,
      morphDirection: logoLayoutRef.current.morphDirection,
      letterLiftCap,
    }

    // Scroll recede — once settled, the whole logo lifts away + shrinks as the
    // story scroll begins, handing the stage to the spark and the chapters.
    const sp = scrollStageRef.current.progress
    const recede = smoothstep(0.0, 0.16, sp) * (1 - layoutE)
    rootRef.current.position.y += recede * 4.2
    rootRef.current.position.z = -recede * 3.2
    rootRef.current.scale.setScalar(1 - recede * 0.62)

    if (subtitleRef.current) {
      const subtitleReveal = smoothstep(0.55, 1, liveReveal) * (1 - layoutE)
      subtitleRef.current.visible =
        (livePhase === "reveal" || livePhase === "complete") && subtitleReveal > 0.001
      subtitleRef.current.scale.setScalar(Math.max(0.001, subtitleReveal))
      if (livePhase === "complete" && !reducedMotion && layoutE < 0.98) {
        subtitleRef.current.position.y = subtitleBaseY + Math.sin(t * 0.98) * 0.018
        subtitleRef.current.rotation.z = Math.sin(t * 0.62) * 0.01
      }
    }

    // Screen anchors drive React DOM navigation. Keep them out of the 60fps
    // render path: the logo float is slow, and 15–30 updates/sec track it
    // smoothly without forcing a synchronous React render on every WebGL frame.
    const anchorFps = tier === "lite" ? MOBILE_ANCHOR_FPS : DESKTOP_ANCHOR_FPS
    if (t - lastAnchorUpdateRef.current < 1 / anchorFps) return
    lastAnchorUpdateRef.current = t

    const wordBottomY = wordCenter.y - wordSize.y / 2
    const { width, height } = state.size
    const cam = state.camera
    const processBase = projectInnerPoint(
      innerRef.current,
      cam,
      width,
      height,
      bCenter.x,
      wordBottomY
    )
    const centerBase = projectInnerPoint(
      innerRef.current,
      cam,
      width,
      height,
      wordCenter.x,
      wordBottomY
    )

    let contact: { x: number; y: number }
    if (subtitleRef.current && livePhase !== "loading") {
      const bottom = worldBottomCenterOf(subtitleRef.current)
      contact = projectWorldPoint(cam, width, height, bottom)
      contact.y += 14 + HERO_NAV_Y_OFFSET
    } else {
      contact = projectInnerPoint(
        innerRef.current,
        cam,
        width,
        height,
        wordRight - 0.35,
        subtitleBaseY - 0.14
      )
      contact.y += 22 + HERO_NAV_Y_OFFSET
    }

    const rowY = contact.y

    const nextAnchors = {
      process: { x: processBase.x, y: rowY },
      center: { x: centerBase.x, y: rowY },
      contact,
      ready: livePhase !== "loading" && settleT > 0.15 && layoutE < 0.04,
    }
    const previousAnchors = logoNavAnchorsRef.current
    const moved =
      Math.abs(previousAnchors.process.x - nextAnchors.process.x) >= ANCHOR_NOTIFY_THRESHOLD_PX ||
      Math.abs(previousAnchors.process.y - nextAnchors.process.y) >= ANCHOR_NOTIFY_THRESHOLD_PX ||
      Math.abs(previousAnchors.center.x - nextAnchors.center.x) >= ANCHOR_NOTIFY_THRESHOLD_PX ||
      Math.abs(previousAnchors.center.y - nextAnchors.center.y) >= ANCHOR_NOTIFY_THRESHOLD_PX ||
      Math.abs(previousAnchors.contact.x - nextAnchors.contact.x) >= ANCHOR_NOTIFY_THRESHOLD_PX ||
      Math.abs(previousAnchors.contact.y - nextAnchors.contact.y) >= ANCHOR_NOTIFY_THRESHOLD_PX

    if (previousAnchors.ready !== nextAnchors.ready || moved) {
      logoNavAnchorsRef.current = nextAnchors
      notifyLogoNavAnchors()
    }
  })

  return (
    <>

      <ambientLight intensity={0.65} />
      <directionalLight position={[4, 6, 8]} intensity={0.35} color="#ffffff" />

      {showEnv ? (
        <Suspense fallback={null}>
          <LazySparkEnvironment highQuality={highQuality} />
        </Suspense>
      ) : null}

      {showSpark ? (
        <Suspense fallback={null}>
          <LazyLogoSpark
            reducedMotion={reducedMotion || logoLayoutRef.current.morphT > 0.05}
          />
        </Suspense>
      ) : null}

      <group ref={rootRef}>
        <group ref={innerRef}>
          <Suspense fallback={null}>
            <LogoWordContent
              letters={letters}
              subtitle={subtitle}
              positions={positions}
              wordCenterX={wordCenter.x}
              wordRight={wordRight}
              subtitleBaseY={subtitleBaseY}
              phase={phase}
              reducedMotion={reducedMotion}
              lite={tier === "lite"}
              subtitleRef={subtitleRef}
            />
          </Suspense>
        </group>
      </group>
    </>
  )
}

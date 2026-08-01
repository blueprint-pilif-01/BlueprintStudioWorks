import { useEffect, useMemo, useRef, type RefObject } from "react"
import { Canvas, useFrame, useThree } from "@react-three/fiber"
import * as THREE from "three"
import {
  makeBadgeStarGeometry,
  useBadgeSparkMaterial,
} from "@/components/hero/spark-mesh"
import { maxDpr, sceneAntialias, scenePowerPreference } from "@/lib/device"
import { AdaptiveQuality } from "@/components/three/adaptive-quality"
import { BlueprintSparkEnvironment } from "./blueprint-spark-environment"

type Position = [number, number, number]

const STAR_ROTATIONS: Position[] = [
  [0.2, 0.2, -0.25],
  [-0.2, 0.1, -0.55],
]

/** Anchor point inside each letter box (0–1). */
const ANCHOR_OFFSETS = [
  { x: 0.9, y: 0.1, scaleRatio: 0.36, z: 0.32 },
  { x: 0.12, y: 0.92, scaleRatio: 0.3, z: -0.22 },
] as const

function smoothstep(edge0: number, edge1: number, x: number) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)))
  return t * t * (3 - 2 * t)
}

const TEXT_HOLD = 0.18
const STAR_IN = 0.36

function screenToWorld(
  px: number,
  py: number,
  size: { width: number; height: number },
  viewport: { width: number; height: number }
): [number, number] {
  const x = (px / size.width - 0.5) * viewport.width
  const y = -(py / size.height - 0.5) * viewport.height
  return [x, y]
}

function readAnchorPoint(
  anchor: HTMLElement,
  canvasEl: HTMLElement,
  offset: (typeof ANCHOR_OFFSETS)[number]
) {
  const anchorRect = anchor.getBoundingClientRect()
  const canvasRect = canvasEl.getBoundingClientRect()
  return {
    px: anchorRect.left + anchorRect.width * offset.x - canvasRect.left,
    py: anchorRect.top + anchorRect.height * offset.y - canvasRect.top,
    letterHeight: anchorRect.height,
  }
}

function IdeasImpactWorld({
  active,
  reducedMotion,
  canvasRef,
  yourRRef,
  ideasIRef,
}: {
  active: boolean
  reducedMotion: boolean
  canvasRef: RefObject<HTMLElement | null>
  yourRRef: RefObject<HTMLSpanElement | null>
  ideasIRef: RefObject<HTMLSpanElement | null>
}) {
  const starsRef = useRef<THREE.Group>(null)
  const starsStartRef = useRef(-1)
  const starGeometry = useMemo(makeBadgeStarGeometry, [])
  const starMaterial = useBadgeSparkMaterial()
  const { size, viewport } = useThree()

  const anchorRefs = useMemo(() => [yourRRef, ideasIRef], [yourRRef, ideasIRef])

  useEffect(
    () => () => {
      starGeometry.dispose()
      starMaterial.dispose()
    },
    [starGeometry, starMaterial]
  )

  useFrame((state) => {
    const stars = starsRef.current
    const canvasEl = canvasRef.current
    if (!stars || !canvasEl) return

    const time = state.clock.elapsedTime
    let reveal = 1
    let pop = 1

    if (!reducedMotion) {
      if (active) {
        if (starsStartRef.current < 0) starsStartRef.current = time
      } else {
        starsStartRef.current = -1
      }
      const elapsed = starsStartRef.current < 0 ? -1 : time - starsStartRef.current
      reveal = elapsed < 0 ? 0 : smoothstep(TEXT_HOLD, TEXT_HOLD + STAR_IN, elapsed)
      pop = 0.82 + reveal * 0.18 + Math.sin(reveal * Math.PI) * 0.08
    }

    stars.visible = reveal > 0.001
    starMaterial.opacity = reveal * 0.94
    stars.position.y = reducedMotion ? 0 : Math.sin(time * 0.38) * 0.06
    stars.rotation.z = reducedMotion ? 0 : Math.sin(time * 0.16) * 0.035

    stars.children.forEach((star, index) => {
      const mesh = star as THREE.Mesh
      const anchor = anchorRefs[index]?.current
      const offset = ANCHOR_OFFSETS[index]
      const rotation = STAR_ROTATIONS[index]

      if (anchor) {
        const { px, py, letterHeight } = readAnchorPoint(anchor, canvasEl, offset)
        const [x, y] = screenToWorld(px, py, size, viewport)
        mesh.position.set(x, y, offset.z)
        const scale = (letterHeight / 100) * offset.scaleRatio * pop
        mesh.scale.setScalar(scale)
      }

      if (reducedMotion) {
        mesh.rotation.set(rotation[0], rotation[1], rotation[2])
        return
      }

      const spin = time * (0.42 + index * 0.12)
      mesh.rotation.set(
        rotation[0] + Math.sin(time * 0.48 + index * 1.4) * 0.1,
        rotation[1] + spin,
        rotation[2] + Math.cos(time * 0.62 + index * 1.1) * 0.18
      )
    })
  })

  return (
    <>
      <ambientLight intensity={0.32} color="#dff7ff" />
      <directionalLight position={[0, 4, 6]} intensity={0.82} color="#ffffff" />
      <BlueprintSparkEnvironment />

      <group ref={starsRef}>
        {ANCHOR_OFFSETS.map((_, index) => (
          <mesh key={index} geometry={starGeometry} material={starMaterial} />
        ))}
      </group>
    </>
  )
}

export function IdeasImpactCanvas({
  active,
  reducedMotion,
  canvasRef,
  yourRRef,
  ideasIRef,
}: {
  active: boolean
  reducedMotion: boolean
  canvasRef: RefObject<HTMLElement | null>
  yourRRef: RefObject<HTMLSpanElement | null>
  ideasIRef: RefObject<HTMLSpanElement | null>
}) {
  return (
    <Canvas
      gl={{
        alpha: true,
        antialias: sceneAntialias(),
        powerPreference: scenePowerPreference(),
        toneMapping: THREE.ACESFilmicToneMapping,
        toneMappingExposure: 1.18,
      }}
      camera={{ position: [0, 0, 7.6], fov: 42 }}
      dpr={[1, maxDpr()]}
      frameloop={active && !reducedMotion ? "always" : "demand"}
      style={{ width: "100%", height: "100%", overflow: "visible" }}
      onCreated={({ gl }) => gl.setClearColor(0xffffff, 0)}
    >
      <AdaptiveQuality max={maxDpr()} />
      <IdeasImpactWorld
        active={active}
        reducedMotion={reducedMotion}
        canvasRef={canvasRef}
        yourRRef={yourRRef}
        ideasIRef={ideasIRef}
      />
    </Canvas>
  )
}

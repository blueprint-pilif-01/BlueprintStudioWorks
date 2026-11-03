import { useEffect, useMemo, useRef } from "react"
import { Canvas, useFrame, useThree } from "@react-three/fiber"
import * as THREE from "three"
import {
  getPerformanceTier,
  maxDpr,
  sceneAntialias,
  scenePowerPreference,
} from "@/lib/device"
import { AdaptiveQuality } from "@/components/three/adaptive-quality"

const STRAND_COUNT = 3
const TAU = Math.PI * 2

// Weave density: full braid rotations per world-unit of centerline length.
// Scaling the number of turns by the braid's *physical* length (rather than a
// fixed count) keeps the spacing between strands consistent across aspect
// ratios — a wide desktop braid spans a longer path, so it earns proportionally
// more turns and the strands stay separated instead of stretching into a fat,
// near-parallel rope. Tuned so the mobile look (~2.6 turns) is preserved.
const BRAID_DENSITY = 0.25
// Soft band around the travelling braid-front so strands ease into the braid
// instead of snapping into it.
const FRONT_BAND = 0.17
// How far each strand sits from the centerline, as a multiple of strand
// thickness. Tying separation to thickness (rather than screen size) keeps the
// strands the same visual distance apart on every aspect ratio — so the desktop
// braid is as tight as the mobile one instead of fanning out.
const STRAND_SPACING = 2.5
// A gentle overall zoom so the braid reads a touch larger and covers more of the
// canvas. Scales the whole group uniformly, so the weave tightness and over/under
// are untouched — it just fills more space.
const BASE_SCALE = 1.3

const CYAN = new THREE.Color("#5fcfe2")
const VIOLET = new THREE.Color("#8a83d6")
const PINK = new THREE.Color("#dd8fc4")

function clamp01(value: number) {
  return Math.max(0, Math.min(1, value))
}

function smoothstep(edge0: number, edge1: number, value: number) {
  const t = clamp01((value - edge0) / (edge1 - edge0))
  return t * t * (3 - 2 * t)
}

function lerp(a: number, b: number, t: number) {
  return a + (b - a) * t
}

/** Strand tube radius, tied to the smaller viewport dimension and clamped. */
function tubeRadiusFor(width: number, height: number) {
  return THREE.MathUtils.clamp(Math.min(width, height) * 0.022, 0.11, 0.17)
}

function createStrandMaterial(index: number) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uReveal: { value: 0 },
      uOpacity: { value: 0 },
      uPhase: { value: index * 2.17 },
      uBraidFront: { value: 0 },
      uFrontGlow: { value: 0 },
      uBloom: { value: 0 },
      uPulseSpeed: { value: 1.05 + index * 0.27 },
      uGlowStrength: { value: 0 },
      uColorA: { value: CYAN.clone() },
      uColorB: { value: VIOLET.clone() },
      uColorC: { value: PINK.clone() },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vViewNormal;
      varying vec3 vViewPosition;

      void main() {
        vUv = uv;
        vViewNormal = normalize(normalMatrix * normal);
        vec4 viewPosition = modelViewMatrix * vec4(position, 1.0);
        vViewPosition = viewPosition.xyz;
        gl_Position = projectionMatrix * viewPosition;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uReveal;
      uniform float uOpacity;
      uniform float uPhase;
      uniform float uBraidFront;
      uniform float uFrontGlow;
      uniform float uBloom;
      uniform float uPulseSpeed;
      uniform float uGlowStrength;
      uniform vec3 uColorA;
      uniform vec3 uColorB;
      uniform vec3 uColorC;

      varying vec2 vUv;
      varying vec3 vViewNormal;
      varying vec3 vViewPosition;

      void main() {
        if (vUv.x > uReveal + 0.018) discard;

        float revealEdge = 1.0 - smoothstep(uReveal - 0.03, uReveal + 0.006, vUv.x);

        // Toned-down logo gradient: slow, low-contrast cyan -> violet -> pink.
        float flow = 0.5 + 0.5 * sin(vUv.x * 6.4 - uTime * 0.26 + uPhase);
        float secondFlow = 0.5 + 0.5 * sin(vUv.x * 3.6 + uTime * 0.13 + uPhase * 0.7);
        vec3 color = mix(uColorA, uColorB, smoothstep(0.12, 0.86, flow));
        color = mix(color, uColorC, smoothstep(0.55, 1.0, secondFlow) * 0.42);

        vec3 normal = normalize(vViewNormal);
        vec3 viewDirection = normalize(-vViewPosition);
        float facing = abs(normal.z);
        float fresnel = pow(1.0 - max(dot(normal, viewDirection), 0.0), 2.2);

        // Depth read: surfaces facing the camera get a touch more light so the
        // over/under crossings of the braid stay legible.
        float softLight = 0.66 + facing * 0.32;
        color *= softLight;
        color += vec3(0.12, 0.15, 0.2) * fresnel * 0.45;
        color = mix(color, vec3(0.96, 0.98, 1.0), fresnel * 0.12);

        // Locking glow that follows the braid-front as it travels upward.
        float frontDist = abs(vUv.x - uBraidFront);
        float frontGlow = exp(-frontDist * frontDist / 0.0026) * uFrontGlow;
        color += vec3(0.32, 0.42, 0.5) * frontGlow;

        // Travelling pulse: a soft band of light that climbs each strand from
        // bottom (vUv.x = 0) to top, offset per strand so they fire at
        // different intervals and read as living threads.
        float rim = pow(1.0 - max(dot(normal, viewDirection), 0.0), 1.5);
        float wavePhase = vUv.x * 3.4 - uTime * uPulseSpeed - uPhase;
        float pulseBand = pow(0.5 + 0.5 * sin(wavePhase), 4.0);
        float baseGlow = 0.12;
        color += (mix(uColorA, uColorC, 0.5) + vec3(0.18, 0.22, 0.28)) *
          rim * (baseGlow + pulseBand * 0.55) * uGlowStrength;

        // Post-completion blooming wave that slowly travels the finished braid.
        float bloomWave = 0.5 + 0.5 * sin(vUv.x * 5.2 - uTime * 0.55 + uPhase * 0.5);
        color += mix(uColorC, vec3(0.85, 0.95, 1.0), 0.4) * bloomWave * uBloom * 0.5;

        gl_FragColor = vec4(color, uOpacity * revealEdge);
      }
    `,
    transparent: true,
    depthTest: true,
    depthWrite: true,
    // Single-sided: a closed tube only needs its outer surface. Drawing the
    // back faces (DoubleSide) made the translucent front/back overlap, which
    // showed as ring banding and let strands blend through one another. With
    // FrontSide + depth write, the nearer strand correctly occludes the one
    // behind it, so the over/under braid reads as solid weaving.
    side: THREE.FrontSide,
    toneMapped: false,
  })
}

type StrandResource = {
  geometry: THREE.TubeGeometry
  material: THREE.ShaderMaterial
}

const scratchCenter = new THREE.Vector3()
const scratchBefore = new THREE.Vector3()
const scratchAfter = new THREE.Vector3()
const scratchTangent = new THREE.Vector3()
const scratchNormal = new THREE.Vector3()
const scratchBinormal = new THREE.Vector3()
const scratchRadial = new THREE.Vector3()
const referenceAxis = new THREE.Vector3(0, 0, 1)

/**
 * Resolve the centerline point of a strand at parameter `t` (0 = bottom origin,
 * 1 = top). Instead of one global braid amount, the braid blend is local: the
 * part of the strand below `braidFront` is braided, the part above keeps its
 * loose diagonal spread, and a soft band around the front prevents snapping.
 */
function getCenterPoint(
  target: THREE.Vector3,
  t: number,
  strandIndex: number,
  braidFront: number,
  width: number,
  height: number
) {
  // Shared origin anchored to the bottom-left corner. Pushed further past the
  // corners so the braid sweeps across more of the viewport.
  const originX = -width * 0.54
  const originY = -height * 0.76
  const topY = height * 0.76

  // --- Loose diagonal spread: shared bottom-left origin, fanning up-right. ---
  const spreadEndX = [width * 0.0, width * 0.32, width * 0.6][strandIndex]
  const bow = Math.sin(t * Math.PI) * (strandIndex - 1) * width * 0.058
  const spreadX = lerp(originX, spreadEndX, t) + bow
  const spreadY = lerp(originY, topY, t)
  const spreadZ = Math.sin(t * Math.PI) * (strandIndex - 1) * 0.28

  // --- Braided helix: three 120deg phase-offset paths around one centerline. ---
  // Centerline runs diagonally from the bottom-left origin toward upper-center,
  // then bows to the right as it climbs so the finished braid curves across the
  // canvas — covering more area toward the upper-right instead of running straight.
  const curveAt = (tt: number) =>
    lerp(originX, width * 0.2, tt) + smoothstep(0.18, 1, tt) * width * 0.3
  const centerX = curveAt(t)
  const centerY = lerp(originY, topY, t)

  // Frame the orbit to the centerline's local tangent so each strand winds in
  // the plane PERPENDICULAR to the braid's direction of travel. Oscillating in a
  // fixed screen axis is what sheared the diagonal desktop braid into looking
  // "forced"; perpendicular framing makes the weave read the same at any angle.
  const h = 0.012
  const tangentX = curveAt(Math.min(1, t + h)) - curveAt(Math.max(0, t - h))
  const tangentY = (topY - originY) * (Math.min(1, t + h) - Math.max(0, t - h))
  const tangentLen = Math.hypot(tangentX, tangentY) || 1
  const normalX = -tangentY / tangentLen
  const normalY = tangentX / tangentLen

  const envelope =
    smoothstep(0, 0.14, t) * lerp(1, 0.82, smoothstep(0.78, 1, t))
  // Strand separation scales with strand thickness (not screen size), so the
  // braid keeps the same tightness on every aspect ratio.
  const radius = tubeRadiusFor(width, height) * STRAND_SPACING * envelope
  const phase = (strandIndex * TAU) / STRAND_COUNT
  // Turns scale with the braid's length so the weave pitch stays constant
  // whatever the aspect ratio (see BRAID_DENSITY).
  const spanX = width * 0.5 - originX
  const spanY = topY - originY
  const turns = Math.hypot(spanX, spanY) * BRAID_DENSITY
  const angle = t * TAU * turns + phase
  // In-plane swing along the path normal, plus a deeper front/back swing so each
  // crossing has a clean over/under.
  const swing = Math.cos(angle) * radius
  const braidX = centerX + normalX * swing
  const braidY = centerY + normalY * swing
  const braidZ = Math.sin(angle) * radius * 1.45

  // Travelling front: below the front -> braided, above -> spread.
  const braidAmt = 1 - smoothstep(braidFront - FRONT_BAND, braidFront + FRONT_BAND, t)

  target.set(
    lerp(spreadX, braidX, braidAmt),
    lerp(spreadY, braidY, braidAmt),
    lerp(spreadZ, braidZ, braidAmt)
  )
  return target
}

function deformTube(
  geometry: THREE.TubeGeometry,
  strandIndex: number,
  braidFront: number,
  width: number,
  height: number
) {
  const positions = geometry.getAttribute("position") as THREE.BufferAttribute
  const normals = geometry.getAttribute("normal") as THREE.BufferAttribute
  const uvs = geometry.getAttribute("uv") as THREE.BufferAttribute
  const tubeRadius = tubeRadiusFor(width, height)

  for (let vertex = 0; vertex < positions.count; vertex += 1) {
    const t = uvs.getX(vertex)
    const ringAngle = uvs.getY(vertex) * Math.PI * 2
    const beforeT = Math.max(0, t - 0.0022)
    const afterT = Math.min(1, t + 0.0022)

    getCenterPoint(scratchCenter, t, strandIndex, braidFront, width, height)
    getCenterPoint(scratchBefore, beforeT, strandIndex, braidFront, width, height)
    getCenterPoint(scratchAfter, afterT, strandIndex, braidFront, width, height)

    scratchTangent.subVectors(scratchAfter, scratchBefore).normalize()
    scratchNormal.crossVectors(referenceAxis, scratchTangent).normalize()
    scratchBinormal.crossVectors(scratchTangent, scratchNormal).normalize()
    scratchRadial
      .copy(scratchNormal)
      .multiplyScalar(Math.cos(ringAngle))
      .addScaledVector(scratchBinormal, Math.sin(ringAngle))
      .normalize()

    positions.setXYZ(
      vertex,
      scratchCenter.x + scratchRadial.x * tubeRadius,
      scratchCenter.y + scratchRadial.y * tubeRadius,
      scratchCenter.z + scratchRadial.z * tubeRadius
    )
    normals.setXYZ(vertex, scratchRadial.x, scratchRadial.y, scratchRadial.z)
  }

  positions.needsUpdate = true
  normals.needsUpdate = true
}

function BraidWorld({
  progress,
  reducedMotion,
}: {
  progress: number
  reducedMotion: boolean
}) {
  const groupRef = useRef<THREE.Group>(null)
  const meshRefs = useRef<(THREE.Mesh | null)[]>([])
  const progressRef = useRef(progress)
  const lastGeometryState = useRef({ braidFront: -1, width: -1, height: -1 })
  const invalidate = useThree((state) => state.invalidate)
  const tier = getPerformanceTier()
  const tubularSegments = tier === "lite" ? 160 : tier === "balanced" ? 200 : 240
  const radialSegments = tier === "lite" ? 14 : tier === "balanced" ? 17 : 20
  progressRef.current = progress

  const strands = useMemo<StrandResource[]>(
    () =>
      Array.from({ length: STRAND_COUNT }, (_, index) => ({
        geometry: new THREE.TubeGeometry(
          new THREE.LineCurve3(
            new THREE.Vector3(0, -1, 0),
            new THREE.Vector3(0, 1, 0)
          ),
          tubularSegments,
          0.1,
          radialSegments,
          false
        ),
        material: createStrandMaterial(index),
      })),
    [radialSegments, tubularSegments]
  )

  useEffect(
    () => () => {
      strands.forEach(({ geometry, material }) => {
        geometry.dispose()
        material.dispose()
      })
    },
    [strands]
  )

  useEffect(() => {
    invalidate()
  }, [invalidate, progress, reducedMotion])

  useFrame((state) => {
    const p = progressRef.current

    // Phase 1: strands grow from the shared origin during the Refinement title.
    const reveal = reducedMotion ? 1 : smoothstep(8.0, 8.72, p)
    // Phase 3: braid-front travels bottom -> top across the Refinement exit and
    // into the Launch title. Mapped slightly beyond [0,1] so the ends resolve
    // to a fully spread / fully braided state cleanly.
    const frontProgress = reducedMotion
      ? p >= 9.8
        ? 1
        : 0
      : smoothstep(9.45, 10.78, p)
    const braidFront = lerp(-FRONT_BAND, 1 + FRONT_BAND, frontProgress)

    // Visibility: appear during Refinement title, persist through Launch + CTA.
    const fadeIn = reducedMotion ? 1 : smoothstep(8.0, 8.3, p)
    // Keep strands from competing with body copy while sections are read.
    const refinementRead =
      smoothstep(8.95, 9.28, p) * (1 - smoothstep(9.5, 9.78, p))
    const launchRead =
      smoothstep(10.95, 11.28, p) * (1 - smoothstep(11.5, 11.78, p))
    const readQuiet = Math.max(refinementRead, launchRead)
    // Stay fully visible through the final CTA — no fade-out at max scroll.
    const opacity = fadeIn * (1 - readQuiet * 0.5)

    // Front locking glow only while the braid is actively forming.
    const frontGlow = reducedMotion
      ? 0
      : smoothstep(0.04, 0.16, frontProgress) *
        (1 - smoothstep(0.84, 0.98, frontProgress))
    // Phase 5: blooming colour wave once the braid is tied.
    const bloom = reducedMotion ? 0 : smoothstep(10.7, 11.4, p)
    // Overall glow level (the travelling pulse itself lives in the shader).
    const glowStrength = fadeIn * (0.42 + bloom * 0.32) * (1 - readQuiet * 0.35)

    const { width, height } = state.viewport
    const last = lastGeometryState.current

    if (
      Math.abs(last.braidFront - braidFront) > 0.00012 ||
      Math.abs(last.width - width) > 0.001 ||
      Math.abs(last.height - height) > 0.001
    ) {
      strands.forEach(({ geometry }, index) => {
        deformTube(geometry, index, braidFront, width, height)
      })
      lastGeometryState.current = { braidFront, width, height }
    }

    const time = reducedMotion ? 0 : state.clock.elapsedTime
    const group = groupRef.current
    if (group) {
      if (reducedMotion) {
        group.rotation.set(0, 0, 0)
        group.position.set(0, 0, 0)
        group.scale.setScalar(BASE_SCALE)
      } else {
        // Phase 2 idle sway + phase 5 breathing, applied on the group so the
        // geometry buffers are only rebuilt while the braid-front is moving.
        const breathe = bloom * 0.014 * Math.sin(time * 0.7)
        group.rotation.z = Math.sin(time * 0.32) * 0.012
        group.position.x = Math.sin(time * 0.24) * 0.05
        group.position.y = Math.sin(time * 0.45) * 0.04
        group.scale.setScalar(BASE_SCALE + breathe)
      }
    }

    // Per-strand floating so each thread drifts on its own, both while spread
    // and while braided. Amplitude eases down as they entangle so the braid
    // stays interlocked, but never fully stops moving.
    const entangle = clamp01(frontProgress)
    meshRefs.current.forEach((mesh, index) => {
      if (!mesh) return
      if (reducedMotion) {
        mesh.position.set(0, 0, 0)
        mesh.rotation.set(0, 0, 0)
        return
      }
      const ph = index * 2.1
      // Once braided, drift is locked down hard so strands no longer wander into
      // one another (independent per-strand wobble is what made them clip).
      const driftX = lerp(0.18, 0.012, entangle)
      const driftY = lerp(0.13, 0.01, entangle)
      const driftZ = lerp(0.14, 0.012, entangle)
      const tilt = lerp(0.035, 0.005, entangle)
      mesh.position.x = Math.sin(time * 0.47 + ph) * driftX
      mesh.position.y = Math.sin(time * 0.39 + ph * 1.3) * driftY
      mesh.position.z = Math.sin(time * 0.55 + ph * 0.7) * driftZ
      mesh.rotation.z = Math.sin(time * 0.31 + ph) * tilt
    })

    strands.forEach(({ material }, index) => {
      material.uniforms.uTime.value = reducedMotion ? index * 0.5 : time
      material.uniforms.uReveal.value = reveal
      material.uniforms.uOpacity.value = opacity
      material.uniforms.uBraidFront.value = clamp01(braidFront)
      material.uniforms.uFrontGlow.value = frontGlow
      material.uniforms.uBloom.value = bloom
      material.uniforms.uGlowStrength.value = glowStrength
    })
  })

  return (
    <group ref={groupRef}>
      {strands.map(({ geometry, material }, index) => (
        <mesh
          key={index}
          ref={(el) => {
            meshRefs.current[index] = el
          }}
          geometry={geometry}
          material={material}
          frustumCulled={false}
          renderOrder={index}
        />
      ))}
    </group>
  )
}

export function RefinementBraidCanvas({
  progress,
  active,
  reducedMotion,
}: {
  progress: number
  active: boolean
  reducedMotion: boolean
}) {
  return (
    <Canvas
      gl={{
        alpha: true,
        antialias: sceneAntialias(),
        powerPreference: scenePowerPreference(),
      }}
      camera={{ position: [0, 0, 8.5], fov: 42 }}
      dpr={[1, maxDpr()]}
      frameloop={active && !reducedMotion ? "always" : "demand"}
      style={{ width: "100%", height: "100%", overflow: "hidden" }}
      onCreated={({ gl }) => gl.setClearColor(0xffffff, 0)}
    >
      <AdaptiveQuality max={maxDpr()} />
      <BraidWorld progress={progress} reducedMotion={reducedMotion} />
    </Canvas>
  )
}

import { useEffect, useMemo, useRef } from "react"
import { RoundedBox, useGLTF } from "@react-three/drei"
import { Canvas, useFrame } from "@react-three/fiber"
import * as THREE from "three"
import { maxDpr, sceneAntialias, scenePowerPreference } from "@/lib/device"
import { AdaptiveQuality } from "@/components/three/adaptive-quality"
import { BlueprintSparkEnvironment } from "./blueprint-spark-environment"
import type { ProcessStageVisual as ProcessStageVisualName } from "./process-story-state"

type Vec3 = [number, number, number]

const ROCKET_MODEL_URL = "/models/rocket.glb"

/** Fits a cloned GLB scene into a target size and recenters it on the origin. */
function fitModel(model: THREE.Object3D, target: number, padding = 1.06) {
  const bounds = new THREE.Box3().setFromObject(model)
  const size = bounds.getSize(new THREE.Vector3())
  const center = bounds.getCenter(new THREE.Vector3())
  const scale = target / (Math.max(size.x, size.y, size.z) * padding)
  model.scale.setScalar(scale)
  model.position.copy(center).multiplyScalar(-scale)
}

type StageMaterials = {
  cyan: THREE.MeshStandardMaterial
  violet: THREE.MeshStandardMaterial
  pearl: THREE.MeshStandardMaterial
  glass: THREE.MeshPhysicalMaterial
  silver: THREE.MeshStandardMaterial
  dark: THREE.MeshStandardMaterial
  graphite: THREE.MeshStandardMaterial
  amber: THREE.MeshStandardMaterial
  flame: THREE.MeshStandardMaterial
  blue: THREE.MeshStandardMaterial
  screen: THREE.MeshStandardMaterial
  pink: THREE.MeshStandardMaterial
  green: THREE.MeshStandardMaterial
  red: THREE.MeshStandardMaterial
}

function useStageMaterials() {
  const materials = useMemo<StageMaterials>(
    () => ({
      cyan: new THREE.MeshStandardMaterial({
        color: new THREE.Color("#9df1ff"),
        metalness: 0.62,
        roughness: 0.18,
        envMapIntensity: 2.2,
      }),
      violet: new THREE.MeshStandardMaterial({
        color: new THREE.Color("#c8b4f8"),
        metalness: 0.42,
        roughness: 0.18,
        envMapIntensity: 2.3,
      }),
      pearl: new THREE.MeshStandardMaterial({
        color: new THREE.Color("#f7f4ff"),
        metalness: 0.12,
        roughness: 0.22,
        envMapIntensity: 1.7,
      }),
      glass: new THREE.MeshPhysicalMaterial({
        color: new THREE.Color("#d9f8ff"),
        metalness: 0.04,
        roughness: 0.04,
        transmission: 0.76,
        thickness: 0.2,
        ior: 1.46,
        transparent: true,
        opacity: 0.78,
        clearcoat: 1,
        envMapIntensity: 3.1,
      }),
      silver: new THREE.MeshStandardMaterial({
        color: new THREE.Color("#cbd5e6"),
        metalness: 0.92,
        roughness: 0.2,
        envMapIntensity: 2.1,
      }),
      dark: new THREE.MeshStandardMaterial({
        color: new THREE.Color("#090b17"),
        metalness: 0.42,
        roughness: 0.3,
        envMapIntensity: 1.5,
      }),
      graphite: new THREE.MeshStandardMaterial({
        color: new THREE.Color("#20283a"),
        metalness: 0.52,
        roughness: 0.34,
        envMapIntensity: 1.45,
      }),
      amber: new THREE.MeshStandardMaterial({
        color: new THREE.Color("#ffe7a6"),
        emissive: new THREE.Color("#ffb23f"),
        emissiveIntensity: 1.85,
        roughness: 0.2,
        toneMapped: false,
      }),
      flame: new THREE.MeshStandardMaterial({
        color: new THREE.Color("#ff7438"),
        emissive: new THREE.Color("#ff3d1f"),
        emissiveIntensity: 2.4,
        roughness: 0.18,
        transparent: true,
        opacity: 0.86,
        toneMapped: false,
        depthWrite: false,
      }),
      blue: new THREE.MeshStandardMaterial({
        color: new THREE.Color("#2563eb"),
        emissive: new THREE.Color("#123caa"),
        emissiveIntensity: 0.26,
        roughness: 0.2,
      }),
      screen: new THREE.MeshStandardMaterial({
        color: new THREE.Color("#071229"),
        emissive: new THREE.Color("#081b42"),
        emissiveIntensity: 0.72,
        metalness: 0.14,
        roughness: 0.18,
      }),
      pink: new THREE.MeshStandardMaterial({
        color: new THREE.Color("#ff6fc7"),
        emissive: new THREE.Color("#8f1a66"),
        emissiveIntensity: 0.34,
        roughness: 0.18,
      }),
      green: new THREE.MeshStandardMaterial({
        color: new THREE.Color("#48e0a4"),
        emissive: new THREE.Color("#0f6f4d"),
        emissiveIntensity: 0.24,
        roughness: 0.22,
      }),
      red: new THREE.MeshStandardMaterial({
        color: new THREE.Color("#ff5b52"),
        emissive: new THREE.Color("#9f211b"),
        emissiveIntensity: 0.3,
        roughness: 0.18,
      }),
    }),
    []
  )

  useEffect(
    () => () => {
      Object.values(materials).forEach((material) => material.dispose())
    },
    [materials]
  )

  return materials
}

function DetailBox({
  args,
  material,
  position = [0, 0, 0],
  rotation = [0, 0, 0],
  radius = 0.025,
}: {
  args: Vec3
  material: THREE.Material
  position?: Vec3
  rotation?: Vec3
  radius?: number
}) {
  return (
    <RoundedBox
      args={args}
      position={position}
      rotation={rotation}
      radius={radius}
      smoothness={4}
      material={material}
      castShadow
      receiveShadow
    />
  )
}

/**
 * "The Direction" — a round navigation compass built from primitives: a polished
 * bezel, an engraved dial, an eight-point compass rose and a red north needle,
 * all in the Blueprint pastel palette. Faces the camera and tilts gently while
 * the needle keeps hunting for north.
 */
function CompassInstrument({
  materials,
  reducedMotion,
}: {
  materials: StageMaterials
  reducedMotion: boolean
}) {
  const tiltRef = useRef<THREE.Group>(null)
  const needleRef = useRef<THREE.Group>(null)

  const ticks = Array.from({ length: 36 }, (_, index) => ({
    angle: (index / 36) * Math.PI * 2,
    major: index % 3 === 0,
  }))
  // Index 0 = North (top). Even indices are the long N/E/S/W points.
  const rosePoints = Array.from({ length: 8 }, (_, index) => ({
    angle: (index / 8) * Math.PI * 2,
    major: index % 2 === 0,
    north: index === 0,
  }))

  useFrame((state) => {
    if (reducedMotion) return
    const time = state.clock.elapsedTime
    const tilt = tiltRef.current
    if (tilt) {
      tilt.rotation.y = Math.sin(time * 0.32) * 0.34
      tilt.position.y = Math.sin(time * 0.7) * 0.045
    }
    const needle = needleRef.current
    if (needle) {
      needle.rotation.z = Math.sin(time * 0.6) * 0.16 + Math.sin(time * 1.7) * 0.04
    }
  })

  return (
    <group ref={tiltRef} rotation={[0.34, 0, 0]} scale={1.16}>
      {/* Case behind the dial gives the disc real thickness. */}
      <mesh position={[0, 0, -0.12]} rotation={[Math.PI / 2, 0, 0]} material={materials.graphite} castShadow receiveShadow>
        <cylinderGeometry args={[1.0, 1.04, 0.26, 80]} />
      </mesh>
      {/* Polished outer bezel + a thin violet accent ring. */}
      <mesh material={materials.silver} castShadow>
        <torusGeometry args={[0.97, 0.085, 20, 96]} />
      </mesh>
      <mesh position={[0, 0, 0.03]} material={materials.violet}>
        <torusGeometry args={[0.86, 0.02, 12, 96]} />
      </mesh>
      {/* Dial face. */}
      <mesh rotation={[Math.PI / 2, 0, 0]} material={materials.pearl} receiveShadow>
        <cylinderGeometry args={[0.9, 0.9, 0.12, 80]} />
      </mesh>

      {/* Degree ticks around the rim. */}
      {ticks.map(({ angle, major }, index) => (
        <mesh
          key={index}
          position={[Math.sin(angle) * 0.8, Math.cos(angle) * 0.8, 0.07]}
          rotation={[0, 0, -angle]}
          material={major ? materials.violet : materials.graphite}
        >
          <boxGeometry args={[major ? 0.028 : 0.014, major ? 0.1 : 0.055, 0.02]} />
        </mesh>
      ))}

      {/* Eight-point compass rose, north picked out in the accent red. */}
      {rosePoints.map(({ angle, major, north }, index) => {
        const length = major ? 0.74 : 0.42
        const baseR = major ? 0.12 : 0.08
        const centerR = length / 2 - 0.02
        return (
          <mesh
            key={index}
            position={[Math.sin(angle) * centerR, Math.cos(angle) * centerR, 0.05]}
            rotation={[0, 0, -angle]}
            scale={[1, 1, 0.16]}
            material={north ? materials.red : major ? materials.silver : materials.graphite}
            castShadow
          >
            <coneGeometry args={[baseR, length, 4]} />
          </mesh>
        )
      })}

      {/* Needle on top: red north, silver south, never quite settling. */}
      <group ref={needleRef} position={[0, 0, 0.1]}>
        <mesh position={[0, 0.33, 0]} scale={[1, 1, 0.22]} material={materials.red} castShadow>
          <coneGeometry args={[0.085, 0.66, 4]} />
        </mesh>
        <mesh position={[0, -0.33, 0]} rotation={[0, 0, Math.PI]} scale={[1, 1, 0.22]} material={materials.silver} castShadow>
          <coneGeometry args={[0.085, 0.66, 4]} />
        </mesh>
      </group>
      {/* Center hub pin. */}
      <mesh position={[0, 0, 0.12]} rotation={[Math.PI / 2, 0, 0]} material={materials.silver} castShadow>
        <cylinderGeometry args={[0.11, 0.13, 0.12, 28]} />
      </mesh>
      <mesh position={[0, 0, 0.2]} material={materials.violet}>
        <sphereGeometry args={[0.07, 24, 24]} />
      </mesh>
    </group>
  )
}

function BuildInstrument({
  materials,
  reducedMotion,
}: {
  materials: StageMaterials
  reducedMotion: boolean
}) {
  const screenRef = useRef<THREE.Group>(null)
  const keyRows = [
    { z: 0.43, count: 10, offset: 0 },
    { z: 0.27, count: 10, offset: 0.035 },
    { z: 0.11, count: 9, offset: 0 },
    { z: -0.05, count: 8, offset: 0.055 },
  ]
  const codeLines = [0.66, 0.48, 0.76, 0.38, 0.6, 0.44]

  useFrame((state) => {
    const screen = screenRef.current
    if (!screen || reducedMotion) return
    const time = state.clock.elapsedTime
    screen.rotation.x = -0.13 + Math.sin(time * 0.5) * 0.012
    screen.position.y = -0.38 + Math.sin(time * 0.72) * 0.02
    materials.screen.emissiveIntensity = 0.62 + Math.sin(time * 1.4) * 0.08
  })

  return (
    <group rotation={[0.09, 0.4, -0.055]} position={[0, 0.08, 0]}>
      <group ref={screenRef} position={[0, -0.38, -0.28]} rotation={[-0.13, 0, 0]}>
        <DetailBox args={[1.78, 1.14, 0.1]} radius={0.055} material={materials.silver} position={[0, 0.64, 0]} />
        <DetailBox args={[1.64, 1, 0.035]} radius={0.035} material={materials.screen} position={[0, 0.64, 0.071]} />
        <mesh position={[0, 1.1, 0.095]} material={materials.graphite}>
          <sphereGeometry args={[0.024, 16, 16]} />
        </mesh>
        <mesh position={[0, 1.1, 0.105]} material={materials.cyan}>
          <sphereGeometry args={[0.008, 12, 12]} />
        </mesh>

        <DetailBox args={[0.33, 0.76, 0.025]} radius={0.02} material={materials.graphite} position={[-0.6, 0.61, 0.098]} />
        {[0.84, 0.68, 0.52, 0.36].map((y, index) => (
          <group key={y} position={[-0.66, y, 0.118]}>
            <mesh material={index === 0 ? materials.pink : index === 1 ? materials.cyan : materials.violet}>
              <sphereGeometry args={[0.035, 16, 16]} />
            </mesh>
            <mesh position={[0.12, 0, 0]} material={materials.pearl}>
              <boxGeometry args={[0.12 + index * 0.025, 0.021, 0.01]} />
            </mesh>
          </group>
        ))}

        {codeLines.map((width, index) => (
          <group key={index} position={[-0.04, 0.91 - index * 0.13, 0.114]}>
            <mesh position={[-0.35, 0, 0]} material={index % 3 === 0 ? materials.pink : materials.cyan}>
              <boxGeometry args={[0.12, 0.026, 0.012]} />
            </mesh>
            <mesh position={[-0.22 + width / 2, 0, 0]} material={index % 2 === 0 ? materials.pearl : materials.green}>
              <boxGeometry args={[width, 0.026, 0.012]} />
            </mesh>
          </group>
        ))}

        <DetailBox args={[0.47, 0.3, 0.026]} radius={0.022} material={materials.blue} position={[0.54, 0.35, 0.103]} />
        <mesh position={[0.43, 0.37, 0.123]} material={materials.amber}>
          <sphereGeometry args={[0.052, 18, 18]} />
        </mesh>
        <mesh position={[0.59, 0.4, 0.123]} material={materials.pearl}>
          <boxGeometry args={[0.18, 0.025, 0.01]} />
        </mesh>
        <mesh position={[0.57, 0.32, 0.123]} material={materials.cyan}>
          <boxGeometry args={[0.22, 0.018, 0.01]} />
        </mesh>
      </group>

      <DetailBox args={[1.98, 0.13, 1.08]} radius={0.06} material={materials.pearl} position={[0, -0.53, 0.21]} />
      <DetailBox args={[1.86, 0.035, 0.91]} radius={0.04} material={materials.silver} position={[0, -0.445, 0.2]} />
      <mesh position={[0, -0.41, -0.31]} rotation={[0, 0, Math.PI / 2]} material={materials.graphite} castShadow>
        <cylinderGeometry args={[0.065, 0.065, 1.55, 32]} />
      </mesh>
      <mesh position={[0, -0.405, -0.31]} rotation={[0, 0, Math.PI / 2]} material={materials.violet}>
        <cylinderGeometry args={[0.028, 0.028, 1.28, 24]} />
      </mesh>

      {keyRows.map((row, rowIndex) =>
        Array.from({ length: row.count }, (_, index) => {
          const x = (index - (row.count - 1) / 2) * 0.16 + row.offset
          const special = rowIndex === 0 && (index === 0 || index === row.count - 1)
          return (
            <DetailBox
              key={`${row.z}-${index}`}
              args={[special ? 0.13 : 0.125, 0.045, 0.105]}
              radius={0.018}
              position={[x, -0.382, row.z]}
              material={special ? materials.violet : materials.graphite}
            />
          )
        })
      )}
      <DetailBox args={[0.67, 0.038, 0.18]} radius={0.02} material={materials.graphite} position={[0, -0.378, -0.07]} />
      <DetailBox args={[0.55, 0.022, 0.28]} radius={0.03} material={materials.silver} position={[0, -0.392, 0.66]} />

      {[-0.78, 0.78].map((x, index) => (
        <group key={x} position={[x, -0.51, 0.68]}>
          <mesh material={materials.dark}>
            <boxGeometry args={[0.1, 0.05, 0.022]} />
          </mesh>
          <mesh position={[0, 0.032, 0]} material={index === 0 ? materials.green : materials.amber}>
            <sphereGeometry args={[0.015, 12, 12]} />
          </mesh>
        </group>
      ))}

      <group position={[-1.05, 0.06, 0.04]} rotation={[0.02, -0.16, -0.08]}>
        <DetailBox args={[0.42, 0.62, 0.055]} radius={0.045} material={materials.violet} />
        <DetailBox args={[0.34, 0.51, 0.02]} radius={0.028} material={materials.screen} position={[0, 0, 0.038]} />
        {[0.16, 0.02, -0.12].map((y, index) => (
          <mesh key={y} position={[index === 1 ? 0.02 : -0.04, y, 0.056]} material={index === 1 ? materials.pink : materials.cyan}>
            <boxGeometry args={[index === 1 ? 0.21 : 0.15, 0.025, 0.012]} />
          </mesh>
        ))}
      </group>
    </group>
  )
}

function RefinementInstrument({
  materials,
  reducedMotion,
}: {
  materials: StageMaterials
  reducedMotion: boolean
}) {
  const lensRef = useRef<THREE.Group>(null)
  const rows = [0.25, -0.03, -0.31]

  useFrame((state) => {
    const lens = lensRef.current
    if (!lens || reducedMotion) return
    const time = state.clock.elapsedTime
    lens.position.x = 0.44 + Math.sin(time * 0.48) * 0.055
    lens.position.y = 0.08 + Math.sin(time * 0.68) * 0.035
    lens.rotation.z = 0.1 + Math.sin(time * 0.52) * 0.08
  })

  return (
    <group rotation={[0.25, -0.3, 0.1]} position={[0, 0.04, 0]} scale={1.04}>
      <DetailBox args={[0.96, 1.38, 0.1]} radius={0.065} material={materials.graphite} position={[-0.16, -0.02, -0.04]} />
      <DetailBox args={[0.88, 1.3, 0.045]} radius={0.04} material={materials.pearl} position={[-0.16, 0.025, 0.035]} />
      <mesh position={[-0.16, 0.66, 0.09]} material={materials.silver}>
        <boxGeometry args={[0.34, 0.1, 0.07]} />
      </mesh>
      <mesh position={[-0.16, 0.46, 0.085]} material={materials.blue}>
        <boxGeometry args={[0.4, 0.035, 0.016]} />
      </mesh>
      <mesh position={[-0.16, 0.39, 0.085]} material={materials.cyan}>
        <boxGeometry args={[0.56, 0.016, 0.014]} />
      </mesh>

      {rows.map((y, index) => (
        <group key={y} position={[-0.16, y, 0.09]}>
          <DetailBox args={[0.13, 0.13, 0.02]} radius={0.025} material={materials.green} position={[-0.3, 0, 0]} />
          <mesh position={[-0.315, -0.004, 0.018]} rotation={[0, 0, -0.66]} material={materials.pearl}>
            <boxGeometry args={[0.028, 0.014, 0.01]} />
          </mesh>
          <mesh position={[-0.282, 0.012, 0.018]} rotation={[0, 0, 0.58]} material={materials.pearl}>
            <boxGeometry args={[0.072, 0.014, 0.01]} />
          </mesh>
          <mesh position={[0.08, 0.024, 0]} material={materials.dark}>
            <boxGeometry args={[0.46 - index * 0.04, 0.026, 0.016]} />
          </mesh>
          <mesh position={[0.01, -0.035, 0]} material={index === 1 ? materials.violet : materials.cyan}>
            <boxGeometry args={[0.32 - index * 0.02, 0.015, 0.012]} />
          </mesh>
        </group>
      ))}

      <group ref={lensRef} position={[0.44, 0.08, 0.2]} rotation={[0.02, 0.04, 0.1]} scale={0.86}>
        <mesh material={materials.silver}>
          <torusGeometry args={[0.36, 0.045, 16, 64]} />
        </mesh>
        <mesh position={[0, 0, -0.012]} rotation={[Math.PI / 2, 0, 0]} material={materials.glass}>
          <cylinderGeometry args={[0.32, 0.32, 0.02, 48]} />
        </mesh>
        {/* Handle attached to the rim: a sub-group rotated so the shaft runs
            radially outward (down-right), with a collar that overlaps the ring
            so the magnifier reads as one connected object instead of a stray bar. */}
        <group rotation={[0, 0, -2.2]}>
          <mesh position={[0, 0.42, 0]} material={materials.silver}>
            <cylinderGeometry args={[0.052, 0.072, 0.17, 20]} />
          </mesh>
          <mesh position={[0, 0.74, 0]} material={materials.graphite}>
            <cylinderGeometry args={[0.058, 0.05, 0.62, 20]} />
          </mesh>
          <mesh position={[0, 1.07, 0]} material={materials.dark}>
            <sphereGeometry args={[0.062, 18, 18]} />
          </mesh>
        </group>
      </group>
    </group>
  )
}

/**
 * "The Launch" — a free CC-BY rocket GLB (Poly by Google), recoloured to the
 * Blueprint pastel identity and lifting on a soft hover so the launch beat reads
 * as motion. The model ships with its own stylised exhaust plume.
 */
function RocketModel({
  materials,
  reducedMotion,
}: {
  materials: StageMaterials
  reducedMotion: boolean
}) {
  const liftRef = useRef<THREE.Group>(null)
  const { scene } = useGLTF(ROCKET_MODEL_URL)

  const model = useMemo(() => {
    const clone = scene.clone(true)
    clone.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return
      object.castShadow = true
      object.receiveShadow = true
      switch ((object.material as THREE.Material).name) {
        case "08___Default":
          object.material = materials.pearl
          break
        case "01___Default":
          object.material = materials.silver
          break
        case "02___Default":
          object.material = materials.cyan
          break
        case "07___Default":
          object.material = materials.violet
          break
        case "21___Default":
        default:
          object.material = materials.graphite
      }
    })
    fitModel(clone, 2.5)
    return clone
  }, [materials, scene])

  useFrame((state) => {
    if (reducedMotion) return
    const time = state.clock.elapsedTime
    const lift = liftRef.current
    if (lift) {
      lift.position.y = 0.05 + Math.sin(time * 0.95) * 0.05
      lift.rotation.z = 0.04 + Math.sin(time * 0.72) * 0.035
    }
  })

  return (
    <group rotation={[0.06, -0.2, 0]} position={[0, -0.12, 0]}>
      {/* Inner scale keeps the whole rocket — nose and built-in exhaust plume —
          inside the canvas without clipping at the top. */}
      <group ref={liftRef} scale={0.78}>
        <primitive object={model} />
      </group>
    </group>
  )
}

function StageWorld({
  variant,
  reducedMotion,
}: {
  variant: ProcessStageVisualName
  reducedMotion: boolean
}) {
  const groupRef = useRef<THREE.Group>(null)
  const materials = useStageMaterials()

  useFrame((state) => {
    const group = groupRef.current
    if (!group || reducedMotion) return

    const time = state.clock.elapsedTime
    const variantLift = variant === "launch" ? 0.095 : variant === "refinement" ? 0.06 : 0.075
    const variantTurn = variant === "build" ? 0.13 : variant === "direction" ? 0.18 : 0.12
    group.position.y = Math.sin(time * 0.56) * variantLift
    group.rotation.y = Math.sin(time * 0.3) * variantTurn
    group.rotation.z = Math.sin(time * 0.34) * 0.028
  })

  return (
    <>
      <ambientLight intensity={0.46} color="#dff7ff" />
      <directionalLight position={[0, 4, 6]} intensity={1.05} color="#ffffff" />
      <directionalLight position={[-4, 1, 2]} intensity={0.56} color="#c8b4f8" />
      <pointLight position={[1.8, -0.8, 2.2]} intensity={1.35} color="#9df1ff" />
      <pointLight position={[-1.4, 1.1, 1.4]} intensity={0.72} color="#ff8edc" />
      <BlueprintSparkEnvironment />

      <group ref={groupRef} scale={1.14}>
        {variant === "direction" ? <CompassInstrument materials={materials} reducedMotion={reducedMotion} /> : null}
        {variant === "build" ? <BuildInstrument materials={materials} reducedMotion={reducedMotion} /> : null}
        {variant === "refinement" ? <RefinementInstrument materials={materials} reducedMotion={reducedMotion} /> : null}
        {variant === "launch" ? <RocketModel materials={materials} reducedMotion={reducedMotion} /> : null}
      </group>
    </>
  )
}

export function ProcessStageVisualCanvas({
  variant,
  active,
  reducedMotion,
}: {
  variant: ProcessStageVisualName
  active: boolean
  reducedMotion: boolean
}) {
  return (
    <Canvas
      gl={{
        alpha: true,
        antialias: sceneAntialias(),
        powerPreference: scenePowerPreference(),
        toneMapping: THREE.ACESFilmicToneMapping,
        toneMappingExposure: 1.08,
      }}
      camera={{ position: [0, 0.04, 5.25], fov: 32 }}
      dpr={[1, maxDpr()]}
      frameloop={active && !reducedMotion ? "always" : "demand"}
      style={{ width: "100%", height: "100%", overflow: "hidden" }}
      onCreated={({ gl }) => gl.setClearColor(0xffffff, 0)}
    >
      <AdaptiveQuality max={maxDpr()} />
      <StageWorld variant={variant} reducedMotion={reducedMotion} />
    </Canvas>
  )
}

useGLTF.preload(ROCKET_MODEL_URL)

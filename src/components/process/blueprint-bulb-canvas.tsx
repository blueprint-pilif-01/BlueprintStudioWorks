import { useEffect, useMemo, useRef } from "react"
import { Canvas, useFrame } from "@react-three/fiber"
import * as THREE from "three"
import { maxDpr, sceneAntialias, scenePowerPreference } from "@/lib/device"
import { AdaptiveQuality } from "@/components/three/adaptive-quality"
import { BlueprintSparkEnvironment } from "./blueprint-spark-environment"

type BulbMaterials = {
  glass: THREE.MeshPhysicalMaterial
  metal: THREE.MeshPhysicalMaterial
  filament: THREE.MeshStandardMaterial
  collar: THREE.MeshPhysicalMaterial
}

function BlueprintBulbModel({
  lit,
  materials,
  reducedMotion,
}: {
  lit: boolean
  materials: BulbMaterials
  reducedMotion: boolean
}) {
  const bulbRef = useRef<THREE.Group>(null)
  const lightRef = useRef<THREE.PointLight>(null)

  useFrame((state) => {
    const time = state.clock.elapsedTime
    const flicker = lit ? 1 + Math.sin(time * 8.4) * 0.055 + Math.sin(time * 13.7) * 0.035 : 0

    materials.filament.emissiveIntensity = lit ? 4.9 * flicker : 0
    if (lightRef.current) lightRef.current.intensity = lit ? 3.8 * flicker : 0

    const bulb = bulbRef.current
    if (!bulb || reducedMotion) return
    bulb.position.y = -0.23 + Math.sin(time * 0.58) * 0.055
    bulb.rotation.y = Math.sin(time * 0.42) * 0.18
    bulb.rotation.z = Math.sin(time * 0.31) * 0.035
  })

  return (
    <group ref={bulbRef} scale={1.3} position={[0, -0.23, 0]}>
      <mesh position={[0, 0.34, 0]} material={materials.glass}>
        <sphereGeometry args={[0.46, 48, 48]} />
      </mesh>
      <mesh position={[0, 0.34, 0]} scale={[0.72, 0.82, 0.72]} material={materials.filament}>
        <sphereGeometry args={[0.18, 24, 24]} />
      </mesh>
      <mesh position={[-0.07, 0.25, 0.03]} rotation={[0, 0, -0.25]} material={materials.filament}>
        <cylinderGeometry args={[0.012, 0.012, 0.28, 10]} />
      </mesh>
      <mesh position={[0.07, 0.25, 0.03]} rotation={[0, 0, 0.25]} material={materials.filament}>
        <cylinderGeometry args={[0.012, 0.012, 0.28, 10]} />
      </mesh>
      <mesh position={[0, -0.04, 0]} material={materials.collar}>
        <cylinderGeometry args={[0.23, 0.19, 0.22, 32]} />
      </mesh>
      <mesh position={[0, -0.3, 0]} material={materials.metal}>
        <cylinderGeometry args={[0.2, 0.17, 0.34, 32]} />
      </mesh>
      {[-0.17, -0.26, -0.35, -0.44].map((y) => (
        <mesh key={y} position={[0, y, 0]} rotation={[Math.PI / 2, 0, 0]} material={materials.metal}>
          <torusGeometry args={[0.195, 0.022, 10, 36]} />
        </mesh>
      ))}
      <pointLight
        ref={lightRef}
        position={[0, 0.34, 0.24]}
        color="#ffe7a6"
        intensity={lit ? 3.8 : 0}
        distance={4.2}
        decay={2}
      />
    </group>
  )
}

function BlueprintBulbWorld({
  lit,
  reducedMotion,
}: {
  lit: boolean
  reducedMotion: boolean
}) {
  const materials = useMemo<BulbMaterials>(
    () => ({
      glass: new THREE.MeshPhysicalMaterial({
        color: new THREE.Color("#fff4ce"),
        metalness: 0.02,
        roughness: 0.04,
        transmission: 0.94,
        thickness: 0.28,
        ior: 1.46,
        clearcoat: 1,
        clearcoatRoughness: 0.02,
        iridescence: 0.35,
        iridescenceIOR: 1.34,
        iridescenceThicknessRange: [80, 260],
        transparent: true,
        opacity: 0.92,
        envMapIntensity: 2.4,
      }),
      metal: new THREE.MeshPhysicalMaterial({
        color: new THREE.Color("#8e94a5"),
        metalness: 0.92,
        roughness: 0.2,
        clearcoat: 0.85,
        envMapIntensity: 2.2,
      }),
      filament: new THREE.MeshStandardMaterial({
        color: new THREE.Color("#ffe7a6"),
        emissive: new THREE.Color("#ffbe3d"),
        // Driven per-frame by the model; never recreate the material on toggle.
        emissiveIntensity: 0,
        roughness: 0.25,
      }),
      collar: new THREE.MeshPhysicalMaterial({
        color: new THREE.Color("#c8b4f8"),
        metalness: 0.2,
        roughness: 0.08,
        clearcoat: 1,
        iridescence: 0.7,
        iridescenceIOR: 1.4,
        iridescenceThicknessRange: [100, 360],
        envMapIntensity: 2.5,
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

  return (
    <>
      <ambientLight intensity={0.32} color="#dff7ff" />
      <directionalLight position={[0, 4, 6]} intensity={0.82} color="#ffffff" />
      <BlueprintSparkEnvironment />
      <BlueprintBulbModel lit={lit} materials={materials} reducedMotion={reducedMotion} />
    </>
  )
}

export function BlueprintBulbCanvas({
  lit,
  reducedMotion,
}: {
  lit: boolean
  reducedMotion: boolean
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
      camera={{ position: [0, 0.12, 4.72], fov: 29 }}
      dpr={[1, maxDpr()]}
      frameloop={reducedMotion ? "demand" : "always"}
      style={{ width: "100%", height: "100%", overflow: "hidden" }}
      onCreated={({ gl }) => gl.setClearColor(0xffffff, 0)}
    >
      <AdaptiveQuality max={maxDpr()} />
      <BlueprintBulbWorld lit={lit} reducedMotion={reducedMotion} />
    </Canvas>
  )
}

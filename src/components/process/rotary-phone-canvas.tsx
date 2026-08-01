import { useEffect, useMemo, useRef } from "react"
import { useGLTF } from "@react-three/drei"
import { Canvas, useFrame } from "@react-three/fiber"
import * as THREE from "three"
import { useBadgeSparkMaterial } from "@/components/hero/spark-mesh"
import { maxDpr, sceneAntialias, scenePowerPreference } from "@/lib/device"
import { AdaptiveQuality } from "@/components/three/adaptive-quality"
import { BlueprintSparkEnvironment } from "./blueprint-spark-environment"

const PHONE_MODEL_URL = "/models/rotary-phone.glb"

function RotaryPhoneModel({ reducedMotion }: { reducedMotion: boolean }) {
  const groupRef = useRef<THREE.Group>(null)
  const { scene } = useGLTF(PHONE_MODEL_URL)
  const sparkleMaterial = useBadgeSparkMaterial()
  const materials = useMemo(
    () => ({
      dial: new THREE.MeshPhysicalMaterial({
        color: new THREE.Color("#d8c9ff"),
        metalness: 0.08,
        roughness: 0.06,
        transmission: 0.68,
        thickness: 0.22,
        ior: 1.46,
        clearcoat: 1,
        clearcoatRoughness: 0.025,
        iridescence: 0.72,
        iridescenceIOR: 1.4,
        iridescenceThicknessRange: [100, 410],
        transparent: true,
        opacity: 0.95,
        envMapIntensity: 2.5,
      }),
      porcelain: new THREE.MeshPhysicalMaterial({
        color: new THREE.Color("#f7f4ff"),
        metalness: 0.04,
        roughness: 0.24,
        clearcoat: 1,
        clearcoatRoughness: 0.08,
        envMapIntensity: 1.7,
      }),
      cyanMetal: new THREE.MeshPhysicalMaterial({
        color: new THREE.Color("#9df1ff"),
        metalness: 0.8,
        roughness: 0.13,
        clearcoat: 1,
        clearcoatRoughness: 0.035,
        emissive: new THREE.Color("#083d49"),
        emissiveIntensity: 0.2,
        envMapIntensity: 2.7,
      }),
      cavity: new THREE.MeshStandardMaterial({
        color: new THREE.Color("#090711"),
        metalness: 0.3,
        roughness: 0.42,
      }),
    }),
    []
  )

  const phone = useMemo(() => {
    const model = scene.clone(true)
    const cordMeshes: THREE.Mesh[] = []

    model.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return

      const original = object.material as THREE.Material

      // The coiled handset cord (Material.007) is a dense procedural tube and the
      // single heaviest piece of the model. Collect it here and remove it below;
      // nothing else references it, so the rest of the phone stays intact.
      if (original.name === "Material.007") {
        cordMeshes.push(object)
        return
      }

      object.castShadow = true
      object.receiveShadow = true

      switch (original.name) {
        case "Material.002":
          object.material = sparkleMaterial
          break
        case "Material.004":
          object.material = materials.dial
          break
        case "Material.006":
          object.material = materials.porcelain
          break
        case "Material.005":
          object.material = materials.cyanMetal
          break
        default:
          object.material = materials.cavity
      }
    })

    // Measure framing from the original model (cord included) so the phone keeps
    // its exact current size and position, then drop the cord geometry.
    const bounds = new THREE.Box3().setFromObject(model)
    const size = bounds.getSize(new THREE.Vector3())
    const center = bounds.getCenter(new THREE.Vector3())

    for (const mesh of cordMeshes) {
      mesh.removeFromParent()
      mesh.geometry.dispose()
    }

    const fitPadding = 1.06
    const fittedScale = 2.85 / (Math.max(size.x, size.y, size.z) * fitPadding)

    model.scale.setScalar(fittedScale)
    model.position.copy(center).multiplyScalar(-fittedScale)
    return model
  }, [materials, scene, sparkleMaterial])

  useEffect(
    () => () => {
      sparkleMaterial.dispose()
      Object.values(materials).forEach((material) => material.dispose())
    },
    [materials, sparkleMaterial]
  )

  useFrame((state) => {
    const group = groupRef.current
    if (!group || reducedMotion) return

    const time = state.clock.elapsedTime
    group.position.y = 0.06 + Math.sin(time * 0.58) * 0.07
    group.position.x = Math.sin(time * 0.38) * 0.035
    group.rotation.y = -0.34 + Math.sin(time * 0.32) * 0.085
    group.rotation.x = 0.04 + Math.sin(time * 0.44) * 0.018
    group.rotation.z = -0.015 + Math.sin(time * 0.26) * 0.025
  })

  return (
    <group
      ref={groupRef}
      position={[0, 0.06, 0]}
      rotation={[0.04, -0.34, -0.015]}
    >
      <primitive object={phone} />
    </group>
  )
}

export function RotaryPhoneCanvas({ reducedMotion }: { reducedMotion: boolean }) {
  return (
    <Canvas
      gl={{
        alpha: true,
        antialias: sceneAntialias(),
        powerPreference: scenePowerPreference(),
        toneMapping: THREE.ACESFilmicToneMapping,
        toneMappingExposure: 1.15,
      }}
      camera={{ position: [0, 0.12, 4.72], fov: 29 }}
      dpr={[1, maxDpr()]}
      frameloop={reducedMotion ? "demand" : "always"}
      style={{ width: "100%", height: "100%", overflow: "visible" }}
      onCreated={({ gl }) => gl.setClearColor(0xffffff, 0)}
    >
      <AdaptiveQuality max={maxDpr()} />
      <ambientLight intensity={0.5} color="#e9f9ff" />
      <directionalLight position={[3.5, 5, 6]} intensity={1.38} color="#ffffff" />
      <directionalLight position={[-4, 1, 3]} intensity={0.72} color="#83eaff" />
      <pointLight position={[-1.5, -0.4, 2.4]} intensity={0.56} color="#ff9ee8" />
      <BlueprintSparkEnvironment />
      <RotaryPhoneModel reducedMotion={reducedMotion} />
    </Canvas>
  )
}

useGLTF.preload(PHONE_MODEL_URL)

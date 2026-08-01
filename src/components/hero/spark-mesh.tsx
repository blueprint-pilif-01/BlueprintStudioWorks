import { useEffect, useMemo, useRef } from "react"
import { useFrame } from "@react-three/fiber"
import * as THREE from "three"
import { scrollStageRef } from "@/components/landing/scroll-stage"

/** Smooth 4-point sparkle with concave sides, puffy bevelled edges (hero scroll). */
export function makeStarGeometry() {
  const R = 1.0
  const c = 0.16
  const shape = new THREE.Shape()
  shape.moveTo(0, R)
  shape.quadraticCurveTo(c, c, R, 0)
  shape.quadraticCurveTo(c, -c, 0, -R)
  shape.quadraticCurveTo(-c, -c, -R, 0)
  shape.quadraticCurveTo(-c, c, 0, R)

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.16,
    bevelEnabled: true,
    bevelThickness: 0.16,
    bevelSize: 0.16,
    bevelSegments: 16,
    curveSegments: 48,
    steps: 1,
  })
  geo.center()
  geo.computeVertexNormals()
  return geo
}

/** Thick glass star — bevelled edges for prismatic chrome highlights. */
export function makeBadgeStarGeometry() {
  const R = 1
  const c = 0.14
  const shape = new THREE.Shape()
  shape.moveTo(0, R)
  shape.quadraticCurveTo(c, c, R, 0)
  shape.quadraticCurveTo(c, -c, 0, -R)
  shape.quadraticCurveTo(-c, -c, -R, 0)
  shape.quadraticCurveTo(-c, c, 0, R)
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.52,
    bevelEnabled: true,
    bevelThickness: 0.1,
    bevelSize: 0.1,
    bevelSegments: 12,
    curveSegments: 40,
    steps: 1,
  })
  geo.center()
  geo.computeVertexNormals()
  return geo
}

export function useSparkMaterial() {
  return useMemo(
    () =>
      new THREE.MeshPhysicalMaterial({
        color: new THREE.Color("#eef2ff"),
        metalness: 1,
        roughness: 0.028,
        envMapIntensity: 2.6,
        iridescence: 1,
        iridescenceIOR: 1.42,
        iridescenceThicknessRange: [140, 520],
        clearcoat: 1,
        clearcoatRoughness: 0.035,
        reflectivity: 1,
        specularIntensity: 1.2,
        specularColor: new THREE.Color("#ffffff"),
        sheen: 0.22,
        sheenRoughness: 0.18,
        sheenColor: new THREE.Color("#c8d8ff"),
        anisotropy: 0.35,
        anisotropyRotation: 0.25,
      }),
    []
  )
}

export function useBadgeSparkMaterial() {
  return useMemo(
    () =>
      new THREE.MeshPhysicalMaterial({
        color: new THREE.Color("#c8b4f8"),
        metalness: 0.15,
        roughness: 0.04,
        transmission: 0.88,
        thickness: 0.65,
        ior: 1.48,
        envMapIntensity: 2.8,
        clearcoat: 1,
        clearcoatRoughness: 0.02,
        reflectivity: 1,
        specularIntensity: 1.3,
        specularColor: new THREE.Color("#ffffff"),
        iridescence: 1,
        iridescenceIOR: 1.45,
        iridescenceThicknessRange: [120, 520],
        sheen: 0.35,
        sheenRoughness: 0.12,
        sheenColor: new THREE.Color("#e8b8ff"),
        transparent: true,
        opacity: 0.94,
        side: THREE.DoubleSide,
      }),
    []
  )
}

type SparkMeshProps = {
  reducedMotion?: boolean
  /** Scroll-driven hero spark vs. small badge on the portrait plate. */
  variant?: "scroll" | "badge"
}

function smoothstep(edge0: number, edge1: number, x: number) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)))
  return t * t * (3 - 2 * t)
}

export function SparkMesh({ reducedMotion = false, variant = "scroll" }: SparkMeshProps) {
  const groupRef = useRef<THREE.Group>(null)
  const meshRef = useRef<THREE.Mesh>(null)
  const isBadge = variant === "badge"
  const geometry = useMemo(
    () => (isBadge ? makeBadgeStarGeometry() : makeStarGeometry()),
    [isBadge]
  )
  const heroMaterial = useSparkMaterial()
  const badgeMaterial = useBadgeSparkMaterial()
  const material = isBadge ? badgeMaterial : heroMaterial

  useEffect(() => () => material.dispose(), [material])

  useFrame((state) => {
    const group = groupRef.current
    if (!group) return
    const t = state.clock.elapsedTime

    if (isBadge) {
      group.visible = true
      const idle = reducedMotion ? 0 : 1
      group.scale.setScalar(0.92 + Math.sin(t * 1.2) * 0.035 * idle)
      group.position.set(
        Math.sin(t * 0.72) * 0.055 * idle,
        Math.sin(t * 0.9) * 0.075 * idle,
        Math.cos(t * 0.64) * 0.035 * idle
      )
      if (meshRef.current) {
        meshRef.current.rotation.z = reducedMotion ? 0.35 : 0.35 + Math.sin(t * 0.52) * 0.22 + t * 0.12
        meshRef.current.rotation.y = reducedMotion ? 0.15 : 0.15 + Math.sin(t * 0.68) * 0.34
        meshRef.current.rotation.x = reducedMotion ? 0 : Math.sin(t * 0.48) * 0.12
      }
      return
    }

    const p = scrollStageRef.current.progress
    const present = smoothstep(0.06, 0.2, p)
    const scale = present * (0.9 + Math.sin(p * Math.PI) * 0.25)
    group.scale.setScalar(Math.max(0.0001, scale))
    group.visible = present > 0.001

    group.position.x = THREE.MathUtils.lerp(2.6, -2.4, smoothstep(0.1, 0.95, p))
    group.position.y =
      Math.sin(p * Math.PI * 1.4) * 1.1 + (reducedMotion ? 0 : Math.sin(t * 0.6) * 0.08)
    group.position.z = -0.6 - Math.sin(p * Math.PI) * 0.8

    if (meshRef.current) {
      meshRef.current.rotation.z = p * Math.PI * 2.2 + (reducedMotion ? 0 : t * 0.12)
      meshRef.current.rotation.y = p * Math.PI * 1.6 + (reducedMotion ? 0 : t * 0.18)
      meshRef.current.rotation.x = Math.sin(p * Math.PI) * 0.4
    }
  })

  return (
    <group ref={groupRef} visible={isBadge}>
      <mesh ref={meshRef} geometry={geometry} material={material} />
    </group>
  )
}

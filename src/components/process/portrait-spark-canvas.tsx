import { Canvas } from "@react-three/fiber"
import * as THREE from "three"
import { SparkMesh } from "@/components/hero/spark-mesh"
import { maxDpr, sceneAntialias, scenePowerPreference } from "@/lib/device"
import { AdaptiveQuality } from "@/components/three/adaptive-quality"
import { BlueprintSparkEnvironment } from "./blueprint-spark-environment"

export function PortraitSparkCanvas({ reducedMotion }: { reducedMotion: boolean }) {
  return (
    <Canvas
      gl={{
        alpha: true,
        antialias: sceneAntialias(),
        powerPreference: scenePowerPreference(),
        toneMapping: THREE.ACESFilmicToneMapping,
        toneMappingExposure: 1.18,
      }}
      camera={{ position: [0, 0, 4.8], fov: 24 }}
      dpr={[1, maxDpr()]}
      frameloop={reducedMotion ? "demand" : "always"}
      style={{ width: "100%", height: "100%", overflow: "visible" }}
      onCreated={({ gl }) => gl.setClearColor(0xffffff, 0)}
    >
      <AdaptiveQuality max={maxDpr()} />
      <ambientLight intensity={0.55} color="#d4f4ff" />
      <directionalLight position={[2, 4, 6]} intensity={1.1} color="#ffffff" />
      <directionalLight position={[-2, -1, 4]} intensity={0.65} color="#88ddf8" />
      <BlueprintSparkEnvironment />
      <SparkMesh reducedMotion={reducedMotion} variant="badge" />
    </Canvas>
  )
}

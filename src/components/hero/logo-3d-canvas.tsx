import { useEffect, useState } from "react"
import { Canvas } from "@react-three/fiber"
import * as THREE from "three"
import { logoCanvasDprProp, type PerformanceTier } from "@/lib/device"
import { Logo3DScene } from "./logo-3d-scene"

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
        antialias: true,
        powerPreference: liteGpu ? "default" : "high-performance",
        toneMapping: THREE.ACESFilmicToneMapping,
        toneMappingExposure: 1.08,
      }}
      camera={{ position: [0, 0, 6], fov: 32 }}
      dpr={dpr}
      frameloop={active ? "always" : "demand"}
      style={{ width: "100%", height: "100%", pointerEvents: "none" }}
      onCreated={({ gl }) => gl.setClearColor(0xffffff, 0)}
    >
      <Logo3DScene highQuality={highQuality && tier === "full"} tier={tier} />
    </Canvas>
  )
}

import { Environment, Lightformer } from "@react-three/drei"
import { getPerformanceTier } from "@/lib/device"

/** Prismatic glass star — lavender body, cyan/magenta/violet edge highlights. */
export function BlueprintSparkEnvironment() {
  const tier = getPerformanceTier()
  const resolution = tier === "lite" ? 64 : tier === "balanced" ? 128 : 256

  return (
    <Environment resolution={resolution} frames={1} background={false}>
      <color attach="background" args={["#c4b0e8"]} />
      <Lightformer
        form="rect"
        intensity={3.4}
        color="#ffffff"
        position={[-2, 5, 4]}
        rotation-y={0.3}
        scale={[11, 7, 1]}
      />
      <Lightformer
        form="rect"
        intensity={3}
        color="#7ee8ff"
        position={[5, 2, 3]}
        rotation-y={-0.5}
        scale={[9, 6, 1]}
      />
      <Lightformer
        form="rect"
        intensity={2.6}
        color="#ff9ee8"
        position={[-4, -1, 3]}
        rotation-y={0.6}
        scale={[8, 5, 1]}
      />
      <Lightformer
        form="rect"
        intensity={2.2}
        color="#b8a0ff"
        position={[0, -3, 5]}
        scale={[14, 9, 1]}
      />
      <Lightformer
        form="ring"
        intensity={2.8}
        color="#e8d4ff"
        position={[0, 0, 4]}
        scale={5.5}
      />
      <Lightformer form="circle" intensity={2.2} color="#00d4ff" position={[3, 3, 2]} scale={3.5} />
      <Lightformer form="circle" intensity={1.9} color="#ff80d4" position={[-3, -2, 2]} scale={3} />
    </Environment>
  )
}

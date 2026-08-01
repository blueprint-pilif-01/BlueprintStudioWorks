import { Environment, Lightformer } from "@react-three/drei"

/**
 * High-resolution studio environment for the chrome spark.
 * Many soft lightformers = smoother, less blocky reflections than a few hard panels.
 */
export function SparkEnvironment({ highQuality }: { highQuality: boolean }) {
  return (
    <Environment resolution={highQuality ? 1024 : 384} frames={1} background={false}>
      <color attach="background" args={["#050508"]} />

      {/* Key panels — large, soft, brand-tinted */}
      <Lightformer
        form="rect"
        intensity={3.5}
        color="#9ee8ff"
        position={[-6, 2.5, 3]}
        rotation-y={0.55}
        scale={[14, 9, 1]}
      />
      <Lightformer
        form="rect"
        intensity={3.2}
        color="#ffb0e0"
        position={[6, -1.5, 3]}
        rotation-y={-0.55}
        scale={[12, 8, 1]}
      />
      <Lightformer
        form="rect"
        intensity={2.4}
        color="#ffffff"
        position={[0, 6, 5]}
        scale={[10, 10, 1]}
      />

      {/* Rim rings — crisp chrome edge highlights */}
      <Lightformer form="ring" intensity={2.8} color="#f0f6ff" position={[0, 0, -5]} scale={7} />
      <Lightformer form="ring" intensity={1.8} color="#c8b8ff" position={[0, 0, 4]} scale={5.5} />

      {/* Accent spots — break up flat reflections */}
      <Lightformer form="circle" intensity={2.2} color="#7fe9ff" position={[-4, -3, 4]} scale={3.5} />
      <Lightformer form="circle" intensity={2} color="#ff9edb" position={[4, 3, 4]} scale={3} />
      <Lightformer form="circle" intensity={1.6} color="#ffffff" position={[0, -4, 2]} scale={4} />

      {/* Soft floor bounce */}
      <Lightformer
        form="rect"
        intensity={1.1}
        color="#6a6a9a"
        position={[0, -7, 0]}
        rotation-x={Math.PI / 2}
        scale={[24, 24, 1]}
      />
      {/* Top cool fill */}
      <Lightformer
        form="rect"
        intensity={0.9}
        color="#b8c8ff"
        position={[0, 8, -2]}
        rotation-x={-0.4}
        scale={[18, 12, 1]}
      />
    </Environment>
  )
}

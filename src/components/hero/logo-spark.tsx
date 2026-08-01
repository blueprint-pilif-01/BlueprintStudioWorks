import { SparkMesh } from "./spark-mesh"

/**
 * The iridescent chrome spark — the visual thread of the scroll story.
 * Drifts in after the hero, travels and tumbles through the page, reading
 * whole-page scroll progress.
 */
export function LogoSpark({ reducedMotion }: { reducedMotion: boolean }) {
  return <SparkMesh reducedMotion={reducedMotion} variant="scroll" />
}

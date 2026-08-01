import { useEffect, type ReactNode, type MutableRefObject } from "react"
import { gsap } from "gsap"
import { ScrollTrigger } from "gsap/ScrollTrigger"

gsap.registerPlugin(ScrollTrigger)

/**
 * Single source of truth for whole-page scroll progress (0 at the top, 1 when
 * the bottom of the document reaches the bottom of the viewport).
 *
 * - The 3D world reads `scrollStageRef.current.progress` inside its own R3F
 *   frame loop (no React re-render per frame).
 * - DOM layers that need to react (the morphing background) subscribe via
 *   `onScrollProgress` and mutate their own element style directly.
 */
export const scrollStageRef: MutableRefObject<{ progress: number }> = {
  current: { progress: 0 },
}

type Listener = (progress: number) => void
const listeners = new Set<Listener>()

export function onScrollProgress(fn: Listener) {
  listeners.add(fn)
  fn(scrollStageRef.current.progress)
  return () => {
    listeners.delete(fn)
  }
}

export function ScrollStageProvider({ children }: { children: ReactNode }) {
  useEffect(() => {
    const trigger = ScrollTrigger.create({
      trigger: document.documentElement,
      start: "top top",
      end: "bottom bottom",
      onUpdate: (self) => {
        scrollStageRef.current.progress = self.progress
        listeners.forEach((fn) => fn(self.progress))
      },
    })

    // Layout settles after fonts / the 3D canvas mount.
    const refresh = window.setTimeout(() => ScrollTrigger.refresh(), 200)

    return () => {
      window.clearTimeout(refresh)
      trigger.kill()
    }
  }, [])

  return <>{children}</>
}

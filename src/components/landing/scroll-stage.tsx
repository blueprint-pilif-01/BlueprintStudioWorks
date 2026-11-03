import { useEffect, type ReactNode, type MutableRefObject } from "react"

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
    let frame = 0
    const update = () => {
      frame = 0
      const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight)
      const progress = Math.min(1, Math.max(0, window.scrollY / maxScroll))
      scrollStageRef.current.progress = progress
      listeners.forEach((fn) => fn(progress))
    }
    const requestUpdate = () => {
      if (!frame) frame = window.requestAnimationFrame(update)
    }

    update()
    window.addEventListener("scroll", requestUpdate, { passive: true })
    window.addEventListener("resize", requestUpdate, { passive: true })

    return () => {
      window.removeEventListener("scroll", requestUpdate)
      window.removeEventListener("resize", requestUpdate)
      if (frame) window.cancelAnimationFrame(frame)
    }
  }, [])

  return <>{children}</>
}

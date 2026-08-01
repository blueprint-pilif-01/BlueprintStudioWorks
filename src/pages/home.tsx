import { useEffect } from "react"
import { HeroTagline } from "@/components/landing/hero-tagline"
import { getLenis } from "@/hooks/use-smooth-scroll"

function useHomeScrollLock() {
  useEffect(() => {
    const root = document.documentElement
    root.classList.add("is-home-hero")

    const lenis = getLenis()
    lenis?.stop()

    return () => {
      root.classList.remove("is-home-hero")
      lenis?.start()
    }
  }, [])
}

export function HomePage() {
  useHomeScrollLock()

  return (
    <div
      className="pointer-events-none relative h-[100dvh] overflow-hidden"
      aria-label="Blueprint Studio Works"
    >
      <HeroTagline />
    </div>
  )
}

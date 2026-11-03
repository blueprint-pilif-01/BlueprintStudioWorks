import { Suspense, lazy, useEffect, useRef, useState } from "react"
import { useLocation } from "react-router-dom"
import { LogoIntroProvider } from "@/components/hero/logo-intro-context"
import {
  LogoLayoutProvider,
  logoLayoutRef,
  subscribeLogoLayout,
} from "@/components/hero/logo-layout-context"
import { HeroChrome } from "@/components/landing/hero-chrome"
import { MorphingBackground } from "@/components/landing/morphing-background"
import { PageTransitionProvider } from "@/components/navigation/page-transition-context"
import { BlueprintBackground } from "@/components/process/blueprint-background"
import { LogoNavBar } from "@/components/process/logo-nav-bar"
import { ProcessNavPill } from "@/components/process/process-nav-pill"
import { CustomCursor } from "@/components/ui/custom-cursor"
import { isLogoRoute } from "@/lib/logo-routes"

const BlueprintLogo3D = lazy(() =>
  import("@/components/hero/blueprint-logo-3d").then((m) => ({ default: m.BlueprintLogo3D }))
)

function PersistentLogo() {
  const { pathname } = useLocation()
  const [canMountCanvas, setCanMountCanvas] = useState(false)

  useEffect(() => {
    // Give the HTML UI one real paint before Three.js starts parsing and
    // allocating WebGL resources. Two frames are imperceptible in the intro,
    // whose ready gate still waits for the scene itself.
    let secondFrame = 0
    const firstFrame = window.requestAnimationFrame(() => {
      secondFrame = window.requestAnimationFrame(() => setCanMountCanvas(true))
    })
    return () => {
      window.cancelAnimationFrame(firstFrame)
      if (secondFrame) window.cancelAnimationFrame(secondFrame)
    }
  }, [])

  if (!isLogoRoute(pathname) || !canMountCanvas) return null

  return (
    <Suspense fallback={null}>
      <BlueprintLogo3D />
    </Suspense>
  )
}

function HomeLayers() {
  const { pathname } = useLocation()
  const bgRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const apply = () => {
      const el = bgRef.current
      if (el && pathname === "/") {
        const { morphT, morphDirection } = logoLayoutRef.current
        const returning = morphDirection === "to-hero"
        const bgOpacity = returning
          ? Math.min(1, (1 - morphT) * 1.25)
          : morphT < 0.05
            ? 1
            : Math.min(1, (1 - morphT) * 2.5)
        el.style.opacity = String(bgOpacity)
      }
    }

    apply()
    return subscribeLogoLayout(apply)
  }, [pathname])

  if (pathname !== "/") return null

  return (
    <>
      <div
        ref={bgRef}
        className="pointer-events-none fixed inset-0 z-0"
        style={{ opacity: 1 }}
        aria-hidden="true"
      >
        <MorphingBackground />
      </div>
      <HeroChrome />
    </>
  )
}

/** Global shell — persistent 3D logo + blueprint transition layer on all public routes. */
export function SiteLogoShell({ children }: { children: React.ReactNode }) {
  const { pathname } = useLocation()
  const clientPreview = pathname.startsWith("/portfolio/preview/")
  return (
    <LogoIntroProvider>
      <LogoLayoutProvider>
        <PageTransitionProvider>
          {!clientPreview && <>
          <CustomCursor />
          <PersistentLogo />
          <BlueprintBackground />
          <LogoNavBar />
          <ProcessNavPill />
          <HomeLayers />
          </>}
          {children}
        </PageTransitionProvider>
      </LogoLayoutProvider>
    </LogoIntroProvider>
  )
}

/** @deprecated Use SiteLogoShell at app root — kept as a no-op passthrough. */
export function BareSiteShell({ children }: { children: React.ReactNode }) {
  return <>{children}</>
}

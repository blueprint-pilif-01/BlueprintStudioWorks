import { useLayoutEffect, useRef } from "react"
import { useLocation } from "react-router-dom"
import { useLogoLayout } from "@/components/hero/logo-layout-context"
import { useProcessNavigate } from "@/hooks/use-process-navigate"
import { isProcessLikeRoute } from "@/lib/process-like-routes"
import { measureNavDockElement, navHeaderMetricsRef } from "@/lib/nav-pill-metrics"
import { cn } from "@/lib/utils"

/** Top bar for header-docked logo on non-process routes (contact, portfolio, …). */
export function LogoNavBar() {
  const { morphT, mode } = useLogoLayout()
  const { pathname } = useLocation()
  const barRef = useRef<HTMLDivElement>(null)

  // Home uses hero chrome; process uses the pill — never show this bar on either.
  if (
    pathname === "/" ||
    isProcessLikeRoute(pathname) ||
    mode === "process" ||
    pathname.startsWith("/dashboard") ||
    pathname.startsWith("/admin") ||
    pathname === "/site-viewer"
  ) {
    return null
  }
  const docked = mode === "header" || morphT > 0.06
  if (!docked) return null

  const opacity = Math.min(1, morphT > 0.9 ? 1 : morphT * 1.35)

  return (
    <LogoNavBarMeasured barRef={barRef} opacity={opacity} />
  )
}

function LogoNavBarMeasured({
  barRef,
  opacity,
}: {
  barRef: React.RefObject<HTMLDivElement | null>
  opacity: number
}) {
  const go = useProcessNavigate()

  useLayoutEffect(() => {
    const el = barRef.current
    if (!el) return

    const update = () => measureNavDockElement(el, navHeaderMetricsRef)
    update()

    const ro = new ResizeObserver(update)
    ro.observe(el)
    window.addEventListener("resize", update)
    window.visualViewport?.addEventListener("resize", update)

    return () => {
      ro.disconnect()
      window.removeEventListener("resize", update)
      window.visualViewport?.removeEventListener("resize", update)
      measureNavDockElement(null, navHeaderMetricsRef)
    }
  }, [barRef])

  return (
    <div
      className={cn(
        "pointer-events-none fixed inset-x-0 top-0 z-[12] border-b border-[#0b1020]/[0.06] bg-[linear-gradient(180deg,rgba(255,255,255,0.72)_0%,rgba(255,255,255,0.38)_100%)] backdrop-blur-xl backdrop-saturate-150"
      )}
      style={{
        paddingTop: "env(safe-area-inset-top)",
        opacity,
      }}
      aria-hidden="true"
    >
      {/* Inner content box is what we measure — its centre is the true visual
          middle below the notch, so the logo docks centred on any device. */}
      <div ref={barRef} className="relative flex justify-center" style={{ height: "3.5rem" }}>
        <button
          type="button"
          aria-label="Back to home"
          onClick={() => go("/")}
          className={cn(
            "pointer-events-auto h-full w-[min(8rem,42vw)] cursor-pointer rounded-lg",
            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500/40"
          )}
        />
      </div>
    </div>
  )
}

import { Suspense, lazy } from "react"
import { useLocation } from "react-router-dom"
import { useLogoLayout } from "@/components/hero/logo-layout-context"
import { getPerformanceTier } from "@/lib/device"
import { isProcessLikeRoute } from "@/lib/process-like-routes"
import { cn } from "@/lib/utils"
import { preloadLogoGeometry } from "./logo-geometry-loader"

const LogoCanvas = lazy(() =>
  import("./logo-3d-canvas").then((m) => ({ default: m.Logo3DCanvas }))
)

export function BlueprintLogo3D() {
  const { pathname } = useLocation()
  const { morphT, mode, morphDirection } = useLogoLayout()
  const tier = getPerformanceTier()
  const geometryQuality = tier === "lite" ? "lite" : "full"
  void preloadLogoGeometry(geometryQuality)

  const dockedInPill =
    (isProcessLikeRoute(pathname) ||
      morphDirection === "to-hero" ||
      morphDirection === "to-process") &&
    (mode === "process" || morphT > 0.28)
  const docked = mode === "header" || morphT > 0.15

  return (
    <div
      className={cn(
        "pointer-events-none fixed inset-0",
        dockedInPill ? "z-[42]" : docked ? "z-[38]" : "z-[15]"
      )}
      aria-hidden="true"
    >
      <Suspense fallback={null}>
        <LogoCanvas
          active
          highQuality={pathname === "/"}
          tier={tier}
        />
      </Suspense>
    </div>
  )
}

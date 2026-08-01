import { useCallback } from "react"
import { useLocation, useNavigate } from "react-router-dom"
import { useReducedMotion } from "@/hooks/use-reduced-motion"
import {
  layoutForPath,
  patchLogoLayout,
} from "@/components/hero/logo-layout-context"
import { usePageTransition } from "@/components/navigation/page-transition-context"
import { ensurePortfolioShotsReady, preloadPortfolioShots } from "@/lib/portfolio-shots"
import { isProcessLikeRoute } from "@/lib/process-like-routes"

const WHITE_FADE_ROUTES = new Set([
  "/",
  "/contact",
  "/login",
  "/pricing",
  "/terms",
  "/privacy",
  "/process",
  "/portfolio",
])

function isWhiteFadeRoute(path: string) {
  return WHITE_FADE_ROUTES.has(path) || path.startsWith("/portfolio/")
}

function isBlueprintRoute(path: string) {
  return path === "/" || isProcessLikeRoute(path)
}

function isBlueprintTransition(from: string, to: string) {
  return (
    (from === "/" && isProcessLikeRoute(to)) ||
    (isProcessLikeRoute(from) && to === "/")
  )
}

/** Route changes that should run a choreographed transition (in either direction). */
function shouldAnimateRouteChange(from: string, to: string) {
  if (from === to) return false
  if (isBlueprintTransition(from, to)) return true
  return isWhiteFadeRoute(from) && isWhiteFadeRoute(to)
}

export { isBlueprintRoute, isBlueprintTransition, shouldAnimateRouteChange }

type ProcessNavigateOptions = {
  state?: unknown
}

export function useProcessNavigate() {
  const location = useLocation()
  const navigate = useNavigate()
  const reducedMotion = useReducedMotion()
  const { startTransition, isTransitioning } = usePageTransition()

  return useCallback(
    (to: string, origin: [number, number] = [0.5, 0.5], options?: ProcessNavigateOptions) => {
      if (location.pathname === to || isTransitioning) return

      const from = location.pathname
      const navigationOptions = options?.state !== undefined ? { state: options.state } : undefined

      // Reduced motion — snap layout + navigate with no choreography.
      if (reducedMotion) {
        const target = layoutForPath(to)
        if (target) patchLogoLayout(target)
        navigate(to, navigationOptions)
        return
      }

      if (to === "/portfolio" || to.startsWith("/portfolio/")) {
        void preloadPortfolioShots()
        if (to === "/portfolio") void ensurePortfolioShotsReady()
      }

      // Leaving a process-like page for a non-home route — snap header layout.
      if (isProcessLikeRoute(from) && !isBlueprintTransition(from, to)) {
        const target = layoutForPath(to)
        if (target) patchLogoLayout(target)
      }

      startTransition({
        to,
        from,
        origin,
        onNavigate: () => navigate(to, navigationOptions),
      })
    },
    [location.pathname, isTransitioning, reducedMotion, navigate, startTransition]
  )
}

export function useBlueprintNavigate() {
  const go = useProcessNavigate()
  return go
}

/** Routes that share the docked-logo nav pill (not the blueprint grid). */
export const PROCESS_LIKE_ROUTES = [
  "/process",
  "/portfolio",
  "/contact",
  "/login",
  "/pricing",
] as const

const LIGHT_DOCKED_ROUTES = [
  "/portfolio",
  "/contact",
  "/login",
  "/pricing",
  "/terms",
  "/privacy",
] as const

export function isProcessRoute(pathname: string) {
  return pathname === "/process"
}

export function isPortfolioRoute(pathname: string) {
  return pathname === "/portfolio" || pathname.startsWith("/portfolio/")
}

export function isContactRoute(pathname: string) {
  return pathname === "/contact"
}

/** White full-viewport pages — black logo, no blueprint grid. */
export function isLightDockedRoute(pathname: string) {
  if (pathname.startsWith("/portfolio/")) return true
  return (LIGHT_DOCKED_ROUTES as readonly string[]).includes(pathname)
}

export function isProcessLikeRoute(pathname: string) {
  return isProcessRoute(pathname) || isLightDockedRoute(pathname)
}

/** Only /process draws the animated blueprint grid. */
export function isBlueprintBackgroundRoute(pathname: string) {
  return isProcessRoute(pathname)
}

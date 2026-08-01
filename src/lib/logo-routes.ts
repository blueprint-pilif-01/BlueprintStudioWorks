/** Routes where the persistent 3D logo is shown. */
const LOGO_HIDDEN = ["/admin/login", "/accept-invite"] as const

const LOGO_HIDDEN_PREFIXES = ["/dashboard", "/admin", "/site-viewer"] as const

export function isLogoRoute(pathname: string) {
  if ((LOGO_HIDDEN as readonly string[]).includes(pathname)) return false
  return !LOGO_HIDDEN_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  )
}

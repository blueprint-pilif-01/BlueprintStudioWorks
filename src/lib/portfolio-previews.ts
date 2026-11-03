/** Bundled client-site previews — public portfolio only, no tracker access. */
export const PORTFOLIO_SITE_PREVIEWS = {
  "biserica-vertical": {
    title: "Biserica Vertical & Tineret UNITED",
    iframePath: "client-sites/biserica-vertical/index.html",
  },
  whereto: {
    title: "Whereto",
    iframePath: "client-sites/whereto/index.html",
  },
  creationhouse: {
    title: "Creation House",
    iframePath: "client-sites/creationhouse/index.html",
  },
  lucasamelie: {
    title: "Lucas & Amélie",
    iframePath: "client-sites/lucasamelie/ro/index.html",
  },
} as const

export type PortfolioPreviewSlug = keyof typeof PORTFOLIO_SITE_PREVIEWS

export function isPortfolioPreviewSlug(value: string): value is PortfolioPreviewSlug {
  return Object.prototype.hasOwnProperty.call(PORTFOLIO_SITE_PREVIEWS, value)
}

export function resolvePortfolioPreviewUrl(relativePath: string) {
  const sanitizedPath = relativePath.replace(/^\//, "")
  const baseFromEnv = import.meta.env.BASE_URL ?? "/"

  if (typeof window === "undefined") {
    return `${baseFromEnv}${sanitizedPath}`
  }

  const baseUrl = new URL(baseFromEnv, window.location.origin)
  return new URL(sanitizedPath, baseUrl).toString()
}

/** Portfolio marquee screenshot URLs (WebP, optimized). */
export const PORTFOLIO_SHOT_URLS = [
  ...Array.from({ length: 7 }, (_, i) => `/simplesite${i + 1}.webp`),
  ...Array.from({ length: 6 }, (_, i) => `/complexsite${i + 1}.webp`),
  ...Array.from({ length: 5 }, (_, i) => `/webapp${i + 1}.webp`),
] as const

const warmed = new Set<string>()
const decodeCache = new Map<string, Promise<void>>()

function loadImage(src: string) {
  const existing = decodeCache.get(src)
  if (existing) return existing

  const work = new Promise<void>((resolve) => {
    const img = new Image()
    img.decoding = "async"
    img.src = src
    if (typeof img.decode === "function") {
      img.decode().then(() => resolve()).catch(() => resolve())
    } else {
      img.onload = () => resolve()
      img.onerror = () => resolve()
    }
  })

  decodeCache.set(src, work)
  return work
}

/** Warm portfolio screenshots — idempotent per URL. */
export function preloadPortfolioShots(urls: readonly string[] = PORTFOLIO_SHOT_URLS) {
  if (typeof window === "undefined") return Promise.resolve()

  const pending = urls.filter((src) => !warmed.has(src))
  pending.forEach((src) => warmed.add(src))

  if (pending.length === 0) return Promise.resolve()
  return Promise.all(pending.map(loadImage)).then(() => undefined)
}

/** Decode priority URLs before showing portfolio (simple category first). */
export function ensurePortfolioShotsReady(
  urls: readonly string[] = PORTFOLIO_SHOT_URLS.slice(0, 7)
) {
  urls.forEach((src) => warmed.add(src))
  return Promise.all(urls.map(loadImage))
}

/** Current category first, then the rest. */
export function preloadPortfolioCategory(category: "simple" | "complex" | "webapps") {
  const byCategory = {
    simple: PORTFOLIO_SHOT_URLS.slice(0, 7),
    complex: PORTFOLIO_SHOT_URLS.slice(7, 13),
    webapps: PORTFOLIO_SHOT_URLS.slice(13),
  } as const

  const currentSet = new Set<string>(byCategory[category])
  const rest = PORTFOLIO_SHOT_URLS.filter((url) => !currentSet.has(url))
  return preloadPortfolioShots([...byCategory[category], ...rest])
}

/** Warm route chunk + all marquee images (menu open / hero idle). */
export function warmPortfolioRoute() {
  if (typeof window === "undefined") return Promise.resolve()

  return Promise.all([
    preloadPortfolioShots(),
    import("@/pages/portfolio"),
  ]).then(() => undefined)
}

let warmStarted = false

/** Idempotent — safe to call from menu, hero, or link hover. */
export function startPortfolioWarmup() {
  if (warmStarted || typeof window === "undefined") return
  warmStarted = true
  void warmPortfolioRoute()
}

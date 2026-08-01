import type { PortfolioPreviewSlug } from "@/lib/portfolio-previews"
import {
  PORTFOLIO_CATEGORIES,
  PORTFOLIO_PROJECTS,
  type PortfolioCategoryId,
} from "@/lib/portfolio-projects"

const RETURN_TO_KEY = "bsw-portfolio-return-to"
const CAROUSEL_INDEX_KEY = "bsw-portfolio-carousel-index"

export type PortfolioLocationState = {
  returnTo?: string
  categoryIndex?: number
}

export function portfolioCategoryPath(id: PortfolioCategoryId) {
  return `/portfolio/${id}`
}

export function portfolioCategoryIndex(id: PortfolioCategoryId) {
  return PORTFOLIO_CATEGORIES.findIndex((category) => category.id === id)
}

export function findCategoryForPreviewSlug(slug: string): PortfolioCategoryId | null {
  for (const [categoryId, projects] of Object.entries(PORTFOLIO_PROJECTS)) {
    if (projects.some((project) => project.previewSlug === slug)) {
      return categoryId as PortfolioCategoryId
    }
  }
  return null
}

export function parsePortfolioCategoryPath(pathname: string): PortfolioCategoryId | null {
  const match = pathname.match(/^\/portfolio\/(simple|complex|webapps)$/)
  return match ? (match[1] as PortfolioCategoryId) : null
}

export function parsePortfolioPreviewSlug(pathname: string): PortfolioPreviewSlug | null {
  const match = pathname.match(/^\/portfolio\/preview\/([^/]+)$/)
  return match ? (match[1] as PortfolioPreviewSlug) : null
}

export function rememberPortfolioReturnTo(path: string) {
  if (!path.startsWith("/portfolio")) return

  try {
    sessionStorage.setItem(RETURN_TO_KEY, path)
    const categoryId = parsePortfolioCategoryPath(path)
    if (categoryId) {
      sessionStorage.setItem(
        CAROUSEL_INDEX_KEY,
        String(portfolioCategoryIndex(categoryId))
      )
    }
  } catch {
    // ignore storage failures
  }
}

export function rememberPortfolioCarouselIndex(index: number) {
  try {
    sessionStorage.setItem(CAROUSEL_INDEX_KEY, String(index))
  } catch {
    // ignore storage failures
  }
}

export function readPortfolioCarouselIndex(): number | null {
  try {
    const value = sessionStorage.getItem(CAROUSEL_INDEX_KEY)
    if (value == null) return null
    const parsed = Number(value)
    return Number.isFinite(parsed) ? parsed : null
  } catch {
    return null
  }
}

export function resolvePreviewReturnTo(slug: string, locationState: unknown) {
  if (
    locationState &&
    typeof locationState === "object" &&
    "returnTo" in locationState &&
    typeof locationState.returnTo === "string" &&
    locationState.returnTo.startsWith("/portfolio")
  ) {
    return locationState.returnTo
  }

  try {
    const stored = sessionStorage.getItem(RETURN_TO_KEY)
    if (stored?.startsWith("/portfolio")) return stored
  } catch {
    // ignore storage failures
  }

  const categoryId = findCategoryForPreviewSlug(slug)
  if (categoryId) return portfolioCategoryPath(categoryId)

  return "/portfolio"
}

export function resolvePortfolioBackTarget(pathname: string, locationState: unknown) {
  const previewSlug = parsePortfolioPreviewSlug(pathname)
  if (previewSlug) {
    return resolvePreviewReturnTo(previewSlug, locationState)
  }

  if (parsePortfolioCategoryPath(pathname)) {
    return "/portfolio"
  }

  return null
}

export function resolvePortfolioBackState(
  pathname: string,
  locationState: unknown
): PortfolioLocationState | undefined {
  const categoryId = parsePortfolioCategoryPath(pathname)
  if (!categoryId) return undefined

  if (
    locationState &&
    typeof locationState === "object" &&
    "categoryIndex" in locationState &&
    typeof locationState.categoryIndex === "number"
  ) {
    return { categoryIndex: locationState.categoryIndex }
  }

  return { categoryIndex: portfolioCategoryIndex(categoryId) }
}

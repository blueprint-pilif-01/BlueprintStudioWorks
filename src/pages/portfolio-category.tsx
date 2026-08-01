import { motion } from "framer-motion"
import { ArrowLeft } from "lucide-react"
import { useEffect } from "react"
import { Navigate, useLocation, useParams } from "react-router-dom"
import { PortfolioCategoryNav } from "@/components/portfolio/portfolio-category-nav"
import { PortfolioProjectCards } from "@/components/portfolio/portfolio-project-cards"
import {
  ENTRANCE_EASE,
  useFixedPageReveal,
} from "@/hooks/use-fixed-page-reveal"
import { useProcessNavigate } from "@/hooks/use-process-navigate"
import {
  getPortfolioCategory,
  isPortfolioCategoryId,
  PORTFOLIO_PROJECTS,
  type PortfolioCategoryId,
} from "@/lib/portfolio-projects"
import {
  portfolioCategoryIndex,
  rememberPortfolioReturnTo,
  type PortfolioLocationState,
} from "@/lib/portfolio-navigation"

const ACCENT_CLASS =
  "hero-tagline-accent font-accent font-normal italic leading-[0.92] pb-[0.08em]"

export function PortfolioCategoryPage() {
  const { categoryId = "" } = useParams()
  const location = useLocation()
  const go = useProcessNavigate()
  const { rootRef, revealed, reduce } = useFixedPageReveal({ lateMorphReveal: true })
  const categoryIsValid = isPortfolioCategoryId(categoryId)

  useEffect(() => {
    if (categoryIsValid) {
      rememberPortfolioReturnTo(location.pathname)
    }
  }, [categoryIsValid, location.pathname])

  if (!categoryIsValid) {
    return <Navigate to="/portfolio" replace />
  }

  const validCategoryId = categoryId as PortfolioCategoryId
  const category = getPortfolioCategory(validCategoryId)
  const projects = PORTFOLIO_PROJECTS[validCategoryId]
  const carouselIndex =
    location.state &&
    typeof location.state === "object" &&
    "categoryIndex" in location.state &&
    typeof (location.state as PortfolioLocationState).categoryIndex === "number"
      ? (location.state as PortfolioLocationState).categoryIndex
      : portfolioCategoryIndex(validCategoryId)

  return (
    <div
      ref={rootRef}
      className="relative min-h-[100dvh] overflow-x-hidden bg-white text-[#07101f]"
      data-page-transition-root
    >
      <div className="pointer-events-none fixed inset-0 z-0" aria-hidden>
        <div className="ambient-dots-field opacity-[0.28]" />
      </div>

      <div className="relative z-[1] px-[max(1.25rem,env(safe-area-inset-left))] pr-[max(1.25rem,env(safe-area-inset-right))] pb-[max(3rem,env(safe-area-inset-bottom))] pt-[max(5.75rem,calc(env(safe-area-inset-top)+4.5rem))] md:px-8 lg:px-12 xl:px-16">
        <motion.div
          initial={reduce ? false : { opacity: 0, y: 12 }}
          animate={revealed ? { opacity: 1, y: 0 } : reduce ? { opacity: 0 } : { opacity: 0, y: 12 }}
          transition={{ duration: reduce ? 0 : 0.62, ease: ENTRANCE_EASE }}
        >
          <button
            type="button"
            data-cursor="portfolio"
            onClick={() => {
              go("/portfolio", [0.5, 0.5], { state: { categoryIndex: carouselIndex } })
            }}
            className="group mb-8 inline-flex items-center gap-2.5 font-mono text-[0.68rem] uppercase tracking-[0.28em] text-[#0f1730]/42 transition-colors hover:text-[#07101f]"
          >
            <ArrowLeft
              className="h-4 w-4 transition-transform duration-300 group-hover:-translate-x-1"
              strokeWidth={1.5}
            />
            All work
          </button>

          <PortfolioCategoryNav activeId={categoryId} className="mb-8" />

          <header className="max-w-4xl">
            <h1 className="font-display text-[clamp(2.4rem,6vw,4.8rem)] font-normal leading-[0.92] tracking-[-0.04em] text-[#07101f]">
              {category.lead}{" "}
              <span className={ACCENT_CLASS}>{category.accent}</span>
            </h1>
            <p className="mt-5 max-w-xl font-mono text-[0.68rem] uppercase tracking-[0.16em] text-[#0f1730]/42">
              {projects.length} projects
            </p>
          </header>
        </motion.div>

        <motion.div
          className="mt-12 md:mt-16"
          initial={reduce ? false : { opacity: 0, y: 18 }}
          animate={revealed ? { opacity: 1, y: 0 } : reduce ? { opacity: 0 } : { opacity: 0, y: 18 }}
          transition={{ duration: reduce ? 0 : 0.72, delay: reduce ? 0 : 0.1, ease: ENTRANCE_EASE }}
        >
          <PortfolioProjectCards projects={projects} />
        </motion.div>
      </div>
    </div>
  )
}

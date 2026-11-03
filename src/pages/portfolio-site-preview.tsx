import { motion } from "framer-motion"
import { ArrowLeft, ExternalLink } from "lucide-react"
import { Navigate, useLocation, useParams } from "react-router-dom"
import {
  ENTRANCE_EASE,
  useFixedPageReveal,
} from "@/hooks/use-fixed-page-reveal"
import { useProcessNavigate } from "@/hooks/use-process-navigate"
import {
  isPortfolioPreviewSlug,
  PORTFOLIO_SITE_PREVIEWS,
  resolvePortfolioPreviewUrl,
} from "@/lib/portfolio-previews"
import {
  rememberPortfolioReturnTo,
  resolvePreviewReturnTo,
} from "@/lib/portfolio-navigation"

export function PortfolioSitePreviewPage() {
  const { slug = "" } = useParams()
  const location = useLocation()
  const go = useProcessNavigate()
  const returnTo = resolvePreviewReturnTo(slug, location.state)
  const { rootRef, revealed, reduce } = useFixedPageReveal({ lateMorphReveal: true })

  if (!isPortfolioPreviewSlug(slug)) {
    return <Navigate to="/portfolio" replace />
  }

  const preview = PORTFOLIO_SITE_PREVIEWS[slug]
  const iframeSrc = resolvePortfolioPreviewUrl(preview.iframePath)

  return (
    <div
      ref={rootRef}
      className="fixed inset-0 z-[20] flex flex-col overflow-hidden bg-white text-[#07101f]"
      data-page-transition-root
    >
      <motion.header
        className="relative z-[50] flex shrink-0 items-center justify-between gap-4 border-b border-[#07101f]/8 bg-white/95 px-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] py-3 backdrop-blur-sm"
        initial={reduce ? false : { opacity: 0, y: -8 }}
        animate={revealed ? { opacity: 1, y: 0 } : { opacity: 0, y: -8 }}
        transition={{ duration: reduce ? 0 : 0.5, ease: ENTRANCE_EASE }}
      >
        <button
          type="button"
          data-cursor="portfolio"
          onClick={() => {
            rememberPortfolioReturnTo(returnTo)
            go(returnTo)
          }}
          className="inline-flex items-center gap-2 font-mono text-[0.68rem] uppercase tracking-[0.28em] text-[#0f1730]/42 transition-colors hover:text-[#07101f]"
        >
          <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.75} />
          Back
        </button>

        <p className="truncate font-display text-sm tracking-[-0.02em] text-[#07101f] sm:text-base">
          {preview.title}
        </p>

        <a
          href={iframeSrc}
          target="_blank"
          rel="noopener noreferrer"
          data-cursor="portfolio"
          className="inline-flex items-center gap-1.5 font-mono text-[0.62rem] uppercase tracking-[0.22em] text-[#0f1730]/42 transition-colors hover:text-[#07101f]"
          aria-label={`Open ${preview.title} in a new tab`}
        >
          <span className="hidden sm:inline">New tab</span>
          <ExternalLink className="h-3.5 w-3.5" strokeWidth={1.75} />
        </a>
      </motion.header>

      <motion.div
        className="relative min-h-0 flex-1 bg-[#f4f6f9]"
        initial={reduce ? false : { opacity: 0 }}
        animate={revealed ? { opacity: 1 } : { opacity: 0 }}
        transition={{ duration: reduce ? 0 : 0.55, delay: reduce ? 0 : 0.08, ease: ENTRANCE_EASE }}
      >
        <iframe
          src={iframeSrc}
          title={`${preview.title} live preview`}
          allow={slug === 'biserica-vertical' ? "accelerometer 'self'; gyroscope 'self'" : undefined}
          className="h-full w-full border-0"
          sandbox="allow-same-origin allow-scripts allow-forms allow-popups allow-downloads allow-modals allow-top-navigation-by-user-activation"
        />
      </motion.div>
    </div>
  )
}

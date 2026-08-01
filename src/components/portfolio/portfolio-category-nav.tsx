import { useProcessNavigate } from "@/hooks/use-process-navigate"
import {
  PORTFOLIO_CATEGORIES,
  type PortfolioCategoryId,
} from "@/lib/portfolio-projects"
import {
  portfolioCategoryIndex,
  portfolioCategoryPath,
  rememberPortfolioReturnTo,
} from "@/lib/portfolio-navigation"
import { cn } from "@/lib/utils"

export function PortfolioCategoryNav({
  activeId,
  className,
}: {
  activeId: PortfolioCategoryId
  className?: string
}) {
  const go = useProcessNavigate()

  return (
    <nav
      aria-label="Project categories"
      className={cn("flex flex-wrap gap-2", className)}
    >
      {PORTFOLIO_CATEGORIES.map((category) => {
        const active = category.id === activeId
        const label = `${category.lead} ${category.accent}`

        return (
          <button
            key={category.id}
            type="button"
            data-cursor="portfolio"
            aria-current={active ? "page" : undefined}
            onClick={() => {
              if (active) return
              const path = portfolioCategoryPath(category.id)
              rememberPortfolioReturnTo(path)
              go(path, [0.5, 0.5], {
                state: { categoryIndex: portfolioCategoryIndex(category.id) },
              })
            }}
            className={cn(
              "rounded-full border px-3.5 py-2 font-mono text-[0.62rem] uppercase tracking-[0.18em] transition-colors duration-300",
              active
                ? "border-[#07101f]/18 bg-[#07101f] text-white"
                : "border-[#07101f]/10 bg-white/70 text-[#0f1730]/52 hover:border-[#07101f]/18 hover:text-[#07101f]"
            )}
          >
            {label}
          </button>
        )
      })}
    </nav>
  )
}

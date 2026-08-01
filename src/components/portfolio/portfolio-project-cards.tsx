import { useState } from "react"
import { motion, useReducedMotion } from "framer-motion"
import { ArrowRight, ArrowUpRight } from "lucide-react"
import { useLocation } from "react-router-dom"
import { cn } from "@/lib/utils"
import type { PortfolioProject } from "@/lib/portfolio-projects"
import { ENTRANCE_EASE } from "@/hooks/use-fixed-page-reveal"
import { useProcessNavigate } from "@/hooks/use-process-navigate"
import { rememberPortfolioReturnTo } from "@/lib/portfolio-navigation"

function projectIsVisitable(project: PortfolioProject) {
  return !project.comingSoon && !!(project.previewSlug || project.url)
}

function ProjectVisitLink({
  project,
  className,
}: {
  project: PortfolioProject
  className?: string
}) {
  const location = useLocation()
  const go = useProcessNavigate()

  if (project.previewSlug) {
    const previewPath = `/portfolio/preview/${project.previewSlug}`

    return (
      <button
        type="button"
        data-cursor="portfolio"
        onClick={() => {
          rememberPortfolioReturnTo(location.pathname)
          go(previewPath, [0.5, 0.5], { state: { returnTo: location.pathname } })
        }}
        className={className}
      >
        Visit site
        <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden />
      </button>
    )
  }

  const href = project.url
  if (!href) return null

  if (href.startsWith("http")) {
    return (
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        data-cursor="portfolio"
        className={className}
      >
        Visit site
        <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden />
      </a>
    )
  }

  return (
    <a href={href} data-cursor="portfolio" className={className}>
      Visit site
      <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden />
    </a>
  )
}

function ProjectLogo({
  project,
  className,
}: {
  project: PortfolioProject
  className?: string
}) {
  const [failed, setFailed] = useState(false)
  const initial = project.name.trim().charAt(0).toUpperCase()

  if (project.logoWordmark) {
    return (
      <div
        className={cn("flex shrink-0 items-center justify-center px-3", className)}
        style={{ backgroundColor: project.brandColor }}
      >
        <span className="font-sans text-[clamp(1.35rem,3.2vw,2.35rem)] font-bold uppercase tracking-[0.1em] text-white">
          {project.logoWordmark}
        </span>
      </div>
    )
  }

  return (
    <div
      className={cn("flex shrink-0 items-center justify-center", className)}
      style={{ backgroundColor: project.brandColor }}
    >
      {failed ? (
        <span className="font-display text-[clamp(2rem,4.5vw,3.25rem)] font-normal tracking-[-0.04em] text-white">
          {initial}
        </span>
      ) : (
        <img
          src={project.logo}
          alt=""
          className={cn(
            "object-contain",
            project.logoInvert !== false
              ? "max-h-[68%] max-w-[78%] brightness-0 invert"
              : "max-h-[92%] max-w-[94%] p-2"
          )}
          loading="lazy"
          decoding="async"
          draggable={false}
          onError={() => setFailed(true)}
        />
      )}
    </div>
  )
}

function ProjectCard({
  project,
  index,
  reduce,
}: {
  project: PortfolioProject
  index: number
  reduce: boolean | null
}) {
  const visitable = projectIsVisitable(project)

  return (
    <motion.article
      initial={reduce ? false : { opacity: 0, y: 22 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: reduce ? 0 : 0.62, delay: reduce ? 0 : index * 0.07, ease: ENTRANCE_EASE }}
      className="group flex w-full overflow-hidden rounded-[0.85rem] border border-[#07101f]/10 bg-white text-left transition-[border-color,box-shadow] duration-300 hover:border-[#07101f]/18 hover:shadow-[0_20px_56px_-32px_rgba(7,16,31,0.22)]"
    >
      <ProjectLogo
        project={project}
        className="w-[clamp(8.5rem,28vw,18rem)] self-stretch min-h-[8.5rem] sm:min-h-[10rem] md:min-h-[11rem]"
      />

      <div className="flex min-w-0 flex-1 flex-col p-5 sm:p-6 md:p-7">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <h2
              className={cn(
                "font-display text-[clamp(1.2rem,2.4vw,1.75rem)] leading-[1.08] tracking-[-0.03em] text-[#07101f]",
                project.logoWordmark && "font-sans font-bold uppercase tracking-[0.06em]"
              )}
            >
              {project.logoWordmark ?? project.name}
            </h2>
            {project.comingSoon ? (
              <span className="mt-3 inline-flex rounded-full bg-[#07101f]/6 px-3 py-1 font-mono text-[0.62rem] uppercase tracking-[0.2em] text-[#07101f]/45">
                Coming soon
              </span>
            ) : null}
          </div>
          {project.screenshot ? (
            <div className="hidden w-[clamp(8rem,18vw,11rem)] shrink-0 overflow-hidden rounded-[0.55rem] ring-1 ring-[#07101f]/8 sm:block">
              <img
                src={project.screenshot}
                alt=""
                className="aspect-[16/10] h-full w-full object-cover object-top"
                loading="lazy"
                decoding="async"
                draggable={false}
              />
            </div>
          ) : null}
        </div>

        <p className="mt-3 font-mono text-[0.58rem] uppercase tracking-[0.2em] text-[#0f1730]/36 sm:mt-4">
          Special features:
        </p>
        <p className="mt-1.5 max-w-3xl text-sm leading-relaxed text-[#0f1730]/58 sm:text-[0.9375rem]">
          {project.description}
        </p>

        <div className="mt-5 flex items-end justify-between gap-4 border-t border-[#07101f]/8 pt-4 sm:mt-6">
          <span className="font-mono text-[0.62rem] uppercase tracking-[0.2em] text-[#0f1730]/38">
            {project.statusLabel ?? (project.comingSoon ? "In progress" : "Live project")}
          </span>
          {visitable ? (
            <ProjectVisitLink
              project={project}
              className="inline-flex shrink-0 items-center gap-2 rounded-full border border-[#07101f]/12 bg-white px-4 py-2 font-mono text-[0.62rem] uppercase tracking-[0.22em] text-[#07101f]/72 transition-all duration-300 hover:border-[#07101f]/28 hover:text-[#07101f]"
            />
          ) : (
            <span className="inline-flex shrink-0 items-center gap-2 rounded-full border border-[#07101f]/8 px-4 py-2 font-mono text-[0.62rem] uppercase tracking-[0.22em] text-[#07101f]/32">
              Preview soon
            </span>
          )}
        </div>
      </div>
    </motion.article>
  )
}

type PortfolioProjectCardsProps = {
  projects: PortfolioProject[]
  className?: string
}

export function PortfolioProjectCards({ projects, className }: PortfolioProjectCardsProps) {
  const reduce = useReducedMotion()

  return (
    <div className={cn("relative w-full", className)}>
      <div className="grid grid-cols-1 gap-4 lg:gap-5">
        {projects.map((project, index) => (
          <ProjectCard key={project.id} project={project} index={index} reduce={reduce} />
        ))}
      </div>
    </div>
  )
}

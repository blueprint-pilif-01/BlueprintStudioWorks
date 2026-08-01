import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react"
import { AnimatePresence, motion, useReducedMotion } from "framer-motion"
import { ChevronLeft, ChevronRight } from "lucide-react"
import { useLocation } from "react-router-dom"
import {
  logoLayoutRef,
  subscribeLogoLayout,
} from "@/components/hero/logo-layout-context"
import { useProcessNavigate } from "@/hooks/use-process-navigate"
import {
  readPortfolioCarouselIndex,
  rememberPortfolioCarouselIndex,
  rememberPortfolioReturnTo,
  type PortfolioLocationState,
} from "@/lib/portfolio-navigation"
import {
  PORTFOLIO_CATEGORIES,
  type PortfolioCategoryId,
} from "@/lib/portfolio-projects"
import { preloadPortfolioCategory, startPortfolioWarmup } from "@/lib/portfolio-shots"
import { isMobileViewport } from "@/lib/device"

const ACCENT_CLASS =
  "hero-tagline-accent font-accent font-normal italic leading-[0.92] pb-[0.08em]"

const CATEGORIES = PORTFOLIO_CATEGORIES

type CategoryId = PortfolioCategoryId

type PortfolioScreenshot = {
  src: string
  alt: string
  width: number
  height: number
}

const screenshotSet = (prefix: string, label: string, heights: number[]) =>
  heights.map((height, index): PortfolioScreenshot => ({
    src: `/${prefix}${index + 1}.webp`,
    alt: `${label} ${index + 1}`,
    width: 960,
    height,
  }))

const CATEGORY_SCREENSHOTS: Record<CategoryId, PortfolioScreenshot[]> = {
  simple: screenshotSet("simplesite", "Simple site", [497, 494, 500, 500, 496, 496, 501]),
  complex: screenshotSet("complexsite", "Complex site", [499, 501, 494, 497, 497, 496]),
  webapps: screenshotSet("webapp", "Web app", [540, 502, 496, 500, 452]),
}

/** Scrolling title angle — clockwise from horizontal (bottom-left → top-right read). */
const PORTFOLIO_TEXT_DEG = -35

/** Shared entrance easing — calm, decelerating settle. */
const ENTRANCE_EASE = [0.16, 1, 0.3, 1] as const

/** Keep in sync with `.portfolio-screenshot-marquee-track` duration in index.css */
const SCREENSHOT_MARQUEE_SECONDS = 22

function smoothstep(edge0: number, edge1: number, x: number) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)))
  return t * t * (3 - 2 * t)
}

function wrapIndex(index: number, length: number) {
  return ((index % length) + length) % length
}

const MARQUEE_REPEATS = 7

function MarqueeDot() {
  return (
    <span
      aria-hidden
      className="ml-[0.06em] inline-block shrink-0 translate-y-[0.08em] rounded-full bg-white"
      style={{
        width: "0.15em",
        height: "0.15em",
      }}
    />
  )
}

function ScrollingCategoryTitle({
  lead,
  accent,
  reducedMotion,
}: {
  lead: string
  accent: string
  reducedMotion: boolean
}) {
  const label = `${lead} ${accent}`

  if (reducedMotion) {
    return (
      <h1 className="whitespace-nowrap text-center font-display text-[clamp(3.25rem,15vw,9.5rem)] font-normal leading-[0.9] tracking-[-0.04em]">
        {lead}{" "}
        <span className={ACCENT_CLASS}>{accent}</span>
      </h1>
    )
  }

  const segment = (
    <>
      {Array.from({ length: MARQUEE_REPEATS }, (_, repeatIndex) => (
        <span
          key={repeatIndex}
          className="inline-flex shrink-0 items-baseline whitespace-nowrap pr-[0.22em]"
        >
          <span>{lead}</span>
          <span className="inline-flex items-baseline pl-[0.12em]">
            <span className={ACCENT_CLASS}>{accent}</span>
            <MarqueeDot />
          </span>
        </span>
      ))}
    </>
  )

  return (
    <h1
      className="relative w-full select-none font-display text-[clamp(3.25rem,15vw,9.5rem)] font-normal leading-[0.92] tracking-[-0.04em]"
      aria-label={label}
    >
      <div className="relative w-full overflow-hidden">
        <div
          className={`flex w-max ${reducedMotion ? "" : "portfolio-title-marquee-track"}`}
          aria-hidden
        >
          <span className="inline-flex shrink-0">{segment}</span>
          <span className="inline-flex shrink-0">{segment}</span>
        </div>
      </div>
    </h1>
  )
}

function ScrollingDivePrompt({ reducedMotion }: { reducedMotion: boolean }) {
  const text = "Click here to dive into the projects"

  if (reducedMotion) {
    return (
      <p className="mt-3 text-center font-mono text-[clamp(0.68rem,2.2vw,1.1rem)] uppercase tracking-[0.28em] opacity-50">
        {text}
      </p>
    )
  }

  const segment = (
    <>
      {Array.from({ length: 9 }, (_, index) => (
        <span key={index} className="inline-flex shrink-0 items-center whitespace-nowrap pr-[1.8em]">
          <span>{text}</span>
          <span aria-hidden className="ml-[1.8em] opacity-40">
            /
          </span>
        </span>
      ))}
    </>
  )

  return (
    <div
      className="mt-3 w-full overflow-hidden font-mono text-[clamp(0.68rem,2.2vw,1.1rem)] uppercase tracking-[0.28em] opacity-50"
      aria-hidden
    >
      <div className="flex w-max portfolio-title-marquee-track">
        <span className="inline-flex shrink-0">{segment}</span>
        <span className="inline-flex shrink-0">{segment}</span>
      </div>
    </div>
  )
}

function ScrollingScreenshotMarquee({
  images,
  direction,
  reducedMotion,
  phaseOffset = 0,
  size = "md",
  opacity = 0.42,
  compact = false,
}: {
  images: PortfolioScreenshot[]
  direction: "forward" | "reverse"
  reducedMotion: boolean
  phaseOffset?: number
  size?: "xs" | "sm" | "md"
  opacity?: number
  /** Mobile — fewer DOM nodes, lazy image decode. */
  compact?: boolean
}) {
  const trackClass =
    direction === "forward"
      ? "portfolio-screenshot-marquee-track"
      : "portfolio-screenshot-marquee-track-reverse"

  const imageHeight =
    size === "xs"
      ? "h-[clamp(5rem,12vh,9rem)]"
      : size === "sm"
        ? "h-[clamp(6rem,14vh,10.5rem)]"
        : "h-[clamp(7.5rem,17vh,12.5rem)]"

  const shot = (item: PortfolioScreenshot, key: string) => (
    <figure
      key={key}
      className="inline-flex shrink-0 [transform:translateZ(0)]"
      style={{ opacity }}
    >
      <img
        src={item.src}
        alt={item.alt}
        width={item.width}
        height={item.height}
        className={`${imageHeight} w-auto max-w-none rounded-[0.65rem] object-cover object-top shadow-[0_16px_44px_-16px_rgba(7,16,31,0.16)] ring-1 ring-[#07101f]/8 [transform:translateZ(0)]`}
        loading={compact ? "lazy" : "eager"}
        decoding="async"
        draggable={false}
      />
    </figure>
  )

  if (reducedMotion) {
    return (
      <div className="flex w-full justify-center gap-4 overflow-x-auto px-6 pb-2">
        {images.map((item, itemIndex) => shot(item, `${item.src}-${itemIndex}`))}
      </div>
    )
  }

  const segment = (
    <span className="inline-flex shrink-0 items-center gap-[clamp(0.85rem,2.1vw,1.65rem)] pr-[clamp(0.85rem,2.1vw,1.65rem)]">
      {images.map((item, itemIndex) => shot(item, `${item.src}-${itemIndex}`))}
    </span>
  )

  const marqueeCopies = compact ? 2 : 3

  return (
    <div className="relative w-full overflow-hidden" aria-hidden>
      <div
        className={`flex w-max ${trackClass}`}
        style={
          phaseOffset
            ? ({
                animationDelay: `${-phaseOffset * SCREENSHOT_MARQUEE_SECONDS}s`,
              } satisfies CSSProperties)
            : undefined
        }
      >
        {Array.from({ length: marqueeCopies }, (_, copyIndex) => (
          <span key={copyIndex}>{segment}</span>
        ))}
      </div>
    </div>
  )
}

function rotateImages(
  images: PortfolioScreenshot[],
  offset: number
) {
  if (offset === 0) return images
  const count = images.length
  return images.map((_, index) => images[(index + offset) % count]!)
}

function PortfolioScreenshotBands({
  categoryId,
  scroll,
  reducedMotion,
}: {
  categoryId: CategoryId
  scroll: "forward" | "reverse"
  reducedMotion: boolean
}) {
  const images = CATEGORY_SCREENSHOTS[categoryId]
  const oppositeScroll = scroll === "forward" ? "reverse" : "forward"
  const compact = isMobileViewport()

  type BandConfig = {
    key: string
    direction: "forward" | "reverse"
    imageOffset: number
    size?: "xs" | "sm" | "md"
    opacity?: number
  }

  const aboveBands: BandConfig[] = compact
    ? [
        {
          key: "outer-top",
          direction: oppositeScroll,
          imageOffset: 3,
          opacity: 0.36,
        },
        {
          key: "inner-top",
          direction: scroll,
          imageOffset: 0,
        },
      ]
    : [
        {
          key: "ultimate-top",
          direction: scroll,
          imageOffset: 6,
          size: "xs",
          opacity: 0.24,
        },
        {
          key: "extra-outer-top",
          direction: oppositeScroll,
          imageOffset: 4,
          size: "sm",
          opacity: 0.3,
        },
        {
          key: "outer-top",
          direction: oppositeScroll,
          imageOffset: 3,
          opacity: 0.36,
        },
        {
          key: "inner-top",
          direction: scroll,
          imageOffset: 0,
        },
      ]

  const belowBands: BandConfig[] = compact
    ? [
        {
          key: "inner-bottom",
          direction: scroll,
          imageOffset: 1,
        },
        {
          key: "outer-bottom",
          direction: oppositeScroll,
          imageOffset: 2,
          opacity: 0.36,
        },
      ]
    : [
        {
          key: "inner-bottom",
          direction: scroll,
          imageOffset: 1,
        },
        {
          key: "outer-bottom",
          direction: oppositeScroll,
          imageOffset: 2,
          opacity: 0.36,
        },
        {
          key: "extra-outer-bottom",
          direction: oppositeScroll,
          imageOffset: 5,
          size: "sm",
          opacity: 0.3,
        },
        {
          key: "ultimate-bottom",
          direction: scroll,
          imageOffset: 2,
          size: "xs",
          opacity: 0.24,
        },
      ]

  const renderBand = (band: BandConfig, bandIndex: number) => (
    <div key={band.key}>
      <ScrollingScreenshotMarquee
        images={rotateImages(images, band.imageOffset)}
        direction={band.direction}
        reducedMotion={reducedMotion}
        phaseOffset={bandIndex * 0.13}
        size={band.size}
        opacity={band.opacity}
        compact={compact}
      />
    </div>
  )

  return (
    <div
      className={
        compact
          ? "flex w-[min(220vmax,3800px)] max-w-none flex-col gap-[min(2.75vh,1.65rem)]"
          : "flex w-[min(210vmax,3800px)] max-w-none flex-col gap-[min(4.25vh,2.6rem)]"
      }
      style={{
        transform: `rotate(${PORTFOLIO_TEXT_DEG}deg) scale(${compact ? 1.12 : 1.2})`,
        transformOrigin: "center center",
      }}
    >
      {aboveBands.map((band, bandIndex) => renderBand(band, bandIndex))}

      <div
        aria-hidden
        className={
          compact ? "h-[min(8vh,5rem)] shrink-0" : "h-[min(10vh,6.5rem)] shrink-0"
        }
      />

      {belowBands.map((band, bandIndex) =>
        renderBand(band, bandIndex + aboveBands.length)
      )}
    </div>
  )
}

/** Duration of a next/previous category switch. */
const SWITCH_SECONDS = 0.62

/**
 * Direction-aware category swap. The title sits inside the rotated container, so
 * its x-axis runs along the diagonal — a horizontal slide reads as the words
 * gliding off along their own baseline. dir 0 (first reveal) is a pure fade so it
 * blends with the page's morph entrance.
 */
const titleSwapVariants = {
  enter: (dir: number) => ({ opacity: 0, x: dir * 340, scale: 0.94 }),
  center: { opacity: 1, x: 0, scale: 1 },
  exit: (dir: number) => ({ opacity: 0, x: dir * -340, scale: 0.94 }),
}

/** The screenshot bands cross-dissolve with a push + zoom in the swipe direction. */
const bandsSwapVariants = {
  enter: (dir: number) => ({ opacity: 0, scale: 0.9, x: dir * 120 }),
  center: { opacity: 1, scale: 1, x: 0 },
  exit: (dir: number) => ({ opacity: 0, scale: 1.07, x: dir * -120 }),
}

function PortfolioSideGradients() {
  return (
    <>
      <div
        aria-hidden
        className="pointer-events-none absolute inset-y-0 right-0 z-[31] w-[min(70vw,36rem)] bg-[linear-gradient(to_left,rgba(255,255,255,0.97)_0%,rgba(255,255,255,0.82)_14%,rgba(255,255,255,0.48)_34%,rgba(255,255,255,0.16)_54%,transparent_80%)]"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-y-0 left-0 z-[31] w-[min(70vw,36rem)] bg-[linear-gradient(to_right,rgba(255,255,255,0.97)_0%,rgba(255,255,255,0.82)_14%,rgba(255,255,255,0.48)_34%,rgba(255,255,255,0.16)_54%,transparent_80%)]"
      />
    </>
  )
}

function SideNavButton({
  side,
  label,
  onClick,
}: {
  side: "left" | "right"
  label: string
  onClick: () => void
}) {
  const isLeft = side === "left"

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={isLeft ? `Previous: ${label}` : `Next: ${label}`}
      className={`group absolute z-[32] flex flex-col ${
        isLeft
          ? "bottom-[max(1.5rem,env(safe-area-inset-bottom))] left-[max(1rem,env(safe-area-inset-left))] items-start text-left"
          : "right-[max(1rem,env(safe-area-inset-right))] top-[max(5.5rem,calc(env(safe-area-inset-top)+4rem))] items-end text-right"
      } max-w-[min(34vw,15rem)] gap-3 transition-opacity hover:opacity-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cyan-500/70`}
    >
      {/* Edgeless white halo (no panel, no blur) so the label lifts off the busy
          marquee + the big diagonal title crossing behind it. */}
      <span
        aria-hidden
        className="pointer-events-none absolute -inset-x-12 -inset-y-10"
        style={{
          background: `radial-gradient(60% 60% at ${isLeft ? "24%" : "76%"} 50%, rgba(255,255,255,0.94) 0%, rgba(255,255,255,0.7) 38%, rgba(255,255,255,0) 72%)`,
        }}
      />
      <div
        className={`relative z-[1] flex flex-col gap-3 ${isLeft ? "items-start" : "items-end"}`}
      >
        {isLeft ? (
          <ChevronLeft className="h-8 w-8 text-[#0f1730]/35 transition-colors group-hover:text-[#0f1730]/75 sm:h-10 sm:w-10" strokeWidth={1.5} />
        ) : (
          <ChevronRight className="h-8 w-8 text-[#0f1730]/35 transition-colors group-hover:text-[#0f1730]/75 sm:h-10 sm:w-10" strokeWidth={1.5} />
        )}
        <span className="font-mono text-[0.62rem] uppercase tracking-[0.32em] text-[#0f1730]/38">
          {isLeft ? "Previous" : "Next"}
        </span>
        <span className="max-w-[10ch] font-display text-[clamp(1.35rem,3.2vw,2.4rem)] leading-[0.95] tracking-[-0.03em] text-[#0f1730]/72 transition-colors group-hover:text-[#07101f]">
          {label}
        </span>
      </div>
    </button>
  )
}

export function PortfolioPage() {
  const rootRef = useRef<HTMLDivElement>(null)
  const pointerStartRef = useRef<{ x: number; y: number } | null>(null)
  const location = useLocation()
  const processNavigate = useProcessNavigate()
  const [index, setIndex] = useState(() => {
    const state = location.state as PortfolioLocationState | null
    if (typeof state?.categoryIndex === "number") {
      return wrapIndex(state.categoryIndex, CATEGORIES.length)
    }
    const stored = readPortfolioCarouselIndex()
    if (stored != null) {
      return wrapIndex(stored, CATEGORIES.length)
    }
    return 0
  })
  // The whole entrance waits until the blueprint letters have docked into the
  // navbar (morph settled). `revealed` brings the title in first; `showBands`
  // follows a beat later and also defers mounting the heavy 168-image marquee —
  // mounting it during the morph's 60fps re-renders is what froze the transition.
  // (Compare /process, which reveals late and mounts almost nothing up front.)
  const [revealed, setRevealed] = useState(false)
  const [showBands, setShowBands] = useState(false)
  // +1 = moving to a later category (Next), -1 = earlier (Previous), 0 = first reveal.
  const [direction, setDirection] = useState(0)
  const indexRef = useRef(index)

  useEffect(() => {
    indexRef.current = index
  }, [index])
  const reduce = useReducedMotion()

  const navTo = useCallback((target: number, dir: number) => {
    indexRef.current = target
    rememberPortfolioCarouselIndex(target)
    setDirection(dir)
    setIndex(target)
  }, [])

  const go = useCallback(
    (delta: -1 | 1) => {
      navTo(wrapIndex(indexRef.current + delta, CATEGORIES.length), delta)
    },
    [navTo]
  )

  const handlePointerDown = useCallback((event: React.PointerEvent<HTMLDivElement>) => {
    pointerStartRef.current = { x: event.clientX, y: event.clientY }
  }, [])

  const handlePointerUp = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      const start = pointerStartRef.current
      pointerStartRef.current = null
      if (!start) return

      const dx = event.clientX - start.x
      const dy = event.clientY - start.y
      if (Math.abs(dx) < 48 || Math.abs(dx) < Math.abs(dy) * 1.2) return

      go(dx < 0 ? 1 : -1)
    },
    [go]
  )

  const jumpTo = useCallback(
    (target: number) => {
      if (target === indexRef.current) return
      navTo(target, Math.sign(target - indexRef.current))
    },
    [navTo]
  )

  useEffect(() => {
    startPortfolioWarmup()
    preloadPortfolioCategory(CATEGORIES[index].id)
  }, [index])

  // Begin the entrance once the logo morph has settled (letters docked) — or right
  // away on a direct load / reduced motion, deferred one frame so the first paint
  // stays light. Title reveals first, the screenshots a beat later. A failsafe
  // guarantees both appear even if the morph state never reports settled.
  useEffect(() => {
    let cancelled = false
    let raf = 0
    let bandsTimer = 0
    let triggered = false
    const reveal = () => {
      if (cancelled || triggered) return
      triggered = true
      setRevealed(true)
      bandsTimer = window.setTimeout(() => {
        if (!cancelled) setShowBands(true)
      }, 300)
    }
    const settled = () => {
      const { morphT, morphDirection } = logoLayoutRef.current
      return morphDirection === "idle" || morphT >= 0.98
    }
    raf = requestAnimationFrame(() => {
      if (settled()) reveal()
    })
    const unsubscribe = subscribeLogoLayout(() => {
      if (settled()) reveal()
    })
    const failsafe = window.setTimeout(reveal, 1500)
    return () => {
      cancelled = true
      cancelAnimationFrame(raf)
      window.clearTimeout(failsafe)
      window.clearTimeout(bandsTimer)
      unsubscribe()
    }
  }, [])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "ArrowLeft") go(-1)
      if (event.key === "ArrowRight") go(1)
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [go])

  useLayoutEffect(() => {
    let raf = 0

    const apply = () => {
      const el = rootRef.current
      if (!el) return
      const { morphT, morphDirection } = logoLayoutRef.current
      if (morphDirection === "to-hero") {
        el.style.opacity = String(Math.min(1, morphT * 1.08 + 0.02))
        el.style.transform = ""
      } else if (morphDirection === "to-process") {
        // Reveal the page late — only as the letters finish docking — so the
        // blueprint morph plays in full before the portfolio takes the screen.
        const revealT = smoothstep(0.86, 1, morphT)
        el.style.opacity = String(Math.min(1, revealT))
        el.style.transform = revealT >= 0.99 ? "" : `translateY(${(1 - revealT) * 8}px)`
      } else {
        el.style.opacity = "1"
        el.style.transform = ""
      }
    }

    const schedule = () => {
      if (raf === 0) {
        raf = requestAnimationFrame(() => {
          raf = 0
          apply()
        })
      }
    }

    apply()
    const unsubscribe = subscribeLogoLayout(schedule)
    return () => {
      unsubscribe()
      cancelAnimationFrame(raf)
    }
  }, [])

  const prev = CATEGORIES[wrapIndex(index - 1, CATEGORIES.length)]
  const next = CATEGORIES[wrapIndex(index + 1, CATEGORIES.length)]
  const current = CATEGORIES[index]

  return (
    <div
      ref={rootRef}
      className="fixed inset-0 z-[20] h-[100dvh] overflow-hidden bg-white text-[#07101f]"
      data-page-transition-root
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUp}
    >
      <div className="pointer-events-none absolute inset-0 z-[28]" aria-hidden>
        <div className="ambient-dots-field opacity-[0.28]" />
      </div>
      <PortfolioSideGradients />
      <SideNavButton side="left" label={`${prev.lead} ${prev.accent}`} onClick={() => go(-1)} />
      <SideNavButton side="right" label={`${next.lead} ${next.accent}`} onClick={() => go(1)} />

      <div className="pointer-events-none absolute inset-0 z-[29] overflow-hidden">
        <AnimatePresence custom={direction}>
          {showBands ? (
            <motion.div
              key={current.id}
              className="absolute inset-0 flex items-center justify-center"
              custom={direction}
              variants={bandsSwapVariants}
              initial={reduce ? false : "enter"}
              animate="center"
              exit={reduce ? { opacity: 0 } : "exit"}
              transition={{ duration: reduce ? 0 : SWITCH_SECONDS, ease: ENTRANCE_EASE }}
            >
              <PortfolioScreenshotBands
                categoryId={current.id}
                scroll={current.scroll}
                reducedMotion={!!reduce}
              />
            </motion.div>
          ) : null}
        </AnimatePresence>
      </div>

      <div
        className="portfolio-adaptive-ink pointer-events-none absolute inset-0 z-[43] overflow-hidden"
        aria-live="polite"
      >
        <motion.div
          className="absolute inset-0 flex items-center justify-center"
          initial={reduce ? false : { opacity: 0, y: 44 }}
          animate={
            revealed
              ? { opacity: 1, y: 0 }
              : reduce
                ? { opacity: 0 }
                : { opacity: 0, y: 44 }
          }
          transition={{ duration: reduce ? 0 : 0.8, ease: ENTRANCE_EASE }}
        >
          <div
            className="w-[185vmax] max-w-none"
            style={{
              transform: `rotate(${PORTFOLIO_TEXT_DEG}deg)`,
              transformOrigin: "center center",
            }}
          >
            <AnimatePresence mode="popLayout" custom={direction} initial={false}>
              <motion.div
                key={current.id}
                custom={direction}
                variants={titleSwapVariants}
                initial={reduce ? false : "enter"}
                animate="center"
                exit={reduce ? { opacity: 0 } : "exit"}
                transition={{
                  duration: reduce ? 0 : SWITCH_SECONDS,
                  ease: ENTRANCE_EASE,
                }}
              >
                <button
                  type="button"
                  data-cursor="portfolio"
                  aria-label={`View ${current.lead} ${current.accent} projects`}
                  onClick={() => {
                    rememberPortfolioCarouselIndex(indexRef.current)
                    const path = `/portfolio/${current.id}`
                    rememberPortfolioReturnTo(path)
                    processNavigate(path, [0.5, 0.5], {
                      state: { categoryIndex: indexRef.current },
                    })
                  }}
                  className="pointer-events-auto block w-full text-left transition-opacity hover:opacity-90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-8 focus-visible:outline-cyan-500/70"
                >
                  <ScrollingCategoryTitle
                    lead={current.lead}
                    accent={current.accent}
                    reducedMotion={!!reduce}
                  />
                  <ScrollingDivePrompt reducedMotion={!!reduce} />
                </button>
              </motion.div>
            </AnimatePresence>
          </div>
        </motion.div>
      </div>

      <div className="pointer-events-auto absolute bottom-[max(1.25rem,env(safe-area-inset-bottom))] left-1/2 z-[33] flex -translate-x-1/2 gap-2.5">
        {CATEGORIES.map((category, categoryIndex) => (
          <button
            key={category.id}
            type="button"
            aria-label={`${category.lead} ${category.accent}`}
            aria-current={categoryIndex === index ? "true" : undefined}
            onClick={() => jumpTo(categoryIndex)}
            className={`rounded-full transition-all duration-300 ${
              categoryIndex === index
                ? "h-4 w-4 bg-black"
                : "h-3 w-3 bg-black/25 hover:bg-black/50"
            }`}
          />
        ))}
      </div>
    </div>
  )
}

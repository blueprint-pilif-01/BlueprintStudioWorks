import { useEffect, useLayoutEffect, useMemo, useRef, type CSSProperties, type PointerEvent, type ReactNode } from "react"
import { Link } from "react-router-dom"
import { cn } from "@/lib/utils"
import {
  logoLayoutRef,
  subscribeLogoLayout,
} from "@/components/hero/logo-layout-context"
import {
  DISCOVERY_PARAGRAPHS,
  DISCOVERY_OUTCOME,
  BLUEPRINT_PARAGRAPHS,
  BLUEPRINT_OUTCOME,
  getProcessStoryState,
  type ProcessStageState,
} from "@/components/process/process-story-state"
import { BlueprintBulb } from "@/components/process/blueprint-bulb-cycle"
import { IdeasBlock } from "@/components/process/ideas-block"
import { PortraitSpark } from "@/components/process/portrait-spark"
import { ProcessStageVisual } from "@/components/process/process-stage-visual"
import { ProcessLetterTypewriter } from "@/components/process/process-letter-typewriter"
import { RefinementBraid } from "@/components/process/refinement-braid"
import { RotaryPhone } from "@/components/process/rotary-phone"
import { FloatingLayer } from "@/components/process/floating-layer"
import { ProcessStoryProgress } from "@/components/process/process-story-progress"
import { isLowEndDevice } from "@/lib/device"
import { getLenis } from "@/hooks/use-smooth-scroll"
import { useProcessStoryScroll } from "@/hooks/use-process-story-wheel"
import { motion, useMotionValue, useReducedMotion, useSpring } from "framer-motion"

function smoothstep(edge0: number, edge1: number, x: number) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)))
  return t * t * (3 - 2 * t)
}

/** Lite GPUs pay a steep price for stacked full-screen blur() — skip it there. */
const BLUR_DISABLED = typeof window !== "undefined" && isLowEndDevice()

function cappedBlur(value: number, max = 4) {
  if (BLUR_DISABLED) return "none"
  const amount = Math.min(max, Math.max(0, value))
  return amount < 0.08 ? "none" : `blur(${amount.toFixed(2)}px)`
}

const CHAPTER_ACCENT_CLASS =
  "hero-tagline-accent font-accent font-normal italic leading-[1.1] pb-[0.08em]"

const STORY_FROST_PANEL_CLASS =
  "relative overflow-hidden rounded-2xl"

const STORY_LAYOUT_GRID =
  "mx-auto grid h-full w-full max-w-[92rem] grid-cols-1 content-center gap-5 px-5 pt-[max(6.5rem,calc(env(safe-area-inset-top)+4.5rem))] pb-[max(5.25rem,calc(env(safe-area-inset-bottom)+4.25rem))] sm:gap-7 sm:px-7 md:grid-cols-[minmax(17rem,0.9fr)_minmax(21rem,1.1fr)] md:items-center md:gap-[clamp(2.5rem,6vw,7rem)] md:px-[clamp(4.5rem,7vw,8rem)] md:pt-[max(5.5rem,10vh)] md:pb-[max(4rem,8vh)] lg:pl-[clamp(5rem,8vw,9rem)] lg:pr-[clamp(10.5rem,14vw,13rem)]"

const STORY_HERO_TITLE =
  "w-full text-balance font-display text-[clamp(2.65rem,12.5vw,9.5rem)] font-normal leading-[0.88] tracking-[-0.045em] sm:text-[clamp(3.25rem,15vw,9.5rem)]"

const STORY_EDITORIAL_TITLE =
  "max-w-[13ch] text-balance text-left font-display text-[clamp(2rem,8.7vw,4.8rem)] font-normal leading-[0.92] tracking-[-0.04em] sm:text-[clamp(2.25rem,5.4vw,4.8rem)]"

const STORY_VISUAL_WRAP =
  "flex min-w-0 w-full items-center justify-center max-md:mx-auto max-md:max-w-[min(86vw,34vh)] max-md:py-1"

function storyFrostSurfaceStyle(frostMix: number): CSSProperties {
  const mix = Math.max(0, Math.min(1, frostMix))
  return {
    backgroundColor: `rgba(255, 255, 255, ${mix * 0.78})`,
    border: `1px solid rgba(255, 255, 255, ${mix * 0.45})`,
    boxShadow: `0 12px 40px rgba(15, 23, 42, ${mix * 0.08})`,
  }
}

function StoryFrostPanel({
  frostMix,
  className,
  children,
}: {
  frostMix: number
  className?: string
  children: ReactNode
}) {
  return (
    <div className={cn(STORY_FROST_PANEL_CLASS, className)}>
      <div
        className="pointer-events-none absolute inset-0 rounded-2xl"
        style={storyFrostSurfaceStyle(frostMix)}
        aria-hidden
      />
      <div className="relative z-10">{children}</div>
    </div>
  )
}

function useProcessStoryLock() {
  useEffect(() => {
    const root = document.documentElement
    root.classList.add("is-process-story")

    const lenis = getLenis()
    lenis?.stop()

    return () => {
      root.classList.remove("is-process-story")
      lenis?.start()
    }
  }, [])
}

function PortraitPlate({ active, reducedMotion }: { active: boolean; reducedMotion: boolean }) {
  const tiltX = useMotionValue(0)
  const tiltY = useMotionValue(0)
  const rotateX = useSpring(tiltX, { stiffness: 130, damping: 20, mass: 0.72 })
  const rotateY = useSpring(tiltY, { stiffness: 130, damping: 20, mass: 0.72 })

  const handlePointerMove = (event: PointerEvent<HTMLElement>) => {
    if (reducedMotion) return
    const bounds = event.currentTarget.getBoundingClientRect()
    const x = (event.clientX - bounds.left) / bounds.width - 0.5
    const y = (event.clientY - bounds.top) / bounds.height - 0.5
    tiltX.set(y * -9)
    tiltY.set(x * 11)
  }

  const resetTilt = () => {
    tiltX.set(0)
    tiltY.set(0)
  }

  return (
    <motion.figure
      className="relative w-full"
      style={{ perspective: 1200 }}
    >
      <motion.div
        className="relative w-full transform-gpu"
        style={{ rotateX, rotateY, transformStyle: "preserve-3d" }}
        onPointerMove={handlePointerMove}
        onPointerLeave={resetTilt}
      >
        <div
          className="pointer-events-none absolute inset-[7%] hidden rounded-xl bg-cyan-300/20 md:block"
          style={{ transform: "translate3d(12px, 18px, -34px)" }}
          aria-hidden
        />
        <div
          className="pointer-events-none absolute inset-[4%] hidden rounded-xl bg-violet-300/15 md:block"
          style={{ transform: "translate3d(-10px, 9px, -18px)" }}
          aria-hidden
        />

        <div className="relative aspect-[4/5] w-full" style={{ transformStyle: "preserve-3d" }}>
          <div
            className="pointer-events-none absolute inset-0 z-30 hidden md:block"
            style={{ transform: "translateZ(48px)" }}
            aria-hidden
          >
            {active ? <PortraitSpark /> : null}
          </div>

          <div
            className="nav-glass-surface absolute inset-0 isolate overflow-hidden rounded-xl p-1.5 backdrop-blur-[3px] sm:rounded-2xl sm:p-3"
            style={{
              transform: "translateZ(22px)",
            }}
          >
            <span
              className="pointer-events-none absolute inset-x-0 top-0 z-20 h-[42%] rounded-t-xl bg-[linear-gradient(180deg,rgba(255,255,255,0.72)_0%,rgba(255,255,255,0)_100%)] sm:rounded-t-2xl"
              aria-hidden
            />
            <span
              className="pointer-events-none absolute inset-0 z-20 bg-gradient-to-br from-[#00d0ff]/10 via-transparent to-[#7a5cff]/12"
              aria-hidden
            />

            <div className="relative z-10 h-full w-full overflow-hidden rounded-lg ring-1 ring-white/25 sm:rounded-xl">
              <img
                src="/pozapilif.png"
                alt="Filip, founder of Blueprint Studio Works"
                loading="eager"
                decoding="async"
                fetchPriority="high"
                className="h-full w-full object-cover object-[center_14%]"
              />
              <div
                className="pointer-events-none absolute inset-0"
                style={{
                  background:
                    "linear-gradient(180deg, rgba(255,255,255,0.08), transparent 30%, rgba(8,22,48,0.28) 100%)",
                }}
              />
            </div>
          </div>
        </div>

        <figcaption
          className="mt-1.5 hidden font-mono text-[0.5rem] uppercase tracking-[0.18em] text-white/45 md:flex md:justify-between md:text-[0.58rem] md:tracking-[0.22em]"
          style={{ transform: "translateZ(28px)" }}
        >
          <span>Fig. 01</span>
          <span className="hidden sm:inline">Founder</span>
        </figcaption>
      </motion.div>
    </motion.figure>
  )
}

function ProcessStageTitleScreen({
  state,
  reducedMotion,
}: {
  state: ProcessStageState
  reducedMotion: boolean
}) {
  if (state.titleOpacity <= 0.002) return null

  const accent = state.stage.title.replace(/^The\s+/, "")
  const lightMode = state.stage.theme !== "dark"

  return (
    <motion.div
      className="pointer-events-none absolute inset-0 z-[31] flex items-center justify-center px-4 sm:px-6 lg:pl-[clamp(5rem,8vw,9rem)] lg:pr-[clamp(10.5rem,14vw,13rem)]"
      style={{
        opacity: state.titleOpacity,
      }}
      aria-hidden={state.titleOpacity < 0.05}
    >
      <FloatingLayer
        reducedMotion={reducedMotion}
        depth={1.2}
        phase={Number(state.stage.number) * 0.7}
        className="w-full max-w-[96vw]"
      >
        <motion.div
          className="text-center"
          style={{
            scale: state.titleScale,
            y: state.titleY,
            filter: reducedMotion ? "none" : cappedBlur(state.titleBlur, 4),
          }}
        >
          <p
            className={cn(
              "mb-4 font-mono text-[0.58rem] uppercase tracking-[0.3em] sm:mb-6 sm:text-[0.68rem] sm:tracking-[0.38em]",
              lightMode ? "text-[#285a88]/70" : "text-white/48"
            )}
          >
            {state.stage.label} · {state.stage.kicker}
          </p>
          <h2
            className={cn(
              STORY_HERO_TITLE,
              lightMode ? "text-[#07101f]" : "text-white"
            )}
          >
            The <span className={CHAPTER_ACCENT_CLASS}>{accent}</span>
          </h2>
        </motion.div>
      </FloatingLayer>
    </motion.div>
  )
}

function ProcessStageAtmosphere({
  stages,
  backplateOpacity,
  lightBackplateOpacity,
}: {
  stages: ProcessStageState[]
  backplateOpacity: number
  lightBackplateOpacity: number
}) {
  return (
    <div className="pointer-events-none absolute inset-0 z-[29]" aria-hidden>
      <motion.div
        className="absolute inset-0 bg-[#050816]"
        style={{ opacity: backplateOpacity }}
      >
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_24%_22%,rgba(157,241,255,0.13),transparent_32%),radial-gradient(circle_at_78%_70%,rgba(200,180,248,0.12),transparent_36%)]" />
      </motion.div>

      <motion.div
        className="absolute inset-0 bg-[#f4f7fb]"
        style={{ opacity: lightBackplateOpacity }}
      >
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_18%_18%,rgba(92,194,226,0.1),transparent_32%),radial-gradient(circle_at_82%_78%,rgba(117,105,181,0.08),transparent_38%)]" />
      </motion.div>

      {stages.filter((state) => state.atmosphereOpacity > 0.002).map((state) => {
        if (state.stage.theme === "light") {
          return (
            <motion.div
              key={state.stage.number}
              className="absolute inset-0 bg-[#f7f9fc]"
              style={{ opacity: state.atmosphereOpacity }}
            >
              <div className="absolute inset-0 bg-[radial-gradient(circle_at_18%_20%,rgba(78,183,214,0.12),transparent_32%),radial-gradient(circle_at_80%_76%,rgba(105,89,171,0.09),transparent_40%)]" />
            </motion.div>
          )
        }

        if (state.stage.theme === "color") {
          return (
            <motion.div
              key={state.stage.number}
              className="absolute inset-0 bg-[#e9eef6]"
              style={{ opacity: state.atmosphereOpacity }}
            >
              <div className="absolute inset-0 bg-[radial-gradient(circle_at_24%_20%,rgba(55,101,177,0.14),transparent_34%),radial-gradient(circle_at_76%_74%,rgba(111,90,166,0.12),transparent_40%)]" />
            </motion.div>
          )
        }

        if (state.stage.theme === "launch") {
          return (
            <motion.div
              key={state.stage.number}
              className="absolute inset-0 bg-[#eef3f8]"
              style={{ opacity: state.atmosphereOpacity }}
            >
              <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_82%,rgba(230,151,56,0.12),transparent_30%),radial-gradient(circle_at_24%_18%,rgba(54,156,190,0.1),transparent_34%)]" />
            </motion.div>
          )
        }

        return (
          <motion.div
            key={state.stage.number}
            className="absolute inset-0 bg-[#050816]"
            style={{ opacity: state.atmosphereOpacity }}
          >
            <div className="absolute inset-0 bg-[radial-gradient(circle_at_22%_24%,rgba(157,241,255,0.18),transparent_30%),radial-gradient(circle_at_78%_70%,rgba(200,180,248,0.16),transparent_34%)]" />
          </motion.div>
        )
      })}
    </div>
  )
}

function ProcessStageContentScreen({
  state,
  reducedMotion,
}: {
  state: ProcessStageState
  reducedMotion: boolean
}) {
  if (state.contentOpacity <= 0.002) return null

  const accent = state.stage.title.replace(/^The\s+/, "")
  const lightMode = state.stage.theme !== "dark"
  const usesFrostPanel = state.stage.theme === "color" || state.stage.theme === "launch"
  const titleClass = lightMode ? "text-[#07101f]" : "text-white"
  const bodyClass = usesFrostPanel
    ? "text-[#243044]"
    : lightMode
      ? "text-[#344054]"
      : "text-white/80"

  const stageTextInner = (
    <>
      <FloatingLayer
        reducedMotion={reducedMotion}
        depth={1.05}
        phase={Number(state.stage.number) * 0.9}
      >
        <motion.div
          style={{
            opacity: state.headingOpacity,
            y: state.headingY,
            scale: state.headingScale,
          }}
        >
          <p
            className={cn(
              "mb-2.5 flex items-center gap-2 font-mono text-[0.54rem] uppercase tracking-[0.2em] sm:mb-4 sm:text-[0.62rem] sm:tracking-[0.24em]",
              lightMode ? "text-[#2f6297]" : "text-cyan-200/62"
            )}
          >
            <span
              className={cn(
                "h-px w-5",
                lightMode ? "bg-[#2f6297]/45" : "bg-cyan-200/38"
              )}
            />
            {state.stage.kicker}
          </p>
          <h2 className={cn(STORY_EDITORIAL_TITLE, titleClass)}>
            The <span className={CHAPTER_ACCENT_CLASS}>{accent}</span>
          </h2>
        </motion.div>
      </FloatingLayer>

      <FloatingLayer
        reducedMotion={reducedMotion}
        depth={0.72}
        phase={Number(state.stage.number) * 1.13}
      >
        <motion.div
          className={`process-editorial-copy mt-3 max-w-[47ch] text-left font-accent text-[clamp(0.76rem,3.25vw,1.02rem)] leading-[1.62] sm:mt-4 sm:leading-[1.72] md:mt-6 md:leading-[1.78] ${bodyClass}`}
          style={{
            opacity: state.bodyOpacity,
            y: state.bodyY,
            filter: usesFrostPanel || reducedMotion ? "none" : cappedBlur(state.bodyBlur, 3),
          }}
        >
          {state.stage.paragraphs.map((paragraph, index) => (
            <p
              key={paragraph.slice(0, 24)}
              className={index > 0 ? "mt-2.5 text-pretty sm:mt-4" : "text-pretty"}
            >
              {paragraph}
            </p>
          ))}
          <p
            className={cn(
              "process-editorial-outcome mt-4 border-l pl-3 font-mono text-[0.58rem] uppercase leading-[1.55] tracking-[0.14em] sm:mt-5 sm:text-[0.64rem] sm:tracking-[0.17em]",
              lightMode
                ? "border-[#41699a]/35 text-[#345d89]"
                : "border-cyan-200/30 text-cyan-100/68"
            )}
          >
            {state.stage.outcome}
          </p>
        </motion.div>
      </FloatingLayer>
    </>
  )

  const textBlock = usesFrostPanel ? (
    <StoryFrostPanel
      frostMix={state.frostMix}
      className="flex min-w-0 flex-col items-start justify-center px-3 py-4 sm:px-6 sm:py-6 md:px-7 md:py-7"
    >
      {stageTextInner}
    </StoryFrostPanel>
  ) : (
    <div className="flex min-w-0 flex-col items-start justify-center pl-2 pr-2 sm:pl-4 sm:pr-4 md:pl-5 md:pr-5">
      {stageTextInner}
    </div>
  )

  return (
    <motion.div
      className={cn(
        "pointer-events-none absolute inset-0",
        usesFrostPanel ? "z-[32]" : "z-[30]"
      )}
      style={
        usesFrostPanel
          ? {
              visibility: state.contentOpacity < 0.002 ? "hidden" : "visible",
              y: (1 - state.contentOpacity) * 18,
            }
          : {
              opacity: state.contentOpacity,
              y: (1 - state.contentOpacity) * 18,
            }
      }
      aria-hidden={state.contentOpacity < 0.05}
    >
      <div
        className={cn(
          STORY_LAYOUT_GRID,
          "max-md:content-start max-md:pt-[max(7.15rem,calc(env(safe-area-inset-top)+5.25rem))] max-md:pb-[43vh]"
        )}
      >
        <div
          className={cn(
            "min-w-0 w-full",
            state.stage.align === "left" && "md:col-start-2"
          )}
        >
          {textBlock}
        </div>
      </div>
    </motion.div>
  )
}

function ProcessSharedStageVisual({
  state,
  active,
  reducedMotion,
}: {
  state: ProcessStageState
  active: boolean
  reducedMotion: boolean
}) {
  return (
    <motion.div
      className="pointer-events-none absolute inset-0 z-[31]"
      style={{ opacity: state.visualOpacity }}
      aria-hidden
    >
      <div
        className={cn(
          STORY_LAYOUT_GRID,
          "max-md:content-end max-md:pt-[53vh] max-md:pb-[max(5rem,calc(env(safe-area-inset-bottom)+4.25rem))]"
        )}
      >
        <motion.div
          className={cn(
            STORY_VISUAL_WRAP,
            state.stage.align === "left" ? "md:col-start-1" : "md:col-start-2"
          )}
          style={{
            x: state.visualX,
            scale: state.visualScale,
            filter: reducedMotion ? "none" : cappedBlur(state.visualBlur, 3),
          }}
        >
          <div className="aspect-[1.35/1] w-full max-w-[min(100%,20rem)] sm:max-w-[28rem] md:max-w-[34rem]">
            <ProcessStageVisual variant={state.stage.visual} active={active} reducedMotion={reducedMotion} />
          </div>
        </motion.div>
      </div>
    </motion.div>
  )
}

function ProcessFinalCta({
  opacity,
  scale,
  y,
}: {
  opacity: number
  scale: number
  blur: number
  y: number
  reducedMotion: boolean
}) {
  if (opacity <= 0.002) return null

  const frostMix = Math.min(1, opacity / 0.55)

  return (
    <motion.section
      className="absolute inset-0 z-[34] flex items-center justify-center px-4 sm:px-6 lg:pl-[clamp(5rem,8vw,9rem)] lg:pr-[clamp(10.5rem,14vw,13rem)]"
      style={{
        visibility: opacity < 0.002 ? "hidden" : "visible",
        y,
        pointerEvents: opacity > 0.65 ? "auto" : "none",
      }}
      aria-hidden={opacity < 0.05}
    >
      <StoryFrostPanel
        frostMix={frostMix}
        className="relative w-full max-w-[68rem] px-4 py-7 text-center sm:px-10 sm:py-12"
      >
        <motion.div
          className="mx-auto max-w-[58rem]"
          style={{ scale, opacity }}
        >
          <p className="font-mono text-[0.68rem] uppercase tracking-[0.28em] text-[#2c5ab4]">
            The next one
          </p>
          <h2 className="mt-3 text-balance font-display text-[clamp(2rem,7.5vw,6rem)] font-normal leading-[0.92] tracking-[-0.04em] text-[#07101f] sm:mt-4">
            Your site could be part of{" "}
            <span className={CHAPTER_ACCENT_CLASS}>this process.</span>
          </h2>
          <p className="mx-auto mt-6 max-w-full font-accent text-[clamp(0.92rem,1.35vw,1.12rem)] leading-[1.7] text-[#3f4a5e]">
            If you want a website that moves from idea to launch with a clear
            structure, strong direction, and polished execution, this is where we
            start.
          </p>
          <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Link
              to="/contact"
              className="glass-button group/cta relative isolate min-h-12 overflow-hidden px-8 text-[0.95rem] font-semibold text-[#0f1730] transition-transform duration-200 active:scale-[0.97] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cyan-500"
            >
              <span className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#00d0ff]/16 to-[#7a5cff]/16 transition-opacity duration-200 group-hover/cta:opacity-70" aria-hidden />
              <span className="relative z-10">start a project</span>
            </Link>
            <Link
              to="/portfolio"
              className="glass-button group/cta relative isolate min-h-12 overflow-hidden px-8 text-[0.95rem] font-semibold text-[#0f1730] transition-transform duration-200 active:scale-[0.97] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-violet-500"
            >
              <span className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#7a5cff]/8 to-[#f08bc7]/10 opacity-0 transition-opacity duration-200 group-hover/cta:opacity-100" aria-hidden />
              <span className="relative z-10">see my work</span>
            </Link>
          </div>
        </motion.div>
      </StoryFrostPanel>
    </motion.section>
  )
}

export function ProcessPage() {
  const reduce = useReducedMotion()
  const shouldReduceMotion = Boolean(reduce)
  const rootRef = useRef<HTMLDivElement>(null)
  const scrollProgress = useProcessStoryScroll()
  useProcessStoryLock()

  const story = useMemo(() => getProcessStoryState(scrollProgress), [scrollProgress])
  const sharedStageState = story.stages.reduce((closest, candidate) =>
    Math.abs(scrollProgress - (candidate.stage.start + 1.1)) <
    Math.abs(scrollProgress - (closest.stage.start + 1.1))
      ? candidate
      : closest
  )
  const stageVisualActive = scrollProgress >= 3.95 && scrollProgress < 12.08
  const refinementBraidActive = scrollProgress >= 7.95
  const sharedStageVisualActive =
    stageVisualActive &&
    sharedStageState.visualOpacity > 0.002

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
        const revealT = smoothstep(0.74, 1, morphT)
        el.style.opacity = String(revealT)
        el.style.transform = `translateY(${(1 - revealT) * 12}px)`
      } else {
        el.style.opacity = "1"
        el.style.transform = ""
      }
    }

    const schedule = () => {
      if (raf === 0)
        raf = requestAnimationFrame(() => {
          raf = 0
          apply()
        })
    }

    apply()
    const unsubscribe = subscribeLogoLayout(schedule)
    return () => {
      unsubscribe()
      cancelAnimationFrame(raf)
    }
  }, [])

  return (
    <div
      ref={rootRef}
      className="fixed inset-0 z-[20] h-[100dvh] overflow-x-hidden overflow-y-hidden text-white"
      data-page-transition-root
      data-process-story
    >
      <ProcessStoryProgress progress={scrollProgress} />

      <div className="pointer-events-none absolute inset-3 z-[44] rounded-[1.4rem] border border-white/[0.06] sm:inset-4 sm:rounded-[1.75rem]" aria-hidden />

      <motion.div
        className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center px-4 sm:px-6 lg:pl-[clamp(5rem,8vw,9rem)] lg:pr-[clamp(10.5rem,14vw,13rem)]"
        style={{
          opacity: story.heroTitleOpacity,
        }}
        aria-hidden={story.heroTitleOpacity < 0.05}
      >
        <FloatingLayer
          reducedMotion={!!reduce}
          depth={1.35}
          phase={2.4}
          className="w-full max-w-[96vw]"
        >
          <motion.p
            className="mb-4 text-center font-mono text-[0.58rem] uppercase tracking-[0.3em] text-white/48 sm:mb-6 sm:text-[0.68rem] sm:tracking-[0.38em]"
            style={{
              scale: story.heroTitleScale,
              y: story.heroTitleEntranceY,
            }}
          >
            Chapter 01 · Listen
          </motion.p>
          <motion.h2
            className={cn("w-full max-w-[96vw] text-center", STORY_HERO_TITLE, "text-white")}
            style={{
              scale: story.heroTitleScale,
              y: story.heroTitleEntranceY,
              filter: reduce ? "none" : cappedBlur(story.heroTitleBlur, 4),
            }}
          >
            The{" "}
            <span className={CHAPTER_ACCENT_CLASS}>Discovery</span>
          </motion.h2>
        </FloatingLayer>
      </motion.div>

      <motion.div
        className="pointer-events-none absolute inset-0 z-20"
        style={{
          opacity: story.editorialOpacity,
        }}
        aria-hidden={story.editorialOpacity < 0.05}
      >
        <div className={STORY_LAYOUT_GRID}>
          <div className="flex min-w-0 w-full flex-col items-start justify-center pl-0 sm:pl-4 md:col-start-1 md:pl-5">
            <FloatingLayer reducedMotion={!!reduce} depth={1.05} phase={0.8}>
              <motion.div style={{ scale: story.editorialTitleScale }}>
                <p className="mb-2.5 flex items-center gap-2 font-mono text-[0.54rem] uppercase tracking-[0.2em] text-cyan-100/62 sm:mb-4 sm:text-[0.62rem] sm:tracking-[0.24em]">
                  <span className="h-px w-5 bg-cyan-100/38" />
                  Listen before layout
                </p>
                <h2 className={cn(STORY_EDITORIAL_TITLE, "text-white")}>
                  The{" "}
                  <span className={CHAPTER_ACCENT_CLASS}>Discovery</span>
                </h2>
              </motion.div>
            </FloatingLayer>

            <FloatingLayer reducedMotion={!!reduce} depth={0.72} phase={3.2}>
              <motion.div
                className="process-editorial-copy mt-3 max-w-[46ch] text-left font-accent text-[clamp(0.76rem,3.25vw,1.04rem)] leading-[1.62] text-white/78 sm:mt-6 sm:leading-[1.76]"
                style={{
                  opacity: story.editorialBodyOpacity,
                  y: story.editorialBodyY,
                  filter: reduce ? "none" : cappedBlur(story.editorialBodyBlur, 3),
                }}
              >
                {DISCOVERY_PARAGRAPHS.map((paragraph, index) => (
                  <p key={paragraph.slice(0, 24)} className={index > 0 ? "mt-2.5 text-pretty sm:mt-4" : "text-pretty"}>
                    {paragraph}
                  </p>
                ))}
                <p className="process-editorial-outcome mt-4 border-l border-cyan-100/30 pl-3 font-mono text-[0.58rem] uppercase leading-[1.55] tracking-[0.14em] text-cyan-100/68 sm:mt-5 sm:text-[0.64rem] sm:tracking-[0.17em]">
                  {DISCOVERY_OUTCOME}
                </p>
              </motion.div>
            </FloatingLayer>
          </div>

          <motion.div
            className={cn(STORY_VISUAL_WRAP, "md:col-start-2")}
            style={{
              opacity: story.phoneOpacity,
              x: story.phoneX,
              scale: story.phoneScale,
              filter: reduce ? "none" : cappedBlur(story.phoneBlur, 3),
            }}
          >
            <div className="aspect-[1.35/1] w-full max-w-[min(100%,20rem)] sm:max-w-[28rem] md:max-w-[31rem]">
              <RotaryPhone active={story.editorialOpacity > 0.08} reducedMotion={!!reduce} />
            </div>
          </motion.div>
        </div>
      </motion.div>

      <motion.section
        className="pointer-events-none absolute inset-0 z-[25] flex items-center justify-center overflow-visible px-[3vw]"
        style={{
          opacity: story.ideasOpacity,
          scale: story.ideasScale,
          filter: reduce ? "none" : cappedBlur(story.ideasBlur, 3),
        }}
        aria-hidden={story.ideasOpacity < 0.05}
      >
        <FloatingLayer
          reducedMotion={!!reduce}
          depth={1.35}
          phase={1.6}
          className="w-full"
        >
          <IdeasBlock
            active={story.ideasOpacity > 0.12}
            preload={scrollProgress > 1.35}
            reducedMotion={!!reduce}
            glow={story.ideasGlow}
          />
        </FloatingLayer>
      </motion.section>

      <motion.div
        className="pointer-events-none absolute inset-0 z-[28] flex items-center justify-center px-4 sm:px-6 lg:pl-[clamp(5rem,8vw,9rem)] lg:pr-[clamp(10.5rem,14vw,13rem)]"
        style={{
          opacity: story.blueprintTitleOpacity,
        }}
        aria-hidden={story.blueprintTitleOpacity < 0.05}
      >
        <FloatingLayer
          reducedMotion={!!reduce}
          depth={1.2}
          phase={3.7}
          className="w-full max-w-[96vw]"
        >
          <motion.p
            className="mb-4 text-center font-mono text-[0.58rem] uppercase tracking-[0.3em] text-white/48 sm:mb-6 sm:text-[0.68rem] sm:tracking-[0.38em]"
            style={{
              scale: story.blueprintTitleScale,
              y: story.blueprintTitleY,
            }}
          >
            Chapter 02 · Structure
          </motion.p>
          <motion.h2
            className={cn("w-full max-w-[96vw] text-center", STORY_HERO_TITLE, "text-white")}
            style={{
              scale: story.blueprintTitleScale,
              y: story.blueprintTitleY,
              filter: reduce ? "none" : cappedBlur(story.blueprintTitleBlur, 4),
            }}
          >
            The <span className={CHAPTER_ACCENT_CLASS}>Blueprint</span>
          </motion.h2>
        </FloatingLayer>
      </motion.div>

      <motion.div
        className="pointer-events-none absolute inset-0 z-[29]"
        style={{
          opacity: story.blueprintEditorialOpacity,
        }}
        aria-hidden={story.blueprintEditorialOpacity < 0.05}
      >
        <div className={STORY_LAYOUT_GRID}>
          <div className="flex min-w-0 w-full flex-col items-start justify-center pl-0 sm:pl-4 md:col-start-1 md:pl-5">
            <FloatingLayer reducedMotion={!!reduce} depth={1.05} phase={4.1}>
              <motion.div style={{ scale: story.blueprintEditorialTitleScale }}>
                <p className="mb-2.5 flex items-center gap-2 font-mono text-[0.54rem] uppercase tracking-[0.2em] text-cyan-100/62 sm:mb-4 sm:text-[0.62rem] sm:tracking-[0.24em]">
                  <span className="h-px w-5 bg-cyan-100/38" />
                  Structure before styling
                </p>
                <h2 className={cn(STORY_EDITORIAL_TITLE, "text-white")}>
                  The{" "}
                  <span className={CHAPTER_ACCENT_CLASS}>Blueprint</span>
                </h2>
              </motion.div>
            </FloatingLayer>

            <FloatingLayer reducedMotion={!!reduce} depth={0.72} phase={4.8}>
              <motion.div
                className="process-editorial-copy mt-3 max-w-[46ch] text-left font-accent text-[clamp(0.76rem,3.25vw,1.04rem)] leading-[1.62] text-white/78 sm:mt-6 sm:leading-[1.76]"
                style={{
                  opacity: story.blueprintEditorialBodyOpacity,
                  y: story.blueprintEditorialBodyY,
                  filter: reduce ? "none" : cappedBlur(story.blueprintEditorialBodyBlur, 3),
                }}
              >
                {BLUEPRINT_PARAGRAPHS.map((paragraph, index) => (
                  <p key={paragraph.slice(0, 24)} className={index > 0 ? "mt-2.5 text-pretty sm:mt-4" : "text-pretty"}>
                    {paragraph}
                  </p>
                ))}
                <p className="process-editorial-outcome mt-4 border-l border-cyan-100/30 pl-3 font-mono text-[0.58rem] uppercase leading-[1.55] tracking-[0.14em] text-cyan-100/68 sm:mt-5 sm:text-[0.64rem] sm:tracking-[0.17em]">
                  {BLUEPRINT_OUTCOME}
                </p>
              </motion.div>
            </FloatingLayer>
          </div>

          <motion.div
            className={cn(STORY_VISUAL_WRAP, "md:col-start-2")}
            style={{
              opacity: story.blueprintBulbOpacity,
              x: story.blueprintBulbX,
              scale: story.blueprintBulbScale,
              filter: reduce ? "none" : cappedBlur(story.blueprintBulbBlur, 3),
            }}
          >
            <div className="aspect-[1.35/1] w-full max-w-[min(100%,20rem)] sm:max-w-[28rem] md:max-w-[31rem]">
              <BlueprintBulb
                active={story.blueprintEditorialOpacity > 0.12}
                reducedMotion={shouldReduceMotion}
              />
            </div>
          </motion.div>
        </div>
      </motion.div>

      <ProcessStageAtmosphere
        stages={story.stages}
        backplateOpacity={story.processBackplateOpacity}
        lightBackplateOpacity={story.processLightBackplateOpacity}
      />

      <div className="pointer-events-none absolute inset-0 z-[29]" aria-hidden>
        <RefinementBraid
          progress={scrollProgress}
          active={refinementBraidActive}
          preload={scrollProgress > 7.35}
          reducedMotion={shouldReduceMotion}
        />
      </div>

      {story.stages.map((stageState) => (
        <ProcessStageTitleScreen
          key={`${stageState.stage.number}-title`}
          state={stageState}
          reducedMotion={!!reduce}
        />
      ))}

      {story.stages.map((stageState) => (
        <ProcessStageContentScreen
          key={`${stageState.stage.number}-content`}
          state={stageState}
          reducedMotion={!!reduce}
        />
      ))}

      <ProcessSharedStageVisual
        state={sharedStageState}
        active={sharedStageVisualActive}
        reducedMotion={shouldReduceMotion}
      />

      <ProcessFinalCta
        opacity={story.ctaOpacity}
        scale={story.ctaScale}
        blur={story.ctaBlur}
        y={story.ctaY}
        reducedMotion={shouldReduceMotion}
      />

      <motion.div
        className={`pointer-events-none absolute inset-0 z-[15] flex h-full items-center justify-center px-5 pb-[max(5.5rem,calc(env(safe-area-inset-bottom)+4.5rem))] pt-[max(6.5rem,calc(env(safe-area-inset-top)+4.75rem))] sm:px-7 md:px-[clamp(4.5rem,7vw,8rem)] md:pb-[max(4rem,8vh)] md:pt-[max(5.5rem,10vh)] lg:pl-[clamp(5rem,8vw,9rem)] lg:pr-[clamp(10.5rem,14vw,13rem)]${story.contentInteractive ? " pointer-events-auto" : ""}`}
        style={{
          opacity: story.contentOpacity,
          visibility: story.contentOpacity < 0.04 ? "hidden" : "visible",
          y: story.contentY,
        }}
      >
        <div className="relative w-full max-w-[74rem] md:grid md:grid-cols-[minmax(0,1.15fr)_minmax(14rem,0.62fr)] md:items-center md:gap-[clamp(3rem,7vw,8rem)]">
          <div className="min-w-0">
            <FloatingLayer reducedMotion={!!reduce} depth={0.9} phase={1.9}>
              <ProcessLetterTypewriter reducedMotion={!!reduce} />
            </FloatingLayer>
          </div>

          <aside className="mx-auto mt-5 w-[min(42vw,20vh)] max-w-[10.5rem] md:static md:mx-0 md:mt-0 md:w-full md:max-w-[22rem]">
            <PortraitPlate active={story.contentOpacity > 0.04} reducedMotion={!!reduce} />
          </aside>
        </div>
      </motion.div>
    </div>
  )
}

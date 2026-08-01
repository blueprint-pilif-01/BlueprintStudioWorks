import {
  BLUEPRINT_EDITORIAL_START,
  BLUEPRINT_SEGMENT_START,
  DISCOVERY_EDITORIAL_START,
  PROCESS_STORY_MAX,
} from "@/components/process/process-chapters"

export const DISCOVERY_PARAGRAPHS = [
  "We don't begin with pages. We begin with the people you need to reach — what they should understand, feel, and do.",
  "Together, we uncover the real goal behind the website and the story your brand needs to tell.",
  "By the end, every creative decision has a reason to exist.",
] as const

export const DISCOVERY_OUTCOME = "Clarity before creativity."

export const BLUEPRINT_PARAGRAPHS = [
  "Before colour or motion, your website needs a spine.",
  "I map the pages, shape the content hierarchy, and design the path visitors will take from first impression to action.",
  "You can see how the whole experience works before we dress it up.",
] as const

export const BLUEPRINT_OUTCOME = "A clear path, before a single pixel is polished."

export type ProcessStageVisual = "direction" | "build" | "refinement" | "launch"

export type ProcessStage = {
  number: string
  label: string
  title: string
  start: number
  align: "left" | "right"
  visual: ProcessStageVisual
  theme: "dark" | "light" | "color" | "launch"
  kicker: string
  outcome: string
  paragraphs: readonly string[]
}

export const PROCESS_STAGES = [
  {
    number: "03",
    label: "Ch. 03",
    title: "The Direction",
    start: 4.05,
    align: "right",
    visual: "direction",
    theme: "dark",
    kicker: "Give the strategy a voice",
    outcome: "A visual world that feels unmistakably yours.",
    paragraphs: [
      "Now the strategy starts to look and feel like your brand.",
      "Typography, colour, imagery, spacing, and motion come together as one visual language — not decoration, but personality with purpose.",
      "Before the full build, we align on a direction worth remembering.",
    ],
  },
  {
    number: "04",
    label: "Ch. 04",
    title: "The Build",
    start: 6.05,
    align: "left",
    visual: "build",
    theme: "light",
    kicker: "Make it real",
    outcome: "Fast, responsive, and satisfying on every screen.",
    paragraphs: [
      "The blueprint becomes something you can finally touch.",
      "I build the responsive layouts, purposeful interactions, and clean technical foundation that make the design feel effortless.",
      "What looked good in a concept now works beautifully in real life.",
    ],
  },
  {
    number: "05",
    label: "Ch. 05",
    title: "The Refinement",
    start: 8.05,
    align: "right",
    visual: "refinement",
    theme: "color",
    kicker: "Turn good into finished",
    outcome: "The details disappear. The feeling remains.",
    paragraphs: [
      "Then we step back, use the site, and notice what only appears when every piece is together.",
      "We sharpen the hierarchy, tune the pacing, clarify the words, and smooth every transition that asks for attention.",
      "This is where the website stops feeling assembled and starts feeling inevitable.",
    ],
  },
  {
    number: "06",
    label: "Ch. 06",
    title: "The Launch",
    start: 10.05,
    align: "left",
    visual: "launch",
    theme: "launch",
    kicker: "Ready for the real world",
    outcome: "A confident launch — and a foundation built to grow.",
    paragraphs: [
      "Approval isn't the finish line. Readiness is.",
      "I test the screens, forms, links, speed, and search essentials so the site is prepared for real visitors — not just a perfect preview.",
      "Then we launch with a clear handover and room for the next chapter.",
    ],
  },
] as const satisfies readonly ProcessStage[]

function smoothstep(edge0: number, edge1: number, x: number) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)))
  return t * t * (3 - 2 * t)
}

function lerp(start: number, end: number, t: number) {
  return start + (end - start) * t
}

function clamp01(value: number) {
  return Math.max(0, Math.min(1, value))
}

export type ProcessStageState = {
  stage: ProcessStage
  titleOpacity: number
  titleScale: number
  titleBlur: number
  titleY: number
  contentOpacity: number
  contentBlur: number
  /** 0→1 drives animated backdrop frost on Refinement / Launch panels */
  frostMix: number
  headingOpacity: number
  headingY: number
  headingScale: number
  bodyOpacity: number
  bodyY: number
  bodyBlur: number
  visualOpacity: number
  visualX: number
  visualBlur: number
  visualScale: number
  atmosphereOpacity: number
}

export type ProcessStoryState = {
  p1: number
  u2: number
  contentOpacity: number
  contentY: number
  contentBlur: number
  contentInteractive: boolean
  chapterTopVh: number
  chapterYPercent: number
  chapterScale: number
  chapterFontSize: number
  chapterLetterSpacing: number
  chapterBlur: number
  ch00Opacity: number
  ch01Opacity: number
  ch02Opacity: number
  ch00Blur: number
  ch01Blur: number
  ch02Blur: number
  heroTitleOpacity: number
  heroTitleScale: number
  heroTitleBlur: number
  heroTitleEntranceY: number
  editorialOpacity: number
  editorialBlur: number
  editorialTitleScale: number
  editorialBodyOpacity: number
  editorialBodyY: number
  editorialBodyBlur: number
  phoneOpacity: number
  phoneX: number
  phoneBlur: number
  phoneScale: number
  ideasProgress: number
  ideasOpacity: number
  ideasSceneOpacity: number
  ideasXPercent: number
  ideasScale: number
  ideasBlur: number
  ideasGlow: number
  blueprintTitleOpacity: number
  blueprintTitleScale: number
  blueprintTitleBlur: number
  blueprintTitleY: number
  blueprintEditorialOpacity: number
  blueprintEditorialBlur: number
  blueprintEditorialTitleScale: number
  blueprintEditorialBodyOpacity: number
  blueprintEditorialBodyY: number
  blueprintEditorialBodyBlur: number
  blueprintBulbOpacity: number
  blueprintBulbX: number
  blueprintBulbBlur: number
  blueprintBulbScale: number
  processBackplateOpacity: number
  processLightBackplateOpacity: number
  stages: ProcessStageState[]
  ctaOpacity: number
  ctaScale: number
  ctaBlur: number
  ctaY: number
}

function getStageState(stage: ProcessStage, p: number): ProcessStageState {
  const local = p - stage.start
  const titleIn = smoothstep(0.12, 0.68, local)
  const contentIn = smoothstep(0.92, 1.28, local)
  const exit = smoothstep(1.58, 1.78, local)
  const usesStoryFrost = stage.theme === "color" || stage.theme === "launch"
  const titleContentHandoff = usesStoryFrost
    ? smoothstep(0, 0.28, contentIn)
    : contentIn
  const titleOpacity = titleIn * (1 - titleContentHandoff)
  const contentOpacity = contentIn * (1 - exit)
  const frostMix = usesStoryFrost ? smoothstep(0, 0.52, contentIn) * (1 - exit) : 0
  const headingT = smoothstep(0.14, 0.52, contentIn) * (1 - exit)
  const bodyT = smoothstep(0.28, 0.88, contentIn) * (1 - exit)
  const visualT = smoothstep(0.08, 0.7, contentIn)
  const visualDir = stage.align === "left" ? -1 : 1

  return {
    stage,
    titleOpacity,
    titleScale: lerp(0.58, 1, titleIn),
    titleBlur: usesStoryFrost
      ? (1 - titleIn) * 18
      : (1 - titleIn) * 18 + contentIn * 10,
    titleY: (1 - titleIn) * 52,
    contentOpacity,
    contentBlur: (1 - contentIn) * 14 + exit * 16,
    frostMix,
    headingOpacity: headingT,
    headingY: (1 - headingT) * 20,
    headingScale: lerp(1.05, 1, headingT),
    bodyOpacity: bodyT,
    bodyY: (1 - bodyT) * 24,
    bodyBlur: usesStoryFrost ? 0 : (1 - bodyT) * 12 + exit * 10,
    visualOpacity: visualT * (1 - exit),
    visualX: lerp(visualDir * 72, 0, smoothstep(0.05, 0.75, contentIn)),
    visualBlur: (1 - smoothstep(0.1, 0.65, contentIn)) * 16 + exit * 12,
    visualScale: lerp(0.88, 1.08, smoothstep(0.1, 0.8, contentIn)),
    atmosphereOpacity: smoothstep(0, 0.42, local) * (1 - exit),
  }
}

export function getProcessStoryState(scrollProgress: number): ProcessStoryState {
  const p = Math.max(0, Math.min(PROCESS_STORY_MAX, scrollProgress))
  const discoveryP = clamp01(p)
  const p1 = clamp01(discoveryP / DISCOVERY_EDITORIAL_START)
  const u2 = smoothstep(
    0,
    1,
    clamp01((discoveryP - DISCOVERY_EDITORIAL_START) / (1 - DISCOVERY_EDITORIAL_START))
  )

  const t = smoothstep(0, 1, p1)
  const chapterBlur = Math.sin(t * Math.PI) * 12
  const chapterOneExit = 1 - smoothstep(0.98, 1.16, p)
  const ch00Opacity = clamp01(1 - t / 0.48) * chapterOneExit
  const ch01Opacity = clamp01((t - 0.32) / 0.48) * chapterOneExit
  const titleT = smoothstep(0.38, 0.92, t)
  const chapterTopBase = lerp(11, 50, t)
  const chapterScaleMid = lerp(1, 1.85, t)

  const beat1ChapterTop = lerp(chapterTopBase, 36, titleT)
  const beat1ChapterScale = lerp(chapterScaleMid, 2.25, titleT)
  const beat1ChapterFont = lerp(0.7, 1.15, titleT)
  const beat1ChapterTracking = lerp(0.38, 0.5, titleT)

  const heroTitleOpacity = titleT * (1 - u2)
  const editorialExit = smoothstep(1.6, 1.85, p)
  const editorialOpacity = u2 * (1 - editorialExit)
  const editorialBodyT = smoothstep(0.22, 0.88, u2)

  const ideasIn = smoothstep(1.62, 1.94, p)
  const ideasOut = 1 - smoothstep(2.5, 2.78, p)
  const ideasTravel = smoothstep(1.62, 2.18, p)
  const ideasExitTravel = smoothstep(2.52, 2.76, p)
  const ideasOpacity = ideasIn * ideasOut
  const chapterTwoIn = smoothstep(2.78, 3.03, p) * (1 - smoothstep(3.7, 3.98, p))

  const blueprintLocal = clamp01(p - BLUEPRINT_SEGMENT_START)
  const blueprintHeroT = smoothstep(0.22, 0.72, blueprintLocal)
  const blueprintU2 = smoothstep(
    0,
    1,
    clamp01(
      (blueprintLocal - BLUEPRINT_EDITORIAL_START) /
        (1 - BLUEPRINT_EDITORIAL_START)
    )
  )
  const blueprintExit = smoothstep(3.84, 4.08, p)
  const blueprintTitleT = blueprintHeroT * (1 - blueprintU2)
  const blueprintEditorialBodyT = smoothstep(0.22, 0.88, blueprintU2)

  const blueprintBeat = smoothstep(2.78, 3.18, p) * (1 - smoothstep(3.7, 3.98, p))
  const restChapterTop = lerp(beat1ChapterTop, 11, u2)
  const restChapterScale = lerp(beat1ChapterScale, 1, u2)
  const restChapterFont = lerp(beat1ChapterFont, 0.7, u2)
  const restChapterTracking = lerp(beat1ChapterTracking, 0.38, u2)
  const stages = PROCESS_STAGES.map((stage) => getStageState(stage, p))
  const processBackplateOpacity = smoothstep(3.82, 4.08, p)
  const processLightBackplateOpacity = smoothstep(5.72, 6.05, p)
  const ctaIn = smoothstep(12.08, 12.46, p)

  return {
    p1,
    u2,
    contentOpacity: 1 - t,
    contentY: lerp(-8, 32, t),
    contentBlur: t * 18,
    contentInteractive: scrollProgress < 0.06,
    chapterTopVh: lerp(restChapterTop, 12, blueprintBeat),
    chapterYPercent: lerp(lerp(0, -50, t), 0, titleT) * (1 - u2),
    chapterScale: lerp(restChapterScale, 1, blueprintBeat),
    chapterFontSize: lerp(restChapterFont, 0.72, blueprintBeat),
    chapterLetterSpacing: lerp(restChapterTracking, 0.38, blueprintBeat),
    chapterBlur: chapterBlur * (1 - u2 * 0.85),
    ch00Opacity,
    ch01Opacity,
    ch02Opacity: chapterTwoIn,
    ch00Blur: (1 - ch00Opacity) * 10,
    ch01Blur: (1 - ch01Opacity) * 10,
    ch02Blur: (1 - chapterTwoIn) * 12,
    heroTitleOpacity,
    heroTitleScale: lerp(0.55, 1, titleT),
    heroTitleBlur: (1 - titleT) * 16,
    heroTitleEntranceY: (1 - titleT) * 48,
    editorialOpacity,
    editorialBlur: (1 - u2) * 14 + editorialExit * 18,
    editorialTitleScale: lerp(1.08, 1, smoothstep(0, 0.55, u2)),
    editorialBodyOpacity: editorialBodyT * (1 - editorialExit),
    editorialBodyY: (1 - editorialBodyT) * 28,
    editorialBodyBlur: (1 - editorialBodyT) * 12 + editorialExit * 10,
    phoneOpacity: smoothstep(0.08, 0.62, u2) * (1 - editorialExit),
    phoneX:
      lerp(72, 0, smoothstep(0.05, 0.75, u2)) + lerp(0, -52, editorialExit),
    phoneBlur: (1 - smoothstep(0.1, 0.65, u2)) * 16 + editorialExit * 14,
    phoneScale:
      lerp(0.88, 1.1, smoothstep(0.1, 0.8, u2)) * lerp(1, 0.9, editorialExit),
    ideasProgress: clamp01((p - 1.6) / 1.18),
    ideasOpacity,
    ideasSceneOpacity: smoothstep(1.6, 1.7, p) * ideasOut,
    ideasXPercent: 0,
    ideasScale: lerp(0.92, 1, ideasTravel) * lerp(1, 0.97, ideasExitTravel),
    ideasBlur: (1 - ideasOut) * 12,
    ideasGlow: smoothstep(1.82, 2.28, p) * ideasOut,
    blueprintTitleOpacity: blueprintTitleT * (1 - blueprintExit),
    blueprintTitleScale: lerp(0.58, 1, blueprintHeroT),
    blueprintTitleBlur: (1 - blueprintHeroT) * 18 + blueprintExit * 10,
    blueprintTitleY: (1 - blueprintHeroT) * 52,
    blueprintEditorialOpacity: blueprintU2 * (1 - blueprintExit),
    blueprintEditorialBlur: (1 - blueprintU2) * 14 + blueprintExit * 16,
    blueprintEditorialTitleScale: lerp(1.08, 1, smoothstep(0, 0.55, blueprintU2)),
    blueprintEditorialBodyOpacity: blueprintEditorialBodyT * (1 - blueprintExit),
    blueprintEditorialBodyY: (1 - blueprintEditorialBodyT) * 28,
    blueprintEditorialBodyBlur: (1 - blueprintEditorialBodyT) * 12 + blueprintExit * 10,
    blueprintBulbOpacity: smoothstep(0.08, 0.62, blueprintU2) * (1 - blueprintExit),
    blueprintBulbX: lerp(72, 0, smoothstep(0.05, 0.75, blueprintU2)),
    blueprintBulbBlur: (1 - smoothstep(0.1, 0.65, blueprintU2)) * 16 + blueprintExit * 12,
    blueprintBulbScale: lerp(0.88, 1.1, smoothstep(0.1, 0.8, blueprintU2)),
    processBackplateOpacity,
    processLightBackplateOpacity,
    stages,
    ctaOpacity: ctaIn,
    ctaScale: lerp(0.94, 1, ctaIn),
    ctaBlur: (1 - ctaIn) * 16,
    ctaY: (1 - ctaIn) * 34,
  }
}

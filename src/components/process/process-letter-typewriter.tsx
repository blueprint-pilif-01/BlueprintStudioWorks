import { useEffect, useMemo, useRef, useState, type ReactNode } from "react"
import { motion } from "framer-motion"

const WORD_DELAY_MS = 10

const wordRevealTransition = {
  duration: 0.1,
  ease: [0.22, 1, 0.36, 1] as const,
  filter: { duration: 0.1, ease: [0.22, 1, 0.36, 1] as const },
}

const wordRevealMotion = {
  initial: { opacity: 0, filter: "blur(6px)" },
  animate: { opacity: 1, filter: "blur(0px)" },
}

const FILIP_ACCENT_CLASS =
  "hero-tagline-accent font-accent font-normal italic leading-[1.1] pb-[0.08em]"

const LETTER_PARAGRAPHS = [
  "Every meaningful website begins as something hard to explain: an idea, a feeling, a business ready for its next chapter.",
  "I built Blueprint Studio Works to close the gap between that first spark and a digital experience that feels clear, alive, and unmistakably yours.",
  "Let me show you how we get there — together.",
] as const

const HEADING_TOKENS = [
  { text: "Ideas " },
  { text: "deserve " },
  { text: "more " },
  { text: "than " },
  { text: "a " },
  { text: "template.", accent: true },
] as const

const SIGNATURE_TOKENS = [
  { text: "— " },
  { text: "Filip", accent: true },
] as const

type WordToken = { text: string; accent?: boolean }
type BodyToken = { text: string; paragraph: number }

const eyebrowClass =
  "flex items-center gap-2 font-mono text-[0.55rem] uppercase tracking-[0.24em] text-white/58 sm:gap-3 sm:text-[0.7rem] sm:tracking-[0.3em]"

const headingClass =
  "mt-2 max-w-[12ch] text-balance font-display text-[clamp(2.05rem,9vw,4.7rem)] font-normal leading-[0.94] tracking-[-0.04em] text-white sm:mt-4 sm:leading-[0.94]"

const bodyClass =
  "process-intro-copy mt-4 max-w-[56ch] border-l border-white/15 pl-3 font-accent text-[0.74rem] leading-[1.65] text-white/78 sm:mt-5 sm:pl-5 sm:text-[clamp(0.9rem,1.35vw,1.08rem)] sm:leading-[1.75]"

function splitWords(text: string): string[] {
  return text.match(/\S+\s*/g) ?? []
}

function buildBodyTokens(paragraphs: readonly string[]): BodyToken[] {
  return paragraphs.flatMap((paragraph, paragraphIndex) =>
    splitWords(paragraph).map((text) => ({ text, paragraph: paragraphIndex }))
  )
}

function WordSpan({
  token,
  index,
}: {
  token: WordToken
  index: number
}) {
  const className = token.accent ? FILIP_ACCENT_CLASS : undefined

  return (
    <motion.span
      key={index}
      className={className}
      initial={wordRevealMotion.initial}
      animate={wordRevealMotion.animate}
      transition={wordRevealTransition}
    >
      {token.text}
    </motion.span>
  )
}

function useWordReveal(active: boolean, total: number, onComplete?: () => void) {
  const [visible, setVisible] = useState(0)
  const completedRef = useRef(false)

  useEffect(() => {
    if (!active) return
    if (visible >= total) {
      if (!completedRef.current) {
        completedRef.current = true
        onComplete?.()
      }
      return
    }
    const timer = window.setTimeout(() => setVisible((count) => count + 1), WORD_DELAY_MS)
    return () => window.clearTimeout(timer)
  }, [active, visible, total, onComplete])

  return visible
}

function WordReveal({
  tokens,
  active,
  onComplete,
}: {
  tokens: readonly WordToken[]
  active: boolean
  onComplete?: () => void
}) {
  const visible = useWordReveal(active, tokens.length, onComplete)

  return (
    <>
      {tokens.slice(0, visible).map((token, index) => (
        <WordSpan key={`${token.text}-${index}`} token={token} index={index} />
      ))}
    </>
  )
}

function BodyWordReveal({
  active,
  onComplete,
}: {
  active: boolean
  onComplete?: () => void
}) {
  const tokens = useMemo(() => buildBodyTokens(LETTER_PARAGRAPHS), [])
  const visible = useWordReveal(active, tokens.length, onComplete)

  const paragraphs: ReactNode[] = []
  let currentParagraph = -1
  let currentWords: ReactNode[] = []

  for (let index = 0; index < visible; index += 1) {
    const token = tokens[index]
    if (token.paragraph !== currentParagraph) {
      if (currentWords.length > 0) {
        paragraphs.push(
          <p
            key={`p-${currentParagraph}`}
            className={currentParagraph > 0 ? "mt-3 text-pretty sm:mt-5" : "text-pretty"}
          >
            {currentWords}
          </p>
        )
      }
      currentParagraph = token.paragraph
      currentWords = []
    }
    currentWords.push(
      <motion.span
        key={`w-${index}`}
        initial={wordRevealMotion.initial}
        animate={wordRevealMotion.animate}
        transition={wordRevealTransition}
      >
        {token.text}
      </motion.span>
    )
  }

  if (currentWords.length > 0) {
    paragraphs.push(
      <p
        key={`p-${currentParagraph}`}
        className={currentParagraph > 0 ? "mt-3 text-pretty sm:mt-5" : "text-pretty"}
      >
        {currentWords}
      </p>
    )
  }

  return <>{paragraphs}</>
}

function StaticLetter() {
  return (
    <>
      <p className={eyebrowClass}>
        <span className="h-px w-4 bg-white/40 sm:w-8" />
        A note from the studio
      </p>
      <h1 className={headingClass}>
        Ideas deserve more than a <span className={FILIP_ACCENT_CLASS}>template</span>.
      </h1>
      <div className={bodyClass}>
        {LETTER_PARAGRAPHS.map((paragraph, index) => (
          <p key={paragraph.slice(0, 24)} className={index > 0 ? "mt-3 text-pretty sm:mt-5" : "text-pretty"}>
            {paragraph}
          </p>
        ))}
        <p className="mt-4 text-[0.8rem] italic text-white/80 sm:mt-7 sm:text-[1.08rem]">— Filip</p>
      </div>
    </>
  )
}

type LetterPhase = "eyebrow" | "heading" | "body" | "signature" | "done"

type ProcessLetterTypewriterProps = {
  reducedMotion?: boolean
}

/** Chapter 00 letter — word-by-word reveal, never char-by-char. */
export function ProcessLetterTypewriter({ reducedMotion = false }: ProcessLetterTypewriterProps) {
  const [phase, setPhase] = useState<LetterPhase>("eyebrow")

  if (reducedMotion) return <StaticLetter />

  const eyebrowDone = phase !== "eyebrow"
  const headingDone = phase === "body" || phase === "signature" || phase === "done"
  const bodyDone = phase === "signature" || phase === "done"

  return (
    <>
      <p className={eyebrowClass}>
        <span className="h-px w-4 bg-white/40 sm:w-8" />
        {eyebrowDone ? (
          "A note from the studio"
        ) : (
          <WordReveal
            tokens={[{ text: "A note from the studio" }]}
            active
            onComplete={() => setPhase("heading")}
          />
        )}
      </p>

      {phase !== "eyebrow" ? (
        <h1 className={headingClass}>
          {headingDone ? (
            <>
              Ideas deserve more than a <span className={FILIP_ACCENT_CLASS}>template</span>.
            </>
          ) : (
            <WordReveal
              tokens={HEADING_TOKENS}
              active={phase === "heading"}
              onComplete={() => setPhase("body")}
            />
          )}
        </h1>
      ) : null}

      {phase === "body" || bodyDone ? (
        <div className={bodyClass}>
          {bodyDone ? (
            <>
              {LETTER_PARAGRAPHS.map((paragraph, index) => (
                <p
                  key={paragraph.slice(0, 24)}
                  className={index > 0 ? "mt-3 text-pretty sm:mt-5" : "text-pretty"}
                >
                  {paragraph}
                </p>
              ))}
            </>
          ) : (
            <BodyWordReveal active={phase === "body"} onComplete={() => setPhase("signature")} />
          )}

          {phase === "signature" || phase === "done" ? (
            <p className="mt-4 text-[0.8rem] italic text-white/80 sm:mt-7 sm:text-[1.08rem]">
              {phase === "done" ? (
                <>
                  — <span className={FILIP_ACCENT_CLASS}>Filip</span>
                </>
              ) : (
                <WordReveal
                  tokens={SIGNATURE_TOKENS}
                  active={phase === "signature"}
                  onComplete={() => setPhase("done")}
                />
              )}
            </p>
          ) : null}
        </div>
      ) : null}
    </>
  )
}

import { motion } from "framer-motion"
import type { RefObject } from "react"

const ACCENT_CLASS = "hero-tagline-accent font-accent font-normal italic leading-[1.1]"

const HEADLINE_CLASS =
  "w-full text-center font-display text-[clamp(4.5rem,15vw,13rem)] font-normal leading-[0.86] tracking-[-0.04em] text-white"

/** Container drives a per-letter stagger; children inherit via variant propagation. */
const containerVariants = {
  hide: { transition: { staggerChildren: 0.018, staggerDirection: -1 as const } },
  show: { transition: { staggerChildren: 0.044, delayChildren: 0.05 } },
}

/** Same blur-in feel as the page's other text reveals, one character at a time. */
const letterVariants = {
  hide: { opacity: 0, y: "0.42em", filter: "blur(12px)" },
  show: {
    opacity: 1,
    y: 0,
    filter: "blur(0px)",
    transition: { duration: 0.46, ease: [0.22, 1, 0.36, 1] as const },
  },
}

function Chars({
  text,
  accent,
  anchorRefIndex,
  anchorRef,
}: {
  text: string
  accent?: boolean
  anchorRefIndex?: number
  anchorRef?: RefObject<HTMLSpanElement | null>
}) {
  return (
    <>
      {Array.from(text).map((char, index) => (
        <motion.span
          key={`${char}-${index}`}
          ref={anchorRefIndex === index ? anchorRef : undefined}
          variants={letterVariants}
          className={accent ? ACCENT_CLASS : undefined}
          style={{ display: "inline-block", whiteSpace: "pre" }}
        >
          {char}
        </motion.span>
      ))}
    </>
  )
}

type IdeasHeadlineProps = {
  active: boolean
  reducedMotion: boolean
  glow: number
  yourRRef: RefObject<HTMLSpanElement | null>
  ideasIRef: RefObject<HTMLSpanElement | null>
}

export function IdeasHeadline({
  active,
  reducedMotion,
  glow,
  yourRRef,
  ideasIRef,
}: IdeasHeadlineProps) {
  const textShadow = reducedMotion
    ? "none"
    : `0 0 ${12 + glow * 34}px rgba(255,231,166,${0.16 + glow * 0.36}), 0 24px 60px rgba(2,8,25,0.34)`

  if (reducedMotion) {
    return (
      <h2 className={HEADLINE_CLASS}>
        <span className="block whitespace-nowrap">
          Bring you<span ref={yourRRef}>r</span>
        </span>
        <span className="block whitespace-nowrap">
          <span className={ACCENT_CLASS}>
            <span ref={ideasIRef}>i</span>deas
          </span>{" "}
          in.
        </span>
      </h2>
    )
  }

  return (
    <motion.h2
      className={HEADLINE_CLASS}
      style={{ textShadow }}
      variants={containerVariants}
      initial="hide"
      animate={active ? "show" : "hide"}
    >
      <span className="block whitespace-nowrap">
        <Chars text="Bring you" />
        <Chars text="r" anchorRefIndex={0} anchorRef={yourRRef} />
      </span>
      <span className="block whitespace-nowrap">
        <Chars text="i" accent anchorRefIndex={0} anchorRef={ideasIRef} />
        <Chars text="deas" accent />
        <Chars text=" in." />
      </span>
    </motion.h2>
  )
}

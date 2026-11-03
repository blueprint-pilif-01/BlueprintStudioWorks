import { flushSync } from "react-dom"
import { gsap } from "gsap"
import { logoLayoutRef, patchLogoLayout } from "@/components/hero/logo-layout-context"
import { scrollToTop } from "@/hooks/use-smooth-scroll"
import { isBlueprintTransition } from "@/hooks/use-process-navigate"
import { blueprintTransition } from "./process-transition-motion"
import { resetPageStyles, whiteFadeEnter, whiteFadeLeave } from "./page-transition-motion"

type RuntimeOptions = {
  to: string
  from: string
  onNavigate: () => void
  onComplete: () => void
}

/** Loaded only when a visitor actually navigates away from the first screen. */
export function runPageTransition({
  to,
  from,
  onNavigate,
  onComplete,
}: RuntimeOptions) {
  const blueprint = isBlueprintTransition(from, to)

  if (!blueprint) resetPageStyles()

  const tl = gsap.timeline({
    onComplete: () => {
      if (!blueprint) resetPageStyles()
      onComplete()
    },
  })

  if (blueprint) {
    tl.add(
      blueprintTransition({
        direction: to === "/" ? "to-hero" : "to-process",
        destination: to,
        snapshotRef: logoLayoutRef,
        onSync: patchLogoLayout,
        onNavigate: () => {
          flushSync(onNavigate)
          scrollToTop(true)
        },
      }),
      0
    )
    return tl
  }

  tl.add(whiteFadeLeave(), 0)
  tl.call(
    () => {
      flushSync(onNavigate)
      scrollToTop(true)
    },
    undefined,
    ">"
  )
  tl.call(() => whiteFadeEnter(), undefined, ">")
  return tl
}


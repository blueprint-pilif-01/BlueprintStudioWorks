import { gsap } from "gsap"

export const PAGE_TRANSITION_TARGET = "[data-page-transition-root]"

const DURATION = 0.42
const EASE = "power2.inOut"
const OVERLAY_ID = "page-white-transition-overlay"

export function getPageTransitionTarget() {
  return document.querySelector(PAGE_TRANSITION_TARGET) as HTMLElement | null
}

function getWhiteOverlay() {
  let el = document.getElementById(OVERLAY_ID) as HTMLElement | null
  if (!el) {
    el = document.createElement("div")
    el.id = OVERLAY_ID
    el.className = "page-white-transition-overlay"
    el.setAttribute("aria-hidden", "true")
    document.body.appendChild(el)
  }
  return el
}

function waitForTarget(maxFrames = 120) {
  return new Promise<HTMLElement | null>((resolve) => {
    let frames = 0
    const tick = () => {
      const el = getPageTransitionTarget()
      if (el || frames >= maxFrames) {
        resolve(el)
        return
      }
      frames += 1
      requestAnimationFrame(tick)
    }
    tick()
  })
}

export function resetPageStyles() {
  const el = getPageTransitionTarget()
  if (el) {
    gsap.set(el, { clearProps: "all" })
    el.style.clipPath = ""
    el.style.transform = ""
  }

  const overlay = document.getElementById(OVERLAY_ID)
  if (overlay) {
    gsap.set(overlay, { opacity: 0, pointerEvents: "none" })
  }
}

/** Fade the outgoing page out under a white veil. */
export function whiteFadeLeave() {
  const el = getPageTransitionTarget()
  const overlay = getWhiteOverlay()
  const tl = gsap.timeline()

  tl.set(
    overlay,
    {
      opacity: 0,
      pointerEvents: "auto",
    },
    0
  )

  if (el) {
    tl.to(
      el,
      {
        opacity: 0,
        duration: DURATION * 0.7,
        ease: "power2.in",
      },
      0
    )
  }

  tl.to(
    overlay,
    {
      opacity: 1,
      duration: DURATION,
      ease: EASE,
    },
    0
  )

  return tl
}

/** Prepare the incoming page beneath the white veil. */
export function whiteFadeEnterPrepare() {
  const el = getPageTransitionTarget()
  if (!el) return

  gsap.set(el, {
    opacity: 0,
    position: "relative",
    width: "100%",
    left: "auto",
    top: "auto",
  })
}

/** Fade the white veil away and reveal the new page. */
export async function whiteFadeEnter() {
  await waitForTarget()
  whiteFadeEnterPrepare()

  const el = getPageTransitionTarget()
  const overlay = getWhiteOverlay()

  if (!el) {
    gsap.set(overlay, { opacity: 0, pointerEvents: "none" })
    return
  }

  return new Promise<void>((resolve) => {
    gsap
      .timeline({
        onComplete: () => {
          gsap.set(el, { clearProps: "opacity,position,width,left,top" })
          gsap.set(overlay, { opacity: 0, pointerEvents: "none" })
          resolve()
        },
      })
      .to(
        overlay,
        {
          opacity: 0,
          duration: DURATION,
          ease: EASE,
        },
        0
      )
      .to(
        el,
        {
          opacity: 1,
          duration: DURATION,
          ease: "power2.out",
        },
        0
      )
  })
}

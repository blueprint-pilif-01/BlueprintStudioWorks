import { getPerformanceTier } from "@/lib/device"

/**
 * Warms the heavy public-site assets — the phone GLB, the code-split WebGL
 * canvases and the imagery — so navigation stays smooth and pictures paint
 * instantly instead of freezing a scene while they decode.
 *
 * This runs AFTER the hero intro has finished, and only during idle time, so it
 * can never steal the main thread from the logo's build-up render.
 */

import { PORTFOLIO_SHOT_URLS } from "@/lib/portfolio-shots"

export type PreloadState = {
  /** 0 → 1 across every tracked asset. */
  progress: number
  /** True once every asset has settled (resolved or failed). */
  ready: boolean
}

let state: PreloadState = { progress: 0, ready: false }
let started = false

export function getPreloadState(): PreloadState {
  return state
}

const GLB_URLS = ["/models/rotary-phone.glb", "/models/rocket.glb"]

// /process is the heaviest route, so its imagery is warmed first.
const PROCESS_IMAGES = ["/pozapilif.png"]

// The rest of the public site (portfolio thumbnails + brand marks).
const SECONDARY_IMAGES = [
  "/logoblueprint.png",
  "/logofooter.png",
  "/divineskin.png",
  "/ruethis.png",
  "/carminaestela.png",
  "/vertical.png",
  "/selectrik.png",
  "/portfolio/garmedi-logo.png",
  "/portfolio/ltbt-logo.png",
  "/portfolio/eges-logo.png",
  "/portfolio/sunday-plan-logo.png",
  "/portfolio/sunday-plan-preview.png",
  "/portfolio/la-calul-alb-logo.png",
  "/portfolio/imbromania-logo.png",
  "/portfolio/alora-bright.png",
  "/portfolio/alpha-pixels.png",
  "/portfolio/ceas-planning.png",
  "/portfolio/lucas-amelie.png",
  "/client-sites/ihoptm/logo.png",
  "/client-sites/imbromania/logo.png",
  "/client-sites/termotaltm/colorlogo.png",
]

// Resolve to the same module ids the app lazy-loads, so Vite dedupes the chunks.
const CHUNK_LOADERS: Array<() => Promise<unknown>> = [
  () => import("@/components/process/rotary-phone-canvas"),
  () => import("@/components/process/ideas-impact-canvas"),
  () => import("@/components/process/portrait-spark-canvas"),
  () => import("@/pages/process"),
  () => import("@/pages/portfolio"),
  () => import("@/pages/contact"),
]

/** Loads and fully decodes an image so the eventual paint never blocks. */
function loadImage(src: string) {
  return new Promise<void>((resolve) => {
    const img = new Image()
    img.decoding = "async"
    img.src = src
    if (typeof img.decode === "function") {
      img.decode().then(() => resolve()).catch(() => resolve())
    } else {
      img.onload = () => resolve()
      img.onerror = () => resolve()
    }
  })
}

function whenIdle(run: () => void) {
  if (typeof window.requestIdleCallback === "function") {
    window.requestIdleCallback(run, { timeout: 2000 })
  } else {
    window.setTimeout(run, 600)
  }
}

/** Idempotent — safe under StrictMode double-invoke and multiple mounts. */
export function startSitePreload() {
  if (started || typeof window === "undefined") return
  if (getPerformanceTier() === "lite") return
  started = true

  whenIdle(() => {
    const tasks: Array<Promise<unknown>> = []
    let done = 0

    const track = (work: Promise<unknown>) => {
      tasks.push(work)
      void work.catch(() => {}).then(() => {
        done += 1
        // tasks.length is final here — every track() runs synchronously first.
        state = { progress: done / tasks.length, ready: done >= tasks.length }
      })
    }

    // /process essentials first, then its code, then the rest of the imagery.
    GLB_URLS.forEach((url) =>
      track(fetch(url).then((response) => response.arrayBuffer()))
    )
    PROCESS_IMAGES.forEach((src) => track(loadImage(src)))
    PORTFOLIO_SHOT_URLS.forEach((src) => track(loadImage(src)))
    CHUNK_LOADERS.forEach((load) => track(load()))
    SECONDARY_IMAGES.forEach((src) => track(loadImage(src)))

    void Promise.allSettled(tasks).then(() => {
      state = { progress: 1, ready: true }
    })
  })
}

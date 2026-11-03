/** Coarse device-capability heuristics for dialing 3D quality up or down. */

export type PerformanceTier = "full" | "balanced" | "lite"

const MOBILE_QUERY = "(max-width: 767px), (pointer: coarse) and (max-width: 1023px)"

export type GpuTier = "weak" | "mid" | "strong"

let cachedGpuTier: GpuTier | null = null

function classifyRenderer(r: string): GpuTier {
  if (!r) return "mid" // renderer hidden (hardened browser) — neutral default

  // Software rasterizers / no real acceleration.
  if (/swiftshader|llvmpipe|softpipe|microsoft basic|\bwarp\b|software/.test(r)) {
    return "weak"
  }
  // Apple Silicon: Pro / Max / Ultra are strong; the base chips (and Safari's
  // masked "Apple GPU") are solid mid-range — not weak, but not full-tier.
  if (/apple/.test(r)) return /pro|max|ultra/.test(r) ? "strong" : "mid"
  // Discrete NVIDIA, and discrete AMD (Radeon RX / Pro / FirePro).
  if (/nvidia|geforce|\brtx\b|\bgtx\b|quadro|radeon rx|radeon pro|firepro/.test(r)) {
    return "strong"
  }
  // Any other AMD/Radeon is an integrated APU ("Radeon Graphics" / Vega, as in
  // HP EliteBook-class Ryzen laptops) — weak for the stacked 3D scenes.
  if (/amd|radeon/.test(r)) return "weak"
  // Intel: Iris / Arc are capable mids; UHD / HD and older integrated are weak.
  if (/intel/.test(r)) return /iris|\barc\b/.test(r) ? "mid" : "weak"
  // Unknown renderer → neutral mid.
  return "mid"
}

/**
 * Classify the GPU as weak / mid / strong from its WebGL renderer string, so the
 * quality tier scales with graphics power, not just CPU/RAM/viewport:
 *   - weak   → integrated Intel (UHD/HD), software, no WebGL → lite tier
 *   - mid    → base Apple Silicon, Intel Iris/Arc, AMD APUs  → capped at balanced
 *   - strong → discrete NVIDIA/AMD, Apple Pro/Max/Ultra      → full tier eligible
 * The probe context is created once, cached, and released immediately so it
 * never holds a live WebGL context.
 */
export function getGpuTier(): GpuTier {
  if (cachedGpuTier !== null) return cachedGpuTier
  if (typeof document === "undefined") return "mid"
  try {
    const canvas = document.createElement("canvas")
    const gl = (canvas.getContext("webgl") ||
      canvas.getContext("experimental-webgl")) as WebGLRenderingContext | null
    if (!gl) {
      cachedGpuTier = "weak" // no WebGL at all — nothing to lean on
      return cachedGpuTier
    }
    const debug = gl.getExtension("WEBGL_debug_renderer_info")
    const renderer = debug
      ? String(gl.getParameter(debug.UNMASKED_RENDERER_WEBGL) ?? "")
      : ""
    gl.getExtension("WEBGL_lose_context")?.loseContext()
    cachedGpuTier = classifyRenderer(renderer.toLowerCase())
    return cachedGpuTier
  } catch {
    cachedGpuTier = "mid"
    return cachedGpuTier
  }
}

/** A GPU too weak for the stacked 3D scenes — folds into the lite tier. */
export function isWeakGpu(): boolean {
  return getGpuTier() === "weak"
}

export function isLowEndDevice(): boolean {
  if (typeof navigator === "undefined") return false
  const nav = navigator as Navigator & { deviceMemory?: number }
  const cores = nav.hardwareConcurrency ?? 8
  const memory = nav.deviceMemory ?? 8
  const coarse =
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(pointer: coarse)").matches
  // A weak GPU drags the stacked WebGL scenes down even with plenty of CPU/RAM,
  // so fold it into "low end": these machines drop to the lite tier (and the
  // process-page blur is disabled) exactly like phones do.
  return cores <= 4 || memory <= 4 || (coarse && cores <= 6) || isWeakGpu()
}

export function isMobileViewport(): boolean {
  if (typeof window === "undefined") return false
  return window.matchMedia(MOBILE_QUERY).matches
}

export function getPerformanceTier(): PerformanceTier {
  // Phone viewports always use the lightweight scene. Hardware-concurrency and
  // GPU strings exposed by emulators describe the host machine, not the phone,
  // and previously promoted mobile PageSpeed runs to the expensive tier.
  if (isMobileViewport()) return "lite"
  if (isLowEndDevice()) return "lite"
  if (typeof window !== "undefined" && window.matchMedia("(max-width: 1023px)").matches) {
    return "balanced"
  }
  // A mid-tier GPU (base Apple Silicon, Intel Iris/Arc, AMD APU) can't sustain
  // the full desktop stack — cap it at balanced. Full is for strong GPUs only.
  if (getGpuTier() === "mid") return "balanced"
  return "full"
}

/**
 * A genuinely powerful desktop — many CPU threads + plenty of RAM, on the full
 * (desktop, fine-pointer) tier. Used to gate the most expensive eye-candy that
 * we only want to pay for when the machine can clearly take it (e.g. logo
 * supersampling). `deviceMemory` is capped at 8 by browsers for privacy and is
 * absent outside Chromium, so we treat "absent" as the top bucket and lean on
 * the high core count instead.
 */
export function isHighEndDevice(): boolean {
  if (typeof navigator === "undefined") return false
  if (getPerformanceTier() !== "full") return false
  const nav = navigator as Navigator & { deviceMemory?: number }
  const cores = nav.hardwareConcurrency ?? 0
  const memory = nav.deviceMemory ?? 8
  return cores >= 16 && memory >= 8
}

/** Apply tier class on <html> — call once at boot. */
export function applyPerformanceTierClass() {
  if (typeof document === "undefined") return
  const tier = getPerformanceTier()
  document.documentElement.classList.toggle("lite", tier === "lite")
  document.documentElement.dataset.perfTier = tier
}

/**
 * Upper bound for a secondary-scene Canvas `dpr`. These run while the page is
 * scrolling/animating and are usually small or motion-blurred, so they don't
 * need the device's full pixel ratio — capping here is the cheapest win on
 * weaker GPUs. PerformanceMonitor scales within [1, this] at runtime.
 */
export function maxDpr(): number {
  const tier = getPerformanceTier()
  const dpr = typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1
  if (tier === "lite") return Math.min(Math.max(dpr, 1), 1.5)
  if (tier === "balanced") return Math.min(Math.max(dpr, 1.25), 1.8)
  return Math.min(Math.max(dpr, 1.35), 2.1)
}

/**
 * Lower bound for a secondary-scene Canvas `dpr` — how far AdaptiveQuality may
 * drop the render resolution when a scene can't hold frame rate. On weaker tiers
 * we allow *sub-native* rendering (below devicePixelRatio 1): the scenes are
 * small and animated so the softness is hard to notice, and on an integrated GPU
 * (e.g. AMD Vega laptops) cutting fill-rate is the single biggest win. This only
 * kicks in under measured load, so capable machines stay sharp.
 */
export function sceneDprFloor(): number {
  const tier = getPerformanceTier()
  if (tier === "lite") return 1
  if (tier === "balanced") return 1.12
  return 1.2
}

/**
 * Logo canvas — the brand centerpiece, and the only canvas on the hero, so it
 * can afford a higher budget. The `Math.max(dpr, …)` floor supersamples on
 * low-DPI (devicePixelRatio === 1) monitors, which is what kills the jagged
 * edges on the extruded letters. Lite devices stay at 1.
 */
export function logoCanvasDpr(highQuality: boolean): number {
  const tier = getPerformanceTier()
  const dpr = typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1
  // The canvas covers the full viewport, so high phone DPR values multiply the
  // cost of every shader pass. The logo remains crisp at 1.5x without rendering
  // several million pixels per frame on mobile GPUs.
  if (tier === "lite") return Math.min(Math.max(dpr, 1), highQuality ? 1.5 : 1.35)
  if (tier === "balanced") return Math.min(Math.max(dpr, 1.5), highQuality ? 2 : 1.8)
  return Math.min(Math.max(dpr, 2), highQuality ? 2.9 : 2.45)
}

/**
 * The `dpr` prop for the hero logo <Canvas>.
 *
 * When the logo is the page centerpiece we pass a *single number*, so the
 * renderer supersamples — it renders the logo at that ratio even when it's
 * above the monitor's native `devicePixelRatio`, which is what actually smooths
 * the extruded letter edges on low-DPI screens.
 *
 * This applies on every performance tier while `highQuality` is requested; the
 * tier-specific caps above still keep the GPU budget appropriate for the device.
 * Smaller docked instances can use a range and avoid unnecessary fill-rate.
 */
export function logoCanvasDprProp(highQuality: boolean): number | [number, number] {
  const cap = logoCanvasDpr(highQuality)
  if (highQuality || isHighEndDevice()) return cap
  return [1, cap]
}

/**
 * MSAA is costly at a full phone pixel ratio. The hero canvas is capped well
 * below that ratio, so high-DPI phones can use it while lower-DPI/weak devices
 * retain the cheaper path.
 */
export function sceneAntialias(): boolean {
  const dpr = typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1
  return getPerformanceTier() !== "lite" || dpr >= 2
}

/**
 * Forcing the discrete GPU at full clocks ("high-performance") drains battery
 * and can thermal-throttle weak laptops. Only request it on the full tier.
 */
export function scenePowerPreference(): WebGLPowerPreference {
  return getPerformanceTier() === "full" ? "high-performance" : "default"
}

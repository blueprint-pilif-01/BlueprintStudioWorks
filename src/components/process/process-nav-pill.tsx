import { useLayoutEffect, useRef } from "react"

import { motion, useReducedMotion } from "framer-motion"

import { useLocation } from "react-router-dom"

import { ArrowLeft, Menu } from "lucide-react"

import { useLogoLayout } from "@/components/hero/logo-layout-context"

import {
  CloseIcon,
  FullscreenMenu,
  useFullscreenMenu,
} from "@/components/navigation/fullscreen-menu"

import { useProcessNavigate } from "@/hooks/use-process-navigate"

import { isLightDockedRoute, isProcessLikeRoute } from "@/lib/process-like-routes"

import {
  resolvePortfolioBackState,
  resolvePortfolioBackTarget,
} from "@/lib/portfolio-navigation"

import { measureNavPillElement } from "@/lib/nav-pill-metrics"

import { cn } from "@/lib/utils"



function smoothstep(edge0: number, edge1: number, x: number) {

  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)))

  return t * t * (3 - 2 * t)

}



function pillOpacity(morphT: number, morphDirection: "idle" | "to-process" | "to-hero") {

  if (morphDirection === "to-hero") {

    return smoothstep(0.06, 0.38, morphT)

  }

  if (morphDirection === "to-process") {

    return smoothstep(0.36, 0.48, morphT)

  }

  return morphT > 0.42 ? 1 : 0

}



function PillIconButton({

  children,

  onClick,

  ariaLabel,

  variant = "dark",

}: {

  children: React.ReactNode

  onClick: () => void

  ariaLabel: string

  variant?: "dark" | "light"

}) {

  const reduce = useReducedMotion()



  return (

    <motion.button

      type="button"

      aria-label={ariaLabel}

      onClick={onClick}

      className={cn(

        "relative flex h-10 w-10 shrink-0 items-center justify-center transition-colors sm:h-11 sm:w-11",

        variant === "light"

          ? "text-[#0f1730]/52 hover:text-[#0f1730]/88"

          : "text-white/[0.82] hover:text-white"

      )}

      whileHover={reduce ? undefined : { scale: 1.06 }}

      whileTap={{ scale: 0.94 }}

    >

      {children}

    </motion.button>

  )

}



function ProcessMenuButton({ variant = "dark" }: { variant?: "dark" | "light" }) {

  const location = useLocation()

  const go = useProcessNavigate()

  const menu = useFullscreenMenu()



  return (

    <>

      <PillIconButton

        ariaLabel={menu.open ? "Close menu" : "Open menu"}

        onClick={menu.toggle}

        variant={variant}

      >

        {menu.open ? (

          <CloseIcon className="h-5 w-5" />

        ) : (

          <Menu className="h-5 w-5" strokeWidth={1.75} />

        )}

      </PillIconButton>



      <FullscreenMenu

        open={menu.open}

        onClose={menu.close}

        onExitComplete={menu.releaseHeld}

        pathname={location.pathname}

        onNavigate={go}

        showClose

      />

    </>

  )

}



/** Floating pill navbar on process-like routes — back + logo slot + menu. */

export function ProcessNavPill() {

  const { morphT, morphDirection } = useLogoLayout()

  const location = useLocation()

  const go = useProcessNavigate()

  const pillRef = useRef<HTMLDivElement>(null)



  const onProcessLike = isProcessLikeRoute(location.pathname)
  const isPortalRoute =
    location.pathname.startsWith("/dashboard") ||
    location.pathname.startsWith("/admin") ||
    location.pathname === "/site-viewer"

  const lightPill = isLightDockedRoute(location.pathname)

  const transitioning = morphDirection !== "idle"

  const measure = !isPortalRoute && (onProcessLike || transitioning || morphT > 0.06)



  useLayoutEffect(() => {

    if (!measure) {

      measureNavPillElement(null)

      return

    }

    const el = pillRef.current

    if (!el) return



    let raf = 0
    const update = () => measureNavPillElement(el)
    const scheduleUpdate = () => {
      if (raf !== 0) return
      raf = requestAnimationFrame(() => {
        raf = 0
        update()
      })
    }

    update()



    const observer = new ResizeObserver(update)

    observer.observe(el)

    window.addEventListener("resize", scheduleUpdate)
    window.addEventListener("scroll", scheduleUpdate, { passive: true })
    window.addEventListener("orientationchange", scheduleUpdate)

    window.visualViewport?.addEventListener("resize", scheduleUpdate)
    window.visualViewport?.addEventListener("scroll", scheduleUpdate)



    return () => {

      cancelAnimationFrame(raf)
      observer.disconnect()

      window.removeEventListener("resize", scheduleUpdate)
      window.removeEventListener("scroll", scheduleUpdate)
      window.removeEventListener("orientationchange", scheduleUpdate)

      window.visualViewport?.removeEventListener("resize", scheduleUpdate)
      window.visualViewport?.removeEventListener("scroll", scheduleUpdate)

      measureNavPillElement(null)

    }

  }, [measure])



  if (!measure) return null



  const opacity = pillOpacity(morphT, morphDirection)

  const visible = opacity > 0.04

  const interactive = visible && morphT > 0.28 && morphDirection !== "to-hero"

  const portfolioBackTarget = resolvePortfolioBackTarget(location.pathname, location.state)
  const portfolioBackState = portfolioBackTarget
    ? resolvePortfolioBackState(location.pathname, location.state)
    : undefined
  const pillBackTarget = portfolioBackTarget ?? "/"
  const pillBackLabel = portfolioBackTarget ? "Back" : "Back to home"



  return (

    <div

      className="pointer-events-none fixed inset-x-0 z-40 flex justify-center px-4"

      style={{

        top: "max(0.85rem, env(safe-area-inset-top))",

        opacity: visible ? opacity : 0,

        willChange: morphDirection === "idle" ? "auto" : "opacity",

      }}

    >

      <div

        ref={pillRef}

        className={cn(

          "relative flex h-[3.2rem] w-[min(19rem,calc(100vw-2.5rem))] items-center justify-between rounded-[1.05rem] px-2.5 backdrop-blur-xl backdrop-saturate-150 sm:h-[3.3rem] sm:w-[min(24rem,calc(100vw-1.5rem))] sm:rounded-[1.1rem] sm:px-4",

          interactive ? "pointer-events-auto" : "pointer-events-none",

          lightPill

            ? "border border-[#0b1020]/[0.08] bg-[linear-gradient(180deg,rgba(255,255,255,0.92)_0%,rgba(255,255,255,0.78)_100%)] shadow-[0_8px_32px_rgba(15,23,48,0.06)] ring-1 ring-inset ring-white/80"

            : "border border-white/28 bg-[oklch(15%_0.052_256_/_0.34)] ring-1 ring-inset ring-white/10",

          !visible && "invisible"

        )}

      >

        <span

          aria-hidden

          className={cn(

            "pointer-events-none absolute inset-x-5 top-0 h-px",

            lightPill

              ? "bg-[linear-gradient(90deg,transparent,rgba(255,255,255,0.95),transparent)]"

              : "bg-[linear-gradient(90deg,transparent,rgba(255,255,255,0.5),transparent)]"

          )}

        />

        <span

          aria-hidden

          className={cn(

            "pointer-events-none absolute inset-x-14 bottom-0 h-px",

            lightPill

              ? "bg-[linear-gradient(90deg,transparent,rgba(15,23,48,0.07),transparent)]"

              : "bg-[linear-gradient(90deg,transparent,rgba(214,235,255,0.28),transparent)]"

          )}

        />



        <PillIconButton

          ariaLabel={pillBackLabel}

          onClick={() => {
            if (portfolioBackState) {
              go(pillBackTarget, [0.5, 0.5], { state: portfolioBackState })
              return
            }
            go(pillBackTarget)
          }}

          variant={lightPill ? "light" : "dark"}

        >

          <ArrowLeft className="h-5 w-5" strokeWidth={1.75} />

        </PillIconButton>



        <button
          type="button"
          aria-label="Back to home"
          onClick={() => go("/")}
          className={cn(
            "flex h-full w-[10.5rem] shrink-0 cursor-pointer items-center justify-center rounded-lg sm:w-[7.5rem] md:w-[8rem]",
            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500/40"
          )}
        />



        <ProcessMenuButton variant={lightPill ? "light" : "dark"} />

      </div>

    </div>

  )

}

import { useEffect, useRef, type ReactNode } from "react"
import { useLocation, useNavigate } from "react-router-dom"
import { motion, useReducedMotion, useSpring, type MotionValue } from "framer-motion"
import { useLogoIntro } from "@/components/hero/logo-intro-context"
import { useLogoLayout } from "@/components/hero/logo-layout-context"
import { useLogoNavAnchors } from "@/components/hero/use-logo-nav-anchors"
import {
  FullscreenMenu,
  HamburgerIcon,
  MENU_LINKS,
  useFullscreenMenu,
} from "@/components/navigation/fullscreen-menu"
import { NavGlassButton } from "@/components/navigation/nav-glass-button"
import {
  preloadPageTransitionRuntime,
  usePageTransition,
} from "@/components/navigation/page-transition-context"
import {
  isBlueprintTransition,
  useProcessNavigate,
} from "@/hooks/use-process-navigate"
import { cn } from "@/lib/utils"
import { startPortfolioWarmup } from "@/lib/portfolio-shots"

const NAV_ITEMS = [
  {
    label: "The Process",
    mobileLabel: "The Process",
    to: "/process",
    anchor: "process" as const,
  },
  {
    label: "My Work",
    mobileLabel: "My Work",
    to: "/portfolio",
    anchor: "center" as const,
  },
  {
    label: "Contact",
    mobileLabel: "Contact",
    to: "/contact",
    accent: "contact" as const,
    anchor: "contact" as const,
  },
] as const

const BUTTON_WIDTH_DESKTOP = "lg:w-[min(14rem,34vw)]"
/** Max width per button in the compact row — (viewport − padding − gaps) / 3 */
const BUTTON_SLOT_MOBILE = "max-w-[calc((100vw-1rem-1.5rem)/3)]"
const DESKTOP_NAV_X_SPREAD = 36

const ease = [0.16, 1, 0.3, 1] as const
const anchorSpring = { stiffness: 260, damping: 34, mass: 0.45 } as const

function useSmoothCoordinate(
  value: number,
  active: boolean,
  reduceMotion: boolean | null
) {
  const smoothValue = useSpring(value, anchorSpring)
  const initializedRef = useRef(false)

  useEffect(() => {
    if (!active) {
      initializedRef.current = false
      return
    }

    if (!initializedRef.current || reduceMotion) {
      smoothValue.jump(value)
      initializedRef.current = true
      return
    }

    smoothValue.set(value)
  }, [active, reduceMotion, smoothValue, value])

  return smoothValue
}

function SmoothMobileRow({
  y,
  active,
  children,
}: {
  y: number
  active: boolean
  children: ReactNode
}) {
  const reduceMotion = useReducedMotion()
  const smoothY = useSmoothCoordinate(y, active, reduceMotion)

  return (
    <motion.div
      className={cn(
        "pointer-events-auto absolute inset-x-0 top-0 mx-auto flex w-full max-w-[32rem] items-stretch justify-center gap-3 px-2 lg:hidden",
        active ? "" : "invisible"
      )}
      style={{ y: smoothY }}
    >
      {children}
    </motion.div>
  )
}

function SmoothDesktopSlot({
  x,
  y,
  active,
  children,
}: {
  x: number
  y: number
  active: boolean
  children: ReactNode
}) {
  const reduceMotion = useReducedMotion()
  const smoothX = useSmoothCoordinate(x, active, reduceMotion)
  const smoothY = useSmoothCoordinate(y, active, reduceMotion)

  return (
    <motion.div
      className={cn(
        "pointer-events-auto absolute left-0 top-0 hidden lg:block",
        active ? "" : "invisible"
      )}
      style={{ x: smoothX, y: smoothY } as { x: MotionValue<number>; y: MotionValue<number> }}
    >
      <div className={cn("-translate-x-1/2", BUTTON_WIDTH_DESKTOP)}>{children}</div>
    </motion.div>
  )
}

function useHeroNavigate() {
  const location = useLocation()
  const navigate = useNavigate()
  const reducedMotion = useReducedMotion()
  const { startTransition, isTransitioning } = usePageTransition()
  const goBlueprint = useProcessNavigate()

  return (to: string, origin?: [number, number]) => {
    if (location.pathname === to || isTransitioning) return

    if (isBlueprintTransition(location.pathname, to)) {
      goBlueprint(to)
      return
    }

    if (reducedMotion) {
      navigate(to)
      return
    }

    startTransition({
      to,
      from: location.pathname,
      origin: origin ?? [0.5, 0.5],
      onNavigate: () => navigate(to),
    })
  }
}

function FloatingShell({
  children,
  delay = 0,
}: {
  children: ReactNode
  delay?: number
}) {
  const reduce = useReducedMotion()

  return (
    <motion.div
      className="relative w-full"
      initial={reduce ? false : { opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.85, delay, ease }}
    >
      {children}
    </motion.div>
  )
}

function HeroFloatingNav({ visible }: { visible: boolean }) {
  const location = useLocation()
  const go = useHeroNavigate()
  const anchors = useLogoNavAnchors()
  const show = visible && anchors.ready
  const rowY = anchors.contact.y

  const renderButton = (
    item: (typeof NAV_ITEMS)[number],
    index: number,
    variant: "mobile" | "desktop"
  ) => (
    <FloatingShell delay={index * 0.12}>
      <NavGlassButton
        label={variant === "mobile" ? item.mobileLabel : item.label}
        size="hero"
        accent={"accent" in item ? item.accent : undefined}
        active={location.pathname === item.to}
        onPress={() => {
          if (item.to === "/portfolio") startPortfolioWarmup()
          go(item.to)
        }}
        onIntent={() => {
          void preloadPageTransitionRuntime()
        }}
        className="w-full"
      />
    </FloatingShell>
  )

  return (
    <nav
      aria-label="Primary"
      className={cn(
        "pointer-events-none fixed inset-0 z-30 transition-opacity duration-700 ease-out",
        show ? "opacity-100" : "opacity-0"
      )}
    >
      {/* Phone + tablet — compact equal-width row, never overlaps */}
      <SmoothMobileRow y={rowY} active={show}>
        {NAV_ITEMS.map((item, index) => (
          <div key={item.to} className={cn("min-w-0 flex-1", BUTTON_SLOT_MOBILE)}>
            {renderButton(item, index, "mobile")}
          </div>
        ))}
      </SmoothMobileRow>

      {/* Desktop — anchored to logo geometry */}
      {NAV_ITEMS.map((item, index) => {
        const point = anchors[item.anchor]
        const spread =
          item.anchor === "process"
            ? -DESKTOP_NAV_X_SPREAD
            : item.anchor === "contact"
              ? DESKTOP_NAV_X_SPREAD
              : 0
        return (
          <SmoothDesktopSlot
            key={`${item.to}-desktop`}
            x={point.x + spread}
            y={point.y}
            active={show}
          >
            {renderButton(item, index, "desktop")}
          </SmoothDesktopSlot>
        )
      })}
    </nav>
  )
}

function HeroMenuButton({ visible }: { visible: boolean }) {
  const location = useLocation()
  const go = useHeroNavigate()
  const reduce = useReducedMotion()
  const menu = useFullscreenMenu()

  useEffect(() => {
    if (menu.open) {
      startPortfolioWarmup()
      void preloadPageTransitionRuntime()
    }
  }, [menu.open])

  return (
    <>
      <div
        className={cn(
          "fixed transition-opacity duration-700 ease-out",
          "right-[max(1rem,env(safe-area-inset-right))] top-[max(1rem,env(safe-area-inset-top))]",
          menu.elevated ? "z-[110]" : "z-40",
          visible || menu.elevated
            ? "pointer-events-auto opacity-100"
            : "pointer-events-none opacity-0"
        )}
      >
        <FloatingShell delay={0.05}>
          <motion.button
            type="button"
            aria-label={menu.open ? "Close menu" : "Open menu"}
            aria-expanded={menu.open}
            onClick={menu.toggle}
            className="relative flex items-center justify-center p-2.5 text-[#0f1730] sm:p-3"
            whileHover={reduce ? undefined : { scale: 1.04 }}
            whileTap={{ scale: 0.97 }}
          >
            <HamburgerIcon open={menu.open} reduce={!!reduce} />
          </motion.button>
        </FloatingShell>
      </div>

      <FullscreenMenu
        open={menu.open}
        onClose={menu.close}
        onExitComplete={menu.releaseHeld}
        links={MENU_LINKS}
        pathname={location.pathname}
        onNavigate={go}
      />
    </>
  )
}

export function HeroChrome() {
  const { phase } = useLogoIntro()
  const { morphT } = useLogoLayout()
  const visible = phase === "complete" && morphT < 0.04

  return (
    <>
      <HeroMenuButton visible={visible} />
      <HeroFloatingNav visible={visible} />
    </>
  )
}

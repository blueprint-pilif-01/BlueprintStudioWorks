import { useEffect, useRef, useState } from "react"
import { createPortal } from "react-dom"
import { AnimatePresence, motion, useReducedMotion } from "framer-motion"
import { useLocation } from "react-router-dom"
import { cn } from "@/lib/utils"
import { startPortfolioWarmup } from "@/lib/portfolio-shots"

export type MenuLink = { label: string; to: string }

export const MENU_LINKS: MenuLink[] = [
  { label: "Home", to: "/" },
  { label: "The Process", to: "/process" },
  { label: "My Work", to: "/portfolio" },
  { label: "Contact", to: "/contact" },
  { label: "Pricing", to: "/pricing" },
  { label: "The Blueprint", to: "/login" },
]

const ease = [0.16, 1, 0.3, 1] as const
export const menuEase = [0.22, 1, 0.36, 1] as const
export const menuCloseEase = [0.5, 0, 0.12, 1] as const
const MENU_OPEN_MS = 0.72
const MENU_CLOSE_MS = 0.5
const MENU_LINK_EXIT_MS = 0.3

const menuItemVariants = {
  rest: {},
  hover: {
    transition: { staggerChildren: 0.035, delayChildren: 0.01 },
  },
}

const menuIndexVariants = {
  rest: { x: 0, opacity: 0.38 },
  hover: {
    x: 8,
    opacity: 0.72,
    transition: { duration: 0.38, ease: menuEase },
  },
}

const menuLabelVariants = {
  rest: { x: 0 },
  hover: {
    x: 12,
    transition: { type: "spring" as const, stiffness: 380, damping: 28, mass: 0.82 },
  },
}

const menuUnderlineVariants = {
  rest: (active: boolean) => ({
    scaleX: active ? 1 : 0,
    opacity: active ? 1 : 0.85,
  }),
  hover: {
    scaleX: 1,
    opacity: 1,
    transition: { type: "spring" as const, stiffness: 420, damping: 32, mass: 0.75 },
  },
}

function MenuNavItem({
  link,
  index,
  active,
  reduce,
  onClose,
  onNavigate,
}: {
  link: MenuLink
  index: number
  active: boolean
  reduce: boolean | null
  onClose: () => void
  onNavigate: (to: string) => void
}) {
  const hoverEnabled = !reduce

  return (
    <motion.li
      variants={{
        hidden: reduce ? { opacity: 0 } : { opacity: 0, y: 32 },
        show: {
          opacity: 1,
          y: 0,
          transition: { duration: 0.58, ease: menuEase },
        },
        exit: {
          opacity: 0,
          y: 14,
          transition: { duration: MENU_LINK_EXIT_MS, ease: menuCloseEase },
        },
      }}
    >
      <motion.button
        type="button"
        initial="rest"
        animate="rest"
        whileHover={hoverEnabled ? "hover" : undefined}
        variants={menuItemVariants}
        onMouseEnter={() => {
          if (link.to === "/portfolio") startPortfolioWarmup()
        }}
        onClick={() => {
          if (link.to === "/portfolio") startPortfolioWarmup()
          onClose()
          onNavigate(link.to)
        }}
        className="group relative w-full py-2 text-left sm:py-3"
      >
        <motion.span
          variants={hoverEnabled ? menuIndexVariants : undefined}
          className="mb-1 block font-mono text-[0.65rem] uppercase tracking-[0.28em] text-[#0b1020] sm:text-[0.7rem]"
        >
          {String(index + 1).padStart(2, "0")}
        </motion.span>

        <span className="relative inline-block">
          <motion.span
            variants={hoverEnabled ? menuLabelVariants : undefined}
            className={cn(
              "relative inline-block font-display text-[clamp(2.35rem,9.5vw,4.75rem)] font-normal leading-[0.95] tracking-[-0.03em] transition-colors duration-300",
              active ? "text-[#0b1020]" : "text-[#0b1020]/72 group-hover:text-[#0b1020]"
            )}
          >
            {link.label}
            <motion.span
              custom={active}
              variants={hoverEnabled ? menuUnderlineVariants : undefined}
              className="absolute -bottom-1 left-0 h-[3px] w-full origin-left rounded-full bg-[#0b1020]"
              aria-hidden
            />
          </motion.span>
        </span>
      </motion.button>
    </motion.li>
  )
}

/** Shared open/held/escape/route-close state for the fullscreen menu. */
export function useFullscreenMenu() {
  const [open, setOpen] = useState(false)
  const [held, setHeld] = useState(false)
  const location = useLocation()

  useEffect(() => {
    setOpen(false)
  }, [location.pathname])

  useEffect(() => {
    if (open) setHeld(true)
  }, [open])

  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false)
    }
    document.addEventListener("keydown", onKey)
    return () => document.removeEventListener("keydown", onKey)
  }, [open])

  return {
    open,
    held,
    elevated: open || held,
    toggle: () => setOpen((value) => !value),
    close: () => setOpen(false),
    releaseHeld: () => setHeld(false),
  }
}

/** Perfectly centered X — two bars rotated from the same origin. */
export function CloseIcon({ className }: { className?: string }) {
  const bar =
    "absolute left-1/2 top-1/2 block h-[2px] w-[18px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-current sm:h-[2.25px] sm:w-[20px]"

  return (
    <span className={cn("relative block h-5 w-5", className)} aria-hidden>
      <span className={cn(bar, "rotate-45")} />
      <span className={cn(bar, "-rotate-45")} />
    </span>
  )
}

/** Bold three-line icon — equal gaps, morphs to X when open. */
export function HamburgerIcon({ open, reduce }: { open: boolean; reduce: boolean }) {
  const transition = reduce
    ? { duration: 0 }
    : { duration: open ? 0.5 : 0.44, ease: open ? menuEase : menuCloseEase }

  const barClass =
    "absolute left-0 right-0 block h-[2.5px] origin-center rounded-full bg-[linear-gradient(90deg,#0a1228_0%,#0f1730_48%,#0a1228_100%)] shadow-[0_0.5px_0_rgba(255,255,255,0.35)] sm:h-[3px]"

  return (
    <span
      className="relative block h-[22px] w-[58px] sm:h-[26px] sm:w-[66px]"
      aria-hidden
    >
      <motion.span
        className={barClass}
        animate={
          open
            ? { top: "50%", bottom: "auto", y: "-50%", rotate: 45 }
            : { top: 0, bottom: "auto", y: 0, rotate: 0 }
        }
        transition={transition}
      />
      <motion.span
        className={barClass}
        animate={
          open
            ? { top: "50%", y: "-50%", opacity: 0, scaleX: 0.12 }
            : { top: "50%", y: "-50%", opacity: 1, scaleX: 1 }
        }
        transition={transition}
      />
      <motion.span
        className={barClass}
        animate={
          open
            ? { top: "50%", bottom: "auto", y: "-50%", rotate: -45 }
            : { top: "auto", bottom: 0, y: 0, rotate: 0 }
        }
        transition={transition}
      />
    </span>
  )
}

/** Full-screen circular-reveal menu. Shared by the home chrome and process pill. */
export function FullscreenMenu({
  open,
  onClose,
  onExitComplete,
  links = MENU_LINKS,
  pathname,
  onNavigate,
  showClose = false,
}: {
  open: boolean
  onClose: () => void
  onExitComplete: () => void
  links?: MenuLink[]
  pathname: string
  onNavigate: (to: string) => void
  /** Render a self-contained close button (for openers that sit behind the menu). */
  showClose?: boolean
}) {
  const reduce = useReducedMotion()
  const scrollLockRef = useRef<string | null>(null)

  useEffect(() => {
    if (!open) return
    scrollLockRef.current = document.body.style.overflow
    document.body.style.overflow = "hidden"
    return () => {
      if (scrollLockRef.current !== null) {
        document.body.style.overflow = scrollLockRef.current
        scrollLockRef.current = null
      }
    }
  }, [open])

  const handleExitComplete = () => {
    if (scrollLockRef.current !== null) {
      document.body.style.overflow = scrollLockRef.current
      scrollLockRef.current = null
    }
    onExitComplete()
  }

  if (typeof document === "undefined") return null

  const origin =
    "calc(100% - max(1.75rem, env(safe-area-inset-right))) max(1.75rem, env(safe-area-inset-top))"

  return createPortal(
    <AnimatePresence onExitComplete={handleExitComplete}>
      {open ? (
        <motion.div
          key="hero-menu"
          role="dialog"
          aria-modal="true"
          aria-label="Site menu"
          className="fixed inset-0 z-[100] overflow-hidden [will-change:clip-path]"
          initial={reduce ? false : { clipPath: `circle(0% at ${origin})` }}
          animate={{
            clipPath: "circle(160% at 50% 45%)",
            transition: { duration: reduce ? 0.15 : MENU_OPEN_MS, ease: menuEase },
          }}
          exit={{
            clipPath: `circle(0% at ${origin})`,
            transition: { duration: reduce ? 0.15 : MENU_CLOSE_MS, ease: menuCloseEase },
          }}
        >
          <div className="absolute inset-0 bg-[#eef1f8]">
            <div
              className="pointer-events-none absolute inset-0 opacity-90"
              style={{
                background: `
                  radial-gradient(70vw 70vw at 18% 12%, rgba(191, 238, 252, 0.55) 0%, transparent 58%),
                  radial-gradient(65vw 65vw at 88% 78%, rgba(246, 214, 236, 0.45) 0%, transparent 62%),
                  linear-gradient(165deg, #f4f6fb 0%, #e8edf7 48%, #f0f3f9 100%)
                `,
              }}
            />
            <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(rgba(11,16,32,0.04)_1px,transparent_1px),linear-gradient(90deg,rgba(11,16,32,0.04)_1px,transparent_1px)] bg-[size:48px_48px] [mask-image:radial-gradient(ellipse_at_center,black_20%,transparent_78%)]" />
          </div>

          {showClose ? (
            <motion.button
              type="button"
              aria-label="Close menu"
              onClick={onClose}
              className="group absolute right-[max(1.25rem,env(safe-area-inset-right))] top-[max(1.25rem,env(safe-area-inset-top))] z-20 grid h-12 w-12 place-items-center rounded-full border border-[#0b1020]/12 bg-white/75 text-[#0b1020] shadow-[0_10px_28px_-14px_rgba(11,16,32,0.5),inset_0_1px_0_rgba(255,255,255,0.9)] backdrop-blur-md transition-colors hover:bg-white"
              initial={reduce ? false : { opacity: 0, scale: 0.7, rotate: -45 }}
              animate={{
                opacity: 1,
                scale: 1,
                rotate: 0,
                transition: { delay: reduce ? 0 : 0.3, duration: 0.45, ease: menuEase },
              }}
              exit={{
                opacity: 0,
                scale: 0.8,
                transition: { duration: 0.18, ease: menuCloseEase },
              }}
              whileHover={reduce ? undefined : { scale: 1.07 }}
              whileTap={{ scale: 0.92 }}
            >
              <CloseIcon className="text-[#0b1020]/70 transition-colors group-hover:text-[#0b1020]" />
            </motion.button>
          ) : null}

          <motion.nav
            className="relative z-10 flex h-full flex-col justify-center px-[max(1.5rem,env(safe-area-inset-left))] pb-[max(2rem,env(safe-area-inset-bottom))] pt-[max(5.5rem,env(safe-area-inset-top))] sm:px-12 md:px-16 lg:px-20"
            aria-label="Site"
            initial={reduce ? false : "hidden"}
            animate="show"
            exit="exit"
            variants={{
              hidden: {},
              show: {
                transition: {
                  staggerChildren: reduce ? 0 : 0.07,
                  delayChildren: reduce ? 0 : 0.26,
                },
              },
              exit: {
                transition: {
                  staggerChildren: reduce ? 0 : 0.025,
                  staggerDirection: -1,
                },
              },
            }}
          >
            <ul className="flex flex-col gap-1 sm:gap-2">
              {links.map((link, index) => (
                <MenuNavItem
                  key={link.to}
                  link={link}
                  index={index}
                  active={pathname === link.to}
                  reduce={reduce}
                  onClose={onClose}
                  onNavigate={onNavigate}
                />
              ))}
            </ul>

            <motion.div
              className="mt-10 flex flex-row items-center justify-between gap-6 sm:mt-14"
              variants={{
                hidden: { opacity: 0, y: 10 },
                show: {
                  opacity: 1,
                  y: 0,
                  transition: { duration: 0.48, ease, delay: reduce ? 0 : 0.1 },
                },
                exit: {
                  opacity: 0,
                  y: 8,
                  transition: { duration: MENU_LINK_EXIT_MS, ease: menuCloseEase },
                },
              }}
            >
              <p className="min-w-0 text-[0.9rem] leading-relaxed text-[#0b1020]/48 sm:text-[0.95rem]">
                Sites that stand out.
              </p>
              <div className="flex shrink-0 flex-wrap items-center justify-end gap-x-3 gap-y-1 font-sans text-[0.68rem] font-medium uppercase tracking-[0.14em]">
                <button
                  type="button"
                  onClick={() => onNavigate("/terms")}
                  className="text-[#0b1020]/42 transition-colors hover:text-[#0b1020]/78"
                >
                  Terms & Conditions
                </button>
                <span aria-hidden className="text-[#0b1020]/22">
                  ·
                </span>
                <button
                  type="button"
                  onClick={() => onNavigate("/privacy")}
                  className="text-[#0b1020]/42 transition-colors hover:text-[#0b1020]/78"
                >
                  Privacy Policy
                </button>
              </div>
            </motion.div>
          </motion.nav>
        </motion.div>
      ) : null}
    </AnimatePresence>,
    document.body
  )
}

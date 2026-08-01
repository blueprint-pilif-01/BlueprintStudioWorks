import { useEffect, useState } from "react"
import { createPortal } from "react-dom"
import { useLocation } from "react-router-dom"
import { AnimatePresence, motion, useReducedMotion } from "framer-motion"
import { ArrowLeft, Menu, X } from "lucide-react"
import { useLogoLayout } from "@/components/hero/logo-layout-context"
import { useProcessNavigate } from "@/hooks/use-process-navigate"
import { cn } from "@/lib/utils"
import { MENU_LINKS } from "@/components/navigation/fullscreen-menu"

const ease = [0.16, 1, 0.3, 1] as const

function ProcessGlassCircle({
  children,
  onClick,
  ariaLabel,
  className,
}: {
  children: React.ReactNode
  onClick: () => void
  ariaLabel: string
  className?: string
}) {
  const reduce = useReducedMotion()

  return (
    <motion.button
      type="button"
      aria-label={ariaLabel}
      onClick={onClick}
      className={cn(
        "relative isolate flex h-12 w-12 items-center justify-center overflow-hidden rounded-full border border-white/35 bg-white/12 p-0 text-white shadow-[0_8px_28px_-8px_rgba(0,0,0,0.35)] backdrop-blur-md sm:h-[3.25rem] sm:w-[3.25rem]",
        className
      )}
      whileHover={reduce ? undefined : { y: -2, scale: 1.03 }}
      whileTap={{ scale: 0.96 }}
    >
      <span
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 h-[42%] rounded-t-full bg-[linear-gradient(180deg,rgba(255,255,255,0.35)_0%,rgba(255,255,255,0)_100%)]"
      />
      <span className="relative z-10">{children}</span>
    </motion.button>
  )
}

function ProcessMenuButton() {
  const [open, setOpen] = useState(false)
  const location = useLocation()
  const go = useProcessNavigate()
  const reduce = useReducedMotion()

  useEffect(() => {
    setOpen(false)
  }, [location.pathname])

  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false)
    }
    document.addEventListener("keydown", onKey)
    return () => document.removeEventListener("keydown", onKey)
  }, [open])

  return (
    <>
      <ProcessGlassCircle
        ariaLabel={open ? "Close menu" : "Open menu"}
        onClick={() => setOpen((value) => !value)}
      >
        {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
      </ProcessGlassCircle>

      {typeof document !== "undefined"
        ? createPortal(
            <AnimatePresence>
              {open ? (
                <>
                  <motion.button
                    type="button"
                    aria-label="Close menu"
                    className="fixed inset-0 z-[90] bg-[#0a1e3f]/35 backdrop-blur-[2px]"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.25 }}
                    onClick={() => setOpen(false)}
                  />
                  <motion.div
                    role="dialog"
                    aria-modal="true"
                    aria-label="Site menu"
                    className="fixed z-[95] w-[min(18rem,calc(100vw-2rem))] overflow-hidden rounded-[1.75rem] border border-white/25 bg-[linear-gradient(180deg,rgba(12,36,78,0.94)_0%,rgba(8,28,58,0.88)_100%)] p-2 shadow-[0_24px_60px_-20px_rgba(0,0,0,0.45)] backdrop-blur-xl"
                    style={{
                      right: "max(1rem, env(safe-area-inset-right))",
                      top: "calc(max(1rem, env(safe-area-inset-top)) + 3.75rem)",
                    }}
                    initial={reduce ? false : { opacity: 0, y: -10, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -8, scale: 0.98 }}
                    transition={{ duration: 0.28, ease }}
                  >
                    <ul className="flex flex-col gap-1 p-1">
                      {MENU_LINKS.map((link) => (
                        <li key={link.to}>
                          <button
                            type="button"
                            onClick={() => {
                              setOpen(false)
                              go(link.to)
                            }}
                            className={cn(
                              "hero-tagline w-full rounded-2xl px-4 py-3 text-left text-[0.95rem] transition-colors",
                              location.pathname === link.to
                                ? "bg-white/12 text-white"
                                : "text-white/78 hover:bg-white/8 hover:text-white"
                            )}
                          >
                            {link.label}
                          </button>
                        </li>
                      ))}
                    </ul>
                  </motion.div>
                </>
              ) : null}
            </AnimatePresence>,
            document.body
          )
        : null}
    </>
  )
}

export function ProcessChrome() {
  const { morphT } = useLogoLayout()
  const go = useProcessNavigate()
  const reduce = useReducedMotion()
  const location = useLocation()

  const onProcess = location.pathname === "/process"
  const show = onProcess && morphT > 0.55

  return (
    <>
      <motion.div
        className={cn(
          "fixed z-40",
          "left-[max(1rem,env(safe-area-inset-left))] top-[max(1rem,env(safe-area-inset-top))]",
          show ? "pointer-events-auto" : "pointer-events-none"
        )}
        initial={false}
        animate={{ opacity: show ? 1 : 0, y: show ? 0 : -8 }}
        transition={{ duration: 0.55, ease }}
      >
        <ProcessGlassCircle ariaLabel="Back to home" onClick={() => go("/")}>
          <ArrowLeft className="h-5 w-5" />
        </ProcessGlassCircle>
      </motion.div>

      <motion.div
        className={cn(
          "fixed z-40",
          "right-[max(1rem,env(safe-area-inset-right))] top-[max(1rem,env(safe-area-inset-top))]",
          show ? "pointer-events-auto" : "pointer-events-none"
        )}
        initial={false}
        animate={{ opacity: show ? 1 : 0, y: show ? 0 : -8 }}
        transition={{ duration: 0.55, delay: show && !reduce ? 0.06 : 0, ease }}
      >
        <ProcessMenuButton />
      </motion.div>
    </>
  )
}

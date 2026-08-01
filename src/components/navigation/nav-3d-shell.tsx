import { createPortal } from "react-dom"
import { useLocation, useNavigate } from "react-router-dom"
import { cn } from "@/lib/utils"
import { useReducedMotion } from "@/hooks/use-reduced-motion"
import { useLogoIntro } from "@/components/hero/logo-intro-context"
import { NavGlassButton } from "./nav-glass-button"
import { usePageTransition } from "./page-transition-context"

const PUBLIC_PATHS = new Set(["/", "/contact"])

export function Nav3DShell() {
  const location = useLocation()
  const navigate = useNavigate()
  const reducedMotion = useReducedMotion()
  const { startTransition, isTransitioning } = usePageTransition()
  const { phase: introPhase } = useLogoIntro()

  const go = (to: string) => {
    if (location.pathname === to || isTransitioning) return

    if (reducedMotion) {
      navigate(to)
      return
    }

    startTransition({
      to,
      from: location.pathname,
      origin: [0, 0],
      onNavigate: () => navigate(to),
    })
  }

  if (!PUBLIC_PATHS.has(location.pathname)) return null

  const introComplete = location.pathname !== "/" || introPhase === "complete"

  const shell = (
    <>
      <NavGlassButton
        label="the blueprint"
        ariaLabel="Go to home, the blueprint page"
        active={location.pathname === "/"}
        onPress={() => go("/")}
        className={cn(
          "fixed z-[100] transition-opacity duration-700 ease-out",
          introComplete ? "pointer-events-auto opacity-100" : "pointer-events-none opacity-0",
          "left-[max(1rem,env(safe-area-inset-left))] top-[max(1rem,env(safe-area-inset-top))]",
          "w-[min(13.5rem,42vw)] sm:w-auto"
        )}
      />

      <NavGlassButton
        label="contact"
        ariaLabel="Go to contact page"
        accent="contact"
        active={location.pathname === "/contact"}
        onPress={() => go("/contact")}
        className={cn(
          "fixed z-[100] transition-opacity duration-700 ease-out",
          introComplete ? "pointer-events-auto opacity-100" : "pointer-events-none opacity-0",
          "right-[max(1rem,env(safe-area-inset-right))] top-[max(1rem,env(safe-area-inset-top))]",
          "w-[min(9.5rem,34vw)] sm:w-auto"
        )}
      />
    </>
  )

  if (typeof window === "undefined") return null

  return createPortal(shell, document.body)
}

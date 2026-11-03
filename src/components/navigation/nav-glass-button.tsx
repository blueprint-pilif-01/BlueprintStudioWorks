import { useRef } from "react"
import { motion, useSpring } from "framer-motion"
import { cn } from "@/lib/utils"
import { useReducedMotion } from "@/hooks/use-reduced-motion"

type NavGlassButtonProps = {
  label: string
  active?: boolean
  onPress: () => void
  onIntent?: () => void
  className?: string
  ariaLabel?: string
  accent?: "default" | "contact"
  size?: "default" | "hero"
}

export function NavGlassButton({
  label,
  active,
  onPress,
  onIntent,
  className,
  ariaLabel,
  accent = "default",
  size = "default",
}: NavGlassButtonProps) {
  const ref = useRef<HTMLButtonElement>(null)
  const reducedMotion = useReducedMotion()
  const rotateX = useSpring(0, { stiffness: 280, damping: 28 })
  const rotateY = useSpring(0, { stiffness: 280, damping: 28 })

  const handlePointerMove = (event: React.PointerEvent<HTMLButtonElement>) => {
    if (reducedMotion || !ref.current) return
    const rect = ref.current.getBoundingClientRect()
    const x = (event.clientX - rect.left) / rect.width - 0.5
    const y = (event.clientY - rect.top) / rect.height - 0.5
    rotateX.set(-y * 14)
    rotateY.set(x * 16)
  }

  const resetTilt = () => {
    rotateX.set(0)
    rotateY.set(0)
  }

  return (
    <div className={cn("group/nav perspective-[1000px]", className)}>
      <span
        aria-hidden
        className={cn(
          "pointer-events-none absolute inset-x-3 -bottom-2 h-4 rounded-full bg-[#0f1730]/10 blur-lg transition-all duration-300",
          active ? "opacity-55" : "opacity-35",
          "group-hover/nav:opacity-80 group-hover/nav:scale-x-105"
        )}
      />

      <motion.button
        ref={ref}
        type="button"
        aria-label={ariaLabel ?? label}
        aria-current={active ? "page" : undefined}
        onClick={onPress}
        onPointerEnter={onIntent}
        onPointerDown={onIntent}
        onFocus={onIntent}
        onPointerMove={handlePointerMove}
        onPointerLeave={resetTilt}
        onPointerCancel={resetTilt}
        className={cn(
          "glass-button nav-glass-btn relative isolate w-full overflow-hidden font-semibold tracking-[-0.01em] text-[#0f1730]",
          size === "hero"
            ? "min-h-[1.5rem] px-1.5 text-[0.5625rem] leading-tight tracking-tight sm:min-h-[1.9rem] sm:px-3 sm:text-[0.75rem] lg:min-h-[3.9rem] lg:px-10 lg:text-lg lg:tracking-[-0.01em] lg:leading-normal"
            : "min-h-[2.75rem] px-5 text-[0.9375rem] sm:min-h-[3rem] sm:px-7 sm:text-base",
          active &&
            "border-white/80 bg-[linear-gradient(180deg,rgba(255,255,255,0.88)_0%,rgba(255,255,255,0.68)_100%)] shadow-[inset_0_1px_0_rgba(255,255,255,1),inset_0_-1px_0_rgba(15,23,48,0.05),0_8px_22px_-6px_rgba(0,208,255,0.14)]"
        )}
        style={{
          rotateX: reducedMotion ? 0 : rotateX,
          rotateY: reducedMotion ? 0 : rotateY,
          transformStyle: "preserve-3d",
        }}
        whileHover={reducedMotion ? undefined : { y: -2, scale: 1.02 }}
        whileTap={{ scale: 0.97 }}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault()
            onPress()
          }
        }}
      >
        <span
          aria-hidden
          className="pointer-events-none absolute inset-x-0 top-0 h-[42%] rounded-t-full bg-[linear-gradient(180deg,rgba(255,255,255,0.72)_0%,rgba(255,255,255,0)_100%)]"
        />

        {active ? (
          <span
            aria-hidden
            className="pointer-events-none absolute inset-0 rounded-full bg-gradient-to-r from-[#00d0ff]/12 to-[#7a5cff]/12"
          />
        ) : null}

        <span
          aria-hidden
          className={cn(
            "pointer-events-none absolute inset-0 rounded-full opacity-0 transition-opacity duration-300 group-hover/nav:opacity-100",
            accent === "contact"
              ? "bg-gradient-to-r from-[#00d0ff]/18 to-[#7a5cff]/18"
              : "bg-gradient-to-r from-[#00d0ff]/10 to-[#7a5cff]/10"
          )}
        />

        <span className="relative z-10 whitespace-nowrap">{label}</span>
      </motion.button>
    </div>
  )
}

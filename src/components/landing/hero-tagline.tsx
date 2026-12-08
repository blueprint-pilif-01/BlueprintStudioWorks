import { motion, useReducedMotion } from "framer-motion"
import { useLogoIntro } from "@/components/hero/logo-intro-context"
import { useLogoLayout } from "@/components/hero/logo-layout-context"
import { Accent } from "@/components/landing/accent"

const ease = [0.16, 1, 0.3, 1] as const

export function HeroTagline() {
  const reduce = useReducedMotion()
  const { phase } = useLogoIntro()
  const { morphT } = useLogoLayout()
  const visible = phase === "complete" && morphT < 0.04

  return (
    <motion.div
      className="pointer-events-none fixed inset-x-0 bottom-[18vh] z-20 flex justify-center px-6 sm:bottom-[20vh] md:px-12 lg:bottom-[17vh]"
      initial={false}
      animate={
        reduce
          ? { opacity: visible ? 1 : 0 }
          : { opacity: visible ? 1 : 0, y: visible ? 0 : 28 }
      }
      transition={{ duration: 1, delay: visible ? 0.4 : 0, ease }}
      aria-hidden={!visible}
    >
      <h1 className="hero-tagline mx-auto w-full max-w-[720px] text-center font-display font-normal leading-[1.35] tracking-[-0.02em] text-[#0b1020] [font-size:clamp(1.05rem,2.6vw,1.6rem)]">
        <span className="block">
          A web studio that takes your idea
        </span>
        <span className="mt-0.5 block md:mt-1">
          from first sketch to a site that <Accent>ships</Accent>.
        </span>
      </h1>
    </motion.div>
  )
}

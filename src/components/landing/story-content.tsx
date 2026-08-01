import { motion, useReducedMotion } from "framer-motion"
import type { ReactNode } from "react"

const ease = [0.16, 1, 0.3, 1] as const

function Line({
  children,
  className = "",
  delay = 0,
}: {
  children: ReactNode
  className?: string
  delay?: number
}) {
  const reduce = useReducedMotion()
  return (
    <motion.div
      initial={reduce ? false : { opacity: 0, y: 32 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.45 }}
      transition={{ duration: 1, delay, ease }}
      className={className}
    >
      {children}
    </motion.div>
  )
}

function Eyebrow({ children, tone = "dark" }: { children: ReactNode; tone?: "dark" | "light" }) {
  return (
    <p
      className={[
        "mb-5 font-mono text-[0.68rem] uppercase tracking-[0.28em]",
        tone === "dark" ? "text-[#0b1020]/45" : "text-white/40",
      ].join(" ")}
    >
      {children}
    </p>
  )
}

function GradientWord({ children }: { children: ReactNode }) {
  return (
    <span className="bg-gradient-to-r from-[#2ec8e8] via-[#8f82f0] to-[#e895cc] bg-clip-text text-transparent">
      {children}
    </span>
  )
}

const WORK = [
  "Divine Skin",
  "Alpha Pixels",
  "Ihop",
  "Termotal TM",
  "Istituto di Moda Burgo",
  "La Calul Alb",
]

/**
 * One continuous scroll, no boxed sections. Type floats over the morphing
 * background and the 3D world. Upper beats sit on light, lower beats on ink,
 * so each beat's colour matches the background it is read against.
 */
export function StoryContent() {
  return (
    <div className="relative z-20">
      {/* Hero — the 3D logo behind is the headline. Value line settles low. */}
      <section className="relative flex min-h-[100dvh] flex-col justify-end px-6 pb-[12vh] md:px-12">
        <Line className="mx-auto w-full max-w-[1100px] text-center" delay={1.6}>
          <Eyebrow>Blueprint Studio Works</Eyebrow>
          <p className="mx-auto max-w-[22ch] text-balance font-medium leading-[1.15] tracking-[-0.035em] text-[#0b1020] [font-size:clamp(1.75rem,4.8vw,3.25rem)]">
            A web studio that takes your idea from first sketch to a site that{" "}
            <GradientWord>ships</GradientWord>.
          </p>
          <p className="mx-auto mt-5 max-w-[40ch] text-pretty text-sm leading-relaxed tracking-[0.01em] text-[#0b1020]/58 md:text-base">
            Strategy, design, and development. One team from wireframe to launch.
          </p>
        </Line>
      </section>

      {/* Thesis — still on light */}
      <section className="mx-auto flex min-h-[92vh] max-w-[1200px] flex-col justify-center px-6 md:px-12">
        <Line>
          <Eyebrow>Thesis</Eyebrow>
          <h2 className="max-w-[14ch] font-semibold leading-[0.95] tracking-[-0.045em] text-[#0b1020] [font-size:clamp(2.75rem,7.5vw,5.5rem)]">
            Every build begins as a <GradientWord>blueprint</GradientWord>.
          </h2>
        </Line>
        <Line delay={0.1}>
          <p className="mt-9 max-w-[42ch] text-pretty text-lg font-light leading-[1.65] tracking-[-0.01em] text-[#0b1020]/62 md:text-[1.35rem]">
            The hard part is everything between the plan and the launch.
            <span className="mt-3 block font-medium text-[#0b1020]/82">That is the part we own.</span>
          </p>
        </Line>
      </section>

      {/* Process */}
      <section className="mx-auto max-w-[1200px] px-6 md:px-12">
        <div className="flex min-h-[80vh] items-center">
          <Line>
            <Eyebrow>01 · Structure</Eyebrow>
            <p className="max-w-[16ch] font-semibold leading-[1.02] tracking-[-0.04em] text-[#0b1020] [font-size:clamp(2rem,5.5vw,4.25rem)]">
              We map the <span className="italic font-medium text-[#0b1020]/75">structure</span> before a pixel is drawn.
            </p>
          </Line>
        </div>
        <div className="flex min-h-[80vh] items-center justify-end text-right">
          <Line>
            <Eyebrow>02 · Surface</Eyebrow>
            <p className="max-w-[16ch] font-semibold leading-[1.02] tracking-[-0.04em] text-[#0b1020] [font-size:clamp(2rem,5.5vw,4.25rem)]">
              Then we design the surface people <GradientWord>actually</GradientWord> touch.
            </p>
          </Line>
        </div>
        <div className="flex min-h-[80vh] items-center">
          <Line>
            <Eyebrow tone="light">03 · Build</Eyebrow>
            <p className="max-w-[16ch] font-semibold leading-[1.02] tracking-[-0.04em] text-white [font-size:clamp(2rem,5.5vw,4.25rem)]">
              We build it for real. <span className="text-white/72">Fast, responsive, accessible.</span>
            </p>
          </Line>
        </div>
        <div className="flex min-h-[80vh] items-center justify-end text-right">
          <Line>
            <Eyebrow tone="light">04 · Launch</Eyebrow>
            <p className="max-w-[15ch] font-semibold leading-[1.02] tracking-[-0.04em] text-white [font-size:clamp(2rem,5.5vw,4.25rem)]">
              Then we put it live, and <span className="italic font-medium text-white/78">keep it sharp</span>.
            </p>
          </Line>
        </div>
      </section>

      {/* Work */}
      <section className="mx-auto flex min-h-[100vh] max-w-[1200px] flex-col justify-center px-6 md:px-12">
        <Line>
          <Eyebrow tone="light">Selected work</Eyebrow>
          <h2 className="text-[clamp(1.5rem,3vw,2rem)] font-medium tracking-[-0.03em] text-white/90">
            Recent projects
          </h2>
        </Line>
        <ul className="mt-8 divide-y divide-white/[0.08] border-y border-white/[0.08]">
          {WORK.map((title, i) => (
            <li key={title}>
              <Line delay={i * 0.05}>
                <div className="group flex items-baseline justify-between gap-6 py-6 md:py-7">
                  <span className="text-[clamp(1.65rem,4vw,3.25rem)] font-semibold leading-none tracking-[-0.035em] text-white transition-colors duration-300 group-hover:text-[#72e2f5]">
                    {title}
                  </span>
                  <span className="shrink-0 font-mono text-[0.65rem] tracking-[0.2em] text-white/35">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                </div>
              </Line>
            </li>
          ))}
        </ul>
      </section>

      {/* Close */}
      <section className="mx-auto flex min-h-[100dvh] max-w-[1200px] flex-col justify-center px-6 md:px-12">
        <Line>
          <Eyebrow tone="light">Close</Eyebrow>
          <h2 className="max-w-[12ch] font-semibold leading-[0.92] tracking-[-0.05em] text-white [font-size:clamp(3.25rem,10vw,7rem)]">
            Let&rsquo;s build <GradientWord>yours</GradientWord>.
          </h2>
        </Line>
        <Line delay={0.1}>
          <p className="mt-8 max-w-[36ch] text-pretty text-lg font-light leading-[1.6] tracking-[-0.01em] text-white/62 md:text-xl">
            Bring the idea.
            <span className="mt-2 block font-medium text-white/88">We bring the blueprint.</span>
          </p>
        </Line>
        <p className="mt-28 font-mono text-[0.65rem] uppercase tracking-[0.24em] text-white/35">
          Blueprint Studio Works · Timișoara
        </p>
      </section>
    </div>
  )
}

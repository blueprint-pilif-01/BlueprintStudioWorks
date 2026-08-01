import { motion } from "framer-motion"
import { PageAmbient } from "@/components/layout/page-ambient"
import {
  ENTRANCE_EASE,
  useFixedPageReveal,
} from "@/hooks/use-fixed-page-reveal"
import { cn } from "@/lib/utils"

const ACCENT_CLASS =
  "hero-tagline-accent font-accent font-normal italic leading-[0.92] pb-[0.08em]"

export const LEGAL_PROSE_CLASS = cn(
  "space-y-8",
  "[&_section]:space-y-3",
  "[&_h2]:mb-3 [&_h2]:font-display [&_h2]:text-[1.35rem] [&_h2]:font-normal [&_h2]:tracking-[-0.03em] [&_h2]:text-[#0f1730]",
  "[&_h3]:mb-2 [&_h3]:mt-6 [&_h3]:font-display [&_h3]:text-base [&_h3]:font-normal [&_h3]:text-[#0f1730]/88",
  "[&_p]:text-sm [&_p]:leading-relaxed [&_p]:text-[#0f1730]/62",
  "[&_ul]:ml-1 [&_ul]:space-y-1.5 [&_ul]:text-sm [&_ul]:leading-relaxed [&_ul]:text-[#0f1730]/62",
  "[&_li]:leading-relaxed",
  "[&_strong]:font-semibold [&_strong]:text-[#0f1730]/82"
)

type LegalPageShellProps = {
  eyebrow: string
  title: string
  titleAccent?: string
  updatedLabel: string
  formattedDate: string
  children: React.ReactNode
}

export function LegalPageShell({
  eyebrow,
  title,
  titleAccent,
  updatedLabel,
  formattedDate,
  children,
}: LegalPageShellProps) {
  const { rootRef, revealed, reduce } = useFixedPageReveal({ lateMorphReveal: true })

  return (
    <div
      ref={rootRef}
      className="relative min-h-[100dvh] bg-[#eef4fc] text-[#0f1730]"
      data-page-transition-root
    >
      <PageAmbient />

      <motion.div
        initial={reduce ? false : { opacity: 0, y: 44 }}
        animate={
          revealed
            ? { opacity: 1, y: 0 }
            : reduce
              ? { opacity: 0 }
              : { opacity: 0, y: 44 }
        }
        transition={{ duration: reduce ? 0 : 0.8, ease: ENTRANCE_EASE }}
        className="relative mx-auto max-w-3xl px-[max(1.25rem,env(safe-area-inset-left))] pb-20 pt-[max(5.25rem,calc(env(safe-area-inset-top)+3.75rem))] lg:px-10"
      >
        <header className="mb-10 max-w-2xl">
          <p className="font-sans text-[0.68rem] font-medium uppercase tracking-[0.22em] text-[#0f1730]/38">
            {eyebrow}
          </p>
          <h1 className="mt-3 font-display text-[clamp(2.25rem,6vw,3.75rem)] font-normal leading-[0.94] tracking-[-0.04em] text-[#0f1730]">
            {title}
            {titleAccent ? (
              <>
                {" "}
                <span className={ACCENT_CLASS}>{titleAccent}</span>
              </>
            ) : null}
          </h1>
          <p className="mt-4 text-sm text-[#0f1730]/52">
            {updatedLabel} {formattedDate}
          </p>
        </header>

        <motion.article
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.12, duration: 0.65, ease: ENTRANCE_EASE }}
          className={cn(
            "rounded-2xl border border-[#0f1730]/10 bg-white/45 p-6 backdrop-blur-md sm:p-8 md:p-10",
            LEGAL_PROSE_CLASS
          )}
        >
          {children}
        </motion.article>
      </motion.div>
    </div>
  )
}

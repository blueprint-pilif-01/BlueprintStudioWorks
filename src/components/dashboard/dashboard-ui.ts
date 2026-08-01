import { cn } from "@/lib/utils"

/** Shared Blueprint portal styling — aligned with the public site frost/glass language. */
export const dashPage = "mx-auto max-w-6xl space-y-6"

export const dashCard =
  "rounded-2xl border border-white/55 bg-white/72 shadow-[0_8px_32px_rgba(15,23,48,0.06)] backdrop-blur-xl backdrop-saturate-150 dark:border-white/10 dark:bg-gray-900/72"

export const dashPanel = cn(dashCard, "p-5 md:p-6")

export const dashKicker =
  "font-mono text-[0.68rem] font-medium uppercase tracking-[0.22em] text-[#2c5ab4]/75 dark:text-primary-400/80"

export const dashTitle =
  "font-display text-[clamp(1.65rem,3vw,2.35rem)] font-normal leading-[0.95] tracking-[-0.03em] text-[#07101f] dark:text-white"

export const dashSubtitle =
  "max-w-2xl text-sm leading-relaxed text-[#4b5567] dark:text-gray-400 md:text-[0.9375rem]"

export const dashLinkCard = cn(
  dashCard,
  "group block p-5 transition-[border-color,box-shadow,transform] duration-200 hover:-translate-y-0.5 hover:border-primary-500/25 hover:shadow-[0_12px_36px_rgba(15,23,48,0.09)]"
)

export const dashInset =
  "rounded-xl border border-white/55 bg-white/72 backdrop-blur-xl dark:border-white/10 dark:bg-gray-900/72"

export const dashToolbar = cn(dashInset, "p-1 shadow-[0_4px_16px_rgba(15,23,48,0.04)]")

export const dashToolbarActive =
  "bg-white text-[#07101f] shadow-sm dark:bg-gray-800 dark:text-gray-100"

export const dashInput =
  "w-full rounded-xl border border-[#0f1730]/10 bg-white/80 px-3.5 py-2.5 text-sm text-[#0f1730] placeholder:text-[#0f1730]/35 outline-none transition-colors focus:border-primary-500/45 dark:border-white/10 dark:bg-gray-900/60 dark:text-white"

export const dashButtonPrimary =
  "inline-flex items-center justify-center gap-2 rounded-xl bg-[#07101f] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#0f1730] dark:bg-primary-500 dark:hover:bg-primary-600"

export const dashButtonGhost =
  "inline-flex items-center justify-center gap-2 rounded-xl border border-[#0f1730]/10 bg-white/70 px-4 py-2.5 text-sm font-medium text-[#0f1730] transition-colors hover:border-primary-500/25 hover:bg-white dark:border-white/10 dark:bg-gray-800/70 dark:text-white"

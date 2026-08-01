import { motion } from "framer-motion"
import { PROCESS_STORY_MAX } from "./process-chapters"

const STORY_BEATS = [
  { at: 0, number: "00", label: "Origin" },
  { at: 0.26, number: "01", label: "Discovery" },
  { at: 2.55, number: "02", label: "Blueprint" },
  { at: 4.05, number: "03", label: "Direction" },
  { at: 6.05, number: "04", label: "Build" },
  { at: 8.05, number: "05", label: "Refinement" },
  { at: 10.05, number: "06", label: "Launch" },
  { at: 12.08, number: "07", label: "Next chapter" },
] as const

function getCurrentBeat(progress: number) {
  return [...STORY_BEATS].reverse().find((beat) => progress >= beat.at) ?? STORY_BEATS[0]
}

type ProcessStoryProgressProps = {
  progress: number
}

export function ProcessStoryProgress({ progress }: ProcessStoryProgressProps) {
  const clamped = Math.max(0, Math.min(PROCESS_STORY_MAX, progress))
  const percent = Math.round((clamped / PROCESS_STORY_MAX) * 100)
  const remaining = Math.max(0, 100 - percent)
  const current = getCurrentBeat(clamped)

  return (
    <aside
      className="pointer-events-none absolute inset-0 z-[45]"
      aria-label="Process story progress"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
      aria-valuetext={`${current.label}, ${remaining}% remaining`}
      role="progressbar"
      data-story-progress={percent}
    >
      <div className="absolute right-[max(1.1rem,3vw)] top-1/2 hidden -translate-y-1/2 flex-col items-end lg:flex">
        <div className="process-progress-glass flex flex-col items-center rounded-full px-2 py-2.5 sm:px-2.5 sm:py-3">
          <div className="relative flex h-[30vh] max-h-64 min-h-40 w-2 flex-col items-center justify-between sm:h-[34vh] sm:max-h-72 sm:min-h-48">
            <span className="absolute inset-y-1 left-1/2 w-px -translate-x-1/2 bg-[#153250]/12" />
            <motion.span
              className="absolute left-1/2 top-1 h-[calc(100%-0.5rem)] w-px origin-top -translate-x-1/2 bg-gradient-to-b from-[#00aee8] via-[#6d68db] to-[#ef83c3]"
              style={{ scaleY: percent / 100 }}
            />
            {STORY_BEATS.map((beat) => {
              const reached = clamped >= beat.at
              const active = current.number === beat.number
              return (
                <span
                  key={beat.number}
                  className={`relative z-10 block rounded-full border transition-[width,height,background-color,border-color] duration-300 ${
                    active
                      ? "size-2.5 border-white bg-[#1ca8d5] shadow-[0_0_0_3px_rgba(28,168,213,.18)]"
                      : reached
                        ? "size-1.5 border-[#5d77c8] bg-[#5d77c8]"
                        : "size-1.5 border-[#8da0b4]/50 bg-white"
                  }`}
                />
              )
            })}
          </div>
        </div>
      </div>

      <div className="absolute inset-x-0 bottom-[max(0.75rem,env(safe-area-inset-bottom))] flex justify-center px-4 lg:hidden">
        <div className="process-progress-glass flex items-center rounded-full px-3 py-2.5">
          <div className="relative flex h-2 w-[min(76vw,22rem)] items-center justify-between">
            <span className="absolute inset-x-1 top-1/2 h-px -translate-y-1/2 bg-[#153250]/12" />
            <motion.span
              className="absolute left-1 top-1/2 h-px w-[calc(100%-0.5rem)] origin-left -translate-y-1/2 bg-gradient-to-r from-[#00aee8] via-[#6d68db] to-[#ef83c3]"
              style={{ scaleX: percent / 100 }}
            />
            {STORY_BEATS.map((beat) => {
              const reached = clamped >= beat.at
              const active = current.number === beat.number
              return (
                <span
                  key={beat.number}
                  className={`relative z-10 block rounded-full border transition-[width,height,background-color,border-color] duration-300 ${
                    active
                      ? "size-2.5 border-white bg-[#1ca8d5] shadow-[0_0_0_3px_rgba(28,168,213,.18)]"
                      : reached
                        ? "size-1.5 border-[#5d77c8] bg-[#5d77c8]"
                        : "size-1.5 border-[#8da0b4]/50 bg-white"
                  }`}
                />
              )
            })}
          </div>
        </div>
      </div>
    </aside>
  )
}

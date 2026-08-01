import { useRef } from "react"
import { IdeasHeadline } from "./ideas-headline"
import { IdeasImpact } from "./ideas-impact"

type IdeasBlockProps = {
  active: boolean
  preload: boolean
  reducedMotion: boolean
  glow: number
}

export function IdeasBlock({ active, preload, reducedMotion, glow }: IdeasBlockProps) {
  const canvasRef = useRef<HTMLDivElement>(null)
  const yourRRef = useRef<HTMLSpanElement>(null)
  const ideasIRef = useRef<HTMLSpanElement>(null)

  return (
    <div className="relative w-full overflow-visible">
      <IdeasHeadline
        active={active}
        reducedMotion={reducedMotion}
        glow={glow}
        yourRRef={yourRRef}
        ideasIRef={ideasIRef}
      />
      <div
        ref={canvasRef}
        className="pointer-events-none absolute left-1/2 top-1/2 -z-10 h-[185%] w-[145%] -translate-x-1/2 -translate-y-1/2 overflow-visible"
        aria-hidden
      >
        <IdeasImpact
          active={active}
          preload={preload}
          reducedMotion={reducedMotion}
          canvasRef={canvasRef}
          yourRRef={yourRRef}
          ideasIRef={ideasIRef}
        />
      </div>
    </div>
  )
}

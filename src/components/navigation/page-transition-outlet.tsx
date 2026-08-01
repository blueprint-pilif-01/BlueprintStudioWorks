import { Outlet, useLocation } from "react-router-dom"
import { useLayoutEffect, useRef } from "react"
import { pageTransitionRef } from "./page-transition-context"
import { whiteFadeEnterPrepare } from "./page-transition-motion"
import { isBlueprintTransition } from "@/hooks/use-process-navigate"

export function PageTransitionOutlet() {
  const location = useLocation()
  const isFirstRender = useRef(true)
  const prevPath = useRef(location.pathname)

  useLayoutEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false
      prevPath.current = location.pathname
      return
    }

    const blueprint = isBlueprintTransition(prevPath.current, location.pathname)
    prevPath.current = location.pathname

    if (!pageTransitionRef.current.active) return
    if (blueprint) return

    whiteFadeEnterPrepare()
  }, [location.pathname])

  return (
    <div data-page-transition-shell className="relative flex-1">
      <div data-page-transition-root className="relative min-h-[50vh] w-full">
        <Outlet key={location.pathname} />
      </div>
    </div>
  )
}

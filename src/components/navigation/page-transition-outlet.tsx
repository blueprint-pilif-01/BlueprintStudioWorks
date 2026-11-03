import { Outlet, useLocation } from "react-router-dom"
import { useLayoutEffect, useRef } from "react"
import { pageTransitionRef } from "./page-transition-context"
import { isBlueprintTransition } from "@/hooks/use-process-navigate"

function prepareWhiteFadeTarget() {
  const element = document.querySelector<HTMLElement>("[data-page-transition-root]")
  if (!element) return
  element.style.opacity = "0"
  element.style.position = "relative"
  element.style.width = "100%"
  element.style.left = "auto"
  element.style.top = "auto"
}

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

    prepareWhiteFadeTarget()
  }, [location.pathname])

  return (
    <div data-page-transition-shell className="relative flex-1">
      <div data-page-transition-root className="relative min-h-[50vh] w-full">
        <Outlet key={location.pathname} />
      </div>
    </div>
  )
}

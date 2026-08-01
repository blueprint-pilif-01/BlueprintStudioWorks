import { useEffect } from "react"
import { useLocation } from "react-router-dom"
import { scrollToTop } from "@/hooks/use-smooth-scroll"
import { pageTransitionRef } from "@/components/navigation/page-transition-context"

export function ScrollToTop() {
  const { pathname } = useLocation()

  useEffect(() => {
    if (pageTransitionRef.current.active) return
    scrollToTop(true)
  }, [pathname])

  return null
}

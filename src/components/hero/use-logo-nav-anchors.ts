import { useSyncExternalStore } from "react"
import { logoNavAnchorsRef, subscribeLogoNavAnchors } from "./logo-nav-anchors"

export function useLogoNavAnchors() {
  return useSyncExternalStore(
    subscribeLogoNavAnchors,
    () => logoNavAnchorsRef.current,
    () => logoNavAnchorsRef.current
  )
}

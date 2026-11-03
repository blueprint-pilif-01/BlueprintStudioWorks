import { useSyncExternalStore } from "react"
import {
  logoNavAnchorsRef,
  subscribeLogoNavAnchors,
} from "./logo-nav-anchor-store"

export function useLogoNavAnchors() {
  return useSyncExternalStore(
    subscribeLogoNavAnchors,
    () => logoNavAnchorsRef.current,
    () => logoNavAnchorsRef.current
  )
}

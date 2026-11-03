import type { MutableRefObject } from "react"

export type NavAnchorPoint = { x: number; y: number }

export type LogoNavAnchorsSnapshot = {
  process: NavAnchorPoint
  center: NavAnchorPoint
  contact: NavAnchorPoint
  ready: boolean
}

export const logoNavAnchorsRef: MutableRefObject<LogoNavAnchorsSnapshot> = {
  current: {
    process: { x: 0, y: 0 },
    center: { x: 0, y: 0 },
    contact: { x: 0, y: 0 },
    ready: false,
  },
}

const listeners = new Set<() => void>()

export function subscribeLogoNavAnchors(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function notifyLogoNavAnchors() {
  listeners.forEach((listener) => listener())
}

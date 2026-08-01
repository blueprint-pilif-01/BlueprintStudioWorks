import type { MutableRefObject } from "react"
import * as THREE from "three"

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

const _local = new THREE.Vector3()
const _box = new THREE.Box3()

/** Inner-group local point → screen pixels (top-left origin). */
export function projectInnerPoint(
  inner: THREE.Object3D,
  camera: THREE.Camera,
  width: number,
  height: number,
  x: number,
  y: number,
  z = 0
): NavAnchorPoint {
  _local.set(x, y, z)
  inner.localToWorld(_local)
  _local.project(camera)
  return {
    x: (_local.x * 0.5 + 0.5) * width,
    y: (-_local.y * 0.5 + 0.5) * height,
  }
}

/** World-space point → screen pixels. */
export function projectWorldPoint(
  camera: THREE.Camera,
  width: number,
  height: number,
  point: THREE.Vector3
): NavAnchorPoint {
  _local.copy(point)
  _local.project(camera)
  return {
    x: (_local.x * 0.5 + 0.5) * width,
    y: (-_local.y * 0.5 + 0.5) * height,
  }
}

export function worldBottomCenterOf(object: THREE.Object3D, target = new THREE.Vector3()) {
  _box.setFromObject(object)
  target.set((_box.min.x + _box.max.x) * 0.5, _box.min.y, (_box.min.z + _box.max.z) * 0.5)
  return target
}

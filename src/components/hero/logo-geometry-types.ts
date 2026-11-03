import type * as THREE from "three"

export type LogoGeometryQuality = "full" | "lite"

export type BuiltLetter = {
  char: string
  geometry: THREE.BufferGeometry
  advance: number
}

export type BuiltWord = {
  letters: BuiltLetter[]
  positions: number[]
  totalWidth: number
  /** Center x for STUDIO WORKS under the "print." portion. */
  subtitleAnchorX: number
}

export type BuiltSubtitle = {
  geometry: THREE.BufferGeometry
  width: number
}

export type BuiltLogoGeometry = {
  word: BuiltWord
  subtitle: BuiltSubtitle
}

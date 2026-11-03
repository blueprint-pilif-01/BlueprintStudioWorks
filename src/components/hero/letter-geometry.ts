import * as THREE from "three"
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js"
import { TextGeometry } from "three/examples/jsm/geometries/TextGeometry.js"
import { FontLoader, type FontData } from "three/examples/jsm/loaders/FontLoader.js"
import {
  LOGO_BASELINE_Y,
  LOGO_GLYPHS,
  LOGO_SOURCE_SCALE,
  LOGO_TEXTURE_SIZE,
  type GlyphContour,
} from "./logo-glyph-paths"
import type {
  BuiltLetter,
  BuiltSubtitle,
  BuiltWord,
  LogoGeometryQuality,
} from "./logo-geometry-types"

export type {
  BuiltLetter,
  BuiltSubtitle,
  BuiltWord,
  LogoGeometryQuality,
} from "./logo-geometry-types"

/**
 * The custom Blueprint glyphs are traced from the high-resolution source logo,
 * then independently extruded. No substitute font is involved.
 */

const FULL_EXTRUDE_OPTIONS: THREE.ExtrudeGeometryOptions = {
  depth: 0.1,
  bevelEnabled: true,
  bevelThickness: 0.018,
  bevelSize: 0.016,
  bevelOffset: 0,
  // The traced source already contains dense contours. Higher values only
  // resample the same curves into millions of duplicate triangles; 3/4 keeps
  // the desktop bevel visually smooth even at the logo's maximum DPR.
  bevelSegments: 3,
  curveSegments: 4,
  steps: 1,
}

const LITE_EXTRUDE_OPTIONS: THREE.ExtrudeGeometryOptions = {
  ...FULL_EXTRUDE_OPTIONS,
  bevelSegments: 2,
  curveSegments: 2,
}

function signedArea(contour: GlyphContour) {
  let area = 0
  for (let i = 0; i < contour.length; i += 1) {
    const [x0, y0] = contour[i]
    const [x1, y1] = contour[(i + 1) % contour.length]
    area += x0 * y1 - x1 * y0
  }
  return area / 2
}

function containsPoint(contour: GlyphContour, point: readonly [number, number]) {
  const [px, py] = point
  let inside = false
  for (let i = 0, j = contour.length - 1; i < contour.length; j = i, i += 1) {
    const [xi, yi] = contour[i]
    const [xj, yj] = contour[j]
    const crosses = yi > py !== yj > py
    if (crosses && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside
  }
  return inside
}

function contourPath(contour: GlyphContour) {
  const path = new THREE.Shape()
  const shouldSmooth = contour.length > 8 && Math.abs(signedArea(contour)) > 0.006

  if (!shouldSmooth) {
    path.moveTo(contour[0][0], contour[0][1])
    for (let i = 1; i < contour.length; i += 1) {
      path.lineTo(contour[i][0], contour[i][1])
    }
    path.closePath()
    return path
  }

  const first = contour[0]
  const second = contour[1 % contour.length]
  path.moveTo((first[0] + second[0]) / 2, (first[1] + second[1]) / 2)

  for (let index = 1; index <= contour.length; index += 1) {
    const current = contour[index % contour.length]
    const next = contour[(index + 1) % contour.length]
    path.quadraticCurveTo(
      current[0],
      current[1],
      (current[0] + next[0]) / 2,
      (current[1] + next[1]) / 2
    )
  }

  path.closePath()
  return path
}

/**
 * The traced `t` needs three deliberately sculpted junctions. Applying the
 * generic midpoint smoothing to its long crossbar segments creates oversized
 * scoops at the stem and a small kink on the upper-left shoulder. This path is
 * traced against the original high-resolution logo and keeps those radii
 * controlled while preserving the existing glyph width and texture mapping.
 */
function sculptedTShape() {
  const shape = new THREE.Shape()

  // Lower edge of the left crossbar into the left side of the stem.
  shape.moveTo(0.004, 0.733)
  shape.lineTo(0.142, 0.733)
  shape.bezierCurveTo(0.188, 0.733, 0.232, 0.746, 0.267, 0.759)
  shape.quadraticCurveTo(0.288, 0.767, 0.288, 0.744)
  shape.lineTo(0.29, 0.49)

  // Broad lower bowl and its softly rounded terminal.
  shape.bezierCurveTo(0.292, 0.276, 0.46, 0.061, 0.709, 0.061)
  shape.lineTo(0.83, 0.059)
  shape.quadraticCurveTo(0.845, 0.059, 0.845, 0.075)
  shape.lineTo(0.845, 0.276)
  shape.quadraticCurveTo(0.845, 0.289, 0.831, 0.289)
  shape.bezierCurveTo(0.681, 0.289, 0.555, 0.376, 0.554, 0.516)

  // Tight inside corner under the right crossbar — intentionally not scooped.
  shape.lineTo(0.554, 0.713)
  shape.quadraticCurveTo(0.554, 0.73, 0.571, 0.73)
  shape.lineTo(0.829, 0.731)
  shape.quadraticCurveTo(0.843, 0.731, 0.843, 0.746)
  shape.lineTo(0.843, 0.948)
  shape.quadraticCurveTo(0.843, 0.963, 0.827, 0.963)
  shape.lineTo(0.522, 0.963)

  // Right shoulder, cap and the smooth upper-left shoulder from the reference.
  shape.bezierCurveTo(0.556, 1.022, 0.577, 1.092, 0.577, 1.17)
  shape.lineTo(0.577, 1.333)
  shape.quadraticCurveTo(0.577, 1.349, 0.56, 1.349)
  shape.lineTo(0.33, 1.349)
  shape.quadraticCurveTo(0.314, 1.349, 0.314, 1.333)
  shape.lineTo(0.312, 1.188)
  shape.bezierCurveTo(0.31, 1.058, 0.253, 0.963, 0.139, 0.963)
  shape.lineTo(0.016, 0.963)
  shape.quadraticCurveTo(0.001, 0.963, 0.001, 0.948)
  shape.lineTo(0.001, 0.748)
  shape.quadraticCurveTo(0.001, 0.738, 0.004, 0.733)
  shape.closePath()

  return shape
}

function contoursToShapes(contours: readonly GlyphContour[]) {
  const entries = contours
    .map((contour, index) => ({ contour, index, area: Math.abs(signedArea(contour)), parent: -1, depth: 0 }))
    .sort((a, b) => b.area - a.area)

  for (let i = 0; i < entries.length; i += 1) {
    const entry = entries[i]
    for (let candidate = i - 1; candidate >= 0; candidate -= 1) {
      if (containsPoint(entries[candidate].contour, entry.contour[0])) {
        entry.parent = candidate
        entry.depth = entries[candidate].depth + 1
        break
      }
    }
  }

  const shapes = new Map<number, THREE.Shape>()
  entries.forEach((entry, index) => {
    if (entry.depth % 2 !== 0) return
    const shape = contourPath(entry.contour)
    shapes.set(index, shape)
  })

  entries.forEach((entry) => {
    if (entry.depth % 2 === 0 || entry.parent < 0) return
    let outer = entry.parent
    while (outer >= 0 && entries[outer].depth % 2 !== 0) outer = entries[outer].parent
    shapes.get(outer)?.holes.push(contourPath(entry.contour))
  })

  return [...shapes.values()]
}

function mapLogoTexture(geometry: THREE.BufferGeometry, sourceX: number) {
  const positions = geometry.getAttribute("position")
  const uv = new Float32Array(positions.count * 2)
  for (let index = 0; index < positions.count; index += 1) {
    const sourcePixelX = sourceX + positions.getX(index) * LOGO_SOURCE_SCALE
    const sourcePixelY = LOGO_BASELINE_Y - positions.getY(index) * LOGO_SOURCE_SCALE
    uv[index * 2] = sourcePixelX / LOGO_TEXTURE_SIZE[0]
    uv[index * 2 + 1] = 1 - sourcePixelY / LOGO_TEXTURE_SIZE[1]
  }
  geometry.setAttribute("uv", new THREE.BufferAttribute(uv, 2))
}

export function buildLetterGeometry(
  char: string,
  quality: LogoGeometryQuality = "full"
): BuiltLetter {
  const glyph = LOGO_GLYPHS[char]
  if (!glyph) {
    return {
      char,
      geometry: new THREE.SphereGeometry(0.08, 16, 16),
      advance: 0.3,
    }
  }

  const extrudeOptions =
    quality === "lite" ? LITE_EXTRUDE_OPTIONS : FULL_EXTRUDE_OPTIONS
  const shapes = char === "t" ? [sculptedTShape()] : contoursToShapes(glyph.contours)
  const parts = shapes.map((shape) => {
    const geometry = new THREE.ExtrudeGeometry(shape, extrudeOptions)
    geometry.translate(0, 0, -extrudeOptions.depth! / 2)
    mapLogoTexture(geometry, glyph.sourceX)
    return geometry
  })
  const geometry = mergeGeometries(parts, false) ?? parts[0]
  if (parts.length > 1) parts.forEach((part) => part.dispose())
  geometry.computeVertexNormals()
  geometry.computeBoundingBox()
  geometry.computeBoundingSphere()

  return { char, geometry, advance: glyph.advance }
}

export const WORD_LETTERS = "blueprint.".split("")

export function buildWord(quality: LogoGeometryQuality = "full"): BuiltWord {
  const letters = WORD_LETTERS.map((char) => buildLetterGeometry(char, quality))
  const positions = letters.map((letter) => {
    const glyph = LOGO_GLYPHS[letter.char]
    return glyph ? glyph.sourceX / LOGO_SOURCE_SCALE : 0
  })

  const last = letters[letters.length - 1]
  const lastGlyph = LOGO_GLYPHS[last.char]
  const totalWidth = lastGlyph
    ? (lastGlyph.sourceX + lastGlyph.advance * LOGO_SOURCE_SCALE) / LOGO_SOURCE_SCALE
    : positions[positions.length - 1] + last.advance

  const pIndex = WORD_LETTERS.indexOf("p")
  const subtitleAnchorX = (positions[pIndex] + totalWidth) / 2

  return {
    letters,
    positions,
    totalWidth,
    subtitleAnchorX,
  }
}

export function buildSubtitleGeometry(
  fontData: FontData,
  quality: LogoGeometryQuality = "full"
): BuiltSubtitle {
  const lite = quality === "lite"
  const font = new FontLoader().parse(fontData)
  const geometry = new TextGeometry("STUDIO WORKS", {
    font,
    size: 0.155,
    depth: 0.032,
    bevelEnabled: !lite,
    bevelThickness: 0.006,
    bevelSize: 0.004,
    bevelSegments: lite ? 2 : 5,
    curveSegments: lite ? 3 : 16,
  })

  geometry.computeBoundingBox()
  const width = geometry.boundingBox
    ? geometry.boundingBox.max.x - geometry.boundingBox.min.x
    : 1.5
  geometry.center()
  geometry.computeVertexNormals()
  geometry.computeBoundingBox()
  geometry.computeBoundingSphere()

  return { geometry, width }
}

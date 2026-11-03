import * as THREE from "three"
import { MeshoptDecoder } from "meshoptimizer/decoder"
import type {
  BuiltLetter,
  BuiltLogoGeometry,
  BuiltSubtitle,
  BuiltWord,
  LogoGeometryQuality,
} from "./logo-geometry-types"

const MAGIC = "BSWGEO1"
const FORMAT_VERSION = 1
const GEOMETRY_URLS: Record<LogoGeometryQuality, string> = {
  lite: "/geometry/blueprint-logo-lite.bswg.gz",
  full: "/geometry/blueprint-logo-full.bswg.gz",
}

type PackedAttribute = {
  offset: number
  byteLength: number
  count: number
  itemSize: number
  stride: number
  mode: "attributes" | "triangles"
  filter?: "OCTAHEDRAL"
  type:
    | "quantized-position16"
    | "oct8"
    | "oct16"
    | "normalized-uint16"
    | "uint16"
    | "uint32"
  decodeOffset?: [number, number, number]
  decodeScale?: [number, number, number]
}

type PackedGeometry = {
  attributes: {
    position: PackedAttribute
    normal: PackedAttribute
    uv: PackedAttribute
    index: PackedAttribute
  }
  boundingBox: [number, number, number, number, number, number]
  boundingSphere: [number, number, number, number]
}

type PackedLetter = PackedGeometry & {
  char: string
  advance: number
  x: number
}

type PackedHeader = {
  formatVersion: number
  quality: LogoGeometryQuality
  totalWidth: number
  subtitleAnchorX: number
  letters: PackedLetter[]
  subtitle: PackedGeometry & { width: number }
}

type Resource =
  | { status: "pending"; promise: Promise<void> }
  | { status: "ready"; value: BuiltLogoGeometry }
  | { status: "error"; error: unknown }

const resources = new Map<LogoGeometryQuality, Resource>()

function align4(value: number) {
  return (value + 3) & ~3
}

async function decompressGzip(response: Response) {
  if (!response.ok) {
    throw new Error(`Logo geometry request failed with ${response.status}`)
  }
  // Static servers commonly infer `Content-Encoding: gzip` from the `.gz`
  // suffix. Fetch transparently decodes such responses, so decoding them again
  // would fail and unnecessarily trigger the procedural fallback.
  if (response.headers.get("content-encoding")?.toLowerCase().includes("gzip")) {
    return response.arrayBuffer()
  }
  if (!response.body || typeof DecompressionStream === "undefined") {
    throw new Error("Streaming gzip decompression is not supported")
  }

  const stream = response.body.pipeThrough(new DecompressionStream("gzip"))
  return new Response(stream).arrayBuffer()
}

function validateHeader(header: PackedHeader, quality: LogoGeometryQuality) {
  if (header.formatVersion !== FORMAT_VERSION) {
    throw new Error(`Unsupported logo geometry version ${header.formatVersion}`)
  }
  if (header.quality !== quality || header.letters.length !== 10) {
    throw new Error("Logo geometry metadata does not match the requested asset")
  }
}

function decodeStream(
  sourceBuffer: ArrayBuffer,
  payloadStart: number,
  attribute: PackedAttribute
) {
  const source = new Uint8Array(
    sourceBuffer,
    payloadStart + attribute.offset,
    attribute.byteLength
  )
  const target = new Uint8Array(attribute.count * attribute.stride)

  if (attribute.mode === "triangles") {
    MeshoptDecoder.decodeIndexBuffer(target, attribute.count, attribute.stride, source)
  } else {
    MeshoptDecoder.decodeVertexBuffer(
      target,
      attribute.count,
      attribute.stride,
      source,
      attribute.filter
    )
  }
  return target
}

function decodePosition(target: Uint8Array, attribute: PackedAttribute) {
  const quantized = new Uint16Array(
    target.buffer,
    target.byteOffset,
    attribute.count * 4
  )
  const positions = new Float32Array(attribute.count * 3)
  const offset = attribute.decodeOffset ?? [0, 0, 0]
  const scale = attribute.decodeScale ?? [1, 1, 1]

  for (let vertex = 0; vertex < attribute.count; vertex += 1) {
    positions[vertex * 3] = offset[0] + (quantized[vertex * 4] / 65535) * scale[0]
    positions[vertex * 3 + 1] =
      offset[1] + (quantized[vertex * 4 + 1] / 65535) * scale[1]
    positions[vertex * 3 + 2] =
      offset[2] + (quantized[vertex * 4 + 2] / 65535) * scale[2]
  }
  return new THREE.BufferAttribute(positions, 3)
}

function decodeNormal(target: Uint8Array, attribute: PackedAttribute) {
  const normals = new Float32Array(attribute.count * 3)
  const divisor = attribute.type === "oct8" ? 127 : 32767
  const source =
    attribute.type === "oct8"
      ? new Int8Array(target.buffer, target.byteOffset, attribute.count * 4)
      : new Int16Array(target.buffer, target.byteOffset, attribute.count * 4)

  for (let vertex = 0; vertex < attribute.count; vertex += 1) {
    normals[vertex * 3] = Math.max(-1, source[vertex * 4] / divisor)
    normals[vertex * 3 + 1] = Math.max(-1, source[vertex * 4 + 1] / divisor)
    normals[vertex * 3 + 2] = Math.max(-1, source[vertex * 4 + 2] / divisor)
  }
  return new THREE.BufferAttribute(normals, 3)
}

function decodeGeometry(
  buffer: ArrayBuffer,
  payloadStart: number,
  packed: PackedGeometry
) {
  const geometry = new THREE.BufferGeometry()
  const positionBytes = decodeStream(buffer, payloadStart, packed.attributes.position)
  const normalBytes = decodeStream(buffer, payloadStart, packed.attributes.normal)
  const uvBytes = decodeStream(buffer, payloadStart, packed.attributes.uv)
  const indexBytes = decodeStream(buffer, payloadStart, packed.attributes.index)

  geometry.setAttribute(
    "position",
    decodePosition(positionBytes, packed.attributes.position)
  )
  geometry.setAttribute("normal", decodeNormal(normalBytes, packed.attributes.normal))
  geometry.setAttribute(
    "uv",
    new THREE.BufferAttribute(
      new Uint16Array(uvBytes.buffer, uvBytes.byteOffset, packed.attributes.uv.count * 2),
      2,
      true
    )
  )
  geometry.setIndex(
    new THREE.BufferAttribute(
      packed.attributes.index.type === "uint32"
        ? new Uint32Array(
            indexBytes.buffer,
            indexBytes.byteOffset,
            packed.attributes.index.count
          )
        : new Uint16Array(
            indexBytes.buffer,
            indexBytes.byteOffset,
            packed.attributes.index.count
          ),
      1
    )
  )

  const [minX, minY, minZ, maxX, maxY, maxZ] = packed.boundingBox
  const [centerX, centerY, centerZ, radius] = packed.boundingSphere
  geometry.boundingBox = new THREE.Box3(
    new THREE.Vector3(minX, minY, minZ),
    new THREE.Vector3(maxX, maxY, maxZ)
  )
  geometry.boundingSphere = new THREE.Sphere(
    new THREE.Vector3(centerX, centerY, centerZ),
    radius
  )
  return geometry
}

async function decodeAsset(buffer: ArrayBuffer, quality: LogoGeometryQuality) {
  const bytes = new Uint8Array(buffer)
  const magic = new TextDecoder().decode(bytes.subarray(0, 7))
  if (magic !== MAGIC || buffer.byteLength < 12) {
    throw new Error("Invalid logo geometry file")
  }

  const headerLength = new DataView(buffer).getUint32(8, true)
  const headerEnd = 12 + headerLength
  if (headerEnd > buffer.byteLength) {
    throw new Error("Truncated logo geometry header")
  }
  const header = JSON.parse(
    new TextDecoder().decode(bytes.subarray(12, headerEnd))
  ) as PackedHeader
  validateHeader(header, quality)
  const payloadStart = align4(headerEnd)

  await MeshoptDecoder.ready
  const letters: BuiltLetter[] = header.letters.map((letter) => ({
    char: letter.char,
    advance: letter.advance,
    geometry: decodeGeometry(buffer, payloadStart, letter),
  }))
  const word: BuiltWord = {
    letters,
    positions: header.letters.map((letter) => letter.x),
    totalWidth: header.totalWidth,
    subtitleAnchorX: header.subtitleAnchorX,
  }
  const subtitle: BuiltSubtitle = {
    geometry: decodeGeometry(buffer, payloadStart, header.subtitle),
    width: header.subtitle.width,
  }
  return { word, subtitle }
}

async function buildProceduralFallback(
  quality: LogoGeometryQuality
): Promise<BuiltLogoGeometry> {
  const [{ buildSubtitleGeometry, buildWord }, fontResponse] = await Promise.all([
    import("./letter-geometry"),
    fetch("/fonts/helvetiker_bold.typeface.json"),
  ])
  if (!fontResponse.ok) {
    throw new Error(`Fallback font request failed with ${fontResponse.status}`)
  }
  const fontData = await fontResponse.json()
  return {
    word: buildWord(quality),
    subtitle: buildSubtitleGeometry(fontData, quality),
  }
}

async function loadLogoGeometry(quality: LogoGeometryQuality) {
  try {
    const response = await fetch(GEOMETRY_URLS[quality], {
      cache: "force-cache",
      credentials: "same-origin",
    })
    return await decodeAsset(await decompressGzip(response), quality)
  } catch (error) {
    console.warn("Precomputed logo geometry failed; using procedural fallback.", error)
    return buildProceduralFallback(quality)
  }
}

function ensureResource(quality: LogoGeometryQuality) {
  const existing = resources.get(quality)
  if (existing) return existing

  const pending: Resource = { status: "pending", promise: Promise.resolve() }
  pending.promise = loadLogoGeometry(quality).then(
    (value) => {
      resources.set(quality, { status: "ready", value })
    },
    (error) => {
      resources.set(quality, { status: "error", error })
    }
  )
  resources.set(quality, pending)
  return pending
}

export function preloadLogoGeometry(quality: LogoGeometryQuality) {
  const resource = ensureResource(quality)
  return resource.status === "pending" ? resource.promise : Promise.resolve()
}

export function readLogoGeometry(quality: LogoGeometryQuality) {
  const resource = ensureResource(quality)
  if (resource.status === "pending") throw resource.promise
  if (resource.status === "error") throw resource.error
  return resource.value
}

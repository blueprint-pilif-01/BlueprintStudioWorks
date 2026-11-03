import { createHash } from "node:crypto"
import { gzipSync } from "node:zlib"
import { mkdtemp, mkdir, readFile, rm, stat, writeFile } from "node:fs/promises"
import path from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"
import ts from "typescript"
import { MeshoptEncoder } from "meshoptimizer/encoder"
import { mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js"

const FORMAT_VERSION = 1
const MAGIC = "BSWGEO1"
const scriptDir = path.dirname(fileURLToPath(import.meta.url))
const projectRoot = path.resolve(scriptDir, "..")
const sourceDir = path.join(projectRoot, "src", "components", "hero")
const outputDir = path.join(projectRoot, "public", "geometry")
const manifestPath = path.join(outputDir, "blueprint-logo-geometry.json")
const force = process.argv.includes("--force")

const sourcePaths = [
  path.join(sourceDir, "letter-geometry.ts"),
  path.join(sourceDir, "logo-geometry-types.ts"),
  path.join(sourceDir, "logo-glyph-paths.ts"),
  path.join(projectRoot, "public", "fonts", "helvetiker_bold.typeface.json"),
  fileURLToPath(import.meta.url),
]

function align4(value) {
  return (value + 3) & ~3
}

async function sourceHash() {
  const hash = createHash("sha256")
  for (const sourcePath of sourcePaths) {
    hash.update(path.relative(projectRoot, sourcePath))
    hash.update(await readFile(sourcePath))
  }
  return hash.digest("hex")
}

async function outputsExist(manifest) {
  try {
    await Promise.all(
      Object.values(manifest.assets).map((asset) =>
        stat(path.join(outputDir, asset.file))
      )
    )
    return true
  } catch {
    return false
  }
}

function transpile(source, fileName) {
  return ts.transpileModule(source, {
    fileName,
    compilerOptions: {
      module: ts.ModuleKind.ESNext,
      target: ts.ScriptTarget.ES2022,
      moduleResolution: ts.ModuleResolutionKind.Bundler,
      verbatimModuleSyntax: true,
    },
  }).outputText
}

async function loadGeometryBuilder() {
  const tempParent = path.join(projectRoot, "tmp")
  await mkdir(tempParent, { recursive: true })
  const tempDir = await mkdtemp(path.join(tempParent, "bsw-logo-geometry-"))
  const files = ["logo-geometry-types", "logo-glyph-paths", "letter-geometry"]

  for (const file of files) {
    const sourcePath = path.join(sourceDir, `${file}.ts`)
    const outputPath = path.join(tempDir, `${file}.mjs`)
    let output = transpile(await readFile(sourcePath, "utf8"), sourcePath)
    output = output
      .replaceAll('"./logo-glyph-paths"', '"./logo-glyph-paths.mjs"')
      .replaceAll('"./logo-geometry-types"', '"./logo-geometry-types.mjs"')
    await writeFile(outputPath, output)
  }

  const module = await import(
    `${pathToFileURL(path.join(tempDir, "letter-geometry.mjs")).href}?v=${Date.now()}`
  )
  return { module, tempDir }
}

function geometryMetadata(geometry) {
  geometry.computeBoundingBox()
  geometry.computeBoundingSphere()
  const box = geometry.boundingBox
  const sphere = geometry.boundingSphere
  return {
    boundingBox: box
      ? [box.min.x, box.min.y, box.min.z, box.max.x, box.max.y, box.max.z]
      : [0, 0, 0, 0, 0, 0],
    boundingSphere: sphere
      ? [sphere.center.x, sphere.center.y, sphere.center.z, sphere.radius]
      : [0, 0, 0, 0],
  }
}

function indexedClone(source) {
  // ExtrudeGeometry is intentionally non-indexed. Deduplicating vertices with
  // a very small tolerance preserves every bevel/UV/normal seam while reducing
  // GPU upload size and the geometry asset substantially.
  const geometry = mergeVertices(source, 1e-6)
  geometry.computeBoundingBox()
  geometry.computeBoundingSphere()
  return geometry
}

function serializeBundle(quality, word, subtitle) {
  const payload = []
  let payloadBytes = 0
  let sourceVertices = 0
  let packedVertices = 0
  let packedIndices = 0

  const addBuffer = (encoded, descriptor) => {
    const alignedOffset = align4(payloadBytes)
    if (alignedOffset > payloadBytes) {
      payload.push(Buffer.alloc(alignedOffset - payloadBytes))
      payloadBytes = alignedOffset
    }
    const buffer = Buffer.from(encoded.buffer, encoded.byteOffset, encoded.byteLength)
    payload.push(buffer)
    const packed = {
      offset: payloadBytes,
      byteLength: buffer.byteLength,
      ...descriptor,
    }
    payloadBytes += buffer.byteLength
    return packed
  }

  const packGeometry = (source) => {
    sourceVertices += source.getAttribute("position").count
    const geometry = indexedClone(source)
    const position = geometry.getAttribute("position")
    const normal = geometry.getAttribute("normal")
    const uv = geometry.getAttribute("uv")
    const index = geometry.getIndex()

    if (!position || !normal || !uv || !index) {
      geometry.dispose()
      throw new Error("Logo geometry is missing position, normal, uv, or index data")
    }

    packedVertices += position.count
    packedIndices += index.count
    const encodeVertexStream = (source, count, stride, descriptor) => {
      const encoded = MeshoptEncoder.encodeVertexBuffer(source, count, stride)
      return addBuffer(encoded, {
        mode: "attributes",
        count,
        stride,
        ...descriptor,
      })
    }
    const metadata = geometryMetadata(geometry)
    const [minX, minY, minZ, maxX, maxY, maxZ] = metadata.boundingBox
    const positionScale = [maxX - minX, maxY - minY, maxZ - minZ]
    const packedPosition = new Uint16Array(position.count * 4)
    for (let vertex = 0; vertex < position.count; vertex += 1) {
      packedPosition[vertex * 4] = Math.round(
        ((position.getX(vertex) - minX) / Math.max(positionScale[0], 1e-9)) * 65535
      )
      packedPosition[vertex * 4 + 1] = Math.round(
        ((position.getY(vertex) - minY) / Math.max(positionScale[1], 1e-9)) * 65535
      )
      packedPosition[vertex * 4 + 2] = Math.round(
        ((position.getZ(vertex) - minZ) / Math.max(positionScale[2], 1e-9)) * 65535
      )
    }
    const positionSource = new Uint8Array(packedPosition.buffer)

    const normalStride = quality === "lite" ? 4 : 8
    const normalBits = quality === "lite" ? 8 : 12
    const expandedNormals = new Float32Array(normal.count * 4)
    for (let vertex = 0; vertex < normal.count; vertex += 1) {
      expandedNormals[vertex * 4] = normal.getX(vertex)
      expandedNormals[vertex * 4 + 1] = normal.getY(vertex)
      expandedNormals[vertex * 4 + 2] = normal.getZ(vertex)
    }
    const packedNormal = MeshoptEncoder.encodeFilterOct(
      expandedNormals,
      normal.count,
      normalStride,
      normalBits
    )

    const packedUv = new Uint16Array(uv.count * 2)
    for (let vertex = 0; vertex < uv.count; vertex += 1) {
      packedUv[vertex * 2] = Math.round(Math.min(1, Math.max(0, uv.getX(vertex))) * 65535)
      packedUv[vertex * 2 + 1] = Math.round(Math.min(1, Math.max(0, uv.getY(vertex))) * 65535)
    }
    const uvSource = new Uint8Array(packedUv.buffer)
    const indexSource = new Uint8Array(
      index.array.buffer,
      index.array.byteOffset,
      index.array.byteLength
    )
    const indexStride = index.array.BYTES_PER_ELEMENT
    const encodedIndex = MeshoptEncoder.encodeIndexBuffer(
      indexSource,
      index.count,
      indexStride
    )
    const attributes = {
      position: encodeVertexStream(positionSource, position.count, 8, {
        itemSize: 3,
        type: "quantized-position16",
        decodeOffset: [minX, minY, minZ],
        decodeScale: positionScale,
      }),
      normal: encodeVertexStream(packedNormal, normal.count, normalStride, {
        filter: "OCTAHEDRAL",
        itemSize: 3,
        type: normalStride === 4 ? "oct8" : "oct16",
      }),
      uv: encodeVertexStream(uvSource, uv.count, 4, {
        itemSize: 2,
        type: "normalized-uint16",
      }),
      index: addBuffer(encodedIndex, {
        mode: "triangles",
        count: index.count,
        itemSize: 1,
        stride: indexStride,
        type: indexStride === 4 ? "uint32" : "uint16",
      }),
    }
    geometry.dispose()
    return { attributes, ...metadata }
  }

  const letters = word.letters.map((letter, index) => ({
    char: letter.char,
    advance: letter.advance,
    x: word.positions[index],
    ...packGeometry(letter.geometry),
  }))
  const packedSubtitle = {
    width: subtitle.width,
    ...packGeometry(subtitle.geometry),
  }

  const header = {
    formatVersion: FORMAT_VERSION,
    quality,
    totalWidth: word.totalWidth,
    subtitleAnchorX: word.subtitleAnchorX,
    letters,
    subtitle: packedSubtitle,
  }
  const headerBuffer = Buffer.from(JSON.stringify(header), "utf8")
  const payloadStart = align4(12 + headerBuffer.byteLength)
  const prefix = Buffer.alloc(payloadStart)
  prefix.write(MAGIC, 0, "ascii")
  prefix.writeUInt8(0, 7)
  prefix.writeUInt32LE(headerBuffer.byteLength, 8)
  headerBuffer.copy(prefix, 12)

  const raw = Buffer.concat([prefix, ...payload], payloadStart + payloadBytes)
  const compressed = gzipSync(raw, { level: 9 })

  return {
    raw,
    compressed,
    stats: {
      sourceVertices,
      packedVertices,
      packedIndices,
      rawBytes: raw.byteLength,
      gzipBytes: compressed.byteLength,
    },
  }
}

async function main() {
  const hash = await sourceHash()
  await mkdir(outputDir, { recursive: true })

  if (!force) {
    try {
      const current = JSON.parse(await readFile(manifestPath, "utf8"))
      if (current.sourceHash === hash && (await outputsExist(current))) {
        console.log("[logo-geometry] Activele sunt deja actualizate.")
        return
      }
    } catch {
      // First generation or an obsolete manifest — rebuild below.
    }
  }

  await MeshoptEncoder.ready
  const { module, tempDir } = await loadGeometryBuilder()
  const fontData = JSON.parse(
    await readFile(path.join(projectRoot, "public", "fonts", "helvetiker_bold.typeface.json"), "utf8")
  )
  const assets = {}

  try {
    for (const quality of ["lite", "full"]) {
      console.log(`[logo-geometry] Generez varianta ${quality}...`)
      const word = module.buildWord(quality)
      const subtitle = module.buildSubtitleGeometry(fontData, quality)
      const { raw, compressed, stats } = serializeBundle(quality, word, subtitle)
      const file = `blueprint-logo-${quality}.bswg.gz`
      await writeFile(path.join(outputDir, file), compressed)

      word.letters.forEach((letter) => letter.geometry.dispose())
      subtitle.geometry.dispose()

      assets[quality] = {
        file,
        sha256: createHash("sha256").update(compressed).digest("hex"),
        ...stats,
      }
      console.log(
        `[logo-geometry] ${quality}: ${stats.sourceVertices.toLocaleString()} → ` +
          `${stats.packedVertices.toLocaleString()} vertecși, ` +
          `${(compressed.byteLength / 1024).toFixed(1)} KiB gzip`
      )
      void raw
    }
  } finally {
    await rm(tempDir, { recursive: true, force: true })
  }

  await writeFile(
    manifestPath,
    `${JSON.stringify(
      {
        formatVersion: FORMAT_VERSION,
        sourceHash: hash,
        generatedAt: new Date().toISOString(),
        assets,
      },
      null,
      2
    )}\n`
  )
}

await main()

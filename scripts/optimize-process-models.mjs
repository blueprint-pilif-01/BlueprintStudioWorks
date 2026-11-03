import { createHash } from "node:crypto"
import { mkdir, readFile, stat, writeFile } from "node:fs/promises"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { ALL_EXTENSIONS } from "@gltf-transform/extensions"
import { getBounds, NodeIO } from "@gltf-transform/core"
import { dedup, flatten, meshopt, prune, weld } from "@gltf-transform/functions"
import { MeshoptEncoder } from "meshoptimizer"

const FORMAT_VERSION = 1
const scriptDir = path.dirname(fileURLToPath(import.meta.url))
const projectRoot = path.resolve(scriptDir, "..")
const sourceDir = path.join(projectRoot, "assets", "models", "source")
const outputDir = path.join(projectRoot, "public", "models")
const manifestPath = path.join(outputDir, "process-models.json")
const force = process.argv.includes("--force")

const models = [
  {
    id: "rotaryPhone",
    source: "rotary-phone.glb",
    output: "rotary-phone.optimized.glb",
    targetSize: 2.85,
    padding: 1.06,
    removeMaterials: new Set(["Material.007"]),
  },
  {
    id: "rocket",
    source: "rocket.glb",
    output: "rocket.optimized.glb",
    targetSize: 2.5,
    padding: 1.06,
    removeMaterials: new Set(),
  },
]

function formatKiB(bytes) {
  return `${(bytes / 1024).toFixed(1)} KiB`
}

async function sourceHash() {
  const hash = createHash("sha256")
  for (const model of models) {
    const sourcePath = path.join(sourceDir, model.source)
    hash.update(path.relative(projectRoot, sourcePath))
    hash.update(await readFile(sourcePath))
  }
  hash.update(await readFile(fileURLToPath(import.meta.url)))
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

function modelStats(document) {
  let primitives = 0
  let vertices = 0
  let indices = 0

  for (const mesh of document.getRoot().listMeshes()) {
    for (const primitive of mesh.listPrimitives()) {
      primitives += 1
      vertices += primitive.getAttribute("POSITION")?.getCount() ?? 0
      indices += primitive.getIndices()?.getCount() ?? 0
    }
  }

  return { primitives, vertices, indices }
}

function removePrimitivesByMaterial(document, materialNames) {
  let removedPrimitives = 0
  let removedVertices = 0
  let removedIndices = 0

  if (materialNames.size === 0) {
    return { removedPrimitives, removedVertices, removedIndices }
  }

  for (const mesh of document.getRoot().listMeshes()) {
    for (const primitive of [...mesh.listPrimitives()]) {
      const materialName = primitive.getMaterial()?.getName()
      if (!materialName || !materialNames.has(materialName)) continue

      removedPrimitives += 1
      removedVertices += primitive.getAttribute("POSITION")?.getCount() ?? 0
      removedIndices += primitive.getIndices()?.getCount() ?? 0
      primitive.dispose()
    }
  }

  return { removedPrimitives, removedVertices, removedIndices }
}

function normalizeScene(document, targetSize, padding, originalBounds) {
  const scene = document.getRoot().getDefaultScene() ?? document.getRoot().listScenes()[0]
  if (!scene) throw new Error("Modelul nu conține o scenă glTF.")

  const size = originalBounds.max.map((value, index) => value - originalBounds.min[index])
  const center = originalBounds.min.map(
    (value, index) => (value + originalBounds.max[index]) / 2
  )
  const largestDimension = Math.max(...size)
  if (!Number.isFinite(largestDimension) || largestDimension <= 0) {
    throw new Error("Modelul are limite geometrice invalide.")
  }

  const fittedScale = targetSize / (largestDimension * padding)
  const wrapper = document.createNode("Build-normalized model")
  for (const child of [...scene.listChildren()]) wrapper.addChild(child)
  wrapper.setScale([fittedScale, fittedScale, fittedScale])
  wrapper.setTranslation(center.map((value) => -value * fittedScale))
  scene.addChild(wrapper)

  return { fittedScale, originalBounds }
}

async function optimizeModel(io, model) {
  const sourcePath = path.join(sourceDir, model.source)
  const outputPath = path.join(outputDir, model.output)
  const sourceBytes = (await stat(sourcePath)).size
  const document = await io.read(sourcePath)
  const scene = document.getRoot().getDefaultScene() ?? document.getRoot().listScenes()[0]
  if (!scene) throw new Error(`${model.source} nu conține o scenă glTF.`)

  const originalBounds = getBounds(scene)
  const before = modelStats(document)
  const removed = removePrimitivesByMaterial(document, model.removeMaterials)
  const normalization = normalizeScene(
    document,
    model.targetSize,
    model.padding,
    originalBounds
  )

  await document.transform(
    prune(),
    dedup(),
    flatten(),
    weld(),
    prune(),
    meshopt({
      encoder: MeshoptEncoder,
      level: "high",
      quantizePosition: 14,
      quantizeNormal: 10,
      quantizeTexcoord: 12,
      quantizeColor: 8,
      quantizeWeight: 8,
      quantizeGeneric: 12,
    })
  )

  await io.write(outputPath, document)
  const outputBuffer = await readFile(outputPath)
  const outputBytes = outputBuffer.byteLength

  return {
    file: model.output,
    sha256: createHash("sha256").update(outputBuffer).digest("hex"),
    sourceBytes,
    outputBytes,
    reductionPercent: Number(((1 - outputBytes / sourceBytes) * 100).toFixed(1)),
    before,
    after: modelStats(document),
    removed,
    normalization,
  }
}

async function main() {
  await mkdir(outputDir, { recursive: true })
  const hash = await sourceHash()

  if (!force) {
    try {
      const current = JSON.parse(await readFile(manifestPath, "utf8"))
      if (
        current.formatVersion === FORMAT_VERSION &&
        current.sourceHash === hash &&
        (await outputsExist(current))
      ) {
        console.log("[process-models] Modelele optimizate sunt deja actualizate.")
        return
      }
    } catch {
      // Prima generare sau manifest vechi — reconstruim mai jos.
    }
  }

  await MeshoptEncoder.ready
  const io = new NodeIO()
    .registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({
      "meshopt.encoder": MeshoptEncoder,
    })
  const assets = {}

  for (const model of models) {
    console.log(`[process-models] Optimizez ${model.source}...`)
    const result = await optimizeModel(io, model)
    assets[model.id] = result
    console.log(
      `[process-models] ${model.source}: ${formatKiB(result.sourceBytes)} -> ` +
        `${formatKiB(result.outputBytes)} (-${result.reductionPercent}%), ` +
        `${result.removed.removedVertices.toLocaleString()} vertecși eliminați la build.`
    )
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

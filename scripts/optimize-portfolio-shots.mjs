/**
 * Converts portfolio PNG screenshots to WebP and resizes for marquee display.
 * Source: public/simplesite*.png, complexsite*.png, webapp*.png
 * Output: same names with .webp extension
 */
import { readdir, stat } from "node:fs/promises"
import path from "node:path"
import sharp from "sharp"

const PUBLIC_DIR = path.resolve(process.cwd(), "public")
const PATTERN = /^(simplesite|complexsite|webapp)\d+\.png$/
const MAX_WIDTH = 960
const WEBP_QUALITY = 82

async function optimizeFile(filename) {
  const inputPath = path.join(PUBLIC_DIR, filename)
  const outputPath = path.join(PUBLIC_DIR, filename.replace(/\.png$/i, ".webp"))

  const inputStat = await stat(inputPath)
  const meta = await sharp(inputPath).metadata()
  const pipeline = sharp(inputPath).rotate()

  if (meta.width && meta.width > MAX_WIDTH) {
    pipeline.resize({ width: MAX_WIDTH, withoutEnlargement: true })
  }

  await pipeline.webp({ quality: WEBP_QUALITY, effort: 4 }).toFile(outputPath)

  const outputStat = await stat(outputPath)
  const saved = ((1 - outputStat.size / inputStat.size) * 100).toFixed(1)

  console.log(
    `[portfolio-shots] ${filename} → ${path.basename(outputPath)} ` +
      `(${(inputStat.size / 1024).toFixed(0)}KB → ${(outputStat.size / 1024).toFixed(0)}KB, -${saved}%)`
  )
}

async function main() {
  const files = (await readdir(PUBLIC_DIR))
    .filter((name) => PATTERN.test(name))
    .sort()

  if (files.length === 0) {
    console.log("[portfolio-shots] No portfolio PNGs found in public/")
    return
  }

  console.log(`[portfolio-shots] Optimizing ${files.length} images…`)
  await Promise.all(files.map(optimizeFile))
  console.log("[portfolio-shots] Done.")
}

main().catch((error) => {
  console.error("[portfolio-shots] Failed:", error)
  process.exit(1)
})

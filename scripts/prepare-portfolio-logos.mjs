/**
 * Strips solid light/dark backgrounds from portfolio logos so CSS
 * brightness(0) invert(1) yields white marks on transparent areas only.
 */
import { writeFile } from "node:fs/promises"
import path from "node:path"
import sharp from "sharp"

const PORTFOLIO_DIR = path.resolve(process.cwd(), "public/portfolio")

/** @type {Array<{ file: string; mode: "light" | "dark" | "both" }>} */
const LOGOS = [
  { file: "garmedi-logo.png", mode: "light" },
  { file: "ltbt-logo.png", mode: "both" },
  { file: "eges-logo.png", mode: "dark" },
  { file: "sunday-plan-logo.png", mode: "dark" },
  { file: "la-calul-alb-logo.png", mode: "dark" },
]

const LIGHT_CUTOFF = 242
const DARK_CUTOFF = 18

function shouldMakeTransparent(r, g, b, mode) {
  const isLight = r >= LIGHT_CUTOFF && g >= LIGHT_CUTOFF && b >= LIGHT_CUTOFF
  const isDark = r <= DARK_CUTOFF && g <= DARK_CUTOFF && b <= DARK_CUTOFF
  if (mode === "light") return isLight
  if (mode === "dark") return isDark
  return isLight || isDark
}

async function stripBackground({ file, mode }) {
  const inputPath = path.join(PORTFOLIO_DIR, file)
  const { data, info } = await sharp(inputPath)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true })

  let stripped = 0
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i]
    const g = data[i + 1]
    const b = data[i + 2]
    if (shouldMakeTransparent(r, g, b, mode)) {
      data[i + 3] = 0
      stripped += 1
    }
  }

  const output = await sharp(data, {
    raw: { width: info.width, height: info.height, channels: 4 },
  })
    .png({ compressionLevel: 9 })
    .toBuffer()

  await writeFile(inputPath, output)

  console.log(`${file}: ${stripped} px transparent (${mode} bg)`)
}

for (const logo of LOGOS) {
  await stripBackground(logo)
}

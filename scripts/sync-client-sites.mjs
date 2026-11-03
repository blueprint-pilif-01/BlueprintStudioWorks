import { access, cp, mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises"
import path from "node:path"
import { fileURLToPath } from "node:url"
import process from "node:process"
import { rebaseSrcsetAssets, rebaseVitePreloadAssets } from "./lib/client-site-asset-paths.mjs"

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const rootDir = path.resolve(__dirname, "..")
const clientSitesDir = path.join(rootDir, "public", "client-sites")
const configPath = path.join(rootDir, "config", "site-tracker.json")

const log = (message) => console.log(`[site-tracker] ${message}`)
const warn = (message) => console.warn(`[site-tracker] ${message}`)

const textAssetExtensions = new Set([".html", ".js", ".mjs", ".css"])
const localAssetPattern = /\.(?:css|js|mjs|png|jpe?g|webp|gif|svg|avif|ico|bmp|mp4|webm|mov|ogg|mp3|wav|woff2?|ttf|otf|eot|pdf|json|webmanifest)$/i

async function ensureDir(dir) {
  await mkdir(dir, { recursive: true })
}

function toPosixPath(value) {
  return value.split(path.sep).join("/")
}

function splitUrlPath(value) {
  const match = value.match(/^([^?#]*)([?#].*)?$/)
  return {
    pathname: match?.[1] ?? value,
    suffix: match?.[2] ?? "",
  }
}

function decodeUrlPath(value) {
  try {
    return decodeURIComponent(value)
  } catch {
    return value
  }
}

function normalizeAssetPath(value) {
  const { pathname } = splitUrlPath(value)
  return decodeUrlPath(pathname.replace(/^\/+/, "")).replace(/\\/g, "/").toLowerCase()
}

function toDocumentRelativeAsset(value) {
  return `.${value}`
}

function toFileRelativeAsset(value, filePath, destinationPath) {
  const { pathname, suffix } = splitUrlPath(value)
  const decodedPath = decodeUrlPath(pathname.replace(/^\/+/, ""))
  const targetPath = path.join(destinationPath, decodedPath)
  let relativePath = toPosixPath(path.relative(path.dirname(filePath), targetPath))

  if (!relativePath.startsWith(".")) {
    relativePath = `./${relativePath}`
  }

  return `${relativePath}${suffix}`
}

async function collectFiles(dir, baseDir = dir, files = []) {
  const entries = await readdir(dir, { withFileTypes: true })

  for (const entry of entries) {
    const entryPath = path.join(dir, entry.name)

    if (entry.isDirectory()) {
      await collectFiles(entryPath, baseDir, files)
    } else if (entry.isFile()) {
      files.push(entryPath)
    }
  }

  return files
}

async function collectExistingFiles(destinationPath) {
  const files = await collectFiles(destinationPath)
  return new Set(
    files.map((filePath) => toPosixPath(path.relative(destinationPath, filePath)).toLowerCase())
  )
}

function buildExistingPrefixes(existingFiles) {
  const prefixes = new Set()

  for (const file of existingFiles) {
    const parts = file.split("/")
    for (let index = 1; index < parts.length; index += 1) {
      prefixes.add(`${parts.slice(0, index).join("/")}/`)
    }
  }

  return prefixes
}

function staticPrefixForAsset(value) {
  const { pathname } = splitUrlPath(value)
  const normalized = decodeUrlPath(pathname.replace(/^\/+/, "")).replace(/\\/g, "/").toLowerCase()
  const interpolationIndex = normalized.search(/\$\{|%7b|%7B/)

  if (interpolationIndex === -1) {
    return normalized
  }

  const prefix = normalized.slice(0, interpolationIndex)
  const slashIndex = prefix.lastIndexOf("/")

  return slashIndex >= 0 ? prefix.slice(0, slashIndex + 1) : ""
}

function isKnownLocalAssetReference(value, existingFiles, existingPrefixes) {
  if (!value.startsWith("/") || value.startsWith("//")) return false

  const { pathname } = splitUrlPath(value)
  if (!localAssetPattern.test(pathname)) return false

  const normalizedPath = normalizeAssetPath(value)
  if (existingFiles.has(normalizedPath)) return true

  const prefix = staticPrefixForAsset(value)
  return !!prefix && existingPrefixes.has(prefix)
}

function rewriteDocumentRelativeAssets(content, existingFiles, existingPrefixes) {
  return rebaseSrcsetAssets(content, (assetPath) =>
    isKnownLocalAssetReference(assetPath, existingFiles, existingPrefixes)
  )
    .replace(/(src|href|content)=(["'])(\/(?!\/)[^"']+)\2/gi, (match, attr, quote, assetPath) => {
      if (!isKnownLocalAssetReference(assetPath, existingFiles, existingPrefixes)) return match
      return `${attr}=${quote}${toDocumentRelativeAsset(assetPath)}${quote}`
    })
    .replace(/url\(\s*(["']?)(\/(?!\/)[^"')]+)\1\s*\)/gi, (match, quote, assetPath) => {
      if (!isKnownLocalAssetReference(assetPath, existingFiles, existingPrefixes)) return match
      return `url(${quote}${toDocumentRelativeAsset(assetPath)}${quote})`
    })
    .replace(/(["'`])(\/(?!\/)[^"'`]+)\1/g, (match, quote, assetPath) => {
      if (!isKnownLocalAssetReference(assetPath, existingFiles, existingPrefixes)) return match
      return `${quote}${toDocumentRelativeAsset(assetPath)}${quote}`
    })
    // Template expressions can contain quotes or nested templates. Rebase only
    // the static head when it points into an existing local asset directory.
    .replace(/`(\/(?!\/)[^`]*?\$\{)/g, (match, assetPath) => {
      const prefix = staticPrefixForAsset(assetPath)
      if (!prefix || !existingPrefixes.has(prefix)) return match
      return '`' + toDocumentRelativeAsset(assetPath)
    })
}

function rewriteCssRelativeAssets(content, filePath, destinationPath, existingFiles, existingPrefixes) {
  return content
    .replace(/url\(\s*(["']?)(\/(?!\/)[^"')]+)\1\s*\)/gi, (match, quote, assetPath) => {
      if (!isKnownLocalAssetReference(assetPath, existingFiles, existingPrefixes)) return match

      const rebasedPath = toFileRelativeAsset(assetPath, filePath, destinationPath)
      const pathQuote = quote || (/\s/.test(rebasedPath) ? `"` : "")
      return `url(${pathQuote}${rebasedPath}${pathQuote})`
    })
    .replace(/(["'])(\/(?!\/)[^"']+)\1/g, (match, quote, assetPath) => {
      if (!isKnownLocalAssetReference(assetPath, existingFiles, existingPrefixes)) return match
      return `${quote}${toFileRelativeAsset(assetPath, filePath, destinationPath)}${quote}`
    })
}

async function rewriteLocalAssetReferences(destinationPath) {
  const files = await collectFiles(destinationPath)
  const existingFiles = await collectExistingFiles(destinationPath)
  const existingPrefixes = buildExistingPrefixes(existingFiles)
  const baseHref = `/client-sites/${encodeURIComponent(path.basename(destinationPath))}/`
  let rewriteCount = 0

  for (const filePath of files) {
    const extension = path.extname(filePath).toLowerCase()
    if (!textAssetExtensions.has(extension)) continue

    const original = await readFile(filePath, "utf8")
    let rewritten = extension === ".css"
      ? rewriteCssRelativeAssets(original, filePath, destinationPath, existingFiles, existingPrefixes)
      : rewriteDocumentRelativeAssets(original, existingFiles, existingPrefixes)

    if (extension === ".js" || extension === ".mjs") {
      rewritten = rebaseVitePreloadAssets(rewritten, baseHref)
    }

    if (rewritten !== original) {
      await writeFile(filePath, rewritten, "utf8")
      rewriteCount += 1
    }
  }

  return rewriteCount
}

async function normalizeExistingClientSiteAssets(configuredSlugs) {
  const entries = await readdir(clientSitesDir, { withFileTypes: true })

  for (const entry of entries) {
    if (!entry.isDirectory() || configuredSlugs.has(entry.name)) continue

    const destinationPath = path.join(clientSitesDir, entry.name)
    const rewrittenFiles = await rewriteLocalAssetReferences(destinationPath)

    if (rewrittenFiles > 0) {
      log(`Asset paths normalizate pentru folder existent ${entry.name} în ${rewrittenFiles} fișiere`)
    }
  }
}

async function syncSite(site, { normalizeOnly = false } = {}) {
  if (site.syncEnabled === false) {
    log(`Sincronizare dezactivată pentru ${site.name}; păstrez copia existentă.`)
    return
  }

  if (!site.name || !site.slug) {
    warn(`Configuratia pentru site este incompletă: ${JSON.stringify(site)}`)
    return
  }

  if (!site.sourceDir) {
    warn(`Configuratia pentru ${site.name} nu include "sourceDir"`)
    return
  }

  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(site.slug)) {
    throw new Error(`Invalid client-site slug: ${site.slug}`)
  }

  const sourcePath = path.resolve(rootDir, site.sourceDir)
  const destinationPath = path.join(clientSitesDir, site.slug)
  if (path.dirname(path.resolve(destinationPath)) !== path.resolve(clientSitesDir)) {
    throw new Error('Client-site destination must be inside public/client-sites.')
  }
  const baseHref = `/client-sites/${site.slug}/`

  if (normalizeOnly) {
    if (site.preserveRouting) return
    const rewrittenFiles = await rewriteLocalAssetReferences(destinationPath)
    log(`Asset paths normalizate pentru ${site.name} în ${rewrittenFiles} fișiere; versiunea existentă păstrată.`)
    return
  }

  log(`Procesez ${site.name}...`)
  log(`  Sursă: ${sourcePath}`)
  log(`  Destinație: ${destinationPath}`)

  try {
    await access(sourcePath)
  } catch (error) {
    const projectDir = path.dirname(sourcePath)
    warn(`Sursa lipsă pentru ${site.name} la ${sourcePath}`)
    warn(`  Rulează "npm run build" în ${projectDir}`)
    warn(`  Eroare: ${error.message}`)
    return
  }

  try {
    await rm(destinationPath, { recursive: true, force: true })
    await ensureDir(path.dirname(destinationPath))
    await cp(sourcePath, destinationPath, { recursive: true })
    log(`  Copiat cu succes`)
  } catch (error) {
    warn(`Eroare la copierea ${site.name}: ${error.message}`)
    throw error
  }

  try {
    const indexFiles = (await collectFiles(destinationPath)).filter(
      (filePath) => path.basename(filePath).toLowerCase() === "index.html"
    )

    for (const indexPath of indexFiles) {
      let html = await readFile(indexPath, "utf8")

      // Remove any existing base tags and tracker scripts
      html = html
        .replace(/<base[^>]*>\s*/gi, "")
        .replace(/<script[^>]+data-bsw="site-tracker-bootstrap"[^>]*>[\s\S]*?<\/script>\s*/gi, "")

      const injection = [
        site.injectBase === false ? '' : `<base data-bsw="site-tracker-base" href="${baseHref}">`,
        `<script data-bsw="site-tracker-bootstrap">
(function(){
  try {
    var slug = "${site.slug}";
    var siteName = "${site.name}";
    var targetPath = ${site.preserveRouting ? 'window.location.pathname.replace(/\\/index\\.html$/, "/") + window.location.search + window.location.hash' : '"/"'};
    var originalPushState = history.pushState;
    var originalReplaceState = history.replaceState;

    function notifyParent() {
      try {
        var payload = {
          source: "bsw-site-tracker",
          slug: slug,
          siteName: siteName,
          path: window.location.pathname + window.location.search + window.location.hash
        };
        if (window.parent && window.parent !== window && typeof window.parent.postMessage === "function") {
          window.parent.postMessage(payload, "*");
        }
      } catch (notifyError) {
        console.warn("[site-tracker] notify error", notifyError);
      }
    }

    function patchHistory() {
      history.pushState = function patchedPushState() {
        var result = originalPushState.apply(history, arguments);
        notifyParent();
        return result;
      };

      history.replaceState = function patchedReplaceState() {
        var result = originalReplaceState.apply(history, arguments);
        notifyParent();
        return result;
      };
    }

    window.addEventListener("popstate", notifyParent);

    if (window.location.pathname !== targetPath) {
      originalReplaceState.call(history, null, "", targetPath);
    }

    patchHistory();

    window.__BSW_SITE_SLUG = slug;
    window.__BSW_SITE_NAME = siteName;

    notifyParent();
  } catch (error) {
    console.warn("[site-tracker] history patch failed", error);
  }
})();
</script>`,
      ].join("\n    ")

      html = html.replace(/<head([^>]*)>/i, `<head$1>\n    ${injection}\n`)
      await writeFile(indexPath, html, "utf8")
    }
  } catch (error) {
    warn(`Nu am putut insera metadata pentru ${site.name}: ${error.message}`)
  }

  try {
    const rewrittenFiles = site.preserveRouting ? 0 : await rewriteLocalAssetReferences(destinationPath)
    if (rewrittenFiles > 0) {
      log(`  Asset paths normalizate în ${rewrittenFiles} fișiere`)
    }
  } catch (error) {
    warn(`Nu am putut normaliza asset-urile pentru ${site.name}: ${error.message}`)
  }

  log(`Am sincronizat ${site.name} → ${destinationPath.replace(rootDir, ".")}`)
}

async function main() {
  try {
    log(`Încep sincronizarea site-urilor client...`)
    log(`  Root dir: ${rootDir}`)
    log(`  Config: ${configPath}`)
    log(`  Destinație: ${clientSitesDir}`)

    const configRaw = await readFile(configPath, "utf8")
    const trackerConfig = JSON.parse(configRaw)
    
    if (!trackerConfig || typeof trackerConfig !== 'object') {
      throw new Error(`Config invalid: ${typeof trackerConfig}`)
    }

    const allSites = Array.isArray(trackerConfig?.sites) ? trackerConfig.sites : []
    const args = process.argv.slice(2)
    const normalizeOnly = args[0] === '--normalize-only'
    if (normalizeOnly) args.shift()
    if (args.length && (args.length !== 2 || args[0] !== '--site')) {
      throw new Error('Usage: sync-client-sites.mjs [--normalize-only] [--site slug]')
    }
    const selectedSlug = args[1]
    const sites = selectedSlug ? allSites.filter(site => site.slug === selectedSlug) : allSites
    if (selectedSlug && sites.length === 0) throw new Error(`Unknown client-site: ${selectedSlug}`)
    if (selectedSlug && !normalizeOnly && sites[0].syncEnabled !== false) {
      await access(path.resolve(rootDir, sites[0].sourceDir, 'index.html'))
    }
    
    if (sites.length === 0) {
      warn(`Nu s-au găsit site-uri în configurație`)
      return
    }

    log(`Găsite ${sites.length} site-uri de sincronizat`)

    await ensureDir(clientSitesDir)

    const configuredSlugs = new Set(sites.map((site) => site.slug).filter(Boolean))

    for (const site of sites) {
      try {
        await syncSite(site, { normalizeOnly })
      } catch (error) {
        warn(`Eroare la sincronizarea ${site?.name || 'unknown'}: ${error.message}`)
        if (selectedSlug || normalizeOnly) throw error
        // Continuă cu următorul site
      }
    }

    if (!selectedSlug) await normalizeExistingClientSiteAssets(configuredSlugs)

    log(`Sincronizare completă!`)
  } catch (error) {
    console.error(`[site-tracker] Eroare critică:`, error)
    throw error
  }
}

main().catch((error) => {
  console.error("[site-tracker] Eroare la sincronizarea site-urilor:", error)
  process.exit(1)
})

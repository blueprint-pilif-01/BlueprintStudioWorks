// Vite builds with base "/" resolve preload dependencies at runtime. These
// paths are assembled from a dependency table, so literal-URL rewrites miss them.
const rootPreloadResolver = /(\b[\w$]+\s*=\s*["']modulepreload["']\s*,\s*[\w$]+\s*=\s*function\s*\(\s*([\w$]+)\s*\)\s*\{\s*return\s*)(["'])\/\3(\s*\+\s*\2\s*;?\s*\})/g

export function rebaseVitePreloadAssets(content, baseHref) {
  return content.replace(rootPreloadResolver, (_match, prefix, _parameter, _quote, suffix) => {
    return `${prefix}${JSON.stringify(baseHref)}${suffix}`
  })
}

export function rebaseSrcsetAssets(content, isKnownLocalAsset) {
  return content.replace(
    /(^|[\s,"'`])(\/(?!\/)[^\s,"'`]+)(\s+(?:\d+(?:\.\d+)?|\.\d+)[wx])(?=\s*(?:,|["'`]|$))/g,
    (match, prefix, assetPath, descriptor) => {
      return isKnownLocalAsset(assetPath) ? `${prefix}.${assetPath}${descriptor}` : match
    },
  )
}

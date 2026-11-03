import assert from 'node:assert/strict'
import test from 'node:test'
import { runInNewContext } from 'node:vm'
import { rebaseSrcsetAssets, rebaseVitePreloadAssets } from './client-site-asset-paths.mjs'

const fixtures = [
  {
    slug: 'alphapixels',
    source: 'const SO="modulepreload",xO=function(i){return"/"+i}; globalThis.resolveAsset=xO;',
    dependencies: ['assets/PixelBlast-DOgXQiio.js', 'assets/PixelBlast-DUWsvKwN.css'],
  },
  {
    slug: 'alorabright',
    source: 'const QE="modulepreload",ZE=function(s){return"/"+s}; globalThis.resolveAsset=ZE;',
    dependencies: ['assets/GlowCursor-NY0tlVed.js', 'assets/GlowCursor-B7HvjeG2.css'],
  },
  {
    slug: 'garmendi',
    source: 'const zb="modulepreload",Db=function(a){return"/"+a}; globalThis.resolveAsset=Db;',
    dependencies: ['assets/catalog.js', 'assets/catalog.css'],
  },
]

for (const { slug, source, dependencies } of fixtures) {
  test(`${slug}: lazy JS and CSS stay in the client site after navigation`, () => {
    const baseHref = `/client-sites/${slug}/`
    const rewritten = rebaseVitePreloadAssets(source, baseHref)
    const context = {}
    runInNewContext(rewritten, context, { timeout: 1000 })

    for (const dependency of dependencies) {
      const url = new URL(context.resolveAsset(dependency), 'https://preview.test/products/example')
      assert.equal(url.pathname, `${baseHref}${dependency}`)
    }
    assert.equal(rebaseVitePreloadAssets(rewritten, baseHref), rewritten)
  })
}

test('supports whitespace, single quotes and renamed resolver parameters', () => {
  const source = `const rel = 'modulepreload', assetUrl = function ($dep) {
    return '/' + $dep;
  }; globalThis.resolveAsset = assetUrl;`
  const context = {}
  runInNewContext(rebaseVitePreloadAssets(source, '/client-sites/example/'), context, { timeout: 1000 })
  assert.equal(context.resolveAsset('assets/page.css'), '/client-sites/example/assets/page.css')
})

test('leaves router paths, API URLs, imports and already rebased helpers unchanged', () => {
  const sources = [
    'const route=function(path){return"/"+path}',
    'const url="/api/items"; const load=()=>import("./page.js")',
    'const rel="modulepreload",url=function(dep){return"/client-sites/mamayah/"+dep}',
    'const rel="modulepreload",url=function(dep){return"https://cdn.example/"+dep}',
    'const rel="modulepreload",url=function(dep,importer){return new URL(dep,importer).href}',
  ]
  for (const source of sources) {
    assert.equal(rebaseVitePreloadAssets(source, '/client-sites/example/'), source)
  }
})

test('rebases known responsive image candidates in HTML and bundled JSX', () => {
  const known = new Set(['/hero-480.webp', '/hero-960.webp'])
  for (const source of [
    '<img srcset="/hero-480.webp 148w, /hero-960.webp 294w">',
    '({srcSet:"/hero-480.webp 1x, /hero-960.webp 2x"})',
  ]) {
    const rewritten = rebaseSrcsetAssets(source, candidate => known.has(candidate))
    assert.equal(rewritten, source.replaceAll('"/hero-', '"./hero-').replaceAll(', /hero-', ', ./hero-'))
    assert.equal(rebaseSrcsetAssets(rewritten, candidate => known.has(candidate)), rewritten)
  }
})

test('leaves external, data, missing and already relative image candidates unchanged', () => {
  const source = '<img srcset="https://cdn.example/hero.webp 1x, //cdn.example/hero.webp 2x, data:image/png;base64,AAAA 3x, /missing.webp 4x, ./hero.webp 5x">'
  assert.equal(rebaseSrcsetAssets(source, candidate => candidate === '/hero.webp'), source)
})

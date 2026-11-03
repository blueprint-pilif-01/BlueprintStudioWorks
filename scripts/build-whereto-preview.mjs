import { spawn } from 'node:child_process'
import { readFile, access } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const root = fileURLToPath(new URL('../', import.meta.url))
const config = JSON.parse(await readFile(path.join(root, 'config/site-tracker.json'), 'utf8'))
const site = config.sites.find(site => site.slug === 'whereto')
if (!site) throw new Error('Whereto is missing from the client-sites configuration.')
const destination = path.resolve(root, site.sourceDir)
const web = path.dirname(destination)
const project = path.resolve(web, '../..')
// Vite clears its output directory: constrain it to the dedicated preview folder.
if (path.basename(web) !== 'web' || path.basename(destination) !== 'dist-presentation' || path.relative(project, web) !== path.join('apps', 'web')) {
  throw new Error('Unexpected Whereto preview destination.')
}
const cli = name => path.join(project, 'node_modules', ...name.split('/'))
async function run(script, args) {
  await access(script)
  await new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [script, ...args], { cwd: web, stdio: 'inherit', shell: false, windowsHide: true })
    child.once('error', reject)
    child.once('exit', code => code === 0 ? resolve() : reject(new Error(`Whereto build failed (${code}).`)))
  })
}
console.log('[whereto] Building the bundled presentation...')
await run(cli('typescript/bin/tsc'), ['--noEmit'])
await run(cli('vite/bin/vite.js'), ['build', '--mode', 'presentation', '--base', '/client-sites/whereto/', '--outDir', destination])

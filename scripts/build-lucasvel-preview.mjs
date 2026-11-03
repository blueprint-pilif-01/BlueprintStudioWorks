import { spawn } from 'node:child_process'
import { access, readFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))
const config = JSON.parse(await readFile(path.join(root, 'config/site-tracker.json'), 'utf8'))
const site = config.sites.find(site => site.slug === 'lucasvel')
if (!site) throw new Error('Lucasvel is missing from the client-sites configuration.')
const source = path.resolve(root, '../LucasVel/lucasvel-site')
if (path.resolve(root, site.sourceDir) !== path.join(source, 'dist-presentation')) {
  throw new Error('Unexpected Lucasvel presentation destination.')
}

async function run(cwd, script, args = []) {
  await access(script)
  await new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [script, ...args], {
      cwd, stdio: 'inherit', shell: false, windowsHide: true,
    })
    child.once('error', reject)
    child.once('exit', code => code === 0 ? resolve() : reject(new Error(`Lucasvel preview failed (${code}).`)))
  })
}

console.log('[lucasvel] Building and syncing the Client Sites presentation...')
await run(source, path.join(source, 'scripts/build-client-sites.mjs'))
await run(root, path.join(root, 'scripts/sync-client-sites.mjs'), ['--site', 'lucasvel'])

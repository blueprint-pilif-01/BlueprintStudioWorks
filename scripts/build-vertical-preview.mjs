import { spawn } from 'node:child_process'
import { access, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))
const config = JSON.parse(await readFile(path.join(root, 'config/site-tracker.json'), 'utf8'))
const site = config.sites.find(site => site.slug === 'biserica-vertical')
if (!site) throw new Error('Biserica Vertical is missing from the client-sites configuration.')
const frontend = path.resolve(root, '../BisericaVertical/frontend')
const destination = path.resolve(root, site.sourceDir)
// Vite clears the output: only allow this project's dedicated preview folder.
if (destination !== path.join(frontend, 'dist-presentation')) {
  throw new Error('Unexpected Biserica Vertical preview destination.')
}

async function run(script, args) {
  const cli = path.join(frontend, 'node_modules', ...script.split('/'))
  await access(cli)
  await new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [cli, ...args], {
      cwd: frontend, stdio: 'inherit', shell: false, windowsHide: true,
    })
    child.once('error', reject)
    child.once('exit', code => code === 0 ? resolve() : reject(new Error(`Vertical build failed (${code}).`)))
  })
}

console.log('[vertical] Building the church and youth presentation...')
await run('typescript/bin/tsc', ['-b'])
await run('vite/bin/vite.js', ['build', '--mode', 'presentation', '--base', '/client-sites/biserica-vertical/', '--outDir', destination])
await writeFile(path.join(destination, '.htaccess'), `<IfModule mod_rewrite.c>
  RewriteEngine On
  RewriteBase /client-sites/biserica-vertical/
  RewriteCond %{REQUEST_FILENAME} !-f
  RewriteCond %{REQUEST_FILENAME} !-d
  RewriteRule ^ index.html [L]
</IfModule>
`)

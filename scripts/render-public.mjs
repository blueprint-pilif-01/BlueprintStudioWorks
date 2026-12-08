import { build } from 'vite';
import { PassThrough } from 'node:stream';
import { text } from 'node:stream/consumers';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { renderToPipeableStream } from 'react-dom/server';

function render(element) {
  return new Promise((accept, reject) => {
    const timer = setTimeout(() => { stream.abort(); reject(new Error('Page render timed out')); }, 15000);
    const stream = renderToPipeableStream(element, {
      onAllReady() {
        const body = new PassThrough();
        stream.pipe(body);
        text(body).then(accept, reject).finally(() => clearTimeout(timer));
      },
      onError(error) { clearTimeout(timer); reject(error); },
    });
  });
}

const work = resolve('node_modules/.cache/public-render');
const outDir = resolve('dist');
await build({
  publicDir: false,
  ssr: { noExternal: true, external: ['react', 'react-dom', 'react-dom/server', 'react/jsx-runtime'] },
  build: { ssr: 'scripts/public-entry.tsx', outDir: work, emptyOutDir: true, copyPublicDir: false,
    rollupOptions: { output: { manualChunks: () => undefined, entryFileNames: 'entry.mjs', chunkFileNames: 'chunks/[name]-[hash].mjs' } } },
});
const { pages, elementFor } = await import(pathToFileURL(join(work, 'entry.mjs')).href);
const template = await readFile(join(outDir, 'index.html'), 'utf8');
const outlet = '<div id="root"></div>';
if (!template.includes(outlet)) throw new Error('Expected a fresh client build');
const outputs = new Map();
for (const page of pages) {
  if (!/^\/(?:[a-z0-9-]+(?:\/[a-z0-9-]+)*)?$/.test(page.path)) throw new Error('Invalid public path');
  const markup = await render(elementFor(page.path));
  if (!/<(?:h1|h2)\b/i.test(markup)) throw new Error('Missing page heading at ' + page.path);
  const directory = join(outDir, page.path.slice(1));
  await mkdir(directory, { recursive: true });
  const escape = value => value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
  let html = template.replace(outlet, () => '<div id="root" data-rendered-route="' + page.path + '">' + markup + '</div>');
  if (page.title) html = html.replace(/<title\b[^>]*>[\s\S]*?<\/title>/i, () => '<title>' + escape(page.title) + '</title>');
  if (page.description) html = html.replace(/<meta\b[^>]*name=["']description["'][^>]*>/i, () => '<meta name="description" content="' + escape(page.description) + '">');
  const rootCanonical = template.match(/<link\b[^>]*rel="canonical"[^>]*href="(https?:\/\/[^\"]+)"/i)?.[1];
  if (rootCanonical) {
    const canonical = escape(new URL(page.path, rootCanonical).href);
    html = html.replace(/(<link\b[^>]*rel="canonical"[^>]*href=")[^"]+/i, (_, start) => start + canonical)
      .replace(/(<meta\b[^>]*property="og:url"[^>]*content=")[^"]+/i, (_, start) => start + canonical);
  }
  outputs.set(join(directory, 'index.html'), html);
}
await writeFile(join(outDir, 'app-shell.html'), template);
for (const [file, html] of outputs) await writeFile(file, html);
console.log('Rendered ' + pages.length + ' public pages.');

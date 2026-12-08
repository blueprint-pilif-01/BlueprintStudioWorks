/**
 * Starts monitoring-kit/demo-site.cjs on a free local port, as its own
 * process, the way a real monitored site would run.
 */
const net = require('node:net');
const os = require('node:os');
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');

const DEMO = path.join(__dirname, '..', '..', '..', 'monitoring-kit', 'demo-site.cjs');

function freePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });
}

/**
 * @param options.key  the site key (at least 32 characters); empty = summary off
 * @param options.site the slug the demo reports
 * @param options.port a port reserved beforehand with freePort(); otherwise a free one is picked
 * @returns {Promise<{ base: string, port: number, hit(path): Promise<number>, stop(): Promise<void> }>}
 */
async function startDemoSite({ key = '', site = 'demo', port: wanted } = {}) {
  const port = wanted || (await freePort());
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'monitor-demo-'));
  const child = spawn(process.execPath, [DEMO], {
    env: { ...process.env, PORT: String(port), DEMO_KEY: key, DEMO_SITE: site, DEMO_DIR: dir },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('demo site did not start')), 10000);
    child.stdout.on('data', (chunk) => {
      if (String(chunk).includes('demo site on')) {
        clearTimeout(timer);
        resolve();
      }
    });
    child.on('exit', (code) => {
      clearTimeout(timer);
      reject(new Error(`demo site ended early (${code})`));
    });
  });
  const base = `http://127.0.0.1:${port}`;
  return {
    base,
    port,
    /** GETs a path of the demo site (/boom, /break, /mend) and returns the status. */
    async hit(route) {
      const res = await fetch(`${base}${route}`);
      await res.arrayBuffer();
      // The kit writes its record after the response; give it a moment.
      await new Promise((resolve) => setTimeout(resolve, 250));
      return res.status;
    },
    async stop() {
      if (child.exitCode === null) {
        await new Promise((resolve) => {
          child.once('exit', resolve);
          child.kill();
        });
      }
      fs.rmSync(dir, { recursive: true, force: true });
    },
  };
}

module.exports = { startDemoSite, freePort };

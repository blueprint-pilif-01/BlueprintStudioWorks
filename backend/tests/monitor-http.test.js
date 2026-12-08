const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { request, checkUrl, describeFailure, MAX_BYTES } = require('../lib/monitor/http');
const { observe } = require('../lib/monitor/poller');

process.env.MONITOR_SECRET = 'test-secret-test-secret-test-secret-0001';
const { encryptSiteKey } = require('../lib/monitor/crypto');

/** A local server; resolves with its base address and a list of what it was asked. */
function serve(handler) {
  return new Promise((resolve) => {
    const seen = [];
    const server = http.createServer((req, res) => {
      seen.push({ url: req.url, authorization: req.headers.authorization || null });
      handler(req, res);
    });
    server.listen(0, '127.0.0.1', () => {
      resolve({
        base: `http://127.0.0.1:${server.address().port}`,
        seen,
        close: () => new Promise((done) => {
          server.closeAllConnections();
          server.close(done);
        }),
      });
    });
  });
}

test('only https addresses are asked; plain http just for this machine, and never in production', () => {
  const allowed = (url, options) => assert.equal(checkUrl(url, options).href, new URL(url).href);
  const refused = (url, options) => assert.throws(() => checkUrl(url, options), { code: 'URL_NOT_ALLOWED' });

  allowed('https://exemplu.ro/api/health');
  allowed('http://127.0.0.1:4099/api/health', { allowLocal: true });
  allowed('http://localhost:4099/api/health', { allowLocal: true });

  refused('http://exemplu.ro/api/health', { allowLocal: true });
  refused('http://localhost.exemplu.ro/api/health', { allowLocal: true });
  refused('http://127.0.0.1.exemplu.ro/', { allowLocal: true });
  refused('http://192.168.1.10/api/health', { allowLocal: true });
  refused('http://127.0.0.1:4099/api/health', { allowLocal: false });
  refused('https://utilizator:parola@exemplu.ro/');
  refused('ftp://exemplu.ro/');
  refused('file:///etc/passwd');
  refused('javascript:alert(1)');
  refused('exemplu.ro');
  refused('');

  const before = process.env.NODE_ENV;
  process.env.NODE_ENV = 'production';
  try {
    refused('http://127.0.0.1:4099/api/health');
    allowed('https://exemplu.ro/');
  } finally {
    if (before === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = before;
  }
});

test('a request to a refused address is never made', async () => {
  await assert.rejects(request('http://exemplu.invalid/api/health'), { code: 'URL_NOT_ALLOWED' });
});

test('a redirect is not followed and the key does not travel with it', async () => {
  const elsewhere = await serve((req, res) => res.end('{"ok":true}'));
  const site = await serve((req, res) => {
    if (req.url === '/api/health') {
      res.setHeader('Content-Type', 'application/json');
      return res.end('{"ok":true}');
    }
    res.writeHead(302, { Location: `${elsewhere.base}/stolen` });
    res.end();
  });
  try {
    const answer = await request(`${site.base}/api/monitor/summary`, { headers: { Authorization: 'Bearer the-key' } });
    assert.equal(answer.status, 302);
    assert.equal(elsewhere.seen.length, 0);

    // The same through the poller's own eyes: the site is up, its summary is not usable.
    const observed = await observe(
      {
        slug: 'demo',
        healthUrl: `${site.base}/api/health`,
        summaryUrl: `${site.base}/api/monitor/summary`,
        keyEncrypted: encryptSiteKey('k'.repeat(43), 'demo'),
      },
      { request, sleep: async () => {}, retryDelayMs: 0 }
    );
    assert.equal(observed.state, 'degraded');
    assert.match(observed.error, /redirecționare \(cod 302\)/);
    assert.equal(elsewhere.seen.length, 0);
    assert.ok(site.seen.some((hit) => hit.authorization === `Bearer ${'k'.repeat(43)}`));
  } finally {
    await site.close();
    await elsewhere.close();
  }
});

test('an answer larger than 256 KB is cut off, announced or not', async () => {
  const big = Buffer.alloc(MAX_BYTES + 1024, 'a');
  const site = await serve((req, res) => {
    if (req.url === '/declared') return res.end(big);
    if (req.url === '/exact') return res.end(big.subarray(0, MAX_BYTES));
    // No Content-Length: the size is only known while reading.
    res.write(big.subarray(0, 100 * 1024));
    setTimeout(() => res.end(big.subarray(100 * 1024)), 20);
  });
  try {
    await assert.rejects(request(`${site.base}/declared`), { code: 'TOO_LARGE' });
    await assert.rejects(request(`${site.base}/streamed`), { code: 'TOO_LARGE' });
    const exact = await request(`${site.base}/exact`);
    assert.equal(exact.text.length, MAX_BYTES);
  } finally {
    await site.close();
  }
});

test('a site that does not answer in time is given up on', async () => {
  const site = await serve(() => {});
  try {
    const started = Date.now();
    await assert.rejects(request(`${site.base}/api/health`, { timeoutMs: 150 }), { code: 'TIMEOUT' });
    assert.ok(Date.now() - started < 2000);
  } finally {
    await site.close();
  }
});

test('failures are described in plain words, without the address', async () => {
  const site = await serve((req, res) => res.end('ok'));
  const dead = site.base;
  await site.close();
  let failure = null;
  try {
    await request(`${dead}/api/health?secret=1`);
  } catch (err) {
    failure = err;
  }
  assert.ok(failure);
  const text = describeFailure(failure);
  assert.equal(text, 'conexiunea a fost refuzată');
  assert.equal(describeFailure(Object.assign(new Error('x'), { code: 'ENOTFOUND' })), 'adresa nu a fost găsită (DNS)');
  assert.equal(describeFailure(Object.assign(new Error('x'), { code: 'CERT_HAS_EXPIRED' })), 'certificatul de securitate a expirat');
  assert.equal(describeFailure(new Error(`boom at ${dead}`)), 'nu s-a putut face legătura');
});

test('health: only a 200 whose JSON does not say ok:false counts; a health-only site may answer plain text', async () => {
  let answer = { status: 200, body: '{"ok":true,"site":"demo"}' };
  const site = await serve((req, res) => {
    res.statusCode = answer.status;
    res.end(answer.body);
  });
  const ctx = { request, sleep: async () => {}, retryDelayMs: 0 };
  const healthOnly = { slug: 'simplu', healthUrl: `${site.base}/`, summaryUrl: null };
  const state = async (target) => (await observe(target, ctx)).state;
  try {
    assert.equal(await state(healthOnly), 'ok');
    answer = { status: 200, body: 'OK' };
    assert.equal(await state(healthOnly), 'ok');
    answer = { status: 200, body: '{"ok":false}' };
    assert.equal(await state(healthOnly), 'down');
    answer = { status: 503, body: '{"ok":true}' };
    assert.equal(await state(healthOnly), 'down');
    answer = { status: 204, body: '' };
    assert.equal(await state(healthOnly), 'down');

    // A site with a summary speaks the contract, so its health answer must be JSON.
    const withSummary = { ...healthOnly, slug: 'cu-sumar', summaryUrl: `${site.base}/api/monitor/summary`, keyEncrypted: 'x' };
    answer = { status: 200, body: 'OK' };
    const observed = await observe(withSummary, ctx);
    assert.equal(observed.state, 'down');
    assert.match(observed.error, /nu este JSON/);
  } finally {
    await site.close();
  }
});

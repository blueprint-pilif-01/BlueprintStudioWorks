/**
 * The admin API of the monitoring hub, over HTTP, against a local test
 * database prepared by the repository's own migration script.
 *
 * No SMTP and no Telegram token are configured in this process, so nothing
 * can be sent anywhere.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { prepareTestDatabase, emptyMonitorTables } = require('./helpers/local-db');
const { startDemoSite } = require('./helpers/demo-site');

const BACKEND = path.join(__dirname, '..');
let database;
let server;
let base;
let pool;
let adminToken;
let clientToken;
let demo;

const call = async (method, route, { token = adminToken, body } = {}) => {
  const res = await fetch(`${base}/api/admin/monitor${route}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: res.status, body: await res.json().catch(() => null), cache: res.headers.get('cache-control') };
};

test.before(async () => {
  database = await prepareTestDatabase('api');
  if (database.skip) return;

  // The whole schema, through the repository's own migration (twice: it must be repeatable).
  for (let run = 0; run < 2; run += 1) {
    const migrated = spawnSync(process.execPath, ['scripts/migrate-db.js'], {
      cwd: BACKEND,
      env: { ...process.env, ...database.env, NODE_ENV: 'test' },
      encoding: 'utf8',
    });
    assert.equal(migrated.status, 0, 'scripts/migrate-db.js ran against the local test database');
    assert.match(migrated.stdout, /monitor_sites, monitor_state, monitor_incidents, monitor_alerts, monitor_settings/);
  }

  // This process: the test database, a test JWT secret, no way to send anything.
  Object.assign(process.env, database.env, {
    JWT_SECRET: 'test-jwt-secret-test-jwt-secret-000001',
    MONITOR_SECRET: 'test-secret-test-secret-test-secret-0001',
    MONITOR_ALERT_EMAIL: '',
    TELEGRAM_BOT_TOKEN: '',
    SMTP_HOST: '',
    SMTP_USER: '',
    SMTP_PASS: '',
    FRONTEND_URL: 'https://exemplu.ro',
  });
  const db = require('../config/database');
  await db.initDatabaseAsync();
  pool = db.pool;
  await emptyMonitorTables(pool);
  await pool.query("DELETE FROM users WHERE email = 'monitor-test-admin@example.test'");
  await pool.query("DELETE FROM clients WHERE email = 'monitor-test-client@example.test'");
  const admin = await pool.query(
    "INSERT INTO users (email, password_hash, role) VALUES ('monitor-test-admin@example.test', 'not-a-hash', 'admin') RETURNING id"
  );
  const client = await pool.query(
    "INSERT INTO clients (email, password_hash, name) VALUES ('monitor-test-client@example.test', 'not-a-hash', 'Client') RETURNING id"
  );
  const jwt = require('jsonwebtoken');
  adminToken = jwt.sign({ userId: admin.rows[0].id, role: 'admin' }, process.env.JWT_SECRET, { expiresIn: '10m' });
  clientToken = jwt.sign({ clientId: client.rows[0].id, role: 'client' }, process.env.JWT_SECRET, { expiresIn: '10m' });

  const express = require('express');
  const app = express();
  app.use(express.json());
  app.use('/api/admin/monitor', require('../routes/monitor'));
  await new Promise((resolve) => {
    server = app.listen(0, '127.0.0.1', resolve);
  });
  base = `http://127.0.0.1:${server.address().port}`;
});

test.after(async () => {
  if (demo) await demo.stop();
  if (server) await new Promise((resolve) => server.close(resolve));
  if (pool) await require('../config/database').closeDatabase();
});

test('only a signed-in admin gets in', async (t) => {
  if (database.skip) return t.skip(database.skip);
  assert.equal((await call('GET', '/', { token: null })).status, 401);
  assert.equal((await call('GET', '/', { token: 'not-a-token' })).status, 401);
  assert.equal((await call('GET', '/', { token: clientToken })).status, 403);
  assert.equal((await call('POST', '/sites', { token: clientToken, body: { name: 'X', siteUrl: 'https://exemplu.ro' } })).status, 403);
  assert.equal((await call('POST', '/sites/1/key', { token: null })).status, 401);
  const ok = await call('GET', '/');
  assert.equal(ok.status, 200);
  assert.equal(ok.cache, 'no-store');
  assert.deepEqual(ok.body.sites, []);
  assert.deepEqual(ok.body.defaults, { healthPath: '/api/health', summaryPath: '/api/monitor/summary' });
});

test('with nothing configured the page is told so: no cron yet, no e-mail, no Telegram', async (t) => {
  if (database.skip) return t.skip(database.skip);
  const { body } = await call('GET', '/');
  assert.deepEqual(body.poller, { lastRunAt: null, never: true, stale: true, timedOut: false });
  assert.deepEqual(body.channels.email, { on: false, addressSet: false, smtpReady: false, to: [] });
  assert.deepEqual(body.channels.telegram, { on: false, tokenSet: false, linked: false, chatLabel: null, botUsername: null });
  assert.equal(body.secretReady, true);

  // Test messages and Telegram linking say why they cannot work, and send nothing.
  assert.match((await call('POST', '/test', { body: { channel: 'email' } })).body.error, /E-mailul este oprit/);
  assert.match((await call('POST', '/test', { body: { channel: 'telegram' } })).body.error, /Telegram nu este legat/);
  assert.equal((await call('POST', '/test', { body: { channel: 'sms' } })).status, 400);
  const link = await call('POST', '/telegram/link');
  assert.equal(link.status, 400);
  assert.match(link.body.error, /TELEGRAM_BOT_TOKEN lipsește/);
  assert.equal((await call('POST', '/telegram/verify')).status, 400);
});

test('what is typed into "Adaugă site" is checked before anything is stored', async (t) => {
  if (database.skip) return t.skip(database.skip);
  const refused = async (body, pattern) => {
    const res = await call('POST', '/sites', { body });
    assert.equal(res.status, 400, JSON.stringify(body));
    assert.match(res.body.error, pattern);
  };
  await refused({ siteUrl: 'https://exemplu.ro' }, /nume/);
  await refused({ name: '   ', siteUrl: 'https://exemplu.ro' }, /nume/);
  await refused({ name: 'Exemplu' }, /adresa site-ului/);
  await refused({ name: 'Exemplu', siteUrl: 'http://exemplu.ro' }, /https:\/\//);
  await refused({ name: 'Exemplu', siteUrl: 'ftp://exemplu.ro' }, /https:\/\//);
  await refused({ name: 'Exemplu', siteUrl: 'https://u:p@exemplu.ro' }, /utilizator sau o parolă/);
  await refused({ name: 'Exemplu', siteUrl: 'https://exemplu.ro', healthPath: 'api/health' }, /Calea de sănătate/);
  await refused({ name: 'Exemplu', siteUrl: 'https://exemplu.ro', healthPath: '//alt-site.ro/x' }, /Calea de sănătate/);
  await refused({ name: 'Exemplu', siteUrl: 'https://exemplu.ro', summaryPath: 'https://alt-site.ro/x' }, /Calea sumarului/);
  await refused({ name: 'Exemplu', siteUrl: 'https://exemplu.ro', summaryPath: '/a b' }, /Calea sumarului/);
  await refused({ name: 'Exemplu', siteUrl: 'https://exemplu.ro', slug: 'Nu Așa' }, /Numele scurt/);
  assert.equal((await call('GET', '/')).body.sites.length, 0);
  assert.equal((await call('PUT', '/sites/abc', { body: { paused: true } })).status, 400);
  assert.equal((await call('PUT', '/sites/999999', { body: { paused: true } })).status, 400);
  assert.equal((await call('DELETE', '/sites/1;DROP')).status, 400);
});

test('a site key is shown once, stored encrypted, and is in no list afterwards', async (t) => {
  if (database.skip) return t.skip(database.skip);
  const created = await call('POST', '/sites', { body: { name: 'Biserica Vertical', siteUrl: 'bisericavertical.example' } });
  assert.equal(created.status, 201);
  assert.equal(created.cache, 'no-store');
  const { site, key, envLine } = created.body;
  assert.match(key, /^[A-Za-z0-9_-]{43}$/);
  assert.equal(envLine, `MONITOR_KEY=${key}`);
  assert.equal(site.slug, 'biserica-vertical');
  assert.equal(site.healthUrl, 'https://bisericavertical.example/api/health');
  assert.equal(site.summaryUrl, 'https://bisericavertical.example/api/monitor/summary');
  assert.equal(site.state, 'unknown');

  const stored = await pool.query('SELECT * FROM monitor_sites WHERE id = $1', [site.id]);
  assert.match(stored.rows[0].key_encrypted, /^v1\./);
  assert.ok(!JSON.stringify(stored.rows).includes(key));
  const everything = JSON.stringify((await pool.query(
    "SELECT (SELECT json_agg(s) FROM monitor_sites s) AS sites, (SELECT json_agg(a) FROM monitor_alerts a) AS alerts, (SELECT json_agg(x) FROM monitor_settings x) AS settings"
  )).rows);
  assert.ok(!everything.includes(key));

  const listed = await call('GET', '/');
  const text = JSON.stringify(listed.body);
  assert.ok(!text.includes(key));
  assert.ok(!/key_?encrypted/i.test(text));
  assert.ok(!text.includes(stored.rows[0].key_encrypted));
  assert.equal(listed.body.sites[0].hasSummary, true);

  // A new key replaces the old one and is, again, shown once.
  const renewed = await call('POST', `/sites/${site.id}/key`);
  assert.equal(renewed.status, 200);
  assert.match(renewed.body.key, /^[A-Za-z0-9_-]{43}$/);
  assert.notEqual(renewed.body.key, key);
  assert.equal(renewed.body.envLine, `MONITOR_KEY=${renewed.body.key}`);
  const after = await pool.query('SELECT key_encrypted FROM monitor_sites WHERE id = $1', [site.id]);
  assert.notEqual(after.rows[0].key_encrypted, stored.rows[0].key_encrypted);

  // Same name again: its own short name. A short name already taken is refused.
  const twin = await call('POST', '/sites', { body: { name: 'Biserica Vertical', siteUrl: 'https://alt.example' } });
  assert.equal(twin.body.site.slug, 'biserica-vertical-2');
  const taken = await call('POST', '/sites', { body: { name: 'Altul', siteUrl: 'https://alt.example', slug: 'biserica-vertical' } });
  assert.equal(taken.status, 400);

  // Pause, resume, remove.
  assert.deepEqual((await call('PUT', `/sites/${site.id}`, { body: { paused: true } })).body, { ok: true, paused: true });
  assert.equal((await call('GET', '/')).body.sites.find((s) => s.id === site.id).paused, true);
  assert.equal((await call('PUT', `/sites/${site.id}`, { body: { paused: 'yes' } })).status, 400);
  assert.equal((await call('DELETE', `/sites/${twin.body.site.id}`)).status, 200);
  assert.equal((await call('DELETE', `/sites/${twin.body.site.id}`)).status, 400);
  assert.deepEqual((await call('GET', '/')).body.sites.map((s) => s.slug), ['biserica-vertical']);
});

test('a site without a summary gets no key; without MONITOR_SECRET no key can be kept', async (t) => {
  if (database.skip) return t.skip(database.skip);
  const simple = await call('POST', '/sites', {
    body: { name: 'Site simplu', siteUrl: 'https://simplu.example', healthPath: '/', withSummary: false },
  });
  assert.equal(simple.status, 201);
  assert.equal(simple.body.key, null);
  assert.equal(simple.body.envLine, null);
  assert.equal(simple.body.site.summaryUrl, null);
  assert.equal(simple.body.site.healthUrl, 'https://simplu.example/');
  assert.equal((await call('POST', `/sites/${simple.body.site.id}/key`)).status, 400);

  const secret = process.env.MONITOR_SECRET;
  process.env.MONITOR_SECRET = '';
  try {
    assert.equal((await call('GET', '/')).body.secretReady, false);
    const refused = await call('POST', '/sites', { body: { name: 'Cu sumar', siteUrl: 'https://cu-sumar.example' } });
    assert.equal(refused.status, 400);
    assert.match(refused.body.error, /MONITOR_SECRET/);
    assert.equal((await call('POST', '/sites', { body: { name: 'Fără sumar', siteUrl: 'https://fara.example', withSummary: false } })).status, 201);
  } finally {
    process.env.MONITOR_SECRET = secret;
  }
});

test('add a site, put its key in the site, "Verifică acum": the page shows it working, then broken', async (t) => {
  if (database.skip) return t.skip(database.skip);
  await emptyMonitorTables(pool);
  // The demo site's port is needed for the address, its key comes from the hub: reserve the port first.
  const { freePort } = require('./helpers/demo-site');
  const port = await freePort();
  const created = await call('POST', '/sites', { body: { name: 'Site de probă', siteUrl: `http://127.0.0.1:${port}` } });
  assert.equal(created.status, 201);
  const id = created.body.site.id;

  // Before the site is up: "nu răspunde".
  const before = await call('POST', `/sites/${id}/check`);
  assert.equal(before.status, 200);
  assert.equal(before.body.site.state, 'down');
  assert.equal(before.body.site.lastError, 'conexiunea a fost refuzată');
  assert.deepEqual(before.body.sent, ['down']);

  demo = await startDemoSite({ key: created.body.key, site: 'site-de-proba', port });
  const up = await call('POST', `/sites/${id}/check`);
  assert.equal(up.body.site.state, 'ok');
  assert.equal(up.body.site.checksCount, 2);
  assert.deepEqual(up.body.sent, ['recovered']);

  await demo.hit('/boom');
  await demo.hit('/break');
  const broken = await call('POST', `/sites/${id}/check`);
  assert.equal(broken.body.site.state, 'down');
  await demo.hit('/mend');
  const mended = await call('POST', `/sites/${id}/check`);
  assert.equal(mended.body.site.state, 'ok');
  assert.deepEqual(mended.body.site.incidents.map((i) => [i.kind, i.summary]), [['server_error', 'GET /boom → 500']]);

  // No channel is on in this process: the log says the messages went nowhere.
  const overview = await call('GET', '/');
  assert.ok(overview.body.alerts.length >= 3);
  assert.ok(overview.body.alerts.every((entry) => entry.email === 'off' && entry.telegram === 'off'));
  assert.ok(!JSON.stringify(overview.body).includes(created.body.key));
  // "Verifică acum" is not the cron round: the page still knows cron never ran.
  assert.equal(overview.body.poller.never, true);

  // Removing the site takes its state and incidents with it.
  assert.equal((await call('DELETE', `/sites/${id}`)).status, 200);
  const left = await pool.query('SELECT (SELECT count(*) FROM monitor_state) AS states, (SELECT count(*) FROM monitor_incidents) AS incidents');
  assert.deepEqual(left.rows[0], { states: '0', incidents: '0' });
});

test('sites the hub finds by itself are only proposed; hiding or adding one takes it off the list', async (t) => {
  if (database.skip) return t.skip(database.skip);
  assert.equal((await call('POST', '/discover', { token: null })).status, 401);
  assert.equal((await call('POST', '/discover', { token: clientToken })).status, 403);
  assert.equal((await call('POST', '/discover/hide', { token: clientToken, body: { host: 'x.ro' } })).status, 403);

  // Nothing searched yet: the page is told a search is due.
  const fresh = await call('GET', '/');
  assert.deepEqual(fresh.body.discovery, { at: null, looked: 0, found: [], due: true });
  const sitesBefore = fresh.body.sites.length;

  // Visit statistics that only name hosts the hub refuses to ask: this machine, an address,
  // a single-label name and the hub itself (FRONTEND_URL). So the search asks nobody.
  await pool.query("DELETE FROM analytics_events WHERE site_slug = 'monitor-test'");
  for (const host of ['localhost', '127.0.0.1', 'intranet', 'exemplu.ro']) {
    await pool.query(
      `INSERT INTO analytics_events (site_slug, event_type, page_host, bot_detected)
       SELECT 'monitor-test', 'pageview', $1, FALSE FROM generate_series(1, 6)`,
      [host]
    );
  }
  const searched = await call('POST', '/discover');
  assert.equal(searched.status, 200);
  assert.equal(searched.body.discovery.looked, 0, 'no host was asked');
  assert.deepEqual(searched.body.discovery.found, []);
  assert.equal(searched.body.discovery.due, false);
  assert.ok(searched.body.discovery.at > 0);
  await pool.query("DELETE FROM analytics_events WHERE site_slug = 'monitor-test'");

  // Two finds, as a search would have left them.
  const found = [
    { host: 'unu-exemplu.ro', siteUrl: 'https://unu-exemplu.ro', slug: 'unu', name: 'Unu' },
    { host: 'doi-exemplu.ro', siteUrl: 'https://www.doi-exemplu.ro', slug: 'doi', name: 'Doi' },
  ];
  await pool.query(
    `INSERT INTO monitor_settings (name, value) VALUES ('discovery', $1::jsonb)
     ON CONFLICT (name) DO UPDATE SET value = EXCLUDED.value`,
    [JSON.stringify({ at: Date.now(), looked: 2, found, hidden: [] })]
  );
  const shown = await call('GET', '/');
  assert.deepEqual(shown.body.discovery.found, found);
  assert.equal(shown.body.sites.length, sitesBefore, 'finding a site adds nothing');
  const keysBefore = await pool.query('SELECT count(*)::int AS n FROM monitor_sites WHERE key_encrypted IS NOT NULL');

  // "Ascunde": only a host that is on the list.
  assert.equal((await call('POST', '/discover/hide', { body: { host: 'altceva.ro' } })).status, 400);
  assert.equal((await call('POST', '/discover/hide', { body: {} })).status, 400);
  const hidden = await call('POST', '/discover/hide', { body: { host: 'unu-exemplu.ro' } });
  assert.equal(hidden.status, 200);
  assert.deepEqual(hidden.body.discovery.found, [found[1]]);

  // "Adaugă" goes through the usual form: that, and nothing before it, makes the key.
  const keysNow = await pool.query('SELECT count(*)::int AS n FROM monitor_sites WHERE key_encrypted IS NOT NULL');
  assert.equal(keysNow.rows[0].n, keysBefore.rows[0].n);
  const added = await call('POST', '/sites', { body: { name: 'Doi', siteUrl: found[1].siteUrl, slug: found[1].slug } });
  assert.equal(added.status, 201);
  assert.match(added.body.envLine, /^MONITOR_KEY=[A-Za-z0-9_-]{43}$/);
  assert.deepEqual((await call('GET', '/')).body.discovery.found, []);

  // Removed again, the find comes back (it was never hidden); the hidden one stays away.
  assert.equal((await call('DELETE', `/sites/${added.body.site.id}`)).status, 200);
  assert.deepEqual((await call('GET', '/')).body.discovery.found, [found[1]]);
});

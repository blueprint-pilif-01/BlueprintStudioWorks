/**
 * The poller from end to end: a real monitored site (monitoring-kit/demo-site.cjs
 * in its own process), a real local PostgreSQL database, a fake clock and fake
 * senders. Nothing here sends an e-mail or reaches Telegram.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const { Pool } = require('pg');

process.env.MONITOR_SECRET = 'test-secret-test-secret-test-secret-0001';
const { prepareTestDatabase, emptyMonitorTables } = require('./helpers/local-db');
const { startDemoSite } = require('./helpers/demo-site');
const { migrateMonitor } = require('../lib/monitor/schema');
const store = require('../lib/monitor/store');
const { generateSiteKey, encryptSiteKey } = require('../lib/monitor/crypto');
const { runOnce, LOCK_CLASS, LOCK_ID, POLLER_SETTING } = require('../lib/monitor/poller');

const MIN = 60000;
const ADMIN = 'https://exemplu.ro/admin/monitoring';

let database;
let pool;
let demo;
let key;

/** The hub around one round: a clock the test moves, senders that only remember. */
function hub() {
  const state = { clock: Date.now(), sent: [], sleeps: [], delivering: true };
  const channels = {
    send: async (db, message) => {
      state.sent.push({ ...message, delivered: state.delivering });
      return state.delivering
        ? { email: 'sent', telegram: 'sent', delivered: true, errors: {} }
        : { email: 'failed', telegram: 'failed', delivered: false, errors: {} };
    },
  };
  state.round = (extra = {}) =>
    runOnce({
      pool,
      now: () => state.clock,
      sleep: async (ms) => {
        state.sleeps.push(ms);
      },
      channels,
      adminUrl: ADMIN,
      ...extra,
    });
  state.subjects = () => state.sent.map((message) => message.subject);
  return state;
}

async function addDemoSite({ name = 'Site de probă', slug = 'demo', summary = true, siteKey = key, paused = false } = {}) {
  const site = await store.createSite(pool, {
    slug,
    name,
    healthUrl: `${demo.base}/api/health`,
    summaryUrl: summary ? `${demo.base}/api/monitor/summary` : null,
    keyEncrypted: summary ? encryptSiteKey(siteKey, slug) : null,
  });
  if (paused) await store.setPaused(pool, site.id, true);
  return site;
}

test.before(async () => {
  database = await prepareTestDatabase('poller');
  if (database.skip) return;
  pool = new Pool({ ...database.settings, max: 6 });
  await migrateMonitor(pool);
  // The migration is safe to run again.
  await migrateMonitor(pool);
  key = generateSiteKey();
  demo = await startDemoSite({ key, site: 'demo' });
});

test.after(async () => {
  if (demo) await demo.stop();
  if (pool) await pool.end();
});

test.beforeEach(async (t) => {
  if (database.skip) return t.skip(database.skip);
  await emptyMonitorTables(pool);
  await demo.hit('/mend');
});

test('a site followed from fine, through an error and an outage, back to fine', async (t) => {
  if (database.skip) return t.skip(database.skip);
  const h = hub();
  // Something that went wrong before the hub ever looked.
  assert.equal(await demo.hit('/boom'), 500);
  const site = await addDemoSite();

  // 1. First round: the site is fine; its first summary only sets the baseline.
  let result = await h.round();
  assert.equal(result.ran, true);
  assert.equal(result.checked, 1);
  assert.equal(result.results[0].state, 'ok');
  assert.deepEqual(h.subjects(), []);
  let state = await store.getState(pool, site.id);
  assert.equal(state.state, 'ok');
  assert.equal(state.checksCount, 2);
  assert.equal(state.lastCheckAt, h.clock);
  assert.ok(state.baselineAt);
  const incidents = (await store.recentIncidents(pool)).get(site.id);
  assert.equal(incidents.length, 1);
  assert.equal(incidents[0].kind, 'server_error');
  assert.equal(incidents[0].summary, 'GET /boom → 500');
  assert.equal(incidents[0].announced, true);

  // 2. A new error: one digest, with the group and its count.
  await demo.hit('/boom');
  h.clock += 5 * MIN;
  await h.round();
  assert.deepEqual(h.subjects(), ['Site de probă: o eroare nouă']);
  assert.match(h.sent[0].text, /^Site de probă: o eroare nouă\.\n• Eroare de server: GET \/boom → 500 \(TypeError.* @ demo-site\.cjs:\d+\) — de 2 ori în ultimele 24 h, ultima la (\d+ \S+, )?\d\d:\d\d\nDetalii: https:\/\/exemplu\.ro\/admin\/monitoring$/);

  // 3. More of the same within the hour: kept for later, not sent.
  await demo.hit('/boom');
  h.clock += 5 * MIN;
  await h.round();
  assert.equal(h.sent.length, 1);
  assert.equal((await store.pendingIncidents(pool, site.id)).length, 1);
  h.clock += 55 * MIN;
  await h.round();
  assert.equal(h.sent.length, 2);
  assert.match(h.sent[1].text, /de 3 ori în ultimele 24 h/);
  assert.equal((await store.pendingIncidents(pool, site.id)).length, 0);

  // 4. The site's database goes away: health fails, one more try 15 seconds later, then "down".
  await demo.hit('/break');
  h.clock += 5 * MIN;
  const brokenAt = h.clock;
  result = await h.round();
  assert.equal(result.results[0].state, 'down');
  assert.deepEqual(h.sleeps, [15000]);
  assert.equal(h.sent.length, 3);
  assert.equal(h.sent[2].subject, 'Site de probă nu răspunde');
  assert.match(h.sent[2].text, /^Site de probă nu răspunde din \d+ \S+, \d\d:\d\d\.\nMotiv: răspunde cu eroare \(cod 503\)\.\nDetalii: /);
  state = await store.getState(pool, site.id);
  assert.equal(state.state, 'down');
  assert.equal(state.since, brokenAt);
  assert.equal(state.lastError, 'răspunde cu eroare (cod 503)');

  // 5. Still down: quiet for an hour, then one reminder.
  h.clock += 30 * MIN;
  await h.round();
  assert.equal(h.sent.length, 3);
  h.clock += 30 * MIN;
  await h.round();
  assert.equal(h.sent.length, 4);
  assert.equal(h.sent[3].subject, 'Site de probă tot nu răspunde');
  assert.match(h.sent[3].text, /tot nu răspunde, de o oră /);

  // 6. Mended: "și-a revenit", with how long it lasted.
  await demo.hit('/mend');
  h.clock += 6 * MIN;
  result = await h.round();
  assert.equal(result.results[0].state, 'ok');
  assert.equal(h.sent.length, 5);
  assert.equal(h.sent[4].subject, 'Site de probă și-a revenit');
  assert.match(h.sent[4].text, /A durat o oră și 6 minute/);
  state = await store.getState(pool, site.id);
  assert.equal(state.state, 'ok');
  assert.equal(state.lastError, null);

  // 7. And nothing more afterwards.
  h.clock += 5 * MIN;
  await h.round();
  assert.equal(h.sent.length, 5);

  // What was sent is in the log, newest first; the key is in none of it.
  const log = await store.recentAlerts(pool, 20);
  assert.deepEqual(log.map((entry) => entry.type), ['recovered', 'reminder', 'down', 'digest', 'digest']);
  assert.ok(log.every((entry) => entry.email === 'sent' && entry.telegram === 'sent'));
  assert.ok(!JSON.stringify([log, h.sent, await store.listSites(pool)]).includes(key));
  // The round left its mark for the admin page.
  const poller = await store.getSetting(pool, POLLER_SETTING);
  assert.equal(poller.finishedAt, h.clock);
  assert.equal(poller.checked, 1);
});

test('a summary the hub cannot use makes the site "degraded", with a clear reason', async (t) => {
  if (database.skip) return t.skip(database.skip);
  const h = hub();
  const site = await addDemoSite();
  await h.round();
  assert.deepEqual(h.subjects(), []);

  // The key in the hub no longer matches the one in the site.
  await store.setSiteKey(pool, site.id, encryptSiteKey(generateSiteKey(), 'demo'));
  h.clock += 5 * MIN;
  let result = await h.round();
  assert.equal(result.results[0].state, 'degraded');
  assert.equal(h.sent.length, 1);
  assert.equal(h.sent[0].subject, 'Site de probă are probleme');
  assert.match(h.sent[0].text, /\nSumarul a refuzat cheia \(cod 401\): cheia din site nu este cea din hub\.\n/);
  // A refused key is not worth a second try.
  assert.deepEqual(h.sleeps, []);

  // The right key again: recovered.
  await store.setSiteKey(pool, site.id, encryptSiteKey(key, 'demo'));
  h.clock += 10 * MIN;
  result = await h.round();
  assert.equal(result.results[0].state, 'ok');
  assert.equal(h.sent[1].subject, 'Site de probă și-a revenit');
  assert.match(h.sent[1].text, /A durat 10 minute/);

  // A stored key that cannot be read (MONITOR_SECRET changed) says so.
  await pool.query("UPDATE monitor_sites SET key_encrypted = 'v1.AAAA.BBBB.CCCC' WHERE id = $1", [site.id]);
  h.clock += 5 * MIN;
  await h.round();
  assert.equal((await store.getState(pool, site.id)).lastError, 'cheia site-ului nu poate fi citită (s-a schimbat MONITOR_SECRET?): generează o cheie nouă');
});

test('a failing check makes the site "degraded" and lists the check', async (t) => {
  if (database.skip) return t.skip(database.skip);
  const h = hub();
  const site = await addDemoSite();
  await h.round();
  // The demo's failing check is "critical", so its health fails too. A summary
  // with a failing non-critical check is what a real degraded site sends:
  const request = async (url) => {
    if (url.endsWith('/api/health')) return { status: 200, text: '{"ok":true}' };
    return {
      status: 200,
      text: JSON.stringify({
        contract: 1,
        site: 'demo',
        time: Date.now(),
        checks: [
          { id: 'database', label: 'Baza de date', ok: true, detail: '' },
          { id: 'worker', label: 'Sarcinile de fundal (cron)', ok: false, detail: 'ultima rulare acum 47 min' },
        ],
        incidents: [],
      }),
    };
  };
  h.clock += 5 * MIN;
  const result = await h.round({ request });
  assert.equal(result.results[0].state, 'degraded');
  assert.equal(h.sent[0].subject, 'Site de probă are probleme');
  assert.match(h.sent[0].text, /\n• Sarcinile de fundal \(cron\): ultima rulare acum 47 min\n/);
  const state = await store.getState(pool, site.id);
  assert.deepEqual(state.failingChecks.map((check) => check.id), ['worker']);
  assert.equal(state.checksCount, 2);
});

test('a new site with old incidents announces nothing old; a paused site announces nothing at all', async (t) => {
  if (database.skip) return t.skip(database.skip);
  const h = hub();
  await demo.hit('/boom');
  const site = await addDemoSite({ paused: true });
  await h.round();
  await demo.hit('/boom');
  await demo.hit('/break');
  h.clock += 5 * MIN;
  const result = await h.round();
  // Checked and shown...
  assert.equal(result.results[0].state, 'down');
  assert.equal((await store.getState(pool, site.id)).state, 'down');
  // ...but silent.
  assert.deepEqual(h.subjects(), []);

  await demo.hit('/mend');
  h.clock += 5 * MIN;
  await h.round();
  assert.deepEqual(h.subjects(), []);
  // What happened during the pause is not dumped on the developer afterwards.
  await store.setPaused(pool, site.id, false);
  h.clock += 5 * MIN;
  await h.round();
  assert.deepEqual(h.subjects(), []);
  assert.equal((await store.pendingIncidents(pool, site.id)).length, 0);
});

test('a site with a health address only is followed as up or down, without a key', async (t) => {
  if (database.skip) return t.skip(database.skip);
  const h = hub();
  const site = await addDemoSite({ summary: false });
  const seen = [];
  const { request } = require('../lib/monitor/http');
  const spying = async (url, options = {}) => {
    seen.push({ url, headers: options.headers || {} });
    return request(url, options);
  };
  await h.round({ request: spying });
  assert.equal((await store.getState(pool, site.id)).state, 'ok');
  assert.deepEqual(seen.map((hit) => new URL(hit.url).pathname), ['/api/health']);
  assert.ok(seen.every((hit) => !hit.headers.Authorization));

  await demo.hit('/break');
  h.clock += 5 * MIN;
  await h.round({ request: spying });
  assert.deepEqual(h.subjects(), ['Site de probă nu răspunde']);
});

test('the key travels only in the Authorization header of the summary request', async (t) => {
  if (database.skip) return t.skip(database.skip);
  const h = hub();
  await addDemoSite();
  const seen = [];
  const { request } = require('../lib/monitor/http');
  const lines = [];
  await h.round({
    request: async (url, options = {}) => {
      seen.push({ url, headers: options.headers || {} });
      return request(url, options);
    },
    log: (line) => lines.push(line),
  });
  assert.equal(seen.length, 2);
  assert.ok(seen.every((hit) => !hit.url.includes(key)));
  assert.equal(seen[0].headers.Authorization, undefined);
  assert.equal(seen[1].headers.Authorization, `Bearer ${key}`);
  assert.ok(!lines.join('\n').includes(key));
});

test('a message that could not be delivered is tried again at the next round', async (t) => {
  if (database.skip) return t.skip(database.skip);
  const h = hub();
  const site = await addDemoSite();
  await h.round();
  await demo.hit('/break');
  h.delivering = false;
  h.clock += 5 * MIN;
  await h.round();
  assert.deepEqual(h.sent.map((m) => [m.type, m.delivered]), [['down', false]]);
  assert.equal((await store.getState(pool, site.id)).announcedState, 'ok');
  h.delivering = true;
  h.clock += 5 * MIN;
  await h.round();
  assert.deepEqual(h.sent.map((m) => [m.type, m.delivered]), [['down', false], ['down', true]]);
  assert.equal((await store.getState(pool, site.id)).announcedState, 'down');
  const log = await store.recentAlerts(pool, 10);
  assert.deepEqual(log.map((entry) => entry.email), ['sent', 'failed']);
});

test('rounds never overlap: while one holds the lock, another ends at once', async (t) => {
  if (database.skip) return t.skip(database.skip);
  const h = hub();
  const site = await addDemoSite();
  const other = await pool.connect();
  try {
    await other.query('SELECT pg_advisory_lock($1, $2)', [LOCK_CLASS, LOCK_ID]);
    const result = await h.round();
    assert.deepEqual(result, { ran: false, reason: 'locked' });
    assert.equal((await store.getState(pool, site.id)).state, 'unknown');
  } finally {
    await other.query('SELECT pg_advisory_unlock($1, $2)', [LOCK_CLASS, LOCK_ID]);
    other.release();
  }
  // The lock is given back after a round, so the next one runs.
  assert.equal((await h.round()).ran, true);
  assert.equal((await h.round()).ran, true);
});

test('several sites are asked a few at a time, and one that breaks the hub does not stop the others', async (t) => {
  if (database.skip) return t.skip(database.skip);
  const h = hub();
  for (let n = 1; n <= 6; n += 1) await addDemoSite({ slug: `demo-${n}`, name: `Site ${n}`, summary: false });
  let running = 0;
  let most = 0;
  const request = async (url) => {
    running += 1;
    most = Math.max(most, running);
    await new Promise((resolve) => setTimeout(resolve, 30));
    running -= 1;
    return { status: 200, text: '{"ok":true}' };
  };
  const result = await h.round({ request, concurrency: 3 });
  assert.equal(result.checked, 6);
  assert.equal(most, 3);

  // "Verifică acum": one site only, and the mark of the last full round stays as it was.
  const before = await store.getSetting(pool, POLLER_SETTING);
  h.clock += MIN;
  const sites = await store.listSites(pool);
  const one = await h.round({ request, onlySiteId: sites[2].id });
  assert.equal(one.checked, 1);
  assert.equal(one.results[0].slug, sites[2].slug);
  assert.deepEqual(await store.getSetting(pool, POLLER_SETTING), before);

  // No new site is started once the deadline has passed.
  const late = await h.round({ request, deadlineMs: -1 });
  assert.equal(late.timedOut, true);
  assert.equal(late.checked, 0);
});

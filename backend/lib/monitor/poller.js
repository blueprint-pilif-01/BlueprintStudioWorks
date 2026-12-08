/**
 * One round of the monitoring hub: ask every site, decide, tell, remember.
 * Finite by design — scripts/monitor-poll.js runs it from cron every five
 * minutes and the admin's "Verifică acum" runs it for one site.
 *
 * - a PostgreSQL advisory lock makes rounds never overlap: a second caller
 *   gets { ran: false } back at once;
 * - sites are asked a few at a time; no new site is started after the soft
 *   deadline (the script adds a hard one that ends the process);
 * - per site: health (one more try after a pause before calling it down),
 *   then the summary with the site's key, when the site has one.
 *
 * Nothing here logs a key, an address with a key, or a site's answer.
 */
const store = require('./store');
const { request: guardedRequest, describeFailure } = require('./http');
const { parseSummary } = require('./summary');
const { decideState, decideDigest } = require('./rules');
const { stateMessage, digestMessage, adminPageUrl } = require('./messages');
const { decryptSiteKey } = require('./crypto');
const { createChannels } = require('./channels');

// pg_try_advisory_lock(class, id): "BPSW" as a number, lock 1 = the poller.
const LOCK_CLASS = 1112560471;
const LOCK_ID = 1;
const POLLER_SETTING = 'poller';
const RETRY_DELAY_MS = 15000;
const SOFT_DEADLINE_MS = 225000;
const CONCURRENCY = 4;

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function statusReason(status) {
  if (status >= 300 && status < 400) return `răspunde cu o redirecționare (cod ${status})`;
  if (status >= 500) return `răspunde cu eroare (cod ${status})`;
  return `răspunde cu codul ${status}`;
}

async function askHealth(site, ctx) {
  try {
    const res = await ctx.request(site.healthUrl);
    if (res.status !== 200) return { ok: false, error: statusReason(res.status) };
    let body = null;
    try {
      body = JSON.parse(res.text);
    } catch {
      body = null;
    }
    const isObject = Boolean(body) && typeof body === 'object' && !Array.isArray(body);
    if (isObject && body.ok === false) return { ok: false, error: 'răspunsul de sănătate spune că site-ul nu merge' };
    // A site registered with a health address only may answer a plain 200.
    if (!isObject && site.summaryUrl) return { ok: false, error: 'răspunsul de sănătate nu este JSON' };
    return { ok: true, error: null };
  } catch (err) {
    return { ok: false, error: describeFailure(err) };
  }
}

function summaryStatusReason(status) {
  if (status === 401) return 'sumarul a refuzat cheia (cod 401): cheia din site nu este cea din hub';
  if (status === 404) return 'sumarul nu există (cod 404): site-ul nu are MONITOR_KEY sau adresa sumarului este greșită';
  if (status === 429) return 'sumarul a fost întrebat prea des (cod 429)';
  return `sumarul ${statusReason(status)}`;
}

async function askSummary(site, key, ctx) {
  try {
    const res = await ctx.request(site.summaryUrl, { headers: { Authorization: `Bearer ${key}` } });
    if (res.status !== 200) {
      return { ok: false, retry: res.status >= 500, error: summaryStatusReason(res.status) };
    }
    const parsed = parseSummary(res.text);
    if (!parsed.ok) return { ok: false, retry: false, error: `sumarul nu respectă contractul: ${parsed.reason}` };
    return { ok: true, summary: parsed };
  } catch (err) {
    const retry = err.code !== 'URL_NOT_ALLOWED' && err.code !== 'TOO_LARGE';
    return { ok: false, retry, error: `sumarul nu a putut fi citit: ${describeFailure(err)}` };
  }
}

/**
 * Asks one site and says what state it is in. Network only: no database.
 * @returns {{ state: 'ok'|'degraded'|'down', error: string|null, failingChecks: object[], checksCount: number|null, summary: object|null }}
 */
async function observe(site, ctx) {
  let health = await askHealth(site, ctx);
  if (!health.ok) {
    await ctx.sleep(ctx.retryDelayMs);
    health = await askHealth(site, ctx);
  }
  const base = { failingChecks: [], checksCount: null, summary: null };
  if (!health.ok) return { ...base, state: 'down', error: health.error };
  if (!site.summaryUrl) return { ...base, state: 'ok', error: null };

  let key;
  try {
    key = decryptSiteKey(site.keyEncrypted, site.slug);
  } catch (err) {
    const error =
      err.code === 'MONITOR_SECRET_MISSING'
        ? 'hub-ul nu are MONITOR_SECRET, deci nu poate citi cheia site-ului'
        : 'cheia site-ului nu poate fi citită (s-a schimbat MONITOR_SECRET?): generează o cheie nouă';
    return { ...base, state: 'degraded', error };
  }

  let answer = await askSummary(site, key, ctx);
  if (!answer.ok && answer.retry) {
    await ctx.sleep(ctx.retryDelayMs);
    answer = await askSummary(site, key, ctx);
  }
  if (!answer.ok) return { ...base, state: 'degraded', error: answer.error };

  const failingChecks = answer.summary.checks.filter((check) => check.ok === false);
  return {
    state: failingChecks.length ? 'degraded' : 'ok',
    error: null,
    failingChecks,
    checksCount: answer.summary.checks.length,
    summary: answer.summary,
  };
}

/** Observes one site, applies the alert rules, sends, and saves what is now known. */
async function checkSite(site, ctx) {
  const { pool } = ctx;
  const observed = await observe(site, ctx);
  const at = ctx.now();
  const prev = (await store.getState(pool, site.id)) || {};
  const sent = [];

  const deliver = async (message) => {
    const result = await ctx.channels.send(pool, message);
    await store.logAlert(pool, {
      siteId: site.id,
      siteName: site.name,
      type: message.type,
      subject: message.subject,
      body: message.text,
      email: result.email,
      telegram: result.telegram,
      now: at,
    });
    ctx.log(`[monitor] ${site.slug}: ${message.type} (e-mail ${result.email}, telegram ${result.telegram})`);
    sent.push({ ...message, email: result.email, telegram: result.telegram, delivered: result.delivered });
    return result;
  };

  const decision = decideState(prev, observed, at, { paused: site.paused });
  let alert = decision.next;
  if (decision.event) {
    const result = await deliver(stateMessage(decision.event, site, observed, { now: at, adminUrl: ctx.adminUrl }));
    if (!result.delivered) alert = decision.nextIfUndelivered;
  }

  let baselineAt = prev.baselineAt == null ? null : prev.baselineAt;
  let baselineSiteTime = prev.baselineSiteTime == null ? null : prev.baselineSiteTime;
  let lastDigestAt = prev.lastDigestAt == null ? null : prev.lastDigestAt;
  if (observed.summary) {
    // The first summary of a site only sets the baseline: nothing old is announced.
    const first = baselineAt == null;
    if (first) {
      baselineAt = at;
      baselineSiteTime = observed.summary.time != null ? observed.summary.time : Math.max(0, ...observed.summary.incidents.map((g) => g.lastAt));
    }
    await store.recordIncidents(pool, site.id, observed.summary.incidents, {
      now: at,
      told: (group) => first || group.lastAt <= (baselineSiteTime || 0),
    });
    const pending = await store.pendingIncidents(pool, site.id);
    const action = decideDigest({ pending: pending.length, lastDigestAt, now: at, paused: site.paused });
    if (action === 'silence') {
      await store.markIncidentsAnnounced(pool, site.id, pending.map((group) => group.id));
    } else if (action === 'send') {
      const result = await deliver(digestMessage(site, pending, { now: at, adminUrl: ctx.adminUrl }));
      if (result.delivered) {
        await store.markIncidentsAnnounced(pool, site.id, pending.map((group) => group.id));
        lastDigestAt = at;
      }
    }
  }

  await store.saveState(pool, site.id, {
    ...alert,
    lastCheckAt: at,
    lastError: observed.error,
    failingChecks: observed.failingChecks,
    checksCount: observed.checksCount,
    baselineAt,
    baselineSiteTime,
    lastDigestAt,
  });
  return { siteId: site.id, slug: site.slug, state: observed.state, sent };
}

/**
 * @param deps.pool        pg Pool
 * @param deps.onlySiteId  check a single site (the admin's "Verifică acum")
 * @param deps.now, deps.sleep, deps.request, deps.channels — replaceable in tests
 * @returns {{ ran: false, reason: 'locked' } | { ran: true, sites: number, checked: number, errors: number, timedOut: boolean, results: object[] }}
 */
async function runOnce(deps) {
  const ctx = {
    pool: deps.pool,
    now: deps.now || Date.now,
    sleep: deps.sleep || wait,
    request: deps.request || guardedRequest,
    channels: deps.channels || createChannels({ log: deps.log }),
    log: deps.log || (() => {}),
    retryDelayMs: deps.retryDelayMs == null ? RETRY_DELAY_MS : deps.retryDelayMs,
    adminUrl: deps.adminUrl == null ? adminPageUrl() : deps.adminUrl,
  };
  const concurrency = deps.concurrency || CONCURRENCY;
  const stopAt = Date.now() + (deps.deadlineMs || SOFT_DEADLINE_MS);
  const wholeRound = deps.onlySiteId == null;

  const lock = await ctx.pool.connect();
  let locked = false;
  try {
    const held = await lock.query('SELECT pg_try_advisory_lock($1, $2) AS locked', [LOCK_CLASS, LOCK_ID]);
    locked = held.rows[0].locked === true;
    if (!locked) return { ran: false, reason: 'locked' };

    const startedAt = ctx.now();
    const all = await store.listSites(ctx.pool);
    const sites = wholeRound ? all : all.filter((site) => site.id === deps.onlySiteId);
    if (wholeRound) await store.setSetting(ctx.pool, POLLER_SETTING, { startedAt, finishedAt: null, sites: sites.length });

    const results = [];
    let errors = 0;
    let timedOut = false;
    let next = 0;
    const worker = async () => {
      while (next < sites.length) {
        if (Date.now() >= stopAt) {
          timedOut = true;
          return;
        }
        const site = sites[next];
        next += 1;
        try {
          results.push(await checkSite(site, ctx));
        } catch (err) {
          errors += 1;
          ctx.log(`[monitor] ${site.slug}: check failed inside the hub (${String((err && err.code) || (err && err.name) || 'error')})`);
        }
      }
    };
    await Promise.all(Array.from({ length: Math.min(concurrency, sites.length) }, worker));

    if (wholeRound) {
      await store.prune(ctx.pool, ctx.now());
      await store.setSetting(ctx.pool, POLLER_SETTING, {
        startedAt,
        finishedAt: ctx.now(),
        sites: sites.length,
        checked: results.length,
        errors,
        timedOut,
      });
    }
    return { ran: true, sites: sites.length, checked: results.length, errors, timedOut, results };
  } finally {
    if (locked) await lock.query('SELECT pg_advisory_unlock($1, $2)', [LOCK_CLASS, LOCK_ID]).catch(() => {});
    lock.release();
  }
}

module.exports = { runOnce, observe, POLLER_SETTING, LOCK_CLASS, LOCK_ID, RETRY_DELAY_MS, SOFT_DEADLINE_MS };

/**
 * Admin API of the monitoring hub (page "Monitorizare"). Every route here sits
 * behind authenticateToken + requireAdmin (routes/monitor.js).
 *
 * A site key is returned in exactly two answers — creating a site and
 * generating a new key — and nowhere else: lists carry `hasSummary`, never
 * the key, encrypted or not.
 */
const { pool } = require('../config/database');
const store = require('../lib/monitor/store');
const { isMissingTable } = require('../lib/monitor/schema');
const { checkUrl } = require('../lib/monitor/http');
const { cleanText } = require('../lib/monitor/summary');
const { isSecretReady, generateSiteKey, encryptSiteKey } = require('../lib/monitor/crypto');
const { runOnce, POLLER_SETTING } = require('../lib/monitor/poller');
const { createChannels, TELEGRAM_SETTING } = require('../lib/monitor/channels');
const { createTelegram, createLinker, isTokenSet } = require('../lib/monitor/telegram');
const { testMessage, adminPageUrl, kindLabel } = require('../lib/monitor/messages');
const { discover, openFinds, DISCOVERY_SETTING, MAX_HIDDEN } = require('../lib/monitor/discover');

const DEFAULT_HEALTH_PATH = '/api/health';
const DEFAULT_SUMMARY_PATH = '/api/monitor/summary';
const POLLER_STALE_MS = 15 * 60 * 1000;
const DISCOVERY_DUE_MS = 6 * 60 * 60 * 1000;
const CHECK_NOW_RETRY_MS = 3000;
const SLUG = /^[a-z0-9][a-z0-9-]{0,39}$/;

const telegram = createTelegram();
const channels = createChannels({ telegram, log: (line) => console.log(line) });
const linker = createLinker({
  telegram,
  settings: {
    get: () => store.getSetting(pool, TELEGRAM_SETTING),
    set: (value) => store.setSetting(pool, TELEGRAM_SETTING, value),
  },
});

class InputError extends Error {}

/** Wraps a handler: bad input → 400, migration not run → 503, the rest → 500. */
function handle(fn) {
  return async (req, res) => {
    res.set('Cache-Control', 'no-store');
    try {
      await fn(req, res);
    } catch (err) {
      if (err instanceof InputError) return res.status(400).json({ error: err.message });
      if (isMissingTable(err)) {
        return res.status(503).json({
          code: 'MIGRATION_NEEDED',
          error: 'Tabelele de monitorizare lipsesc din baza de date. Rulează migrarea: npm run db:migrate (în backend).',
        });
      }
      if (err && err.name === 'TelegramError') return res.status(502).json({ error: err.message });
      console.error('[monitor] admin request failed:', (err && err.message) || err);
      return res.status(500).json({ error: 'Cererea nu a putut fi îndeplinită.' });
    }
  };
}

function siteId(req) {
  const id = Number.parseInt(req.params.id, 10);
  if (!Number.isInteger(id) || id < 1 || String(id) !== String(req.params.id)) throw new InputError('Site necunoscut.');
  return id;
}

function slugify(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
    .replace(/-+$/g, '');
}

function readPath(value, fallback, label) {
  const path = value === undefined || value === null || value === '' ? fallback : value;
  if (typeof path !== 'string' || path.length > 200 || !/^\/(?!\/)[^\s#\\]*$/.test(path)) {
    throw new InputError(`${label} trebuie să fie o cale care începe cu „/”, de exemplu ${fallback}.`);
  }
  return path;
}

/** Turns the form (name, site address, paths) into checked, absolute addresses. */
function readSiteInput(body) {
  const input = body && typeof body === 'object' ? body : {};
  const name = cleanText(input.name, 80);
  if (!name) throw new InputError('Scrie un nume pentru site.');

  const rawUrl = typeof input.siteUrl === 'string' ? input.siteUrl.trim() : '';
  if (!rawUrl || rawUrl.length > 300) throw new InputError('Scrie adresa site-ului, de exemplu https://exemplu.ro.');
  let origin;
  try {
    origin = checkUrl(/^[a-z][a-z0-9+.-]*:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`).origin;
  } catch (err) {
    throw new InputError(`Adresa site-ului nu poate fi folosită: ${err.message}.`);
  }

  const build = (path) => {
    const url = new URL(path, origin);
    if (url.origin !== origin) throw new InputError('Căile trebuie să rămână pe adresa site-ului.');
    return checkUrl(url.href).href;
  };
  const healthUrl = build(readPath(input.healthPath, DEFAULT_HEALTH_PATH, 'Calea de sănătate'));
  const withSummary = input.withSummary !== false;
  const summaryUrl = withSummary ? build(readPath(input.summaryPath, DEFAULT_SUMMARY_PATH, 'Calea sumarului')) : null;

  let slug = '';
  if (typeof input.slug === 'string' && input.slug.trim()) {
    slug = input.slug.trim().toLowerCase();
    if (!SLUG.test(slug)) throw new InputError('Numele scurt poate avea doar litere mici, cifre și cratimă (cel mult 40).');
  }
  return { name, slug, healthUrl, summaryUrl };
}

function publicSite(site, state, incidents) {
  const known = state || {};
  return {
    id: site.id,
    slug: site.slug,
    name: site.name,
    healthUrl: site.healthUrl,
    summaryUrl: site.summaryUrl,
    hasSummary: Boolean(site.summaryUrl),
    paused: site.paused,
    state: known.state || 'unknown',
    since: known.since || null,
    lastCheckAt: known.lastCheckAt || null,
    lastError: known.lastError || null,
    failingChecks: known.failingChecks || [],
    checksCount: known.checksCount == null ? null : known.checksCount,
    lastAlertAt: known.lastAlertAt || null,
    incidents: (incidents || []).map((incident) => ({ ...incident, kindLabel: kindLabel(incident.kind) })),
  };
}

async function requireSite(req) {
  const site = await store.getSite(pool, siteId(req));
  if (!site) throw new InputError('Site-ul nu mai există.');
  return site;
}

/** What the hub already watches, for telling a real find from a site it has. */
function watched(sites) {
  const hosts = [];
  for (const site of sites) {
    try {
      hosts.push(new URL(site.healthUrl).hostname);
    } catch {
      /* a stored address is always valid; nothing to skip otherwise */
    }
  }
  return { watchedHosts: hosts, watchedSlugs: sites.map((site) => site.slug) };
}

/** The "found by itself" part of the page: open finds and whether a new search is due. */
function publicDiscovery(stored, sites, now) {
  const open = openFinds(stored, watched(sites));
  return { ...open, due: !open.at || now - open.at > DISCOVERY_DUE_MS };
}

exports.overview = handle(async (req, res) => {
  const now = Date.now();
  const [sites, states, incidents, alerts, poller, channelStatus, discovery] = await Promise.all([
    store.listSites(pool),
    store.listStates(pool),
    store.recentIncidents(pool, 8),
    store.recentAlerts(pool, 12),
    store.getSetting(pool, POLLER_SETTING),
    channels.status(pool),
    store.getSetting(pool, DISCOVERY_SETTING),
  ]);
  const lastRunAt = poller ? poller.finishedAt || poller.startedAt || null : null;
  res.json({
    discovery: publicDiscovery(discovery, sites, now),
    now,
    sites: sites.map((site) => publicSite(site, states.get(site.id), incidents.get(site.id))),
    poller: {
      lastRunAt,
      never: !lastRunAt,
      stale: !lastRunAt || now - lastRunAt > POLLER_STALE_MS,
      timedOut: Boolean(poller && poller.timedOut),
    },
    channels: channelStatus,
    secretReady: isSecretReady(),
    alerts,
    defaults: { healthPath: DEFAULT_HEALTH_PATH, summaryPath: DEFAULT_SUMMARY_PATH },
  });
});

exports.addSite = handle(async (req, res) => {
  const input = readSiteInput(req.body);
  if (input.summaryUrl && !isSecretReady()) {
    throw new InputError(
      'Lipsește MONITOR_SECRET (minimum 32 de caractere) din backend/.env: fără el hub-ul nu poate păstra cheia site-ului. Poți adăuga site-ul fără sumar.'
    );
  }

  let slug = input.slug;
  if (slug) {
    if (await store.slugExists(pool, slug)) throw new InputError('Există deja un site cu acest nume scurt.');
  } else {
    const base = slugify(input.name) || slugify(new URL(input.healthUrl).hostname) || 'site';
    slug = base;
    for (let n = 2; await store.slugExists(pool, slug); n += 1) slug = `${base.slice(0, 36)}-${n}`;
  }

  const key = input.summaryUrl ? generateSiteKey() : null;
  let site;
  try {
    site = await store.createSite(pool, {
      slug,
      name: input.name,
      healthUrl: input.healthUrl,
      summaryUrl: input.summaryUrl,
      keyEncrypted: key ? encryptSiteKey(key, slug) : null,
    });
  } catch (err) {
    if (err && err.code === '23505') throw new InputError('Există deja un site cu acest nume scurt.');
    throw err;
  }
  res.status(201).json({ site: publicSite(site, null, []), key, envLine: key ? `MONITOR_KEY=${key}` : null });
});

exports.updateSite = handle(async (req, res) => {
  const site = await requireSite(req);
  if (typeof (req.body && req.body.paused) !== 'boolean') throw new InputError('Lipsește starea pauzei.');
  await store.setPaused(pool, site.id, req.body.paused);
  res.json({ ok: true, paused: req.body.paused });
});

exports.newKey = handle(async (req, res) => {
  const site = await requireSite(req);
  if (!site.summaryUrl) throw new InputError('Site-ul acesta este urmărit fără sumar, deci nu are cheie.');
  if (!isSecretReady()) throw new InputError('Lipsește MONITOR_SECRET (minimum 32 de caractere) din backend/.env.');
  const key = generateSiteKey();
  await store.setSiteKey(pool, site.id, encryptSiteKey(key, site.slug));
  res.json({ key, envLine: `MONITOR_KEY=${key}` });
});

exports.removeSite = handle(async (req, res) => {
  const site = await requireSite(req);
  await store.deleteSite(pool, site.id);
  res.json({ ok: true });
});

/**
 * "Caută site-uri": asks the hosts known from the visit statistics whether
 * they carry the monitoring piece. Only proposes; adding stays a separate,
 * explicit step (and the only one that makes a key).
 */
exports.discoverSites = handle(async (req, res) => {
  const sites = await store.listSites(pool);
  const before = (await store.getSetting(pool, DISCOVERY_SETTING)) || {};
  const result = await discover({ db: pool, ...watched(sites) });
  const stored = { at: result.at, looked: result.looked, found: result.found, hidden: Array.isArray(before.hidden) ? before.hidden : [] };
  await store.setSetting(pool, DISCOVERY_SETTING, stored);
  res.json({ discovery: publicDiscovery(stored, sites, Date.now()) });
});

/** "Ascunde": a find the admin does not want proposed again. Only a host from the current finds can be hidden. */
exports.hideDiscovered = handle(async (req, res) => {
  const host = typeof (req.body && req.body.host) === 'string' ? req.body.host : '';
  const stored = (await store.getSetting(pool, DISCOVERY_SETTING)) || {};
  const found = Array.isArray(stored.found) ? stored.found : [];
  if (!found.some((item) => item && item.host === host)) throw new InputError('Site-ul acesta nu mai este în lista celor găsite.');
  const hidden = [...new Set([...(Array.isArray(stored.hidden) ? stored.hidden : []), host])].slice(-MAX_HIDDEN);
  const next = { ...stored, hidden };
  await store.setSetting(pool, DISCOVERY_SETTING, next);
  res.json({ discovery: publicDiscovery(next, await store.listSites(pool), Date.now()) });
});

exports.checkNow = handle(async (req, res) => {
  const site = await requireSite(req);
  const result = await runOnce({
    pool,
    onlySiteId: site.id,
    retryDelayMs: CHECK_NOW_RETRY_MS,
    channels,
    log: (line) => console.log(line),
  });
  if (!result.ran) {
    return res.status(409).json({ error: 'O verificare este deja în curs. Încearcă din nou peste un minut.' });
  }
  if (result.errors > 0 || result.results.length === 0) {
    return res.status(500).json({ error: 'Verificarea nu a putut fi dusă la capăt.' });
  }
  const state = await store.getState(pool, site.id);
  const incidents = await store.recentIncidents(pool, 8);
  res.json({
    site: publicSite(site, state, incidents.get(site.id)),
    sent: result.results[0].sent.map((message) => message.type),
  });
});

// ---- Telegram ---------------------------------------------------------------

exports.telegramLink = handle(async (req, res) => {
  if (!isTokenSet()) throw new InputError('TELEGRAM_BOT_TOKEN lipsește din backend/.env.');
  res.json(await linker.start());
});

exports.telegramVerify = handle(async (req, res) => {
  if (!isTokenSet()) throw new InputError('TELEGRAM_BOT_TOKEN lipsește din backend/.env.');
  const result = await linker.verify();
  if (result.linked) return res.json(result);
  if (result.reason === 'no_code') throw new InputError('Nu există un cod activ. Apasă „Leagă Telegram”.');
  if (result.reason === 'expired') throw new InputError('Codul a expirat. Apasă din nou „Leagă Telegram”.');
  res.json({ linked: false, message: 'Mesajul cu codul nu a ajuns încă la bot. Trimite codul și apasă din nou „Verifică”.' });
});

exports.telegramUnlink = handle(async (req, res) => {
  await linker.unlink();
  res.json({ ok: true });
});

// ---- test message -------------------------------------------------------------

exports.sendTest = handle(async (req, res) => {
  const channel = req.body && req.body.channel;
  if (channel !== 'email' && channel !== 'telegram') throw new InputError('Canal necunoscut.');
  const status = await channels.status(pool);
  if (!status[channel].on) {
    throw new InputError(channel === 'email' ? 'E-mailul este oprit.' : 'Telegram nu este legat.');
  }
  const message = testMessage({ adminUrl: adminPageUrl() });
  const result = await channels.send(pool, message, { only: channel });
  await store.logAlert(pool, {
    siteId: null,
    siteName: null,
    type: message.type,
    subject: message.subject,
    body: message.text,
    email: result.email,
    telegram: result.telegram,
    now: Date.now(),
  });
  if (result[channel] !== 'sent') {
    return res.status(502).json({
      error:
        channel === 'email'
          ? 'Mesajul de probă nu a putut fi trimis pe e-mail. Verifică datele SMTP din backend/.env.'
          : result.errors.telegram || 'Mesajul de probă nu a putut fi trimis pe Telegram.',
    });
  }
  res.json({ ok: true });
});

/**
 * Finds client sites the hub could watch without being told about them.
 *
 * The hub asks sites; it never hears from them, so it only knows an address
 * someone gave it. Blueprint already knows client site addresses from two
 * places, and those are where a search starts:
 *
 *   - the site addresses the admin typed into a client's page (client_sites);
 *   - the visit statistics: every page view arrives with the host it happened on.
 *
 * Each host is asked two things, on the bare name, on "www." and on "api.":
 * /api/health, and /api/monitor/summary *without a key*. A site that carries
 * the shared monitoring piece gives itself away by how it refuses the second
 * one (401 "unauthorized", or 404 "not_found" while it has no key yet). That
 * works whatever the site's own health answer looks like.
 *
 * Finds are only *proposed* on the admin page. Nothing is added and no key is
 * made until the admin says so.
 *
 * Both tables are only read here (one SELECT each), never written.
 *
 * The visit statistics are fed by a public endpoint, so every host is treated
 * as untrusted: names only (no IP addresses, no ports), never the hub's own
 * domain, public addresses only (checked when the connection is made), https,
 * no redirects, short and small answers, a capped number of hosts, and nothing
 * of an answer is kept except a checked short name.
 */
const dns = require('dns');
const net = require('net');
const { request: guardedRequest } = require('./http');
const { cleanText } = require('./summary');

const DISCOVERY_SETTING = 'discovery';
const SEEN_DAYS = 30;
const MIN_VIEWS = 5;
const MAX_HOSTS = 30;
const PROBE_TIMEOUT_MS = 5000;
const DEADLINE_MS = 25000;
const CONCURRENCY = 4;
const HEALTH_PATH = '/api/health';
const SUMMARY_PATH = '/api/monitor/summary';
const HOST_NAME = /^(?=.{4,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{0,61}[a-z0-9]$/;
const SITE_SLUG = /^[a-z0-9][a-z0-9-]{0,39}$/;
const MAX_HIDDEN = 200;

// Addresses that are not on the public internet: this machine, private networks, link-local,
// carrier NAT, documentation and multicast ranges.
const notPublic = new net.BlockList();
for (const [address, prefix] of [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.0.0.0', 24],
  ['192.0.2.0', 24],
  ['192.168.0.0', 16],
  ['198.18.0.0', 15],
  ['198.51.100.0', 24],
  ['203.0.113.0', 24],
  ['224.0.0.0', 4],
  ['240.0.0.0', 4],
]) {
  notPublic.addSubnet(address, prefix, 'ipv4');
}
for (const [address, prefix] of [
  ['::', 127], // :: and ::1
  ['64:ff9b::', 96],
  ['2001:db8::', 32],
  ['fc00::', 7],
  ['fe80::', 10],
  ['ff00::', 8],
]) {
  notPublic.addSubnet(address, prefix, 'ipv6');
}

function isPublicAddress(address) {
  const family = net.isIP(String(address || ''));
  if (!family) return false;
  if (family === 4) return !notPublic.check(address, 'ipv4');
  // An IPv4 address written as IPv6 (::ffff:10.0.0.1) is judged as the IPv4 address it is.
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(address);
  if (mapped) return !notPublic.check(mapped[1], 'ipv4');
  return !notPublic.check(address, 'ipv6');
}

/**
 * dns.lookup, but an answer that points anywhere non-public is an error. Given
 * to the request itself, so the address that was checked is the address that
 * is connected to.
 */
function publicLookup(hostname, options, callback) {
  const done = typeof options === 'function' ? options : callback;
  const settings = typeof options === 'function' ? {} : options;
  dns.lookup(hostname, settings, (err, address, family) => {
    if (err) return done(err);
    const all = Array.isArray(address) ? address.map((entry) => entry.address) : [address];
    if (all.length === 0 || !all.every(isPublicAddress)) {
      return done(Object.assign(new Error('not a public address'), { code: 'MONITOR_PRIVATE_ADDRESS' }));
    }
    return done(null, address, family);
  });
}

/** The hub's own hosts (the admin site and whatever CORS names): never proposed. */
function ownHostsFromEnv(env = process.env) {
  const hosts = new Set();
  for (const value of [env.FRONTEND_URL, ...String(env.CORS_ORIGIN || '').split(',')]) {
    try {
      const host = new URL(String(value || '').trim()).hostname.toLowerCase().replace(/^www\./, '');
      if (host) hosts.add(host);
    } catch {
      /* not an address */
    }
  }
  return [...hosts];
}

/**
 * A host worth asking, lower-cased and without "www.", or null. Refused: IP
 * addresses, single-label names, anything with a port or odd characters, and
 * the hub's own domain with its subdomains.
 */
function usableHost(value, { ownHosts = [] } = {}) {
  const host = String(value || '')
    .trim()
    .toLowerCase()
    .replace(/\.$/, '')
    .replace(/^www\./, '');
  if (!HOST_NAME.test(host) || net.isIP(host)) return null;
  if (/(^|\.)(localhost|local|internal|lan|home|test|example|invalid)$/.test(host)) return null;
  for (const own of ownHosts) {
    if (host === own || host.endsWith(`.${own}`)) return null;
  }
  return host;
}

function readJson(response) {
  try {
    const body = JSON.parse(response.text);
    return body && typeof body === 'object' && !Array.isArray(body) ? body : null;
  } catch {
    return null;
  }
}

/**
 * Reads a health answer. null when it is not one (not 200/503, not JSON, no
 * boolean `ok`); otherwise { site }: the short name the site gives itself, or
 * null when its health answer does not say (a site may keep its own answer).
 */
function healthAnswer(response) {
  if (!response || (response.status !== 200 && response.status !== 503)) return null;
  const body = readJson(response);
  if (!body || typeof body.ok !== 'boolean') return null;
  const slug = typeof body.site === 'string' ? body.site.trim().toLowerCase() : '';
  return { site: SITE_SLUG.test(slug) ? slug : null };
}

/**
 * How the monitoring piece answers a summary request that carries no key:
 * 401 "unauthorized" (it has a key), 404 "not_found" (it has none yet), or
 * 429 "too_many_requests" (its own limiter). Anything else is another site.
 */
function isPieceRefusal(response) {
  if (!response) return false;
  const body = readJson(response);
  if (!body) return false;
  return (
    (response.status === 401 && body.error === 'unauthorized') ||
    (response.status === 404 && body.error === 'not_found') ||
    (response.status === 429 && body.error === 'too_many_requests')
  );
}

/** "calul-alb" → "Calul Alb": a first name for the form; the admin can change it. */
function nameFromSlug(slug) {
  return String(slug)
    .split('-')
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ')
    .slice(0, 80);
}

/** "api.la-calul-alb.ro" → "la-calul-alb": a short name when the site does not give its own. */
function slugFromHost(host) {
  const labels = String(host).replace(/^(www|api)\./, '').split('.');
  const slug = labels[0].replace(/[^a-z0-9-]/g, '').replace(/^-+|-+$/g, '').slice(0, 40);
  return SITE_SLUG.test(slug) ? slug : 'site';
}

const isMissing = (err) => Boolean(err) && (err.code === '42P01' || err.code === '42703');

/** Site addresses the admin typed into clients' pages, with the labels given there. */
async function clientSiteHosts(db) {
  try {
    const { rows } = await db.query(
      `SELECT site_url, site_label FROM client_sites
        WHERE site_url IS NOT NULL AND site_url <> ''
        ORDER BY id
        LIMIT 200`
    );
    const hosts = [];
    for (const row of rows) {
      try {
        hosts.push({ host: new URL(String(row.site_url)).hostname, label: cleanText(row.site_label, 80) || '' });
      } catch {
        /* not an address: nothing to ask */
      }
    }
    return hosts;
  } catch (err) {
    if (isMissing(err)) return [];
    throw err;
  }
}

/** Hosts with real page views lately, busiest first. An install without visit statistics has none. */
async function seenHosts(db, { now = Date.now(), days = SEEN_DAYS, minViews = MIN_VIEWS, limit = MAX_HOSTS * 4 } = {}) {
  try {
    const { rows } = await db.query(
      `SELECT page_host AS host, COUNT(*)::int AS views
         FROM analytics_events
        WHERE created_at >= $1
          AND page_host IS NOT NULL AND page_host <> ''
          AND COALESCE(bot_detected, FALSE) = FALSE
        GROUP BY page_host
       HAVING COUNT(*) >= $2
        ORDER BY COUNT(*) DESC, page_host
        LIMIT $3`,
      [new Date(now - days * 86400000), minViews, limit]
    );
    return rows.map((row) => ({ host: String(row.host), label: '' }));
  } catch (err) {
    if (isMissing(err)) return [];
    throw err;
  }
}

/**
 * Asks one host: on the bare name, on "www." (redirects are not followed) and
 * on "api." (many of these sites keep their API on that subdomain).
 */
async function probe({ host, label }, { request, lookup }) {
  const names = host.startsWith('api.') ? [host] : [host, `www.${host}`, `api.${host}`];
  const ask = (url) => request(url, { timeoutMs: PROBE_TIMEOUT_MS, lookup, allowLocal: false });
  for (const name of names) {
    try {
      const health = healthAnswer(await ask(`https://${name}${HEALTH_PATH}`));
      if (!health) continue;
      if (!isPieceRefusal(await ask(`https://${name}${SUMMARY_PATH}`))) continue;
      const slug = health.site || slugFromHost(host);
      return { host, siteUrl: `https://${name}`, slug, name: label || nameFromSlug(slug) };
    } catch {
      /* no answer, a refused address, a bad certificate: simply not a find */
    }
  }
  return null;
}

/**
 * One search. Returns { at, looked, found: [{ host, siteUrl, slug, name }] }.
 *
 * @param options.db           pool or client
 * @param options.watchedHosts hosts the hub already watches (skipped)
 * @param options.watchedSlugs short names already in use (a find with one of them is the same site)
 */
async function discover({
  db,
  request = guardedRequest,
  lookup = publicLookup,
  now = Date.now,
  ownHosts = ownHostsFromEnv(),
  watchedHosts = [],
  watchedSlugs = [],
  maxHosts = MAX_HOSTS,
  deadlineMs = DEADLINE_MS,
  concurrency = CONCURRENCY,
} = {}) {
  const startedAt = now();
  const bare = (host) => String(host).toLowerCase().replace(/^(www|api)\./, '');
  const skip = new Set(watchedHosts.map(bare));
  const taken = new Set(watchedSlugs);

  // The admin's own entries first, then the busiest hosts from the visit statistics.
  const candidates = [];
  for (const row of [...(await clientSiteHosts(db)), ...(await seenHosts(db, { now: startedAt }))]) {
    const host = usableHost(row.host, { ownHosts });
    if (!host || skip.has(bare(host)) || candidates.some((candidate) => bare(candidate.host) === bare(host))) continue;
    candidates.push({ host, label: row.label });
    if (candidates.length >= maxHosts) break;
  }

  const hits = new Array(candidates.length).fill(null);
  let next = 0;
  let looked = 0;
  async function worker() {
    while (next < candidates.length && now() - startedAt < deadlineMs) {
      const index = next;
      next += 1;
      looked += 1;
      hits[index] = await probe(candidates[index], { request, lookup });
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, candidates.length) }, worker));

  const found = [];
  for (const hit of hits) {
    if (!hit || taken.has(hit.slug)) continue;
    taken.add(hit.slug);
    found.push(hit);
  }
  return { at: now(), looked, found };
}

/** What the page may show of a stored search: finds that are still neither watched nor hidden. */
function openFinds(stored, { watchedHosts = [], watchedSlugs = [] } = {}) {
  const record = stored && typeof stored === 'object' ? stored : {};
  const bare = (host) => String(host).toLowerCase().replace(/^(www|api)\./, '');
  const hidden = new Set(Array.isArray(record.hidden) ? record.hidden : []);
  const hosts = new Set(watchedHosts.map(bare));
  const slugs = new Set(watchedSlugs);
  const found = (Array.isArray(record.found) ? record.found : []).filter(
    (item) => item && !hidden.has(item.host) && !hosts.has(bare(item.host)) && !slugs.has(item.slug)
  );
  return { at: record.at || null, looked: record.looked || 0, found };
}

module.exports = {
  discover,
  openFinds,
  seenHosts,
  clientSiteHosts,
  usableHost,
  healthAnswer,
  isPieceRefusal,
  nameFromSlug,
  slugFromHost,
  isPublicAddress,
  publicLookup,
  ownHostsFromEnv,
  DISCOVERY_SETTING,
  MAX_HIDDEN,
};

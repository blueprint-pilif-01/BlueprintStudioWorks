/**
 * Finding sites by itself: which hosts the hub is willing to ask, what counts
 * as "this site carries the monitoring piece", and that a search only ever
 * proposes. The database and the network are stand-ins here: nothing leaves
 * this process.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const {
  discover,
  openFinds,
  usableHost,
  healthAnswer,
  isPieceRefusal,
  nameFromSlug,
  slugFromHost,
  isPublicAddress,
  publicLookup,
  ownHostsFromEnv,
} = require('../lib/monitor/discover');

const json = (status, body) => ({ status, headers: {}, text: JSON.stringify(body) });
const html = (status) => ({ status, headers: {}, text: '<!doctype html><title>Acasă</title>' });
const NO_KEY = json(401, { error: 'unauthorized' }); // the piece, asked without a key
const NO_KEY_YET = json(404, { error: 'not_found' }); // the piece, before the site has a key

/** A database that knows the two questions a search asks. */
function fakeDb({ clientSites = [], visits = [] } = {}) {
  const asked = [];
  return {
    asked,
    query: async (sql, params) => {
      asked.push({ sql, params });
      if (/FROM client_sites/.test(sql)) return { rows: clientSites };
      if (/FROM analytics_events/.test(sql)) return { rows: visits };
      throw new Error(`unexpected query: ${sql}`);
    },
  };
}

/** A network where each address has a prepared answer; anything else has no answer at all. */
function fakeNetwork(answers) {
  const calls = [];
  const request = async (url, options) => {
    calls.push({ url, options });
    if (!(url in answers)) throw Object.assign(new Error('no such host'), { code: 'ENOTFOUND' });
    return answers[url];
  };
  return { calls, request };
}

/** The two answers of a site that carries the piece, at `origin`. */
const piece = (origin, health, summary = NO_KEY) => ({
  [`${origin}/api/health`]: health,
  [`${origin}/api/monitor/summary`]: summary,
});

test('only real, public-looking host names are ever asked', () => {
  assert.equal(usableHost('calulalb.ro'), 'calulalb.ro');
  assert.equal(usableHost('WWW.Exemplu.RO'), 'exemplu.ro');
  assert.equal(usableHost('magazin.exemplu.co.uk.'), 'magazin.exemplu.co.uk');

  for (const refused of [
    '',
    null,
    'localhost',
    'intranet',
    '127.0.0.1',
    '10.0.0.7',
    '[::1]',
    '::1',
    'exemplu.ro:8443',
    'exemplu.ro/admin',
    'user@exemplu.ro',
    'exemplu.ro?x=1',
    'ex emplu.ro',
    '-exemplu.ro',
    'router.local',
    'db.internal',
    'ceva.test',
    'site.example',
    `${'a'.repeat(64)}.ro`,
    `${'a.'.repeat(130)}ro`,
  ]) {
    assert.equal(usableHost(refused), null, `refused: ${refused}`);
  }

  // The hub never proposes itself, its API or its previews.
  const ownHosts = ownHostsFromEnv({ FRONTEND_URL: 'https://www.hub-exemplu.ro', CORS_ORIGIN: 'https://hub-exemplu.ro, https://alt-hub.ro' });
  assert.deepEqual(ownHosts.sort(), ['alt-hub.ro', 'hub-exemplu.ro']);
  assert.equal(usableHost('hub-exemplu.ro', { ownHosts }), null);
  assert.equal(usableHost('api.hub-exemplu.ro', { ownHosts }), null);
  assert.equal(usableHost('alt-hub.ro', { ownHosts }), null);
  assert.equal(usableHost('nu-hub-exemplu.ro', { ownHosts }), 'nu-hub-exemplu.ro');
});

test('addresses inside a private network or on this machine are not public', () => {
  for (const inside of [
    '127.0.0.1',
    '10.1.2.3',
    '172.16.0.1',
    '172.31.255.254',
    '192.168.1.1',
    '169.254.169.254',
    '100.64.0.1',
    '0.0.0.0',
    '224.0.0.1',
    '255.255.255.255',
    '::1',
    '::',
    'fe80::1',
    'fc00::1',
    'fd12:3456::1',
    'ff02::1',
    '::ffff:10.0.0.1',
    '::ffff:7f00:1',
    'not-an-address',
    '',
  ]) {
    assert.equal(isPublicAddress(inside), false, `not public: ${inside}`);
  }
  for (const outside of ['93.184.216.34', '8.8.8.8', '172.32.0.1', '2a00:1450:4001:81b::200e', '::ffff:8.8.8.8']) {
    assert.equal(isPublicAddress(outside), true, `public: ${outside}`);
  }
});

test('a name that points to this machine is refused when the connection is made', async () => {
  const lookup = (options) =>
    new Promise((resolve) => {
      const done = (err, address) => resolve({ err, address });
      if (options === undefined) publicLookup('localhost', done);
      else publicLookup('localhost', options, done);
    });
  for (const options of [undefined, {}, { all: true }, { family: 4 }]) {
    const { err, address } = await lookup(options);
    assert.ok(err, 'an error, not an address');
    assert.equal(err.code, 'MONITOR_PRIVATE_ADDRESS');
    assert.equal(address, undefined);
  }
});

test('the piece gives itself away by how it refuses a summary request without a key', () => {
  assert.equal(isPieceRefusal(json(401, { error: 'unauthorized' })), true);
  assert.equal(isPieceRefusal(json(404, { error: 'not_found' })), true, 'the piece before the site has a key');
  assert.equal(isPieceRefusal(json(429, { error: 'too_many_requests' })), true);

  assert.equal(isPieceRefusal(json(404, { error: 'Not Found' })), false, "another site's own 404");
  assert.equal(isPieceRefusal(json(401, { message: 'Login required' })), false);
  assert.equal(isPieceRefusal(json(200, { error: 'unauthorized' })), false);
  assert.equal(isPieceRefusal(json(200, { contract: 1, checks: [] })), false, 'an open summary is not the piece');
  assert.equal(isPieceRefusal(html(404)), false);
  assert.equal(isPieceRefusal(html(401)), false);
  assert.equal(isPieceRefusal(json(401, ['unauthorized'])), false);
  assert.equal(isPieceRefusal(null), false);
});

test('a health answer is read whatever else it carries; the short name only when it is a clean one', () => {
  assert.deepEqual(healthAnswer(json(200, { ok: true, site: 'calul-alb' })), { site: 'calul-alb' });
  // A site whose own database is down still answers (503, ok: false).
  assert.deepEqual(healthAnswer(json(503, { ok: false, site: 'mamayah' })), { site: 'mamayah' });
  assert.deepEqual(healthAnswer(json(200, { ok: true, site: ' Selectrik ', service: 'api' })), { site: 'selectrik' });
  // A site that kept its own health answer: recognised as health, without a name.
  assert.deepEqual(healthAnswer(json(200, { ok: true })), { site: null });
  assert.deepEqual(healthAnswer(json(200, { ok: true, success: true, message: 'up', timestamp: 1 })), { site: null });
  assert.deepEqual(healthAnswer(json(200, { ok: true, site: 'are spații' })), { site: null });
  assert.deepEqual(healthAnswer(json(200, { ok: true, site: '<script>' })), { site: null });
  assert.deepEqual(healthAnswer(json(200, { ok: true, site: 'a'.repeat(41) })), { site: null });

  assert.equal(healthAnswer(json(200, { ok: 'yes' })), null);
  assert.equal(healthAnswer(json(200, { status: 'ok' })), null);
  assert.equal(healthAnswer(json(200, [{ ok: true }])), null);
  assert.equal(healthAnswer(json(301, { ok: true })), null);
  assert.equal(healthAnswer(json(404, { ok: true })), null);
  assert.equal(healthAnswer(html(200)), null);
  assert.equal(healthAnswer(null), null);

  assert.equal(nameFromSlug('calul-alb'), 'Calul Alb');
  assert.equal(nameFromSlug('ceas-planning-center'), 'Ceas Planning Center');
  assert.equal(slugFromHost('lacalulalb.ro'), 'lacalulalb');
  assert.equal(slugFromHost('api.biserica-exemplu.ro'), 'biserica-exemplu');
  assert.equal(slugFromHost('www.magazin.exemplu.co.uk'), 'magazin');
});

test('a search asks the hosts Blueprint already knows and proposes the ones with the piece', async () => {
  const db = fakeDb({
    clientSites: [
      { site_url: 'https://www.client-vechi.ro/despre', site_label: 'Client Vechi SRL' }, // typed by the admin; the piece is on api.
      { site_url: 'nu este o adresă', site_label: 'Greșit' },
    ],
    visits: [
      { host: 'magazin-mare.ro', views: 900 }, // the piece, on the bare name, names itself
      { host: 'hub-exemplu.ro', views: 800 }, // the hub itself
      { host: 'doar-www.ro', views: 700 }, // redirects to www; the piece is there, no key yet
      { host: 'fara-piesa.ro', views: 600 }, // has a health address, not the piece
      { host: '10.0.0.5', views: 500 }, // not a name
      { host: 'deja-urmarit.ro', views: 400 }, // the hub watches its API already
      { host: 'alt-domeniu.ro', views: 300 }, // same site as one already watched (same short name)
      { host: 'copie.ro', views: 200 }, // answers with the same short name as magazin-mare.ro
      { host: 'cazut.ro', views: 100 }, // the piece, with its database down
      { host: 'raspuns-vechi.ro', views: 60 }, // the piece behind the site's own health answer
      { host: 'client-vechi.ro', views: 55 }, // already on the list from the client's page
      { host: 'mort.ro', views: 50 }, // no answer
    ],
  });
  const network = fakeNetwork({
    'https://client-vechi.ro/api/health': html(200), // the public site answers every path with its page
    'https://www.client-vechi.ro/api/health': html(200),
    ...piece('https://api.client-vechi.ro', json(200, { ok: true, site: 'client-vechi' })),
    ...piece('https://magazin-mare.ro', json(200, { ok: true, site: 'magazin-mare' })),
    'https://doar-www.ro/api/health': { status: 301, headers: { location: 'https://www.doar-www.ro/api/health' }, text: '' },
    ...piece('https://www.doar-www.ro', json(200, { ok: true, site: 'doar-www' }), NO_KEY_YET),
    'https://fara-piesa.ro/api/health': json(200, { ok: true }),
    'https://fara-piesa.ro/api/monitor/summary': json(404, { error: 'Not Found' }),
    'https://www.fara-piesa.ro/api/health': json(200, { status: 'ok' }),
    ...piece('https://alt-domeniu.ro', json(200, { ok: true, site: 'vechi' })),
    ...piece('https://copie.ro', json(200, { ok: true, site: 'magazin-mare' })),
    ...piece('https://cazut.ro', json(503, { ok: false, site: 'cazut' })),
    ...piece('https://raspuns-vechi.ro', json(200, { ok: true, success: true, message: 'API is running' })),
  });
  const lookup = () => {};

  const result = await discover({
    db,
    request: network.request,
    lookup,
    now: () => 1_800_000_000_000,
    ownHosts: ['hub-exemplu.ro'],
    watchedHosts: ['api.deja-urmarit.ro'],
    watchedSlugs: ['vechi'],
    concurrency: 1,
  });

  assert.deepEqual(result.found, [
    { host: 'client-vechi.ro', siteUrl: 'https://api.client-vechi.ro', slug: 'client-vechi', name: 'Client Vechi SRL' },
    { host: 'magazin-mare.ro', siteUrl: 'https://magazin-mare.ro', slug: 'magazin-mare', name: 'Magazin Mare' },
    { host: 'doar-www.ro', siteUrl: 'https://www.doar-www.ro', slug: 'doar-www', name: 'Doar Www' },
    { host: 'cazut.ro', siteUrl: 'https://cazut.ro', slug: 'cazut', name: 'Cazut' },
    { host: 'raspuns-vechi.ro', siteUrl: 'https://raspuns-vechi.ro', slug: 'raspuns-vechi', name: 'Raspuns Vechi' },
  ]);
  assert.equal(result.at, 1_800_000_000_000);
  assert.equal(result.looked, 9);

  // Never the hub, an address or a watched host; only https, only the two agreed paths.
  const asked = network.calls.map((call) => call.url);
  assert.ok(asked.every((url) => /^https:\/\/[a-z0-9.-]+\/api\/(health|monitor\/summary)$/.test(url)));
  assert.ok(!asked.some((url) => /hub-exemplu|10\.0\.0\.5|deja-urmarit/.test(url)));
  assert.equal(asked.filter((url) => url.includes('client-vechi')).length, 4, 'a host on both lists is asked once');
  // Every request refuses local addresses and resolves names through the guarded resolver, with a short wait.
  for (const call of network.calls) {
    assert.equal(call.options.allowLocal, false);
    assert.equal(call.options.lookup, lookup);
    assert.ok(call.options.timeoutMs <= 5000);
    assert.equal(call.options.headers, undefined, 'no key and no other header travels with a search');
  }

  // Both tables are read with one SELECT each and nothing else.
  assert.equal(db.asked.length, 2);
  for (const { sql } of db.asked) {
    assert.match(sql, /^\s*SELECT[\s\S]+FROM (client_sites|analytics_events)/);
    assert.doesNotMatch(sql, /\b(INSERT|UPDATE|DELETE|ALTER|DROP|TRUNCATE)\b/i);
  }
});

test('a search is bounded: a capped number of hosts and a deadline', async () => {
  const many = Array.from({ length: 80 }, (_, i) => ({ host: `site-${i}.ro`, views: 1000 - i }));
  let answers = {};
  for (const row of many) answers = { ...answers, ...piece(`https://${row.host}`, json(200, { ok: true, site: row.host.replace('.ro', '') })) };

  const capped = fakeNetwork(answers);
  const first = await discover({ db: fakeDb({ visits: many }), request: capped.request, lookup: () => {}, ownHosts: [], maxHosts: 10 });
  assert.equal(first.found.length, 10);
  assert.equal(capped.calls.length, 20);
  assert.equal(first.found[0].host, 'site-0.ro', 'busiest first');

  // A clock that jumps ten seconds at every look: the deadline cuts the search short.
  let clock = 0;
  const slow = fakeNetwork(answers);
  const second = await discover({
    db: fakeDb({ visits: many }),
    request: slow.request,
    lookup: () => {},
    ownHosts: [],
    concurrency: 1,
    deadlineMs: 25000,
    now: () => (clock += 10000),
  });
  assert.ok(second.looked <= 3, `stopped early (${second.looked} hosts asked)`);
  assert.equal(second.found.length, second.looked);
});

test('an install without those tables simply finds nothing', async () => {
  const db = {
    query: async (sql) => {
      // No visit statistics at all; a client_sites table from before it had addresses.
      throw Object.assign(new Error('missing'), { code: /client_sites/.test(sql) ? '42703' : '42P01' });
    },
  };
  const network = fakeNetwork({});
  const result = await discover({ db, request: network.request, lookup: () => {}, ownHosts: [] });
  assert.deepEqual(result.found, []);
  assert.equal(result.looked, 0);
  assert.equal(network.calls.length, 0);

  // Any other database trouble is not swallowed.
  const broken = { query: async () => Promise.reject(Object.assign(new Error('down'), { code: 'ECONNREFUSED' })) };
  await assert.rejects(discover({ db: broken, request: network.request, lookup: () => {}, ownHosts: [] }), /down/);
});

test('the page shows only finds that are still open: not watched, not hidden', () => {
  const stored = {
    at: 5,
    looked: 9,
    found: [
      { host: 'unu.ro', siteUrl: 'https://unu.ro', slug: 'unu', name: 'Unu' },
      { host: 'doi.ro', siteUrl: 'https://www.doi.ro', slug: 'doi', name: 'Doi' },
      { host: 'trei.ro', siteUrl: 'https://trei.ro', slug: 'trei', name: 'Trei' },
      { host: 'patru.ro', siteUrl: 'https://patru.ro', slug: 'patru', name: 'Patru' },
      { host: 'cinci.ro', siteUrl: 'https://api.cinci.ro', slug: 'cinci', name: 'Cinci' },
    ],
    hidden: ['trei.ro'],
  };
  const open = openFinds(stored, { watchedHosts: ['www.doi.ro', 'api.cinci.ro'], watchedSlugs: ['patru'] });
  assert.deepEqual(open, { at: 5, looked: 9, found: [stored.found[0]] });
  assert.deepEqual(openFinds(null), { at: null, looked: 0, found: [] });
  assert.deepEqual(openFinds({ found: 'nonsense', hidden: 7 }), { at: null, looked: 0, found: [] });
});

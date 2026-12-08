const test = require('node:test');
const assert = require('node:assert/strict');
const { parseSummary } = require('../lib/monitor/summary');

const T = 1796630400000;
// The example of monitoring-kit/CONTRACT.md, section 2.
const example = () => ({
  contract: 1,
  site: 'mamayah',
  time: T,
  hours: 24,
  checks: [
    { id: 'database', label: 'Baza de date', ok: true, detail: '' },
    { id: 'worker', label: 'Sarcinile de fundal (cron)', ok: false, detail: 'ultima rulare acum 47 min' },
  ],
  incidents: [
    {
      kind: 'server_error',
      summary: 'POST /api/checkout → 500',
      detail: 'TypeError @ checkout.js:212',
      count: 3,
      firstAt: T - 3600000,
      lastAt: T - 300000,
    },
  ],
  dropped: 0,
});
const parse = (body) => parseSummary(typeof body === 'string' ? body : JSON.stringify(body));

test('the contract example is read as it is', () => {
  const summary = parse(example());
  assert.equal(summary.ok, true);
  assert.equal(summary.site, 'mamayah');
  assert.equal(summary.time, T);
  assert.equal(summary.dropped, 0);
  assert.deepEqual(summary.checks, example().checks);
  assert.deepEqual(summary.incidents, example().incidents);
  assert.equal(summary.skipped, 0);
});

test('extra fields are tolerated', () => {
  const body = example();
  body.version = '2.3';
  body.checks[0].since = 123;
  body.incidents[0].samples = ['a'];
  const summary = parse(body);
  assert.equal(summary.ok, true);
  assert.equal(summary.checks.length, 2);
  assert.equal(summary.incidents.length, 1);
});

test('missing fields are unknown, not the site at fault', () => {
  const summary = parse({});
  assert.deepEqual(summary, { ok: true, site: '', time: null, dropped: null, checks: [], incidents: [], skipped: 0 });

  const partial = parse({
    checks: [{ id: 'database' }, { id: 'email', ok: 'yes', label: 'E-mailuri' }],
    incidents: [{ kind: 'other', summary: 'Ceva', lastAt: T }],
  });
  assert.equal(partial.ok, true);
  // No boolean "ok" means the site did not say: never counted as failing.
  assert.deepEqual(partial.checks, [
    { id: 'database', label: 'database', ok: null, detail: '' },
    { id: 'email', label: 'E-mailuri', ok: null, detail: '' },
  ]);
  assert.deepEqual(partial.incidents, [{ kind: 'other', summary: 'Ceva', detail: '', count: 1, firstAt: T, lastAt: T }]);
});

test('a body that is not the agreed shape is refused with a reason', () => {
  const refused = (body, pattern) => {
    const result = parse(body);
    assert.equal(result.ok, false);
    assert.match(result.reason, pattern);
  };
  refused('<html>Not found</html>', /nu este JSON/);
  refused('', /nu este JSON/);
  refused('[1,2]', /nu este un obiect/);
  refused('null', /nu este un obiect/);
  refused({ ...example(), contract: 2 }, /altă versiune a contractului \(2\)/);
  refused({ ...example(), checks: 'none' }, /„checks” nu este o listă/);
  refused({ ...example(), incidents: { a: 1 } }, /„incidents” nu este o listă/);
});

test('entries the hub cannot use are skipped and counted, the rest is kept', () => {
  const body = example();
  body.checks.push(null, { label: 'fără id', ok: false }, { id: 'database', label: 'dublură', ok: false });
  body.incidents.push(
    'text',
    { kind: 'Server Error', summary: 'kind greșit', lastAt: T },
    { kind: 'other', summary: '', lastAt: T },
    { kind: 'other', summary: 'fără timp' },
    { kind: 'other', summary: 'timp în secunde', lastAt: 1796630400 },
    { kind: 'server_error', summary: 'POST /api/checkout → 500', lastAt: T }
  );
  const summary = parse(body);
  assert.equal(summary.ok, true);
  assert.equal(summary.checks.length, 2);
  assert.equal(summary.incidents.length, 1);
  assert.equal(summary.skipped, 9);
});

test('everything kept is cut to the agreed sizes and cleaned of control characters', () => {
  const summary = parse({
    site: 's'.repeat(100),
    checks: [{ id: 'i'.repeat(50), label: 'l'.repeat(100), ok: false, detail: `linia 1\nlinia 2\u0000${'d'.repeat(400)}` }],
    incidents: [
      { kind: 'other', summary: 'x'.repeat(500), detail: 'y'.repeat(900), count: 2.5, firstAt: T + 10, lastAt: T },
      ...Array.from({ length: 80 }, (_, n) => ({ kind: 'other', summary: `grup ${n}`, lastAt: T - n })),
    ],
  });
  assert.equal(summary.site.length, 40);
  assert.equal(summary.checks[0].id.length, 32);
  assert.equal(summary.checks[0].label.length, 60);
  assert.equal(summary.checks[0].detail.length, 200);
  assert.ok(summary.checks[0].detail.startsWith('linia 1 linia 2 d'));
  assert.equal(summary.incidents.length, 50);
  assert.equal(summary.incidents[0].summary.length, 200);
  assert.equal(summary.incidents[0].detail.length, 400);
  assert.equal(summary.incidents[0].count, 1);
  // A first time later than the last one is not believed.
  assert.equal(summary.incidents[0].firstAt, T);
  assert.equal(summary.skipped, 31);
});

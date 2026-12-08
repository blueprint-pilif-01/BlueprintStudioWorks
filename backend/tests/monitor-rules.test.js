const test = require('node:test');
const assert = require('node:assert/strict');
const { decideState, decideDigest, INITIAL } = require('../lib/monitor/rules');
const { stateMessage, digestMessage, testMessage, toHtml, formatDuration, kindLabel } = require('../lib/monitor/messages');

const MIN = 60000;
const HOUR = 60 * MIN;
// 7 December 2026, 12:00 in Romania.
const T0 = Date.UTC(2026, 11, 7, 10, 0, 0);
const ADMIN = 'https://exemplu.ro/admin/monitoring';

/**
 * A site followed through time: a fake clock, a fake sender that can be told
 * to fail, and the same decide → send → keep steps the poller does.
 */
function follow({ paused = false } = {}) {
  const site = { name: 'Calul Alb' };
  const sent = [];
  let known = { ...INITIAL };
  let delivering = true;
  return {
    sent,
    get known() {
      return known;
    },
    set delivering(value) {
      delivering = value;
    },
    set paused(value) {
      paused = value;
    },
    /** One check at `at` (ms) that saw `state`; returns the message sent, if any. */
    see(at, state, extra = {}) {
      const observed = { state, error: null, failingChecks: [], ...extra };
      const decision = decideState(known, observed, at, { paused });
      if (!decision.event) {
        known = decision.next;
        return null;
      }
      const message = stateMessage(decision.event, site, observed, { now: at, adminUrl: ADMIN });
      if (delivering) sent.push(message);
      known = delivering ? decision.next : decision.nextIfUndelivered;
      return delivering ? message : null;
    },
  };
}

test('ok → degraded is announced once, with what is wrong and since when', () => {
  const site = follow();
  assert.equal(site.see(T0, 'ok'), null);
  const message = site.see(T0 + 5 * MIN, 'degraded', {
    failingChecks: [{ id: 'worker', label: 'Sarcinile de fundal (cron)', ok: false, detail: 'ultima rulare acum 47 min' }],
  });
  assert.equal(message.type, 'degraded');
  assert.equal(message.subject, 'Calul Alb are probleme');
  assert.equal(
    message.text,
    ['Calul Alb are probleme din 7 dec., 12:05.', '• Sarcinile de fundal (cron): ultima rulare acum 47 min', `Detalii: ${ADMIN}`].join('\n')
  );
  assert.equal(site.see(T0 + 10 * MIN, 'degraded'), null);
  assert.equal(site.sent.length, 1);
});

test('anything → down is announced: from ok, from degraded, and at the very first check', () => {
  const fromOk = follow();
  fromOk.see(T0, 'ok');
  const down = fromOk.see(T0 + 5 * MIN, 'down', { error: 'nu a răspuns în 10 secunde' });
  assert.equal(down.subject, 'Calul Alb nu răspunde');
  assert.equal(down.text, ['Calul Alb nu răspunde din 7 dec., 12:05.', 'Motiv: nu a răspuns în 10 secunde.', `Detalii: ${ADMIN}`].join('\n'));

  const fromDegraded = follow();
  fromDegraded.see(T0, 'ok');
  fromDegraded.see(T0 + 5 * MIN, 'degraded');
  assert.equal(fromDegraded.see(T0 + 10 * MIN, 'down').type, 'down');
  assert.deepEqual(fromDegraded.sent.map((m) => m.type), ['degraded', 'down']);

  const brandNew = follow();
  assert.equal(brandNew.see(T0, 'down').type, 'down');
});

test('while it lasts: one reminder after an hour, then one every six hours', () => {
  const site = follow();
  site.see(T0, 'ok');
  site.see(T0 + 5 * MIN, 'down', { error: 'conexiunea a fost refuzată' });
  const start = T0 + 5 * MIN;
  const reminders = [];
  // A check every five minutes for a day.
  for (let at = start + 5 * MIN; at <= start + 24 * HOUR; at += 5 * MIN) {
    const message = site.see(at, 'down', { error: 'conexiunea a fost refuzată' });
    if (message) reminders.push({ after: (at - start) / HOUR, message });
  }
  assert.deepEqual(reminders.map((r) => r.after), [1, 7, 13, 19]);
  assert.ok(reminders.every((r) => r.message.type === 'reminder'));
  assert.equal(reminders[0].message.subject, 'Calul Alb tot nu răspunde');
  assert.equal(
    reminders[0].message.text,
    ['Calul Alb tot nu răspunde, de o oră (din 7 dec., 12:05).', 'Motiv: conexiunea a fost refuzată.', `Detalii: ${ADMIN}`].join('\n')
  );
  assert.match(reminders[1].message.text, /^Calul Alb tot nu răspunde, de 7 ore \(din 7 dec\., 12:05\)\./);
});

test('back to ok says "și-a revenit" and how long it lasted, then everything is calm again', () => {
  const site = follow();
  site.see(T0, 'ok');
  site.see(T0 + 5 * MIN, 'degraded');
  site.see(T0 + 20 * MIN, 'down');
  const back = site.see(T0 + 43 * MIN, 'ok');
  assert.equal(back.type, 'recovered');
  assert.equal(back.subject, 'Calul Alb și-a revenit');
  // The length is the whole trouble, from the moment it stopped being fine.
  assert.equal(back.text, ['Calul Alb și-a revenit la 7 dec., 12:43. A durat 38 de minute (din 7 dec., 12:05).', `Detalii: ${ADMIN}`].join('\n'));
  assert.equal(site.see(T0 + 48 * MIN, 'ok'), null);
  assert.equal(site.known.badSince, null);
  assert.equal(site.known.reminderCount, 0);

  // A new problem later is a new story: announced again, reminded from its own start.
  assert.equal(site.see(T0 + 3 * HOUR, 'down').type, 'down');
  assert.equal(site.see(T0 + 3 * HOUR + 55 * MIN, 'down'), null);
  assert.equal(site.see(T0 + 4 * HOUR, 'down').type, 'reminder');
});

test('down → degraded is not a message of its own; the next reminder tells the present state', () => {
  const site = follow();
  site.see(T0, 'ok');
  site.see(T0 + 5 * MIN, 'down');
  assert.equal(site.see(T0 + 10 * MIN, 'degraded', { error: 'sumarul a refuzat cheia (cod 401)' }), null);
  // Falling again before anything else was said is not news either.
  assert.equal(site.see(T0 + 15 * MIN, 'down'), null);
  assert.equal(site.see(T0 + 20 * MIN, 'degraded'), null);
  const reminder = site.see(T0 + 65 * MIN, 'degraded', { error: 'sumarul a refuzat cheia (cod 401)' });
  assert.equal(reminder.subject, 'Calul Alb are în continuare probleme');
  assert.match(reminder.text, /^Calul Alb are în continuare probleme, de o oră \(din 7 dec\., 12:05\)\.\nSumarul a refuzat cheia \(cod 401\)\./);
  // Now that "degraded" was said, falling again is news.
  assert.equal(site.see(T0 + 70 * MIN, 'down').type, 'down');
  assert.deepEqual(site.sent.map((m) => m.type), ['down', 'reminder', 'down']);
});

test('a new site that starts out degraded is only mentioned if it stays so for an hour', () => {
  const quick = follow();
  assert.equal(quick.see(T0, 'degraded', { error: 'sumarul nu există (cod 404)' }), null);
  assert.equal(quick.see(T0 + 30 * MIN, 'degraded'), null);
  // Fixed within the hour (the key was put in place): nothing was said, so no "și-a revenit" either.
  assert.equal(quick.see(T0 + 35 * MIN, 'ok'), null);
  assert.equal(quick.sent.length, 0);
  // From now on it is an ordinary site.
  assert.equal(quick.see(T0 + 40 * MIN, 'degraded').type, 'degraded');

  const slow = follow();
  slow.see(T0, 'degraded');
  assert.equal(slow.see(T0 + 55 * MIN, 'degraded'), null);
  assert.equal(slow.see(T0 + 60 * MIN, 'degraded').type, 'reminder');
  assert.equal(slow.see(T0 + 65 * MIN, 'ok').type, 'recovered');
});

test('a paused site is followed but announces nothing; resuming tells what is still wrong', () => {
  const site = follow({ paused: true });
  assert.equal(site.see(T0, 'ok'), null);
  assert.equal(site.see(T0 + 5 * MIN, 'down'), null);
  assert.equal(site.see(T0 + 2 * HOUR, 'down'), null);
  assert.equal(site.see(T0 + 3 * HOUR, 'ok'), null);
  assert.equal(site.known.state, 'ok');
  assert.equal(site.sent.length, 0);

  assert.equal(site.see(T0 + 4 * HOUR, 'down'), null);
  assert.equal(site.known.state, 'down');
  site.paused = false;
  const message = site.see(T0 + 4 * HOUR + 5 * MIN, 'down');
  assert.equal(message.type, 'down');
  assert.match(message.text, /^Calul Alb nu răspunde din 7 dec\., 16:00\./);

  // Pausing in the middle of a problem: the recovery is not announced.
  site.paused = true;
  assert.equal(site.see(T0 + 5 * HOUR, 'ok'), null);
  site.paused = false;
  assert.equal(site.see(T0 + 5 * HOUR + 5 * MIN, 'ok'), null);
  assert.equal(site.sent.length, 1);
});

test('a message no channel could deliver is not counted as said: it comes out again', () => {
  const site = follow();
  site.see(T0, 'ok');
  site.delivering = false;
  assert.equal(site.see(T0 + 5 * MIN, 'down'), null);
  assert.equal(site.known.announcedState, 'ok');
  site.delivering = true;
  const down = site.see(T0 + 10 * MIN, 'down');
  assert.equal(down.type, 'down');
  assert.match(down.text, /din 7 dec\., 12:05\./);

  site.delivering = false;
  assert.equal(site.see(T0 + 30 * MIN, 'ok'), null);
  site.delivering = true;
  const back = site.see(T0 + 35 * MIN, 'ok');
  assert.equal(back.type, 'recovered');
  // The recovery keeps its real time, not the time of the retry.
  assert.match(back.text, /și-a revenit la 7 dec\., 12:30\. A durat 25 de minute/);

  // The same for the first "are probleme".
  const other = follow();
  other.see(T0, 'ok');
  other.delivering = false;
  other.see(T0 + 5 * MIN, 'degraded');
  other.delivering = true;
  assert.equal(other.see(T0 + 10 * MIN, 'degraded').type, 'degraded');
});

test('new incidents: one digest, at most one an hour; a paused site keeps quiet', () => {
  assert.equal(decideDigest({ pending: 0, lastDigestAt: null, now: T0, paused: false }), 'none');
  assert.equal(decideDigest({ pending: 2, lastDigestAt: null, now: T0, paused: false }), 'send');
  assert.equal(decideDigest({ pending: 2, lastDigestAt: T0, now: T0 + 59 * MIN, paused: false }), 'wait');
  assert.equal(decideDigest({ pending: 2, lastDigestAt: T0, now: T0 + 60 * MIN, paused: false }), 'send');
  assert.equal(decideDigest({ pending: 2, lastDigestAt: null, now: T0, paused: true }), 'silence');
  assert.equal(decideDigest({ pending: 0, lastDigestAt: null, now: T0, paused: true }), 'none');
});

test('the digest lists each group with its kind in plain words, its count and its last time', () => {
  const groups = [
    { kind: 'server_error', summary: 'POST /api/checkout → 500', detail: 'TypeError @ checkout.js:212', count: 3, lastAt: T0 - 5 * MIN },
    { kind: 'email_failed', summary: 'Confirmarea rezervării nu a plecat', detail: '', count: 1, lastAt: T0 - 26 * HOUR },
    { kind: 'cache_miss', summary: 'Ceva nou', detail: '', count: 25, lastAt: T0 - MIN },
  ];
  const message = digestMessage({ name: 'Mamayah' }, groups, { now: T0, adminUrl: ADMIN });
  assert.equal(message.type, 'digest');
  assert.equal(message.subject, 'Mamayah: 3 erori noi');
  assert.equal(
    message.text,
    [
      'Mamayah: 3 erori noi.',
      '• Eroare de server: POST /api/checkout → 500 (TypeError @ checkout.js:212) — de 3 ori în ultimele 24 h, ultima la 11:55',
      '• E-mail netrimis: Confirmarea rezervării nu a plecat — o dată în ultimele 24 h, ultima la 6 dec., 10:00',
      '• Altă problemă (cache_miss): Ceva nou — de 25 de ori în ultimele 24 h, ultima la 11:59',
      `Detalii: ${ADMIN}`,
    ].join('\n')
  );
  assert.equal(digestMessage({ name: 'Mamayah' }, groups.slice(0, 1), { now: T0, adminUrl: ADMIN }).subject, 'Mamayah: o eroare nouă');

  const many = Array.from({ length: 14 }, (_, n) => ({ kind: 'other', summary: `Grup ${n}`, detail: '', count: 1, lastAt: T0 }));
  const long = digestMessage({ name: 'Mamayah' }, many, { now: T0, adminUrl: '' });
  assert.equal(long.text.split('\n').length, 12);
  assert.match(long.text, /… și încă 4\.$/);
});

test('durations and kinds read like Romanian', () => {
  assert.equal(formatDuration(20000), 'sub un minut');
  assert.equal(formatDuration(MIN), 'un minut');
  assert.equal(formatDuration(19 * MIN), '19 minute');
  assert.equal(formatDuration(20 * MIN), '20 de minute');
  assert.equal(formatDuration(HOUR), 'o oră');
  assert.equal(formatDuration(HOUR + MIN), 'o oră și un minut');
  assert.equal(formatDuration(2 * HOUR + 30 * MIN), '2 ore și 30 de minute');
  assert.equal(formatDuration(24 * HOUR), 'o zi');
  assert.equal(formatDuration(51 * HOUR), '2 zile și 3 ore');
  assert.equal(kindLabel('browser_error'), 'Eroare în browser');
  assert.equal(kindLabel('job_failed'), 'Sarcină programată eșuată');
  assert.equal(kindLabel('payment_unclear'), 'Plată cu rezultat neclar');
});

test('the e-mail is the same text, escaped, with a link to the admin page', () => {
  const message = stateMessage(
    { type: 'degraded', state: 'degraded', since: T0, badSince: T0 },
    { name: 'Tom & <Jerry>' },
    { state: 'degraded', error: null, failingChecks: [{ label: 'Baza de date', detail: '<script>alert(1)</script>' }] },
    { now: T0, adminUrl: ADMIN }
  );
  const html = toHtml(message);
  assert.ok(html.includes('Tom &amp; &lt;Jerry&gt; are probleme'));
  assert.ok(html.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));
  assert.ok(!html.includes('<script>'));
  assert.ok(html.includes(`<a href="${ADMIN}"`));

  const trial = testMessage({ adminUrl: ADMIN });
  assert.equal(trial.type, 'test');
  assert.match(trial.text, /mesaj de probă/);
});

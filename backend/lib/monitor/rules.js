/**
 * When the hub speaks. Pure functions: no clock, no database, no network —
 * the caller passes what was known, what was just seen and the time.
 *
 * The rules (monitoring-kit/CONTRACT.md, section 6), kept deliberately calm:
 *
 * - a change of state is announced: ok → degraded, anything → down, and back
 *   to ok ("și-a revenit", with how long it lasted);
 * - while a bad state lasts: one reminder after an hour, then one every six;
 * - new incidents go out as one digest per site, at most one an hour;
 * - a paused site is checked and shown, and announces nothing.
 *
 * Quiet on purpose:
 * - down → degraded is not a message of its own (the next reminder tells it);
 * - a site that is degraded at its very first check (usually: its key is not
 *   in place yet) is only mentioned if it is still degraded an hour later, and
 *   its recovery is announced only if the problem was.
 *
 * An event that no channel could deliver is not counted as said: the caller
 * keeps `nextIfUndelivered` and the same event comes out again at the next
 * check.
 */
const HOUR = 60 * 60 * 1000;
const FIRST_REMINDER_MS = HOUR;
const NEXT_REMINDER_MS = 6 * HOUR;
const DIGEST_EVERY_MS = HOUR;

const INITIAL = Object.freeze({
  state: 'unknown',
  since: null,
  badSince: null,
  announcedState: 'ok',
  lastAlertAt: null,
  reminderCount: 0,
});

function known(prev) {
  const merged = { ...INITIAL, ...(prev || {}) };
  if (!['ok', 'degraded', 'down'].includes(merged.announcedState)) merged.announcedState = 'ok';
  merged.reminderCount = Number.isInteger(merged.reminderCount) && merged.reminderCount > 0 ? merged.reminderCount : 0;
  return merged;
}

/**
 * @param prev      { state, since, badSince, announcedState, lastAlertAt, reminderCount } (times in ms)
 * @param observed  { state: 'ok' | 'degraded' | 'down' }
 * @param now       ms
 * @returns { next, nextIfUndelivered, event } — `event` is null or
 *          { type: 'down' | 'degraded' | 'reminder' | 'recovered', state, since, badSince, recoveredAt?, durationMs? }
 */
function decideState(prev, observed, now, options = {}) {
  const before = known(prev);
  const state = observed.state;
  const since = before.state !== state || before.since == null ? now : before.since;
  const silent = (next) => ({ next, nextIfUndelivered: next, event: null });

  if (state === 'ok') {
    const settled = { state, since, badSince: null, announcedState: 'ok', lastAlertAt: before.lastAlertAt, reminderCount: 0 };
    // Only say "și-a revenit" about trouble the developer was told about.
    const wasTold =
      before.announcedState !== 'ok' &&
      before.badSince != null &&
      before.lastAlertAt != null &&
      before.lastAlertAt >= before.badSince;
    if (options.paused || !wasTold) return silent(settled);
    // A recovery that could not be delivered keeps its own time, not the retry's.
    const recoveredAt = before.state === 'ok' && before.since != null ? before.since : now;
    return {
      next: { ...settled, lastAlertAt: now },
      nextIfUndelivered: { ...before, state, since },
      event: {
        type: 'recovered',
        state,
        previous: before.announcedState,
        since: before.badSince,
        badSince: before.badSince,
        recoveredAt,
        durationMs: Math.max(0, recoveredAt - before.badSince),
      },
    };
  }

  const badSince = before.badSince != null ? before.badSince : now;
  const unchanged = { ...before, state, since, badSince };
  if (options.paused) return silent(unchanged);

  let type = null;
  if (state === 'down' && before.announcedState !== 'down') {
    type = 'down';
  } else if (state === 'degraded' && before.announcedState === 'ok') {
    // First check ever: remember it quietly, so only the one-hour reminder speaks.
    if (before.state === 'unknown') return silent({ ...unchanged, announcedState: 'degraded', reminderCount: 0 });
    type = 'degraded';
  } else {
    const saidAt = before.lastAlertAt != null && before.lastAlertAt >= badSince ? before.lastAlertAt : badSince;
    const wait = before.reminderCount > 0 ? NEXT_REMINDER_MS : FIRST_REMINDER_MS;
    if (now - saidAt >= wait) type = 'reminder';
  }
  if (!type) return silent(unchanged);

  return {
    next: {
      ...unchanged,
      announcedState: state,
      lastAlertAt: now,
      reminderCount: type === 'reminder' ? before.reminderCount + 1 : 0,
    },
    nextIfUndelivered: unchanged,
    event: { type, state, since, badSince },
  };
}

/**
 * What to do with incident groups the hub has not announced yet.
 * 'send': put them in one digest now; 'wait': the last digest was less than
 * an hour ago, keep them; 'silence': mark them as told without a message
 * (paused site); 'none': nothing new.
 */
function decideDigest({ pending, lastDigestAt, now, paused }) {
  if (!pending) return 'none';
  if (paused) return 'silence';
  if (lastDigestAt != null && now - lastDigestAt < DIGEST_EVERY_MS) return 'wait';
  return 'send';
}

module.exports = { decideState, decideDigest, INITIAL, FIRST_REMINDER_MS, NEXT_REMINDER_MS, DIGEST_EVERY_MS };

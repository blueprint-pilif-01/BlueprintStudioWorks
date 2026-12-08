/**
 * Reads a site's protected summary (monitoring-kit/CONTRACT.md, section 2).
 *
 * The contract says the hub accepts extra fields and treats a missing field as
 * "unknown", not as the site's fault. So: a body that is not the agreed shape
 * at all is refused with a reason; inside a good body, an entry the hub cannot
 * use is skipped and counted, and everything kept is cut to the agreed sizes
 * before it reaches the database, an e-mail or the admin page.
 */
const CONTRACT = 1;
const MAX_CHECKS = 50;
const MAX_INCIDENTS = 50;
const KIND = /^[a-z][a-z0-9_]{0,31}$/;
// Site clocks are in milliseconds; anything before 2017 is not a clock.
const EARLIEST = 1500000000000;

function isObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function cleanText(value, max) {
  if (typeof value !== 'string') return '';
  return value.replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
}

function isTime(value) {
  return Number.isFinite(value) && value >= EARLIEST;
}

function refuse(reason) {
  return { ok: false, reason };
}

/**
 * @param {string} text the response body
 * @returns {{ ok: true, site: string, time: number|null, dropped: number|null,
 *   checks: {id: string, label: string, ok: boolean|null, detail: string}[],
 *   incidents: {kind: string, summary: string, detail: string, count: number, firstAt: number, lastAt: number}[],
 *   skipped: number } | { ok: false, reason: string }}
 */
function parseSummary(text) {
  let body;
  try {
    body = JSON.parse(text);
  } catch {
    return refuse('răspunsul nu este JSON');
  }
  if (!isObject(body)) return refuse('răspunsul nu este un obiect JSON');
  if (body.contract !== undefined && body.contract !== CONTRACT) {
    return refuse(`site-ul folosește altă versiune a contractului (${cleanText(String(body.contract), 12) || '?'}); hub-ul o știe pe ${CONTRACT}`);
  }
  if (body.checks !== undefined && !Array.isArray(body.checks)) return refuse('câmpul „checks” nu este o listă');
  if (body.incidents !== undefined && !Array.isArray(body.incidents)) return refuse('câmpul „incidents” nu este o listă');

  let skipped = 0;
  const checks = [];
  const seen = new Set();
  for (const item of body.checks || []) {
    const id = isObject(item) ? cleanText(item.id, 32) : '';
    if (!id || seen.has(id) || checks.length >= MAX_CHECKS) {
      skipped += 1;
      continue;
    }
    seen.add(id);
    checks.push({
      id,
      label: cleanText(item.label, 60) || id,
      // Not a boolean means "the site did not say": unknown, never a failure.
      ok: typeof item.ok === 'boolean' ? item.ok : null,
      detail: cleanText(item.detail, 200),
    });
  }

  const incidents = [];
  const groups = new Set();
  for (const item of body.incidents || []) {
    const kind = isObject(item) && typeof item.kind === 'string' ? item.kind : '';
    const summary = isObject(item) ? cleanText(item.summary, 200) : '';
    const group = `${kind}\n${summary}`;
    if (!KIND.test(kind) || !summary || !isTime(item.lastAt) || groups.has(group) || incidents.length >= MAX_INCIDENTS) {
      skipped += 1;
      continue;
    }
    groups.add(group);
    const lastAt = Math.round(item.lastAt);
    const firstAt = isTime(item.firstAt) && item.firstAt <= lastAt ? Math.round(item.firstAt) : lastAt;
    incidents.push({
      kind,
      summary,
      detail: cleanText(item.detail, 400),
      count: Number.isInteger(item.count) && item.count >= 1 ? Math.min(item.count, 1000000) : 1,
      firstAt,
      lastAt,
    });
  }

  return {
    ok: true,
    site: cleanText(body.site, 40),
    time: isTime(body.time) ? Math.round(body.time) : null,
    dropped: Number.isInteger(body.dropped) && body.dropped >= 0 ? body.dropped : null,
    checks,
    incidents,
    skipped,
  };
}

module.exports = { parseSummary, cleanText, CONTRACT };

/**
 * Everything the monitoring hub keeps in PostgreSQL. Every function takes the
 * pool (or a client) first, so the admin API, the poller and the tests share
 * the same queries. Times go in and out as milliseconds.
 *
 * The decrypted site key never passes through here: rows carry key_encrypted
 * only, and the lists the admin API returns do not carry even that.
 */
const INCIDENT_KEEP_DAYS = 90;
const ALERT_KEEP_DAYS = 90;

const ms = (value) => (value == null ? null : new Date(value).getTime());
const date = (value) => (value == null ? null : new Date(value));

function siteRow(row) {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    healthUrl: row.health_url,
    summaryUrl: row.summary_url || null,
    keyEncrypted: row.key_encrypted || null,
    paused: row.paused === true,
    createdAt: ms(row.created_at),
  };
}

function stateRow(row) {
  if (!row) return null;
  return {
    state: row.state,
    since: ms(row.since),
    badSince: ms(row.bad_since),
    lastCheckAt: ms(row.last_check_at),
    lastError: row.last_error || null,
    failingChecks: Array.isArray(row.failing_checks) ? row.failing_checks : [],
    checksCount: row.checks_count == null ? null : row.checks_count,
    announcedState: row.announced_state,
    lastAlertAt: ms(row.last_alert_at),
    reminderCount: row.reminder_count || 0,
    baselineAt: ms(row.baseline_at),
    baselineSiteTime: ms(row.baseline_site_time),
    lastDigestAt: ms(row.last_digest_at),
  };
}

function incidentRow(row) {
  return {
    id: Number(row.id),
    kind: row.kind,
    summary: row.summary,
    detail: row.detail || '',
    count: row.count,
    firstAt: ms(row.first_at),
    lastAt: ms(row.last_at),
    firstSeenAt: ms(row.first_seen_at),
    announced: row.announced_last_at != null && ms(row.announced_last_at) >= ms(row.last_at),
  };
}

// ---- sites -----------------------------------------------------------------

async function listSites(db) {
  const { rows } = await db.query('SELECT * FROM monitor_sites ORDER BY name, id');
  return rows.map(siteRow);
}

async function getSite(db, id) {
  const { rows } = await db.query('SELECT * FROM monitor_sites WHERE id = $1', [id]);
  return rows[0] ? siteRow(rows[0]) : null;
}

async function slugExists(db, slug) {
  const { rows } = await db.query('SELECT 1 FROM monitor_sites WHERE slug = $1', [slug]);
  return rows.length > 0;
}

async function createSite(db, { slug, name, healthUrl, summaryUrl, keyEncrypted }) {
  const { rows } = await db.query(
    `INSERT INTO monitor_sites (slug, name, health_url, summary_url, key_encrypted)
     VALUES ($1, $2, $3, $4, $5) RETURNING *`,
    [slug, name, healthUrl, summaryUrl || null, keyEncrypted || null]
  );
  await db.query('INSERT INTO monitor_state (site_id) VALUES ($1) ON CONFLICT (site_id) DO NOTHING', [rows[0].id]);
  return siteRow(rows[0]);
}

async function setPaused(db, id, paused) {
  const { rowCount } = await db.query('UPDATE monitor_sites SET paused = $2, updated_at = now() WHERE id = $1', [id, paused]);
  return rowCount > 0;
}

async function setSiteKey(db, id, keyEncrypted) {
  const { rowCount } = await db.query('UPDATE monitor_sites SET key_encrypted = $2, updated_at = now() WHERE id = $1', [
    id,
    keyEncrypted,
  ]);
  return rowCount > 0;
}

async function deleteSite(db, id) {
  const { rowCount } = await db.query('DELETE FROM monitor_sites WHERE id = $1', [id]);
  return rowCount > 0;
}

// ---- state -----------------------------------------------------------------

async function getState(db, siteId) {
  const { rows } = await db.query('SELECT * FROM monitor_state WHERE site_id = $1', [siteId]);
  return stateRow(rows[0]);
}

async function listStates(db) {
  const { rows } = await db.query('SELECT * FROM monitor_state');
  return new Map(rows.map((row) => [row.site_id, stateRow(row)]));
}

/** Writes the whole state row of a site (the poller is its only writer). */
async function saveState(db, siteId, state) {
  await db.query(
    `INSERT INTO monitor_state (
       site_id, state, since, bad_since, last_check_at, last_error, failing_checks, checks_count,
       announced_state, last_alert_at, reminder_count, baseline_at, baseline_site_time, last_digest_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8, $9, $10, $11, $12, $13, $14)
     ON CONFLICT (site_id) DO UPDATE SET
       state = EXCLUDED.state, since = EXCLUDED.since, bad_since = EXCLUDED.bad_since,
       last_check_at = EXCLUDED.last_check_at, last_error = EXCLUDED.last_error,
       failing_checks = EXCLUDED.failing_checks, checks_count = EXCLUDED.checks_count,
       announced_state = EXCLUDED.announced_state, last_alert_at = EXCLUDED.last_alert_at,
       reminder_count = EXCLUDED.reminder_count, baseline_at = EXCLUDED.baseline_at,
       baseline_site_time = EXCLUDED.baseline_site_time, last_digest_at = EXCLUDED.last_digest_at`,
    [
      siteId,
      state.state,
      date(state.since),
      date(state.badSince),
      date(state.lastCheckAt),
      state.lastError || null,
      JSON.stringify(state.failingChecks || []),
      state.checksCount == null ? null : state.checksCount,
      state.announcedState,
      date(state.lastAlertAt),
      state.reminderCount || 0,
      date(state.baselineAt),
      date(state.baselineSiteTime),
      date(state.lastDigestAt),
    ]
  );
}

// ---- incidents -------------------------------------------------------------

/**
 * Records the groups of one summary. `told(group)` says whether a group seen
 * for the first time counts as already announced (the baseline of a new site).
 * A group the hub already had keeps its own announced mark.
 */
async function recordIncidents(db, siteId, groups, { now, told }) {
  for (const group of groups) {
    await db.query(
      `INSERT INTO monitor_incidents (site_id, kind, summary, detail, count, first_at, last_at, first_seen_at, announced_last_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       ON CONFLICT (site_id, kind, summary) DO UPDATE SET
         detail = EXCLUDED.detail,
         count = EXCLUDED.count,
         first_at = LEAST(monitor_incidents.first_at, EXCLUDED.first_at),
         last_at = GREATEST(monitor_incidents.last_at, EXCLUDED.last_at)`,
      [
        siteId,
        group.kind,
        group.summary,
        group.detail || '',
        group.count,
        date(group.firstAt),
        date(group.lastAt),
        date(now),
        told(group) ? date(group.lastAt) : null,
      ]
    );
  }
}

/** Groups with something the developer has not been told yet, newest first. */
async function pendingIncidents(db, siteId) {
  const { rows } = await db.query(
    `SELECT * FROM monitor_incidents
      WHERE site_id = $1 AND (announced_last_at IS NULL OR announced_last_at < last_at)
      ORDER BY last_at DESC`,
    [siteId]
  );
  return rows.map(incidentRow);
}

async function markIncidentsAnnounced(db, siteId, ids) {
  if (!ids.length) return;
  await db.query('UPDATE monitor_incidents SET announced_last_at = last_at WHERE site_id = $1 AND id = ANY($2::bigint[])', [
    siteId,
    ids,
  ]);
}

async function recentIncidents(db, perSite = 8) {
  const { rows } = await db.query(
    `SELECT * FROM (
       SELECT *, row_number() OVER (PARTITION BY site_id ORDER BY last_at DESC) AS position
         FROM monitor_incidents
     ) ranked WHERE position <= $1 ORDER BY site_id, last_at DESC`,
    [perSite]
  );
  const bySite = new Map();
  for (const row of rows) {
    if (!bySite.has(row.site_id)) bySite.set(row.site_id, []);
    bySite.get(row.site_id).push(incidentRow(row));
  }
  return bySite;
}

// ---- alerts ----------------------------------------------------------------

async function logAlert(db, { siteId, siteName, type, subject, body, email, telegram, now }) {
  await db.query(
    `INSERT INTO monitor_alerts (site_id, site_name, type, subject, body, email_result, telegram_result, created_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
    [siteId || null, siteName || null, type, String(subject).slice(0, 200), body, email, telegram, date(now)]
  );
}

async function recentAlerts(db, limit = 12) {
  const { rows } = await db.query('SELECT * FROM monitor_alerts ORDER BY created_at DESC, id DESC LIMIT $1', [limit]);
  return rows.map((row) => ({
    id: Number(row.id),
    siteName: row.site_name || null,
    type: row.type,
    subject: row.subject,
    body: row.body,
    email: row.email_result,
    telegram: row.telegram_result,
    at: ms(row.created_at),
  }));
}

/** Keeps the history short: old incident groups and old log lines go. */
async function prune(db, now) {
  await db.query('DELETE FROM monitor_incidents WHERE last_at < $1', [date(now - INCIDENT_KEEP_DAYS * 86400000)]);
  await db.query('DELETE FROM monitor_alerts WHERE created_at < $1', [date(now - ALERT_KEEP_DAYS * 86400000)]);
}

// ---- settings --------------------------------------------------------------

async function getSetting(db, name) {
  const { rows } = await db.query('SELECT value FROM monitor_settings WHERE name = $1', [name]);
  return rows[0] ? rows[0].value : null;
}

async function setSetting(db, name, value) {
  await db.query(
    `INSERT INTO monitor_settings (name, value, updated_at) VALUES ($1, $2::jsonb, now())
     ON CONFLICT (name) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`,
    [name, JSON.stringify(value || {})]
  );
}

module.exports = {
  listSites,
  getSite,
  slugExists,
  createSite,
  setPaused,
  setSiteKey,
  deleteSite,
  getState,
  listStates,
  saveState,
  recordIncidents,
  pendingIncidents,
  markIncidentsAnnounced,
  recentIncidents,
  logAlert,
  recentAlerts,
  prune,
  getSetting,
  setSetting,
};

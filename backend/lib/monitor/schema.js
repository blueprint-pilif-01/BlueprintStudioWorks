/**
 * Tables of the monitoring hub. Additive and safe to run again: every
 * statement is "IF NOT EXISTS". Called from scripts/migrate-db.js; the tests
 * call it too, against their own local database.
 *
 * Times are TIMESTAMPTZ (the rest of the schema uses TIMESTAMP): the alert
 * rules do arithmetic on them, so they must not depend on a session time zone.
 */
const TABLES = [
  // Sites the hub asks. key_encrypted is AES-256-GCM (lib/monitor/crypto.js),
  // never the key itself; NULL for a site that only has a health address.
  `CREATE TABLE IF NOT EXISTS monitor_sites (
    id SERIAL PRIMARY KEY,
    slug VARCHAR(40) UNIQUE NOT NULL,
    name VARCHAR(80) NOT NULL,
    health_url TEXT NOT NULL,
    summary_url TEXT,
    key_encrypted TEXT,
    paused BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  // What the hub knows about each site right now, and what it already said.
  `CREATE TABLE IF NOT EXISTS monitor_state (
    site_id INTEGER PRIMARY KEY REFERENCES monitor_sites(id) ON DELETE CASCADE,
    state VARCHAR(10) NOT NULL DEFAULT 'unknown' CHECK (state IN ('ok', 'degraded', 'down', 'unknown')),
    since TIMESTAMPTZ,
    bad_since TIMESTAMPTZ,
    last_check_at TIMESTAMPTZ,
    last_error TEXT,
    failing_checks JSONB NOT NULL DEFAULT '[]'::jsonb,
    checks_count INTEGER,
    announced_state VARCHAR(10) NOT NULL DEFAULT 'ok' CHECK (announced_state IN ('ok', 'degraded', 'down')),
    last_alert_at TIMESTAMPTZ,
    reminder_count INTEGER NOT NULL DEFAULT 0,
    baseline_at TIMESTAMPTZ,
    baseline_site_time TIMESTAMPTZ,
    last_digest_at TIMESTAMPTZ
  )`,
  // Incident groups as the sites report them (kind + summary). first_at and
  // last_at are the site's clock; first_seen_at is the hub's. A group is
  // "announced" once announced_last_at has caught up with last_at.
  `CREATE TABLE IF NOT EXISTS monitor_incidents (
    id BIGSERIAL PRIMARY KEY,
    site_id INTEGER NOT NULL REFERENCES monitor_sites(id) ON DELETE CASCADE,
    kind VARCHAR(32) NOT NULL,
    summary VARCHAR(200) NOT NULL,
    detail TEXT NOT NULL DEFAULT '',
    count INTEGER NOT NULL DEFAULT 1,
    first_at TIMESTAMPTZ NOT NULL,
    last_at TIMESTAMPTZ NOT NULL,
    first_seen_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    announced_last_at TIMESTAMPTZ,
    UNIQUE (site_id, kind, summary)
  )`,
  // A short log of what was sent (or could not be sent).
  `CREATE TABLE IF NOT EXISTS monitor_alerts (
    id BIGSERIAL PRIMARY KEY,
    site_id INTEGER REFERENCES monitor_sites(id) ON DELETE SET NULL,
    site_name VARCHAR(80),
    type VARCHAR(20) NOT NULL,
    subject VARCHAR(200) NOT NULL,
    body TEXT NOT NULL,
    email_result VARCHAR(10) NOT NULL DEFAULT 'off',
    telegram_result VARCHAR(10) NOT NULL DEFAULT 'off',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  // Small named values: when the poller last ran, the linked Telegram chat.
  `CREATE TABLE IF NOT EXISTS monitor_settings (
    name VARCHAR(40) PRIMARY KEY,
    value JSONB NOT NULL DEFAULT '{}'::jsonb,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  'CREATE INDEX IF NOT EXISTS idx_monitor_incidents_site_last ON monitor_incidents(site_id, last_at DESC)',
  'CREATE INDEX IF NOT EXISTS idx_monitor_alerts_created ON monitor_alerts(created_at DESC)',
];

const TABLE_NAMES = ['monitor_sites', 'monitor_state', 'monitor_incidents', 'monitor_alerts', 'monitor_settings'];

/** @param {{ query: (sql: string) => Promise<unknown> }} client */
async function migrateMonitor(client) {
  for (const statement of TABLES) await client.query(statement);
}

/** True for the error PostgreSQL raises when the migration has not run yet. */
function isMissingTable(err) {
  return Boolean(err && err.code === '42P01');
}

module.exports = { migrateMonitor, isMissingTable, TABLE_NAMES };

// Local/CI operation. Use explicit libpq environment variables for the intended database.
const { spawnSync } = require('node:child_process');
const { Client } = require('pg');
const { TABLE_NAMES, migrateMonitor } = require('../lib/monitor/schema');

const indexes = ['idx_monitor_incidents_site_last', 'idx_monitor_alerts_created'];
const baseline = ['clients', 'client_sites', 'contract_templates'];

async function inventory(client) {
  const { rows } = await client.query(
    `SELECT c.relname, c.relkind FROM pg_catalog.pg_class c
     JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
     WHERE n.nspname = 'public' AND c.relname = ANY($1::text[])`,
    [[...baseline, ...TABLE_NAMES, ...indexes]]
  );
  const kinds = new Map(rows.map(row => [row.relname, row.relkind]));
  if (!baseline.every(name => kinds.get(name) === 'r')) throw Error('BLUEPRINT_SCHEMA_MISSING');
  if (TABLE_NAMES.some(name => kinds.has(name) && kinds.get(name) !== 'r') ||
      indexes.some(name => kinds.has(name) && kinds.get(name) !== 'i')) throw Error('UNEXPECTED_OBJECT_TYPE');
  return {
    tables: TABLE_NAMES.filter(name => kinds.has(name)).length,
    indexes: indexes.filter(name => kinds.has(name)).length
  };
}

async function migrate(mode, target, major) {
  const { PGHOST: host, PGPORT: port, PGDATABASE: database, PGUSER: user } = process.env;
  if (!host || !user || !database || !/^\d+$/.test(port || '') ||
      !['--check', '--apply'].includes(mode) || target !== `${host}:${port}/${database}` ||
      !/^\d+$/.test(major || '')) throw Error('EXPLICIT_TARGET_REQUIRED');
  const loopback = ['127.0.0.1', 'localhost', '::1'].includes(host);
  if (!loopback && process.env.PGSSLMODE !== 'verify-full') throw Error('VERIFIED_TLS_REQUIRED');
  const client = new Client({
    host, port: Number(port), database, user,
    ...(!loopback ? { ssl: { rejectUnauthorized: true } } : {}),
    application_name: 'blueprint_monitor_migration',
    connectionTimeoutMillis: 4000, statement_timeout: 6000, lock_timeout: 1500,
    idle_in_transaction_session_timeout: 8000
  });
  await client.connect();
  try {
    await client.query(mode === '--apply' ? 'BEGIN' : 'BEGIN READ ONLY');
    await client.query('SET LOCAL search_path = public, pg_catalog');
    const { rows: [info] } = await client.query(
      "SELECT current_database() AS database, current_setting('server_version_num')::int / 10000 AS major, current_schema() AS schema"
    );
    if (info.database !== database || info.major !== Number(major) || info.schema !== 'public') throw Error('DATABASE_TARGET_MISMATCH');
    if (mode === '--apply') {
      const { rows: [lock] } = await client.query('SELECT pg_try_advisory_xact_lock(1112560471, 2) AS acquired');
      if (!lock.acquired) throw Error('MIGRATION_LOCK_BUSY');
    }
    let state = await inventory(client);
    if (mode === '--apply' && !state.tables && !state.indexes) {
      await migrateMonitor(client);
      state = await inventory(client);
    }
    const complete = state.tables === TABLE_NAMES.length && state.indexes === indexes.length;
    if (!complete && (mode === '--apply' || state.tables || state.indexes)) throw Error('INCOMPLETE_SCHEMA');
    await client.query('COMMIT');
    console.log(`PostgreSQL ${info.major} | ${state.tables} tabele | ${state.indexes} indecși`);
  } finally {
    // Disconnecting aborts any uncommitted transaction and releases its locks.
    await client.end();
  }
}

const args = process.argv.slice(2);
if (args.length === 4 && args[3] === '--worker') {
  migrate(...args.slice(0, 3)).catch(error => {
    const code = error.code || error.message;
    console.error(/^[A-Z0-9_]{3,48}$/.test(code) ? code : 'MIGRATION_FAILED');
    process.exitCode = 1;
  });
} else if (args.length === 3) {
  const child = spawnSync(process.execPath, [__filename, ...args, '--worker'], {
    timeout: 25000, killSignal: 'SIGKILL', stdio: 'inherit'
  });
  if (child.error) console.error(child.error.code === 'ETIMEDOUT' ? 'MIGRATION_TIMEOUT_CHECK_STATE' : 'WORKER_FAILED');
  process.exitCode = child.status ?? 1;
} else {
  console.error('node scripts/migrate-monitor.cjs --check|--apply HOST:PORT/DATABASE POSTGRES_MAJOR');
  process.exitCode = 1;
}

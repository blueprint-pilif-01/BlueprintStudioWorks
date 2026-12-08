/**
 * A throw-away local database for the tests that need PostgreSQL.
 *
 * Safety first: the server must be on this machine (localhost / 127.0.0.1)
 * and the database name is always `blueprint_monitor_test_<suffix>` — never
 * the name in backend/.env. When there is no local PostgreSQL to use, the
 * tests that need one are skipped, not failed.
 *
 * The connection details (host, port, user, password) come from the
 * environment or, failing that, from backend/.env; they are never printed.
 */
const fs = require('node:fs');
const path = require('node:path');
const { Pool } = require('pg');

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1']);

function localSettings() {
  let file = {};
  try {
    file = require('dotenv').parse(fs.readFileSync(path.join(__dirname, '..', '..', '.env')));
  } catch {
    file = {};
  }
  const pick = (name, fallback) => process.env[`TEST_${name}`] || file[name] || fallback;
  return {
    host: pick('DB_HOST', 'localhost'),
    port: Number.parseInt(pick('DB_PORT', '5432'), 10),
    user: pick('DB_USER', 'postgres'),
    password: pick('DB_PASSWORD', 'postgres'),
  };
}

/**
 * Creates (if needed) and returns the test database `blueprint_monitor_test_<suffix>`.
 * @returns {Promise<{ skip: string } | { skip: null, name: string, settings: object, env: object }>}
 */
async function prepareTestDatabase(suffix) {
  if (!/^[a-z0-9_]{1,20}$/.test(suffix)) throw new Error('bad test database suffix');
  const settings = localSettings();
  if (!LOCAL_HOSTS.has(settings.host)) return { skip: 'the database host is not this machine; tests never use a remote database' };
  const name = `blueprint_monitor_test_${suffix}`;
  const admin = new Pool({ ...settings, database: 'postgres', max: 1, connectionTimeoutMillis: 3000 });
  try {
    const found = await admin.query('SELECT 1 FROM pg_database WHERE datname = $1', [name]);
    if (found.rows.length === 0) await admin.query(`CREATE DATABASE ${name}`);
  } catch (err) {
    return { skip: `no usable local PostgreSQL (${err.code || err.name})` };
  } finally {
    await admin.end().catch(() => {});
  }
  return {
    skip: null,
    name,
    settings: { ...settings, database: name },
    // For code that builds its own pool from the environment (config/database.js).
    env: {
      DB_HOST: settings.host,
      DB_PORT: String(settings.port),
      DB_USER: settings.user,
      DB_PASSWORD: settings.password,
      DB_NAME: name,
    },
  };
}

async function emptyMonitorTables(pool) {
  await pool.query('TRUNCATE monitor_alerts, monitor_incidents, monitor_state, monitor_sites, monitor_settings RESTART IDENTITY CASCADE');
}

module.exports = { prepareTestDatabase, emptyMonitorTables };

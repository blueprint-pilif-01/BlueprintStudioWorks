// One-time operation from the hosting account's Node.js application.
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { spawnSync } = require('node:child_process');
const { Client } = require('pg');
const dotenv = require('dotenv');

const app = path.resolve(__dirname, '..');
for (const name of ['.env', '.env.production']) {
  dotenv.config({ path: path.join(app, name), override: false });
}

function run(file, args, env, timeout, failure, stdio = 'pipe') {
  const result = spawnSync(file, args, {
    env, timeout, killSignal: 'SIGKILL', stdio, encoding: 'utf8',
    windowsHide: true, maxBuffer: 8 * 1024 * 1024
  });
  if (result.error || result.status !== 0) throw Error(failure);
  return result.stdout || '';
}

function pgTool(name, major) {
  const candidates = [
    `/usr/pgsql-${major}/bin/${name}`, `/usr/lib/postgresql/${major}/bin/${name}`, name
  ];
  for (const file of candidates) {
    const r = spawnSync(file, ['--version'], { timeout: 2500, encoding: 'utf8', windowsHide: true });
    if (r.status === 0 && Number(r.stdout.match(/PostgreSQL\)\s+(\d+)/)?.[1]) === major) return file;
  }
  throw Error('MATCHING_' + name.toUpperCase() + '_UNAVAILABLE');
}

async function setup(mode, target) {
  const { DB_HOST: host, DB_NAME: database, DB_USER: user, DB_PASSWORD: password } = process.env;
  const port = process.env.DB_PORT || '5432';
  if (!['--check', '--apply'].includes(mode) || !database || database !== target || !user ||
      !['localhost', '127.0.0.1', '::1'].includes(host) || !/^\d+$/.test(port)) throw Error('WRONG_APPLICATION_DATABASE');
  const client = new Client({ host, port: Number(port), database, user, password,
    connectionTimeoutMillis: 4000, statement_timeout: 4000, application_name: 'blueprint_monitor_setup' });
  let major;
  await client.connect();
  try {
    const { rows: [info] } = await client.query(
      "SELECT current_database() AS database, current_setting('server_version_num')::int / 10000 AS major"
    );
    if (info.database !== target) throw Error('WRONG_APPLICATION_DATABASE');
    major = info.major;
  } finally { await client.end(); }
  const env = { ...process.env, PGHOST: host, PGPORT: port, PGDATABASE: database, PGUSER: user,
    PGPASSWORD: password || '', PGCONNECT_TIMEOUT: '4' };
  const migration = path.join(__dirname, 'migrate-monitor.cjs');
  const args = [`${host}:${port}/${database}`, String(major), '--worker'];
  run(process.execPath, [migration, '--check', ...args], env, 25000, 'SCHEMA_CHECK_FAILED', 'inherit');
  console.log(`Node ${process.versions.node} | PostgreSQL ${major} | target verified`);
  const dump = pgTool('pg_dump', major);
  const restore = pgTool('pg_restore', major);
  if (mode === '--check') { console.log('Backup and restore tools verified'); return; }
  process.umask(0o077);
  const directory = path.join(app, 'private-backups');
  fs.mkdirSync(directory, { mode: 0o700, recursive: true });
  const archive = path.join(fs.mkdtempSync(path.join(directory, 'monitor-')), 'before.dump');
  run(dump, ['--no-password', '--format=custom', '--lock-wait-timeout=3s', '--file', archive],
    env, 60000, 'BACKUP_FAILED');
  const toc = run(restore, ['--list', archive], env, 10000, 'BACKUP_LIST_FAILED');
  if (!['clients', 'client_sites', 'contract_templates'].every(table =>
    new RegExp('TABLE DATA public ' + table + '(?:\\s|$)').test(toc))) throw Error('BACKUP_TABLE_DATA_MISSING');
  run(restore, ['--exit-on-error', '--file', os.devNull, archive], env, 40000, 'BACKUP_ARCHIVE_INVALID');
  console.log('Verified private database backup: ' + path.relative(app, archive));
  run(process.execPath, [migration, '--apply', ...args], env, 25000, 'MIGRATION_FAILED_CHECK_STATE', 'inherit');
}

setup(process.argv[2], process.argv[3]).catch(error => {
  const code = error.code || error.message;
  console.error(/^[A-Z0-9_]{3,48}$/.test(code) ? code : 'HOST_SETUP_FAILED');
  process.exitCode = 1;
});

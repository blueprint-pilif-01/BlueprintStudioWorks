// Preloaded by cron. Only cPanel overrides absent from the app's dotenv files are stored.
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { spawnSync } = require('node:child_process');
const dotenv = require('dotenv');

const root = path.resolve(__dirname, '..');
const settings = path.join(root, '.monitor-cron.json');
const keys = [
  'DB_HOST', 'DB_PORT', 'DB_NAME', 'DB_USER', 'DB_PASSWORD', 'FRONTEND_URL',
  'MONITOR_SECRET', 'MONITOR_ALERT_EMAIL', 'TELEGRAM_BOT_TOKEN', 'SMTP_HOST', 'SMTP_PORT',
  'SMTP_USER', 'SMTP_PASS', 'SMTP_FROM', 'SMTP_SECURE', 'SMTP_FAMILY', 'SMTP_SERVERNAME', 'SMTP_TLS_REJECT_UNAUTHORIZED'
];

function prepare() {
  const fileEnv = {};
  for (const name of ['.env.production', '.env']) {
    const file = path.join(root, name);
    if (fs.existsSync(file)) Object.assign(fileEnv, dotenv.parse(fs.readFileSync(file)));
  }
  const overrides = {};
  for (const key of keys) {
    if (process.env[key] !== undefined && process.env[key] !== fileEnv[key]) overrides[key] = process.env[key];
  }
  const effective = { ...fileEnv, ...overrides };
  if (effective.DB_NAME !== process.argv[2] || (effective.MONITOR_SECRET || '').length < 32)
    throw Error('CRON_CONFIG_MISMATCH');
  const node = path.join(os.homedir(), 'nodevenv', path.basename(root), process.versions.node.split('.')[0], 'bin/node');
  fs.accessSync(node, fs.constants.X_OK);
  fs.accessSync('/usr/bin/timeout', fs.constants.X_OK);
  const uid = process.getuid();
  let processes = 0, threads = 0;
  for (const pid of fs.readdirSync('/proc').filter(p => /^\d+$/.test(p))) {
    try {
      const status = fs.readFileSync('/proc/' + pid + '/status', 'utf8');
      if (Number(status.match(/^Uid:\s+(\d+)/m)?.[1]) === uid) {
        processes++;
        threads += Number(status.match(/^Threads:\s+(\d+)/m)?.[1] || 0);
      }
    } catch { /* A short-lived process may have exited. */ }
  }
  if (!processes || !threads) throw Error('PROCESS_ACCOUNTING_UNAVAILABLE');
  console.log(`Account in this check: ${processes} processes, ${threads} threads`);
  const temporary = settings + '.' + process.pid + '.tmp';
  fs.writeFileSync(temporary, JSON.stringify(overrides), { flag: 'wx', mode: 0o600 });
  fs.renameSync(temporary, settings);
  console.log('Private cron configuration ready; values withheld');
  const result = spawnSync('/usr/bin/timeout', ['-k', '3s', '115s', node, '--v8-pool-size=1',
    '-r', './scripts/monitor-cron-env.cjs', 'scripts/monitor-poll.js', '--verbose'], {
    cwd: root, env: { HOME: os.homedir(), PATH: '/usr/bin:/bin', NODE_ENV: 'production', UV_THREADPOOL_SIZE: '1' },
    stdio: 'inherit', timeout: 125000, killSignal: 'SIGKILL'
  });
  if (result.status !== 0) throw Error('CRON_REHEARSAL_FAILED');
}

if (require.main === module) {
  try { prepare(); } catch (error) {
    const code = error.code || error.message;
    console.error(/^[A-Z0-9_]{3,48}$/.test(code) ? code : 'CRON_SETUP_FAILED');
    process.exitCode = 1;
  }
} else {
  const overrides = JSON.parse(fs.readFileSync(settings, 'utf8'));
  for (const key of keys) if (overrides[key] !== undefined && process.env[key] === undefined) process.env[key] = overrides[key];
}

/**
 * One round of the monitoring hub, for cron (every five minutes).
 *
 *   node scripts/monitor-poll.js            quiet: prints only what it sent and what went wrong
 *   node scripts/monitor-poll.js --verbose  also prints a line about the round
 *
 * Finite: it asks every site once and ends. Rounds never overlap (a database
 * advisory lock; a second copy ends at once, quietly) and a round that is not
 * done after four minutes is stopped. No worker, no process manager.
 *
 * Exit codes: 0 done (or another round was already running), 1 something
 * inside the hub failed, 2 not every site was reached before the deadline,
 * 3 stopped by the four-minute limit.
 *
 * The cron line and everything else: docs/monitoring.md.
 */
// Same precedence as server.js: host env > backend/.env > backend/.env.production.
const path = require('path');
const envDir = path.join(__dirname, '..');
if (process.env.NODE_ENV === 'production') {
  require('dotenv').config({ path: path.join(envDir, '.env'), override: false });
  require('dotenv').config({ path: path.join(envDir, '.env.production'), override: false });
} else {
  require('dotenv').config({ path: path.join(envDir, '.env'), override: true });
}

const HARD_DEADLINE_MS = 4 * 60 * 1000;
const verbose = process.argv.includes('--verbose');

// The hard stop. Ending the process also closes the connection that holds the
// advisory lock, so the next round is free to start.
const hardStop = setTimeout(() => {
  console.error('[monitor] the round was not done after 4 minutes; stopped');
  process.exit(3);
}, HARD_DEADLINE_MS);
hardStop.unref();

async function main() {
  const { pool } = require('../config/database');
  const { runOnce } = require('../lib/monitor/poller');
  const { isMissingTable } = require('../lib/monitor/schema');
  let code = 0;
  try {
    const result = await runOnce({ pool, log: (line) => console.log(`${new Date().toISOString()} ${line}`) });
    if (!result.ran) {
      if (verbose) console.log('[monitor] another round is still running; nothing to do');
    } else {
      if (verbose) {
        console.log(`[monitor] ${result.checked} of ${result.sites} sites checked, ${result.errors} hub errors`);
      }
      if (result.errors > 0) code = 1;
      if (result.timedOut) {
        console.error(`[monitor] deadline reached: ${result.checked} of ${result.sites} sites checked`);
        code = 2;
      }
    }
  } catch (err) {
    code = 1;
    if (isMissingTable(err)) {
      console.error('[monitor] the monitoring tables are missing; run: npm run db:migrate');
    } else {
      // The code only: a connection error's text can carry the host and the user.
      console.error(`[monitor] round failed (${String((err && err.code) || (err && err.name) || 'error')})`);
    }
  }
  await pool.end().catch(() => {});
  process.exit(code);
}

main();

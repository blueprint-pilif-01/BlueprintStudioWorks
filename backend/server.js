// Precedence (highest first): cPanel/host env vars > backend/.env > backend/.env.production.
// In production we still read a deployed .env (real values), then fall back to
// .env.production for any non-secret defaults it didn't set. override:false means
// an already-set var (host env, or an earlier file) is never clobbered.
const path = require('path');
const envDir = __dirname;
if (process.env.NODE_ENV === 'production') {
  require('dotenv').config({ path: path.join(envDir, '.env'), override: false });
  require('dotenv').config({ path: path.join(envDir, '.env.production'), override: false });
} else {
  require('dotenv').config({
    path: path.join(envDir, '.env'),
    override: true,
  });
}
const fs = require('fs');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const { createCorsOptions, isPassengerRuntime } = require('./lib/cors-config');

const logFile = path.join(__dirname, 'startup.log');
function log(msg) {
  const line = `[${new Date().toISOString()}] ${msg}\n`;
  try { fs.appendFileSync(logFile, line); } catch (_) { /* ignore */ }
  console.log(msg);
}

process.on('uncaughtException', (err) => { log(`UNCAUGHT: ${err.stack || err}`); process.exit(1); });
process.on('unhandledRejection', (err) => { log(`UNHANDLED: ${err?.stack || err}`); });

log('Starting server...');
log(`Node ${process.version}, cwd: ${process.cwd()}, __dirname: ${__dirname}`);
log(`ENV: DB_HOST=${process.env.DB_HOST}, DB_NAME=${process.env.DB_NAME}, DB_USER=${process.env.DB_USER}, PORT=${process.env.PORT}`);

let initDatabaseAsync;
try {
  ({ initDatabaseAsync } = require('./config/database'));
  log('Database module loaded');
} catch (e) {
  log(`FATAL: Cannot load database module: ${e.message}`);
  process.exit(1);
}

let authRoutes, clientsRoutes, portalRoutes, packagesRoutes, contractsRoutes, publicRoutes, analyticsRoutes, adminAnalyticsRoutes, monitorRoutes;
try {
  authRoutes = require('./routes/auth');
  clientsRoutes = require('./routes/clients');
  portalRoutes = require('./routes/portal');
  packagesRoutes = require('./routes/packages');
  contractsRoutes = require('./routes/contracts');
  publicRoutes = require('./routes/public');
  analyticsRoutes = require('./routes/analytics');
  adminAnalyticsRoutes = require('./routes/admin-analytics');
  monitorRoutes = require('./routes/monitor');
  log('All route modules loaded');
} catch (e) {
  log(`FATAL: Cannot load routes: ${e.stack || e.message}`);
  process.exit(1);
}

const app = express();
const PORT = process.env.PORT || 3001;
let lastEmailVerify = { configured: false, ok: false, error: 'Email transport not checked yet' };

// Behind Apache/Passenger/cPanel — required for express-rate-limit + req.ip
if (process.env.TRUST_PROXY !== '0') {
  app.set('trust proxy', 1);
  log('Express trust proxy enabled');
}

// Security headers (HSTS, X-Content-Type-Options, etc.). CSP is intentionally
// off here — this process serves JSON/JS/PDF, not HTML pages, and the CSP for
// the user-facing app is enforced on the static frontend (.htaccess). The
// tracker.js and signed PDFs are loaded cross-origin, so CORP must allow that.
app.use(helmet({
  contentSecurityPolicy: false,
  crossOriginResourcePolicy: { policy: 'cross-origin' },
  crossOriginEmbedderPolicy: false,
}));

app.get('/tracker.js', (req, res) => {
  const trackerPath = [
    path.join(__dirname, 'public', 'tracker.js'),
    path.join(__dirname, '..', 'public', 'tracker.js'),
  ].find((candidate) => fs.existsSync(candidate));

  if (!trackerPath) {
    log('tracker.js missing from backend/public and ../public');
    return res.status(404).send('Tracker not found');
  }

  res.type('application/javascript; charset=utf-8');
  res.set('Cache-Control', 'public, max-age=300');
  res.sendFile(trackerPath);
});

app.use('/api/analytics', cors({
  origin: true,
  credentials: false,
  methods: ['POST', 'OPTIONS'],
  allowedHeaders: ['Content-Type'],
}), express.json({ limit: '64kb' }), analyticsRoutes);

const { options: corsOptions, allowedOrigins } = createCorsOptions(log);
log(`CORS allowed origins: ${allowedOrigins.join(', ')}`);

app.use(cors(corsOptions));
app.options('*', cors(corsOptions));
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));

app.use('/api/auth', authRoutes);
app.use('/api/clients', clientsRoutes);
// Read-side analytics for the admin dashboard. Distinct from the public
// `/api/analytics` ingest mount above, which is wide-open CORS by design —
// this one sits behind the normal origin allowlist and an admin JWT.
app.use('/api/admin/analytics', adminAnalyticsRoutes);
// Monitoring hub (page "Monitorizare"): the client sites' health and incidents.
// Admin JWT only. The five-minute round itself is scripts/monitor-poll.js (cron).
app.use('/api/admin/monitor', monitorRoutes);
app.use('/api/portal', portalRoutes);
app.use('/api/packages', packagesRoutes);
app.use('/api/contracts', contractsRoutes);
app.use('/api/public', publicRoutes);

const { verifyEmailTransport, isEmailConfigured, getEmailConfigStatus } = require('./lib/email');

// Public health check — booleans only. Do NOT leak SMTP/host error details
// (they can disclose infrastructure); the operator sees the real cause in logs.
app.get('/api/health', (req, res) => {
  res.json({
    ok: true,
    email: isEmailConfigured(),
    emailConfigured: getEmailConfigStatus().configured,
    emailVerified: lastEmailVerify.ok,
  });
});

app.get('/api/health/email', async (req, res) => {
  lastEmailVerify = await verifyEmailTransport();
  res.json({
    ok: true,
    emailConfigured: isEmailConfigured(),
    emailVerified: lastEmailVerify.ok,
  });
});

async function start() {
  try {
    log('Connecting to database...');
    await initDatabaseAsync();
    log('Database connected');

    lastEmailVerify = await verifyEmailTransport();
    if (lastEmailVerify.ok) {
      log(`[email] SMTP ready — sending as ${process.env.SMTP_USER}, admin inbox: ${process.env.ADMIN_EMAIL || process.env.SMTP_USER}`);
    } else {
      log(`[email] *** NOT WORKING *** ${lastEmailVerify.error}`);
      log('[email] Contact form + all notifications WILL FAIL until SMTP_HOST/SMTP_USER/SMTP_PASS are set correctly in backend/.env or the production environment');
    }
  } catch (err) {
    log(`FATAL start error: ${err.stack || err.message || err}`);
    if (!isPassengerRuntime()) {
      process.exit(1);
    }
    log('[passenger] Continuing to listen despite startup error — check /api/health');
  }

  const listenTarget = isPassengerRuntime() ? 'passenger' : PORT;
  app.listen(listenTarget, () => {
    log(`Blueprint API listening on ${listenTarget}${listenTarget === 'passenger' ? ' (Phusion Passenger)' : ''}`);
  });
}

module.exports = app;
start();

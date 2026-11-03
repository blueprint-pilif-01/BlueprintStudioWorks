const crypto = require('crypto');
const { getDatabase } = require('../config/database');

// The agency's own marketing site. It is tracked with the same tracker.js the
// client sites use, so the admin dashboard can read it through the exact same
// pipeline instead of a second, parallel implementation.
const OWN_SITE_SLUG = (process.env.OWN_SITE_SLUG || 'blueprintstudioworks').toLowerCase();

const EVENT_TYPES = new Set([
  'pageview',
  'cta_click',
  'form_submit',
  'engagement',
  'conversion',
  'scroll_depth',
  'form_start',
  'form_progress',
  'form_abandon',
  'outbound_click',
  'performance',
  'js_error',
  'consent',
]);
const PERIODS = { '7d': 7, '30d': 30, '90d': 90 };
let analyticsSchemaReady = false;
let analyticsSchemaPromise = null;

const ANALYTICS_SCHEMA_COLUMNS = [
  ['site_slug', 'VARCHAR(100)'],
  ['event_type', 'VARCHAR(40)'],
  ['page_path', 'TEXT'],
  ['page_url', 'TEXT'],
  ['page_host', 'VARCHAR(255)'],
  ['page_title', 'TEXT'],
  ['referrer', 'TEXT'],
  ['referrer_host', 'VARCHAR(255)'],
  ['language', 'VARCHAR(32)'],
  ['device_type', 'VARCHAR(20)'],
  ['browser', 'VARCHAR(50)'],
  ['os', 'VARCHAR(50)'],
  ['country_code', 'VARCHAR(2)'],
  ['bot_detected', 'BOOLEAN DEFAULT FALSE'],
  ['viewport_width', 'INTEGER'],
  ['viewport_height', 'INTEGER'],
  ['screen_width', 'INTEGER'],
  ['screen_height', 'INTEGER'],
  ['visitor_hash', 'VARCHAR(128)'],
  ['session_hash', 'VARCHAR(128)'],
  ['ip_hash', 'VARCHAR(128)'],
  ['event_data', "JSONB DEFAULT '{}'::jsonb"],
  ['created_at', 'TIMESTAMP DEFAULT CURRENT_TIMESTAMP'],
];

async function ensureAnalyticsSchema() {
  if (analyticsSchemaReady) return;
  if (analyticsSchemaPromise) return analyticsSchemaPromise;

  analyticsSchemaPromise = (async () => {
    const db = getDatabase();

    await db.query(`
      CREATE TABLE IF NOT EXISTS analytics_events (
        id SERIAL PRIMARY KEY,
        site_slug VARCHAR(100) NOT NULL,
        event_type VARCHAR(40) NOT NULL,
        page_path TEXT,
        page_url TEXT,
        page_host VARCHAR(255),
        page_title TEXT,
        referrer TEXT,
        referrer_host VARCHAR(255),
        language VARCHAR(32),
        device_type VARCHAR(20),
        browser VARCHAR(50),
        os VARCHAR(50),
        country_code VARCHAR(2),
        bot_detected BOOLEAN DEFAULT FALSE,
        viewport_width INTEGER,
        viewport_height INTEGER,
        screen_width INTEGER,
        screen_height INTEGER,
        visitor_hash VARCHAR(128),
        session_hash VARCHAR(128),
        ip_hash VARCHAR(128),
        event_data JSONB DEFAULT '{}'::jsonb,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);

    for (const [column, type] of ANALYTICS_SCHEMA_COLUMNS) {
      await db.query(`ALTER TABLE analytics_events ADD COLUMN IF NOT EXISTS ${column} ${type}`);
    }

    await db.query(`UPDATE analytics_events SET event_data = '{}'::jsonb WHERE event_data IS NULL`);
    await db.query(`UPDATE analytics_events SET created_at = CURRENT_TIMESTAMP WHERE created_at IS NULL`);
    await db.query(`CREATE INDEX IF NOT EXISTS idx_analytics_events_site_created ON analytics_events(site_slug, created_at DESC)`);
    await db.query(`CREATE INDEX IF NOT EXISTS idx_analytics_events_site_type_created ON analytics_events(site_slug, event_type, created_at DESC)`);
    await db.query(`CREATE INDEX IF NOT EXISTS idx_analytics_events_visitor ON analytics_events(site_slug, visitor_hash)`);

    analyticsSchemaReady = true;
  })().catch((err) => {
    analyticsSchemaPromise = null;
    throw err;
  });

  return analyticsSchemaPromise;
}

function cleanString(value, max = 500) {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  return trimmed.slice(0, max);
}

function cleanSlug(value) {
  const slug = cleanString(value, 100);
  if (!slug || !/^[a-z0-9][a-z0-9-]{1,100}$/i.test(slug)) return null;
  return slug.toLowerCase();
}

function parseInteger(value, min, max) {
  const n = Number.parseInt(value, 10);
  if (!Number.isFinite(n)) return null;
  return Math.min(Math.max(n, min), max);
}

function cleanNumber(value, min, max, decimals = 0) {
  const n = Number(value);
  if (!Number.isFinite(n)) return null;
  const bounded = Math.min(Math.max(n, min), max);
  const factor = 10 ** decimals;
  return Math.round(bounded * factor) / factor;
}

function getClientIp(req) {
  // req.ip already resolves the real client IP via Express `trust proxy`.
  // Reading X-Forwarded-For directly would trust a spoofable, attacker-set
  // header — this value only feeds a privacy hash, but keep it honest.
  return req.ip || req.socket?.remoteAddress || '';
}

function hashValue(value) {
  if (!value) return null;
  const salt = process.env.ANALYTICS_SALT || process.env.JWT_SECRET || 'blueprint-analytics';
  return crypto.createHash('sha256').update(`${salt}:${value}`).digest('hex');
}

function parseBrowser(userAgent) {
  if (!userAgent) return 'Unknown';
  if (/edg\//i.test(userAgent)) return 'Edge';
  if (/opr\//i.test(userAgent)) return 'Opera';
  if (/firefox\//i.test(userAgent)) return 'Firefox';
  if (/chrome|crios/i.test(userAgent)) return 'Chrome';
  if (/safari/i.test(userAgent)) return 'Safari';
  return 'Other';
}

function parseOs(userAgent) {
  if (!userAgent) return 'Unknown';
  if (/android/i.test(userAgent)) return 'Android';
  if (/iphone|ipad|ipod/i.test(userAgent)) return 'iOS';
  if (/windows/i.test(userAgent)) return 'Windows';
  if (/mac os|macintosh/i.test(userAgent)) return 'macOS';
  if (/linux/i.test(userAgent)) return 'Linux';
  return 'Other';
}

function parseDevice(userAgent, viewportWidth) {
  const width = Number(viewportWidth);
  if (/ipad|tablet/i.test(userAgent || '')) return 'tablet';
  if (/mobi|android|iphone|ipod/i.test(userAgent || '')) return 'mobile';
  if (Number.isFinite(width)) {
    if (width < 768) return 'mobile';
    if (width < 1100) return 'tablet';
  }
  return 'desktop';
}

function isLikelyBot(req, userAgent) {
  const ua = String(userAgent || '').toLowerCase();
  if (!ua) return true;

  if (/(bot|crawler|spider|crawl|slurp|bingpreview|facebookexternalhit|facebookcatalog|embedly|quora link preview|outbrain|pinterest|developers\.google\.com|google page speed|lighthouse|headlesschrome|phantomjs|python-requests|curl|wget|httpclient|axios|postman|scrapy|semrush|ahrefs|mj12bot|dotbot|petalbot|bytespider|yandex|baiduspider|duckduckbot|applebot)/i.test(ua)) {
    return true;
  }

  const purpose = String(req.get('purpose') || req.get('sec-purpose') || '').toLowerCase();
  if (purpose.includes('prefetch') || purpose.includes('preview')) return true;

  return false;
}

function getCountryCode(req) {
  const headers = [
    'cf-ipcountry',
    'x-vercel-ip-country',
    'cloudfront-viewer-country',
    'x-appengine-country',
    'x-country-code',
    'x-geo-country',
    'x-forwarded-country',
  ];

  for (const header of headers) {
    const value = cleanString(req.get(header), 8);
    if (!value) continue;
    const code = value.trim().toUpperCase();
    if (/^[A-Z]{2}$/.test(code) && code !== 'XX') return code;
  }

  return null;
}

function getHost(value) {
  const input = cleanString(value, 1000);
  if (!input) return null;
  try {
    return new URL(input).hostname.replace(/^www\./i, '').slice(0, 255);
  } catch {
    return null;
  }
}

function getPath(value) {
  const input = cleanString(value, 1000);
  if (!input) return '/';
  try {
    const url = new URL(input);
    return `${url.pathname || '/'}${url.search || ''}`.slice(0, 500);
  } catch {
    return input.startsWith('/') ? input.slice(0, 500) : '/';
  }
}

function normalizeEventData(type, data) {
  const source = data && typeof data === 'object' ? data : {};
  const result = {};

  if (type === 'pageview') {
    result.search_query = cleanString(source.search_query, 120);
    result.search_engine = cleanString(source.search_engine, 40);
    result.utm_term = cleanString(source.utm_term, 120);
    result.utm_source = cleanString(source.utm_source, 80);
    result.utm_medium = cleanString(source.utm_medium, 80);
    result.utm_campaign = cleanString(source.utm_campaign, 120);
    result.utm_content = cleanString(source.utm_content, 120);
  }

  if (type === 'cta_click') {
    result.target_type = cleanString(source.target_type, 40);
    result.label = cleanString(source.label, 120);
    result.destination_path = cleanString(source.destination_path, 300);
    result.destination_host = cleanString(source.destination_host, 255);
    if (source.is_contact === true || source.is_contact === 'true') result.is_contact = true;
    if (source.is_contact === false || source.is_contact === 'false') result.is_contact = false;
  }

  if (type === 'form_submit') {
    result.form_id = cleanString(source.form_id, 120);
    result.form_name = cleanString(source.form_name, 120);
    result.field_count = parseInteger(source.field_count, 0, 200);
    result.filled_fields = parseInteger(source.filled_fields, 0, 200);
  }

  if (type === 'engagement') {
    const seconds = Number(source.duration_seconds);
    result.duration_seconds = Number.isFinite(seconds) ? Math.min(Math.max(Math.round(seconds), 1), 3600) : null;
  }

  if (type === 'conversion') {
    result.goal = cleanString(source.goal, 80);
    result.label = cleanString(source.label, 120);
    result.value = cleanNumber(source.value, 0, 1000000, 2);
  }

  if (type === 'scroll_depth') {
    result.threshold = parseInteger(source.threshold, 1, 100);
    result.max_depth_percent = parseInteger(source.max_depth_percent, 1, 100);
    result.page_height = parseInteger(source.page_height, 0, 100000);
  }

  if (type === 'form_start' || type === 'form_progress' || type === 'form_abandon') {
    result.form_id = cleanString(source.form_id, 120);
    result.form_name = cleanString(source.form_name, 120);
    result.field_count = parseInteger(source.field_count, 0, 200);
    result.filled_fields = parseInteger(source.filled_fields, 0, 200);
    result.duration_seconds = cleanNumber(source.duration_seconds, 0, 3600, 0);
  }

  if (type === 'outbound_click') {
    result.destination_type = cleanString(source.destination_type, 40);
    result.destination_host = cleanString(source.destination_host, 255);
    result.destination_path = cleanString(source.destination_path, 300);
    result.label = cleanString(source.label, 120);
  }

  if (type === 'performance') {
    result.lcp_ms = cleanNumber(source.lcp_ms, 0, 120000, 0);
    result.cls = cleanNumber(source.cls, 0, 10, 4);
    result.inp_ms = cleanNumber(source.inp_ms, 0, 120000, 0);
    result.fcp_ms = cleanNumber(source.fcp_ms, 0, 120000, 0);
    result.ttfb_ms = cleanNumber(source.ttfb_ms, 0, 120000, 0);
    result.load_time_ms = cleanNumber(source.load_time_ms, 0, 120000, 0);
    result.dom_content_loaded_ms = cleanNumber(source.dom_content_loaded_ms, 0, 120000, 0);
  }

  if (type === 'js_error') {
    result.message = cleanString(source.message, 180);
    result.source = cleanString(source.source, 300);
    result.line = parseInteger(source.line, 0, 1000000);
    result.column = parseInteger(source.column, 0, 1000000);
    result.error_type = cleanString(source.error_type, 80);
  }

  if (type === 'consent') {
    result.state = cleanString(source.state, 40);
    result.mode = cleanString(source.mode, 40);
  }

  return result;
}

function periodToDays(period) {
  return PERIODS[period] || PERIODS['30d'];
}

async function getAllowedSiteSlugs(clientId, site) {
  const db = getDatabase();
  if (site) {
    const row = await db.prepare(
      `SELECT site_slug FROM client_sites WHERE client_id = $1 AND site_slug = $2`
    ).get(clientId, site);
    return row ? [site] : [];
  }

  const rows = await db.prepare(
    `SELECT site_slug FROM client_sites WHERE client_id = $1 ORDER BY id`
  ).all(clientId);
  return rows.map((row) => row.site_slug).filter(Boolean);
}

// Admins own every site in the system, so there is no ownership lookup here —
// the only gate is the `requireAdmin` middleware on the route. With no explicit
// `?site=`, the admin dashboard opens on the agency's own site.
function getAdminSiteSlugs(site) {
  return [site || OWN_SITE_SLUG];
}

function toNumber(value) {
  return Number(value || 0);
}

function mapSummary(row = {}) {
  return {
    pageViews: toNumber(row.page_views),
    visitors: toNumber(row.visitors),
    sessions: toNumber(row.sessions),
    newVisitors: toNumber(row.new_visitors),
    returningVisitors: toNumber(row.returning_visitors),
    conversions: toNumber(row.conversions),
    ctaClicks: toNumber(row.cta_clicks),
    formSubmits: toNumber(row.form_submits),
    jsErrors: toNumber(row.js_errors),
    avgEngagementSeconds: toNumber(row.avg_engagement_seconds),
    latestEvent: row.latest_event || null,
  };
}

function compareMetric(current, previous) {
  const change = current - previous;
  const percentChange = previous > 0 ? Math.round((change / previous) * 100) : (current > 0 ? null : 0);
  return { previous, change, percentChange };
}

function buildComparison(current, previous) {
  return {
    pageViews: compareMetric(current.pageViews, previous.pageViews),
    visitors: compareMetric(current.visitors, previous.visitors),
    sessions: compareMetric(current.sessions, previous.sessions),
    newVisitors: compareMetric(current.newVisitors, previous.newVisitors),
    returningVisitors: compareMetric(current.returningVisitors, previous.returningVisitors),
    conversions: compareMetric(current.conversions, previous.conversions),
    ctaClicks: compareMetric(current.ctaClicks, previous.ctaClicks),
    formSubmits: compareMetric(current.formSubmits, previous.formSubmits),
    jsErrors: compareMetric(current.jsErrors, previous.jsErrors),
    avgEngagementSeconds: compareMetric(current.avgEngagementSeconds, previous.avgEngagementSeconds),
  };
}

function buildAlerts(summary, previousSummary, extras = {}) {
  const alerts = [];
  const latestEvent = summary.latestEvent ? new Date(summary.latestEvent) : null;
  const hoursSinceLatest = latestEvent && Number.isFinite(latestEvent.getTime())
    ? (Date.now() - latestEvent.getTime()) / (1000 * 60 * 60)
    : null;

  if (!latestEvent || hoursSinceLatest > 24) {
    alerts.push({
      type: 'no_data_24h',
      severity: 'warning',
      title: 'Tracker fara date recente',
      detail: 'Site-ul nu a mai trimis date de peste 24h.',
    });
  }

  if (previousSummary.pageViews >= 10 && summary.pageViews <= previousSummary.pageViews * 0.6) {
    alerts.push({
      type: 'traffic_drop',
      severity: 'warning',
      title: 'Trafic in scadere',
      detail: `Traficul a scazut cu ${Math.round((1 - summary.pageViews / previousSummary.pageViews) * 100)}% fata de perioada precedenta.`,
    });
  }

  if (previousSummary.formSubmits > 0 && summary.formSubmits === 0 && summary.pageViews > 0) {
    alerts.push({
      type: 'forms_missing',
      severity: 'critical',
      title: 'Formulare fara trimiteri',
      detail: 'Au existat vizite, dar niciun formular trimis in perioada curenta.',
    });
  }

  if (summary.jsErrors > 0) {
    alerts.push({
      type: 'js_errors',
      severity: 'warning',
      title: 'Erori JavaScript detectate',
      detail: `${summary.jsErrors} erori raportate de browserele vizitatorilor.`,
    });
  }

  if (extras.avgLcpMs && extras.avgLcpMs > 4000) {
    alerts.push({
      type: 'slow_lcp',
      severity: 'warning',
      title: 'LCP lent',
      detail: `LCP mediu este ${Math.round(extras.avgLcpMs)}ms pe vizitatori reali.`,
    });
  }

  return alerts.slice(0, 6);
}

function emptyAnalyticsResponse(site, periodDays) {
  const summary = mapSummary();
  return {
    site,
    periodDays,
    hasData: false,
    summary,
    comparison: buildComparison(summary, summary),
    daily: [],
    topPages: [],
    referrers: [],
    searchKeywords: [],
    entryPages: [],
    exitPages: [],
    visitorPaths: [],
    countries: [],
    contactClicksByPage: [],
    goals: [],
    campaigns: [],
    scrollDepth: [],
    formFunnel: [],
    outboundClicks: [],
    performance: { samples: 0, avgLcpMs: 0, avgCls: 0, avgInpMs: 0, avgLoadTimeMs: 0, pages: [] },
    jsErrors: [],
    consent: [],
    botTraffic: { events: 0, pageViews: 0 },
    alerts: buildAlerts(summary, summary),
    devices: [],
  };
}

exports.ingestEvent = async (req, res) => {
  try {
    const siteSlug = cleanSlug(req.body?.site);
    if (!siteSlug) return res.status(400).json({ error: 'Invalid site' });

    const eventType = EVENT_TYPES.has(req.body?.type) ? req.body.type : 'pageview';
    const userAgent = cleanString(req.get('user-agent'), 500);
    const viewportWidth = parseInteger(req.body?.viewport_width, 0, 10000);
    const viewportHeight = parseInteger(req.body?.viewport_height, 0, 10000);
    const screenWidth = parseInteger(req.body?.screen_width, 0, 10000);
    const screenHeight = parseInteger(req.body?.screen_height, 0, 10000);
    const visitorHash = hashValue(cleanString(req.body?.visitor_id, 120));
    const sessionHash = hashValue(cleanString(req.body?.session_id, 120));
    const dailyIpHash = hashValue(`${getClientIp(req)}:${userAgent || ''}:${new Date().toISOString().slice(0, 10)}`);
    const eventData = normalizeEventData(eventType, req.body?.event_data);
    const botDetected = isLikelyBot(req, userAgent);

    const pageUrl = cleanString(req.body?.page_url, 1000);
    const referrer = cleanString(req.body?.referrer, 1000);

    const db = getDatabase();
    await ensureAnalyticsSchema();
    await db.query(
      `INSERT INTO analytics_events (
        site_slug, event_type, page_path, page_url, page_host, page_title,
        referrer, referrer_host, language, device_type, browser, os, country_code, bot_detected,
        viewport_width, viewport_height, screen_width, screen_height,
        visitor_hash, session_hash, ip_hash, event_data
      ) VALUES (
        $1, $2, $3, $4, $5, $6,
        $7, $8, $9, $10, $11, $12, $13, $14,
        $15, $16, $17, $18,
        $19, $20, $21, $22::jsonb
      )`,
      [
        siteSlug,
        eventType,
        getPath(req.body?.page_path || pageUrl),
        pageUrl,
        getHost(pageUrl),
        cleanString(req.body?.page_title, 200),
        referrer,
        getHost(referrer),
        cleanString(req.body?.language, 32),
        parseDevice(userAgent, viewportWidth),
        parseBrowser(userAgent),
        parseOs(userAgent),
        getCountryCode(req),
        botDetected,
        viewportWidth,
        viewportHeight,
        screenWidth,
        screenHeight,
        visitorHash,
        sessionHash,
        dailyIpHash,
        JSON.stringify(eventData),
      ]
    );

    res.status(204).end();
  } catch (err) {
    console.error('Analytics ingest error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
};

// Shared by the client portal (`/api/portal/analytics`) and the admin dashboard
// (`/api/admin/analytics`). Authorization lives entirely in the route middleware:
// the portal router forces `requireClient`, the admin router `requireAdmin`, so
// the role read here is already trusted and only decides which slugs to resolve.
exports.getAnalytics = async (req, res) => {
  try {
    const site = req.query.site ? cleanSlug(req.query.site) : null;
    const periodDays = periodToDays(req.query.period);
    const siteSlugs = req.user?.role === 'admin'
      ? getAdminSiteSlugs(site)
      : await getAllowedSiteSlugs(req.clientId, site);

    if (!siteSlugs.length) {
      return res.json(emptyAnalyticsResponse(site, periodDays));
    }

    const db = getDatabase();
    await ensureAnalyticsSchema();
    const baseWhere = `site_slug = ANY($1::text[]) AND created_at >= NOW() - ($2::int * INTERVAL '1 day')`;
    const where = `${baseWhere} AND COALESCE(bot_detected, false) = false`;
    const params = [siteSlugs, periodDays];
    const avgEngagementSql = `
      COALESCE(ROUND(AVG(
        CASE
          WHEN f.event_type = 'engagement'
            AND f.event_data IS NOT NULL
            AND f.event_data ? 'duration_seconds'
            AND (f.event_data->>'duration_seconds') ~ '^[0-9]+(\\.[0-9]+)?$'
          THEN (f.event_data->>'duration_seconds')::numeric
          ELSE NULL
        END
      )), 0)::int AS avg_engagement_seconds
    `;

    const [summaryResult, previousSummaryResult, dailyResult, topPagesResult, referrersResult, searchKeywordsResult, entryPagesResult, exitPagesResult, visitorPathsResult, countriesResult, contactClicksByPageResult, goalsResult, campaignsResult, scrollDepthResult, formFunnelResult, outboundClicksResult, performanceSummaryResult, performancePagesResult, jsErrorsResult, consentResult, botTrafficResult, devicesResult] = await Promise.all([
      db.query(
        `WITH filtered AS (
          SELECT *
          FROM analytics_events
          WHERE ${where}
        ),
        first_seen AS (
          SELECT visitor_hash, MIN(created_at) AS first_seen_at
          FROM analytics_events
          WHERE site_slug = ANY($1::text[])
            AND event_type = 'pageview'
            AND visitor_hash IS NOT NULL
            AND COALESCE(bot_detected, false) = false
          GROUP BY visitor_hash
        )
        SELECT
          COUNT(*) FILTER (WHERE f.event_type = 'pageview')::int AS page_views,
          COUNT(DISTINCT f.visitor_hash) FILTER (WHERE f.event_type = 'pageview' AND f.visitor_hash IS NOT NULL)::int AS visitors,
          COUNT(DISTINCT COALESCE(f.session_hash, 'event-' || f.id::text)) FILTER (WHERE f.event_type = 'pageview')::int AS sessions,
          COUNT(DISTINCT f.visitor_hash) FILTER (
            WHERE f.event_type = 'pageview'
              AND f.visitor_hash IS NOT NULL
              AND fs.first_seen_at >= NOW() - ($2::int * INTERVAL '1 day')
          )::int AS new_visitors,
          COUNT(DISTINCT f.visitor_hash) FILTER (
            WHERE f.event_type = 'pageview'
              AND f.visitor_hash IS NOT NULL
              AND fs.first_seen_at < NOW() - ($2::int * INTERVAL '1 day')
          )::int AS returning_visitors,
          COUNT(*) FILTER (
            WHERE f.event_type = 'conversion'
              OR f.event_type = 'form_submit'
              OR (
                f.event_type = 'pageview'
                AND LOWER(COALESCE(f.page_path, '')) LIKE '%contact%'
              )
              OR (
                f.event_type = 'cta_click'
                AND LOWER(COALESCE(f.event_data->>'target_type', '')) IN ('phone', 'email', 'whatsapp', 'contact')
              )
          )::int AS conversions,
          COUNT(*) FILTER (WHERE f.event_type = 'cta_click')::int AS cta_clicks,
          COUNT(*) FILTER (WHERE f.event_type = 'form_submit')::int AS form_submits,
          COUNT(*) FILTER (WHERE f.event_type = 'js_error')::int AS js_errors,
          ${avgEngagementSql},
          MAX(f.created_at) AS latest_event
        FROM filtered f
        LEFT JOIN first_seen fs ON fs.visitor_hash = f.visitor_hash`,
        params
      ),
      db.query(
        `WITH filtered AS (
          SELECT *
          FROM analytics_events
          WHERE site_slug = ANY($1::text[])
            AND created_at >= NOW() - ($2::int * 2 * INTERVAL '1 day')
            AND created_at < NOW() - ($2::int * INTERVAL '1 day')
            AND COALESCE(bot_detected, false) = false
        ),
        first_seen AS (
          SELECT visitor_hash, MIN(created_at) AS first_seen_at
          FROM analytics_events
          WHERE site_slug = ANY($1::text[])
            AND event_type = 'pageview'
            AND visitor_hash IS NOT NULL
            AND COALESCE(bot_detected, false) = false
          GROUP BY visitor_hash
        )
        SELECT
          COUNT(*) FILTER (WHERE f.event_type = 'pageview')::int AS page_views,
          COUNT(DISTINCT f.visitor_hash) FILTER (WHERE f.event_type = 'pageview' AND f.visitor_hash IS NOT NULL)::int AS visitors,
          COUNT(DISTINCT COALESCE(f.session_hash, 'event-' || f.id::text)) FILTER (WHERE f.event_type = 'pageview')::int AS sessions,
          COUNT(DISTINCT f.visitor_hash) FILTER (
            WHERE f.event_type = 'pageview'
              AND f.visitor_hash IS NOT NULL
              AND fs.first_seen_at >= NOW() - ($2::int * 2 * INTERVAL '1 day')
              AND fs.first_seen_at < NOW() - ($2::int * INTERVAL '1 day')
          )::int AS new_visitors,
          COUNT(DISTINCT f.visitor_hash) FILTER (
            WHERE f.event_type = 'pageview'
              AND f.visitor_hash IS NOT NULL
              AND fs.first_seen_at < NOW() - ($2::int * 2 * INTERVAL '1 day')
          )::int AS returning_visitors,
          COUNT(*) FILTER (
            WHERE f.event_type = 'conversion'
              OR f.event_type = 'form_submit'
              OR (
                f.event_type = 'pageview'
                AND LOWER(COALESCE(f.page_path, '')) LIKE '%contact%'
              )
              OR (
                f.event_type = 'cta_click'
                AND LOWER(COALESCE(f.event_data->>'target_type', '')) IN ('phone', 'email', 'whatsapp', 'contact')
              )
          )::int AS conversions,
          COUNT(*) FILTER (WHERE f.event_type = 'cta_click')::int AS cta_clicks,
          COUNT(*) FILTER (WHERE f.event_type = 'form_submit')::int AS form_submits,
          COUNT(*) FILTER (WHERE f.event_type = 'js_error')::int AS js_errors,
          ${avgEngagementSql},
          MAX(f.created_at) AS latest_event
        FROM filtered f
        LEFT JOIN first_seen fs ON fs.visitor_hash = f.visitor_hash`,
        params
      ),
      db.query(
        `SELECT
          TO_CHAR(DATE_TRUNC('day', created_at), 'YYYY-MM-DD') AS day,
          COUNT(*) FILTER (WHERE event_type = 'pageview')::int AS page_views,
          COUNT(DISTINCT visitor_hash) FILTER (WHERE event_type = 'pageview' AND visitor_hash IS NOT NULL)::int AS visitors
        FROM analytics_events
        WHERE ${where}
        GROUP BY DATE_TRUNC('day', created_at)
        ORDER BY DATE_TRUNC('day', created_at) ASC`,
        params
      ),
      db.query(
        `SELECT COALESCE(NULLIF(page_path, ''), '/') AS page, COUNT(*)::int AS views
        FROM analytics_events
        WHERE ${where} AND event_type = 'pageview'
        GROUP BY 1
        ORDER BY views DESC
        LIMIT 8`,
        params
      ),
      db.query(
        `SELECT COALESCE(NULLIF(referrer_host, ''), 'Direct') AS source, COUNT(*)::int AS views
        FROM analytics_events
        WHERE ${where} AND event_type = 'pageview'
        GROUP BY 1
        ORDER BY views DESC
        LIMIT 8`,
        params
      ),
      db.query(
        `SELECT
          COALESCE(
            NULLIF(TRIM(event_data->>'search_query'), ''),
            NULLIF(TRIM(event_data->>'utm_term'), '')
          ) AS keyword,
          COALESCE(NULLIF(TRIM(event_data->>'search_engine'), ''), 'Campaign / URL') AS source,
          COUNT(*)::int AS views
        FROM analytics_events
        WHERE ${where}
          AND event_type = 'pageview'
          AND event_data IS NOT NULL
          AND (
            COALESCE(TRIM(event_data->>'search_query'), '') <> ''
            OR COALESCE(TRIM(event_data->>'utm_term'), '') <> ''
          )
        GROUP BY 1, 2
        ORDER BY views DESC
        LIMIT 10`,
        params
      ),
      db.query(
        `WITH pageviews AS (
          SELECT
            COALESCE(session_hash, 'event-' || id::text) AS session_key,
            COALESCE(NULLIF(page_path, ''), '/') AS page,
            created_at,
            id
          FROM analytics_events
          WHERE ${where} AND event_type = 'pageview'
        ),
        session_entries AS (
          SELECT session_key, (ARRAY_AGG(page ORDER BY created_at ASC, id ASC))[1] AS page
          FROM pageviews
          GROUP BY session_key
        )
        SELECT page, COUNT(*)::int AS sessions
        FROM session_entries
        GROUP BY page
        ORDER BY sessions DESC
        LIMIT 8`,
        params
      ),
      db.query(
        `WITH pageviews AS (
          SELECT
            COALESCE(session_hash, 'event-' || id::text) AS session_key,
            COALESCE(NULLIF(page_path, ''), '/') AS page,
            created_at,
            id
          FROM analytics_events
          WHERE ${where} AND event_type = 'pageview'
        ),
        session_exits AS (
          SELECT session_key, (ARRAY_AGG(page ORDER BY created_at DESC, id DESC))[1] AS page
          FROM pageviews
          GROUP BY session_key
        )
        SELECT page, COUNT(*)::int AS sessions
        FROM session_exits
        GROUP BY page
        ORDER BY sessions DESC
        LIMIT 8`,
        params
      ),
      db.query(
        `WITH pageviews AS (
          SELECT
            COALESCE(session_hash, 'event-' || id::text) AS session_key,
            COALESCE(NULLIF(page_path, ''), '/') AS page,
            created_at,
            id
          FROM analytics_events
          WHERE ${where} AND event_type = 'pageview'
        ),
        session_paths AS (
          SELECT
            session_key,
            (ARRAY_AGG(page ORDER BY created_at ASC, id ASC))[1:8] AS pages,
            COUNT(*)::int AS page_views,
            MAX(created_at) AS latest_event
          FROM pageviews
          GROUP BY session_key
        )
        SELECT
          array_to_string(pages, ' -> ') AS path,
          pages,
          COUNT(*)::int AS sessions,
          SUM(page_views)::int AS page_views,
          MAX(latest_event) AS latest_event
        FROM session_paths
        WHERE COALESCE(array_length(pages, 1), 0) > 0
        GROUP BY path, pages
        ORDER BY sessions DESC, page_views DESC, latest_event DESC
        LIMIT 8`,
        params
      ),
      db.query(
        `SELECT
          COALESCE(NULLIF(country_code, ''), 'Unknown') AS country,
          COUNT(*)::int AS views,
          COUNT(DISTINCT visitor_hash) FILTER (WHERE visitor_hash IS NOT NULL)::int AS visitors
        FROM analytics_events
        WHERE ${where} AND event_type = 'pageview'
        GROUP BY 1
        ORDER BY visitors DESC, views DESC
        LIMIT 8`,
        params
      ),
      db.query(
        `SELECT COALESCE(NULLIF(page_path, ''), '/') AS page, COUNT(*)::int AS clicks
        FROM analytics_events
        WHERE ${where}
          AND event_type = 'cta_click'
          AND (
            event_data->>'is_contact' = 'true'
            OR LOWER(COALESCE(event_data->>'target_type', '')) = 'contact'
            OR LOWER(COALESCE(event_data->>'destination_path', '')) LIKE '%contact%'
            OR LOWER(COALESCE(event_data->>'label', '')) LIKE '%contact%'
            OR LOWER(COALESCE(event_data->>'label', '')) LIKE '%contacteaza%'
            OR LOWER(COALESCE(event_data->>'label', '')) LIKE '%contactează%'
          )
        GROUP BY 1
        ORDER BY clicks DESC
        LIMIT 8`,
        params
      ),
      db.query(
        `SELECT goal, COUNT(*)::int AS conversions
        FROM (
          SELECT
            CASE
              WHEN event_type = 'conversion' THEN NULLIF(TRIM(event_data->>'goal'), '')
              WHEN event_type = 'form_submit' THEN 'contact_form_submit'
              WHEN event_type = 'pageview' AND LOWER(COALESCE(page_path, '')) LIKE '%contact%' THEN 'contact_page_visit'
              WHEN event_type = 'cta_click' AND LOWER(COALESCE(event_data->>'target_type', '')) = 'whatsapp' THEN 'whatsapp_click'
              WHEN event_type = 'cta_click' AND LOWER(COALESCE(event_data->>'target_type', '')) = 'phone' THEN 'phone_click'
              WHEN event_type = 'cta_click' AND LOWER(COALESCE(event_data->>'target_type', '')) = 'email' THEN 'email_click'
              WHEN event_type = 'cta_click' AND LOWER(COALESCE(event_data->>'target_type', '')) = 'contact' THEN 'contact_click'
              WHEN event_type = 'cta_click'
                AND (
                  LOWER(COALESCE(event_data->>'label', '')) LIKE '%quote%'
                  OR LOWER(COALESCE(event_data->>'label', '')) LIKE '%oferta%'
                  OR LOWER(COALESCE(event_data->>'label', '')) LIKE '%ofertă%'
                  OR LOWER(COALESCE(event_data->>'label', '')) LIKE '%solicita%'
                  OR LOWER(COALESCE(event_data->>'label', '')) LIKE '%solicită%'
                )
              THEN 'quote_request'
              ELSE NULL
            END AS goal
          FROM analytics_events
          WHERE ${where}
            AND event_type IN ('conversion', 'form_submit', 'pageview', 'cta_click')
        ) goals
        WHERE goal IS NOT NULL
        GROUP BY goal
        ORDER BY conversions DESC
        LIMIT 10`,
        params
      ),
      db.query(
        `SELECT
          COALESCE(NULLIF(TRIM(event_data->>'utm_source'), ''), '(none)') AS source,
          COALESCE(NULLIF(TRIM(event_data->>'utm_medium'), ''), '(none)') AS medium,
          COALESCE(NULLIF(TRIM(event_data->>'utm_campaign'), ''), '(none)') AS campaign,
          COALESCE(NULLIF(TRIM(event_data->>'utm_content'), ''), '') AS content,
          COALESCE(NULLIF(TRIM(event_data->>'utm_term'), ''), '') AS term,
          COUNT(*)::int AS views,
          COUNT(DISTINCT visitor_hash) FILTER (WHERE visitor_hash IS NOT NULL)::int AS visitors,
          COUNT(DISTINCT COALESCE(session_hash, 'event-' || id::text))::int AS sessions
        FROM analytics_events
        WHERE ${where}
          AND event_type = 'pageview'
          AND (
            COALESCE(TRIM(event_data->>'utm_source'), '') <> ''
            OR COALESCE(TRIM(event_data->>'utm_medium'), '') <> ''
            OR COALESCE(TRIM(event_data->>'utm_campaign'), '') <> ''
            OR COALESCE(TRIM(event_data->>'utm_content'), '') <> ''
            OR COALESCE(TRIM(event_data->>'utm_term'), '') <> ''
          )
        GROUP BY 1, 2, 3, 4, 5
        ORDER BY visitors DESC, views DESC
        LIMIT 10`,
        params
      ),
      db.query(
        `SELECT
          COALESCE((event_data->>'threshold')::int, 0)::int AS threshold,
          COUNT(*)::int AS events,
          COUNT(DISTINCT COALESCE(session_hash, 'event-' || id::text))::int AS sessions
        FROM analytics_events
        WHERE ${where}
          AND event_type = 'scroll_depth'
          AND event_data ? 'threshold'
          AND (event_data->>'threshold') ~ '^[0-9]+$'
        GROUP BY 1
        ORDER BY threshold ASC`,
        params
      ),
      db.query(
        `WITH form_events AS (
          SELECT
            COALESCE(
              NULLIF(TRIM(event_data->>'form_id'), ''),
              NULLIF(TRIM(event_data->>'form_name'), ''),
              COALESCE(NULLIF(page_path, ''), '/')
            ) AS form,
            event_type,
            COALESCE(session_hash, 'event-' || id::text) AS session_key
          FROM analytics_events
          WHERE ${where}
            AND event_type IN ('form_start', 'form_progress', 'form_abandon', 'form_submit')
        )
        SELECT
          form,
          COUNT(DISTINCT session_key) FILTER (WHERE event_type = 'form_start')::int AS starts,
          COUNT(DISTINCT session_key) FILTER (WHERE event_type = 'form_progress')::int AS progress,
          COUNT(DISTINCT session_key) FILTER (WHERE event_type = 'form_abandon')::int AS abandons,
          COUNT(*) FILTER (WHERE event_type = 'form_submit')::int AS submits
        FROM form_events
        GROUP BY form
        ORDER BY starts DESC, submits DESC
        LIMIT 8`,
        params
      ),
      db.query(
        `SELECT
          destination_type,
          source,
          COUNT(*)::int AS clicks
        FROM (
          SELECT
            COALESCE(
              NULLIF(TRIM(event_data->>'destination_type'), ''),
              NULLIF(TRIM(event_data->>'target_type'), ''),
              'outbound'
            ) AS destination_type,
            COALESCE(
              NULLIF(TRIM(event_data->>'destination_host'), ''),
              NULLIF(TRIM(event_data->>'label'), ''),
              'External'
            ) AS source
          FROM analytics_events
          WHERE ${where}
            AND (
              event_type = 'outbound_click'
              OR (
                event_type = 'cta_click'
                AND LOWER(COALESCE(event_data->>'target_type', '')) IN ('phone', 'email', 'whatsapp')
              )
            )
        ) outbound
        GROUP BY destination_type, source
        ORDER BY clicks DESC
        LIMIT 10`,
        params
      ),
      db.query(
        `SELECT
          COUNT(*)::int AS samples,
          COALESCE(ROUND(AVG(CASE WHEN (event_data->>'lcp_ms') ~ '^[0-9]+(\\.[0-9]+)?$' THEN (event_data->>'lcp_ms')::numeric END)), 0)::int AS avg_lcp_ms,
          COALESCE(ROUND(AVG(CASE WHEN (event_data->>'cls') ~ '^[0-9]+(\\.[0-9]+)?$' THEN (event_data->>'cls')::numeric END), 4), 0)::float AS avg_cls,
          COALESCE(ROUND(AVG(CASE WHEN (event_data->>'inp_ms') ~ '^[0-9]+(\\.[0-9]+)?$' THEN (event_data->>'inp_ms')::numeric END)), 0)::int AS avg_inp_ms,
          COALESCE(ROUND(AVG(CASE WHEN (event_data->>'load_time_ms') ~ '^[0-9]+(\\.[0-9]+)?$' THEN (event_data->>'load_time_ms')::numeric END)), 0)::int AS avg_load_time_ms
        FROM analytics_events
        WHERE ${where} AND event_type = 'performance'`,
        params
      ),
      db.query(
        `SELECT
          COALESCE(NULLIF(page_path, ''), '/') AS page,
          COUNT(*)::int AS samples,
          COALESCE(ROUND(AVG(CASE WHEN (event_data->>'lcp_ms') ~ '^[0-9]+(\\.[0-9]+)?$' THEN (event_data->>'lcp_ms')::numeric END)), 0)::int AS avg_lcp_ms,
          COALESCE(ROUND(AVG(CASE WHEN (event_data->>'cls') ~ '^[0-9]+(\\.[0-9]+)?$' THEN (event_data->>'cls')::numeric END), 4), 0)::float AS avg_cls,
          COALESCE(ROUND(AVG(CASE WHEN (event_data->>'inp_ms') ~ '^[0-9]+(\\.[0-9]+)?$' THEN (event_data->>'inp_ms')::numeric END)), 0)::int AS avg_inp_ms,
          COALESCE(ROUND(AVG(CASE WHEN (event_data->>'load_time_ms') ~ '^[0-9]+(\\.[0-9]+)?$' THEN (event_data->>'load_time_ms')::numeric END)), 0)::int AS avg_load_time_ms
        FROM analytics_events
        WHERE ${where} AND event_type = 'performance'
        GROUP BY 1
        ORDER BY avg_lcp_ms DESC, avg_load_time_ms DESC
        LIMIT 8`,
        params
      ),
      db.query(
        `SELECT
          COALESCE(NULLIF(TRIM(event_data->>'message'), ''), 'Unknown error') AS message,
          COALESCE(NULLIF(TRIM(event_data->>'source'), ''), 'unknown') AS source,
          COUNT(*)::int AS count,
          MAX(created_at) AS latest_event
        FROM analytics_events
        WHERE ${where} AND event_type = 'js_error'
        GROUP BY 1, 2
        ORDER BY count DESC, latest_event DESC
        LIMIT 10`,
        params
      ),
      db.query(
        `SELECT
          COALESCE(NULLIF(TRIM(event_data->>'state'), ''), 'unknown') AS state,
          COUNT(*)::int AS count
        FROM analytics_events
        WHERE ${baseWhere} AND event_type = 'consent'
        GROUP BY 1
        ORDER BY count DESC`,
        params
      ),
      db.query(
        `SELECT
          COUNT(*) FILTER (WHERE COALESCE(bot_detected, false) = true)::int AS events,
          COUNT(*) FILTER (WHERE COALESCE(bot_detected, false) = true AND event_type = 'pageview')::int AS page_views
        FROM analytics_events
        WHERE ${baseWhere}`,
        params
      ),
      db.query(
        `SELECT COALESCE(NULLIF(device_type, ''), 'unknown') AS device, COUNT(*)::int AS views
        FROM analytics_events
        WHERE ${where} AND event_type = 'pageview'
        GROUP BY 1
        ORDER BY views DESC`,
        params
      ),
    ]);

    const summary = mapSummary(summaryResult.rows[0]);
    const previousSummary = mapSummary(previousSummaryResult.rows[0]);
    const performanceSummary = performanceSummaryResult.rows[0] || {};
    const performance = {
      samples: Number(performanceSummary.samples || 0),
      avgLcpMs: Number(performanceSummary.avg_lcp_ms || 0),
      avgCls: Number(performanceSummary.avg_cls || 0),
      avgInpMs: Number(performanceSummary.avg_inp_ms || 0),
      avgLoadTimeMs: Number(performanceSummary.avg_load_time_ms || 0),
      pages: performancePagesResult.rows.map((row) => ({
        page: row.page,
        samples: Number(row.samples || 0),
        avgLcpMs: Number(row.avg_lcp_ms || 0),
        avgCls: Number(row.avg_cls || 0),
        avgInpMs: Number(row.avg_inp_ms || 0),
        avgLoadTimeMs: Number(row.avg_load_time_ms || 0),
      })),
    };
    const botTraffic = botTrafficResult.rows[0] || {};

    res.json({
      site: site || siteSlugs[0] || null,
      sites: siteSlugs,
      periodDays,
      hasData: summary.pageViews > 0,
      summary,
      comparison: buildComparison(summary, previousSummary),
      daily: dailyResult.rows.map((row) => ({
        day: row.day,
        pageViews: Number(row.page_views || 0),
        visitors: Number(row.visitors || 0),
      })),
      topPages: topPagesResult.rows.map((row) => ({ page: row.page, views: Number(row.views || 0) })),
      referrers: referrersResult.rows.map((row) => ({ source: row.source, views: Number(row.views || 0) })),
      searchKeywords: searchKeywordsResult.rows.map((row) => ({
        keyword: row.keyword,
        source: row.source,
        views: Number(row.views || 0),
      })),
      entryPages: entryPagesResult.rows.map((row) => ({ page: row.page, sessions: Number(row.sessions || 0) })),
      exitPages: exitPagesResult.rows.map((row) => ({ page: row.page, sessions: Number(row.sessions || 0) })),
      visitorPaths: visitorPathsResult.rows.map((row) => ({
        path: row.path,
        pages: Array.isArray(row.pages) ? row.pages : [],
        sessions: Number(row.sessions || 0),
        pageViews: Number(row.page_views || 0),
        latestEvent: row.latest_event || null,
      })),
      countries: countriesResult.rows.map((row) => ({
        country: row.country,
        visitors: Number(row.visitors || 0),
        views: Number(row.views || 0),
      })),
      contactClicksByPage: contactClicksByPageResult.rows.map((row) => ({ page: row.page, clicks: Number(row.clicks || 0) })),
      goals: goalsResult.rows.map((row) => ({ goal: row.goal, conversions: Number(row.conversions || 0) })),
      campaigns: campaignsResult.rows.map((row) => ({
        source: row.source,
        medium: row.medium,
        campaign: row.campaign,
        content: row.content,
        term: row.term,
        views: Number(row.views || 0),
        visitors: Number(row.visitors || 0),
        sessions: Number(row.sessions || 0),
      })),
      scrollDepth: scrollDepthResult.rows.map((row) => ({
        threshold: Number(row.threshold || 0),
        events: Number(row.events || 0),
        sessions: Number(row.sessions || 0),
      })),
      formFunnel: formFunnelResult.rows.map((row) => ({
        form: row.form,
        starts: Number(row.starts || 0),
        progress: Number(row.progress || 0),
        abandons: Number(row.abandons || 0),
        submits: Number(row.submits || 0),
      })),
      outboundClicks: outboundClicksResult.rows.map((row) => ({
        destinationType: row.destination_type,
        source: row.source,
        clicks: Number(row.clicks || 0),
      })),
      performance,
      jsErrors: jsErrorsResult.rows.map((row) => ({
        message: row.message,
        source: row.source,
        count: Number(row.count || 0),
        latestEvent: row.latest_event || null,
      })),
      consent: consentResult.rows.map((row) => ({ state: row.state, count: Number(row.count || 0) })),
      botTraffic: {
        events: Number(botTraffic.events || 0),
        pageViews: Number(botTraffic.page_views || 0),
      },
      alerts: buildAlerts(summary, previousSummary, { avgLcpMs: performance.avgLcpMs }),
      devices: devicesResult.rows.map((row) => ({ device: row.device, views: Number(row.views || 0) })),
    });
  } catch (err) {
    console.error('Analytics error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
};

// Site picker for the admin dashboard: the agency's own site first, then every
// slug that has either been assigned to a client or already sent us events.
exports.getAdminAnalyticsSites = async (req, res) => {
  try {
    const db = getDatabase();
    await ensureAnalyticsSchema();

    const [assignedResult, seenResult] = await Promise.all([
      db.query(
        `SELECT DISTINCT ON (site_slug) site_slug, site_label
         FROM client_sites
         WHERE site_slug IS NOT NULL AND site_slug <> ''
         ORDER BY site_slug, id`
      ),
      db.query(
        `SELECT
          site_slug,
          COUNT(*) FILTER (WHERE event_type = 'pageview' AND COALESCE(bot_detected, false) = false)::int AS page_views,
          MAX(created_at) AS latest_event
        FROM analytics_events
        GROUP BY site_slug`
      ),
    ]);

    const labels = new Map(
      assignedResult.rows.map((row) => [row.site_slug, row.site_label || null])
    );
    const seen = new Map(seenResult.rows.map((row) => [row.site_slug, row]));
    const slugs = [
      OWN_SITE_SLUG,
      ...[...new Set([...labels.keys(), ...seen.keys()])].filter((slug) => slug !== OWN_SITE_SLUG).sort(),
    ];

    res.json({
      ownSiteSlug: OWN_SITE_SLUG,
      sites: slugs.map((slug) => ({
        slug,
        label: slug === OWN_SITE_SLUG ? 'Blueprint Studio Works' : labels.get(slug) || null,
        isOwnSite: slug === OWN_SITE_SLUG,
        assigned: labels.has(slug),
        pageViews: Number(seen.get(slug)?.page_views || 0),
        latestEvent: seen.get(slug)?.latest_event || null,
      })),
    });
  } catch (err) {
    console.error('Admin analytics sites error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
};

const crypto = require('crypto');
const { getDatabase } = require('../config/database');

const EVENT_TYPES = new Set(['pageview', 'cta_click', 'form_submit', 'engagement']);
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

function getClientIp(req) {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim();
  }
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

  if (type === 'cta_click') {
    result.target_type = cleanString(source.target_type, 40);
    result.label = cleanString(source.label, 120);
  }

  if (type === 'form_submit') {
    result.form_id = cleanString(source.form_id, 120);
    result.form_name = cleanString(source.form_name, 120);
  }

  if (type === 'engagement') {
    const seconds = Number(source.duration_seconds);
    result.duration_seconds = Number.isFinite(seconds) ? Math.min(Math.max(Math.round(seconds), 1), 3600) : null;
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

    const pageUrl = cleanString(req.body?.page_url, 1000);
    const referrer = cleanString(req.body?.referrer, 1000);

    const db = getDatabase();
    await ensureAnalyticsSchema();
    await db.query(
      `INSERT INTO analytics_events (
        site_slug, event_type, page_path, page_url, page_host, page_title,
        referrer, referrer_host, language, device_type, browser, os,
        viewport_width, viewport_height, screen_width, screen_height,
        visitor_hash, session_hash, ip_hash, event_data
      ) VALUES (
        $1, $2, $3, $4, $5, $6,
        $7, $8, $9, $10, $11, $12,
        $13, $14, $15, $16,
        $17, $18, $19, $20::jsonb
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

exports.getPortalAnalytics = async (req, res) => {
  try {
    const site = req.query.site ? cleanSlug(req.query.site) : null;
    const periodDays = periodToDays(req.query.period);
    const siteSlugs = await getAllowedSiteSlugs(req.clientId, site);

    if (!siteSlugs.length) {
      return res.json({
        site,
        periodDays,
        hasData: false,
        summary: { pageViews: 0, visitors: 0, sessions: 0, ctaClicks: 0, formSubmits: 0, avgEngagementSeconds: 0 },
        daily: [],
        topPages: [],
        referrers: [],
        devices: [],
      });
    }

    const db = getDatabase();
    await ensureAnalyticsSchema();
    const where = `site_slug = ANY($1::text[]) AND created_at >= NOW() - ($2::int * INTERVAL '1 day')`;
    const params = [siteSlugs, periodDays];
    const avgEngagementSql = `
      COALESCE(ROUND(AVG(
        CASE
          WHEN event_type = 'engagement'
            AND event_data IS NOT NULL
            AND event_data ? 'duration_seconds'
            AND (event_data->>'duration_seconds') ~ '^[0-9]+(\\.[0-9]+)?$'
          THEN (event_data->>'duration_seconds')::numeric
          ELSE NULL
        END
      )), 0)::int AS avg_engagement_seconds
    `;

    const [summaryResult, dailyResult, topPagesResult, referrersResult, devicesResult] = await Promise.all([
      db.query(
        `SELECT
          COUNT(*) FILTER (WHERE event_type = 'pageview')::int AS page_views,
          COUNT(DISTINCT visitor_hash) FILTER (WHERE event_type = 'pageview' AND visitor_hash IS NOT NULL)::int AS visitors,
          COUNT(DISTINCT session_hash) FILTER (WHERE event_type = 'pageview' AND session_hash IS NOT NULL)::int AS sessions,
          COUNT(*) FILTER (WHERE event_type = 'cta_click')::int AS cta_clicks,
          COUNT(*) FILTER (WHERE event_type = 'form_submit')::int AS form_submits,
          ${avgEngagementSql},
          MAX(created_at) AS latest_event
        FROM analytics_events
        WHERE ${where}`,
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
        `SELECT COALESCE(NULLIF(device_type, ''), 'unknown') AS device, COUNT(*)::int AS views
        FROM analytics_events
        WHERE ${where} AND event_type = 'pageview'
        GROUP BY 1
        ORDER BY views DESC`,
        params
      ),
    ]);

    const summary = summaryResult.rows[0] || {};
    res.json({
      site: site || null,
      sites: siteSlugs,
      periodDays,
      hasData: Number(summary.page_views || 0) > 0,
      summary: {
        pageViews: Number(summary.page_views || 0),
        visitors: Number(summary.visitors || 0),
        sessions: Number(summary.sessions || 0),
        ctaClicks: Number(summary.cta_clicks || 0),
        formSubmits: Number(summary.form_submits || 0),
        avgEngagementSeconds: Number(summary.avg_engagement_seconds || 0),
        latestEvent: summary.latest_event || null,
      },
      daily: dailyResult.rows.map((row) => ({
        day: row.day,
        pageViews: Number(row.page_views || 0),
        visitors: Number(row.visitors || 0),
      })),
      topPages: topPagesResult.rows.map((row) => ({ page: row.page, views: Number(row.views || 0) })),
      referrers: referrersResult.rows.map((row) => ({ source: row.source, views: Number(row.views || 0) })),
      devices: devicesResult.rows.map((row) => ({ device: row.device, views: Number(row.views || 0) })),
    });
  } catch (err) {
    console.error('Portal analytics error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
};

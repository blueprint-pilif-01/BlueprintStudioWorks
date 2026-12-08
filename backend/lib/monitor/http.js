/**
 * The only way the hub talks to a monitored site (and to Telegram).
 *
 * - `https://` only; plain `http://` is accepted for 127.0.0.1 / localhost,
 *   for local trials, and never when NODE_ENV is "production";
 * - redirects are never followed, so a site key cannot travel to another host
 *   (node's http client does not follow them; a 3xx is handed back as it is);
 * - the answer is cut off at 256 KB and the whole exchange at 10 seconds.
 */
const http = require('http');
const https = require('https');

const MAX_BYTES = 256 * 1024;
const TIMEOUT_MS = 10000;
const LOCAL_HOSTS = new Set(['127.0.0.1', 'localhost']);

class MonitorHttpError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'MonitorHttpError';
    this.code = code;
  }
}

function localAllowed(options) {
  if (options && typeof options.allowLocal === 'boolean') return options.allowLocal;
  return process.env.NODE_ENV !== 'production';
}

/** Returns the parsed URL, or throws a MonitorHttpError saying why not. */
function checkUrl(value, options) {
  let url;
  try {
    url = new URL(String(value || ''));
  } catch {
    throw new MonitorHttpError('URL_NOT_ALLOWED', 'adresa nu este validă');
  }
  if (url.username || url.password) {
    throw new MonitorHttpError('URL_NOT_ALLOWED', 'adresa nu are voie să conțină un utilizator sau o parolă');
  }
  if (!url.hostname) throw new MonitorHttpError('URL_NOT_ALLOWED', 'adresa nu este validă');
  if (url.protocol === 'https:') return url;
  if (url.protocol === 'http:' && LOCAL_HOSTS.has(url.hostname) && localAllowed(options)) return url;
  throw new MonitorHttpError('URL_NOT_ALLOWED', 'adresa trebuie să înceapă cu https://');
}

/**
 * One request. Resolves with { status, headers, text } for any HTTP answer,
 * 3xx included; rejects with a MonitorHttpError (or the socket's own error)
 * when there is no usable answer.
 */
function request(rawUrl, options = {}) {
  const { method = 'GET', headers = {}, body = null, timeoutMs = TIMEOUT_MS, maxBytes = MAX_BYTES, lookup = null } = options;
  return new Promise((resolve, reject) => {
    let url;
    try {
      url = checkUrl(rawUrl, options);
    } catch (err) {
      reject(err);
      return;
    }
    const payload = body == null ? null : Buffer.from(typeof body === 'string' ? body : JSON.stringify(body), 'utf8');
    let timer = null;
    let settled = false;
    const finish = (settle, value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      settle(value);
    };
    const req = (url.protocol === 'https:' ? https : http).request(
      url,
      {
        method,
        agent: false,
        // Optional name resolver (dns.lookup's shape): lets a caller refuse addresses at connect time.
        ...(lookup ? { lookup } : {}),
        headers: {
          Accept: 'application/json',
          'Accept-Encoding': 'identity',
          'User-Agent': 'BlueprintMonitor/1',
          ...(payload ? { 'Content-Type': 'application/json', 'Content-Length': payload.length } : {}),
          ...headers,
        },
      },
      (res) => {
        const tooLarge = () => {
          req.destroy();
          finish(reject, new MonitorHttpError('TOO_LARGE', 'a trimis un răspuns prea mare'));
        };
        if (Number(res.headers['content-length']) > maxBytes) return tooLarge();
        const chunks = [];
        let size = 0;
        res.on('data', (chunk) => {
          size += chunk.length;
          if (size > maxBytes) return tooLarge();
          chunks.push(chunk);
        });
        res.on('end', () => {
          finish(resolve, { status: res.statusCode, headers: res.headers, text: Buffer.concat(chunks).toString('utf8') });
        });
        res.on('error', (err) => finish(reject, err));
      }
    );
    timer = setTimeout(() => {
      req.destroy();
      finish(reject, new MonitorHttpError('TIMEOUT', `nu a răspuns în ${Math.round(timeoutMs / 1000)} secunde`));
    }, timeoutMs);
    req.on('error', (err) => finish(reject, err));
    if (payload) req.write(payload);
    req.end();
  });
}

const CERTIFICATE_CODES = new Set([
  'DEPTH_ZERO_SELF_SIGNED_CERT',
  'SELF_SIGNED_CERT_IN_CHAIN',
  'UNABLE_TO_VERIFY_LEAF_SIGNATURE',
  'UNABLE_TO_GET_ISSUER_CERT_LOCALLY',
  'ERR_TLS_CERT_ALTNAME_INVALID',
  'CERT_NOT_YET_VALID',
]);

/** Why a request failed, in plain Romanian. Never the address, never a header. */
function describeFailure(err) {
  const code = err && err.code ? String(err.code) : '';
  if (err instanceof MonitorHttpError) return err.message;
  if (code === 'ENOTFOUND' || code === 'EAI_AGAIN') return 'adresa nu a fost găsită (DNS)';
  if (code === 'ECONNREFUSED') return 'conexiunea a fost refuzată';
  if (code === 'ETIMEDOUT' || code === 'ESOCKETTIMEDOUT') return 'nu a răspuns la timp';
  if (code === 'ECONNRESET' || code === 'EPIPE') return 'conexiunea s-a întrerupt';
  if (code === 'CERT_HAS_EXPIRED') return 'certificatul de securitate a expirat';
  if (CERTIFICATE_CODES.has(code)) return 'certificatul de securitate nu este valid';
  return code ? `nu s-a putut face legătura (${code.slice(0, 40)})` : 'nu s-a putut face legătura';
}

module.exports = { request, checkUrl, describeFailure, MonitorHttpError, MAX_BYTES, TIMEOUT_MS };

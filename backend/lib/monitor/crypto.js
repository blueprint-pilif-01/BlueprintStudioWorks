/**
 * The per-site key. The hub has to present it to the site on every summary
 * request, so it cannot be stored as a hash: it is stored encrypted with
 * AES-256-GCM under a key derived from MONITOR_SECRET, and bound to the site's
 * slug so a stored value cannot be moved to another row.
 *
 * The plain key leaves this module in exactly two places: once to the admin
 * who created it, and in the Authorization header of a summary request.
 */
const crypto = require('crypto');

const MIN_SECRET_LENGTH = 32;
const VERSION = 'v1';
let cached = null;

function fail(code, message) {
  const err = new Error(message);
  err.code = code;
  return err;
}

function readSecret() {
  return String(process.env.MONITOR_SECRET || '').trim();
}

/** False until MONITOR_SECRET holds at least 32 characters. */
function isSecretReady() {
  return readSecret().length >= MIN_SECRET_LENGTH;
}

function encryptionKey() {
  const secret = readSecret();
  if (secret.length < MIN_SECRET_LENGTH) {
    throw fail('MONITOR_SECRET_MISSING', 'MONITOR_SECRET lipsește sau are mai puțin de 32 de caractere');
  }
  const mark = crypto.createHash('sha256').update(secret).digest('hex');
  if (!cached || cached.mark !== mark) {
    cached = { mark, key: crypto.scryptSync(secret, 'blueprint-monitor/site-key/v1', 32) };
  }
  return cached.key;
}

/** A new site key: 32 random bytes, base64url (43 characters). */
function generateSiteKey() {
  return crypto.randomBytes(32).toString('base64url');
}

function encryptSiteKey(plain, slug) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', encryptionKey(), iv);
  cipher.setAAD(Buffer.from(`site:${slug}`, 'utf8'));
  const data = Buffer.concat([cipher.update(String(plain), 'utf8'), cipher.final()]);
  return [VERSION, iv.toString('base64url'), cipher.getAuthTag().toString('base64url'), data.toString('base64url')].join('.');
}

function decryptSiteKey(stored, slug) {
  const key = encryptionKey();
  const [version, iv, tag, data] = String(stored || '').split('.');
  if (version !== VERSION || !iv || !tag || !data) {
    throw fail('MONITOR_KEY_UNREADABLE', 'cheia păstrată nu poate fi citită');
  }
  try {
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(iv, 'base64url'));
    decipher.setAAD(Buffer.from(`site:${slug}`, 'utf8'));
    decipher.setAuthTag(Buffer.from(tag, 'base64url'));
    return Buffer.concat([decipher.update(Buffer.from(data, 'base64url')), decipher.final()]).toString('utf8');
  } catch {
    // Wrong MONITOR_SECRET, another site's value, or a damaged one.
    throw fail('MONITOR_KEY_UNREADABLE', 'cheia păstrată nu poate fi citită');
  }
}

module.exports = { isSecretReady, generateSiteKey, encryptSiteKey, decryptSiteKey, MIN_SECRET_LENGTH };

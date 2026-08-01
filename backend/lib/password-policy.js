/**
 * Password policy: strength rules + breach check via the HaveIBeenPwned
 * "Pwned Passwords" range API (k-anonymity — only the first 5 chars of the
 * SHA-1 hash ever leave this server, never the password itself).
 *
 * Design choices:
 *  - Min length 10 (NIST 800-63B leans on length over arbitrary complexity).
 *  - Cap at 72 bytes because bcrypt silently ignores anything past that.
 *  - The breach check FAILS OPEN: if HIBP is unreachable we still enforce the
 *    offline rules but do not lock the user out over a third-party outage.
 */
const crypto = require('crypto');
const https = require('https');

const MIN_LENGTH = 10;
const MAX_BYTES = 72; // bcrypt only hashes the first 72 bytes

function basicStrengthError(password) {
  if (typeof password !== 'string' || !password) return 'Password is required';
  const length = [...password].length; // count code points, not UTF-16 units
  if (length < MIN_LENGTH) return `Password must be at least ${MIN_LENGTH} characters`;
  if (Buffer.byteLength(password, 'utf8') > MAX_BYTES) {
    return `Password is too long (max ${MAX_BYTES} bytes)`;
  }
  if (/^\s|\s$/.test(password)) return 'Password cannot start or end with a space';
  if (/^\d+$/.test(password)) return 'Password cannot be only numbers';
  if (/^(.)\1+$/.test(password)) return 'Password is too repetitive';
  return null;
}

function sha1Upper(value) {
  return crypto.createHash('sha1').update(value, 'utf8').digest('hex').toUpperCase();
}

function fetchHibpRange(prefix) {
  return new Promise((resolve, reject) => {
    const req = https.get(
      {
        host: 'api.pwnedpasswords.com',
        path: `/range/${prefix}`,
        headers: {
          // Padding hides the real result-set size from a network observer.
          'Add-Padding': 'true',
          'User-Agent': 'BlueprintStudioWorks-Security-Check',
        },
        timeout: 3000,
      },
      (res) => {
        if (res.statusCode !== 200) {
          res.resume();
          return reject(new Error(`HIBP responded ${res.statusCode}`));
        }
        let data = '';
        res.setEncoding('utf8');
        res.on('data', (chunk) => { data += chunk; });
        res.on('end', () => resolve(data));
      }
    );
    req.on('timeout', () => req.destroy(new Error('HIBP request timed out')));
    req.on('error', reject);
  });
}

/**
 * How many times this exact password appears in known breaches.
 * Returns 0 when not found. Throws if HIBP cannot be reached.
 */
async function pwnedCount(password) {
  const hash = sha1Upper(password);
  const prefix = hash.slice(0, 5);
  const suffix = hash.slice(5);
  const body = await fetchHibpRange(prefix);
  for (const line of body.split('\n')) {
    const [lineSuffix, count] = line.trim().split(':');
    if (lineSuffix === suffix) return parseInt(count, 10) || 0;
  }
  return 0;
}

/**
 * Validate a candidate password. Returns { ok: true } or { ok: false, error }.
 */
async function validatePassword(password) {
  const basic = basicStrengthError(password);
  if (basic) return { ok: false, error: basic };

  try {
    const count = await pwnedCount(password);
    if (count > 0) {
      return {
        ok: false,
        error: 'This password has appeared in a known data breach. Please choose a different one.',
      };
    }
  } catch (err) {
    // Fail open — availability over a hard dependency on a third party.
    console.warn('[password-policy] breach check skipped:', err.message);
  }

  return { ok: true };
}

module.exports = { validatePassword, pwnedCount, MIN_LENGTH, MAX_BYTES };

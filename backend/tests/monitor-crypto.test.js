const test = require('node:test');
const assert = require('node:assert/strict');

const SECRET = 'test-secret-test-secret-test-secret-0001';
process.env.MONITOR_SECRET = SECRET;
const { isSecretReady, generateSiteKey, encryptSiteKey, decryptSiteKey } = require('../lib/monitor/crypto');

test('a site key is 32 random bytes, base64url, long enough for the contract', () => {
  const key = generateSiteKey();
  assert.match(key, /^[A-Za-z0-9_-]{43}$/);
  assert.equal(Buffer.from(key, 'base64url').length, 32);
  assert.notEqual(key, generateSiteKey());
});

test('the key survives a round trip and is not readable in what is stored', () => {
  const key = generateSiteKey();
  const stored = encryptSiteKey(key, 'calul-alb');
  assert.match(stored, /^v1\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/);
  assert.ok(!stored.includes(key));
  assert.ok(!Buffer.from(stored.split('.')[3], 'base64url').toString('utf8').includes(key));
  assert.equal(decryptSiteKey(stored, 'calul-alb'), key);
});

test('the same key is stored differently every time', () => {
  const key = generateSiteKey();
  assert.notEqual(encryptSiteKey(key, 'demo'), encryptSiteKey(key, 'demo'));
});

test('a stored key cannot be moved to another site, altered, or read with another secret', () => {
  const key = generateSiteKey();
  const stored = encryptSiteKey(key, 'demo');
  assert.throws(() => decryptSiteKey(stored, 'alt-site'), { code: 'MONITOR_KEY_UNREADABLE' });

  const parts = stored.split('.');
  const data = Buffer.from(parts[3], 'base64url');
  data[0] ^= 1;
  assert.throws(() => decryptSiteKey([parts[0], parts[1], parts[2], data.toString('base64url')].join('.'), 'demo'), {
    code: 'MONITOR_KEY_UNREADABLE',
  });
  assert.throws(() => decryptSiteKey('not-a-stored-key', 'demo'), { code: 'MONITOR_KEY_UNREADABLE' });
  assert.throws(() => decryptSiteKey(null, 'demo'), { code: 'MONITOR_KEY_UNREADABLE' });

  process.env.MONITOR_SECRET = 'another-secret-another-secret-another-01';
  assert.throws(() => decryptSiteKey(stored, 'demo'), { code: 'MONITOR_KEY_UNREADABLE' });
  process.env.MONITOR_SECRET = SECRET;
  assert.equal(decryptSiteKey(stored, 'demo'), key);
});

test('without a MONITOR_SECRET of at least 32 characters nothing is encrypted', () => {
  for (const value of ['', 'too-short']) {
    process.env.MONITOR_SECRET = value;
    assert.equal(isSecretReady(), false);
    assert.throws(() => encryptSiteKey('k', 'demo'), { code: 'MONITOR_SECRET_MISSING' });
    assert.throws(() => decryptSiteKey('v1.a.b.c', 'demo'), { code: 'MONITOR_SECRET_MISSING' });
  }
  process.env.MONITOR_SECRET = SECRET;
  assert.equal(isSecretReady(), true);
});

const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const { getDatabase } = require('../config/database');
const { logActivity } = require('../lib/activity');
const { validatePassword } = require('../lib/password-policy');
const { sendEmailSafe } = require('../lib/email');
const templates = require('../lib/email-templates');

// Lazily ensure the password reset table exists, so the feature works even if
// the operator hasn't re-run `npm run db:migrate` after deploy.
let passwordResetSchemaReady = false;
async function ensurePasswordResetSchema(db) {
  if (passwordResetSchemaReady) return;
  await db.query(`
    CREATE TABLE IF NOT EXISTS password_resets (
      id SERIAL PRIMARY KEY,
      user_type VARCHAR(10) NOT NULL,
      user_id INTEGER NOT NULL,
      token_hash VARCHAR(64) UNIQUE NOT NULL,
      expires_at TIMESTAMP NOT NULL,
      used_at TIMESTAMP,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
  `);
  await db.query(`CREATE INDEX IF NOT EXISTS idx_password_resets_token ON password_resets(token_hash)`);
  passwordResetSchemaReady = true;
}

// Guard against username enumeration via response timing: always spend one
// bcrypt comparison, even when the account does not exist, so "no such user"
// and "wrong password" take the same amount of time.
const DUMMY_BCRYPT_HASH = bcrypt.hashSync('blueprint-timing-guard', 12);

/**
 * Admin login
 */
exports.adminLogin = async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password required' });
    }

    const db = getDatabase();
    const user = await db.prepare(
      `SELECT id, email, password_hash FROM users WHERE email = $1`
    ).get(email.toLowerCase().trim());

    if (!user) {
      await bcrypt.compare(password, DUMMY_BCRYPT_HASH);
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const valid = await bcrypt.compare(password, user.password_hash);
    if (!valid) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    await db.prepare(`UPDATE users SET last_login = NOW() WHERE id = $1`).run(user.id);

    const token = jwt.sign(
      { userId: user.id, role: 'admin' },
      process.env.JWT_SECRET,
      { expiresIn: process.env.JWT_EXPIRES_IN || '1d' }
    );

    res.json({
      token,
      user: { id: user.id, email: user.email, role: 'admin' },
    });
  } catch (err) {
    console.error('Admin login error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
};

/**
 * Client login
 */
exports.clientLogin = async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password required' });
    }

    const db = getDatabase();
    const client = await db.prepare(
      `SELECT id, email, name, password_hash FROM clients WHERE email = $1`
    ).get(email.toLowerCase().trim());

    if (!client) {
      await bcrypt.compare(password, DUMMY_BCRYPT_HASH);
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const valid = await bcrypt.compare(password, client.password_hash);
    if (!valid) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    await db.prepare(`UPDATE clients SET last_login = NOW() WHERE id = $1`).run(client.id);

    const token = jwt.sign(
      { clientId: client.id, role: 'client' },
      process.env.JWT_SECRET,
      { expiresIn: process.env.JWT_EXPIRES_IN || '1d' }
    );

    res.json({
      token,
      user: { id: client.id, email: client.email, name: client.name, role: 'client' },
    });
  } catch (err) {
    console.error('Client login error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
};

/**
 * Accept invite - client sets password
 */
exports.acceptInvite = async (req, res) => {
  try {
    const { token, password, name } = req.body;
    if (!token || !password) {
      return res.status(400).json({ error: 'Token and password required' });
    }

    const db = getDatabase();
    const invite = await db.prepare(
      `SELECT id, email, used_at, expires_at FROM client_invites WHERE token = $1`
    ).get(token);

    if (!invite) return res.status(404).json({ error: 'Invalid or expired invite' });
    if (invite.used_at) return res.status(400).json({ error: 'Invite already used' });
    if (invite.expires_at && new Date(invite.expires_at) < new Date()) {
      return res.status(400).json({ error: 'Invite has expired' });
    }

    const policy = await validatePassword(password);
    if (!policy.ok) return res.status(400).json({ error: policy.error });

    // Cap the client-supplied name. It is escaped at render time, but keeping it
    // bounded avoids abuse and oversized rows.
    const safeName = (typeof name === 'string' ? name.trim().slice(0, 120) : '') || invite.email;

    const hash = await bcrypt.hash(password, 12);
    await db.prepare(
      `INSERT INTO clients (email, password_hash, name, invite_id)
       VALUES ($1, $2, $3, $4)`
    ).run(invite.email, hash, safeName, invite.id);

    await db.prepare(`UPDATE client_invites SET used_at = NOW() WHERE id = $1`).run(invite.id);

    const client = await db.prepare(
      `SELECT id, email, name FROM clients WHERE email = $1`
    ).get(invite.email);

    await logActivity('client_invite_accepted', client.id, null, `Client ${client.email} joined via invite`, {});

    const jwtToken = jwt.sign(
      { clientId: client.id, role: 'client' },
      process.env.JWT_SECRET,
      { expiresIn: process.env.JWT_EXPIRES_IN || '1d' }
    );

    res.status(201).json({
      token: jwtToken,
      user: { id: client.id, email: client.email, name: client.name, role: 'client' },
    });
  } catch (err) {
    console.error('Accept invite error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
};

/**
 * Get current user (admin or client)
 */
exports.me = (req, res) => {
  res.json({ user: req.user });
};

/**
 * Change password - authenticated (admin or client).
 * Requires the current password and a new one that passes the policy.
 */
exports.changePassword = async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;
    if (!currentPassword || !newPassword) {
      return res.status(400).json({ error: 'Current and new password are required' });
    }
    if (currentPassword === newPassword) {
      return res.status(400).json({ error: 'New password must be different from the current one' });
    }

    const db = getDatabase();
    const isClient = req.user.role === 'client';
    const table = isClient ? 'clients' : 'users';
    const id = isClient ? req.clientId : req.userId;

    const row = await db.prepare(`SELECT password_hash FROM ${table} WHERE id = $1`).get(id);
    if (!row) return res.status(404).json({ error: 'Account not found' });

    const valid = await bcrypt.compare(currentPassword, row.password_hash);
    if (!valid) return res.status(401).json({ error: 'Current password is incorrect' });

    const policy = await validatePassword(newPassword);
    if (!policy.ok) return res.status(400).json({ error: policy.error });

    const hash = await bcrypt.hash(newPassword, 12);
    await db.prepare(`UPDATE ${table} SET password_hash = $1 WHERE id = $2`).run(hash, id);

    await logActivity(
      'password_changed',
      isClient ? id : null,
      isClient ? null : id,
      'Password changed from account settings',
      {}
    );

    if (req.user.email) {
      const html = templates.passwordChanged({ name: req.user.name || req.user.email });
      await sendEmailSafe(req.user.email, 'Your Blueprint password was changed', html);
    }

    res.json({ ok: true });
  } catch (err) {
    console.error('Change password error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
};

/**
 * Forgot password - issues a one-time reset link by email.
 * Always responds 200 with the same body so it can't be used to enumerate
 * which email addresses have accounts.
 */
exports.forgotPassword = async (req, res) => {
  const respondOk = () => res.json({ ok: true });
  try {
    const email = String(req.body?.email || '').toLowerCase().trim();
    if (!email) return respondOk();

    const db = getDatabase();
    await ensurePasswordResetSchema(db);

    // Admins first, then clients.
    let account = await db.prepare(`SELECT id, email FROM users WHERE email = $1`).get(email);
    let userType = 'admin';
    let displayName = account?.email;
    if (!account) {
      account = await db.prepare(`SELECT id, email, name FROM clients WHERE email = $1`).get(email);
      userType = 'client';
      displayName = account?.name || account?.email;
    }
    if (!account) return respondOk();

    const token = crypto.randomBytes(32).toString('hex');
    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
    const expiresAt = new Date(Date.now() + 60 * 60 * 1000); // 1 hour

    // Invalidate any earlier pending reset for this account.
    await db.prepare(
      `UPDATE password_resets SET used_at = NOW() WHERE user_type = $1 AND user_id = $2 AND used_at IS NULL`
    ).run(userType, account.id);

    await db.prepare(
      `INSERT INTO password_resets (user_type, user_id, token_hash, expires_at) VALUES ($1, $2, $3, $4)`
    ).run(userType, account.id, tokenHash, expiresAt);

    const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:5173';
    const resetUrl = `${frontendUrl}/reset-password?token=${token}`;
    const html = templates.passwordReset({ resetUrl, name: displayName });
    await sendEmailSafe(account.email, 'Reset your Blueprint password', html);

    return respondOk();
  } catch (err) {
    console.error('Forgot password error:', err);
    // Never leak internal state — respond the same way regardless.
    return respondOk();
  }
};

/**
 * Reset password - consumes a one-time token and sets a new password.
 */
exports.resetPassword = async (req, res) => {
  try {
    const { token, password } = req.body;
    if (!token || !password) return res.status(400).json({ error: 'Token and password are required' });

    const db = getDatabase();
    await ensurePasswordResetSchema(db);

    const tokenHash = crypto.createHash('sha256').update(String(token)).digest('hex');
    const reset = await db.prepare(
      `SELECT id, user_type, user_id, used_at, expires_at FROM password_resets WHERE token_hash = $1`
    ).get(tokenHash);

    if (!reset || reset.used_at || new Date(reset.expires_at) < new Date()) {
      return res.status(400).json({ error: 'This reset link is invalid or has expired' });
    }

    const policy = await validatePassword(password);
    if (!policy.ok) return res.status(400).json({ error: policy.error });

    const isClient = reset.user_type === 'client';
    const table = isClient ? 'clients' : 'users';
    const hash = await bcrypt.hash(password, 12);

    await db.prepare(`UPDATE ${table} SET password_hash = $1 WHERE id = $2`).run(hash, reset.user_id);
    // Burn this token and any other pending ones for the account.
    await db.prepare(`UPDATE password_resets SET used_at = NOW() WHERE id = $1`).run(reset.id);
    await db.prepare(
      `UPDATE password_resets SET used_at = NOW() WHERE user_type = $1 AND user_id = $2 AND used_at IS NULL`
    ).run(reset.user_type, reset.user_id);

    let account;
    if (isClient) {
      account = await db.prepare(`SELECT email, name FROM clients WHERE id = $1`).get(reset.user_id);
    } else {
      account = await db.prepare(`SELECT email FROM users WHERE id = $1`).get(reset.user_id);
    }
    if (account?.email) {
      const html = templates.passwordChanged({ name: account.name || account.email });
      await sendEmailSafe(account.email, 'Your Blueprint password was changed', html);
    }

    await logActivity(
      'password_reset',
      isClient ? reset.user_id : null,
      isClient ? null : reset.user_id,
      'Password reset via email link',
      {}
    );

    res.json({ ok: true });
  } catch (err) {
    console.error('Reset password error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
};

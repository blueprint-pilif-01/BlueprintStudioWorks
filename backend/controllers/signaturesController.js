const { getDatabase } = require('../config/database');

const MAX_SIGNATURE_BYTES = 512 * 1024;

function parseSignatureData(dataUrl) {
  if (!dataUrl || typeof dataUrl !== 'string') return null;
  const match = dataUrl.match(/^data:image\/png;base64,(.+)$/);
  if (!match) return null;
  const buffer = Buffer.from(match[1], 'base64');
  if (!buffer.length || buffer.length > MAX_SIGNATURE_BYTES) return null;
  return buffer;
}

async function clearDefault(db, userId, exceptId = null) {
  if (exceptId) {
    await db.prepare(`UPDATE admin_signatures SET is_default = FALSE WHERE user_id = $1 AND id <> $2`).run(userId, exceptId);
  } else {
    await db.prepare(`UPDATE admin_signatures SET is_default = FALSE WHERE user_id = $1`).run(userId);
  }
}

exports.listSignatures = async (req, res) => {
  try {
    const db = getDatabase();
    const rows = await db.prepare(`
      SELECT id, label, is_default, created_at, updated_at,
             CASE WHEN signature_png IS NOT NULL THEN TRUE ELSE FALSE END AS has_image
      FROM admin_signatures
      WHERE user_id = $1
      ORDER BY is_default DESC, updated_at DESC
    `).all(req.userId);
    res.json({ signatures: rows });
  } catch (err) {
    console.error('List signatures error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
};

exports.getSignatureImage = async (req, res) => {
  try {
    const db = getDatabase();
    const row = await db.prepare(`
      SELECT signature_png FROM admin_signatures WHERE id = $1 AND user_id = $2
    `).get(parseInt(req.params.id), req.userId);
    if (!row?.signature_png) return res.status(404).json({ error: 'Signature not found' });
    res.setHeader('Content-Type', 'image/png');
    res.send(Buffer.isBuffer(row.signature_png) ? row.signature_png : Buffer.from(row.signature_png));
  } catch (err) {
    console.error('Get signature image error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
};

exports.createSignature = async (req, res) => {
  try {
    const { label, signature_data, is_default } = req.body;
    const buffer = parseSignatureData(signature_data);
    if (!buffer) return res.status(400).json({ error: 'Valid PNG signature required' });

    const db = getDatabase();
    const makeDefault = Boolean(is_default);
    if (makeDefault) await clearDefault(db, req.userId);

    const existing = await db.prepare(`SELECT id FROM admin_signatures WHERE user_id = $1`).all(req.userId);
    const shouldDefault = makeDefault || existing.length === 0;

    const row = await db.prepare(`
      INSERT INTO admin_signatures (user_id, label, signature_png, is_default)
      VALUES ($1, $2, $3, $4)
      RETURNING id, label, is_default, created_at, updated_at
    `).get(
      req.userId,
      (label || 'Default').slice(0, 120),
      buffer,
      shouldDefault
    );

    if (shouldDefault && !makeDefault) {
      await clearDefault(db, req.userId, row.id);
      await db.prepare(`UPDATE admin_signatures SET is_default = TRUE WHERE id = $1`).run(row.id);
      row.is_default = true;
    }

    res.status(201).json({ signature: { ...row, has_image: true } });
  } catch (err) {
    console.error('Create signature error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
};

exports.updateSignature = async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    const { label, signature_data, is_default } = req.body;
    const db = getDatabase();

    const existing = await db.prepare(`SELECT id FROM admin_signatures WHERE id = $1 AND user_id = $2`).get(id, req.userId);
    if (!existing) return res.status(404).json({ error: 'Signature not found' });

    const updates = [];
    const params = [];
    let idx = 1;

    if (label !== undefined) {
      updates.push(`label = $${idx++}`);
      params.push(String(label).slice(0, 120));
    }
    if (signature_data !== undefined) {
      const buffer = parseSignatureData(signature_data);
      if (!buffer) return res.status(400).json({ error: 'Valid PNG signature required' });
      updates.push(`signature_png = $${idx++}`);
      params.push(buffer);
    }
    if (is_default === true) {
      await clearDefault(db, req.userId, id);
      updates.push(`is_default = TRUE`);
    } else if (is_default === false) {
      updates.push(`is_default = FALSE`);
    }

    if (updates.length) {
      updates.push(`updated_at = CURRENT_TIMESTAMP`);
      params.push(id);
      await db.prepare(`UPDATE admin_signatures SET ${updates.join(', ')} WHERE id = $${idx}`).run(...params);
    }

    const row = await db.prepare(`
      SELECT id, label, is_default, created_at, updated_at, TRUE AS has_image
      FROM admin_signatures WHERE id = $1
    `).get(id);
    res.json({ signature: row });
  } catch (err) {
    console.error('Update signature error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
};

exports.deleteSignature = async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    const db = getDatabase();
    const existing = await db.prepare(`SELECT id, is_default FROM admin_signatures WHERE id = $1 AND user_id = $2`).get(id, req.userId);
    if (!existing) return res.status(404).json({ error: 'Signature not found' });

    await db.prepare(`DELETE FROM admin_signatures WHERE id = $1`).run(id);

    if (existing.is_default) {
      const next = await db.prepare(`SELECT id FROM admin_signatures WHERE user_id = $1 ORDER BY updated_at DESC LIMIT 1`).get(req.userId);
      if (next) {
        await db.prepare(`UPDATE admin_signatures SET is_default = TRUE WHERE id = $1`).run(next.id);
      }
    }

    res.json({ ok: true });
  } catch (err) {
    console.error('Delete signature error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
};

exports.getDefaultSignatureBuffer = async (userId) => {
  const db = getDatabase();
  const row = await db.prepare(`
    SELECT signature_png FROM admin_signatures
    WHERE user_id = $1 AND is_default = TRUE
    ORDER BY updated_at DESC
    LIMIT 1
  `).get(userId);
  if (!row?.signature_png) return null;
  return Buffer.isBuffer(row.signature_png) ? row.signature_png : Buffer.from(row.signature_png);
};

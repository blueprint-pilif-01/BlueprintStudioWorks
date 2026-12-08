/**
 * The admin endpoints the dashboard's "Azi" page and client pages rely on,
 * over HTTP, against a local test database prepared by the repository's own
 * migration script. Nothing is sent anywhere: no SMTP is configured here.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { prepareTestDatabase } = require('./helpers/local-db');

const BACKEND = path.join(__dirname, '..');
let database;
let server;
let base;
let pool;
let adminToken;
let clientToken;
const ids = {};

const call = async (method, route, { token = adminToken, body } = {}) => {
  const res = await fetch(`${base}${route}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: res.status, body: await res.json().catch(() => null), cache: res.headers.get('cache-control') };
};

test.before(async () => {
  database = await prepareTestDatabase('dash');
  if (database.skip) return;

  const migrated = spawnSync(process.execPath, ['scripts/migrate-db.js'], {
    cwd: BACKEND,
    env: { ...process.env, ...database.env, NODE_ENV: 'test' },
    encoding: 'utf8',
  });
  assert.equal(migrated.status, 0, 'scripts/migrate-db.js ran against the local test database');

  Object.assign(process.env, database.env, {
    JWT_SECRET: 'test-jwt-secret-test-jwt-secret-000002',
    SMTP_HOST: '',
    SMTP_USER: '',
    SMTP_PASS: '',
    FRONTEND_URL: 'https://exemplu.ro',
  });
  const db = require('../config/database');
  await db.initDatabaseAsync();
  pool = db.pool;
  await pool.query(
    'TRUNCATE activity_log, feedback, project_milestones, client_packages, contract_submissions, contract_invites, contract_templates, client_sites, clients, client_invites, packages, users RESTART IDENTITY CASCADE'
  );

  const one = async (sql, params = []) => (await pool.query(sql, params)).rows[0];
  ids.admin = (await one("INSERT INTO users (email, password_hash, role) VALUES ('dash-admin@example.test', 'not-a-hash', 'admin') RETURNING id")).id;
  ids.iris = (await one("INSERT INTO clients (email, password_hash, name) VALUES ('iris@example.test', 'not-a-hash', 'Florăria Iris') RETURNING id")).id;
  ids.dulce = (await one("INSERT INTO clients (email, password_hash, name) VALUES ('dulce@example.test', 'not-a-hash', 'Cofetăria Dulce Vis') RETURNING id")).id;
  ids.gata = (await one("INSERT INTO clients (email, password_hash, name) VALUES ('gata@example.test', 'not-a-hash', 'Atelier Luminiș') RETURNING id")).id;

  ids.pkg = (await one(
    "INSERT INTO packages (slug, type, name_ro, name_en, price, period) VALUES ('test-pachet', 'plan', 'Pachet test', 'Test package', 100, 'one-time') RETURNING id"
  )).id;
  ids.template = (await one("INSERT INTO contract_templates (title, raw_text) VALUES ('Contract test', 'Text') RETURNING id")).id;
  ids.clientPackage = (await one(
    "INSERT INTO client_packages (client_id, package_id, status) VALUES ($1, $2, 'pending_signature') RETURNING id",
    [ids.iris, ids.pkg]
  )).id;
  ids.pendingContract = (await one(
    "INSERT INTO contract_invites (template_id, client_id, client_package_id, token, code, contract_number) VALUES ($1, $2, $3, 'tok-pending', 'CODE0001', 'BLU-CON-901') RETURNING id",
    [ids.template, ids.iris, ids.clientPackage]
  )).id;
  ids.signedContract = (await one(
    "INSERT INTO contract_invites (template_id, client_id, token, code, contract_number) VALUES ($1, $2, 'tok-signed', 'CODE0002', 'BLU-CON-902') RETURNING id",
    [ids.template, ids.gata]
  )).id;
  await pool.query(
    "INSERT INTO contract_submissions (template_id, invite_id, filled_fields, rendered_text, status) VALUES ($1, $2, '{}', 'Text', 'SIGNED')",
    [ids.template, ids.signedContract]
  );

  await pool.query(
    "INSERT INTO feedback (client_id, subject, message, status) VALUES ($1, 'Fotografii noi', 'Am poze noi.', 'new'), ($1, 'Mai vechi', 'Rezolvat deja.', 'resolved')",
    [ids.iris]
  );
  await pool.query(
    `INSERT INTO project_milestones (client_id, title, status, sort_order, completed_at) VALUES
      ($1, 'Brief', 'completed', 1, NOW()), ($1, 'Design', 'in_progress', 2, NULL), ($1, 'Lansare', 'pending', 3, NULL),
      ($2, 'Brief', 'pending', 1, NULL), ($2, 'Lansare', 'pending', 2, NULL),
      ($3, 'Brief', 'completed', 1, NOW()), ($3, 'Lansare', 'completed', 2, NOW())`,
    [ids.iris, ids.dulce, ids.gata]
  );
  ids.openInvite = (await one(
    "INSERT INTO client_invites (email, token, expires_at) VALUES ('nou@example.test', 'invite-open-token', NOW() + INTERVAL '2 days') RETURNING id"
  )).id;
  await pool.query("INSERT INTO client_invites (email, token, expires_at, used_at) VALUES ('folosit@example.test', 'invite-used-token', NOW(), NOW())");
  await pool.query("INSERT INTO client_invites (email, token, expires_at) VALUES ('expirat@example.test', 'invite-old-token', NOW() - INTERVAL '1 day')");

  const jwt = require('jsonwebtoken');
  adminToken = jwt.sign({ userId: ids.admin, role: 'admin' }, process.env.JWT_SECRET, { expiresIn: '10m' });
  clientToken = jwt.sign({ clientId: ids.iris, role: 'client' }, process.env.JWT_SECRET, { expiresIn: '10m' });

  const express = require('express');
  const app = express();
  app.use(express.json());
  app.use('/api/clients', require('../routes/clients'));
  app.use('/api/contracts', require('../routes/contracts'));
  app.use('/api/portal', require('../routes/portal'));
  await new Promise((resolve) => {
    server = app.listen(0, '127.0.0.1', resolve);
  });
  base = `http://127.0.0.1:${server.address().port}`;
});

test.after(async () => {
  if (server) await new Promise((resolve) => server.close(resolve));
  if (pool) await require('../config/database').closeDatabase();
});

const needsDb = (name, fn) =>
  test(name, async (t) => {
    if (database.skip) return t.skip(database.skip);
    await fn(t);
  });

needsDb('the new admin endpoints refuse a client and a visitor', async () => {
  for (const route of ['/api/clients/today', '/api/clients/invites', `/api/clients/${ids.iris}`]) {
    assert.equal((await call('GET', route, { token: null })).status, 401, `${route} without a session`);
    assert.equal((await call('GET', route, { token: clientToken })).status, 403, `${route} as a client`);
  }
  assert.equal((await call('POST', `/api/contracts/${ids.pendingContract}/cancel`, { token: clientToken })).status, 403);
  assert.equal((await call('DELETE', `/api/clients/invites/${ids.openInvite}`, { token: clientToken })).status, 403);
});

needsDb('today lists what waits for an answer and where each project stands', async () => {
  const { status, body } = await call('GET', '/api/clients/today');
  assert.equal(status, 200);

  assert.deepEqual(body.pendingContracts.map((row) => row.id), [ids.pendingContract]);
  assert.equal(body.pendingContracts[0].client_name, 'Florăria Iris');
  assert.equal(body.pendingContracts[0].client_id, ids.iris);
  assert.equal(body.pendingContracts[0].package_name_ro, 'Pachet test');

  assert.deepEqual(body.newMessages.map((row) => row.subject), ['Fotografii noi']);

  assert.deepEqual(body.pendingInvites.map((row) => row.email).sort(), ['expirat@example.test', 'nou@example.test']);
  assert.equal(body.pendingInvites.find((row) => row.email === 'expirat@example.test').expired, true);
  assert.equal(body.pendingInvites.find((row) => row.email === 'nou@example.test').expired, false);
  assert.ok(!JSON.stringify(body.pendingInvites).includes('token'), 'the summary carries no invite token');

  // In progress first (most advanced first), finished projects last.
  assert.deepEqual(body.projects.map((row) => row.client_name), ['Florăria Iris', 'Cofetăria Dulce Vis', 'Atelier Luminiș']);
  const iris = body.projects[0];
  assert.equal(iris.total, 3);
  assert.equal(iris.done, 1);
  assert.equal(iris.current_title, 'Design');
  assert.deepEqual(iris.stages.map((stage) => stage.status), ['completed', 'in_progress', 'pending']);
  assert.equal(body.projects[1].current_title, 'Brief');
  assert.equal(body.projects[2].current_title, null);
});

needsDb('the client list carries the numbers the list page shows', async () => {
  const { status, body } = await call('GET', '/api/clients');
  assert.equal(status, 200);
  const iris = body.clients.find((row) => row.id === ids.iris);
  assert.equal(iris.stages_total, 3);
  assert.equal(iris.stages_done, 1);
  assert.equal(iris.current_stage, 'Design');
  assert.equal(iris.pending_contracts, 1);
  assert.equal(iris.new_messages, 1);
  assert.equal(iris.active_packages, 0);
  const gata = body.clients.find((row) => row.id === ids.gata);
  assert.equal(gata.current_stage, null);
  assert.equal(gata.pending_contracts, 0);
});

needsDb('one client can be read on its own', async () => {
  const found = await call('GET', `/api/clients/${ids.dulce}`);
  assert.equal(found.status, 200);
  assert.equal(found.body.client.name, 'Cofetăria Dulce Vis');
  assert.ok(!('password_hash' in found.body.client));
  assert.equal((await call('GET', '/api/clients/999999')).status, 404);
  // The older fixed routes still win over the numeric one.
  assert.equal((await call('GET', '/api/clients/stats')).status, 200);
  assert.equal((await call('GET', '/api/clients/activity')).status, 200);
});

needsDb('open invitations can be listed, copied again and withdrawn', async () => {
  const listed = await call('GET', '/api/clients/invites');
  assert.equal(listed.status, 200);
  assert.equal(listed.cache, 'no-store');
  assert.deepEqual(listed.body.invites.map((row) => row.email).sort(), ['expirat@example.test', 'nou@example.test']);
  const open = listed.body.invites.find((row) => row.id === ids.openInvite);
  assert.equal(open.inviteUrl, 'https://exemplu.ro/accept-invite?token=invite-open-token');
  assert.ok(!('token' in open));

  assert.equal((await call('DELETE', '/api/clients/invites/abc')).status, 400);
  assert.equal((await call('DELETE', `/api/clients/invites/${ids.openInvite}`)).status, 200);
  assert.equal((await call('DELETE', `/api/clients/invites/${ids.openInvite}`)).status, 404);
  const after = await call('GET', '/api/clients/invites');
  assert.deepEqual(after.body.invites.map((row) => row.email), ['expirat@example.test']);
  // An invitation somebody already used is never removed this way.
  const used = await pool.query("SELECT id FROM client_invites WHERE email = 'folosit@example.test'");
  assert.equal((await call('DELETE', `/api/clients/invites/${used.rows[0].id}`)).status, 404);
});

needsDb('an unsigned contract can be cancelled, a signed one cannot', async () => {
  const listBefore = await call('GET', '/api/contracts');
  const pending = listBefore.body.contracts.find((row) => row.id === ids.pendingContract);
  assert.equal(pending.status, 'pending');
  assert.equal(pending.client_id, ids.iris);
  const signed = listBefore.body.contracts.find((row) => row.id === ids.signedContract);
  assert.equal(signed.status, 'signed');
  assert.ok(signed.signed_at, 'a signed contract says when it was signed');

  assert.equal((await call('POST', `/api/contracts/${ids.signedContract}/cancel`)).status, 400);
  assert.equal((await call('POST', '/api/contracts/999999/cancel')).status, 404);
  assert.equal((await call('POST', `/api/contracts/${ids.pendingContract}/cancel`)).status, 200);
  // Repeating it is harmless.
  assert.equal((await call('POST', `/api/contracts/${ids.pendingContract}/cancel`)).status, 200);

  const listAfter = await call('GET', '/api/contracts');
  assert.equal(listAfter.body.contracts.find((row) => row.id === ids.pendingContract).status, 'disabled');
  const pkg = await pool.query('SELECT status FROM client_packages WHERE id = $1', [ids.clientPackage]);
  assert.equal(pkg.rows[0].status, 'cancelled');
  const log = await pool.query("SELECT COUNT(*)::int AS n FROM activity_log WHERE action = 'contract_cancelled'");
  assert.equal(log.rows[0].n, 1);
  const today = await call('GET', '/api/clients/today');
  assert.deepEqual(today.body.pendingContracts, []);
});

needsDb('a client can sign and download a Romanian contract', async () => {
  const { rows: [template] } = await pool.query(
    'INSERT INTO contract_templates (title, raw_text) VALUES ($1, $2) RETURNING id',
    ['Probă PDF', '<p>Prestări servicii pentru {{client_name}}. <strong>Știință</strong>, <em>înțelegere</em> și <b><i>garanții</i></b>.</p>']
  );
  const { rows: [invite] } = await pool.query(
    'INSERT INTO contract_invites (template_id, client_id, token, code, contract_number) VALUES ($1, $2, $3, $4, $5) RETURNING id',
    [template.id, ids.iris, 'local-pdf-test', 'PDF00001', 'TEST-PDF-01']
  );
  const route = `/api/portal/contracts/${invite.id}`;
  const result = await call('POST', `${route}/sign`, {
    token: clientToken,
    body: {
      filled_fields: {},
      electronic_consent: true,
      signature_data: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=',
    },
  });
  assert.equal(result.status, 201);
  const download = await fetch(`${base}${route}/pdf`, { headers: { Authorization: `Bearer ${clientToken}` } });
  assert.equal(download.status, 200);
  assert.equal(download.headers.get('content-type'), 'application/pdf');
  const pdf = await require('pdf-lib').PDFDocument.load(await download.arrayBuffer());
  assert.ok(pdf.getPageCount() >= 1);
});

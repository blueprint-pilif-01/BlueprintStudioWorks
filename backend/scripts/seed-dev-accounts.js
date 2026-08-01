/**
 * Dev-only: admin + test client for local dashboard QA.
 * Usage: node scripts/seed-dev-accounts.js
 */

require("dotenv").config({ path: require("path").join(__dirname, "..", ".env") })
const bcrypt = require("bcryptjs")
const { Pool } = require("pg")

const pool = new Pool({
  host: process.env.DB_HOST || "localhost",
  port: parseInt(process.env.DB_PORT || "5432", 10),
  database: process.env.DB_NAME || "blueprint_sw",
  user: process.env.DB_USER || "postgres",
  password: process.env.DB_PASSWORD || "postgres",
})

// Dev-only seeding helper. Refuse to run against production so test accounts
// with predictable passwords can never be created there.
if (process.env.NODE_ENV === "production") {
  console.error("seed-dev-accounts is for local development only — refusing to run with NODE_ENV=production.")
  process.exit(1)
}

const ADMIN_EMAIL = process.env.ADMIN_EMAIL || "admin@blueprint.studio"
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "Admin123!@#Blueprint"
const CLIENT_EMAIL = process.env.CLIENT_EMAIL || "client@blueprint.studio"
const CLIENT_PASSWORD = process.env.CLIENT_PASSWORD || "Client123!@#Blueprint"
const CLIENT_NAME = process.env.CLIENT_NAME || "Test Client"

async function seed() {
  const client = await pool.connect()

  try {
    const adminHash = await bcrypt.hash(ADMIN_PASSWORD, 12)
    await client.query(
      `INSERT INTO users (email, password_hash, role)
       VALUES ($1, $2, 'admin')
       ON CONFLICT (email) DO UPDATE SET password_hash = $2`,
      [ADMIN_EMAIL, adminHash]
    )

    const clientHash = await bcrypt.hash(CLIENT_PASSWORD, 12)
    const clientRes = await client.query(
      `INSERT INTO clients (email, password_hash, name)
       VALUES ($1, $2, $3)
       ON CONFLICT (email) DO UPDATE SET password_hash = $2, name = $3
       RETURNING id, email, name`,
      [CLIENT_EMAIL, clientHash, CLIENT_NAME]
    )

    const clientId = clientRes.rows[0].id
    await client.query(
      `INSERT INTO client_sites (client_id, site_slug)
       VALUES ($1, 'creationhouse')
       ON CONFLICT (client_id, site_slug) DO NOTHING`,
      [clientId]
    )

    console.log("\nDev accounts ready:\n")
    console.log("Admin login:  /admin/login")
    console.log(`  Email:    ${ADMIN_EMAIL}`)
    console.log(`  Password: ${ADMIN_PASSWORD}\n`)
    console.log("Client login: /login")
    console.log(`  Email:    ${CLIENT_EMAIL}`)
    console.log(`  Password: ${CLIENT_PASSWORD}\n`)
  } finally {
    client.release()
    await pool.end()
  }
}

seed().catch((error) => {
  console.error(error)
  process.exit(1)
})

// Lets someone open the admin dashboard, where usernames are given to new managers.
// Usage: node scripts/make-app-admin.mjs <username>
import { loadEnv } from 'vite'
import pg from 'pg'

const { DATABASE_URL } = loadEnv(process.env.NODE_ENV ?? 'development', process.cwd(), '')
const username = process.argv[2]?.trim()

if (!DATABASE_URL || !username) {
  console.error('[make-app-admin] Set DATABASE_URL, then run: node scripts/make-app-admin.mjs <username>')
  process.exit(1)
}

const pool = new pg.Pool({ connectionString: DATABASE_URL })

async function makeAppAdmin() {
  const updated = await pool.query('UPDATE app_user SET app_admin = true WHERE LOWER(username) = LOWER($1) AND deleted_at IS NULL', [username])
  if (updated.rowCount > 0) return console.log(`[make-app-admin] "${username}" can now open the admin dashboard.`)

  // On a new database nobody can give out the first username, so this does.
  await pool.query('INSERT INTO invite (username) VALUES ($1) ON CONFLICT DO NOTHING', [username])
  console.log(`[make-app-admin] Nobody is called "${username}" yet. Sign up at /start with that username, then run this again.`)
}

try {
  await makeAppAdmin()
} catch (err) {
  console.error('[make-app-admin] Error:', err)
  process.exitCode = 1
} finally {
  await pool.end()
}

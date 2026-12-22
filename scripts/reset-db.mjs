import { loadEnv } from 'vite'
import pg from 'pg'
import bcrypt from 'bcryptjs'
import { MESS_TYPES } from '../src/lib/mess-settings.ts'

const env = loadEnv(process.env.NODE_ENV ?? 'development', process.cwd(), '')
const { DATABASE_URL, SEED_ADMIN_USERNAME = 'admin', SEED_ADMIN_PASSWORD = 'admin123' } = env

if (!DATABASE_URL) {
  console.error('[reset-db] DATABASE_URL is not set')
  process.exit(1)
}

const pool = new pg.Pool({ connectionString: DATABASE_URL })

async function resetDb() {
  try {
    console.log('[reset-db] Truncating all database tables...')
    await pool.query(
      `TRUNCATE TABLE rent, deposit, expense, bazar, meal, mess_month, member, app_user, mess RESTART IDENTITY CASCADE;`
    )
    console.log('[reset-db] Tables truncated.')

    console.log('[reset-db] Setting default value on version columns...')
    // Only databases that started out under the old backend have this column on every table.
    const versioned = await pool.query(`SELECT table_name FROM information_schema.columns WHERE table_schema = current_schema() AND column_name = 'version'`)
    for (const { table_name } of versioned.rows) {
      await pool.query(`ALTER TABLE "${table_name}" ALTER COLUMN version SET DEFAULT 1;`)
    }

    console.log(`[reset-db] Creating fresh admin user: "${SEED_ADMIN_USERNAME}"...`)
    const hash = await bcrypt.hash(SEED_ADMIN_PASSWORD, 10)
    const mess = await pool.query(`INSERT INTO mess (name, type, settings) VALUES ('My mess', 'shared', $1) RETURNING id`, [MESS_TYPES.shared.settings])

    const cols = await pool.query(
      `SELECT column_name FROM information_schema.columns WHERE table_name = 'app_user'`,
    )
    const names = cols.rows.map((r) => r.column_name)
    const columns = ['username', 'user_password', 'role', 'mess_id']
    if (names.includes('version')) columns.push('version')
    const values = [SEED_ADMIN_USERNAME, hash, 'ADMIN', mess.rows[0].id]
    if (names.includes('version')) values.push(0)

    const placeholders = values.map((_, i) => `$${i + 1}`).join(', ')
    await pool.query(
      `INSERT INTO app_user (${columns.join(', ')})
       VALUES (${placeholders})
       ON CONFLICT (username)
       DO UPDATE SET user_password = EXCLUDED.user_password, role = 'ADMIN'`,
      values,
    )

    console.log(`[reset-db] Fresh database initialized with admin user "${SEED_ADMIN_USERNAME}"!`)
  } catch (err) {
    console.error('[reset-db] Error resetting database:', err)
    process.exit(1)
  } finally {
    await pool.end()
  }
}

resetDb()

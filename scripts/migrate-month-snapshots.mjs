// Adds the table that keeps a closed month's balances. Safe to run more than once: it never changes existing data.
import { loadEnv } from 'vite'
import pg from 'pg'

const { DATABASE_URL } = loadEnv(process.env.NODE_ENV ?? 'development', process.cwd(), '')

if (!DATABASE_URL) {
  console.error('[migrate] DATABASE_URL is not set')
  process.exit(1)
}

const client = new pg.Client({ connectionString: DATABASE_URL })

try {
  await client.connect()
  await client.query(`
    CREATE TABLE IF NOT EXISTS month_snapshot (
      month_id integer PRIMARY KEY REFERENCES mess_month(id) ON DELETE CASCADE,
      balances jsonb NOT NULL,
      saved_at timestamp NOT NULL DEFAULT now(),
      saved_by integer
    )
  `)
  console.log('[migrate] month_snapshot is ready.')
} catch (error) {
  console.error('[migrate] Failed:', error.message)
  process.exitCode = 1
} finally {
  await client.end()
}

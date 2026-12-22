// Lets one database hold many messes, and moves everything already in it into the first one.
//
//   node scripts/migrate-multi-mess.mjs "Name of your mess"
//
// Nothing is deleted, it either all applies or none of it does, and it is safe to run again.
import { loadEnv } from 'vite'
import pg from 'pg'
import { MESS_TYPES } from '../src/lib/mess-settings.ts'

const { DATABASE_URL } = loadEnv(process.env.NODE_ENV ?? 'development', process.cwd(), '')
const messName = process.argv[2]?.trim() || 'My mess'

if (!DATABASE_URL) {
  console.error('[migrate] DATABASE_URL is not set')
  process.exit(1)
}

const OWNED_TABLES = ['app_user', 'member', 'mess_month']

async function migrate(client) {
  await client.query(`
    CREATE TABLE IF NOT EXISTS mess (
      id serial PRIMARY KEY,
      name varchar(100) NOT NULL,
      type varchar(20) NOT NULL,
      settings jsonb NOT NULL,
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp,
      created_by integer,
      updated_by integer,
      deleted_at timestamp,
      deleted_by integer
    )
  `)

  // Existing users, members and months all join the first mess, which starts with the rules the app used to have built in.
  for (const table of OWNED_TABLES) await client.query(`ALTER TABLE ${table} ADD COLUMN IF NOT EXISTS mess_id integer REFERENCES mess(id)`)
  const { rows: unowned } = await client.query(OWNED_TABLES.map((t) => `SELECT 1 FROM ${t} WHERE mess_id IS NULL`).join(' UNION ALL ') + ' LIMIT 1')
  if (unowned.length > 0) {
    let { rows: [mess] } = await client.query('SELECT id, name FROM mess ORDER BY id LIMIT 1')
    if (!mess) {
      const { rows } = await client.query('INSERT INTO mess (name, type, settings) VALUES ($1, $2, $3) RETURNING id, name', [messName, 'shared', MESS_TYPES.shared.settings])
      mess = rows[0]
    }
    for (const table of OWNED_TABLES) {
      const { rowCount } = await client.query(`UPDATE ${table} SET mess_id = $1 WHERE mess_id IS NULL`, [mess.id])
      console.log(`[migrate] ${table}: ${rowCount} moved into "${mess.name}"`)
    }
  }
  for (const table of OWNED_TABLES) await client.query(`ALTER TABLE ${table} ALTER COLUMN mess_id SET NOT NULL`)
  await client.query('CREATE INDEX IF NOT EXISTS member_mess_idx ON member (mess_id)')

  // Two messes can both have a December, so the month is unique only within its mess.
  await client.query('DROP INDEX IF EXISTS mess_month_year_month_no_idx')
  await client.query('ALTER TABLE mess_month DROP CONSTRAINT IF EXISTS uk52691e142bc101bca2cccd8c22fe')
  await client.query('CREATE UNIQUE INDEX IF NOT EXISTS mess_month_mess_year_month_no_idx ON mess_month (mess_id, year, month_no) WHERE deleted_at IS NULL')

  // Meals are counted per meal type. The old columns stay, unused, so nothing is lost. An empty count means not copied yet.
  await client.query(`ALTER TABLE meal ADD COLUMN IF NOT EXISTS counts jsonb NOT NULL DEFAULT '{}'`)
  const { rows: old } = await client.query(`SELECT 1 FROM information_schema.columns WHERE table_name = 'meal' AND column_name = 'breakfast_count'`)
  if (old.length > 0) {
    for (const meal of ['breakfast', 'lunch', 'dinner']) await client.query(`ALTER TABLE meal ALTER COLUMN ${meal}_count SET DEFAULT 0`)
    const { rowCount } = await client.query(`
      UPDATE meal SET counts = jsonb_build_object('breakfast', breakfast_count, 'lunch', lunch_count, 'dinner', dinner_count) WHERE counts = '{}'
    `)
    console.log(`[migrate] meal: ${rowCount} converted`)
  }

  // Keeps a closed month's balances, and the meal types they were worked out with.
  await client.query(`
    CREATE TABLE IF NOT EXISTS month_snapshot (
      month_id integer PRIMARY KEY REFERENCES mess_month(id) ON DELETE CASCADE,
      balances jsonb NOT NULL,
      saved_at timestamp NOT NULL DEFAULT now(),
      saved_by integer
    )
  `)
  await client.query('ALTER TABLE month_snapshot ADD COLUMN IF NOT EXISTS meal_types jsonb')
}

const client = new pg.Client({ connectionString: DATABASE_URL })
try {
  await client.connect()
  await client.query('BEGIN')
  await migrate(client)
  await client.query('COMMIT')
  console.log('[migrate] Done.')
} catch (error) {
  await client.query('ROLLBACK').catch(() => {})
  console.error('[migrate] Failed, nothing was changed:', error.message)
  process.exitCode = 1
} finally {
  await client.end()
}

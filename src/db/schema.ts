import {
  bigint,
  boolean,
  date,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  primaryKey,
  serial,
  text,
  timestamp,
  uniqueIndex,
  varchar,
} from 'drizzle-orm/pg-core'
import { relations, sql } from 'drizzle-orm'
import type { MealCounts } from '../lib/meals'
import type { MealType, MessSettings, MessType } from '../lib/mess-settings'
import type { NoticeAnswer, NoticePage, NoticeTopic } from '../lib/notices'
import type { MonthBalances } from '../server/balance'

const auditFields = {
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').$onUpdateFn(() => new Date()),
  createdBy: integer('created_by'),
  updatedBy: integer('updated_by'),
  deletedAt: timestamp('deleted_at'),
  deletedBy: integer('deleted_by'),
}

// ── Messes ─────────────────────────────────────────────
/** Users, members and months belong to a mess directly. Meals and money belong to it through their month. */
export const messes = pgTable('mess', {
  id: serial('id').primaryKey(),
  name: varchar('name', { length: 100 }).notNull(),
  type: varchar('type', { length: 20 }).$type<MessType>().notNull(),
  settings: jsonb('settings').$type<MessSettings>().notNull(),
  /** The phone number or email its manager signed up with. */
  contact: varchar('contact', { length: 255 }),
  ...auditFields,
})

// ── Users ──────────────────────────────────────────────
export const users = pgTable('app_user', {
  id: serial('id').primaryKey(),
  messId: integer('mess_id')
    .notNull()
    .references(() => messes.id),
  username: varchar('username', { length: 50 }).notNull().unique(),
  password: varchar('user_password', { length: 255 }).notNull(),
  role: varchar('role', { length: 10 }).notNull().default('MEMBER'),
  /** Runs the whole app, not just a mess. Set only by `scripts/make-app-admin.mjs`. */
  isAppAdmin: boolean('app_admin').notNull().default(false),
  ...auditFields,
})

// ── Invites ────────────────────────────────────────────
/** A username given to a new manager. Signing up with it starts their mess, and fills in `messId`. */
export const invites = pgTable(
  'invite',
  {
    id: serial('id').primaryKey(),
    username: varchar('username', { length: 50 }).notNull(),
    note: varchar('note', { length: 100 }),
    messId: integer('mess_id').references(() => messes.id),
    ...auditFields,
  },
  (t) => [uniqueIndex('invite_username_idx').on(sql`LOWER(${t.username})`).where(sql`${t.deletedAt} IS NULL`)],
)

// ── Sessions ───────────────────────────────────────────
export const sessions = pgTable('session', {
  id: serial('id').primaryKey(),
  token: varchar('token', { length: 500 }).notNull().unique(),
  userId: integer('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  expiresAt: timestamp('expires_at').notNull(),
  ipAddress: varchar('ip_address', { length: 45 }),
  userAgent: varchar('user_agent', { length: 500 }),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  lastActiveAt: timestamp('last_active_at').notNull().defaultNow(),
})

/** Counts sign-in tries and new messes, to limit both. `key` is a hash of what is being counted. */
export const attempts = pgTable('sign_in_attempt', {
  key: varchar('key', { length: 64 }).primaryKey(),
  count: integer('attempts').notNull(),
  /** When the first one being counted was made. */
  startedAt: timestamp('started_at').notNull(),
})

/** A browser that shows alerts while the app is closed. It goes with the sign-in, so a signed-out device gets none. */
export const pushSubscriptions = pgTable('push_subscription', {
  sessionId: integer('session_id')
    .primaryKey()
    .references(() => sessions.id, { onDelete: 'cascade' }),
  /** The browser's own address at its push service. */
  endpoint: text('endpoint').notNull().unique(),
  p256dh: varchar('p256dh', { length: 100 }).notNull(),
  auth: varchar('auth', { length: 50 }).notNull(),
})

// ── Members ────────────────────────────────────────────
export const members = pgTable('member', {
  id: serial('id').primaryKey(),
  messId: integer('mess_id')
    .notNull()
    .references(() => messes.id),
  name: varchar('name', { length: 100 }).notNull(),
  phone: varchar('phone', { length: 20 }),
  joinDate: date('join_date').notNull().defaultNow(),
  active: boolean('active').notNull().default(true),
  banned: boolean('banned').notNull().default(false),
  userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
  ...auditFields,
})

// ── Months ─────────────────────────────────────────────
export const months = pgTable(
  'mess_month',
  {
    id: serial('id').primaryKey(),
    messId: integer('mess_id')
      .notNull()
      .references(() => messes.id),
    year: integer('year').notNull(),
    monthNo: integer('month_no').notNull(),
    closed: boolean('closed').notNull().default(false),
    managerId: integer('manager_id').references(() => members.id, { onDelete: 'set null' }),
    ...auditFields,
  },
  (t) => [uniqueIndex('mess_month_mess_year_month_no_idx').on(t.messId, t.year, t.monthNo).where(sql`${t.deletedAt} IS NULL`)],
)

// ── Month snapshots ────────────────────────────────────
/** A closed month's balances and meal types, so later changes to members or settings can't alter them. */
export const monthSnapshots = pgTable('month_snapshot', {
  monthId: integer('month_id')
    .primaryKey()
    .references(() => months.id, { onDelete: 'cascade' }),
  balances: jsonb('balances').$type<MonthBalances>().notNull(),
  mealTypes: jsonb('meal_types').$type<MealType[]>(),
  savedAt: timestamp('saved_at').notNull().defaultNow(),
  savedBy: integer('saved_by'),
})

// ── Notifications ──────────────────────────────────────
/** Something people were told. Each person it went to has a row in `notification`. */
export const notices = pgTable(
  'notice',
  {
    id: serial('id').primaryKey(),
    messId: integer('mess_id')
      .notNull()
      .references(() => messes.id),
    body: text('body').notNull(),
    page: varchar('page', { length: 20 }).$type<NoticePage>(),
    monthId: integer('month_id').references(() => months.id, { onDelete: 'set null' }),
    topic: varchar('topic', { length: 20 }).$type<NoticeTopic>(),
    needsConsent: boolean('needs_consent').notNull().default(false),
    createdBy: integer('created_by')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at').notNull().defaultNow(),
  },
  (t) => [index('notice_mess_idx').on(t.messId)],
)

export const notifications = pgTable(
  'notification',
  {
    id: serial('id').primaryKey(),
    noticeId: integer('notice_id')
      .notNull()
      .references(() => notices.id, { onDelete: 'cascade' }),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    readAt: timestamp('read_at'),
    answer: varchar('answer', { length: 10 }).$type<NoticeAnswer>(),
    answeredAt: timestamp('answered_at'),
  },
  (t) => [index('notification_user_idx').on(t.userId), uniqueIndex('notification_notice_user_idx').on(t.noticeId, t.userId)],
)

// ── Messages ───────────────────────────────────────────
/** Without a recipient, a message is for the whole mess. */
export const messages = pgTable(
  'message',
  {
    id: serial('id').primaryKey(),
    messId: integer('mess_id')
      .notNull()
      .references(() => messes.id),
    senderId: integer('sender_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    recipientId: integer('recipient_id').references(() => users.id, { onDelete: 'cascade' }),
    body: text('body').notNull(),
    createdAt: timestamp('created_at').notNull().defaultNow(),
  },
  (t) => [index('message_mess_idx').on(t.messId, t.id), index('message_sender_idx').on(t.senderId), index('message_recipient_idx').on(t.recipientId)],
)

/** How far each person has read in each of their chats. */
export const chatReads = pgTable(
  'chat_read',
  {
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    /** The other person's user ID, or `GROUP_CHAT`, which is why this isn't a foreign key. */
    chatId: integer('chat_id').notNull(),
    lastReadId: integer('last_read_id').notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.chatId] })],
)

// ── Meals ──────────────────────────────────────────────
export const meals = pgTable(
  'meal',
  {
    id: serial('id').primaryKey(),
    memberId: integer('member_id')
      .notNull()
      .references(() => members.id, { onDelete: 'cascade' }),
    monthId: integer('month_id')
      .notNull()
      .references(() => months.id, { onDelete: 'cascade' }),
    recordDate: date('record_date').notNull(),
    counts: jsonb('counts').$type<MealCounts>().notNull().default({}),
    status: varchar('status', { length: 10 }).notNull().default('approved'),
    approvedBy: integer('approved_by').references(() => members.id, { onDelete: 'set null' }),
    approvedAt: timestamp('approved_at'),
    ...auditFields,
  },
  (t) => [uniqueIndex('meal_member_date_idx').on(t.memberId, t.recordDate).where(sql`${t.deletedAt} IS NULL`)],
)

// ── Bazar ──────────────────────────────────────────────
export const bazar = pgTable('bazar', {
  id: serial('id').primaryKey(),
  memberId: integer('member_id')
    .notNull()
    .references(() => members.id, { onDelete: 'cascade' }),
  monthId: integer('month_id')
    .notNull()
    .references(() => months.id, { onDelete: 'cascade' }),
  amount: numeric('amount', { precision: 12, scale: 2 }).notNull(),
  description: varchar('description', { length: 255 }),
  bazarDate: date('bazar_date').notNull().defaultNow(),
  status: varchar('status', { length: 10 }).notNull().default('approved'),
  approvedBy: integer('approved_by').references(() => members.id, { onDelete: 'set null' }),
  approvedAt: timestamp('approved_at'),
  ...auditFields,
})

// ── Expenses ───────────────────────────────────────────
export const expenses = pgTable('expense', {
  id: serial('id').primaryKey(),
  monthId: integer('month_id')
    .notNull()
    .references(() => months.id, { onDelete: 'cascade' }),
  amount: numeric('amount', { precision: 12, scale: 2 }).notNull(),
  description: varchar('description', { length: 255 }),
  category: varchar('category', { length: 20 }).notNull(),
  expenseType: varchar('expense_type', { length: 20 }).notNull().default('billable'),
  expenseDate: date('expense_date').notNull().defaultNow(),
  paidById: integer('paid_by_id').references(() => members.id, { onDelete: 'set null' }),
  status: varchar('status', { length: 10 }).notNull().default('approved'),
  approvedBy: integer('approved_by').references(() => members.id, { onDelete: 'set null' }),
  approvedAt: timestamp('approved_at'),
  ...auditFields,
  // Exists in production DB as BIGINT NOT NULL with no default.
  // Mapped here (code-only) so inserts supply a value instead of failing.
  version: bigint('version', { mode: 'number' }).notNull(),
})

// ── Deposits ───────────────────────────────────────────
export const deposits = pgTable('deposit', {
  id: serial('id').primaryKey(),
  memberId: integer('member_id')
    .notNull()
    .references(() => members.id, { onDelete: 'cascade' }),
  monthId: integer('month_id')
    .notNull()
    .references(() => months.id, { onDelete: 'cascade' }),
  amount: numeric('amount', { precision: 12, scale: 2 }).notNull(),
  depositDate: date('deposit_date').notNull().defaultNow(),
  description: varchar('description', { length: 255 }),
  ...auditFields,
  // Exists in production DB as BIGINT NOT NULL with no default.
  // Mapped here (code-only) so inserts supply a value instead of failing.
  version: bigint('version', { mode: 'number' }).notNull(),
})

// ── Previous Balances ──────────────────────────────────
export const previousBalances = pgTable(
  'previous_balance',
  {
    id: serial('id').primaryKey(),
    memberId: integer('member_id')
      .notNull()
      .references(() => members.id, { onDelete: 'cascade' }),
    monthId: integer('month_id')
      .notNull()
      .references(() => months.id, { onDelete: 'cascade' }),
    amount: numeric('amount', { precision: 12, scale: 2 }).notNull(),
    description: varchar('description', { length: 255 }),
    ...auditFields,
  },
  (t) => [uniqueIndex('previous_balance_member_month_idx').on(t.memberId, t.monthId).where(sql`${t.deletedAt} IS NULL`)],
)

// ── Rents ──────────────────────────────────────────────
export const rents = pgTable(
  'rent',
  {
    id: serial('id').primaryKey(),
    memberId: integer('member_id')
      .notNull()
      .references(() => members.id, { onDelete: 'cascade' }),
    monthId: integer('month_id')
      .notNull()
      .references(() => months.id, { onDelete: 'cascade' }),
    amount: numeric('amount', { precision: 12, scale: 2 }).notNull(),
    ...auditFields,
  },
  (t) => [uniqueIndex('rent_member_month_idx').on(t.memberId, t.monthId).where(sql`${t.deletedAt} IS NULL`)],
)

// ── Relations ──────────────────────────────────────────
export const usersRelations = relations(users, ({ one, many }) => ({
  member: one(members, {
    fields: [users.id],
    references: [members.userId],
  }),
  sessions: many(sessions),
}))

export const membersRelations = relations(members, ({ one, many }) => ({
  user: one(users, {
    fields: [members.userId],
    references: [users.id],
  }),
  meals: many(meals),
  bazar: many(bazar),
  deposits: many(deposits),
  rents: many(rents),
  previousBalances: many(previousBalances),
}))

export const monthsRelations = relations(months, ({ one, many }) => ({
  manager: one(members, {
    fields: [months.managerId],
    references: [members.id],
  }),
  snapshot: one(monthSnapshots, {
    fields: [months.id],
    references: [monthSnapshots.monthId],
  }),
  meals: many(meals),
  bazar: many(bazar),
  expenses: many(expenses),
  deposits: many(deposits),
  rents: many(rents),
  previousBalances: many(previousBalances),
}))

export const mealsRelations = relations(meals, ({ one }) => ({
  member: one(members, {
    fields: [meals.memberId],
    references: [members.id],
  }),
  month: one(months, {
    fields: [meals.monthId],
    references: [months.id],
  }),
}))

export const bazarRelations = relations(bazar, ({ one }) => ({
  member: one(members, {
    fields: [bazar.memberId],
    references: [members.id],
  }),
  month: one(months, {
    fields: [bazar.monthId],
    references: [months.id],
  }),
}))

export const expensesRelations = relations(expenses, ({ one }) => ({
  month: one(months, {
    fields: [expenses.monthId],
    references: [months.id],
  }),
  paidBy: one(members, {
    fields: [expenses.paidById],
    references: [members.id],
  }),
}))

export const depositsRelations = relations(deposits, ({ one }) => ({
  member: one(members, {
    fields: [deposits.memberId],
    references: [members.id],
  }),
  month: one(months, {
    fields: [deposits.monthId],
    references: [months.id],
  }),
}))

export const rentsRelations = relations(rents, ({ one }) => ({
  member: one(members, {
    fields: [rents.memberId],
    references: [members.id],
  }),
  month: one(months, {
    fields: [rents.monthId],
    references: [months.id],
  }),
}))

export const previousBalancesRelations = relations(previousBalances, ({ one }) => ({
  member: one(members, {
    fields: [previousBalances.memberId],
    references: [members.id],
  }),
  month: one(months, {
    fields: [previousBalances.monthId],
    references: [months.id],
  }),
}))

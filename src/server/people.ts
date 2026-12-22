import { and, eq, isNotNull, isNull, or, sql } from 'drizzle-orm'
import { members, users } from '../db/schema'

// Everyone with a login, joined to their member profile. Use `ownProfile` as the join.

export const ownProfile = and(eq(members.userId, users.id), isNull(members.deletedAt))

export const isAdmin = eq(users.role, 'ADMIN')

/** The same rule as `hasAccess`, for queries. */
export const canSignIn = and(isNull(users.deletedAt), or(isAdmin, isNotNull(members.id)), or(isNull(members.banned), eq(members.banned, false)))

/** People are shown by their member name. Admins without a profile have only a username. */
export const personName = sql<string>`COALESCE(${members.name}, ${users.username})`

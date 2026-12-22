# Mess Manager: UI/UX and feature improvement plan

Based on a read of all app source, December 2026. Mobile findings come from the CSS, not from device testing.

## How the app works

Admins create months and members, and a manager is assigned to each month. Members log meals, bazar and expenses, which the manager approves. Reports then work out the meal rate and what each member owes.

Stack: TanStack Start, React Query, Drizzle, Postgres.

## Roadmap

### Quick wins

| # | Change | Main files | Status |
|---|---|---|---|
| 1 | Remove unused scripts and the unused admin-seeding function; rotate old credentials | `src/server/auth.ts`, `scratch/` | Code done; credentials still need rotating |
| 2 | Let managers correct past meals, and admins without a member profile approve entries | `src/server/meals.ts`, `src/components/ledgers.tsx`, `src/components/meals-grid.tsx` | Done |
| 3 | Make cleared fields save, and open forms with fresh values | `src/components/ledgers.tsx`, `src/api/hooks.ts` | Done |
| 4 | Correct confirmation labels and the closed-month banner; confirm before closing a month | `src/components/confirm-dialog.tsx`, `src/routes/members.tsx`, `src/routes/months.index.tsx`, `src/routes/months.$monthId.tsx` | Done |
| 5 | Show an error with Retry when a load fails; add error and not-found pages | `src/components/query-state.tsx`, `src/router.tsx` | Done |
| 6 | Fix the "Member Entry" link and the double highlight in the navigation | `src/routes/__root.tsx` | Done |
| 7 | Make usernames case-insensitive at login and turn off auto-capitalization | `src/routes/login.tsx`, `src/server/auth.ts` | Done |
| 8 | Stop loading the full report just for the member-count badge | `src/routes/months.$monthId.tsx` | Done |

### Core upgrades

Listed in recommended order.

| # | Change | Main files | Status |
|---|---|---|---|
| 9 | Check session and role on the server for every function, use httpOnly cookies, validate input with Zod | `src/server/middleware.ts`, `src/server/session.ts`, `src/server/validation.ts`, all of `src/server/` | Done |
| 9b | Account and entry follow-ups: admin password reset, login rate limiting, entry dates inside their month, no zero amounts | `src/server/members.ts`, `src/server/auth.ts`, `src/server/validation.ts` | |
| 10 | Use one tested balance calculation everywhere (needs the decision below) | `src/server/reports.ts`, `src/server/dashboard.ts` | |
| 11 | Save a snapshot when a month closes, after checking for pending entries | `src/server/months.ts`, `src/db/schema.ts` | |
| 12 | Bulk meals: fill the month, set a day for everyone, copy the previous day | `src/server/meals.ts` (`generateMeals`), `src/components/meals-grid.tsx` | |
| 13 | New-month wizard that carries over rents, balances and credits | `src/routes/months.index.tsx`, `src/server/rents.ts`, `src/server/previousBalances.ts` | |
| 14 | Approval inbox with a count in the navigation | new `src/routes/approvals.tsx`, `src/routes/__root.tsx` | |
| 15 | Role-based dashboard: "My balance" for members, "Needs attention" for managers | `src/routes/index.tsx` | |
| 16 | Mobile day view for meals, card layouts for tables, accessible dialogs and tabs from Base UI | `src/components/meals-grid.tsx`, `src/components/reports-tab.tsx`, `src/components/ui/dialog.tsx`, `src/components/ui/tabs.tsx` | |

### Who can do what

The server enforces this on every request.

| Action | Member | Month's manager | Admin |
|---|---|---|---|
| View months, entries, members and reports | Yes | Yes | Yes |
| Add or change own meals, today onward | Needs approval | Yes | Yes |
| Add bazar and expenses | Needs approval | Yes | Yes |
| Change other meals, including past dates | No | Yes | Yes |
| Approve, reject, edit or delete entries | No | Yes | Yes |
| Add deposits, rents and previous balances | No | Yes | Yes |
| Manage members, months and managers | No | No | Yes |

Entries in a closed month can't be changed by anyone until an admin reopens it. Banned and deleted members lose access immediately.

### Long-term additions

- **Meal rules:** cutoff times, a "meal off from X to Y" option, and guest meals.
- **Sharing:** PDF or CSV statements, and reminders for dues and approvals.
- **History:** who changed what, plus restore. The database already stores most of this.
- **Trends:** meal rate and spending by month.
- **Reach:** Bangla language support and an installable phone app.
- **Engineering:** tests for the balance math, a typecheck script, and a Dockerfile that runs the current server instead of the old static site.

## Open decision

**What is the final amount a member owes?** The app shows two figures that can disagree:

- **Net Due** = billable share + previous balance + rent − deposit. It leaves out meal cost and credit for bazar or bills the member paid.
- **Balance** = bazar and bills paid − meal cost − expense share + deposit − rent. It leaves out the previous balance.

Example: a member with 2,400 in meals, a 500 bill share, 3,000 rent and a 3,500 deposit shows a Net Due of 0 and a Balance of −2,400.

Either the final figure includes everything, or food and rent are settled separately and should be labelled that way. Item 10 depends on the answer.

## Findings

### UI/UX

| Area | Problem | Where | Roadmap |
|---|---|---|---|
| Errors | Failed loads look like empty lists; no error or not-found pages | `src/api/hooks.ts`, `src/router.tsx` | 5 |
| Dashboard | 11 equal-weight cards sit above the balances; members get no "what do I owe?" view | `src/routes/index.tsx` | 15 |
| Mobile meal grid | Fixed columns take 176px, leaving room for about 1.7 members on a 375px phone; no jump to today | `src/components/meals-grid.tsx` | 16 |
| Mobile tables | The report has 14 columns and the member name scrolls out of view | `src/components/reports-tab.tsx` | 16 |
| Navigation | "Member Entry" breaks with no open month; two items highlight at once | `src/routes/__root.tsx` | 6 |
| Month selection | The chosen month is lost when changing pages | dashboard, ledger and reports routes | 15 |
| Dialogs | No Escape key, focus trap or scrolling | `src/components/ui/dialog.tsx` | 16 |
| Accessibility | Labels not linked to inputs, unnamed icon buttons, meal badges ignore the keyboard | `src/components/form-dialog.tsx`, `src/components/ledgers.tsx`, `src/components/meals-grid.tsx` | 16 |
| Wording | Ban and Unban both show a "Delete" button; technical text in the closed-month banner | `src/routes/members.tsx`, `src/routes/months.$monthId.tsx` | 4 |

### Money accuracy

| Problem | Where | Roadmap |
|---|---|---|
| Net Due and Balance can disagree | `src/server/reports.ts` | 10 |
| Closed months still change, because shares use today's active member count | `src/server/reports.ts`, `src/server/dashboard.ts` | 11 |
| Inactive members are charged a share in the member report but not the monthly report | `src/server/reports.ts` | 10 |
| Daily totals include rejected meals, grid totals include pending ones, reports count only approved ones | `src/components/meals-grid.tsx` | 10 |
| One member edit sets the whole day to pending, which shifts everyone's meal rate until approved | `src/components/meals-grid.tsx`, `src/server/meals.ts` | 12 |

### Workflow gaps

| Problem | Roadmap |
|---|---|
| Managers can't correct past meals; admins without a member profile can't approve | 2 |
| Clearing a description or "Paid by" reports success but doesn't save; add forms keep the last entry's values | 3 |
| Meals are entered one dialog at a time: 180 dialogs for six members over 30 days | 12 |
| Rents and previous balances are retyped every month, and credits can't be entered | 13 |
| Managers have to hunt for pending items | 14 |
| No admin password reset | 9b |
| Banned members can still log in | 9 |
| Bazar, expenses and deposits can be dated outside their month, and amounts can be 0 | 9b |
| Submitting the login form before the page finishes loading puts the username and password in the URL | 9 |
| Every page load logs a server/client HTML mismatch (hydration) error; the likely cause is a button nested in a button in `src/components/theme-toggle.tsx` | 16 |

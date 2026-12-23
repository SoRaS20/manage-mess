# Mess Manager: UI/UX and feature improvement plan

Based on a read of all app source, December 2026. The findings describe the app before this work, so some files they name no longer exist.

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
| 9b | Limit sign-in attempts and keep unexpected errors off the screen | `src/server/sign-in-limit.ts`, `src/server/errors.ts`, `src/start.ts` | Done |
| 9c | Keep entry dates inside their month and refuse zero amounts | `src/lib/entry-rules.ts`, `src/server/validation.ts`, `src/server/utils.ts` | Done |
| 9d | Limit how often new messes can be created | `src/server/mess.ts`, `src/server/attempts.ts` | Done |
| 9e | Admin dashboard: new managers sign up only with a username the app's admin gave them | `src/routes/admin.tsx`, `src/server/admin.ts`, `src/server/invites.ts`, `src/routes/start.tsx` | Done |
| 10 | Use one tested balance calculation everywhere | `src/server/balance.ts`, `src/server/month-balances.ts`, `src/server/reports.ts`, `src/server/dashboard.ts` | Done |
| 11 | Save a snapshot when a month closes, after checking for pending entries | `src/server/months.ts`, `src/server/month-balances.ts`, `src/db/schema.ts` | Done |
| 11b | Many messes in one app, each set up and configured by its own admin | `src/lib/mess-settings.ts`, `src/server/mess.ts`, `src/routes/start.tsx`, `src/routes/settings.tsx` | Done |
| 11c | Notifications between admins and members, with notices people have to agree to | `src/server/notify.ts`, `src/server/entry-notices.ts`, `src/lib/rules.ts`, `src/routes/notifications.tsx`, `src/components/consent-dialog.tsx` | Done |
| 11d | Messages: one group chat for the mess, and private chats between any two people | `src/server/messages.ts`, `src/server/people.ts`, `src/lib/messages.ts`, `src/routes/messages.tsx` | Done |
| 11e | Sounds for new messages and notifications, and both in the main menu | `src/lib/sounds.ts`, `src/components/alert-sounds.tsx`, `src/components/app-shell.tsx` | Done |
| 11f | Phone alerts for messages and notifications while the app is closed, and an installable app | `src/server/push.ts`, `src/server/push-subscriptions.ts`, `src/lib/device-alerts.ts`, `public/sw.js` | Done |
| 12 | Enter meals with one tap each; fill a day for everyone or copy the previous day | `src/server/meals.ts`, `src/routes/meals.tsx`, `src/components/meal-row.tsx` | Done |
| 13 | Copy rents and final balances, credits included, from last month | `src/components/member-amounts-form.tsx`, `src/server/entries.ts` | Done, as buttons in the Add form instead of a wizard |
| 14 | One list of everything waiting for approval | `src/routes/index.tsx` | Done, on Home instead of a separate page |
| 15 | Role-based Home: own balance for members, waiting entries for managers | `src/routes/index.tsx` | Done |
| 16 | Mobile day view for meals, lists instead of wide tables, accessible dialogs from Base UI | `src/routes/meals.tsx`, `src/routes/balances.tsx`, `src/components/ui/dialog.tsx` | Done |

### Who can do what

The server enforces this on every request.

| Action | Member | Month's manager | Admin |
|---|---|---|---|
| View months, entries, members and reports | Yes | Yes | Yes |
| Add or change own meals, as early as the mess requires | May need approval | Yes | Yes |
| Add bazar and expenses | If the mess allows it; may need approval | Yes | Yes |
| Change other meals, including past dates | No | Yes | Yes |
| Approve, reject, edit or delete entries | No | Yes | Yes |
| Add deposits, rents and previous balances | No | Yes | Yes |
| Manage members, admins, months, managers and settings | No | No | Yes |

Entries in a closed month can't be changed by anyone until an admin reopens it. Banned and deleted members lose access immediately.

### Long-term additions

- **Meal rules:** cutoff times, a "meal off from X to Y" option, and guest meals.
- **Sharing:** PDF or CSV statements, and reminders for dues and approvals.
- **History:** who changed what, plus restore. The database already stores most of this.
- **Trends:** meal rate and spending by month.
- **Reach:** Bangla language support.
- **Engineering:** a typecheck script, and a Dockerfile that runs the current server instead of the old static site.

## How the app is laid out

Redesigned December 2026 around the questions people open the app with.

| Page | Question it answers |
|---|---|
| Home (`/`) | What do I owe, and what is waiting for me? |
| Meals (`/meals`) | Who eats what on this day? |
| Money (`/money`) | What was spent and paid? |
| Balances (`/balances`) | Who owes what, and why? |
| Messages (`/messages`) | What are people saying, to everyone or just to me? |
| Notifications (`/notifications`) | What changed, and what do I need to agree to? |
| Members, Months, Settings, Account | Set-up, used less often |
| Start (`/start`) | Setting up a new mess, while signed out |

- The month chosen at the top applies to every page and is kept in the address (`?month=`).
- On computers every page is in the left menu. On phones the bottom bar has Home, Meals, Money and Chat, the bell is at the top, and Balances opens from Home and Money.
- **Add** opens one form for bazar, bills, deposits, rent and previous dues.
- Old addresses (`/ledger`, `/reports`, `/profile`, `/months/<id>`) redirect to the new pages.
- Words used on screen: "Bills" for expenses, "Waiting" for pending, "Mess fund" when no member paid, "Monthly bill" and "Daily cost" for billable and regular expenses.

Compared with similar apps: Splitwise opens on balances and records who paid each expense. HostelShilpo counts breakfast, lunch and dinner per member per day, and keeps fixed bills apart from the meal rate. This was based on their public pages, not hands-on use.

## Messes and their settings

One installation holds any number of messes. Users, members and months belong to a mess, and meals and money belong to it through their month. `findMonth` and `assertOwnMembers` in `src/server/utils.ts` keep messes apart, so every server function that takes a month or member ID must go through them.

- **Starting a mess:** anyone can do it at `/start`. They pick a type, which only fills in the form, adjust the settings and create their login. They become the admin, the first member and the manager of the first month.
- **Settings:** stored as one document per mess and checked by `messSettings` in `src/lib/mess-settings.ts`. They cover the currency, time zone, meal types and what each counts as, usual meals, how early meals can change, bill categories, how bills are split, rent, previous dues, approvals and what members can add.
- **Removing a meal type or bill category** hides it. Older entries keep their name and still count.
- **Changing settings** affects open months. Closed months keep the balances and meal types they closed with.
- **Forgotten passwords:** an admin can reset any other member's on the Members page, which also signs them out. An admin can't reset their own, so it is worth having two.
- **One login belongs to one mess,** and usernames are unique across all of them.

**Starting with an empty database:** run `pnpm db:push` to create the tables, then open `/start`.

**Upgrading an existing database:** run `node scripts/migrate-multi-mess.mjs "Name of your mess"` before deploying. It moves everything into the first mess, with the rules the app used to have built in, and also adds `month_snapshot`.

## Notifications and agreement

Notices appear on the Notifications page, which checks for new ones every minute while the app is open. People can also turn on phone alerts for when it's closed (see below). Nothing is sent by email or SMS. Only people with a login get them, and nobody is told about their own actions.

- **Managers and admins hear about** bazar, bills and meals waiting for approval. A member's meal changes make one notice until it is read.
- **Members hear about** entries approved, rejected, changed or deleted, deposits, rent, months closing or reopening, and changes to their role or password. Approved meals stay quiet.
- **Notices people write:** admins write to everyone or one person. Members write to all the admins at once. Conversations belong in Messages.
- **Agreement:** a notice can ask people to read and agree. It opens over the app until they answer. New members get the mess's rules this way, and everyone does when a setting changes how costs are shared (`compareRules`). A "no" is reported to the admins but doesn't undo the change.
- **"I understand" step:** closing, reopening or deleting a month, making someone an admin, and settings that change what people owe. Use `acknowledge` on `ConfirmDialog`.

`notify` runs after a change is saved and never fails it. Run `pnpm db:push` before deploying, to add the `notice` and `notification` tables.

## Messages

Every mess has one group chat, "Everyone", and each person can write privately to anyone else in the mess who has a login.

- **Privacy:** only the two people in a private chat can read it in the app. Admins get no exception. Every read goes through `readableBy` in `src/server/messages.ts`, so new queries must use it too.
- **Unread counts:** `chat_read` keeps the last message each person has read in each chat. New members can read older group messages, but those don't count as unread.
- **People who leave:** the chat with a banned or removed person stays readable, but nobody can add to it.
- **Delivery:** an open chat checks for new messages every 5 seconds, and the unread counts every 30. With the app closed, people who turned on phone alerts get one (see below).
- **Not included:** smaller groups, pictures, and editing or deleting a message.

Run `pnpm db:push` before deploying, to add the `message` and `chat_read` tables.

## Sounds

New messages and new notifications each play their own short sound, including while the chat is open. `AlertSounds` compares the newest ID with the last one it saw, so opening the app is silent. The browser makes the notes itself, so there are no audio files.

- **Turning it off:** under Account. The choice is kept on each device.
- **Only while the app is on screen.** Checking stops in a hidden tab, so the database can go to sleep. Anything missed plays once when the app is opened again.
- **Browsers block sound** until someone has clicked or typed after the page loads.

## Phone alerts

A message or notification can show an alert on a phone or computer with the app closed. Each person turns this on for each device, from Messages, Notifications or Account. On iPhones and iPads the app has to be added to the Home Screen first.

- **How it works:** the browser gives us an address at its push service (Google, Apple, Mozilla or Microsoft), kept in `push_subscription`. `pushAlert` sends to it, and `public/sw.js` shows the alert. The text is encrypted, so the push service can't read it.
- **Who gets one:** the same people who can read the message or get the notification, never the sender. Notifications send theirs from `send` in `src/server/notify.ts`, so new kinds are covered automatically.
- **Tapping one** opens the chat, or the Notifications page, which marks everything there as read. Reading in the app also clears the alert from that device.
- **Tied to the sign-in:** alerts stop on sign-out, a password reset, a ban, or after 7 days without opening the app, when the sign-in runs out.
- **Safety:** `isPushService` limits where the server will send, because the address comes from the browser.
- **In the app** the sound and count take over. iPhones show the alert anyway, because Apple requires it.
- **Failures** never affect the message or the change itself. Devices that no longer exist are removed. A stuck push service holds up sending for about 3 seconds at most.

**Set-up:** run `npx web-push generate-vapid-keys`, then set `VAPID_PUBLIC_KEY` and `VAPID_PRIVATE_KEY` in `.env` and in Vercel. Without them the option stays hidden. Keep the same keys: changing them turns alerts off on every device. Run `pnpm db:push` before deploying, to add the `push_subscription` table.

## Admin dashboard

Whoever runs the app is the **app admin**. This is separate from a mess's own admins, and it goes with a normal login. At `/admin` they give usernames to new managers and see every mess: its name, type, number of members, who runs it and how to reach them. They can't see inside another mess.

- **Signing up:** at `/start` a manager enters the username they were given, then a phone number or email and a password, then sets up the mess as before. The username has to have been given out and not be in use.
- **Reserved:** a username that was given out can't be taken by anyone else. It can be taken back until someone signs up with it.
- **Guessing:** the username is all it takes to sign up, so choose ones that are hard to guess. One internet connection gets 10 wrong tries an hour.
- **Forgotten passwords:** the app admin can set a new one for anyone who runs a mess. That person is signed out everywhere and told about it. It does mean the app admin could sign in as them, so the notice is there to make that visible.
- **Protected:** other admins in the same mess can't reset the app admin's password, or ban or delete them, because that would hand over the whole app or lock them out.
- **Choosing the app admin:** run `node scripts/make-app-admin.mjs <username>`. It can't be done from inside the app. On a new database it gives out the first username instead: sign up with it, then run the script again.

Run `pnpm db:push` before deploying, to add the `invite` table, `mess.contact` and `app_user.app_admin`. Without them nobody can sign in.

## Errors and limits

**Errors:** only a `UserError` reaches the screen as written, so throw one for anything the person can act on. Every other error is replaced with "Something went wrong. Please try again." by `hideUnexpectedErrors` in `src/start.ts`, which covers every server function. The real cause goes to the server log through `logError`, without the values from the query.

`src/start.ts` also has to list `sameSiteOnly`, which refuses calls from other websites. TanStack Start only adds that by itself when the file doesn't exist.

**Sign-in limits:** wrong passwords are counted for 15 minutes from the first one. The screen then says how long to wait.

| Counted for | Wrong tries allowed |
|---|---|
| One username from one internet connection | 5 |
| One internet connection, any username | 30 |
| One username, from anywhere | 30 |

Signing in takes its own attempt back, and people already signed in aren't affected. Names and addresses are stored only as hashes. Run `pnpm db:push` before deploying, to add the `sign_in_attempt` table: nobody can sign in without it.

**New messes:** one internet connection can create 5 in 24 hours. Mobile networks put many people behind one connection, so this isn't lower. Sign-ups that fail aren't counted. It uses the same table, through `countAttempt` in `src/server/attempts.ts`, so any new limit should too.

## What an entry has to meet

- **Amount:** a bazar, bill or deposit has to be at least 0.01. Rent or a previous due of 0 removes it.
- **Date:** it has to fall inside the entry's month, for meals too. A payment made after the month ends belongs in the month it was made, with the old balance carried over as a previous due.
- **Months:** a month that has entries can't be changed into another month, because that would leave every date outside it.

The rules are in `src/lib/entry-rules.ts`, which the form and the server both use. Older entries that break them stay as they are until someone edits them.

## How the final amount is worked out

Decided December 2026: one figure covers food, bills and rent together.

**Net due** = meal cost + expense share + rent + previous balance − bazar paid − bills paid − deposits

- Above zero, the member owes the mess. Below zero, the mess owes the member.
- Meal cost is the member's meals × (total bazar ÷ total meals). Each mess decides how much each kind of meal counts.
- Each mess chooses whether monthly bills and daily costs are split equally or by meals eaten. An equal split covers active members and anyone who left but ate that month.
- Only approved meals, bazar and expenses count.
- Closing a month saves its balances in `month_snapshot`. A closed month always shows what was saved, even if members change later.
- A month can't close while entries are waiting. Reopening it discards the saved balances and works them out again.
- Months closed before this existed are saved the first time someone opens them.


Example: 2,400 in meals, a 500 expense share, 3,000 rent and a 3,500 deposit leaves 2,400 owed.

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
| Closed months still change, because shares use today's active members | `src/server/month-balances.ts` | 11 |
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
| Banned members can still log in | 9 |
| Bazar, expenses and deposits can be dated outside their month, and amounts can be 0 | 9c |
| Submitting the login form before the page finishes loading puts the username and password in the URL | 9 |
| Every page load logs a server/client HTML mismatch (hydration) error; the likely cause is a button nested in a button in `src/components/theme-toggle.tsx` | 16 |

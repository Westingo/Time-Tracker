# Metro Time-Off Tracker

Employee sick/vacation time tracking for Metro Access Control. Replaces the
manual year-end review of time cards: the office logs time-off usage weekly,
and the system derives accurate running balances per employee.

> ## ⚠️ Sick policy is UNCONFIRMED
> Sick time is implemented as a configurable annual bank per employee
> (default **40 hours/year**, editable on each employee's page). Metro's actual
> sick policy — including **Oregon paid sick leave law** compliance (accrual of
> 1 hour per 30 worked, carryover requirements, etc.) — **must be confirmed and
> the configuration adjusted before relying on sick balances.** Vacation rules
> are confirmed; sick rules are a placeholder default.

## Business rules

- **Vacation** is granted as a lump sum on each employee's hire-date
  anniversary, based on tenure:

  | Benefit year | Vacation |
  |---|---|
  | Year 1 (first 12 months) | 0 h |
  | Year 2 | 40 h |
  | Years 3–15 | 80 h |
  | After 15 full years | 120 h |

- **Benefit years are anniversary-based** — each employee's year runs from
  their hire anniversary to the day before the next one.
- **No carryover.** Unused hours expire at the anniversary rollover.
- **Balances are derived, never stored.** Every number on screen is computed
  from the entry ledger, so editing or deleting an entry instantly corrects
  every balance, and "balance as of any past date" is always answerable.
- **Negative balances are allowed** (e.g. an approved overdraw) — they are
  flagged in red everywhere rather than blocked.
- Hours are decimal (1.5 is fine); no minimum increment.

## Setup

Requires Node.js 20+ (built on Node 24).

```
npm install
npm run db:migrate     # creates prisma/timeoff.db from migrations
npm run seed           # loads demo data (WIPES existing data — dev only!)
```

## Running

| Command | What it does |
|---|---|
| `npm run dev` | Dev server at http://localhost:3000 |
| `npm test` | Balance-engine test suite (vitest) |
| `npm run build` | Production build |
| `npm start` | Production server at http://localhost:3100 |
| `npm run seed` | Reset the database to demo data (destructive) |

## Using the app

- **Dashboard** — every active employee's current vacation/sick balance,
  tenure tier, benefit-year window, and next anniversary. Negative balances
  are flagged in red. CSV export links live here.
- **Weekly Log** — the fast path for weekly data entry: one date, a grid of
  employees, enter hours used, save. Rows that would overdraw a balance warn
  before you save. Saves are all-or-nothing.
- **Employees** — add employees (name + start date drive everything).
  Employees with history can be deactivated but never deleted.
- **Employee detail** — full history grouped by benefit year, edit/delete
  entries, "balance as of a date" lookup, and **adjustment entries** for
  historical backfill (e.g. grant +8 h vacation to correct a starting balance
  reconstructed from old time cards). Past-dated entries are allowed;
  future-dated entries are capped at 14 days out.

## Deployment on metro2020 (Windows VM, PM2)

```
git clone <repo> C:\apps\time-off-tracker
cd C:\apps\time-off-tracker
npm install
npm run db:migrate
npm run build
pm2 start ecosystem.config.js
pm2 save
```

- The app listens on **port 3100** (chosen to avoid colliding with other
  internal tools on 3000). Reach it at `http://metro2020:3100`.
- After a code update: `git pull && npm install && npm run db:migrate && npm run build && pm2 restart time-off-tracker`.
- If PM2 isn't installed yet: `npm install -g pm2`, and use
  [`pm2-installer`](https://github.com/jessety/pm2-installer) or
  `pm2-windows-startup` to make PM2 survive VM reboots.
- **Do not run `npm run seed` in production** — it wipes the database.

## Backups — read this

`prisma/timeoff.db` is a single SQLite file containing **payroll-adjacent
records** (who took leave and when). Treat it accordingly:

- Copy `prisma\timeoff.db` nightly to a network share or backup location, e.g.
  a Scheduled Task running:
  `Copy-Item C:\apps\time-off-tracker\prisma\timeoff.db \\server\backups\timeoff-$(Get-Date -Format yyyy-MM-dd).db`
- Copying the file while the app is idle is safe (SQLite journal is committed
  between requests in this single-writer app); for extra safety stop the app
  first: `pm2 stop time-off-tracker`, copy, `pm2 start time-off-tracker`.
- The database file is gitignored on purpose — never commit real employee data.

## Project layout

```
lib/accrual.ts        pure balance engine — ALL business math lives here
lib/accrual.test.ts   its test suite (npm test)
lib/balances.ts       glue: Prisma rows -> engine, CSV helpers
prisma/schema.prisma  Employee + Entry ledger (dates as ISO strings)
prisma/seed.ts        demo data covering the edge cases
app/                  Next.js pages and API routes
components/           client-side forms
ecosystem.config.js   PM2 definition for metro2020
```

See **DECISIONS.md** for every assumption and tradeoff, and **WORKLOG.md**
for the build log.

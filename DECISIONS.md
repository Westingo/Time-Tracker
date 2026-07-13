# DECISIONS

Every assumption, default, tradeoff, and deviation, with rationale. Ordered
roughly from most consequential to least.

## 1. "Year 15+" means the grant *after* 15 completed years (benefit year 16+)

The tenure table says "Years 3–15: 80 h" and "Year 15+: 120 h" — year 15
appears in both rows. I read "Year 15+" as "15 or more *completed* years of
service," so the 120 h tier first applies to the grant made on the 15th
anniversary (the start of benefit year 16). Benefit year 15 itself grants
80 h, keeping the "Years 3–15" row literally true. This is also the common
shape of real tenure policies ("after 15 years"). If Metro means the other
reading (120 h starting at the 14th anniversary), the fix is one line in
`vacationAllotmentForBenefitYear` in `lib/accrual.ts` plus its tests.

## 2. Balances derived on read, never stored (per spec) — and dates as ISO strings

The core requirement. `Entry` rows are the only facts; every balance is
computed by `lib/accrual.ts` at request time. With <25 employees and a few
hundred entries/year, recomputing on every page load is microseconds — no
caching or materialization is warranted. Related choice: all dates are stored
as ISO `YYYY-MM-DD` **strings**, not `DateTime`. Time-off dates are calendar
dates with no time-of-day; storing them as midnight timestamps invites the
classic off-by-one-day timezone bug (a date saved at UTC midnight renders as
the previous day in Pacific time). Strings compare correctly lexicographically
and the engine does its own calendar math. Rejected: Prisma `DateTime`
columns with careful UTC handling — more idiomatic, but strictly more ways to
be wrong for zero benefit here.

## 3. Adjustments are ledger entries, not employee fields

The spec asks for "starting balance adjustment" support for backfill. Rather
than a mutable `startingBalance` column on Employee, adjustments are entries
(`kind: "ADJUSTMENT"`, signed hours, dated, with a note). This keeps
everything in one auditable ledger, makes adjustments benefit-year-scoped
(they expire at rollover like everything else, consistent with no-carryover),
and answers "why is this balance what it is" from the history view alone.
Rejected: a per-employee balance-override field — simpler to enter but
invisible in history and ambiguous across year rollovers.

## 4. Sick time: flat per-employee annual bank, default 40 h, granted from day 1

Policy is unconfirmed, so the implementation is the cheapest thing that is
plausibly right and easy to change: each employee has a `sickHoursPerYear`
number (default 40, editable in the UI), granted in full at the start of every
benefit year including year 1. Prominent warnings in the README, the schema,
and the add-employee form say the real policy (and Oregon paid sick leave law,
which mandates accrual-based earning and carryover) must be confirmed.
Rejected: implementing Oregon-style accrual (1 h per 30 h worked) — impossible
without hours-worked data, which this app deliberately doesn't collect in v1.

## 5. Anniversary-based benefit year, lump-sum grant, no carryover, tier change at next anniversary

All four were directed by the handoff spec; recorded here because they
interact: an employee crossing a tenure tier mid-calendar-year sees the new
allotment only when their benefit year rolls over, and any unused hours from
the old year vanish at that same instant. The UI states the no-carryover rule
on the dashboard, the footer, and the README so nobody is surprised in
December.

## 6. Feb 29 hires: anniversary is Mar 1 in non-leap years

A Feb 29 anniversary doesn't exist three years out of four. I chose Mar 1
(the day after Feb 28) over Feb 28 because it matches plain date arithmetic
("one year after Feb 29" rolls forward) and guarantees the employee has had a
full 365/366 days of service before each grant. Consequence: benefit years
for a leap-day hire run Mar 1 → end of Feb. Covered explicitly by tests and
by Elena Marsh in the seed data. The alternative (Feb 28) would grant one day
early — either is defensible; this one is implemented and documented.

## 7. Negative balances allowed, loudly flagged (per spec)

Never blocked. Flagged four ways: red bold value with ⚠ on the dashboard and
detail page, a banner listing negative-balance employees at the top of the
dashboard, a red callout on the affected employee's page, and a pre-save
warning in the weekly log the moment typed hours would overdraw the remaining
balance.

## 8. Validation rules

- **No entries before the employee's start date** — blocked (hard error).
- **Usage hours must be > 0**; adjustments may be negative but not zero.
- **Future dates: blocked beyond 14 days out.** Weekly entry means dates are
  normally in the past; 14 days allows logging pre-approved upcoming time off
  without letting a 2062 typo silently poison balances. Warn-only was
  considered, but with a single low-friction rule, blocking is safer and the
  error message says exactly why.
- **Past dates: unlimited** (required for historical backfill).
- **|hours| capped at 500** per entry — a fat-finger guard (a year of
  full-time work is ~2080 h; no single time-off entry approaches 500).
- **Batch saves are all-or-nothing** — if any row of a weekly log fails
  validation, nothing is written. Partial writes would be worse to clean up
  than resubmitting one form.
- **Start date edits cannot move past the employee's earliest entry**, which
  would orphan history into a nonexistent benefit year.
- **Future start dates are allowed** (entering a new hire before day one).

## 9. Employees with history can never be hard-deleted (per spec)

`DELETE /api/employees/:id` returns 409 if any entries exist; the UI only
offers Delete for zero-history employees (typo cleanup) and offers
Deactivate otherwise. Inactive employees leave the dashboard and weekly log
but keep their detail page and appear (greyed) in the employee list.

## 10. Stack details within the mandated Next.js + Prisma + SQLite

- **Hand-rolled scaffold instead of `create-next-app`**: the working
  directory ("time tracker", with a space) is an invalid npm package name,
  which create-next-app refuses. Hand-rolling also avoids Tailwind/ESLint
  boilerplate churn. Same resulting architecture (App Router, TypeScript).
- **Client components + JSON API routes instead of server actions** for
  mutations: the API surface is explicit and curl-testable (the smoke tests
  exercised it directly), and CSV export needs route handlers anyway. Server
  actions would work; this is easier to reason about and debug for a
  maintainer.
- **Plain CSS, no Tailwind/component library** — one small stylesheet, no
  build-time dependency, fine for an internal tool this size.
- **Vitest** for tests: zero-config TypeScript, fast. The engine is the only
  thing unit-tested (per spec); routes/UI were verified by build + live smoke
  test rather than a browser-test dependency like Playwright — deliberate
  scope control for a v1 internal tool.
- **Port 3100 in production** to avoid colliding with other internal tools
  commonly on 3000 (dev stays on 3000).
- **No `.env`**: the SQLite path lives in `schema.prisma` (`file:./timeoff.db`).
  There are no secrets; introducing env plumbing would add setup steps for
  nothing. The DB file itself is gitignored.

## 11. Rounding: display-level, 2 decimals

Hours are floats; sums like 0.1 + 0.2 produce float noise, so every computed
balance is rounded to 2 decimals (`round2`). True fixed-point (storing
quarter-hours as integers) was rejected as over-engineering for hand-entered
weekly values.

## 12. Seed data is destructive and clearly marked

`npm run seed` wipes and recreates — correct for demos/dev, dangerous in
production; warned in the seed file header and README. Demo cast covers every
interesting case: first-year (0 vacation), year 2→3 tier boundary, 15+
veteran, negative balance, leap-day hire with a backfill adjustment, and a
deactivated employee with history.

## 13. Git identity

No global git identity existed on this machine, so the repo has a local
`user.name`/`user.email` set from the session's user (Westin,
westingonrowski46@gmail.com). Adjust with `git config` if wrong.

## Considered and rejected / future work

- **Auth, PTO approval workflow, timecard import, notifications, payroll
  integration, mobile UI** — explicitly out of scope per the handoff
  guardrails. Natural v2 candidates: timecard CSV import and read-only
  auth if the app ever leaves the office network.
- **Stored/materialized balances or accrual snapshot rows** — violates the
  derived-only requirement and adds cache-invalidation risk for zero
  performance need at this scale.
- **Calendar-year benefit years** — simpler mentally, but contradicts the
  tenure table being keyed to start dates; spec directed anniversary-based.
- **Monthly/prorated vacation accrual** — spec directed lump-sum on
  anniversary.
- **Enforced entry increments (15/30 min)** — spec said no minimum increment.
- **Multi-entry date ranges ("Mon–Wed vacation")** — the weekly-log grid
  covers the common case; ranges add UI complexity for marginal gain. Enter
  one row per day or one row for the week's total, as the office prefers.

# WORKLOG

Build log — 2026-07-13, single session, autonomous build per handoff spec.

## Build order

1. **Environment check** — Node 24.13, npm 11.6, empty directory, no git repo.
   `git init`; no global git identity existed, set repo-local identity.
2. **Scaffold** — hand-rolled instead of `create-next-app` because the folder
   name ("time tracker", contains a space) is an invalid npm package name,
   which create-next-app rejects. Wrote package.json, tsconfig, next/vitest
   configs, .gitignore; ran `npm install` in the background while writing code.
3. **Prisma schema** — Employee + Entry ledger. Decided early to store dates
   as ISO strings (see DECISIONS #2) and to model backfill adjustments as
   ledger entries (DECISIONS #3), which shaped everything downstream.
4. **Pure engine first** (`lib/accrual.ts`) + full test suite before any UI:
   tenure tiers, anniversary windowing, Feb 29 handling, as-of balances,
   validation. 49 tests, all green on first run.
5. **Migration + seed** — demo cast covering the spec's required edge cases.
6. **API routes** — employee CRUD (409 on deleting history), batch entry
   create (all-or-nothing), entry edit/delete, two CSV exports.
7. **UI** — dashboard, weekly log grid with live overdraw warnings, employee
   management, employee detail (history by benefit year, as-of lookup,
   adjustment form, edit/deactivate). Plain CSS.
8. **Production build + live smoke test** — built, ran `npm start`, and
   exercised every page and API guard with real HTTP requests (see below).
9. **Deployment + docs** — PM2 ecosystem config, README, DECISIONS, this file.
10. **Final reseed** so the checked-out repo starts with clean demo data.

## Things that went wrong and fixes

- **`prisma migrate dev` exited 1** — it auto-runs the configured seed
  command, and `prisma/seed.ts` didn't exist yet. The migration itself had
  already applied cleanly (verified with `prisma migrate status`); writing
  the seed script resolved it. No harm, just ordering.
- **Named export in a route file** — I initially exported a validation helper
  from `app/api/employees/route.ts`; Next.js route modules may only export
  HTTP methods. Caught immediately after writing it, made it module-private.
- **PowerShell quoting during smoke tests** — inline `npx tsx -e` scripts kept
  getting mangled (`$disconnect` interpolated, inner quotes stripped), and a
  script placed in the session scratchpad couldn't resolve `@prisma/client`
  (outside the project's node_modules). Fixed by writing the helper script
  inside the project directory, running it, then deleting it. Tooling
  friction only — no app changes.
- **Trailing-slash redirects (308) during one smoke-test round** were my test
  URLs hitting a stale variable, not an app bug; retested cleanly.

## Verification summary

- `npm test` — 49/49 passing (engine: tiers, windows, leap years, tier
  transitions, as-of balances, negative math, validation).
- `npm run build` — clean production build, all routes compile.
- Live smoke test against `npm start`:
  - All four pages render with seeded data; Dana Whitfield's −8 h shows the
    red negative flag; inactive Frank Odum listed correctly.
  - Balances CSV verified by hand against the tenure table (including the
    leap-day hire's Mar 1 benefit year and the +8 adjustment math).
  - Validation guards return 400 with human-readable messages: entry before
    start date, zero hours, >14 days future, bad type, malformed date.
  - Batch save is all-or-nothing (one bad row blocks the batch).
  - Deleting an employee with history returns 409; without history, succeeds.
  - Entry PATCH/DELETE round-trip works; deleted entry 404s on second delete.
- Database reseeded to pristine demo state after testing.

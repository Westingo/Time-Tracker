/**
 * Pure accrual/balance engine for the Metro Access Control time-off tracker.
 *
 * NO framework, database, or HTTP dependencies — everything here is a pure
 * function over plain data, so it can be tested exhaustively in isolation.
 *
 * DATE CONVENTION: every date in this module is an ISO calendar-date string
 * "YYYY-MM-DD". There are no Date objects at module boundaries and no
 * timezone math anywhere. Comparisons are lexicographic (valid for ISO dates).
 *
 * BUSINESS RULES (see DECISIONS.md for rationale on anything not in the spec):
 *  - Benefit year is anniversary-based: each employee's year runs from their
 *    hire-date anniversary to the day before the next one.
 *  - Vacation is granted as a lump sum on the anniversary. Tenure table:
 *      benefit year 1 (first 12 months) ..... 0 h
 *      benefit year 2 ....................... 40 h
 *      benefit years 3–15 ................... 80 h
 *      benefit year 16+ (15+ full years) .... 120 h
 *  - Sick time: configurable annual bank per employee (default 40 h),
 *    granted on the same anniversary schedule. POLICY UNCONFIRMED — see README.
 *  - No carryover: unused hours expire at the anniversary rollover.
 *  - Balances are DERIVED, never stored:
 *      balance = allotment for the benefit year containing asOf
 *              + adjustments dated within that year up to asOf
 *              - usage dated within that year up to asOf
 *  - Negative balances are allowed (flagged in the UI, never blocked here).
 *  - Feb 29 hires: in non-leap years the anniversary falls on Mar 1
 *    (the day after Feb 28), matching plain date arithmetic.
 */

export type TimeOffType = "VACATION" | "SICK";
export type EntryKind = "USAGE" | "ADJUSTMENT";

/** The subset of an entry the engine needs. */
export interface LedgerEntry {
  date: string; // ISO "YYYY-MM-DD"
  type: TimeOffType;
  kind: EntryKind;
  hours: number; // USAGE: positive hours used. ADJUSTMENT: signed hours added to the balance.
}

/** The subset of an employee the engine needs. */
export interface EmployeeLike {
  startDate: string; // ISO "YYYY-MM-DD"
  sickHoursPerYear: number;
}

export interface BenefitYear {
  /** 1-based: year 1 is the first 12 months of employment. */
  index: number;
  /** First day of the benefit year (inclusive), ISO date. */
  start: string;
  /** Last day of the benefit year (inclusive), ISO date. */
  end: string;
}

export interface Balance {
  allotment: number;
  adjustments: number;
  used: number;
  remaining: number;
}

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function isValidIsoDate(s: string): boolean {
  if (!ISO_DATE_RE.test(s)) return false;
  const [y, m, d] = s.split("-").map(Number);
  if (m < 1 || m > 12 || d < 1) return false;
  return d <= daysInMonth(y, m);
}

function daysInMonth(year: number, month: number): number {
  // month is 1-based
  return [31, isLeapYear(year) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
}

export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

function parts(iso: string): [number, number, number] {
  const [y, m, d] = iso.split("-").map(Number);
  return [y, m, d];
}

function toIso(y: number, m: number, d: number): string {
  return `${String(y).padStart(4, "0")}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

/**
 * The anniversary of `startDate` in calendar year `year`.
 * Feb 29 start dates roll to Mar 1 in non-leap years.
 */
export function anniversaryInYear(startDate: string, year: number): string {
  const [, m, d] = parts(startDate);
  if (m === 2 && d === 29 && !isLeapYear(year)) return toIso(year, 3, 1);
  return toIso(year, m, d);
}

/** The day before an ISO date. */
export function previousDay(iso: string): string {
  let [y, m, d] = parts(iso);
  d -= 1;
  if (d < 1) {
    m -= 1;
    if (m < 1) {
      m = 12;
      y -= 1;
    }
    d = daysInMonth(y, m);
  }
  return toIso(y, m, d);
}

/**
 * The benefit year containing `asOf` for an employee hired on `startDate`.
 * Throws if asOf is before startDate (no benefit year exists yet).
 */
export function benefitYearFor(startDate: string, asOf: string): BenefitYear {
  if (asOf < startDate) {
    throw new RangeError(`asOf ${asOf} is before start date ${startDate}`);
  }
  const [startYear] = parts(startDate);
  const [asOfYear] = parts(asOf);
  // The benefit year containing asOf starts at the anniversary in asOfYear
  // if that anniversary has passed (or is today), otherwise the one in asOfYear - 1.
  let annThisYear = anniversaryInYear(startDate, asOfYear);
  let yearStart: string;
  let index: number;
  if (asOf >= annThisYear) {
    yearStart = annThisYear;
    index = asOfYear - startYear + 1;
  } else {
    yearStart = anniversaryInYear(startDate, asOfYear - 1);
    index = asOfYear - 1 - startYear + 1;
  }
  const nextStart = anniversaryInYear(startDate, parts(yearStart)[0] + 1);
  return { index, start: yearStart, end: previousDay(nextStart) };
}

/** Completed full years of service as of a date (0 during the first year). */
export function yearsOfServiceCompleted(startDate: string, asOf: string): number {
  return benefitYearFor(startDate, asOf).index - 1;
}

/**
 * Vacation hours granted at the start of a given benefit year (1-based index).
 *   year 1 → 0, year 2 → 40, years 3–15 → 80, year 16+ → 120.
 * "Year 15+" in the policy table is read as "15+ completed years of service",
 * i.e. the grant on the 15th anniversary and later (benefit year 16 onward).
 */
export function vacationAllotmentForBenefitYear(index: number): number {
  if (index < 1) throw new RangeError(`benefit year index must be >= 1, got ${index}`);
  if (index === 1) return 0;
  if (index === 2) return 40;
  if (index <= 15) return 80;
  return 120;
}

/** Human-readable tenure tier label for the dashboard. */
export function tierLabel(index: number): string {
  if (index === 1) return "Year 1 (no vacation)";
  if (index === 2) return "Year 2 (40 h)";
  if (index <= 15) return `Years 3–15 (80 h)`;
  return "15+ years (120 h)";
}

/** Next anniversary date strictly after `asOf`. */
export function nextAnniversary(startDate: string, asOf: string): string {
  const [asOfYear] = parts(asOf);
  const annThisYear = anniversaryInYear(startDate, asOfYear);
  if (annThisYear > asOf) return annThisYear;
  return anniversaryInYear(startDate, asOfYear + 1);
}

/** Annual allotment for a given type in a given benefit year. */
export function allotmentFor(
  employee: EmployeeLike,
  type: TimeOffType,
  benefitYearIndex: number
): number {
  if (type === "VACATION") return vacationAllotmentForBenefitYear(benefitYearIndex);
  // Sick bank is flat per year from year 1. Policy unconfirmed — see README.
  return employee.sickHoursPerYear;
}

/**
 * Derived balance for one type as of a date.
 * Counts entries dated within the benefit year containing `asOf`, up to and
 * including `asOf`. Entries after `asOf` (even in the same benefit year) are
 * excluded, so "balance as of July 1" is answerable retroactively.
 */
export function balanceAsOf(
  employee: EmployeeLike,
  entries: LedgerEntry[],
  type: TimeOffType,
  asOf: string
): Balance {
  const year = benefitYearFor(employee.startDate, asOf);
  const allotment = allotmentFor(employee, type, year.index);
  let used = 0;
  let adjustments = 0;
  for (const e of entries) {
    if (e.type !== type) continue;
    if (e.date < year.start || e.date > asOf) continue;
    if (e.kind === "ADJUSTMENT") adjustments += e.hours;
    else used += e.hours;
  }
  return {
    allotment,
    adjustments: round2(adjustments),
    used: round2(used),
    remaining: round2(allotment + adjustments - used),
  };
}

/** Group entries by the benefit year they fall in (for the history view). */
export function groupEntriesByBenefitYear(
  startDate: string,
  entries: LedgerEntry[]
): Map<number, { year: BenefitYear; entries: LedgerEntry[] }> {
  const groups = new Map<number, { year: BenefitYear; entries: LedgerEntry[] }>();
  for (const e of entries) {
    if (e.date < startDate) continue; // shouldn't exist; validation blocks these
    const year = benefitYearFor(startDate, e.date);
    let g = groups.get(year.index);
    if (!g) {
      g = { year, entries: [] };
      groups.set(year.index, g);
    }
    g.entries.push(e);
  }
  return groups;
}

/** Avoid floating-point noise like 39.999999999999996 in displayed balances. */
export function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export interface EntryValidationInput {
  date: string;
  type: string;
  kind: string;
  hours: number;
  employeeStartDate: string;
  /** "today" injected by the caller so this stays pure/testable. */
  today: string;
}

/** How far in the future an entry may be dated. Two weeks covers pre-approved upcoming time off. */
export const FUTURE_ENTRY_LIMIT_DAYS = 14;

/**
 * Validate an entry. Returns a list of error strings — empty means valid.
 * Note: overdrawing a balance is deliberately NOT an error (negative balances
 * are allowed and flagged in the UI instead).
 */
export function validateEntry(input: EntryValidationInput): string[] {
  const errors: string[] = [];
  if (!isValidIsoDate(input.date)) errors.push(`Invalid date: ${input.date}`);
  if (input.type !== "VACATION" && input.type !== "SICK")
    errors.push(`Invalid type: ${input.type}`);
  if (input.kind !== "USAGE" && input.kind !== "ADJUSTMENT")
    errors.push(`Invalid kind: ${input.kind}`);
  if (!Number.isFinite(input.hours)) {
    errors.push("Hours must be a number");
  } else if (input.kind === "USAGE" && input.hours <= 0) {
    errors.push("Hours must be greater than zero");
  } else if (input.kind === "ADJUSTMENT" && input.hours === 0) {
    errors.push("Adjustment hours cannot be zero");
  } else if (Math.abs(input.hours) > 500) {
    errors.push("Hours value is implausibly large (max 500)");
  }
  if (isValidIsoDate(input.date)) {
    if (input.date < input.employeeStartDate)
      errors.push(
        `Date ${input.date} is before the employee's start date (${input.employeeStartDate})`
      );
    if (input.date > addDays(input.today, FUTURE_ENTRY_LIMIT_DAYS))
      errors.push(
        `Date ${input.date} is more than ${FUTURE_ENTRY_LIMIT_DAYS} days in the future`
      );
  }
  return errors;
}

/** Add n days to an ISO date (n >= 0). */
export function addDays(iso: string, n: number): string {
  let [y, m, d] = parts(iso);
  d += n;
  while (d > daysInMonth(y, m)) {
    d -= daysInMonth(y, m);
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
  }
  return toIso(y, m, d);
}

/** Today's date as an ISO string in the server's local timezone. */
export function todayIso(now: Date = new Date()): string {
  return toIso(now.getFullYear(), now.getMonth() + 1, now.getDate());
}

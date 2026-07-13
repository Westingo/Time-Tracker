/**
 * Server-side glue between Prisma rows and the pure accrual engine.
 * All actual math lives in lib/accrual.ts; this file only shapes data.
 */
import type { Employee, Entry } from "@prisma/client";
import {
  balanceAsOf,
  benefitYearFor,
  nextAnniversary,
  tierLabel,
  todayIso,
  type Balance,
  type LedgerEntry,
  type TimeOffType,
} from "./accrual";

export interface EmployeeBalanceSummary {
  id: number;
  name: string;
  startDate: string;
  active: boolean;
  sickHoursPerYear: number;
  benefitYearIndex: number;
  benefitYearStart: string;
  benefitYearEnd: string;
  tier: string;
  nextAnniversary: string;
  vacation: Balance;
  sick: Balance;
}

export function toLedger(entries: Entry[]): LedgerEntry[] {
  return entries.map((e) => ({
    date: e.date,
    type: e.type as TimeOffType,
    kind: e.kind as LedgerEntry["kind"],
    hours: e.hours,
  }));
}

/**
 * Full summary for one employee as of a date. Returns null if `asOf` is
 * before the employee's start date (they have no benefit year yet).
 */
export function summarize(
  employee: Employee & { entries: Entry[] },
  asOf: string = todayIso()
): EmployeeBalanceSummary | null {
  if (asOf < employee.startDate) return null;
  const ledger = toLedger(employee.entries);
  const year = benefitYearFor(employee.startDate, asOf);
  return {
    id: employee.id,
    name: employee.name,
    startDate: employee.startDate,
    active: employee.active,
    sickHoursPerYear: employee.sickHoursPerYear,
    benefitYearIndex: year.index,
    benefitYearStart: year.start,
    benefitYearEnd: year.end,
    tier: tierLabel(year.index),
    nextAnniversary: nextAnniversary(employee.startDate, asOf),
    vacation: balanceAsOf(employee, ledger, "VACATION", asOf),
    sick: balanceAsOf(employee, ledger, "SICK", asOf),
  };
}

/** RFC-4180-enough CSV escaping: quote when the value needs it. */
export function csvCell(value: string | number | null | undefined): string {
  const s = value == null ? "" : String(value);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCsv(header: string[], rows: (string | number | null | undefined)[][]): string {
  return [header, ...rows].map((r) => r.map(csvCell).join(",")).join("\r\n") + "\r\n";
}

import { describe, it, expect } from "vitest";
import {
  addDays,
  anniversaryInYear,
  balanceAsOf,
  benefitYearFor,
  groupEntriesByBenefitYear,
  isLeapYear,
  isValidIsoDate,
  nextAnniversary,
  previousDay,
  round2,
  tierLabel,
  todayIso,
  vacationAllotmentForBenefitYear,
  validateEntry,
  yearsOfServiceCompleted,
  type EmployeeLike,
  type LedgerEntry,
} from "./accrual";

const emp = (startDate: string, sickHoursPerYear = 40): EmployeeLike => ({
  startDate,
  sickHoursPerYear,
});

const use = (date: string, type: "VACATION" | "SICK", hours: number): LedgerEntry => ({
  date,
  type,
  kind: "USAGE",
  hours,
});

const adj = (date: string, type: "VACATION" | "SICK", hours: number): LedgerEntry => ({
  date,
  type,
  kind: "ADJUSTMENT",
  hours,
});

describe("vacationAllotmentForBenefitYear (tenure tiers)", () => {
  it("grants 0 hours in benefit year 1", () => {
    expect(vacationAllotmentForBenefitYear(1)).toBe(0);
  });
  it("grants 40 hours in benefit year 2", () => {
    expect(vacationAllotmentForBenefitYear(2)).toBe(40);
  });
  it("grants 80 hours in benefit years 3 through 15", () => {
    expect(vacationAllotmentForBenefitYear(3)).toBe(80);
    expect(vacationAllotmentForBenefitYear(10)).toBe(80);
    expect(vacationAllotmentForBenefitYear(15)).toBe(80);
  });
  it("grants 120 hours from benefit year 16 (15+ completed years)", () => {
    expect(vacationAllotmentForBenefitYear(16)).toBe(120);
    expect(vacationAllotmentForBenefitYear(30)).toBe(120);
  });
  it("rejects invalid indexes", () => {
    expect(() => vacationAllotmentForBenefitYear(0)).toThrow(RangeError);
  });
});

describe("benefitYearFor (anniversary-year windowing)", () => {
  it("first benefit year runs from start date to day before first anniversary", () => {
    const y = benefitYearFor("2025-03-10", "2025-06-01");
    expect(y).toEqual({ index: 1, start: "2025-03-10", end: "2026-03-09" });
  });
  it("the anniversary day itself starts the new benefit year", () => {
    const y = benefitYearFor("2023-03-10", "2026-03-10");
    expect(y.index).toBe(4);
    expect(y.start).toBe("2026-03-10");
    expect(y.end).toBe("2027-03-09");
  });
  it("the day before the anniversary is the last day of the old year", () => {
    const y = benefitYearFor("2023-03-10", "2026-03-09");
    expect(y.index).toBe(3);
    expect(y.start).toBe("2025-03-10");
    expect(y.end).toBe("2026-03-09");
  });
  it("handles a hire date late in the calendar year across Jan 1", () => {
    const y = benefitYearFor("2024-12-15", "2025-02-01");
    expect(y).toEqual({ index: 1, start: "2024-12-15", end: "2025-12-14" });
  });
  it("start date itself is day one of benefit year 1", () => {
    const y = benefitYearFor("2025-07-01", "2025-07-01");
    expect(y.index).toBe(1);
    expect(y.start).toBe("2025-07-01");
  });
  it("throws for dates before the start date", () => {
    expect(() => benefitYearFor("2025-07-01", "2025-06-30")).toThrow(RangeError);
  });
});

describe("leap-year start dates (Feb 29 hires)", () => {
  it("anniversary falls on Mar 1 in non-leap years", () => {
    expect(anniversaryInYear("2024-02-29", 2025)).toBe("2025-03-01");
    expect(anniversaryInYear("2024-02-29", 2026)).toBe("2026-03-01");
  });
  it("anniversary falls on Feb 29 in leap years", () => {
    expect(anniversaryInYear("2024-02-29", 2028)).toBe("2028-02-29");
  });
  it("benefit year windows are correct around a Feb 29 start", () => {
    // Year 1: 2024-02-29 .. 2025-02-28 (day before Mar 1 anniversary)
    const y1 = benefitYearFor("2024-02-29", "2024-06-01");
    expect(y1).toEqual({ index: 1, start: "2024-02-29", end: "2025-02-28" });
    // Year 2: 2025-03-01 .. 2026-02-28
    const y2 = benefitYearFor("2024-02-29", "2025-03-01");
    expect(y2).toEqual({ index: 2, start: "2025-03-01", end: "2026-02-28" });
    // Feb 28 in the following non-leap year still belongs to year 1
    expect(benefitYearFor("2024-02-29", "2025-02-28").index).toBe(1);
    // Leap year again: year 5 starts on the true Feb 29
    const y5 = benefitYearFor("2024-02-29", "2028-02-29");
    expect(y5.index).toBe(5);
    expect(y5.start).toBe("2028-02-29");
    expect(y5.end).toBe("2029-02-28");
  });
  it("isLeapYear handles century rules", () => {
    expect(isLeapYear(2024)).toBe(true);
    expect(isLeapYear(2100)).toBe(false);
    expect(isLeapYear(2000)).toBe(true);
    expect(isLeapYear(2025)).toBe(false);
  });
});

describe("yearsOfServiceCompleted", () => {
  it("is 0 during the first year and increments on each anniversary", () => {
    expect(yearsOfServiceCompleted("2020-05-01", "2020-05-01")).toBe(0);
    expect(yearsOfServiceCompleted("2020-05-01", "2021-04-30")).toBe(0);
    expect(yearsOfServiceCompleted("2020-05-01", "2021-05-01")).toBe(1);
    expect(yearsOfServiceCompleted("2020-05-01", "2026-07-13")).toBe(6);
  });
});

describe("nextAnniversary", () => {
  it("returns this calendar year's anniversary when still ahead", () => {
    expect(nextAnniversary("2020-09-15", "2026-07-13")).toBe("2026-09-15");
  });
  it("returns next calendar year's when this year's has passed", () => {
    expect(nextAnniversary("2020-03-15", "2026-07-13")).toBe("2027-03-15");
  });
  it("the anniversary day itself points to next year (strictly after)", () => {
    expect(nextAnniversary("2020-07-13", "2026-07-13")).toBe("2027-07-13");
  });
  it("Feb 29 start: next anniversary is Mar 1 in non-leap years", () => {
    expect(nextAnniversary("2024-02-29", "2026-07-13")).toBe("2027-03-01");
    expect(nextAnniversary("2024-02-29", "2027-12-01")).toBe("2028-02-29");
  });
});

describe("tier transitions at the anniversary", () => {
  const e = emp("2024-04-01"); // year 2 began 2025-04-01, year 3 begins 2026-04-01
  it("year 2 allotment (40) applies until the day before the 2nd anniversary", () => {
    expect(balanceAsOf(e, [], "VACATION", "2026-03-31").allotment).toBe(40);
  });
  it("year 3 allotment (80) applies from the 2nd anniversary", () => {
    expect(balanceAsOf(e, [], "VACATION", "2026-04-01").allotment).toBe(80);
  });
  it("year-15 to 16 transition: 80 → 120 on the 15th anniversary", () => {
    const vet = emp("2011-04-01");
    expect(balanceAsOf(vet, [], "VACATION", "2026-03-31").allotment).toBe(80);
    expect(balanceAsOf(vet, [], "VACATION", "2026-04-01").allotment).toBe(120);
  });
});

describe("balanceAsOf", () => {
  const e = emp("2023-06-01"); // benefit year 4 (80 h vacation) starts 2026-06-01
  it("subtracts usage within the current benefit year", () => {
    const entries = [use("2026-06-10", "VACATION", 8), use("2026-06-20", "VACATION", 4.5)];
    const b = balanceAsOf(e, entries, "VACATION", "2026-07-01");
    expect(b).toEqual({ allotment: 80, adjustments: 0, used: 12.5, remaining: 67.5 });
  });
  it("ignores entries from a prior benefit year (no carryover of usage)", () => {
    const entries = [use("2026-05-30", "VACATION", 40), use("2026-06-10", "VACATION", 8)];
    const b = balanceAsOf(e, entries, "VACATION", "2026-07-01");
    expect(b.used).toBe(8);
    expect(b.remaining).toBe(72);
  });
  it("unused hours expire at rollover (no carryover)", () => {
    // Used nothing all of year 3 — year 4 balance is exactly the new allotment.
    const b = balanceAsOf(e, [], "VACATION", "2026-06-01");
    expect(b.remaining).toBe(80);
  });
  it("excludes entries dated after asOf, so historical balances are answerable", () => {
    const entries = [use("2026-06-10", "VACATION", 8), use("2026-06-25", "VACATION", 16)];
    expect(balanceAsOf(e, entries, "VACATION", "2026-06-15").remaining).toBe(72);
    expect(balanceAsOf(e, entries, "VACATION", "2026-06-30").remaining).toBe(56);
  });
  it("tracks sick separately from vacation", () => {
    const entries = [use("2026-06-10", "VACATION", 8), use("2026-06-11", "SICK", 6)];
    expect(balanceAsOf(e, entries, "SICK", "2026-07-01")).toEqual({
      allotment: 40,
      adjustments: 0,
      used: 6,
      remaining: 34,
    });
    expect(balanceAsOf(e, entries, "VACATION", "2026-07-01").used).toBe(8);
  });
  it("uses the per-employee sick bank", () => {
    const b = balanceAsOf(emp("2023-06-01", 56), [], "SICK", "2026-07-01");
    expect(b.allotment).toBe(56);
  });
  it("goes negative when usage exceeds allotment", () => {
    const entries = [use("2026-06-10", "VACATION", 90)];
    const b = balanceAsOf(e, entries, "VACATION", "2026-07-01");
    expect(b.remaining).toBe(-10);
  });
  it("first-year employee has 0 vacation, so any usage is negative", () => {
    const rookie = emp("2026-02-01");
    const b = balanceAsOf(rookie, [use("2026-06-10", "VACATION", 8)], "VACATION", "2026-07-01");
    expect(b.allotment).toBe(0);
    expect(b.remaining).toBe(-8);
  });
  it("adjustments add to the balance (positive and negative)", () => {
    const entries = [
      adj("2026-06-05", "VACATION", 12), // starting-balance correction
      adj("2026-06-06", "VACATION", -2),
      use("2026-06-10", "VACATION", 8),
    ];
    const b = balanceAsOf(e, entries, "VACATION", "2026-07-01");
    expect(b).toEqual({ allotment: 80, adjustments: 10, used: 8, remaining: 82 });
  });
  it("handles decimal hours without floating-point noise", () => {
    const entries = [
      use("2026-06-10", "VACATION", 0.1),
      use("2026-06-11", "VACATION", 0.2),
    ];
    expect(balanceAsOf(e, entries, "VACATION", "2026-07-01").used).toBe(0.3);
    expect(balanceAsOf(e, entries, "VACATION", "2026-07-01").remaining).toBe(79.7);
  });
});

describe("groupEntriesByBenefitYear", () => {
  it("buckets entries into the right benefit years", () => {
    const entries = [
      use("2025-07-01", "VACATION", 8), // year 3 (2025-06-01..2026-05-31)
      use("2026-06-10", "SICK", 4), // year 4
      use("2026-05-31", "VACATION", 2), // last day of year 3
    ];
    const groups = groupEntriesByBenefitYear("2023-06-01", entries);
    expect([...groups.keys()].sort()).toEqual([3, 4]);
    expect(groups.get(3)!.entries).toHaveLength(2);
    expect(groups.get(4)!.entries).toHaveLength(1);
    expect(groups.get(3)!.year.end).toBe("2026-05-31");
  });
});

describe("validateEntry", () => {
  const base = {
    date: "2026-07-10",
    type: "VACATION",
    kind: "USAGE",
    hours: 8,
    employeeStartDate: "2024-01-15",
    today: "2026-07-13",
  };
  it("accepts a normal entry", () => {
    expect(validateEntry(base)).toEqual([]);
  });
  it("accepts decimal hours", () => {
    expect(validateEntry({ ...base, hours: 1.5 })).toEqual([]);
  });
  it("rejects zero or negative usage hours", () => {
    expect(validateEntry({ ...base, hours: 0 })).not.toEqual([]);
    expect(validateEntry({ ...base, hours: -4 })).not.toEqual([]);
  });
  it("allows negative adjustment hours but not zero", () => {
    expect(validateEntry({ ...base, kind: "ADJUSTMENT", hours: -4 })).toEqual([]);
    expect(validateEntry({ ...base, kind: "ADJUSTMENT", hours: 0 })).not.toEqual([]);
  });
  it("rejects dates before the employee's start date", () => {
    expect(validateEntry({ ...base, date: "2024-01-14" })).not.toEqual([]);
    expect(validateEntry({ ...base, date: "2024-01-15" })).toEqual([]); // start date itself ok
  });
  it("allows past dates for historical backfill", () => {
    expect(validateEntry({ ...base, date: "2025-01-03" })).toEqual([]);
  });
  it("allows up to 14 days in the future, rejects beyond", () => {
    expect(validateEntry({ ...base, date: "2026-07-27" })).toEqual([]);
    expect(validateEntry({ ...base, date: "2026-07-28" })).not.toEqual([]);
  });
  it("rejects malformed and impossible dates", () => {
    expect(validateEntry({ ...base, date: "07/10/2026" })).not.toEqual([]);
    expect(validateEntry({ ...base, date: "2026-02-30" })).not.toEqual([]);
    expect(validateEntry({ ...base, date: "2025-02-29" })).not.toEqual([]); // not a leap year
  });
  it("rejects unknown type/kind and absurd hours", () => {
    expect(validateEntry({ ...base, type: "PTO" })).not.toEqual([]);
    expect(validateEntry({ ...base, kind: "GRANT" })).not.toEqual([]);
    expect(validateEntry({ ...base, hours: 9999 })).not.toEqual([]);
    expect(validateEntry({ ...base, hours: NaN })).not.toEqual([]);
  });
});

describe("date helpers", () => {
  it("previousDay handles month and year boundaries", () => {
    expect(previousDay("2026-01-01")).toBe("2025-12-31");
    expect(previousDay("2026-03-01")).toBe("2026-02-28");
    expect(previousDay("2024-03-01")).toBe("2024-02-29"); // leap
    expect(previousDay("2026-07-13")).toBe("2026-07-12");
  });
  it("addDays crosses months and years", () => {
    expect(addDays("2026-12-25", 14)).toBe("2027-01-08");
    expect(addDays("2024-02-28", 1)).toBe("2024-02-29");
    expect(addDays("2025-02-28", 1)).toBe("2025-03-01");
  });
  it("isValidIsoDate", () => {
    expect(isValidIsoDate("2026-07-13")).toBe(true);
    expect(isValidIsoDate("2026-13-01")).toBe(false);
    expect(isValidIsoDate("2026-06-31")).toBe(false);
    expect(isValidIsoDate("garbage")).toBe(false);
  });
  it("round2 kills float noise", () => {
    expect(round2(0.1 + 0.2)).toBe(0.3);
    expect(round2(80 - 12.5)).toBe(67.5);
  });
  it("todayIso formats a local date", () => {
    expect(todayIso(new Date(2026, 6, 13))).toBe("2026-07-13");
  });
  it("tierLabel covers all tiers", () => {
    expect(tierLabel(1)).toContain("Year 1");
    expect(tierLabel(2)).toContain("40");
    expect(tierLabel(9)).toContain("80");
    expect(tierLabel(16)).toContain("120");
  });
});

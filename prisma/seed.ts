/**
 * Demo seed data for the Metro Access Control time-off tracker.
 *
 * Deliberately covers the interesting cases (relative to a mid-2026 "today"):
 *  - Alex Rivera .... first-year employee: 0 vacation, so any vacation use goes negative
 *  - Brianna Cole ... tier boundary: in benefit year 2 (40 h) now, crosses to year 3 (80 h)
 *                     at her 2026-08-04 anniversary
 *  - Carl Jenkins ... 15+ year veteran on the 120 h tier
 *  - Dana Whitfield . NEGATIVE vacation balance (used more than her year-2 grant)
 *  - Elena Marsh .... Feb 29 (leap day) hire — anniversary lands Mar 1 in non-leap years;
 *                     also has a backfill ADJUSTMENT entry from old timecards
 *  - Frank Odum ..... deactivated employee with history (never hard-deleted)
 *
 * Idempotent: wipes and recreates all rows. NEVER run against real data.
 */
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

type SeedEntry = {
  date: string;
  type: "VACATION" | "SICK";
  kind?: "USAGE" | "ADJUSTMENT";
  hours: number;
  note?: string;
};

type SeedEmployee = {
  name: string;
  startDate: string;
  active?: boolean;
  sickHoursPerYear?: number;
  entries: SeedEntry[];
};

const employees: SeedEmployee[] = [
  {
    name: "Alex Rivera",
    startDate: "2026-02-02", // benefit year 1 → 0 vacation hours
    entries: [
      { date: "2026-04-10", type: "SICK", hours: 8, note: "flu" },
      { date: "2026-06-22", type: "SICK", hours: 4, note: "dentist" },
    ],
  },
  {
    name: "Brianna Cole",
    startDate: "2024-08-04", // year 2 (40 h) until 2026-08-03, year 3 (80 h) from 2026-08-04
    entries: [
      { date: "2025-09-12", type: "VACATION", hours: 8, note: "long weekend" },
      { date: "2026-06-08", type: "VACATION", hours: 16, note: "camping trip" },
      { date: "2026-03-03", type: "SICK", hours: 8 },
    ],
  },
  {
    name: "Carl Jenkins",
    startDate: "2008-03-17", // 18 completed years → 120 h tier
    entries: [
      { date: "2026-04-06", type: "VACATION", hours: 24, note: "spring break with grandkids" },
      { date: "2026-06-15", type: "VACATION", hours: 16 },
      { date: "2026-05-04", type: "SICK", hours: 6, note: "back pain" },
    ],
  },
  {
    name: "Dana Whitfield",
    startDate: "2025-05-12", // year 2 (40 h) since 2026-05-12
    entries: [
      // 48 h used against a 40 h grant → -8 h NEGATIVE balance, on purpose
      { date: "2026-05-26", type: "VACATION", hours: 24, note: "family emergency, approved overdraw" },
      { date: "2026-06-29", type: "VACATION", hours: 24, note: "pre-booked trip" },
      { date: "2026-06-02", type: "SICK", hours: 12 },
    ],
  },
  {
    name: "Elena Marsh",
    startDate: "2024-02-29", // leap-day hire; year 3 (80 h) since 2026-03-01
    entries: [
      {
        date: "2026-03-05",
        type: "VACATION",
        kind: "ADJUSTMENT",
        hours: 8,
        note: "backfill correction — 8 h owed from 2025 timecard review",
      },
      { date: "2026-04-20", type: "VACATION", hours: 24, note: "Portland trip" },
      { date: "2026-07-06", type: "SICK", hours: 4 },
    ],
  },
  {
    name: "Frank Odum",
    startDate: "2018-11-01",
    active: false, // left the company — kept for history, never hard-deleted
    entries: [
      { date: "2025-12-19", type: "VACATION", hours: 32, note: "holidays" },
      { date: "2026-01-13", type: "SICK", hours: 8 },
    ],
  },
];

async function main() {
  await prisma.entry.deleteMany();
  await prisma.employee.deleteMany();

  for (const e of employees) {
    await prisma.employee.create({
      data: {
        name: e.name,
        startDate: e.startDate,
        active: e.active ?? true,
        sickHoursPerYear: e.sickHoursPerYear ?? 40,
        entries: {
          create: e.entries.map((entry) => ({
            date: entry.date,
            type: entry.type,
            kind: entry.kind ?? "USAGE",
            hours: entry.hours,
            note: entry.note ?? null,
          })),
        },
      },
    });
  }

  const empCount = await prisma.employee.count();
  const entryCount = await prisma.entry.count();
  console.log(`Seeded ${empCount} employees, ${entryCount} entries.`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());

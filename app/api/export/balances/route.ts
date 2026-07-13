import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { isValidIsoDate, todayIso } from "@/lib/accrual";
import { summarize, toCsv } from "@/lib/balances";

/**
 * GET /api/export/balances?asOf=YYYY-MM-DD&includeInactive=1
 * CSV of every employee's derived balances as of the given date (default today).
 */
export async function GET(req: NextRequest) {
  const url = new URL(req.url);
  const asOfParam = url.searchParams.get("asOf");
  const asOf = asOfParam && isValidIsoDate(asOfParam) ? asOfParam : todayIso();
  const includeInactive = url.searchParams.get("includeInactive") === "1";

  const employees = await prisma.employee.findMany({
    where: includeInactive ? {} : { active: true },
    include: { entries: true },
    orderBy: { name: "asc" },
  });

  const rows = employees.map((e) => {
    const s = summarize(e, asOf);
    if (!s) {
      // Hired after asOf — no benefit year yet.
      return [e.name, e.startDate, e.active ? "yes" : "no", "not yet started", "", "", "", "", "", "", "", ""];
    }
    return [
      s.name,
      s.startDate,
      s.active ? "yes" : "no",
      s.tier,
      s.benefitYearStart,
      s.benefitYearEnd,
      s.vacation.allotment,
      s.vacation.used,
      s.vacation.remaining,
      s.sick.allotment,
      s.sick.used,
      s.sick.remaining,
    ];
  });

  const csv = toCsv(
    [
      "Employee",
      "Start Date",
      "Active",
      "Tenure Tier",
      "Benefit Year Start",
      "Benefit Year End",
      "Vacation Allotment (h)",
      "Vacation Used (h)",
      "Vacation Remaining (h)",
      "Sick Allotment (h)",
      "Sick Used (h)",
      "Sick Remaining (h)",
    ],
    rows
  );

  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="balances-${asOf}.csv"`,
    },
  });
}

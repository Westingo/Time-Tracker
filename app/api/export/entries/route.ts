import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { todayIso } from "@/lib/accrual";
import { toCsv } from "@/lib/balances";

/**
 * GET /api/export/entries?employeeId=3
 * CSV of the full entry history (all employees, or one if employeeId given).
 */
export async function GET(req: NextRequest) {
  const url = new URL(req.url);
  const employeeIdParam = url.searchParams.get("employeeId");
  const employeeId = employeeIdParam ? Number(employeeIdParam) : undefined;

  const entries = await prisma.entry.findMany({
    where: employeeId ? { employeeId } : {},
    include: { employee: true },
    orderBy: [{ date: "asc" }, { id: "asc" }],
  });

  const csv = toCsv(
    ["Date", "Employee", "Type", "Kind", "Hours", "Note"],
    entries.map((e) => [e.date, e.employee.name, e.type, e.kind, e.hours, e.note ?? ""])
  );

  const suffix = employeeId ? `employee-${employeeId}` : "all";
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="entries-${suffix}-${todayIso()}.csv"`,
    },
  });
}

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { isValidIsoDate } from "@/lib/accrual";

type Params = { params: Promise<{ id: string }> };

export async function PATCH(req: NextRequest, { params }: Params) {
  const { id } = await params;
  const employeeId = Number(id);
  const existing = await prisma.employee.findUnique({
    where: { id: employeeId },
    include: { entries: { orderBy: { date: "asc" }, take: 1 } },
  });
  if (!existing) return NextResponse.json({ errors: ["Employee not found"] }, { status: 404 });

  const body = await req.json().catch(() => null);
  if (!body) return NextResponse.json({ errors: ["Invalid JSON body"] }, { status: 400 });

  const errors: string[] = [];
  const data: {
    name?: string;
    startDate?: string;
    active?: boolean;
    sickHoursPerYear?: number;
  } = {};

  if (body.name !== undefined) {
    if (typeof body.name !== "string" || body.name.trim().length === 0)
      errors.push("Name cannot be empty");
    else data.name = body.name.trim();
  }
  if (body.startDate !== undefined) {
    if (typeof body.startDate !== "string" || !isValidIsoDate(body.startDate)) {
      errors.push("Start date must be a valid date (YYYY-MM-DD)");
    } else {
      const earliest = existing.entries[0];
      if (earliest && body.startDate > earliest.date) {
        errors.push(
          `Start date cannot be after this employee's earliest entry (${earliest.date})`
        );
      } else {
        data.startDate = body.startDate;
      }
    }
  }
  if (body.active !== undefined) {
    if (typeof body.active !== "boolean") errors.push("Active must be true or false");
    else data.active = body.active;
  }
  if (body.sickHoursPerYear !== undefined) {
    const n = Number(body.sickHoursPerYear);
    if (!Number.isFinite(n) || n < 0 || n > 500)
      errors.push("Sick hours/year must be a number between 0 and 500");
    else data.sickHoursPerYear = n;
  }

  if (errors.length) return NextResponse.json({ errors }, { status: 400 });

  const updated = await prisma.employee.update({ where: { id: employeeId }, data });
  return NextResponse.json(updated);
}

/**
 * Hard delete is allowed ONLY for employees with no entries (e.g. a typo'd
 * new row). Anyone with history must be deactivated instead — the ledger is
 * the system of record and must stay intact.
 */
export async function DELETE(_req: NextRequest, { params }: Params) {
  const { id } = await params;
  const employeeId = Number(id);
  const entryCount = await prisma.entry.count({ where: { employeeId } });
  if (entryCount > 0) {
    return NextResponse.json(
      {
        errors: [
          `This employee has ${entryCount} time-off entries and cannot be deleted. Deactivate them instead.`,
        ],
      },
      { status: 409 }
    );
  }
  await prisma.employee.delete({ where: { id: employeeId } }).catch(() => null);
  return NextResponse.json({ ok: true });
}

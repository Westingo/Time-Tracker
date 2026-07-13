import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { todayIso, validateEntry } from "@/lib/accrual";

/**
 * POST /api/entries — create one entry or a batch (the weekly log form
 * submits a batch). Body: { entries: [{ employeeId, date, type, kind?, hours, note? }] }
 * or a single object of the same shape.
 * All-or-nothing: if any entry fails validation, nothing is written.
 */
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  if (!body) return NextResponse.json({ errors: ["Invalid JSON body"] }, { status: 400 });

  const items: unknown[] = Array.isArray(body.entries) ? body.entries : [body];
  if (items.length === 0)
    return NextResponse.json({ errors: ["No entries provided"] }, { status: 400 });

  const employees = await prisma.employee.findMany();
  const byId = new Map(employees.map((e) => [e.id, e]));
  const today = todayIso();

  const errors: string[] = [];
  const toCreate: {
    employeeId: number;
    date: string;
    type: string;
    kind: string;
    hours: number;
    note: string | null;
  }[] = [];

  items.forEach((raw, i) => {
    const item = raw as Record<string, unknown>;
    const employee = byId.get(Number(item.employeeId));
    const label = employee ? employee.name : `entry ${i + 1}`;
    if (!employee) {
      errors.push(`Entry ${i + 1}: unknown employee`);
      return;
    }
    const entry = {
      date: String(item.date ?? ""),
      type: String(item.type ?? ""),
      kind: String(item.kind ?? "USAGE"),
      hours: Number(item.hours),
      employeeStartDate: employee.startDate,
      today,
    };
    const entryErrors = validateEntry(entry);
    if (entryErrors.length) {
      errors.push(...entryErrors.map((e) => `${label}: ${e}`));
      return;
    }
    toCreate.push({
      employeeId: employee.id,
      date: entry.date,
      type: entry.type,
      kind: entry.kind,
      hours: entry.hours,
      note: typeof item.note === "string" && item.note.trim() ? item.note.trim() : null,
    });
  });

  if (errors.length) return NextResponse.json({ errors }, { status: 400 });

  const created = await prisma.entry.createMany({ data: toCreate });
  return NextResponse.json({ created: created.count }, { status: 201 });
}

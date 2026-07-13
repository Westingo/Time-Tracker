import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { todayIso, validateEntry } from "@/lib/accrual";

type Params = { params: Promise<{ id: string }> };

export async function PATCH(req: NextRequest, { params }: Params) {
  const { id } = await params;
  const entryId = Number(id);
  const existing = await prisma.entry.findUnique({
    where: { id: entryId },
    include: { employee: true },
  });
  if (!existing) return NextResponse.json({ errors: ["Entry not found"] }, { status: 404 });

  const body = await req.json().catch(() => null);
  if (!body) return NextResponse.json({ errors: ["Invalid JSON body"] }, { status: 400 });

  const merged = {
    date: typeof body.date === "string" ? body.date : existing.date,
    type: typeof body.type === "string" ? body.type : existing.type,
    kind: typeof body.kind === "string" ? body.kind : existing.kind,
    hours: body.hours !== undefined ? Number(body.hours) : existing.hours,
    employeeStartDate: existing.employee.startDate,
    today: todayIso(),
  };
  const errors = validateEntry(merged);
  if (errors.length) return NextResponse.json({ errors }, { status: 400 });

  const updated = await prisma.entry.update({
    where: { id: entryId },
    data: {
      date: merged.date,
      type: merged.type,
      kind: merged.kind,
      hours: merged.hours,
      note:
        body.note !== undefined
          ? typeof body.note === "string" && body.note.trim()
            ? body.note.trim()
            : null
          : existing.note,
    },
  });
  return NextResponse.json(updated);
}

export async function DELETE(_req: NextRequest, { params }: Params) {
  const { id } = await params;
  const entryId = Number(id);
  const existing = await prisma.entry.findUnique({ where: { id: entryId } });
  if (!existing) return NextResponse.json({ errors: ["Entry not found"] }, { status: 404 });
  await prisma.entry.delete({ where: { id: entryId } });
  return NextResponse.json({ ok: true });
}

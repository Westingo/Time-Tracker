import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { isValidIsoDate } from "@/lib/accrual";

export async function GET() {
  const employees = await prisma.employee.findMany({ orderBy: { name: "asc" } });
  return NextResponse.json(employees);
}

function validateEmployeeInput(body: {
  name?: unknown;
  startDate?: unknown;
  sickHoursPerYear?: unknown;
}): string[] {
  const errors: string[] = [];
  if (typeof body.name !== "string" || body.name.trim().length === 0)
    errors.push("Name is required");
  if (typeof body.startDate !== "string" || !isValidIsoDate(body.startDate))
    errors.push("Start date must be a valid date (YYYY-MM-DD)");
  if (body.sickHoursPerYear !== undefined) {
    const n = Number(body.sickHoursPerYear);
    if (!Number.isFinite(n) || n < 0 || n > 500)
      errors.push("Sick hours/year must be a number between 0 and 500");
  }
  return errors;
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  if (!body) return NextResponse.json({ errors: ["Invalid JSON body"] }, { status: 400 });

  const errors = validateEmployeeInput(body);
  if (errors.length) return NextResponse.json({ errors }, { status: 400 });

  const employee = await prisma.employee.create({
    data: {
      name: (body.name as string).trim(),
      startDate: body.startDate as string,
      sickHoursPerYear:
        body.sickHoursPerYear !== undefined ? Number(body.sickHoursPerYear) : 40,
    },
  });
  return NextResponse.json(employee, { status: 201 });
}

import { prisma } from "@/lib/db";
import { todayIso } from "@/lib/accrual";
import { summarize } from "@/lib/balances";
import WeeklyLogForm from "@/components/WeeklyLogForm";

export const dynamic = "force-dynamic";

export default async function LogPage() {
  const today = todayIso();
  const employees = await prisma.employee.findMany({
    where: { active: true },
    include: { entries: true },
    orderBy: { name: "asc" },
  });

  const rows = employees.map((e) => {
    const s = summarize(e, today);
    return {
      id: e.id,
      name: e.name,
      startDate: e.startDate,
      vacationRemaining: s ? s.vacation.remaining : 0,
      sickRemaining: s ? s.sick.remaining : 0,
    };
  });

  return (
    <>
      <h1>Weekly Log</h1>
      <p className="page-sub">
        Enter hours used for the week — leave a row blank to skip that employee. Decimals are
        fine (e.g. 1.5). Entries that would overdraw a balance are allowed but flagged.
      </p>
      <WeeklyLogForm employees={rows} today={today} />
    </>
  );
}

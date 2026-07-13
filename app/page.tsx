import Link from "next/link";
import { prisma } from "@/lib/db";
import { todayIso } from "@/lib/accrual";
import { summarize } from "@/lib/balances";

export const dynamic = "force-dynamic";

function BalanceCell({ remaining, allotment }: { remaining: number; allotment: number }) {
  const neg = remaining < 0;
  return (
    <td className="num">
      <span className={neg ? "balance-neg" : undefined}>
        {remaining} h{neg ? " ⚠" : ""}
      </span>
      <span className="muted small"> / {allotment}</span>
    </td>
  );
}

export default async function Dashboard() {
  const today = todayIso();
  const employees = await prisma.employee.findMany({
    where: { active: true },
    include: { entries: true },
    orderBy: { name: "asc" },
  });

  const summaries = employees.map((e) => ({ employee: e, summary: summarize(e, today) }));
  const negatives = summaries.filter(
    (s) => s.summary && (s.summary.vacation.remaining < 0 || s.summary.sick.remaining < 0)
  );

  return (
    <>
      <h1>Dashboard</h1>
      <p className="page-sub">
        Balances for the current benefit year as of {today}. Unused hours expire at each
        anniversary — there is no carryover.
      </p>

      {negatives.length > 0 && (
        <div className="alert error">
          <strong>Negative balance{negatives.length > 1 ? "s" : ""}:</strong>{" "}
          {negatives.map((s) => s.summary!.name).join(", ")} — see rows flagged below.
        </div>
      )}

      <div className="toolbar">
        <Link href="/log">
          <button type="button">+ Log this week&apos;s time off</button>
        </Link>
        <span className="spacer" />
        <a href="/api/export/balances" download>
          Export balances CSV
        </a>
        <a href="/api/export/entries" download>
          Export all entries CSV
        </a>
      </div>

      <table>
        <thead>
          <tr>
            <th>Employee</th>
            <th>Tenure</th>
            <th className="num">Vacation remaining</th>
            <th className="num">Sick remaining</th>
            <th>Benefit year</th>
            <th>Next anniversary</th>
          </tr>
        </thead>
        <tbody>
          {summaries.map(({ employee, summary }) =>
            summary ? (
              <tr key={employee.id}>
                <td>
                  <Link href={`/employees/${employee.id}`}>{summary.name}</Link>
                </td>
                <td>
                  <span className="badge muted">{summary.tier}</span>
                </td>
                <BalanceCell
                  remaining={summary.vacation.remaining}
                  allotment={summary.vacation.allotment}
                />
                <BalanceCell remaining={summary.sick.remaining} allotment={summary.sick.allotment} />
                <td className="small muted">
                  {summary.benefitYearStart} → {summary.benefitYearEnd}
                </td>
                <td className="small">{summary.nextAnniversary}</td>
              </tr>
            ) : (
              <tr key={employee.id}>
                <td>
                  <Link href={`/employees/${employee.id}`}>{employee.name}</Link>
                </td>
                <td colSpan={5} className="muted small">
                  Starts {employee.startDate} — not yet employed as of {today}
                </td>
              </tr>
            )
          )}
          {summaries.length === 0 && (
            <tr>
              <td colSpan={6} className="muted">
                No active employees yet. <Link href="/employees">Add one</Link> to get started.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </>
  );
}

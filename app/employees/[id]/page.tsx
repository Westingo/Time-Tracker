import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { groupEntriesByBenefitYear, isValidIsoDate, round2, todayIso } from "@/lib/accrual";
import { summarize, toLedger } from "@/lib/balances";
import AddEntryForm from "@/components/AddEntryForm";
import EntryActions from "@/components/EntryActions";
import EmployeeEditForm from "@/components/EmployeeEditForm";

export const dynamic = "force-dynamic";

export default async function EmployeeDetail({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ asOf?: string }>;
}) {
  const { id } = await params;
  const { asOf: asOfParam } = await searchParams;
  const employee = await prisma.employee.findUnique({
    where: { id: Number(id) },
    include: { entries: { orderBy: [{ date: "desc" }, { id: "desc" }] } },
  });
  if (!employee) notFound();

  const today = todayIso();
  const current = summarize(employee, today);

  // As-of-date lookup (?asOf=YYYY-MM-DD)
  const asOf = asOfParam && isValidIsoDate(asOfParam) ? asOfParam : null;
  const asOfSummary = asOf ? summarize(employee, asOf) : null;

  // History grouped by benefit year, newest first
  const groups = [...groupEntriesByBenefitYear(employee.startDate, toLedger(employee.entries))]
    .sort(([a], [b]) => b - a)
    .map(([index, g]) => {
      // groupEntriesByBenefitYear works on the ledger shape; re-attach full rows for display
      const rows = employee.entries.filter((e) => e.date >= g.year.start && e.date <= g.year.end);
      return { index, year: g.year, rows };
    });

  return (
    <>
      <p className="small">
        <Link href="/">← Dashboard</Link>
      </p>
      <h1>
        {employee.name}{" "}
        {employee.active ? (
          <span className="badge ok">active</span>
        ) : (
          <span className="badge muted">inactive</span>
        )}
      </h1>
      <p className="page-sub">
        Started {employee.startDate}
        {current &&
          ` · ${current.tier} · benefit year ${current.benefitYearIndex} (${current.benefitYearStart} → ${current.benefitYearEnd}) · next anniversary ${current.nextAnniversary}`}
      </p>

      {current ? (
        <div className="stat-grid">
          <div className="stat">
            <div className="label">Vacation remaining</div>
            <div className={`value${current.vacation.remaining < 0 ? " balance-neg" : ""}`}>
              {current.vacation.remaining} h{current.vacation.remaining < 0 ? " ⚠" : ""}
            </div>
            <div className="detail">
              {current.vacation.allotment} h allotted · {current.vacation.used} h used
              {current.vacation.adjustments !== 0 &&
                ` · ${current.vacation.adjustments > 0 ? "+" : ""}${current.vacation.adjustments} h adjusted`}
            </div>
          </div>
          <div className="stat">
            <div className="label">Sick remaining</div>
            <div className={`value${current.sick.remaining < 0 ? " balance-neg" : ""}`}>
              {current.sick.remaining} h{current.sick.remaining < 0 ? " ⚠" : ""}
            </div>
            <div className="detail">
              {current.sick.allotment} h allotted · {current.sick.used} h used
              {current.sick.adjustments !== 0 &&
                ` · ${current.sick.adjustments > 0 ? "+" : ""}${current.sick.adjustments} h adjusted`}
            </div>
          </div>
        </div>
      ) : (
        <div className="alert info">Start date is in the future — no balances yet.</div>
      )}

      {(current?.vacation.remaining ?? 0) < 0 || (current?.sick.remaining ?? 0) < 0 ? (
        <div className="alert error">
          This employee has a <strong>negative balance</strong> — more hours used than granted
          this benefit year.
        </div>
      ) : null}

      <h2>Balance as of a date</h2>
      <form className="card form-row" method="get">
        <div>
          <label htmlFor="asof">Date</label>
          <input id="asof" type="date" name="asOf" defaultValue={asOf ?? today} />
        </div>
        <button type="submit" className="secondary">
          Look up
        </button>
        {asOf && asOfSummary && (
          <div className="alert info" style={{ margin: 0 }}>
            As of <strong>{asOf}</strong> (benefit year {asOfSummary.benefitYearIndex}):
            vacation{" "}
            <strong className={asOfSummary.vacation.remaining < 0 ? "balance-neg" : undefined}>
              {asOfSummary.vacation.remaining} h
            </strong>{" "}
            of {asOfSummary.vacation.allotment}, sick{" "}
            <strong className={asOfSummary.sick.remaining < 0 ? "balance-neg" : undefined}>
              {asOfSummary.sick.remaining} h
            </strong>{" "}
            of {asOfSummary.sick.allotment}
          </div>
        )}
        {asOf && !asOfSummary && (
          <div className="alert warn" style={{ margin: 0 }}>
            {asOf} is before this employee&apos;s start date.
          </div>
        )}
      </form>

      <h2>Add entry</h2>
      <AddEntryForm employeeId={employee.id} today={today} startDate={employee.startDate} />

      <h2>History</h2>
      <p className="muted small" style={{ marginTop: -6 }}>
        Grouped by benefit year. <a href={`/api/export/entries?employeeId=${employee.id}`}>Export
        this history as CSV</a>.
      </p>
      {groups.length === 0 && <p className="muted">No entries yet.</p>}
      {groups.map(({ index, year, rows }) => {
        const vacUsed = round2(
          rows.filter((r) => r.type === "VACATION" && r.kind === "USAGE").reduce((a, r) => a + r.hours, 0)
        );
        const sickUsed = round2(
          rows.filter((r) => r.type === "SICK" && r.kind === "USAGE").reduce((a, r) => a + r.hours, 0)
        );
        return (
          <div key={index} className="card">
            <strong>
              Benefit year {index} ({year.start} → {year.end})
            </strong>{" "}
            <span className="muted small">
              — {vacUsed} h vacation, {sickUsed} h sick used
            </span>
            <table style={{ marginTop: 10 }}>
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Type</th>
                  <th className="num">Hours</th>
                  <th>Note</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {rows.map((e) => (
                  <tr key={e.id}>
                    <td>{e.date}</td>
                    <td>
                      <span className="badge muted">
                        {e.type.toLowerCase()}
                        {e.kind === "ADJUSTMENT" ? " adjustment" : ""}
                      </span>
                    </td>
                    <td className="num">
                      {e.kind === "ADJUSTMENT" && e.hours > 0 ? "+" : ""}
                      {e.hours}
                    </td>
                    <td className="small muted">{e.note}</td>
                    <td>
                      <EntryActions
                        entry={{
                          id: e.id,
                          date: e.date,
                          type: e.type,
                          kind: e.kind,
                          hours: e.hours,
                          note: e.note,
                        }}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
      })}

      <h2>Edit employee</h2>
      <EmployeeEditForm
        employee={{
          id: employee.id,
          name: employee.name,
          startDate: employee.startDate,
          active: employee.active,
          sickHoursPerYear: employee.sickHoursPerYear,
          entryCount: employee.entries.length,
        }}
      />
    </>
  );
}

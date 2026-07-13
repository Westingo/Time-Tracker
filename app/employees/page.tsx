import Link from "next/link";
import { prisma } from "@/lib/db";
import { todayIso } from "@/lib/accrual";
import { summarize } from "@/lib/balances";
import AddEmployeeForm from "@/components/AddEmployeeForm";

export const dynamic = "force-dynamic";

export default async function EmployeesPage() {
  const today = todayIso();
  const employees = await prisma.employee.findMany({
    include: { entries: true },
    orderBy: [{ active: "desc" }, { name: "asc" }],
  });

  return (
    <>
      <h1>Employees</h1>
      <p className="page-sub">
        Employees with any time-off history can be deactivated but never deleted — their
        ledger is the system of record.
      </p>

      <h2>Add employee</h2>
      <AddEmployeeForm />

      <h2>All employees</h2>
      <table>
        <thead>
          <tr>
            <th>Name</th>
            <th>Start date</th>
            <th>Tenure</th>
            <th className="num">Sick bank (h/yr)</th>
            <th className="num">Entries</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>
          {employees.map((e) => {
            const s = summarize(e, today);
            return (
              <tr key={e.id} className={e.active ? undefined : "inactive-row"}>
                <td>
                  <Link href={`/employees/${e.id}`}>{e.name}</Link>
                </td>
                <td>{e.startDate}</td>
                <td>{s ? <span className="badge muted">{s.tier}</span> : "not started"}</td>
                <td className="num">{e.sickHoursPerYear}</td>
                <td className="num">{e.entries.length}</td>
                <td>
                  {e.active ? (
                    <span className="badge ok">active</span>
                  ) : (
                    <span className="badge muted">inactive</span>
                  )}
                </td>
              </tr>
            );
          })}
          {employees.length === 0 && (
            <tr>
              <td colSpan={6} className="muted">
                No employees yet — add the first one above.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </>
  );
}

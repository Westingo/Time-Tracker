"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

interface Row {
  id: number;
  name: string;
  startDate: string;
  vacationRemaining: number;
  sickRemaining: number;
}

interface RowInput {
  vacation: string;
  sick: string;
  note: string;
}

export default function WeeklyLogForm({
  employees,
  today,
}: {
  employees: Row[];
  today: string;
}) {
  const router = useRouter();
  const [date, setDate] = useState(today);
  const [inputs, setInputs] = useState<Record<number, RowInput>>({});
  const [errors, setErrors] = useState<string[]>([]);
  const [success, setSuccess] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const get = (id: number): RowInput => inputs[id] ?? { vacation: "", sick: "", note: "" };
  const set = (id: number, patch: Partial<RowInput>) =>
    setInputs((prev) => ({ ...prev, [id]: { ...get(id), ...patch } }));

  const willOverdraw = (row: Row): string | null => {
    const v = parseFloat(get(row.id).vacation);
    const s = parseFloat(get(row.id).sick);
    const warnings: string[] = [];
    if (!Number.isNaN(v) && v > row.vacationRemaining)
      warnings.push(`vacation will go to ${round2(row.vacationRemaining - v)} h`);
    if (!Number.isNaN(s) && s > row.sickRemaining)
      warnings.push(`sick will go to ${round2(row.sickRemaining - s)} h`);
    return warnings.length ? warnings.join(", ") : null;
  };

  async function submit() {
    setErrors([]);
    setSuccess(null);

    const entries: { employeeId: number; date: string; type: string; hours: number; note?: string }[] = [];
    const parseErrors: string[] = [];
    for (const row of employees) {
      const input = get(row.id);
      for (const [field, type] of [
        ["vacation", "VACATION"],
        ["sick", "SICK"],
      ] as const) {
        const raw = input[field].trim();
        if (!raw) continue;
        const hours = parseFloat(raw);
        if (Number.isNaN(hours)) {
          parseErrors.push(`${row.name}: "${raw}" is not a number`);
          continue;
        }
        entries.push({ employeeId: row.id, date, type, hours, note: input.note || undefined });
      }
    }
    if (parseErrors.length) {
      setErrors(parseErrors);
      return;
    }
    if (entries.length === 0) {
      setErrors(["Nothing to save — enter hours for at least one employee."]);
      return;
    }

    setSaving(true);
    try {
      const res = await fetch("/api/entries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ entries }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrors(data.errors ?? ["Save failed"]);
        return;
      }
      setSuccess(`Saved ${data.created} entr${data.created === 1 ? "y" : "ies"} for ${date}.`);
      setInputs({});
      router.refresh();
    } catch {
      setErrors(["Network error — nothing was saved. Try again."]);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="card">
      <div className="form-row">
        <div>
          <label htmlFor="log-date">Date used</label>
          <input
            id="log-date"
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
        </div>
        <p className="muted small" style={{ margin: 0 }}>
          Past dates are allowed for backfilling old timecards; future dates up to 14 days.
        </p>
      </div>

      {errors.length > 0 && (
        <div className="alert error">
          {errors.map((e, i) => (
            <div key={i}>{e}</div>
          ))}
        </div>
      )}
      {success && <div className="alert success">{success}</div>}

      <table>
        <thead>
          <tr>
            <th>Employee</th>
            <th className="num">Vacation hours</th>
            <th className="num">Sick hours</th>
            <th>Note</th>
            <th>Remaining (vac / sick)</th>
          </tr>
        </thead>
        <tbody>
          {employees.map((row) => {
            const warning = willOverdraw(row);
            return (
              <tr key={row.id}>
                <td>
                  {row.name}
                  {warning && (
                    <div className="small balance-neg">⚠ {warning}</div>
                  )}
                </td>
                <td className="num">
                  <input
                    type="number"
                    min="0"
                    step="0.25"
                    value={get(row.id).vacation}
                    onChange={(e) => set(row.id, { vacation: e.target.value })}
                    aria-label={`${row.name} vacation hours`}
                  />
                </td>
                <td className="num">
                  <input
                    type="number"
                    min="0"
                    step="0.25"
                    value={get(row.id).sick}
                    onChange={(e) => set(row.id, { sick: e.target.value })}
                    aria-label={`${row.name} sick hours`}
                  />
                </td>
                <td>
                  <input
                    type="text"
                    placeholder="optional"
                    value={get(row.id).note}
                    onChange={(e) => set(row.id, { note: e.target.value })}
                    aria-label={`${row.name} note`}
                    style={{ width: "100%" }}
                  />
                </td>
                <td className="small muted">
                  <span className={row.vacationRemaining < 0 ? "balance-neg" : undefined}>
                    {row.vacationRemaining} h
                  </span>{" "}
                  /{" "}
                  <span className={row.sickRemaining < 0 ? "balance-neg" : undefined}>
                    {row.sickRemaining} h
                  </span>
                </td>
              </tr>
            );
          })}
          {employees.length === 0 && (
            <tr>
              <td colSpan={5} className="muted">
                No active employees.
              </td>
            </tr>
          )}
        </tbody>
      </table>

      <div className="actions" style={{ marginTop: 14 }}>
        <button onClick={submit} disabled={saving || employees.length === 0}>
          {saving ? "Saving…" : "Save entries"}
        </button>
      </div>
    </div>
  );
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

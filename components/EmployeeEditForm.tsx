"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

interface EmployeeData {
  id: number;
  name: string;
  startDate: string;
  active: boolean;
  sickHoursPerYear: number;
  entryCount: number;
}

export default function EmployeeEditForm({ employee }: { employee: EmployeeData }) {
  const router = useRouter();
  const [name, setName] = useState(employee.name);
  const [startDate, setStartDate] = useState(employee.startDate);
  const [sickHours, setSickHours] = useState(String(employee.sickHoursPerYear));
  const [errors, setErrors] = useState<string[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function patch(body: Record<string, unknown>, successMsg: string) {
    setErrors([]);
    setMessage(null);
    setBusy(true);
    try {
      const res = await fetch(`/api/employees/${employee.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrors(data.errors ?? ["Save failed"]);
        return;
      }
      setMessage(successMsg);
      router.refresh();
    } catch {
      setErrors(["Network error — try again."]);
    } finally {
      setBusy(false);
    }
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    await patch(
      { name, startDate, sickHoursPerYear: Number(sickHours) },
      "Saved. Balances recompute automatically."
    );
  }

  async function toggleActive() {
    const verb = employee.active ? "Deactivate" : "Reactivate";
    if (!window.confirm(`${verb} ${employee.name}?`)) return;
    await patch({ active: !employee.active }, `${verb}d.`);
  }

  async function remove() {
    if (
      !window.confirm(
        `Permanently delete ${employee.name}? Only possible because they have no entries.`
      )
    )
      return;
    setBusy(true);
    try {
      const res = await fetch(`/api/employees/${employee.id}`, { method: "DELETE" });
      if (!res.ok) {
        const data = await res.json();
        setErrors(data.errors ?? ["Delete failed"]);
        return;
      }
      router.push("/employees");
      router.refresh();
    } catch {
      setErrors(["Network error — try again."]);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="card" onSubmit={save}>
      {errors.length > 0 && (
        <div className="alert error">
          {errors.map((err, i) => (
            <div key={i}>{err}</div>
          ))}
        </div>
      )}
      {message && <div className="alert success">{message}</div>}
      <div className="form-row">
        <div>
          <label htmlFor="edit-name">Name</label>
          <input
            id="edit-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            style={{ width: 220 }}
          />
        </div>
        <div>
          <label htmlFor="edit-start">Start date</label>
          <input
            id="edit-start"
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            required
          />
        </div>
        <div>
          <label htmlFor="edit-sick">Sick hours/year</label>
          <input
            id="edit-sick"
            type="number"
            min="0"
            step="1"
            value={sickHours}
            onChange={(e) => setSickHours(e.target.value)}
          />
        </div>
        <button type="submit" disabled={busy}>
          Save changes
        </button>
      </div>
      <p className="muted small">
        Changing the start date moves every benefit-year boundary and recomputes all balances —
        it cannot be moved past the employee&apos;s earliest entry.
      </p>
      <div className="actions">
        <button type="button" className="secondary" onClick={toggleActive} disabled={busy}>
          {employee.active ? "Deactivate" : "Reactivate"}
        </button>
        {employee.entryCount === 0 && (
          <button type="button" className="danger" onClick={remove} disabled={busy}>
            Delete (no history)
          </button>
        )}
        {employee.entryCount > 0 && (
          <span className="muted small">
            Has {employee.entryCount} entries — can be deactivated but not deleted.
          </span>
        )}
      </div>
    </form>
  );
}

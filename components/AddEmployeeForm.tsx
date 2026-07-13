"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function AddEmployeeForm() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [startDate, setStartDate] = useState("");
  const [sickHours, setSickHours] = useState("40");
  const [errors, setErrors] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErrors([]);
    setSaving(true);
    try {
      const res = await fetch("/api/employees", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, startDate, sickHoursPerYear: Number(sickHours) }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrors(data.errors ?? ["Save failed"]);
        return;
      }
      setName("");
      setStartDate("");
      setSickHours("40");
      router.refresh();
    } catch {
      setErrors(["Network error — try again."]);
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="card" onSubmit={submit}>
      {errors.length > 0 && (
        <div className="alert error">
          {errors.map((err, i) => (
            <div key={i}>{err}</div>
          ))}
        </div>
      )}
      <div className="form-row">
        <div>
          <label htmlFor="emp-name">Name</label>
          <input
            id="emp-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            style={{ width: 220 }}
          />
        </div>
        <div>
          <label htmlFor="emp-start">Start date</label>
          <input
            id="emp-start"
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            required
          />
        </div>
        <div>
          <label htmlFor="emp-sick">Sick hours/year</label>
          <input
            id="emp-sick"
            type="number"
            min="0"
            step="1"
            value={sickHours}
            onChange={(e) => setSickHours(e.target.value)}
          />
        </div>
        <button type="submit" disabled={saving}>
          {saving ? "Adding…" : "Add employee"}
        </button>
      </div>
      <p className="muted small" style={{ margin: 0 }}>
        Start date drives the vacation tier and benefit year. Sick default is 40 h/yr —
        confirm Metro&apos;s actual sick policy before relying on sick balances.
      </p>
    </form>
  );
}

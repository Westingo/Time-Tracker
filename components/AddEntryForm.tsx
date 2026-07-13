"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

/**
 * Single-entry form on the employee detail page. Unlike the weekly log, this
 * also supports ADJUSTMENT entries (signed hours added to the balance) for
 * historical backfill and starting-balance corrections.
 */
export default function AddEntryForm({
  employeeId,
  today,
  startDate,
}: {
  employeeId: number;
  today: string;
  startDate: string;
}) {
  const router = useRouter();
  const [date, setDate] = useState(today);
  const [type, setType] = useState("VACATION");
  const [kind, setKind] = useState("USAGE");
  const [hours, setHours] = useState("");
  const [note, setNote] = useState("");
  const [errors, setErrors] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErrors([]);
    setSaving(true);
    try {
      const res = await fetch("/api/entries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          employeeId,
          date,
          type,
          kind,
          hours: parseFloat(hours),
          note: note || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrors(data.errors ?? ["Save failed"]);
        return;
      }
      setHours("");
      setNote("");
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
          <label htmlFor="entry-date">Date</label>
          <input
            id="entry-date"
            type="date"
            value={date}
            min={startDate}
            onChange={(e) => setDate(e.target.value)}
            required
          />
        </div>
        <div>
          <label htmlFor="entry-type">Type</label>
          <select id="entry-type" value={type} onChange={(e) => setType(e.target.value)}>
            <option value="VACATION">Vacation</option>
            <option value="SICK">Sick</option>
          </select>
        </div>
        <div>
          <label htmlFor="entry-kind">Kind</label>
          <select id="entry-kind" value={kind} onChange={(e) => setKind(e.target.value)}>
            <option value="USAGE">Usage (hours used)</option>
            <option value="ADJUSTMENT">Adjustment (+/− to balance)</option>
          </select>
        </div>
        <div>
          <label htmlFor="entry-hours">Hours</label>
          <input
            id="entry-hours"
            type="number"
            step="0.25"
            value={hours}
            onChange={(e) => setHours(e.target.value)}
            required
          />
        </div>
        <div style={{ flex: 1, minWidth: 180 }}>
          <label htmlFor="entry-note">Note</label>
          <input
            id="entry-note"
            type="text"
            value={note}
            placeholder="optional"
            onChange={(e) => setNote(e.target.value)}
            style={{ width: "100%" }}
          />
        </div>
        <button type="submit" disabled={saving}>
          {saving ? "Saving…" : "Add"}
        </button>
      </div>
      <p className="muted small" style={{ margin: 0 }}>
        Use an <strong>adjustment</strong> with positive hours to grant extra time (e.g.
        starting-balance backfill from old timecards) or negative hours to deduct. Past dates
        are allowed for backfill.
      </p>
    </form>
  );
}

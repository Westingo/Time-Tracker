"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

interface EntryData {
  id: number;
  date: string;
  type: string;
  kind: string;
  hours: number;
  note: string | null;
}

/** Inline edit/delete controls for one history row. */
export default function EntryActions({ entry }: { entry: EntryData }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [date, setDate] = useState(entry.date);
  const [type, setType] = useState(entry.type);
  const [hours, setHours] = useState(String(entry.hours));
  const [note, setNote] = useState(entry.note ?? "");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function save() {
    setError(null);
    setBusy(true);
    try {
      const res = await fetch(`/api/entries/${entry.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ date, type, hours: parseFloat(hours), note }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError((data.errors ?? ["Save failed"]).join("; "));
        return;
      }
      setEditing(false);
      router.refresh();
    } catch {
      setError("Network error");
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!window.confirm(`Delete ${entry.hours} h ${entry.type.toLowerCase()} on ${entry.date}?`))
      return;
    setBusy(true);
    try {
      const res = await fetch(`/api/entries/${entry.id}`, { method: "DELETE" });
      if (!res.ok) {
        const data = await res.json();
        setError((data.errors ?? ["Delete failed"]).join("; "));
        return;
      }
      router.refresh();
    } catch {
      setError("Network error");
    } finally {
      setBusy(false);
    }
  }

  if (!editing) {
    return (
      <span className="actions">
        <button className="small secondary" onClick={() => setEditing(true)} disabled={busy}>
          Edit
        </button>
        <button className="small danger" onClick={remove} disabled={busy}>
          Delete
        </button>
        {error && <span className="small balance-neg">{error}</span>}
      </span>
    );
  }

  return (
    <span className="actions">
      <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
      <select value={type} onChange={(e) => setType(e.target.value)}>
        <option value="VACATION">Vacation</option>
        <option value="SICK">Sick</option>
      </select>
      <input
        type="number"
        step="0.25"
        value={hours}
        onChange={(e) => setHours(e.target.value)}
        style={{ width: 80 }}
      />
      <input
        type="text"
        value={note}
        placeholder="note"
        onChange={(e) => setNote(e.target.value)}
        style={{ width: 140 }}
      />
      <button className="small" onClick={save} disabled={busy}>
        Save
      </button>
      <button className="small secondary" onClick={() => setEditing(false)} disabled={busy}>
        Cancel
      </button>
      {error && <span className="small balance-neg">{error}</span>}
    </span>
  );
}

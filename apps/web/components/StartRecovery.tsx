"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import type { Disruption } from "@/lib/data";

export function StartRecovery({ disruptions }: { disruptions: Disruption[] }) {
  const router = useRouter();
  const pre = useSearchParams().get("d");
  const [id, setId] = useState(pre && disruptions.some((d) => d.id === pre) ? pre : disruptions[0]?.id ?? "");
  const [fault, setFault] = useState(true);
  const [busy, setBusy] = useState(false);

  async function start() {
    setBusy(true);
    const r = await fetch("/api/recovery", { method: "POST", body: JSON.stringify({ disruptionId: id, injectFault: fault }) });
    const j = await r.json();
    if (r.ok) router.push(`/disruption/${j.runId}`);
    else { setBusy(false); alert(j.error); }
  }
  return (
    <div className="grid" style={{ gap: 12 }}>
      <select value={id} onChange={(e) => setId(e.target.value)}>
        {disruptions.map((d) => (
          <option key={d.id} value={d.id}>{d.flight_no} {d.route} · {d.reason} · {d.pax_count} pax · {d.priority}</option>
        ))}
      </select>
      <label className="row muted">
        <input type="checkbox" checked={fault} onChange={(e) => setFault(e.target.checked)} />
        Inject a warehouse fault on the first step (shows the automatic step retry)
      </label>
      <div><button className="btn" onClick={start} disabled={busy || !id}>{busy ? "Starting…" : "Start durable recovery run"}</button></div>
    </div>
  );
}

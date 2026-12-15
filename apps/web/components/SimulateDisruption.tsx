"use client";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

export function SimulateDisruption() {
  const router = useRouter();
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [flight, setFlight] = useState("ZZ108");

  async function go() {
    setMsg("Databricks job declaring disruption…");
    const r = await fetch("/api/simulate/disruption", { method: "POST", body: JSON.stringify({ flight_no: flight, reason: "tech" }) });
    const j = await r.json();
    setMsg(r.ok ? `Declared ${j.disruption_id} on ${j.flight_no}. Webhook: ${JSON.stringify(j.webhook)}` : `Failed: ${j.error}`);
    startTransition(() => router.refresh());
  }
  return (
    <div className="row">
      <select value={flight} onChange={(e) => setFlight(e.target.value)}>
        {["ZZ100", "ZZ101", "ZZ103", "ZZ104", "ZZ108", "ZZ114"].map((f) => <option key={f}>{f}</option>)}
      </select>
      <button className="btn btn-secondary" onClick={go} disabled={pending}>Simulate: Databricks declares a tech cancellation</button>
      {msg && <span className="muted mono">{msg}</span>}
    </div>
  );
}

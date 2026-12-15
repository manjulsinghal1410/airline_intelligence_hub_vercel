// Fully static page: prerendered at build, served from the CDN, zero function invocations.
// The diagram is the original Hub's Architecture view (same rows, nodes and flows),
// redrawn to show what moved: the Master App / Supervisor Agent now runs on Vercel,
// and AI Gateway takes the model slot. The domain apps and the lakehouse stay on Databricks.

type N = { id: string; x: number; y: number; w: number; h: number; label: string; sub: string; fill: string; stroke: string; text: string; href?: string };
const BRAND = "#5B6CFF";
const node = (id: string, x: number, y: number, w: number, h: number, label: string, sub: string, fill: string, stroke: string, text = "#fff", href?: string): N =>
  ({ id, x, y, w, h, label, sub, fill, stroke, text, href });

const nodes: N[] = [
  node("user", 320, 12, 160, 38, "Operations Staff", "Chat · UI", "#0E0E11", "#00C853"),
  node("master", 250, 70, 300, 56, "Hub · Supervisor Agent", "Next.js + AI SDK + Workflows on Vercel", BRAND, BRAND, "#fff", "/agent"),
  node("rms", 30, 158, 150, 54, "RMS App", "rms_* tables", "#FFFFFF", BRAND, "#1A1A1A", "/rms"),
  node("rel", 200, 158, 150, 54, "Fleet Reliability", "tails_health · ATA", "#FFFFFF", "#00C853", "#1A1A1A", "/reliability"),
  node("crew", 370, 158, 150, 54, "Crew Optimiser", "roster · EASA FTL", "#FFFFFF", "#4FC3F7", "#1A1A1A", "/crew"),
  node("dis", 540, 158, 150, 54, "Disruption Engine", "disruption_events", "#FFFFFF", "#FF3B30", "#1A1A1A", "/disruption"),
  node("ai", 706, 158, 88, 54, "AI Gateway", "failover · cost", "#000000", "#FFFFFF"),
  node("dlt", 140, 248, 220, 50, "Delta Live Tables", "Bronze → Silver → Gold", "#1A1A1F", "#FFB300"),
  node("uc", 440, 248, 220, 50, "Unity Catalog · SQL Warehouse", "Governed · audit · lineage", "#1A1A1F", "#FFB300"),
  node("ext1", 30, 332, 140, 44, "Flight Radar", "Live status", "#0E0E11", "#4FC3F7"),
  node("ext2", 190, 332, 140, 44, "PSS / GDS", "Bookings · seats", "#0E0E11", "#4FC3F7"),
  node("ext3", 350, 332, 140, 44, "Hotel API", "Re-accom", "#0E0E11", "#4FC3F7"),
  node("ext4", 510, 332, 140, 44, "Crew Systems", "Roster · FTL", "#0E0E11", "#4FC3F7"),
  node("ext5", 670, 332, 120, 44, "Ops Manual", "Policy docs", "#0E0E11", "#4FC3F7"),
];
const flows: [string, string][] = [
  ["user", "master"],
  ["master", "rms"], ["master", "rel"], ["master", "crew"], ["master", "dis"], ["master", "ai"],
  ["rms", "dlt"], ["rel", "uc"], ["crew", "uc"], ["dis", "dlt"],
  ["ext1", "dlt"], ["ext2", "dlt"], ["ext3", "uc"], ["ext4", "uc"], ["ext5", "uc"],
];
const find = (id: string) => nodes.find((n) => n.id === id)!;
function path(from: string, to: string) {
  const a = find(from), b = find(to);
  const x1 = a.x + a.w / 2, x2 = b.x + b.w / 2;
  const [y1, y2] = a.y + a.h <= b.y ? [a.y + a.h, b.y] : [a.y, b.y + b.h];
  const my = (y1 + y2) / 2;
  return `M ${x1} ${y1} C ${x1} ${my} ${x2} ${my} ${x2} ${y2}`;
}

const flow = [
  { who: "User", action: "Asks \"Which flights are at risk from AOG aircraft, and do we have standby crew?\"", via: "Bottom bar or Supervisor Agent page" },
  { who: "Hub on Vercel", action: "POST /api/chat (Fluid Compute)", via: "Streams the answer back as it is written" },
  { who: "Supervisor Agent", action: "Chooses tools: getFlights, getFleetHealth, getCrewStatus", via: "AI SDK ToolLoopAgent, max 8 steps, token cap" },
  { who: "Tools", action: "Parameterised, read-only SQL", via: "Databricks SQL Statement API · OAuth M2M service principal" },
  { who: "Unity Catalog", action: "Runs on the SQL warehouse, enforces grants", via: "SELECT airline_hub.* only" },
  { who: "AI Gateway", action: "Routes the model call, fails over across vendors", via: "Records cost, provider and attempts per step" },
  { who: "User", action: "Sees the answer, the tools used, the model that served it and the cost", via: "Trace under every answer" },
];

const box = (title: string, items: string[], rec = false) => (
  <div className={`option ${rec ? "rec" : ""}`} key={title}>
    <b>{title}</b>
    <ul style={{ margin: "6px 0 0", paddingLeft: 18, color: "#9CA3AF", fontSize: 12.5 }}>{items.map((i) => <li key={i}>{i}</li>)}</ul>
  </div>
);

export default function Architecture() {
  return (
    <div>
      <h1 className="page-title">Architecture</h1>
      <p className="page-sub">
        Same Hub, re-platformed. Vercel takes the experience and agent layer (augment + connect). The domain apps, the lakehouse and
        identity stay on Databricks. One boundary, crossed in one file: <span className="mono">lib/databricks.ts</span>.
      </p>

      <div className="arch-canvas">
        <svg className="arch-svg" viewBox="0 0 800 396" preserveAspectRatio="xMidYMid meet">
          <rect x="2" y="60" width="796" height="76" rx="12" fill="rgba(91,108,255,0.06)" stroke="rgba(91,108,255,0.35)" strokeDasharray="4 4" />
          <rect x="2" y="146" width="700" height="162" rx="12" fill="rgba(255,179,0,0.04)" stroke="rgba(255,179,0,0.3)" strokeDasharray="4 4" />
          <text x="14" y="38" fill="#6B7280" fontSize="9" fontWeight="700" letterSpacing="2">USER</text>
          <text x="14" y="100" fill={BRAND} fontSize="9" fontWeight="800" letterSpacing="2">VERCEL</text>
          <text x="14" y="300" fill="#FFB300" fontSize="9" fontWeight="800" letterSpacing="2">DATABRICKS</text>
          <text x="14" y="360" fill="#6B7280" fontSize="9" fontWeight="700" letterSpacing="2">EXTERNAL</text>
          {flows.map(([a, b], i) => <path key={`s${i}`} className="arch-flow-static" d={path(a, b)} />)}
          {flows.map(([a, b], i) => <path key={`f${i}`} className="arch-flow" d={path(a, b)} />)}
          {nodes.map((n) => {
            const g = (
              <g className="arch-node" transform={`translate(${n.x},${n.y})`}>
                <rect width={n.w} height={n.h} rx="10" ry="10" fill={n.fill} stroke={n.stroke} strokeWidth={n.id === "master" ? 2 : 1.6} />
                <text x={n.w / 2} y={n.h / 2 - 2} textAnchor="middle" fill={n.text} fontSize={n.id === "master" ? 13 : 12} fontWeight="700" fontFamily="Inter, sans-serif">{n.label}</text>
                <text x={n.w / 2} y={n.h / 2 + 14} textAnchor="middle" fill={n.text === "#fff" ? "rgba(255,255,255,0.78)" : "#6B7280"} fontSize="10" fontFamily="Inter, sans-serif">{n.sub}</text>
              </g>
            );
            return n.href ? <a key={n.id} href={n.href}>{g}</a> : <g key={n.id}>{g}</g>;
          })}
        </svg>
        <div style={{ marginTop: 12, fontSize: 11, color: "#6B7280", fontStyle: "italic" }}>
          What changed from the Databricks-only build: the Master App and Supervisor Agent moved to Vercel, and AI Gateway replaced the single
          model endpoint. Everything in the amber band is untouched. Click a node to open that page.
        </div>
      </div>

      <div className="section-heading">What Moves, What Stays</div>
      <div className="grid g2">
        <div className="card-dark">
          <div className="section-title">On Vercel (new)</div>
          <div className="grid" style={{ gap: 10 }}>
            {box("Next.js 16 + Cache Components", ["Static shell from the CDN", "\"use cache\" reads with cacheTag + cacheLife", "Webhook from Databricks → revalidateTag on just the changed data"], true)}
            {box("AI SDK: Supervisor Agent", ["One typed, read-only tool per app", "Step cap + token cap = bounded cost per answer", "Trace per answer: model, tokens, cost, time"])}
            {box("AI Gateway", ["Model is a config string", "Cross-vendor fallbacks in the same request", "Tags for spend by feature"])}
            {box("Vercel Workflows", ["Recovery run: assess → options → draft → approve → write back", "Step retries, persisted results, survives deploys", "Human approval as a durable hook"])}
            {box("Fluid Compute · Preview · Instant Rollback", ["Active-CPU pricing for I/O-bound AI work", "Preview per PR, promote, roll back in seconds"])}
          </div>
        </div>
        <div className="card-dark">
          <div className="section-title">Stays on Databricks</div>
          <div className="grid" style={{ gap: 10 }}>
            {box("Lakehouse: Unity Catalog airline_hub.*", ["System of record, pipelines, lineage, governance", "Why it stays: data gravity, governance, existing pipelines and commit spend"])}
            {box("Domain apps: RMS, Reliability, Crew, Disruption", ["Keep owning their logic and tables", "The agent reads the same tables they own"])}
            {box("Identity + network", ["Service principal via OAuth M2M: SELECT airline_hub.*, INSERT recovery_plans only", "Production path: Secure Compute static IPs on the workspace IP access list, or PrivateLink"])}
          </div>
          <div className="callout" style={{ marginTop: 12 }}>
            The boundary rule: Vercel never stores airline operational data. It caches query results with short lifetimes and explicit tags,
            and its only write is an approved recovery plan, through a durable, audited workflow.
          </div>
        </div>
      </div>

      <div className="section-heading">User Interaction Flow</div>
      <div className="card-dark">
        <p style={{ marginTop: 0, color: "#9CA3AF", fontSize: 13 }}>A single question travels through 7 layers. Every step is visible in the answer&apos;s trace.</p>
        <div className="flow-list">
          {flow.map((f, i) => (
            <div className="flow-row" key={i}>
              <div className="flow-step">{i + 1}</div>
              <div className="flow-content">
                <div className="flow-who"><strong>{f.who}</strong> — {f.action}</div>
                <div className="flow-via">{f.via}</div>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="section-heading">Design Principles</div>
      <div className="principle-grid">
        {[
          { t: "Minimal clicks", d: "Every critical action reachable in ≤ 3 taps" },
          { t: "Opinionated defaults", d: "AI surfaces the recommended action; a human confirms" },
          { t: "Data stays home", d: "Lakehouse is the system of record; Vercel caches, never stores" },
          { t: "Bounded AI", d: "Read-only tools, step and token caps, cost on every answer" },
          { t: "Progressive disclosure", d: "Summary tiles on Home; detail on demand" },
          { t: "Governed", d: "Unity Catalog grants on a least-privilege service principal" },
        ].map((p) => (
          <div className="principle-card" key={p.t}>
            <div className="principle-rule"></div>
            <div className="principle-title">{p.t}</div>
            <div className="principle-detail">{p.d}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

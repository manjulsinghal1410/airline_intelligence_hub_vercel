// Fully static page: prerendered at build, served from the CDN, zero function invocations.

const box = (title: string, items: string[], cls = "") => (
  <div className={`option ${cls}`}>
    <b>{title}</b>
    <ul style={{ margin: "6px 0 0", paddingLeft: 18 }}>{items.map((i) => <li key={i}>{i}</li>)}</ul>
  </div>
);

export default function Architecture() {
  return (
    <>
      <h1>Where Vercel fits</h1>
      <p className="sub">
        Role: <b>augment + connect</b>. Vercel takes the experience and agent layer of the Airline Intelligence Hub.
        The lakehouse, the domain services and identity stay where they are. One boundary, crossed in one file
        (<span className="mono">lib/databricks.ts</span>), with a least-privilege service principal.
      </p>
      <div className="grid g2">
        <section className="panel">
          <div className="panel-head"><h2>On Vercel (new)</h2><span className="badge b-static">this repo: apps/web</span></div>
          <div className="grid" style={{ gap: 10 }}>
            {box("Next.js 16 + Cache Components", ["Static shell from the CDN", "\"use cache\" panels with cacheTag + cacheLife", "Webhook → revalidateTag(expire: 0) on ops changes"], "rec")}
            {box("AI SDK ToolLoopAgent (copilot)", ["5 typed read-only tools, one per domain", "Step cap + token cap = bounded cost per turn", "Per-turn trace: model, tokens, $ and time"])}
            {box("AI Gateway", ["One API, model = config string", "Cross-vendor fallbacks: Anthropic → OpenAI → Google", "Tags for spend by feature"])}
            {box("Vercel Workflows (durable)", ["Recovery run: assess → options → draft → approve → write back", "Step retries, persisted results, survives deploys", "Human approval as a durable hook"])}
            {box("Fluid Compute + Preview/Instant Rollback", ["Active-CPU pricing for I/O-bound AI work", "Preview per PR, promote, instant rollback"])}
          </div>
        </section>
        <section className="panel">
          <div className="panel-head"><h2>Stays with the customer</h2><span className="badge">mocked: apps/databricks-mock</span></div>
          <div className="grid" style={{ gap: 10 }}>
            {box("Databricks lakehouse (AWS)", ["Unity Catalog airline_hub.* tables: system of record", "SQL warehouse, pipelines, lineage, governance", "Why it stays: data gravity, governance, existing pipelines and commit spend"])}
            {box("Domain services (RMS, Disruption, Reliability, Crew)", ["Keep owning their logic and tables", "Copilot reads the same tables they own"])}
            {box("Identity + network", ["Service principal via OAuth M2M, SELECT airline_hub.*, INSERT recovery_plans only", "Production path: Secure Compute static IPs on the workspace IP access list, or VPC peering + PrivateLink"])}
          </div>
          <div className="callout" style={{ marginTop: 12 }}>
            The boundary rule: Vercel never stores airline operational data. It caches query results with short lifetimes and
            explicit tags, and its only write is an approved recovery plan, through a durable, audited workflow.
          </div>
        </section>
      </div>
    </>
  );
}

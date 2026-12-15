"use client";
export default function Error({ error, reset }: { error: Error; reset: () => void }) {
  return (
    <div className="panel">
      <h2>Couldn&apos;t reach the customer&apos;s data</h2>
      <p className="muted mono">{error.message}</p>
      <p className="muted">The Vercel app is up; the Databricks side did not answer. Cached panels keep serving until they expire.</p>
      <button onClick={reset}>Retry</button>
    </div>
  );
}

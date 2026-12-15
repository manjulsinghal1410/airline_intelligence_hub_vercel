"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";

// Client pieces of the original Hub shell (TopNav clock, sidebar nav, Supervisor
// Agent bottom bar), ported from apps/hub/static/app.js to React components.

export function LiveClock() {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    setNow(new Date());
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);
  if (!now) return <div className="live-clock"><span>--:--:-- <small>LOCAL</small></span><small>UTC</small></div>;
  const utc = now.toISOString().slice(11, 19);
  const local = now.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
  const date = now.toLocaleDateString("en-GB", { weekday: "short", day: "2-digit", month: "short" });
  return (
    <div className="live-clock">
      <span>{local} <small>LOCAL</small></span>
      <small>{utc} UTC · {date}</small>
    </div>
  );
}

const NAV: { href: string; label: string; sub?: boolean }[] = [
  { href: "/", label: "Home" },
  { href: "/rms", label: "Revenue Management" },
  { href: "/rms/margin-review", label: "Morning review", sub: true },
  { href: "/reliability", label: "Fleet Reliability" },
  { href: "/crew", label: "Crew Optimiser" },
  { href: "/disruption", label: "Disruption Engine" },
  { href: "/agent", label: "Supervisor Agent" },
  { href: "/architecture", label: "Architecture" },
];

export function SidebarNav() {
  const path = usePathname();
  return (
    <>
      {NAV.map((n) => {
        const active = n.href === "/" ? path === "/" : n.href === "/rms" ? path === "/rms" : path.startsWith(n.href);
        return (
          <Link key={n.href} href={n.href} className={`nav-item ${active ? "active" : ""}`} style={{ textDecoration: "none", ...(n.sub ? { paddingLeft: 40, fontSize: 12.5 } : {}) }}>
            <span className="nav-bullet"></span>
            <span>{n.label}</span>
          </Link>
        );
      })}
    </>
  );
}

/** The Hub's bottom bar: every page can hand a question to the Supervisor Agent. */
export function BottomBar() {
  const router = useRouter();
  const [text, setText] = useState("");
  const send = () => {
    if (!text.trim()) return;
    router.push(`/agent?q=${encodeURIComponent(text)}`);
    setText("");
  };
  return (
    <div className="bottombar">
      <div style={{ flex: 1, position: "relative" }}>
        <input
          className="text-input"
          style={{ width: "100%" }}
          placeholder="Ask anything: revenue, reliability, crew, disruption…"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && send()}
        />
      </div>
      <button className="btn" onClick={send} disabled={!text.trim()}>Send →</button>
    </div>
  );
}

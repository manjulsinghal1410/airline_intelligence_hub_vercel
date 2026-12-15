import "./hub.css";
import "./extras.css";
import { Suspense } from "react";
import { BottomBar, LiveClock, SidebarNav } from "@/components/shell";
import { FlightTicker, TickerFallback } from "@/components/panels";

export const metadata = {
  title: "Airline Intelligence Hub · on Vercel",
  description: "The Airline Intelligence Hub, re-platformed on Vercel over the airline's Databricks lakehouse.",
  icons: { icon: "/static/assets/zz-favicon.svg" },
};

/**
 * The original Hub shell (TopNav, LIVE OPS ticker, sidebar, bottom bar), same
 * class names and layout as apps/hub/static/app.js. Everything here except the
 * ticker data is static and ships in the prerendered shell; the ticker streams in
 * from a tag-cached query.
 */
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800;900&family=JetBrains+Mono:wght@400;600&display=swap" rel="stylesheet" />
      </head>
      <body>
        <div className="app-shell">
          <header className="topnav">
            <div className="topnav-logo">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/static/assets/zz-logo.svg" alt="ZZ Airways Intelligence Hub" className="topnav-logo-svg" style={{ height: 38, maxWidth: "200px" }} />
            </div>
            <div className="topnav-title">
              Operations Intelligence Centre
              <small>Served by Vercel · Data in Databricks</small>
            </div>
            <div className="topnav-right">
              <LiveClock />
              <div className="user-chip">
                <div className="user-avatar">OC</div>
                <div className="user-chip-meta"><span>Ops Controller</span><small>demo user</small></div>
              </div>
            </div>
          </header>
          <Suspense fallback={<TickerFallback />}><FlightTicker /></Suspense>
          <aside className="sidebar">
            <div className="sidebar-section-label">Navigation</div>
            <Suspense fallback={null}><SidebarNav /></Suspense>
            <div className="sidebar-status">
              <div className="dbx-badge"><span className="dbx-badge-dot"></span><span>VERCEL × DATABRICKS</span></div>
            </div>
          </aside>
          <main className="main">{children}</main>
          <BottomBar />
        </div>
      </body>
    </html>
  );
}

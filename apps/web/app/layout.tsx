import "./globals.css";
import Link from "next/link";

export const metadata = {
  title: "ZZ Airways · Ops Hub on Vercel",
  description: "Ops cockpit, copilot and durable recovery workflow over the airline's Databricks lakehouse.",
};

// The layout is fully static: part of the prerendered shell served from the CDN.
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <nav className="nav">
          <Link href="/" className="brand"><span>ZZ</span> Ops Hub</Link>
          <Link href="/">Cockpit</Link>
          <Link href="/copilot">Copilot</Link>
          <Link href="/recovery">Recovery</Link>
          <Link href="/architecture">Architecture</Link>
          <div className="spacer" />
          <span className="badge">Data: Databricks (customer) · App: Vercel</span>
        </nav>
        <main>{children}</main>
      </body>
    </html>
  );
}

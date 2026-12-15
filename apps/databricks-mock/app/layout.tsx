export const metadata = { title: "Mock Databricks workspace (customer's existing world)" };
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body style={{ fontFamily: "ui-sans-serif, system-ui", maxWidth: 760, margin: "40px auto", padding: "0 16px", lineHeight: 1.5 }}>{children}</body>
    </html>
  );
}

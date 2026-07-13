import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";

export const metadata: Metadata = {
  title: "Metro Time-Off Tracker",
  description: "Employee sick/vacation time tracking for Metro Access Control",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <header className="site-header">
          <div className="container header-inner">
            <div className="brand">
              <span className="brand-mark">MAC</span>
              <span className="brand-name">Metro Time-Off Tracker</span>
            </div>
            <nav className="nav">
              <Link href="/">Dashboard</Link>
              <Link href="/log">Weekly Log</Link>
              <Link href="/employees">Employees</Link>
            </nav>
          </div>
        </header>
        <main className="container">{children}</main>
        <footer className="container site-footer">
          Balances are computed from the entry ledger — never stored. Unused hours expire at
          each employee&apos;s anniversary (no carryover).
        </footer>
      </body>
    </html>
  );
}

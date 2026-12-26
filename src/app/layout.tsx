import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";

export const metadata: Metadata = {
  title: "Hacktoria CTF",
  description: "Story driven OSINT Capture the Flag events by Hacktoria.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <header className="site-header">
          <Link href="/" className="brand">HACKTORIA <span>CTF</span></Link>
          <nav>
            <Link href="/events">Events</Link>
            <Link href="/teams">Teams</Link>
            <Link href="/login">Login</Link>
          </nav>
        </header>
        <main>{children}</main>
        <footer className="site-footer">
          <p>Hacktoria &middot; ctf.hacktoria.com &middot; Story Driven OSINT Capture the Flag</p>
        </footer>
      </body>
    </html>
  );
}

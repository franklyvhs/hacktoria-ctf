import type { Metadata } from "next";
import Link from "next/link";
import { Chakra_Petch, JetBrains_Mono } from "next/font/google";
import "./globals.css";

const chakraPetch = Chakra_Petch({
  subsets: ["latin"],
  weight: ["400", "600", "700"],
  variable: "--font-heading",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "700"],
  variable: "--font-text",
});

export const metadata: Metadata = {
  title: "Hacktoria CTF",
  description: "Story driven OSINT Capture the Flag events by Hacktoria.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${chakraPetch.variable} ${jetbrainsMono.variable}`}>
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
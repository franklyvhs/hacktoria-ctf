import type { Metadata } from "next";
import Link from "next/link";
import { Chakra_Petch, JetBrains_Mono } from "next/font/google";
import NavAuth from "@/components/NavAuth";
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
  icons: {
    icon: "/brand/hacktoria-favicon.svg",
    apple: "/brand/hacktoria-social.svg",
  },
  openGraph: {
    title: "Hacktoria CTF",
    description: "Story driven OSINT Capture the Flag events by Hacktoria.",
    images: ["/brand/hacktoria-social.svg"],
  },
  twitter: {
    card: "summary",
    images: ["/brand/hacktoria-social.svg"],
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${chakraPetch.variable} ${jetbrainsMono.variable}`}>
      <body>
        <header className="site-header">
          <div className="wrap header-inner">
            <Link href="/" className="brand" aria-label="Hacktoria CTF home">
              <img src="/brand/hacktoria-long.svg" alt="Hacktoria CTF" className="brand-logo" />
            </Link>
            <nav>
              <Link href="/events">Events</Link>
              <Link href="/scoreboard">Scoreboard</Link>
              <Link href="/story">Story</Link>
              <Link href="/how-to-play">How to play</Link>
              <NavAuth />
            </nav>
          </div>
        </header>
        <main className="wrap">{children}</main>
        <footer className="site-footer">
          <div className="wrap">
            <p>Hacktoria &middot; ctf.hacktoria.com &middot; Story Driven OSINT Capture the Flag</p>
          </div>
        </footer>
      </body>
    </html>
  );
}
"use client";

import { useState } from "react";
import Link from "next/link";
import NavAuth from "@/components/NavAuth";

/**
 * Site navigation with mobile hamburger. Desktop: inline links right of the
 * logo. Mobile (<=720px): logo left, hamburger right, links drop down under
 * the header. Any click on a link closes the dropdown again.
 */
export default function SiteNav() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        className="nav-toggle"
        aria-label="Toggle menu"
        aria-expanded={open}
        aria-controls="site-nav"
        onClick={() => setOpen((v) => !v)}
      >
        <span />
        <span />
        <span />
      </button>
      <nav id="site-nav" className={`site-nav${open ? " open" : ""}`} onClick={() => setOpen(false)}>
        <Link href="/events">Events</Link>
        <Link href="/teams">Teams</Link>
        <Link href="/scoreboard">Scoreboard</Link>
        <Link href="/write-ups">Write-ups</Link>
        <Link href="/story">Story</Link>
        <Link href="/faq">FAQ</Link>
        <a
          className="nav-social"
          href="https://bsky.app/profile/hacktoria.com"
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Hacktoria on Bluesky"
        >
          <svg viewBox="0 0 24 24" fill="currentColor" role="img"><path d="M12 10.8c-1.087-2.114-4.046-6.053-6.798-7.995C2.566.944 1.005 1.176 1.005 4.303c0 .713.404 5.966.64 6.818.833 3.014 3.798 3.799 6.483 3.326-3.627.62-6.85 2.238-2.708 7.013 4.456 4.59 6.08-2.063 6.58-4.453.5 2.39 2.124 9.043 6.58 4.453 4.142-4.775.919-6.393-2.708-7.013 2.685.473 5.65-.312 6.483-3.326.236-.852.64-6.105.64-6.818 0-3.127-1.561-2.36-4.197.502C16.046 4.747 13.087 8.686 12 10.8Z" /></svg>
        </a>
        <a
          className="nav-social"
          href="https://x.com/hacktoria"
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Hacktoria on X"
        >
          <svg viewBox="0 0 24 24" fill="currentColor" role="img"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" /></svg>
        </a>
        <a
          className="nav-social"
          href="https://www.linkedin.com/company/hacktoria-osint-ctf"
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Hacktoria on LinkedIn"
        >
          <svg viewBox="0 0 24 24" fill="currentColor" role="img"><path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433c-1.144 0-2.063-.926-2.063-2.065 0-1.138.92-2.063 2.063-2.063 1.14 0 2.064.925 2.064 2.063 0 1.139-.925 2.065-2.064 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.225 0z" /></svg>
        </a>
        <NavAuth />
      </nav>
    </>
  );
}

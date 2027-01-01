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
        <Link href="/story">Story</Link>
        <Link href="/write-ups">Write-ups</Link>
        <Link href="/faq">FAQ</Link>
        <NavAuth />
      </nav>
    </>
  );
}

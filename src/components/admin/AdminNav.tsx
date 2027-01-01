"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/admin/events", label: "Events" },
  { href: "/admin/pages", label: "Pages" },
  { href: "/admin/write-ups", label: "Write-ups" },
  { href: "/admin/analytics", label: "Analytics" },
];

export default function AdminNav() {
  const path = usePathname();
  return (
    <nav className="admin-nav">
      {LINKS.map((l) => (
        <Link key={l.href} href={l.href} className={path.startsWith(l.href) ? "on" : ""}>
          {l.label}
        </Link>
      ))}
    </nav>
  );
}

"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";

/**
 * Tiny self-hosted page-view beacon. One POST per visited path records
 * path + referrer; on route change or tab close a beacon reports how long
 * the page was visible. No third-party scripts; the only cookie is a
 * random session id set by /api/track.
 */
export default function Analytics() {
  const pathname = usePathname();
  const pathRef = useRef<string | null>(null);
  const startRef = useRef(0);
  const idRef = useRef<string | null>(null);

  useEffect(() => {
    const now = Date.now();
    // Close out the previous path on client-side navigation.
    if (pathRef.current && pathRef.current !== pathname) {
      sendDuration(
        pathRef.current,
        idRef.current,
        Math.round((now - startRef.current) / 1000)
      );
    }
    pathRef.current = pathname;
    startRef.current = now;
    idRef.current = null;

    fetch("/api/track", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ path: pathname, referrer: document.referrer || null }),
      keepalive: true,
    })
      .then((r) => r.json())
      .then((d: { id?: string | null }) => {
        if (d && d.id) idRef.current = d.id;
      })
      .catch(() => {});

    const onHide = () => {
      sendDuration(
        pathRef.current,
        idRef.current,
        Math.round((Date.now() - startRef.current) / 1000)
      );
    };
    window.addEventListener("pagehide", onHide);
    return () => window.removeEventListener("pagehide", onHide);
  }, [pathname]);

  return null;
}

function sendDuration(path: string | null, id: string | null, seconds: number) {
  if (!path || !id || seconds < 1) return;
  const body = JSON.stringify({ id, path, durationSeconds: seconds });
  if (navigator.sendBeacon) {
    navigator.sendBeacon("/api/track", new Blob([body], { type: "application/json" }));
  } else {
    fetch("/api/track", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
      keepalive: true,
    }).catch(() => {});
  }
}

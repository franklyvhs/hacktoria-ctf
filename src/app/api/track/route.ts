import { NextResponse, type NextRequest } from "next/server";
import { createHmac } from "crypto";
import { createClient } from "@/lib/supabase/server";

/**
 * Page-view recorder for the self-hosted analytics. Two payload shapes:
 *  - { path, referrer }  -> record a new page view, returns its row id
 *  - { id, path, durationSeconds } -> close out a view with its duration
 * Writes go through the security definer functions record_page_view /
 * finish_page_view, because the table's SELECT policy is staff-only and
 * INSERT ... RETURNING would trip it. Staff traffic is not recorded, so
 * testing does not pollute the numbers.
 */
export async function POST(request: NextRequest) {
  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return new NextResponse(null, { status: 204 });
  }
  const path =
    typeof body.path === "string" && body.path.startsWith("/")
      ? body.path.slice(0, 200)
      : null;
  if (!path) return new NextResponse(null, { status: 204 });

  const supabase = createClient();

  // Bots and scanner noise never reach the numbers: known crawler
  // user-agents and obvious probe paths are skipped entirely.
  const ua = request.headers.get("user-agent") ?? "";
  const BOT_UA =
    /bot|crawl|spider|slurp|bingpreview|headless|curl|wget|python-requests|go-http-client|uptime|monitor|lighthouse|semrush|ahrefs|mj12/i;
  const JUNK_PATH =
    /\.(php|env|git|asp|aspx|jsp|sql)$|\/(wp-(admin|login|content|includes)|administrator|phpmyadmin|xmlrpc\.php|vendor|\.git)/i;
  if (BOT_UA.test(ua) || JUNK_PATH.test(path)) {
    return new NextResponse(null, { status: 204 });
  }

  // Cookieless visitor id (Plausible-style): a salted hash of IP + UA +
  // today's date, computed per request. Same visitor = same id within a
  // day (uniques + bounce + duration still work); the hash rotates daily
  // so nothing is trackable across days, and the raw IP is never stored.
  const ip = (request.headers.get("x-forwarded-for") ?? "").split(",")[0].trim();
  const day = new Date().toISOString().slice(0, 10);
  const salt = process.env.ANALYTICS_SALT ?? "hacktoria-analytics-salt";
  const sid = createHmac("sha256", salt)
    .update([ip, ua, day].join("|"))
    .digest("hex")
    .slice(0, 32);

  // Duration beacon: close out the view this session created earlier.
  const id = body.id != null ? String(body.id) : null;
  const duration = Number(body.durationSeconds);
  if (id && duration >= 1 && duration <= 6 * 60 * 60) {
    const { error: durError } = await supabase.rpc("finish_page_view", {
      p_id: Number(id),
      p_session: sid,
      p_seconds: Math.round(duration),
    });
    if (durError) console.error("finish_page_view failed:", durError.message);
    return new NextResponse(null, { status: 204 });
  }

  // Staff browsing is not part of the visitor numbers.
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (user) {
    const { data: isStaff } = await supabase.rpc("is_super_admin", {
      p_user: user.id,
    });
    if (isStaff) return new NextResponse(null, { status: 204 });
  }

  const country = request.headers.get("x-vercel-ip-country")?.slice(0, 8) ?? null;
  const device = /mobile|android|iphone/i.test(ua)
    ? "mobile"
    : /ipad|tablet/i.test(ua)
    ? "tablet"
    : "desktop";

  let referrer: string | null = null;
  const rawRef = typeof body.referrer === "string" ? body.referrer : "";
  if (rawRef) {
    try {
      const u = new URL(rawRef);
      const own = request.headers.get("host") ?? "";
      if (u.host !== own) referrer = u.host.slice(0, 200);
    } catch {
      referrer = null;
    }
  }

  const { data: viewId, error: rpcError } = await supabase.rpc("record_page_view", {
    p_session: sid,
    p_path: path,
    p_referrer: referrer,
    p_country: country,
    p_device: device,
  });
  if (rpcError) {
    console.error("record_page_view failed:", rpcError.message);
    return NextResponse.json({ id: null, error: rpcError.message });
  }

  return NextResponse.json({ id: viewId ?? null });
}

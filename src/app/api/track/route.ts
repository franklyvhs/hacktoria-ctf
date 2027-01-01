import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

/**
 * Page-view recorder for the self-hosted analytics. Two payload shapes:
 *  - { path, referrer }  -> record a new page view, returns its row id
 *  - { id, path, durationSeconds } -> close out a view with its duration
 * Staff (super admins) are not recorded, so testing does not pollute the
 * numbers. Referrers are reduced to the host and internal navigation is
 * not stored as a referrer.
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

  let sid = request.cookies.get("ctf_sid")?.value;
  let fresh = false;
  if (!sid) {
    sid = crypto.randomUUID();
    fresh = true;
  }

  // Duration beacon: update the row this session created earlier.
  const id = typeof body.id === "string" ? body.id : null;
  const duration = Number(body.durationSeconds);
  if (id && duration >= 1 && duration <= 6 * 60 * 60) {
    await supabase
      .from("page_views")
      .update({ duration_seconds: Math.round(duration) })
      .eq("id", Number(id))
      .eq("session_id", sid);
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
  const ua = request.headers.get("user-agent") ?? "";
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

  const { data: row, error: insertError } = await supabase
    .from("page_views")
    .insert({
      session_id: sid,
      path,
      referrer,
      country,
      device,
      user_id: user?.id ?? null,
    })
    .select("id")
    .single();

  if (insertError) {
    // Surface the reason (schema cache, missing grant/policy) instead of
    // silently dropping the page view.
    console.error("track insert failed:", insertError.message);
    return NextResponse.json({ id: null, error: insertError.message });
  }

  const res = NextResponse.json({ id: row?.id ?? null });
  if (fresh) {
    res.cookies.set("ctf_sid", sid, {
      path: "/",
      maxAge: 60 * 60 * 24 * 365,
      sameSite: "lax",
      httpOnly: true,
    });
  }
  return res;
}

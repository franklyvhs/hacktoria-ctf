import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

/**
 * Magic-link landing: Supabase redirects here with a ?code= param after the
 * player clicks the link in their email. Exchange it for a session cookie
 * and send them to the events page.
 */
export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");

  if (code) {
    const supabase = createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      // After login, land on the Teams page: new players create or join
      // their team there; returning players see a link to their team.
      return NextResponse.redirect(`${origin}/teams`);
    }
  }

  // Missing or expired code: back to login to request a fresh link.
  return NextResponse.redirect(`${origin}/login`);
}
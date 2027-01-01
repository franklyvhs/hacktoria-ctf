import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

/**
 * Write-up image upload. The browser posts to this same-origin endpoint
 * (images are also served back same-origin via /api/writeup-file), so the
 * client never talks to the storage endpoint directly. Any squad member of
 * the team, while the event is in its write-ups window.
 */
export async function POST(request: NextRequest) {
  const supabase = createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Log in to upload images." }, { status: 401 });

  const form = await request.formData();
  const eventId = String(form.get("event_id") ?? "");
  const teamId = String(form.get("team_id") ?? "");
  const file = form.get("file");
  if (!eventId || !teamId || !(file instanceof File)) {
    return NextResponse.json({ error: "Missing upload data." }, { status: 400 });
  }

  // Write-ups are per squad: any squad member of this team can upload.
  const { data: mySquad } = await supabase
    .from("squad_members")
    .select("sub_team_id, squads!inner(team_id)")
    .eq("user_id", user.id)
    .eq("squads.team_id", teamId)
    .maybeSingle();
  if (!mySquad) {
    return NextResponse.json(
      { error: "Join a squad in this team to upload write-up images." },
      { status: 403 }
    );
  }

  const { data: ev } = await supabase
    .from("events")
    .select("status")
    .eq("id", eventId)
    .maybeSingle();
  if (!ev || ev.status !== "writeups") {
    return NextResponse.json({ error: "The write-ups window is closed." }, { status: 403 });
  }

  const name = file.name.replace(/[^\w.\-]+/g, "_");
  const path = eventId + "/" + teamId + "/" + name;
  const bytes = await file.arrayBuffer();
  const { error } = await supabase.storage.from("writeups").upload(path, bytes, {
    contentType: "image/webp",
    upsert: true,
  });
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ path });
}

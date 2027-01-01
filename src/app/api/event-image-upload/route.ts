import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

/**
 * Featured image upload for events. Super admins only. The image lands in
 * the public "event-images" bucket and is immediately set as the event's
 * image_path, so one request does the whole job.
 */
export async function POST(request: NextRequest) {
  const supabase = createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Log in first." }, { status: 401 });

  const { data: isAdmin } = await supabase.rpc("is_super_admin", { p_user: user.id });
  if (!isAdmin) return NextResponse.json({ error: "Super admins only." }, { status: 403 });

  const form = await request.formData();
  const eventId = String(form.get("event_id") ?? "");
  const file = form.get("file");
  if (!eventId || !(file instanceof File)) {
    return NextResponse.json({ error: "Missing upload data." }, { status: 400 });
  }

  const { data: ev } = await supabase.from("events").select("id").eq("id", eventId).maybeSingle();
  if (!ev) return NextResponse.json({ error: "Unknown event." }, { status: 404 });

  const name = file.name.replace(/[^\w.\-]+/g, "_");
  const path = eventId + "/" + name;
  const bytes = await file.arrayBuffer();
  const { error } = await supabase.storage.from("event-images").upload(path, bytes, {
    contentType: file.type || "image/jpeg",
    upsert: true,
  });
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  const { error: updError } = await supabase
    .from("events")
    .update({ image_path: path })
    .eq("id", eventId);
  if (updError) return NextResponse.json({ error: updError.message }, { status: 400 });
  return NextResponse.json({ path });
}

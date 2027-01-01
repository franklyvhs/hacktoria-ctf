import { NextResponse, type NextRequest } from "next/server";
import sharp from "sharp";
import { createClient } from "@/lib/supabase/server";

/**
 * Featured image upload for events. Super admins only. Images are processed
 * with sharp before storage: a main variant (max 1600px wide, WebP) for the
 * event detail page and a thumbnail (max 480px wide, WebP) for the archive
 * cards. The thumbnail path is derived from the main path: "{base}.webp" ->
 * "{base}-thumb.webp". The event stores the main path in image_path.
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

  const bytes = Buffer.from(await file.arrayBuffer());
  let main: Buffer;
  let thumb: Buffer;
  try {
    main = await sharp(bytes)
      .resize({ width: 1600, withoutEnlargement: true })
      .webp({ quality: 82 })
      .toBuffer();
    thumb = await sharp(bytes)
      .resize({ width: 480, withoutEnlargement: true })
      .webp({ quality: 78 })
      .toBuffer();
  } catch {
    return NextResponse.json({ error: "That file is not a valid image." }, { status: 400 });
  }

  const base = file.name.replace(/\.[^.]+$/, "").replace(/[^\w\-]+/g, "_") || "featured";
  const path = eventId + "/" + base + ".webp";
  const thumbPath = eventId + "/" + base + "-thumb.webp";

  const { error } = await supabase.storage.from("event-images").upload(path, main, {
    contentType: "image/webp",
    upsert: true,
  });
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  const { error: thumbError } = await supabase.storage.from("event-images").upload(thumbPath, thumb, {
    contentType: "image/webp",
    upsert: true,
  });
  if (thumbError) return NextResponse.json({ error: thumbError.message }, { status: 400 });

  const { error: updError } = await supabase
    .from("events")
    .update({ image_path: path })
    .eq("id", eventId);
  if (updError) return NextResponse.json({ error: updError.message }, { status: 400 });
  return NextResponse.json({ path, thumbPath });
}

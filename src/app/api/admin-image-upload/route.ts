import { NextResponse, type NextRequest } from "next/server";
import sharp from "sharp";
import { createClient } from "@/lib/supabase/server";

/**
 * Inline image upload for admin markdown fields (e.g. event briefings).
 * Super admins only. Images are resized to max 1600px wide WebP and stored
 * in the public event-images bucket under briefings/; the route returns the
 * public URL so the markdown can reference it directly.
 */
export async function POST(request: NextRequest) {
  const supabase = createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Log in first." }, { status: 401 });

  const { data: isAdmin } = await supabase.rpc("is_super_admin", { p_user: user.id });
  if (!isAdmin) return NextResponse.json({ error: "Super admins only." }, { status: 403 });

  const form = await request.formData();
  const file = form.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "Missing upload data." }, { status: 400 });
  }

  const bytes = Buffer.from(await file.arrayBuffer());
  let img: Buffer;
  try {
    img = await sharp(bytes)
      .resize({ width: 1600, withoutEnlargement: true })
      .webp({ quality: 82 })
      .toBuffer();
  } catch {
    return NextResponse.json({ error: "That file is not a valid image." }, { status: 400 });
  }

  const base = file.name.replace(/\.[^.]+$/, "").replace(/[^\w\-]+/g, "_") || "image";
  const path = "briefings/" + Date.now() + "-" + base + ".webp";
  const { error } = await supabase.storage.from("event-images").upload(path, img, {
    contentType: "image/webp",
    upsert: true,
  });
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  const { data } = supabase.storage.from("event-images").getPublicUrl(path);
  return NextResponse.json({ url: data.publicUrl });
}

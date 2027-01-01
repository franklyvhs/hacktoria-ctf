import { createClient } from "@/lib/supabase/server";

/**
 * Serves files from the private writeups bucket with the bucket's own
 * access rules: authenticated users while the event is under review,
 * everyone once the event is finalized. This gives write-up images stable,
 * never-expiring URLs (signed URLs expire, which would break old write-ups).
 */
export async function GET(_req: Request, { params }: { params: { path: string[] } }) {
  const filePath = params.path.join("/");
  const supabase = createClient();
  const { data, error } = await supabase.storage.from("writeups").download(filePath);
  if (error || !data) {
    return new Response("Not found", { status: 404 });
  }
  return new Response(data, {
    headers: {
      "Content-Type": data.type || "application/octet-stream",
      "Cache-Control": "private, max-age=3600",
    },
  });
}

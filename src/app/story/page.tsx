import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { contentFor } from "@/lib/content";
import Markdown from "@/components/Markdown";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "The Story — Hacktoria CTF",
  description: "SERPENT, the most elusive clandestine espionage agency, and Special Agent K: you.",
};

export default async function StoryPage() {
  const supabase = createClient();
  const { data: rows } = await supabase
    .from("site_content")
    .select("key, content")
    .eq("key", "story");
  const body = contentFor(rows, "story");

  return (
    <>
      <h1 className="kicker">
        // <Link href="/">hacktoria</Link>
        <span className="sep"> / </span>
        story
      </h1>

      <Markdown text={body} />

      <p>
        <Link href="/how-to-play">How to play</Link>
        {" "}&middot;{" "}
        <Link href="/events">Browse the operations</Link>
      </p>
    </>
  );
}

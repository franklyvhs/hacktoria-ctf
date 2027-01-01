import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { contentFor } from "@/lib/content";
import Markdown from "@/components/Markdown";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "How to Play — Hacktoria CTF",
  description: "How Hacktoria CTF events work: teams, sub-teams, solving and write-ups.",
};

export default async function HowToPlayPage() {
  const supabase = createClient();
  const { data: rows } = await supabase
    .from("site_content")
    .select("key, content")
    .eq("key", "how_to_play");
  const body = contentFor(rows, "how_to_play");

  return (
    <>
      <h1 className="kicker">
        // <Link href="/">hacktoria</Link>
        <span className="sep"> / </span>
        how-to-play
      </h1>

      <Markdown text={body} />

      <p>
        <Link href="/events">Browse the events</Link>
        {" "}&middot;{" "}
        <Link href="/story">The story</Link>
      </p>
    </>
  );
}

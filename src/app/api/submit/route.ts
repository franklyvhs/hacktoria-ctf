import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { hashAnswer } from "@/lib/answers";

export async function POST(request: NextRequest) {
  const { challengeId, answer } = await request.json();
  if (!challengeId || typeof answer !== "string") {
    return NextResponse.json({ error: "Missing fields" }, { status: 400 });
  }

  const supabase = createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not logged in" }, { status: 401 });

  const { data: challenge } = await supabase
    .from("challenge_public")
    .select("id, event_id, published")
    .eq("id", challengeId)
    .eq("published", true)
    .single();
  if (!challenge) return NextResponse.json({ error: "Challenge not found" }, { status: 404 });

  const { data, error } = await supabase.rpc("submit_answer", {
    p_event: challenge.event_id,
    p_challenge: challengeId,
    p_answer_hash: hashAnswer(answer),
  });

  if (error) {
    // NOT_IN_SUB_TEAM is not an error state: the client shows the sub-team picker.
    if (error.message.includes("NOT_IN_SUB_TEAM")) {
      return NextResponse.json({ needsSubTeam: true });
    }
    return NextResponse.json({ error: error.message }, { status: 429 });
  }

  return NextResponse.json({ result: data }); // CORRECT | WRONG | ALREADY_SOLVED
}

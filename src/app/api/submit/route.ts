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

  if (data === "CORRECT") {
    // Fire-and-forget Discord notification (no await: never delay the answer check).
    notifyDiscord(supabase, challenge.event_id, challengeId, user.id).catch(() => {});
  }

  return NextResponse.json({ result: data }); // CORRECT | WRONG | ALREADY_SOLVED
}

/** Post a solve notification to the configured Discord webhook, if any. */
async function notifyDiscord(
  supabase: ReturnType<typeof createClient>,
  eventId: string,
  challengeId: string,
  userId: string
) {
  const webhookUrl = process.env.DISCORD_WEBHOOK_URL;
  if (!webhookUrl) return;

  const [{ data: event }, { data: challenge }, { data: mySub }] = await Promise.all([
    supabase.from("events").select("name, slug").eq("id", eventId).single(),
    supabase.from("challenge_public").select("title").eq("id", challengeId).single(),
    supabase
      .from("sub_team_members")
      .select("sub_team_id, sub_teams!inner(name, team:teams(name))")
      .eq("user_id", userId)
      .eq("sub_teams.event_id", eventId)
      .limit(1),
  ]);
  if (!event || !challenge) return;

  const subRow = (mySub as unknown as Record<string, any>[] | null)?.[0];
  const sub = subRow && (Array.isArray(subRow.sub_teams) ? subRow.sub_teams[0] : subRow.sub_teams);
  const team = sub?.team && (Array.isArray(sub.team) ? sub.team[0] : sub.team);
  const subTeamLabel = [team?.name, sub?.name].filter(Boolean).join(" / ") || "A sub-team";

  const { data: solveCount } = await supabase
    .from("solves")
    .select("id", { count: "exact", head: true })
    .eq("challenge_id", challengeId);

  const firstBlood = (solveCount ?? 0) <= 1;

  await fetch(webhookUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      embeds: [
        {
          title: `${firstBlood ? " First blood!" : " Challenge solved"}`,
          description: `**${subTeamLabel}** solved **${challenge.title}**`,
          url: `${process.env.NEXT_PUBLIC_SITE_URL ?? ""}/events/${event.slug}`,
          color: firstBlood ? 0xd43d3d : 0x4ade80,
        },
      ],
    }),
  });
}
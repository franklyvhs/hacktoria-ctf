import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { hashAnswer } from "@/lib/answers";

/**
 * Admin API. Every call verifies the caller is a super admin
 * (app.super_admins setting in Supabase) before touching data.
 */
async function requireAdmin() {
  const supabase = createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { supabase, ok: false as const };
  const { data: isAdmin } = await supabase.rpc("is_super_admin", { p_user: user.id });
  return { supabase, ok: !!isAdmin };
}

export async function POST(request: NextRequest) {
  const { supabase, ok } = await requireAdmin();
  if (!ok) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const body = await request.json();
  const { action } = body;

  if (action === "create_event") {
    const { data, error } = await supabase
      .from("events")
      .insert({
        slug: body.slug,
        name: body.name,
        briefing: body.briefing ?? "",
        starts_at: body.starts_at,
        ends_at: body.ends_at,
        status: "draft",
      })
      .select("id")
      .single();
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ id: data.id });
  }

  if (action === "add_challenge") {
    const { error } = await supabase.from("challenges").insert({
      event_id: body.event_id,
      title: body.title,
      description: body.description ?? "",
      points: Number(body.points),
      answer_hash: hashAnswer(body.answer),
      published: !!body.published,
    });
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ ok: true });
  }

  if (action === "set_status") {
    const { error } = await supabase
      .from("events")
      .update({ status: body.status })
      .eq("id", body.event_id);
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ ok: true });
  }

  if (action === "grade_writeup") {
    const { error } = await supabase
      .from("write_ups")
      .update({
        grade: body.grade,
        bonus_points: Number(body.bonus),
      })
      .eq("id", body.writeup_id);
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    const { error: adjError } = await supabase.from("score_adjustments").insert({
      sub_team_id: body.sub_team_id,
      points: Number(body.bonus),
      reason: `Write-up bonus (${body.grade})`,
    });
    if (adjError) return NextResponse.json({ error: adjError.message }, { status: 400 });
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "Unknown action" }, { status: 400 });
}

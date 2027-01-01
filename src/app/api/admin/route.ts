import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { hashAnswer } from "@/lib/answers";

/**
 * Admin API. Every call verifies the caller is a super admin
 * (public.super_admins table) before touching data.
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
        writeup_bonus_okay: Number(body.writeup_bonus_okay ?? 25),
        writeup_bonus_decent: Number(body.writeup_bonus_decent ?? 50),
        writeup_bonus_perfect: Number(body.writeup_bonus_perfect ?? 100),
      })
      .select("id")
      .single();
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ id: data.id });
  }

  if (action === "update_event") {
    // Partial update: only the fields the admin actually sent are touched.
    const patch: Record<string, unknown> = {};
    if (body.name !== undefined) patch.name = body.name;
    if (body.slug !== undefined) patch.slug = body.slug;
    if (body.briefing !== undefined) patch.briefing = body.briefing;
    if (body.starts_at !== undefined) patch.starts_at = body.starts_at;
    if (body.ends_at !== undefined) patch.ends_at = body.ends_at;
    if (body.writeup_bonus_okay !== undefined) patch.writeup_bonus_okay = Number(body.writeup_bonus_okay);
    if (body.writeup_bonus_decent !== undefined) patch.writeup_bonus_decent = Number(body.writeup_bonus_decent);
    if (body.writeup_bonus_perfect !== undefined) patch.writeup_bonus_perfect = Number(body.writeup_bonus_perfect);
    if (!Object.keys(patch).length) {
      return NextResponse.json({ error: "Nothing to update" }, { status: 400 });
    }
    const { error } = await supabase.from("events").update(patch).eq("id", body.event_id);
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ ok: true });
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

  if (action === "update_challenge") {
    const patch: Record<string, unknown> = {};
    if (body.title !== undefined) patch.title = body.title;
    if (body.description !== undefined) patch.description = body.description;
    if (body.points !== undefined) patch.points = Number(body.points);
    if (body.published !== undefined) patch.published = !!body.published;
    // A new answer re-hashes; leaving the field blank keeps the old hash.
    if (body.answer) patch.answer_hash = hashAnswer(body.answer);
    if (!Object.keys(patch).length) {
      return NextResponse.json({ error: "Nothing to update" }, { status: 400 });
    }
    const { error } = await supabase.from("challenges").update(patch).eq("id", body.challenge_id);
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ ok: true });
  }

  if (action === "delete_challenge") {
    const { error } = await supabase.from("challenges").delete().eq("id", body.challenge_id);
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
    // The write-up carries the squad; the bonus is an adjustment on the
    // squad, tied to this write-up so re-grading replaces instead of stacking.
    const { data: w } = await supabase
      .from("write_ups")
      .select("id, team_id, sub_team_id")
      .eq("id", body.writeup_id)
      .maybeSingle();
    if (!w) return NextResponse.json({ error: "Write-up not found" }, { status: 404 });
    const { error } = await supabase
      .from("write_ups")
      .update({
        grade: body.grade,
        bonus_points: Number(body.bonus),
      })
      .eq("id", body.writeup_id);
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    const { error: adjError } = await supabase.from("score_adjustments").upsert(
      {
        team_id: w.team_id,
        sub_team_id: w.sub_team_id,
        write_up_id: body.writeup_id,
        points: Number(body.bonus),
        reason: `Write-up bonus (${body.grade})`,
      },
      { onConflict: "write_up_id" }
    );
    if (adjError) return NextResponse.json({ error: adjError.message }, { status: 400 });
    return NextResponse.json({ ok: true });
  }

  if (action === "save_content") {
    const { error } = await supabase
      .from("site_content")
      .upsert({ key: body.key, content: body.content ?? "" }, { onConflict: "key" });
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ ok: true });
  }

  if (action === "remove_event_image") {
    const { error } = await supabase
      .from("events")
      .update({ image_path: null })
      .eq("id", body.event_id);
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "Unknown action" }, { status: 400 });
}

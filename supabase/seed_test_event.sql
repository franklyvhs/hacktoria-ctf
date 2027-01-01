-- Test event seed: creates "Operation Testdrive" (live), one sub-team per
-- test team (all team members added), 4 challenges, and solves so the
-- scoreboard, event page and team pages have data.
--
-- EDIT the two slugs below to match your test teams, then run the whole
-- file in the Supabase SQL editor. Safe to re-run: it deletes and
-- recreates the event (cascades to its challenges, sub-teams, solves).

do $$
declare
  v_slug_a text := 'sparkeplug';       -- team A slug (edit me)
  v_slug_b text := 'monster-energy';  -- team B slug (edit me)
  v_event uuid;
  v_t_a uuid; v_t_b uuid;
  v_st_a uuid; v_st_b uuid;
  v_c1 uuid; v_c2 uuid; v_c3 uuid; v_c4 uuid;
begin
  select id into v_t_a from public.teams where slug = v_slug_a;
  select id into v_t_b from public.teams where slug in (v_slug_b, replace(v_slug_b, '-', '_'));
  if v_t_a is null or v_t_b is null then
    raise exception 'Set v_slug_a / v_slug_b to your team slugs (found: %, %)', v_slug_a, v_slug_b;
  end if;

  delete from public.events where slug = 'operation-testdrive';

  insert into public.events (slug, name, briefing, starts_at, ends_at, status)
  values (
    'operation-testdrive', 'Operation Testdrive',
    'A seeded test operation. The network is listening: intercept the
     signals, follow the trail, and file your report before the window
     closes. All challenges accept the answer "test-answer".',
    now() - interval '2 hours', now() + interval '10 hours', 'live'
  )
  returning id into v_event;

  insert into public.challenges (event_id, title, description, points, answer_hash, published)
  values
    (v_event, 'Signal Check', 'Tune into the first frequency and identify the operator.', 100, md5('test-answer'), true)
  returning id into v_c1;
  insert into public.challenges (event_id, title, description, points, answer_hash, published)
  values
    (v_event, 'Dead Drop', 'The coordinates are hidden in plain sight.', 150, md5('test-answer'), true)
  returning id into v_c2;
  insert into public.challenges (event_id, title, description, points, answer_hash, published)
  values
    (v_event, 'Ghost Profile', 'Find the alias, then find the person behind it.', 200, md5('test-answer'), true)
  returning id into v_c3;
  insert into public.challenges (event_id, title, description, points, answer_hash, published)
  values
    (v_event, 'Final Report', 'Assemble the pieces and name the network.', 250, md5('test-answer'), true)
  returning id into v_c4;

  insert into public.sub_teams (event_id, team_id, name)
  values (v_event, v_t_a, 'Alpha Squad') returning id into v_st_a;
  insert into public.sub_teams (event_id, team_id, name)
  values (v_event, v_t_b, 'Bravo Squad') returning id into v_st_b;

  insert into public.sub_team_members (sub_team_id, user_id)
  select v_st_a, user_id from public.team_members where team_id = v_t_a;
  insert into public.sub_team_members (sub_team_id, user_id)
  select v_st_b, user_id from public.team_members where team_id = v_t_b;

  -- Team A clears three challenges (all first bloods);
  -- Team B solves the fourth (first blood) plus one of A's.
  insert into public.solves (sub_team_id, challenge_id, first_blood, created_at) values
    (v_st_a, v_c1, true,  now() - interval '95 minutes'),
    (v_st_a, v_c2, true,  now() - interval '60 minutes'),
    (v_st_a, v_c3, true,  now() - interval '30 minutes'),
    (v_st_b, v_c1, false, now() - interval '45 minutes'),
    (v_st_b, v_c4, true,  now() - interval '10 minutes');
end $$;
-- Full test data: TWO events with scores for both test teams.
--   1. Operation Testdrive  (live, ends in ~10 hours)
--   2. Operation Coldtrail  (finalized, ran 4 days ago)
--
-- Teams are matched flexibly (spark*plug / monster*), so spelling
-- variants of the test team slugs all resolve. Safe to re-run:
-- both events are deleted and recreated with their challenges,
-- sub-teams and solves each time.

do $$
declare
  v_t_a uuid; v_t_b uuid;
  v_event uuid; v_st_a uuid; v_st_b uuid;
  v_c1 uuid; v_c2 uuid; v_c3 uuid; v_c4 uuid;
begin
  select id into v_t_a from public.teams where slug ilike 'spark%plug';
  select id into v_t_b from public.teams where slug ilike 'monster%';
  if v_t_a is null or v_t_b is null then
    raise exception 'Could not resolve both test teams (spark*plug / monster*)';
  end if;

  -- ============ Event 1: Operation Testdrive (live) ============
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
  values (v_event, 'Signal Check', 'Tune into the first frequency and identify the operator.', 100, md5('test-answer'), true)
  returning id into v_c1;
  insert into public.challenges (event_id, title, description, points, answer_hash, published)
  values (v_event, 'Dead Drop', 'The coordinates are hidden in plain sight.', 150, md5('test-answer'), true)
  returning id into v_c2;
  insert into public.challenges (event_id, title, description, points, answer_hash, published)
  values (v_event, 'Ghost Profile', 'Find the alias, then find the person behind it.', 200, md5('test-answer'), true)
  returning id into v_c3;
  insert into public.challenges (event_id, title, description, points, answer_hash, published)
  values (v_event, 'Final Report', 'Assemble the pieces and name the network.', 250, md5('test-answer'), true)
  returning id into v_c4;

  insert into public.sub_teams (event_id, team_id, name)
  values (v_event, v_t_a, 'Alpha Squad') returning id into v_st_a;
  insert into public.sub_teams (event_id, team_id, name)
  values (v_event, v_t_b, 'Bravo Squad') returning id into v_st_b;

  insert into public.sub_team_members (sub_team_id, user_id)
  select v_st_a, user_id from public.team_members where team_id = v_t_a;
  insert into public.sub_team_members (sub_team_id, user_id)
  select v_st_b, user_id from public.team_members where team_id = v_t_b;

  -- Spark-plug team: 3 solves, all first bloods (450 pts).
  -- Monster team: 2 solves, 1 first blood (350 pts).
  insert into public.solves (sub_team_id, challenge_id, first_blood, created_at) values
    (v_st_a, v_c1, true,  now() - interval '95 minutes'),
    (v_st_a, v_c2, true,  now() - interval '60 minutes'),
    (v_st_a, v_c3, true,  now() - interval '30 minutes'),
    (v_st_b, v_c1, false, now() - interval '45 minutes'),
    (v_st_b, v_c4, true,  now() - interval '10 minutes');

  -- ============ Event 2: Operation Coldtrail (finalized) ============
  delete from public.events where slug = 'operation-coldtrail';

  insert into public.events (slug, name, briefing, starts_at, ends_at, status)
  values (
    'operation-coldtrail', 'Operation Coldtrail',
    'A completed training operation from the archives. The trail went
     cold years ago, but the record remains: follow the four signals
     across the north and see who closed the case first.',
    now() - interval '4 days' - interval '6 hours',
    now() - interval '4 days',
    'finalized'
  )
  returning id into v_event;

  insert into public.challenges (event_id, title, description, points, answer_hash, published)
  values (v_event, 'Frostbite', 'The first signal came in from the far north.', 100, md5('test-answer'), true)
  returning id into v_c1;
  insert into public.challenges (event_id, title, description, points, answer_hash, published)
  values (v_event, 'Safehouse', 'Nobody rents a cabin in that weather without a reason.', 150, md5('test-answer'), true)
  returning id into v_c2;
  insert into public.challenges (event_id, title, description, points, answer_hash, published)
  values (v_event, 'Snowprint', 'One set of tracks, heading straight for the border.', 200, md5('test-answer'), true)
  returning id into v_c3;
  insert into public.challenges (event_id, title, description, points, answer_hash, published)
  values (v_event, 'The Mole', 'Someone inside was feeding them the route all along.', 250, md5('test-answer'), true)
  returning id into v_c4;

  insert into public.sub_teams (event_id, team_id, name)
  values (v_event, v_t_a, 'Alpha Squad') returning id into v_st_a;
  insert into public.sub_teams (event_id, team_id, name)
  values (v_event, v_t_b, 'Bravo Squad') returning id into v_st_b;

  insert into public.sub_team_members (sub_team_id, user_id)
  select v_st_a, user_id from public.team_members where team_id = v_t_a;
  insert into public.sub_team_members (sub_team_id, user_id)
  select v_st_b, user_id from public.team_members where team_id = v_t_b;

  -- Monster team ran the table: 4 solves, all first bloods (700 pts).
  -- Spark-plug team: 2 solves (300 pts).
  insert into public.solves (sub_team_id, challenge_id, first_blood, created_at) values
    (v_st_b, v_c1, true, now() - interval '4 days' - interval '5 hours'),
    (v_st_b, v_c2, true, now() - interval '4 days' - interval '4 hours'),
    (v_st_a, v_c1, false, now() - interval '4 days' - interval '3 hours'),
    (v_st_b, v_c3, true, now() - interval '4 days' - interval '2 hours'),
    (v_st_a, v_c3, false, now() - interval '4 days' - interval '1 hour'),
    (v_st_b, v_c4, true, now() - interval '4 days' - interval '30 minutes');

  raise notice 'Seeded: operation-testdrive (live) + operation-coldtrail (finalized)';
end $$;
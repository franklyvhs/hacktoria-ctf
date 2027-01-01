-- 0011: super admins can test-run draft and scheduled events.
-- submit_answer normally only accepts submissions while the event is live
-- and inside its time window; super admins bypass that check so they can
-- verify challenge answers before the event goes live.
-- Based on the post-squads definition from 0006 (public.squads).
create or replace function public.submit_answer(p_event uuid, p_challenge uuid, p_answer_hash text)
returns text language plpgsql security definer set search_path = public as $$
declare
  v_sub public.squads; v_event public.events; v_recent int;
begin
  select * into v_event from public.events where id = p_event;
  if v_event is null then
    raise exception 'Event is not accepting submissions';
  end if;
  if not public.is_super_admin(auth.uid())
     and (v_event.status <> 'live' or now() not between v_event.starts_at and v_event.ends_at) then
    raise exception 'Event is not accepting submissions';
  end if;

  select s.* into v_sub from public.squads s
  join public.squad_members m on m.sub_team_id = s.id
  where m.user_id = auth.uid();
  if v_sub is null then
    raise exception 'NOT_IN_SUB_TEAM'; -- API route asks the player to join a squad
  end if;

  -- Rate limit: max 5 submissions per minute per user.
  select count(*) into v_recent from public.submissions
  where user_id = auth.uid() and created_at > now() - interval '1 minute';
  if v_recent >= 5 then
    raise exception 'Too many submissions, wait a moment';
  end if;

  if exists (select 1 from public.solves where sub_team_id = v_sub.id and challenge_id = p_challenge) then
    return 'ALREADY_SOLVED';
  end if;

  declare
    v_hash text;
    v_correct boolean;
  begin
    select answer_hash into v_hash from public.challenges where id = p_challenge and event_id = p_event and published;
    if v_hash is null then raise exception 'Challenge not found'; end if;
    v_correct := v_hash = p_answer_hash;
    insert into public.submissions (sub_team_id, challenge_id, user_id, correct)
    values (v_sub.id, p_challenge, auth.uid(), v_correct);
    if v_correct then
      insert into public.solves (sub_team_id, challenge_id, first_blood)
      values (v_sub.id, p_challenge,
              not exists (select 1 from public.solves where challenge_id = p_challenge))
      on conflict do nothing;
      return 'CORRECT';
    end if;
    return 'WRONG';
  end;
end $$;

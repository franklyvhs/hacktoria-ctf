-- 0006: squads. Sub-teams become team-level "squads": they organize a team
-- in general, not per event. Only team admins create or rename squads; members
-- join one with a button, and joining a new squad automatically leaves the
-- old one. Every new team starts with a first squad the admin can rename.
-- Also: challenges of draft (upcoming) events are no longer exposed at all
-- through challenge_public (the UI already hid them; now the DB does too).

-- ---------- 0. harden challenge_public for upcoming events ----------
create or replace view public.challenge_public as
  select c.id, c.event_id, c.title, c.description, c.points, c.published, c.created_at
  from public.challenges c
  join public.events e on e.id = c.event_id
  where e.status <> 'draft';

-- ---------- 1. drop policies that depend on sub_teams.event_id ----------
-- They are recreated below against challenges.event_id.
drop policy if exists "writeups owner" on public.write_ups;
drop policy if exists "writeups insert during writeup window" on public.write_ups;
drop policy if exists "writeups owner edits during window" on public.write_ups;
drop policy if exists "adjustments visible" on public.score_adjustments;

-- ---------- 2. merge per-event duplicates (same team + name) ----------
-- Squads used to be per event, so the same team + name could exist twice.
-- First drop memberships that would collide after remapping: a player
-- who was in "Alpha" of event 1 and "Alpha" of event 2 would otherwise end
-- up with two rows on the same surviving squad (duplicate primary key).
delete from public.sub_team_members m
using (
  select s.id as dup_id,
         (select min(s2.id::text)::uuid from public.sub_teams s2
          where s2.team_id = s.team_id and s2.name = s.name) as keep_id
  from public.sub_teams s
) k
join public.sub_team_members m2 on m2.sub_team_id = k.keep_id
where m.sub_team_id = k.dup_id
  and k.dup_id <> k.keep_id
  and m.user_id = m2.user_id;

update public.sub_team_members m
set sub_team_id = k.keep_id
from (
  select s.id as dup_id,
         (select min(s2.id::text)::uuid from public.sub_teams s2
          where s2.team_id = s.team_id and s2.name = s.name) as keep_id
  from public.sub_teams s
) k
where m.sub_team_id = k.dup_id and k.dup_id <> k.keep_id;

update public.solves s
set sub_team_id = k.keep_id
from (
  select s1.id as dup_id,
         (select min(s2.id::text)::uuid from public.sub_teams s2
          where s2.team_id = s1.team_id and s2.name = s1.name) as keep_id
  from public.sub_teams s1
) k
where s.sub_team_id = k.dup_id and k.dup_id <> k.keep_id;

update public.write_ups w
set sub_team_id = k.keep_id
from (
  select s1.id as dup_id,
         (select min(s2.id::text)::uuid from public.sub_teams s2
          where s2.team_id = s1.team_id and s2.name = s1.name) as keep_id
  from public.sub_teams s1
) k
where w.sub_team_id = k.dup_id and k.dup_id <> k.keep_id;

update public.score_adjustments a
set sub_team_id = k.keep_id
from (
  select s1.id as dup_id,
         (select min(s2.id::text)::uuid from public.sub_teams s2
          where s2.team_id = s1.team_id and s2.name = s1.name) as keep_id
  from public.sub_teams s1
) k
where a.sub_team_id = k.dup_id and k.dup_id <> k.keep_id;

delete from public.sub_teams d
where d.id <> (select min(s2.id::text)::uuid from public.sub_teams s2
               where s2.team_id = d.team_id and s2.name = d.name);

-- A player may have ended up in more than one squad after the merge
-- (different names in different events). Keep the earliest membership.
delete from public.sub_team_members a
using public.sub_team_members b
where a.user_id = b.user_id
  and a.sub_team_id <> b.sub_team_id
  and (a.joined_at, a.sub_team_id) > (b.joined_at, b.sub_team_id);

-- ---------- 3. detach from events + rename ----------
alter table public.sub_teams drop column event_id;
alter table public.sub_teams rename to squads;
alter table public.sub_team_members rename to squad_members;
alter table public.squads add constraint squads_team_name_unique unique (team_id, name);

-- ---------- 4. existing teams without squads get a first one ----------
insert into public.squads (team_id, name)
select t.id, 'Squad One'
from public.teams t
where not exists (select 1 from public.squads s where s.team_id = t.id);

-- ---------- 5. functions ----------
drop function if exists public.create_sub_team(uuid, uuid, text);
drop function if exists public.join_sub_team(uuid);

-- Create a squad (team admins only).
create function public.create_squad(p_team uuid, p_name text)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_squad uuid;
begin
  if not public.is_team_admin(p_team, auth.uid()) then
    raise exception 'Only team admins can create squads';
  end if;
  if p_name is null or length(trim(p_name)) = 0 then
    raise exception 'Squad needs a name';
  end if;
  if exists (select 1 from public.squads where team_id = p_team and name = trim(p_name)) then
    raise exception 'Your team already has a squad with that name';
  end if;
  insert into public.squads (team_id, name) values (p_team, trim(p_name)) returning id into v_squad;
  return v_squad;
end $$;

-- Rename a squad (team admins only).
create function public.rename_squad(p_squad uuid, p_name text)
returns void language plpgsql security definer set search_path = public as $$
declare v_squad public.squads;
begin
  select * into v_squad from public.squads where id = p_squad;
  if v_squad is null then raise exception 'Squad not found'; end if;
  if not public.is_team_admin(v_squad.team_id, auth.uid()) then
    raise exception 'Only team admins can rename squads';
  end if;
  if p_name is null or length(trim(p_name)) = 0 then
    raise exception 'Squad needs a name';
  end if;
  if exists (select 1 from public.squads
             where team_id = v_squad.team_id and name = trim(p_name) and id <> p_squad) then
    raise exception 'Your team already has a squad with that name';
  end if;
  update public.squads set name = trim(p_name) where id = p_squad;
end $$;

-- Join a squad (any team member). Joining automatically leaves any previous
-- squad of the same team.
create function public.join_squad(p_squad uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_squad public.squads;
begin
  select * into v_squad from public.squads where id = p_squad;
  if v_squad is null then raise exception 'Squad not found'; end if;
  if not public.is_team_member(v_squad.team_id, auth.uid()) then
    raise exception 'Not a member of this team';
  end if;
  delete from public.squad_members
  where user_id = auth.uid()
    and sub_team_id in (select id from public.squads where team_id = v_squad.team_id);
  insert into public.squad_members (sub_team_id, user_id) values (p_squad, auth.uid());
end $$;

-- register_team: every new team starts with a first squad.
create or replace function public.register_team(p_name text, p_slug text)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_team uuid;
begin
  if exists (select 1 from public.teams where slug = p_slug) then
    raise exception 'Team slug already taken';
  end if;
  insert into public.teams (slug, name) values (p_slug, p_name) returning id into v_team;
  insert into public.team_members (team_id, user_id, role) values (v_team, auth.uid(), 'admin');
  insert into public.squads (team_id, name) values (v_team, 'Squad One');
  return v_team;
end $$;

-- Submit an answer. Squads are team-level, so the player's squad is found
-- directly via squad_members.
create or replace function public.submit_answer(p_event uuid, p_challenge uuid, p_answer_hash text)
returns text language plpgsql security definer set search_path = public as $$
declare
  v_sub public.squads; v_event public.events; v_recent int;
begin
  select * into v_event from public.events where id = p_event;
  if v_event is null or v_event.status <> 'live' or now() not between v_event.starts_at and v_event.ends_at then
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

-- ---------- 6. recreate the write-ups policies ----------
-- The event of a write-up now comes from its challenge.

create policy "writeups owner" on public.write_ups for select
  using (
    exists (select 1 from public.squad_members m where m.sub_team_id = sub_team_id and m.user_id = auth.uid())
    or public.is_super_admin(auth.uid())
    or (select e.status from public.events e
        where e.id = (select c.event_id from public.challenges c where c.id = write_ups.challenge_id)) = 'finalized'
  );

create policy "writeups insert during writeup window" on public.write_ups for insert
  with check (
    exists (select 1 from public.squad_members m where m.sub_team_id = sub_team_id and m.user_id = auth.uid())
    and (select e.status from public.events e
         where e.id = (select c.event_id from public.challenges c where c.id = challenge_id)) = 'writeups'
  );

create policy "writeups owner edits during window" on public.write_ups for update
  using (
    exists (select 1 from public.squad_members m
            where m.sub_team_id = sub_team_id and m.user_id = auth.uid())
    and (select e.status from public.events e
         where e.id = (select c.event_id from public.challenges c where c.id = challenge_id)) = 'writeups'
  )
  with check (
    exists (select 1 from public.squad_members m
            where m.sub_team_id = sub_team_id and m.user_id = auth.uid())
    and (select e.status from public.events e
         where e.id = (select c.event_id from public.challenges c where c.id = challenge_id)) = 'writeups'
  );

create policy "adjustments visible" on public.score_adjustments for select
  using (
    public.is_super_admin(auth.uid())
    or exists (
      select 1 from public.solves s
      join public.challenges c on c.id = s.challenge_id
      join public.events e on e.id = c.event_id
      where s.sub_team_id = score_adjustments.sub_team_id and e.status = 'finalized'
    )
  );

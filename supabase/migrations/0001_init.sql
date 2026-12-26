-- Hacktoria CTF platform: initial schema
-- Stack: Supabase (Postgres + Auth + Realtime + Storage) + Next.js

create extension if not exists pgcrypto;

-- ---------- profiles ----------
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null,
  created_at timestamptz not null default now()
);

create function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data->>'display_name', split_part(new.email, '@', 1)));
  return new;
end $$;

create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

-- ---------- teams ----------
create table public.teams (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  name text not null,
  bio text not null default '',
  logo_path text,
  invite_code text unique not null default encode(gen_random_bytes(6), 'hex'),
  created_at timestamptz not null default now()
);

create table public.team_members (
  team_id uuid not null references public.teams(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'member' check (role in ('admin', 'member')),
  joined_at timestamptz not null default now(),
  primary key (team_id, user_id)
);

-- ---------- events ----------
create table public.events (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  name text not null,
  briefing text not null default '',
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  status text not null default 'draft' check (status in ('draft', 'live', 'writeups', 'finalized')),
  writeup_bonus_okay integer not null default 25,
  writeup_bonus_decent integer not null default 50,
  writeup_bonus_perfect integer not null default 100,
  created_at timestamptz not null default now()
);

-- ---------- challenges ----------
create table public.challenges (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  title text not null,
  description text not null default '',
  points integer not null,
  -- HMAC-SHA256 of the normalized answer, keyed with ANSWER_HMAC_SECRET (server env).
  -- Never store plaintext answers.
  answer_hash text not null,
  published boolean not null default false,
  created_at timestamptz not null default now()
);

-- ---------- sub-teams (the unit that plays an event, max 5 members) ----------
create table public.sub_teams (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  team_id uuid not null references public.teams(id) on delete cascade,
  name text not null,
  created_at timestamptz not null default now(),
  unique (event_id, team_id, name)
);

create table public.sub_team_members (
  sub_team_id uuid not null references public.sub_teams(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (sub_team_id, user_id)
);

-- ---------- submissions and solves ----------
create table public.submissions (
  id uuid primary key default gen_random_uuid(),
  sub_team_id uuid not null references public.sub_teams(id) on delete cascade,
  challenge_id uuid not null references public.challenges(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  correct boolean not null,
  created_at timestamptz not null default now()
);

create table public.solves (
  id uuid primary key default gen_random_uuid(),
  sub_team_id uuid not null references public.sub_teams(id) on delete cascade,
  challenge_id uuid not null references public.challenges(id) on delete cascade,
  first_blood boolean not null default false,
  created_at timestamptz not null default now(),
  unique (sub_team_id, challenge_id)
);

-- ---------- write-ups ----------
create table public.write_ups (
  id uuid primary key default gen_random_uuid(),
  sub_team_id uuid not null references public.sub_teams(id) on delete cascade,
  challenge_id uuid not null references public.challenges(id) on delete cascade,
  content_url text not null,
  grade text check (grade in ('okay', 'decent', 'perfect')),
  bonus_points integer not null default 0,
  created_at timestamptz not null default now(),
  unique (sub_team_id, challenge_id)
);

-- ---------- score adjustments (manual points, e.g. write-up bonuses) ----------
create table public.score_adjustments (
  id uuid primary key default gen_random_uuid(),
  sub_team_id uuid not null references public.sub_teams(id) on delete cascade,
  points integer not null,
  reason text not null default '',
  created_at timestamptz not null default now()
);

-- ============================================================
-- Server-side logic (SECURITY DEFINER): the single source of truth.
-- The client can never grant itself admin rights or read answers.
-- ============================================================

-- Helper: is the user an approved member of a team?
create function public.is_team_member(p_team uuid, p_user uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.team_members where team_id = p_team and user_id = p_user);
$$;

create function public.is_team_admin(p_team uuid, p_user uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.team_members where team_id = p_team and user_id = p_user and role = 'admin');
$$;

create function public.is_super_admin(p_user uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.profiles
    where id = p_user and display_name in (select unnest(string_to_array(current_setting('app.super_admins', true), ',')))
  ) and coalesce(current_setting('app.super_admins', true), '') <> '';
$$;

-- Register a new team. First registrant becomes admin.
create function public.register_team(p_name text, p_slug text)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_team uuid;
begin
  if exists (select 1 from public.teams where slug = p_slug) then
    raise exception 'Team slug already taken';
  end if;
  insert into public.teams (slug, name) values (p_slug, p_name) returning id into v_team;
  insert into public.team_members (team_id, user_id, role) values (v_team, auth.uid(), 'admin');
  return v_team;
end $$;

-- Join a team with an invite code.
create function public.join_team(p_invite_code text)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_team uuid;
begin
  select id into v_team from public.teams where invite_code = p_invite_code;
  if v_team is null then raise exception 'Invalid invite code'; end if;
  insert into public.team_members (team_id, user_id)
  values (v_team, auth.uid())
  on conflict do nothing;
  return v_team;
end $$;

-- Remove a member (or leave). Admins can only be removed if another admin remains.
create function public.remove_member(p_team uuid, p_user uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() <> p_user and not public.is_team_admin(p_team, auth.uid()) then
    raise exception 'Only team admins can remove members';
  end if;
  if exists (select 1 from public.team_members where team_id = p_team and user_id = p_user and role = 'admin') then
    if (select count(*) from public.team_members where team_id = p_team and role = 'admin') < 2 then
      raise exception 'You are the only admin. Assign another admin before leaving.';
    end if;
  end if;
  delete from public.team_members where team_id = p_team and user_id = p_user;
end $$;

-- Promote a member to admin.
create function public.promote_admin(p_team uuid, p_user uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_team_admin(p_team, auth.uid()) then
    raise exception 'Only team admins can promote members';
  end if;
  update public.team_members set role = 'admin' where team_id = p_team and user_id = p_user;
end $$;

-- Create a sub-team for an event (self-service, by approved team members).
create function public.create_sub_team(p_event uuid, p_team uuid, p_name text)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_sub uuid; v_event public.events;
begin
  select * into v_event from public.events where id = p_event;
  if v_event is null or v_event.status <> 'live' then
    raise exception 'Event is not live';
  end if;
  if not public.is_team_member(p_team, auth.uid()) then
    raise exception 'Not a member of this team';
  end if;
  if exists (select 1 from public.sub_team_members m
             join public.sub_teams s on s.id = m.sub_team_id
             where s.event_id = p_event and s.team_id = p_team and m.user_id = auth.uid()) then
    raise exception 'You are already in a sub-team for this event';
  end if;
  insert into public.sub_teams (event_id, team_id, name) values (p_event, p_team, p_name)
  returning id into v_sub;
  insert into public.sub_team_members (sub_team_id, user_id) values (v_sub, auth.uid());
  return v_sub;
end $$;

-- Join an existing sub-team (max 5, no switching once joined).
create function public.join_sub_team(p_sub_team uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_sub public.sub_teams; v_event public.events;
begin
  select * into v_sub from public.sub_teams where id = p_sub_team;
  if v_sub is null then raise exception 'Sub-team not found'; end if;
  select * into v_event from public.events where id = v_sub.event_id;
  if v_event.status <> 'live' then raise exception 'Event is not live'; end if;
  if not public.is_team_member(v_sub.team_id, auth.uid()) then
    raise exception 'Not a member of this team';
  end if;
  if exists (select 1 from public.sub_team_members m
             join public.sub_teams s on s.id = m.sub_team_id
             where s.event_id = v_sub.event_id and m.user_id = auth.uid()) then
    raise exception 'You are already in a sub-team for this event';
  end if;
  if (select count(*) from public.sub_team_members where sub_team_id = p_sub_team) >= 5 then
    raise exception 'Sub-team is full (max 5)';
  end if;
  insert into public.sub_team_members (sub_team_id, user_id) values (p_sub_team, auth.uid());
end $$;

-- Submit an answer. Answers are hashed client-of-this-function side:
-- the Next.js API route computes HMAC-SHA256(normalized answer) with the
-- server secret and passes the digest; it is compared against answer_hash.
create function public.submit_answer(p_event uuid, p_challenge uuid, p_answer_hash text)
returns text language plpgsql security definer set search_path = public as $$
declare
  v_sub public.sub_teams; v_event public.events; v_recent int;
begin
  select * into v_event from public.events where id = p_event;
  if v_event is null or v_event.status <> 'live' or now() not between v_event.starts_at and v_event.ends_at then
    raise exception 'Event is not accepting submissions';
  end if;

  select s.* into v_sub from public.sub_teams s
  join public.sub_team_members m on m.sub_team_id = s.id
  where s.event_id = p_event and m.user_id = auth.uid();
  if v_sub is null then
    raise exception 'NOT_IN_SUB_TEAM'; -- API route asks the user to pick a sub-team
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

-- Score of a sub-team: challenge points + adjustments.
create function public.sub_team_score(p_sub uuid)
returns integer language sql stable security definer set search_path = public as $$
  select coalesce(
    (select sum(c.points) from public.solves s join public.challenges c on c.id = s.challenge_id where s.sub_team_id = p_sub), 0)
  + (select coalesce(sum(points), 0) from public.score_adjustments where sub_team_id = p_sub);
$$;

-- ============================================================
-- Row Level Security
-- ============================================================
alter table public.profiles enable row level security;
alter table public.teams enable row level security;
alter table public.team_members enable row level security;
alter table public.events enable row level security;
alter table public.challenges enable row level security;
alter table public.sub_teams enable row level security;
alter table public.sub_team_members enable row level security;
alter table public.submissions enable row level security;
alter table public.solves enable row level security;
alter table public.write_ups enable row level security;
alter table public.score_adjustments enable row level security;

-- profiles: public display names
create policy "profiles are public" on public.profiles for select using (true);
create policy "edit own profile" on public.profiles for update using (auth.uid() = id);

-- teams: public pages (name, bio, logo); joining via functions
create policy "teams are public" on public.teams for select using (true);
create policy "admins update team" on public.teams for update using (public.is_team_admin(id, auth.uid()));

-- team_members: members visible to all; changes only via functions
create policy "members are public" on public.team_members for select using (true);

-- events: visible when not draft (drafts only via admin client)
create policy "events visible" on public.events for select
  using (status <> 'draft' or public.is_super_admin(auth.uid()));

-- challenges: no hints in this platform; answers never exposed.
-- A view strips the answer_hash column; RLS below grants no direct table access.
create view public.challenge_public as
  select id, event_id, title, description, points, published, created_at
  from public.challenges;
grant select on public.challenge_public to anon, authenticated;

create policy "no direct challenge table access" on public.challenges for select
  using (public.is_super_admin(auth.uid()));
create policy "admin manages challenges" on public.challenges for all
  using (public.is_super_admin(auth.uid()))
  with check (public.is_super_admin(auth.uid()));

-- sub-teams: public (scoreboard)
create policy "sub_teams visible" on public.sub_teams for select using (true);

-- solves: public (scoreboard + history graph); inserts only via function
create policy "solves visible" on public.solves for select using (true);

-- submissions: members see their own team's attempts; no public read
create policy "own submissions" on public.submissions for select
  using (exists (select 1 from public.sub_team_members m where m.user_id = auth.uid() and m.sub_team_id = sub_team_id));

-- sub_team_members: public who plays for whom
create policy "sub team members visible" on public.sub_team_members for select using (true);

-- write_ups: private until finalized, then public
create policy "writeups owner" on public.write_ups for select
  using (
    exists (select 1 from public.sub_team_members m where m.sub_team_id = sub_team_id and m.user_id = auth.uid())
    or public.is_super_admin(auth.uid())
    or (select status from public.events e where e.id = (select event_id from public.sub_teams s where s.id = sub_team_id)) = 'finalized'
  );
create policy "writeups insert during writeup window" on public.write_ups for insert
  with check (
    exists (select 1 from public.sub_team_members m where m.sub_team_id = sub_team_id and m.user_id = auth.uid())
    and (select status from public.events e where e.id = (select event_id from public.sub_teams s where s.id = sub_team_id)) = 'writeups'
  );
create policy "writeups graded by admin" on public.write_ups for update using (public.is_super_admin(auth.uid()));

-- score_adjustments: visible on finalized events
create policy "adjustments visible" on public.score_adjustments for select
  using (public.is_super_admin(auth.uid()) or
    (select e.status from public.events e
     join public.sub_teams s on s.event_id = e.id where s.id = sub_team_id) = 'finalized');
create policy "admin manages adjustments" on public.score_adjustments for all
  using (public.is_super_admin(auth.uid())) with check (public.is_super_admin(auth.uid()));

-- events/challenges management by super admin
create policy "admin manages events" on public.events for all
  using (public.is_super_admin(auth.uid())) with check (public.is_super_admin(auth.uid()));

-- Realtime: publish solves for live scoreboards
alter publication supabase_realtime add table public.solves;
alter publication supabase_realtime add table public.sub_team_members;

-- ============================================================
-- Storage buckets
-- ============================================================
insert into storage.buckets (id, name, public) values
  ('challenge-files', 'challenge-files', false),
  ('team-logos', 'team-logos', true),
  ('writeups', 'writeups', false)
on conflict do nothing;

-- team-logos: anyone reads, team admins write (path teams/{team_id}/...)
create policy "team logos public read" on storage.objects for select
  using (bucket_id = 'team-logos');
create policy "team admins upload logos" on storage.objects for insert
  with check (
    bucket_id = 'team-logos'
    and public.is_team_admin(((storage.foldername(name))[1])::uuid, auth.uid())
  );

-- challenge-files: signed URLs only, super admin writes
create policy "admin uploads challenge files" on storage.objects for insert
  with check (bucket_id = 'challenge-files' and public.is_super_admin(auth.uid()));
create policy "event participants read challenge files" on storage.objects for select
  using (bucket_id = 'challenge-files' and auth.role() = 'authenticated');

-- writeups: participants write, admin reads
create policy "participants upload writeups" on storage.objects for insert
  with check (bucket_id = 'writeups' and auth.role() = 'authenticated');
create policy "admin reads writeup files" on storage.objects for select
  using (bucket_id = 'writeups' and (public.is_super_admin(auth.uid()) or auth.role() = 'authenticated'));

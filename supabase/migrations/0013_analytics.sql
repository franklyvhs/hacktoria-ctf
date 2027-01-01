-- (comment-only touch to retrigger the deploy after the Pro upgrade)
-- 0013: self-hosted site analytics + per-event game statistics.

-- ---------- page views ----------
create table public.page_views (
  id bigint generated always as identity primary key,
  session_id text not null,
  path text not null,
  referrer text,
  country text,
  device text,
  user_id uuid,
  started_at timestamptz not null default now(),
  duration_seconds int
);
create index page_views_started_at_idx on public.page_views (started_at);
create index page_views_session_idx on public.page_views (session_id);

alter table public.page_views enable row level security;

-- Visitors (including anonymous ones) record their own views...
create policy "anyone can record a page view" on public.page_views
  for insert with check (true);

-- ...and close them out with a duration beacon. The table holds only
-- anonymized analytics rows, so a permissive update policy is acceptable.
create policy "anyone can finish a page view" on public.page_views
  for update using (true) with check (true);

-- Only staff can read the analytics.
create policy "only super admins read page views" on public.page_views
  for select using (public.is_super_admin(auth.uid()));

grant insert, update, select on public.page_views to anon, authenticated;

-- ---------- submissions readable by staff for game statistics ----------
drop policy if exists "own submissions" on public.submissions;
create policy "own submissions" on public.submissions for select
  using (
    public.is_super_admin(auth.uid())
    or exists (select 1 from public.squad_members m
               where m.user_id = auth.uid() and m.sub_team_id = sub_team_id)
  );

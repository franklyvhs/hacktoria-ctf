-- 0007: write-ups are per event per team, submitted by team admins only.
-- Also ties score adjustments to the write-up so re-grading replaces the
-- bonus instead of stacking a second one.

-- ---------- old policies out first (they reference the old columns) ----------
drop policy if exists "writeups owner" on public.write_ups;
drop policy if exists "writeups insert during writeup window" on public.write_ups;
drop policy if exists "writeups owner edits during window" on public.write_ups;
drop policy if exists "writeups graded by admin" on public.write_ups;
drop policy if exists "adjustments visible" on public.score_adjustments;
drop policy if exists "admin manages adjustments" on public.score_adjustments;

-- ---------- write_ups: one row per (event, team) ----------
alter table public.write_ups add column event_id uuid references public.events(id) on delete cascade;
alter table public.write_ups add column team_id uuid references public.teams(id) on delete cascade;

-- Backfill existing rows from the old challenge/squad columns.
update public.write_ups w
set event_id = c.event_id,
    team_id = s.team_id
from public.challenges c, public.squads s
where w.challenge_id = c.id
  and w.sub_team_id = s.id;

alter table public.write_ups drop constraint if exists write_ups_sub_team_id_challenge_id_key;
alter table public.write_ups drop column challenge_id;
alter table public.write_ups drop column sub_team_id;
alter table public.write_ups add constraint write_ups_event_team_unique unique (event_id, team_id);

-- ---------- score adjustments: per team, tied to the write-up ----------
alter table public.score_adjustments add column team_id uuid references public.teams(id) on delete cascade;
alter table public.score_adjustments add column write_up_id uuid unique references public.write_ups(id) on delete cascade;

update public.score_adjustments a
set team_id = s.team_id
from public.squads s
where a.sub_team_id = s.id;

alter table public.score_adjustments drop column sub_team_id;

-- The old helper referenced the dropped column; nothing uses it.
drop function if exists public.sub_team_score(uuid);

-- Team admins can withdraw their write-up during the window.
grant delete on public.write_ups to authenticated;

-- ---------- write_ups RLS ----------
-- Visible to super admins, the team's admins (their own draft), and
-- everyone once the event is finalized.
create policy "writeups visible" on public.write_ups for select
  using (
    public.is_super_admin(auth.uid())
    or (select e.status from public.events e where e.id = event_id) = 'finalized'
    or public.is_team_admin(team_id, auth.uid())
  );

-- Only team admins submit the team's write-up, during the write-ups window.
create policy "writeups admin submits" on public.write_ups for insert
  with check (
    public.is_team_admin(team_id, auth.uid())
    and (select e.status from public.events e where e.id = event_id) = 'writeups'
  );

-- Team admins can revise their write-up during the window.
create policy "writeups admin edits during window" on public.write_ups for update
  using (
    public.is_team_admin(team_id, auth.uid())
    and (select e.status from public.events e where e.id = event_id) = 'writeups'
  )
  with check (
    public.is_team_admin(team_id, auth.uid())
    and (select e.status from public.events e where e.id = event_id) = 'writeups'
  );

-- Hacktoria staff grade write-ups (grade + bonus points).
create policy "writeups graded by admin" on public.write_ups for update
  using (public.is_super_admin(auth.uid()))
  with check (public.is_super_admin(auth.uid()));

-- Team admins can withdraw during the window; staff can always remove.
create policy "writeups admin deletes draft" on public.write_ups for delete
  using (
    public.is_super_admin(auth.uid())
    or (
      public.is_team_admin(team_id, auth.uid())
      and (select e.status from public.events e where e.id = event_id) = 'writeups'
    )
  );

-- ---------- score_adjustments RLS ----------
create policy "adjustments visible" on public.score_adjustments for select
  using (
    public.is_super_admin(auth.uid())
    or exists (
      select 1 from public.team_members m
      where m.team_id = team_id and m.user_id = auth.uid()
    )
  );

create policy "admin manages adjustments" on public.score_adjustments for all
  using (public.is_super_admin(auth.uid()))
  with check (public.is_super_admin(auth.uid()));

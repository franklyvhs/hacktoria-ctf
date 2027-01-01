-- 0016: write-ups are per squad. Squads are the competitive unit, so each
-- squad submits its own write-up (any squad member can submit; first
-- submission locks it, same as 0008), and the grading bonus is credited to
-- the squad through score_adjustments.sub_team_id. Team admins no longer
-- need a separate role: they play in a squad like everyone else.

-- ---------- write_ups: one row per (event, squad) ----------
alter table public.write_ups add column sub_team_id uuid references public.squads(id) on delete cascade;

-- Backfill existing rows (test data): attach to the team's first squad.
update public.write_ups w
set sub_team_id = (select min(s.id::text)::uuid from public.squads s
                  where s.team_id = w.team_id);

alter table public.write_ups drop constraint write_ups_event_team_unique;
alter table public.write_ups add constraint write_ups_event_squad_unique unique (event_id, sub_team_id);

-- ---------- score_adjustments: bonus credited to the squad ----------
alter table public.score_adjustments add column sub_team_id uuid references public.squads(id) on delete cascade;

update public.score_adjustments a
set sub_team_id = w.sub_team_id
from public.write_ups w
where a.write_up_id = w.id and a.sub_team_id is null;

update public.score_adjustments a
set sub_team_id = (select min(s.id::text)::uuid from public.squads s
                  where s.team_id = a.team_id)
where a.sub_team_id is null;

-- ---------- RLS ----------
drop policy if exists "writeups visible" on public.write_ups;
create policy "writeups visible" on public.write_ups for select
  using (
    public.is_super_admin(auth.uid())
    or (select e.status from public.events e where e.id = event_id) = 'finalized'
    or exists (
      select 1 from public.squad_members m
      where m.sub_team_id = write_ups.sub_team_id and m.user_id = auth.uid()
    )
    or public.is_team_admin(team_id, auth.uid())
  );

drop policy if exists "writeups admin submits" on public.write_ups;
create policy "writeups squad member submits" on public.write_ups for insert
  with check (
    exists (
      select 1 from public.squads s
      join public.squad_members m on m.sub_team_id = s.id
      where s.id = sub_team_id
        and s.team_id = team_id
        and m.user_id = auth.uid()
    )
    and (select e.status from public.events e where e.id = event_id) = 'writeups'
  );

notify pgrst, 'reload schema';

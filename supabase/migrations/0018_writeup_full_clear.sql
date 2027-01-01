-- 0018: a squad unlocks the write-up editor only by solving every
-- published challenge of the event. Enforced in the insert policy so the
-- API cannot bypass it.

drop policy if exists "writeups squad member submits" on public.write_ups;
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
    and (
      select count(*) from public.solves sv
      join public.challenges c on c.id = sv.challenge_id
      where sv.sub_team_id = sub_team_id
        and c.event_id = event_id
        and c.published
    ) = (
      select count(*) from public.challenges c
      where c.event_id = event_id and c.published
    )
  );

notify pgrst, 'reload schema';

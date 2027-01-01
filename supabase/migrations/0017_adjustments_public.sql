-- 0017: write-up bonuses count toward a squad's score on the public
-- scoreboard. Adjustments stay private to staff and the team until the
-- graded write-up's event is finalized, then they are public record.

drop policy if exists "adjustments visible" on public.score_adjustments;
create policy "adjustments visible" on public.score_adjustments for select
  using (
    public.is_super_admin(auth.uid())
    or exists (
      select 1 from public.team_members m
      where m.team_id = score_adjustments.team_id and m.user_id = auth.uid()
    )
    or (
      score_adjustments.write_up_id is not null
      and exists (
        select 1 from public.write_ups w
        join public.events e on e.id = w.event_id
        where w.id = score_adjustments.write_up_id
          and e.status = 'finalized'
      )
    )
  );

notify pgrst, 'reload schema';

-- 0015: squads are the competitive unit. A solve counts for the squad the
-- player was in at solve time (submissions/solves already snapshot
-- sub_team_id), so squad-hopping never carries points. Squad size is capped
-- at five so one team fields several fair-sized squads.

create or replace function public.join_squad(p_squad uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_squad public.squads; v_count int;
begin
  select * into v_squad from public.squads where id = p_squad for update;
  if v_squad is null then raise exception 'Squad not found'; end if;
  if not public.is_team_member(v_squad.team_id, auth.uid()) then
    raise exception 'Not a member of this team';
  end if;

  -- Already in this squad: treat as a no-op instead of counting toward the cap.
  if exists (select 1 from public.squad_members
             where sub_team_id = p_squad and user_id = auth.uid()) then
    return;
  end if;

  select count(*) into v_count from public.squad_members where sub_team_id = p_squad;
  if v_count >= 5 then
    raise exception 'Squad is full (max 5 members)';
  end if;

  delete from public.squad_members
  where user_id = auth.uid()
    and sub_team_id in (select id from public.squads where team_id = v_squad.team_id);
  insert into public.squad_members (sub_team_id, user_id) values (p_squad, auth.uid());
end $$;

notify pgrst, 'reload schema';

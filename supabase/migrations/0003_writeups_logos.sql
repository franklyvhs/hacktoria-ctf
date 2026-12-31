-- 0003: write-up content, logo upload fix, public write-up files after finalization.

-- ---------- teams: invite code rotation (admins only) ----------
create or replace function public.rotate_team_invite_code(p_team uuid)
returns text language plpgsql security definer set search_path = public as $$
declare v_code text;
begin
  if not public.is_team_admin(p_team, auth.uid()) then
    raise exception 'Only team admins can rotate the invite code';
  end if;
  v_code := encode(gen_random_bytes(6), 'hex');
  update public.teams set invite_code = v_code where id = p_team;
  return v_code;
end $$;

-- ---------- write-ups: text content + optional attachment ----------
alter table public.write_ups alter column content_url drop not null;
alter table public.write_ups add column content text not null default '';
alter table public.write_ups add column file_path text;

-- Allow teams to update their own write-up while the event is in the
-- write-ups window (e.g. re-submitting an improved version).
drop policy if exists "writeups graded by admin" on public.write_ups;
create policy "writeups graded by admin" on public.write_ups for update
  using (public.is_super_admin(auth.uid()));
create policy "writeups owner edits during window" on public.write_ups for update
  using (
    exists (select 1 from public.sub_team_members m
            where m.sub_team_id = sub_team_id and m.user_id = auth.uid())
    and (select e.status from public.events e
         where e.id = (select event_id from public.sub_teams s where s.id = sub_team_id)) = 'writeups'
  )
  with check (
    exists (select 1 from public.sub_team_members m
            where m.sub_team_id = sub_team_id and m.user_id = auth.uid())
    and (select e.status from public.events e
         where e.id = (select event_id from public.sub_teams s where s.id = sub_team_id)) = 'writeups'
  );

-- ---------- storage: fix team-logos policy ----------
-- 0001 indexed foldername(name)[1], which is the literal "teams" folder,
-- so every logo upload failed. The team id is folder 2.
drop policy if exists "team admins upload logos" on storage.objects;
create policy "team admins upload logos" on storage.objects for insert
  with check (
    bucket_id = 'team-logos'
    and public.is_team_admin(((storage.foldername(name))[2])::uuid, auth.uid())
  );
drop policy if exists "team logos public read" on storage.objects;
create policy "team logos public read" on storage.objects for select
  using (bucket_id = 'team-logos');
create policy "team admins replace logos" on storage.objects for update
  using (
    bucket_id = 'team-logos'
    and public.is_team_admin(((storage.foldername(name))[2])::uuid, auth.uid())
  );

-- Also let team admins delete their own old logos.
create policy "team admins delete logos" on storage.objects for delete
  using (
    bucket_id = 'team-logos'
    and public.is_team_admin(((storage.foldername(name))[2])::uuid, auth.uid())
  );

-- ---------- storage: write-up attachments readable once finalized ----------
-- Write-up files are private during review; after finalization anyone can
-- read them (the event page shows write-ups publicly).
-- Path convention: {event_id}/{sub_team_id}/{challenge_id}/{filename}
create or replace function public.writeup_file_public(p_name text)
returns boolean language sql stable security definer set search_path = public as $$
  select p_name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/'
  and exists (
    select 1 from public.events e
    where e.id = ((storage.foldername(p_name))[1])::uuid
      and e.status = 'finalized'
  );
$$;

create policy "writeup files public after finalization" on storage.objects for select
  using (
    bucket_id = 'writeups'
    and (public.writeup_file_public(name) or auth.role() = 'authenticated')
  );
-- 0010: featured images for events.
-- Public bucket (like team-logos), path convention: {event_id}/{filename}.
insert into storage.buckets (id, name, public)
values ('event-images', 'event-images', true)
on conflict (id) do nothing;

alter table public.events add column if not exists image_path text;

-- Anyone can view featured images (public marketing material).
create policy "event images public read" on storage.objects for select
  using (bucket_id = 'event-images');

-- Only super admins upload, replace or remove event images.
create policy "super admins upload event images" on storage.objects for insert
  with check (bucket_id = 'event-images' and public.is_super_admin(auth.uid()));
create policy "super admins replace event images" on storage.objects for update
  using (bucket_id = 'event-images' and public.is_super_admin(auth.uid()));
create policy "super admins delete event images" on storage.objects for delete
  using (bucket_id = 'event-images' and public.is_super_admin(auth.uid()));

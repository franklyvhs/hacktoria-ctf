-- 0005: editable site content (lightweight CMS for the admin interface)
--
-- Copy for the content pages (homepage intro, story, how to play) lives in
-- this table so it can be edited from /admin without a deploy. Pages fall
-- back to built-in defaults when a row is missing, so seeding is optional.

create table if not exists public.site_content (
  key text primary key,
  content text not null default '',
  updated_at timestamptz not null default now()
);

comment on table public.site_content is 'Editable site copy, keyed markdown text managed from /admin.';

alter table public.site_content enable row level security;

-- Everyone (including anon) can read the content: it is public page copy.
drop policy if exists "site_content public read" on public.site_content;
create policy "site_content public read"
  on public.site_content
  for select
  using (true);

-- Only super admins can write, checked via the SECURITY DEFINER helper.
drop policy if exists "site_content super admin insert" on public.site_content;
create policy "site_content super admin insert"
  on public.site_content
  for insert
  with check (public.is_super_admin(auth.uid()));

drop policy if exists "site_content super admin update" on public.site_content;
create policy "site_content super admin update"
  on public.site_content
  for update
  using (public.is_super_admin(auth.uid()))
  with check (public.is_super_admin(auth.uid()));

-- Keep updated_at current on edits.
drop trigger if exists set_site_content_updated_at on public.site_content;
create or replace function public.set_site_content_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;
create trigger set_site_content_updated_at
  before update on public.site_content
  for each row execute function public.set_site_content_updated_at();

-- Grants (this project's roles have no default table privileges, see hand-off).
grant select on public.site_content to anon, authenticated;
grant insert, update on public.site_content to authenticated;

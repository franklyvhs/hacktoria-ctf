-- 0002: super admins via table instead of database setting.
-- Hosted Supabase forbids `alter database ... set`, so we replace the
-- current_setting-based is_super_admin with a table lookup.

create table public.super_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  added_at timestamptz not null default now()
);

alter table public.super_admins enable row level security;

-- Block all direct client access; is_super_admin() bypasses RLS
-- because it runs as security definer.
create policy "no client access" on public.super_admins
  for all using (false) with check (false);

create or replace function public.is_super_admin(p_user uuid)
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.super_admins where user_id = p_user
  );
$$;

-- To make yourself admin after registering on the site, run:
--   insert into public.super_admins (user_id)
--   select id from auth.users where email = 'you@example.com';

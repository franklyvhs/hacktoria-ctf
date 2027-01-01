-- 0004: Random display names for new users (adjective-animal pairs like
-- "bloody-badger", "simple-tiger"). Users can change their name later on
-- their team page.

create or replace function public.random_display_name()
returns text language sql volatile as $$
  select adj.a || '-' || ani.n
  from (
    select a from (values
      ('bloody'), ('simple'), ('sneaky'), ('silent'), ('clever'),
      ('grumpy'), ('fearless'), ('curious'), ('sleepy'), ('frosty'),
      ('restless'), ('wandering'), ('shadowy'), ('masked'), ('humble')
    ) as t(a) order by random() limit 1
  ) adj,
  (
    select n from (values
      ('badger'), ('tiger'), ('otter'), ('raven'), ('fox'),
      ('wolverine'), ('owl'), ('lynx'), ('wolf'), ('elk'),
      ('heron'), ('beaver'), ('marten'), ('stoat'), ('ermine')
    ) as t(n) order by random() limit 1
  ) ani;
$$;

-- New signups get a random name instead of their email prefix.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(
    new.raw_user_meta_data->>'display_name',
    public.random_display_name()
  ));
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

-- Existing profiles: give test accounts a random name too.
update public.profiles set display_name = public.random_display_name();
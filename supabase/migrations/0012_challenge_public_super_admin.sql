-- (comment-only touch to retrigger CI + Vercel after a missed deploy)
-- 0012: super admins can see challenges of draft (upcoming) events,
-- so they can preview and test-run an event before it goes live.
-- 0006 hardened challenge_public to hide draft events entirely; the super
-- admin preview needs them back, for super admins only.
create or replace view public.challenge_public as
  select c.id, c.event_id, c.title, c.description, c.points, c.published, c.created_at
  from public.challenges c
  join public.events e on e.id = c.event_id
  where e.status <> 'draft' or public.is_super_admin(auth.uid());

-- 0009: announce upcoming events publicly.
-- A draft event with a future starts_at becomes visible to everyone so the
-- homepage hero line and the events archive can tease it. Drafts without a
-- future schedule stay private to super admins. Setting starts_at is the
-- act of announcing the event.
drop policy "events visible" on public.events;
create policy "events visible" on public.events for select
  using (
    public.is_super_admin(auth.uid())
    or status <> 'draft'
    or (starts_at is not null and starts_at > now())
  );

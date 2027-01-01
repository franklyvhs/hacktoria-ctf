-- 0008: lock write-ups after submission. The first insert is the
-- submission; no edits, deletes or re-submits afterwards. Staff can still
-- grade (and remove) write-ups.

drop policy if exists "writeups admin edits during window" on public.write_ups;
drop policy if exists "writeups admin deletes draft" on public.write_ups;

notify pgrst, 'reload schema';

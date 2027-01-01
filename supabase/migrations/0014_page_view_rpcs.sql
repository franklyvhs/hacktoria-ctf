-- 0014: page-view writes via security definer functions.
--
-- Why: INSERT ... RETURNING (PostgREST's .select() after insert) applies the
-- SELECT policy to the new row, and page_views is only readable by super
-- admins, so every visitor insert failed RLS on the read-back. Writes go
-- through these functions instead; the SELECT policy can stay staff-only.
create or replace function public.record_page_view(
  p_session text, p_path text, p_referrer text, p_country text, p_device text
) returns bigint language plpgsql security definer set search_path = public as $$
declare v_id bigint;
begin
  insert into public.page_views (session_id, path, referrer, country, device, user_id)
  values (p_session, p_path, p_referrer, p_country, p_device, auth.uid())
  returning id into v_id;
  return v_id;
end $$;

create or replace function public.finish_page_view(p_id bigint, p_session text, p_seconds int)
returns void language plpgsql security definer set search_path = public as $$
begin
  update public.page_views
  set duration_seconds = p_seconds
  where id = p_id
    and session_id = p_session
    and p_seconds >= 1 and p_seconds <= 21600
    and duration_seconds is null;
end $$;

grant execute on function public.record_page_view(text, text, text, text, text) to anon, authenticated;
grant execute on function public.finish_page_view(bigint, text, int) to anon, authenticated;

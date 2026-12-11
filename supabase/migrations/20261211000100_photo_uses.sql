-- Usage counter for library photos (service role only).
create or replace function public.increment_photo_uses(photo_id uuid)
returns void language sql security definer set search_path = public as $$
  update public.photos set uses = uses + 1 where id = photo_id
$$;
revoke execute on function public.increment_photo_uses from public, anon, authenticated;
grant execute on function public.increment_photo_uses to service_role;

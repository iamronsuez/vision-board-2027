-- User uploads: people can put their own photos on their board (op 'upload').
-- Files live in a public bucket under <auth.uid()>/…; the iterate function only accepts
-- URLs from the caller's own folder, and checks each photo with Claude vision before it
-- reaches the public wall.

alter table public.board_versions drop constraint board_versions_op_check;
alter table public.board_versions add constraint board_versions_op_check
  check (op in ('create','regenerate','swap_photo','edit_affirmation','lock','restyle','add_idea','remove_idea','nova','upload'));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('uploads', 'uploads', true, 10485760, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Signed-in (anonymous included) users write only inside their own folder.
create policy "uploads insert own folder" on storage.objects for insert to authenticated
  with check (bucket_id = 'uploads' and (storage.foldername(name))[1] = (select auth.uid())::text);

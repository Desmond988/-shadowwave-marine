-- Public business images and private message pictures are kept in separate buckets.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('media', 'media', true, 5242880, array['image/jpeg','image/png','image/webp']),
  ('attachments', 'attachments', false, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

create policy media_admin on storage.objects for all to authenticated
  using (bucket_id = 'media' and public.is_admin()) with check (bucket_id = 'media' and public.is_admin());

-- Path format: <conversation_id>/<file>. The CASE avoids casting other buckets' paths to uuid.
create policy attachment_read on storage.objects for select to authenticated using (
  case when bucket_id = 'attachments' then public.can_access_conversation(((storage.foldername(name))[1])::uuid) else false end);
create policy attachment_upload on storage.objects for insert to authenticated with check (
  case when bucket_id = 'attachments' then public.can_access_conversation(((storage.foldername(name))[1])::uuid) else false end);
create policy attachment_admin_delete on storage.objects for delete to authenticated
  using (bucket_id = 'attachments' and public.is_admin());

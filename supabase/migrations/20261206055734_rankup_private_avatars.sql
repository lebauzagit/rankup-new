insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('rankup-avatars', 'rankup-avatars', false, 1048576, array['image/png', 'image/jpeg', 'image/webp']);

create policy rankup_read_own_avatar on storage.objects for select to authenticated
  using (bucket_id = 'rankup-avatars' and name = (select auth.uid())::text || '/avatar');
create policy rankup_insert_own_avatar on storage.objects for insert to authenticated
  with check (bucket_id = 'rankup-avatars' and name = (select auth.uid())::text || '/avatar');
create policy rankup_update_own_avatar on storage.objects for update to authenticated
  using (bucket_id = 'rankup-avatars' and name = (select auth.uid())::text || '/avatar')
  with check (bucket_id = 'rankup-avatars' and name = (select auth.uid())::text || '/avatar');

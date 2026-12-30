-- Pre-generated MP3 audio files for published literary works.
-- Additive only: existing post data and reader URLs are preserved.
alter table public.posts
  add column if not exists audio_url text;

insert into storage.buckets
  (id, name, public, file_size_limit, allowed_mime_types)
values
  ('work-audio', 'work-audio', true, 20971520, array['audio/mpeg'])
on conflict (id) do update
set public = true,
    file_size_limit = 20971520,
    allowed_mime_types = array['audio/mpeg'];

create policy "Admins can list generated work audio"
on storage.objects for select to authenticated
using (bucket_id = 'work-audio' and public.pavizhidhal_is_admin());

create policy "Admins can upload generated work audio"
on storage.objects for insert to authenticated
with check (bucket_id = 'work-audio' and public.pavizhidhal_is_admin());

create policy "Admins can update generated work audio"
on storage.objects for update to authenticated
using (bucket_id = 'work-audio' and public.pavizhidhal_is_admin())
with check (bucket_id = 'work-audio' and public.pavizhidhal_is_admin());

create policy "Admins can delete generated work audio"
on storage.objects for delete to authenticated
using (bucket_id = 'work-audio' and public.pavizhidhal_is_admin());

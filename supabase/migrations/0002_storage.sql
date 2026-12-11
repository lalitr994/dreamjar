-- Private image bucket (Supabase Storage free tier, no card needed).
-- Object path convention: <user_id>/<dream_id>/<page_no>-<redraw_count>.png
-- Only the Worker (service role) uploads; users can read and delete only their own folder.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('dream-images', 'dream-images', false, 5242880, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do nothing;

drop policy if exists "dream images: read own" on storage.objects;
create policy "dream images: read own"
  on storage.objects for select
  using (bucket_id = 'dream-images' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "dream images: delete own" on storage.objects;
create policy "dream images: delete own"
  on storage.objects for delete
  using (bucket_id = 'dream-images' and (storage.foldername(name))[1] = (select auth.uid())::text);

comment on column public.dream_pages.image_key is 'Path in the dream-images storage bucket';

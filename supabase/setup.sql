-- Dreamjar: full setup. Paste this whole file into Supabase > SQL Editor > New query > Run.
-- Generated from migrations/0001..0003. Safe to re-run.

-- ===== migrations/0001_init.sql =====
-- Dreamjar v1 schema
-- Reads: users read only their own rows (RLS).
-- Writes to dreams / dream_pages: only the Worker (service role), so the
-- 1-dream-per-day limit and content softening cannot be bypassed from the browser.

do $$ begin
  create type public.mood as enum ('happy', 'weird', 'scary', 'calm');
exception when duplicate_object then null;
end $$;

-- ---------------------------------------------------------------- profiles
create table if not exists public.profiles (
  id           uuid primary key references auth.users on delete cascade,
  display_name text,
  timezone     text not null default 'UTC',
  created_at   timestamptz not null default now()
);

-- Auto-create a profile row on first sign-in.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'full_name', new.email));
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ------------------------------------------------------------------ dreams
create table if not exists public.dreams (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users on delete cascade,
  dream_date  date not null,          -- local date in the user's timezone
  transcript  text not null check (char_length(transcript) between 1 and 5000),
  mood        public.mood not null,
  title       text,
  status      text not null default 'generating'
              check (status in ('generating', 'ready', 'failed')),
  is_private  boolean not null default true,
  created_at  timestamptz not null default now(),
  unique (user_id, dream_date)        -- hard guard: 1 dream per user per day
);

create index if not exists dreams_user_date_idx on public.dreams (user_id, dream_date desc);

-- ------------------------------------------------------------- dream_pages
create table if not exists public.dream_pages (
  id            uuid primary key default gen_random_uuid(),
  dream_id      uuid not null references public.dreams on delete cascade,
  user_id       uuid not null references auth.users on delete cascade,
  page_no       smallint not null check (page_no between 1 and 4),
  text          text not null,
  scene_prompt  text not null,        -- already softened
  image_key     text,                 -- R2 object key
  redraw_count  smallint not null default 0,
  unique (dream_id, page_no)
);

-- ---------------------------------------------------------------------- RLS
alter table public.profiles    enable row level security;
alter table public.dreams      enable row level security;
alter table public.dream_pages enable row level security;

drop policy if exists "own profile: read" on public.profiles;
create policy "own profile: read" on public.profiles for select using (id = (select auth.uid()));
drop policy if exists "own profile: update" on public.profiles;
create policy "own profile: update" on public.profiles for update using (id = (select auth.uid()))
                                                          with check (id = (select auth.uid()));

drop policy if exists "own dreams: read" on public.dreams;
create policy "own dreams: read" on public.dreams      for select using (user_id = (select auth.uid()));
drop policy if exists "own dreams: delete" on public.dreams;
create policy "own dreams: delete" on public.dreams      for delete using (user_id = (select auth.uid()));
drop policy if exists "own pages: read" on public.dream_pages;
create policy "own pages: read" on public.dream_pages for select using (user_id = (select auth.uid()));
-- No insert/update policies on dreams/dream_pages: only the service role (Worker) writes them.

-- ------------------------------------------------------------------- grants
-- Explicit, so this works even when "auto-expose new tables" is off. RLS still limits rows.
grant usage on schema public to anon, authenticated, service_role;
grant select, update on public.profiles    to authenticated;
grant select, delete on public.dreams      to authenticated;
grant select         on public.dream_pages to authenticated;
grant all on public.profiles, public.dreams, public.dream_pages to service_role;
grant usage on type public.mood to authenticated, service_role;

-- ===== migrations/0002_storage.sql =====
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

-- ===== migrations/0003_usage.sql =====
-- Per-user daily counters for free-tier protection (transcribe, redraw, fix...).
create table if not exists public.usage_counters (
  user_id uuid not null references auth.users on delete cascade,
  day     date not null default current_date,
  kind    text not null,
  count   int  not null default 0,
  primary key (user_id, day, kind)
);
alter table public.usage_counters enable row level security; -- no policies: service role only

-- Atomically add 1; returns false (and does not count) once the limit is reached.
create or replace function public.bump_usage(p_user uuid, p_kind text, p_limit int)
returns boolean
language plpgsql
security definer set search_path = ''
as $$
declare
  new_count int;
begin
  insert into public.usage_counters as u (user_id, day, kind, count)
  values (p_user, current_date, p_kind, 1)
  on conflict (user_id, day, kind)
  do update set count = u.count + 1
  where u.count < p_limit
  returning u.count into new_count;
  return new_count is not null;
end;
$$;

revoke execute on function public.bump_usage(uuid, text, int) from public, anon, authenticated;
grant execute on function public.bump_usage(uuid, text, int) to service_role;
grant all on public.usage_counters to service_role;

-- Make the new tables visible to the API immediately.
notify pgrst, 'reload schema';

-- ===== 0004_style.sql =====
-- Picture/story style per dream. Existing dreams keep the original cute look.
alter table public.dreams add column if not exists style text not null default 'storybook';
alter table public.dreams alter column style set default 'cinematic';
alter table public.dreams drop constraint if exists dreams_style_check;
alter table public.dreams add constraint dreams_style_check check (style in ('cinematic', 'painterly', 'storybook'));

notify pgrst, 'reload schema';

-- ===== 0005_six_pages.sql =====
-- Long dreams can have up to 6 pages.
alter table public.dream_pages drop constraint if exists dream_pages_page_no_check;
alter table public.dream_pages add constraint dream_pages_page_no_check check (page_no between 1 and 6);

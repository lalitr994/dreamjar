-- Dreamjar v1 schema
-- Reads: users read only their own rows (RLS).
-- Writes to dreams / dream_pages: only the Worker (service role), so the
-- 1-dream-per-day limit and content softening cannot be bypassed from the browser.

create type public.mood as enum ('happy', 'weird', 'scary', 'calm');

-- ---------------------------------------------------------------- profiles
create table public.profiles (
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

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ------------------------------------------------------------------ dreams
create table public.dreams (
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

create index dreams_user_date_idx on public.dreams (user_id, dream_date desc);

-- ------------------------------------------------------------- dream_pages
create table public.dream_pages (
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

create policy "own profile: read"   on public.profiles for select using (id = (select auth.uid()));
create policy "own profile: update" on public.profiles for update using (id = (select auth.uid()))
                                                          with check (id = (select auth.uid()));

create policy "own dreams: read"    on public.dreams      for select using (user_id = (select auth.uid()));
create policy "own dreams: delete"  on public.dreams      for delete using (user_id = (select auth.uid()));
create policy "own pages: read"     on public.dream_pages for select using (user_id = (select auth.uid()));
-- No insert/update policies on dreams/dream_pages: only the service role (Worker) writes them.

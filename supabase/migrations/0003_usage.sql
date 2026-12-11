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

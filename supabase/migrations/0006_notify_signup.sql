-- Emails the owner on every new sign-up, via a Google Apps Script web app (free, sends from your Gmail).
-- Replace APPS_SCRIPT_URL and the key with your deployment's URL and the KEY in supabase/notify/new-user-email.gs.
create extension if not exists pg_net with schema extensions;

create or replace function public.notify_new_user()
returns trigger
language plpgsql
security definer set search_path = ''
as $$
begin
  perform net.http_post(
    url     := 'APPS_SCRIPT_URL?key=APPS_SCRIPT_KEY',
    body    := jsonb_build_object(
                 'email', new.email,
                 'name', new.raw_user_meta_data ->> 'full_name',
                 'created_at', new.created_at),
    headers := '{"Content-Type": "application/json"}'::jsonb
  );
  return new;
exception when others then
  return new; -- a failed email must never block someone signing up
end;
$$;

drop trigger if exists on_auth_user_notify on auth.users;
create trigger on_auth_user_notify
  after insert on auth.users
  for each row execute function public.notify_new_user();

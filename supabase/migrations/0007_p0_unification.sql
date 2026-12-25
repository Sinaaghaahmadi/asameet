-- Phase P0 unification: shared Asa schema, username/email + password auth,
-- meeting rooms that refuse guests, and RLS on every remaining table.

alter table app.users add column if not exists email extensions.citext unique
  check (email is null or email::text ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$');
alter table app.users add column if not exists phone text unique
  check (phone is null or phone ~ '^\+[0-9]{7,15}$');

-- Every remaining private table is deny-all under RLS. Access stays on
-- SECURITY DEFINER api_* functions that authenticate the session token.
do $$
declare
  r record;
begin
  for r in
    select c.relname
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'app' and c.relkind = 'r'
  loop
    execute format('alter table app.%I enable row level security', r.relname);
    execute format('revoke all on table app.%I from public, anon, authenticated', r.relname);
  end loop;
end
$$;

revoke all on schema app from public, anon, authenticated;

-- Signup accepts an optional email so username OR email can be used at login.
drop function if exists public.api_signup(text, text, text, text);
create or replace function public.api_signup(
  p_username text,
  p_password text,
  p_display_name text,
  p_user_agent text default null,
  p_email text default null
)
returns jsonb
language plpgsql volatile security definer
set search_path = app, extensions
as $$
declare
  v_username extensions.citext := lower(trim(coalesce(p_username, '')));
  v_display text := trim(coalesce(p_display_name, ''));
  v_email extensions.citext := nullif(lower(trim(coalesce(p_email, ''))), '');
  v_user app.users;
  v_role text := 'user';
begin
  if v_username::text !~ '^[a-z0-9_]{3,32}$' then
    raise exception 'invalid_username';
  end if;
  if p_password is null or char_length(p_password) < 8 or char_length(p_password) > 128 then
    raise exception 'weak_password';
  end if;
  if char_length(v_display) < 1 or char_length(v_display) > 64 then
    raise exception 'invalid_display_name';
  end if;
  if v_email is not null and v_email::text !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'invalid_email';
  end if;
  perform pg_advisory_xact_lock(hashtext('asameet_signup'));
  if not exists (select 1 from app.users) then
    v_role := 'admin';
  end if;
  begin
    insert into app.users (username, display_name, password_hash, role, email)
    values (v_username, v_display, extensions.crypt(p_password, extensions.gen_salt('bf', 10)), v_role, v_email)
    returning * into v_user;
  exception when unique_violation then
    if v_email is not null and exists (select 1 from app.users where email = v_email) then
      raise exception 'email_taken';
    end if;
    raise exception 'username_taken';
  end;
  return jsonb_build_object('user', app.user_json(v_user), 'token', app.issue_session(v_user.id, p_user_agent));
end
$$;

-- Login by username OR email. Passwordless rows cannot authenticate in P0.
create or replace function public.api_login(
  p_username text, p_password text, p_client text default null, p_user_agent text default null)
returns jsonb
language plpgsql volatile security definer
set search_path = app, extensions
as $$
declare
  v_id extensions.citext := lower(trim(coalesce(p_username, '')));
  v_client text := coalesce(p_client, '');
  v_user app.users;
  v_dummy text;
begin
  delete from app.login_attempts where at < now() - interval '15 minutes';
  if (select count(*) from app.login_attempts
      where username = v_id and client = v_client) >= 15 then
    return jsonb_build_object('error', 'too_many_attempts');
  end if;
  select * into v_user from app.users
    where username = v_id or email = v_id;
  if v_user.id is null or v_user.password_hash is null then
    v_dummy := extensions.crypt(coalesce(p_password, ''), extensions.gen_salt('bf', 10));
    insert into app.login_attempts (username, client) values (v_id, v_client);
    return jsonb_build_object('error', 'invalid_credentials');
  end if;
  if v_user.password_hash <> extensions.crypt(coalesce(p_password, ''), v_user.password_hash) then
    insert into app.login_attempts (username, client) values (v_id, v_client);
    return jsonb_build_object('error', 'invalid_credentials');
  end if;
  if v_user.is_suspended then
    return jsonb_build_object('error', 'suspended');
  end if;
  delete from app.login_attempts where username = v_id and client = v_client;
  update app.users set last_active_at = now() where id = v_user.id;
  return jsonb_build_object('user', app.user_json(v_user), 'token', app.issue_session(v_user.id, p_user_agent));
end
$$;

-- Meeting lookup and join always require a live session. Guests cannot enter.
create or replace function public.api_meeting_get(p_token text, p_id_or_link text)
returns jsonb
language plpgsql volatile security definer
set search_path = app, extensions
as $$
declare
  v_meeting app.meetings;
begin
  perform app.uid(p_token);
  select * into v_meeting from app.meetings
    where link = p_id_or_link
       or id = (case when p_id_or_link ~ '^[0-9a-f-]{36}$'
                     then p_id_or_link::uuid end)
    limit 1;
  if v_meeting.id is null then
    raise exception 'not_found';
  end if;
  return jsonb_build_object('meeting', app.meeting_json(v_meeting));
end
$$;

grant execute on function public.api_signup(text, text, text, text, text) to anon, authenticated;
grant execute on function public.api_login(text, text, text, text) to anon, authenticated;
grant execute on function public.api_meeting_get(text, text) to anon, authenticated;

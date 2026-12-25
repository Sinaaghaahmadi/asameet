-- P0 security follow-up:
--  * OTP RPCs are closed to the anon/authenticated PostgREST roles
--  * api_otp_request no longer returns the plaintext code
--  * directory listing omits email and phone

create or replace function app.public_user_json(u app.users) returns jsonb
language sql stable
set search_path = app, extensions
as $$
  select (app.user_json(u) - 'email' - 'phone')
$$;

create or replace function public.api_users(p_token text) returns jsonb
language plpgsql volatile security definer
set search_path = app, extensions
as $$
begin
  perform app.uid(p_token);
  return jsonb_build_object('users', coalesce(
    (select jsonb_agg(app.public_user_json(u) order by u.created_at) from app.users u),
    '[]'::jsonb));
end
$$;

create or replace function public.api_otp_request(p_identifier text, p_client text default null)
returns jsonb
language plpgsql volatile security definer
set search_path = app, extensions
as $$
begin
  -- P0 keeps password auth. OTP stays disabled until a server-only delivery
  -- path exists; never return a plaintext code over PostgREST.
  raise exception 'otp_unavailable';
end
$$;

revoke all on function public.api_otp_request(text, text) from public, anon, authenticated;
revoke all on function public.api_otp_verify(text, text, text, text) from public, anon, authenticated;
grant execute on function public.api_users(text) to anon, authenticated;

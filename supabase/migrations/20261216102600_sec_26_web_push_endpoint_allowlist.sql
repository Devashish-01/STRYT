-- SEC-26: Reject arbitrary URLs on push_subscriptions (SSRF prevention).
-- Allows only standard HTTPS Web Push endpoints from known browser push services.

create or replace function private.is_allowed_web_push_endpoint(p_url text)
returns boolean
language plpgsql
immutable
set search_path = public, pg_temp
as $$
declare
  v_clean text := trim(coalesce(p_url, ''));
  v_rest text;
  v_auth_host text;
  v_host text;
begin
  if v_clean = '' or length(v_clean) > 2048 or v_clean !~ '^https://' then
    return false;
  end if;
  if v_clean ~ '[\s\x00-\x1f]' then
    return false;
  end if;
  v_rest := substr(v_clean, 9);
  v_auth_host := split_part(v_rest, '/', 1);
  if position('@' in v_auth_host) > 0 or position(':' in v_auth_host) > 0 then
    return false;
  end if;
  v_host := lower(v_auth_host);
  if v_host = '' or v_host ~ '^\d+(\.\d+){3}$' or position('[' in v_host) > 0 then
    return false;
  end if;

  return v_host in (
    'fcm.googleapis.com',
    'android.googleapis.com',
    'push.services.mozilla.com',
    'updates.push.services.mozilla.com',
    'updates-autopush.sandbox.push.mozilla.com',
    'updates-autopush.stage.mozaws.net',
    'web.push.apple.com'
  )
  or v_host ~ '^[a-z0-9-]+\.push\.services\.mozilla\.com$'
  or v_host ~ '^[a-z0-9-]+\.notify\.windows\.com$'
  or v_host ~ '^[a-z0-9-]+\.push\.apple\.com$'
  or v_host ~ '^[a-z0-9-]+\.push\.samsungosp\.com$';
end;
$$;
revoke all on function private.is_allowed_web_push_endpoint(text) from public, anon, authenticated;

create or replace function private.validate_push_subscription_endpoint()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if not private.is_allowed_web_push_endpoint(new.endpoint) then
    raise exception 'INVALID_PUSH_ENDPOINT';
  end if;
  return new;
end;
$$;
revoke all on function private.validate_push_subscription_endpoint() from public, anon, authenticated;

drop trigger if exists aa_validate_push_subscription_endpoint on public.push_subscriptions;
create trigger aa_validate_push_subscription_endpoint
  before insert or update of endpoint on public.push_subscriptions
  for each row execute function private.validate_push_subscription_endpoint();

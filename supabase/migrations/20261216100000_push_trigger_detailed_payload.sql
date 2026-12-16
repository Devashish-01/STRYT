-- Migration: Preserve full human-readable event details in push_on_notification_insert (ISSUE-044)
-- Previously, notifications with entity_type in ('BUSINESS', 'PROVIDER') replaced title/body
-- with 'STRYT activity' / 'Open STRYT to view this update.' before calling send-push.

create or replace function public.push_on_notification_insert()
returns trigger
language plpgsql
security definer
set search_path = public
as $fn$
declare
  v_url text;
  v_key text;
begin
  if new.metadata->>'suppressPush' = 'true' then
    return new;
  end if;

  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'functions_url';
  select decrypted_secret into v_key from vault.decrypted_secrets where name = 'service_role_key';

  if v_url is null or v_url = '' or v_key is null or v_key = '' then
    return new;
  end if;

  perform net.http_post(
    url     := v_url || '/send-push',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'apikey', v_key
    ),
    body    := jsonb_build_object(
      'userId', new.user_id,
      'title', coalesce(nullif(trim(new.title), ''), 'STRYT update'),
      'body', coalesce(nullif(trim(new.body), ''), ''),
      'deepLink', coalesce(new.deep_link, '/'),
      'type', new.type,
      'notificationId', new.id,
      'entityType', new.entity_type,
      'entityId', new.entity_id,
      'targetName', coalesce(new.metadata->>'targetName', new.metadata->>'businessName', new.metadata->>'providerName'),
      'imageUrl', coalesce(new.metadata->>'imageUrl', new.metadata->>'avatarUrl')
    )
  );

  return new;
exception
  when others then
    return new;
end
$fn$;

revoke all on function public.push_on_notification_insert() from public, anon;

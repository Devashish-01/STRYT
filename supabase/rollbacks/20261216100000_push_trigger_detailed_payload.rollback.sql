-- Rollback for 20261216100000_push_trigger_detailed_payload.sql
-- Restores the prior push_on_notification_insert trigger behavior from 20261214140000.

create or replace function public.push_on_notification_insert()
returns trigger
language plpgsql
security definer
set search_path = public
as $fn$
declare
  v_url text;
  v_key text;
  v_seller boolean := new.entity_type in ('BUSINESS', 'PROVIDER');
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
      'title', case when v_seller then 'STRYT activity' else new.title end,
      'body', case when v_seller then 'Open STRYT to view this update.' else new.body end,
      'deepLink', coalesce(new.deep_link, '/'),
      'type', new.type,
      'notificationId', new.id,
      'entityType', new.entity_type,
      'entityId', new.entity_id,
      'imageUrl', case when not coalesce(v_seller, false) then coalesce(new.metadata->>'imageUrl', new.metadata->>'avatarUrl') end
    )
  );

  return new;
exception
  when others then
    return new;
end
$fn$;

revoke all on function public.push_on_notification_insert() from public, anon;

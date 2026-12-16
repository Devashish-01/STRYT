-- 03_verify.sql — Read-only before/after inventory report across schemas, admin content, and storage.
-- Safe to run on staging and production both BEFORE the reset (D6) and AFTER the reset (D10).

begin;

-- 1. Core counts & admin state (no PII/emails printed)
select (select count(*) from public.users) as public_users,
       (select count(*) from auth.users) as auth_users,
       (select count(*) from auth.identities) as auth_identities,
       (select count(*) from public.users where 'admin' = any(roles)) as admin_profiles,
       (select roles::text from public.users where 'admin' = any(roles) limit 1) as admin_roles,
       (select count(*) from public.businesses b join public.users u on u.id = b.owner_user_id where 'admin' = any(u.roles)) as admin_businesses,
       (select count(*) from public.providers p join public.users u on u.id = p.user_id where 'admin' = any(u.roles)) as admin_providers,
       (select count(*) from public.categories) as categories_kept,
       (select count(*) from public.moderation_settings) as moderation_settings_kept,
       (select count(*) from public.admin_actions) as admin_actions_kept,
       (select count(*) from private.admin_action_logs) as admin_action_logs_kept,
       (select count(*) from private.deleted_account_registrations) as retention_rows,
       (select count(*) from pg_tables where schemaname = 'stryt_plans' and tablename in ('control','versions','publishers','audit')) as stryt_plans_kept_tables;

-- 2. Storage bucket object counts
select bucket_id, count(*) as objects
from storage.objects
group by bucket_id
order by bucket_id;

-- 3. Per-table live row counts for public, private, and stryt_plans (non-empty tables first)
select t.schemaname || '.' || t.tablename as table_name,
       case
         when (t.schemaname = 'public' and t.tablename in ('spatial_ref_sys','categories','moderation_settings','admin_actions'))
           or (t.schemaname = 'private' and t.tablename in ('admin_action_logs','deleted_account_registrations'))
           or (t.schemaname = 'stryt_plans' and t.tablename in ('control','versions','publishers','audit'))
           then 'KEEP'
         when (t.schemaname = 'public' and t.tablename in ('users','terms_acceptances','customer_onboarding_state'))
           or (t.schemaname = 'private' and t.tablename in ('notification_digest_state'))
           then 'KEEP_ADMIN_ONLY'
         else 'EMPTY_ON_RESET'
       end as fate,
       (xpath('/row/c/text()', query_to_xml(format('select count(*) as c from %I.%I', t.schemaname, t.tablename), false, true, '')))[1]::text::bigint as row_count
from pg_tables t
where t.schemaname in ('public', 'private', 'stryt_plans')
order by row_count desc, table_name;

rollback;

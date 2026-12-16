-- 02_reset.sql — STAGING / REHEARSAL public relaunch data reset (ends in `rollback;`).
-- Deletes every account, listing, order, message, notification, and user/rate-limit row across
-- `public`, `private`, `stryt_plans`, and `auth`, keeping only the single admin account (reset to a
-- fresh profile) plus kept reference/audit/legal-retention tables.
--
-- Plan: archive/docs/plans/PUBLIC_RELEASE_EXECUTION_PROMPT.md §6 (Phase 6, D1-D5)
-- Run order: 01_backup_in_database.sql -> this file (with rollback;, then commit on staging only).

begin;

create temp table _reset_ctx (
  admin_id text not null,
  ret_before bigint not null,
  unarchived_before bigint not null,
  categories_before bigint not null,
  moderation_before bigint not null,
  admin_actions_before bigint not null,
  action_logs_before bigint not null
) on commit drop;

do $$
declare
  v_admin_count int;
  v_admin_id text;
  v_unknown text;
  v_trunc_list text;
  v_ret_before bigint;
  v_unarchived_before bigint;
  v_cat_before bigint;
  v_mod_before bigint;
  v_aa_before bigint;
  v_aal_before bigint;
  v_bad text;
begin
  -- (a) Dynamically locate the single admin profile (never hardcoded)
  select count(*) into v_admin_count
  from public.users
  where 'admin' = any(roles);

  if v_admin_count <> 1 then
    raise exception 'Expected exactly 1 admin profile, found % — aborting', v_admin_count;
  end if;

  select id into v_admin_id
  from public.users
  where 'admin' = any(roles);

  if (select count(*) from auth.users where id::text = v_admin_id) <> 1 then
    raise exception 'Admin auth.users row missing for id % — aborting', v_admin_id;
  end if;

  -- (b) Require intact wipe_backup_20261216 before any destructive step
  if not exists (select 1 from information_schema.schemata where schema_name = 'wipe_backup_20261216') then
    raise exception 'Schema wipe_backup_20261216 missing — run 01_backup_in_database.sql first';
  end if;
  if (select count(*) from wipe_backup_20261216.users) < (select count(*) from public.users) then
    raise exception 'wipe_backup_20261216.users has fewer rows than public.users — re-run 01_backup_in_database.sql';
  end if;
  if (select count(*) from wipe_backup_20261216._auth_users) < (select count(*) from auth.users) then
    raise exception 'wipe_backup_20261216._auth_users is stale — re-run 01_backup_in_database.sql';
  end if;
  if (select count(*) from wipe_backup_20261216.categories) <> (select count(*) from public.categories) then
    raise exception 'wipe_backup_20261216.categories mismatch — re-run 01_backup_in_database.sql';
  end if;

  -- Live inventory guard: stop immediately if any unclassified table exists across public/private/stryt_plans
  select string_agg(schemaname || '.' || tablename, ', ' order by schemaname, tablename)
  into v_unknown
  from pg_tables
  where (
    schemaname = 'public' and tablename not in (
      -- Keep forever
      'spatial_ref_sys', 'categories', 'moderation_settings', 'admin_actions',
      -- Keep admin only
      'users', 'terms_acceptances', 'customer_onboarding_state',
      -- Deleted via DELETE after users detach
      'societies',
      -- Known emptyable public tables (base + Phase 1)
      'account_appeals', 'account_suspensions', 'admin_login_resolve_attempts', 'agreements',
      'appointment_deliveries', 'appointment_items', 'appointment_payment_quotes', 'appointments',
      'auth_bridge_attempts', 'blocked_slots', 'bookmarks', 'boosts', 'bug_reports',
      'bulk_deal_pledges', 'bulk_deal_tokens', 'bulk_deals', 'business_access_sessions',
      'business_login_attempts', 'business_login_credentials', 'business_packages',
      'business_portfolio_items', 'business_qna', 'business_team_members', 'business_view_logs',
      'businesses', 'catalog_items', 'client_errors', 'comment_reactions', 'community_posts',
      'conversations', 'custom_payments', 'daily_customer_numbers', 'delivery_agent_duty',
      'delivery_batches', 'delivery_location_history', 'emergency_contacts', 'endorsements',
      'entity_password_attempts', 'entity_recovery_attempts', 'events', 'fcm_tokens',
      'follow_requests', 'follows', 'gate_passes', 'group_buy_tokens', 'handoff_attempts',
      'leaderboard_points', 'leads', 'listing_category_change_requests', 'listing_pending_relocations',
      'listing_private_contacts', 'listing_verification_docs', 'listing_verification_notes',
      'live_share_recipients', 'live_shares', 'location_share_grants', 'loyalty_cards',
      'messages', 'notifications', 'offers', 'order_events', 'package_switch_audit',
      'pg_rent_dues', 'pg_residents', 'pg_tickets', 'phone_login_lease', 'places', 'poll_votes',
      'portfolio_items', 'post_comments', 'post_likes', 'post_saves', 'pro_payments',
      'profile_deletion_requests', 'proposal_counters', 'proposals', 'provider_packages',
      'provider_view_logs', 'providers', 'push_subscriptions', 'qna_upvotes', 'queue_settings',
      'queue_tokens', 'ratings', 'reports', 'request_me_toos', 'requests', 'saved_searches',
      'settlements', 'society_members', 'stories', 'story_audiences', 'story_mutes', 'story_views',
      'subscription_logs', 'subscriptions', 'support_tickets', 'switch_pin_attempts',
      'tracking_tokens', 'user_blocks', 'user_list_items', 'user_lists', 'user_saved_coupons',
      'user_stamps', 'vouches'
    )
  ) or (
    schemaname = 'private' and tablename not in (
      'admin_action_logs', 'deleted_account_registrations', 'notification_digest_state',
      'notice_cooldowns', 'request_post_log', 'request_owners', 'loyalty_stamp_tokens',
      'loyalty_stamp_log', 'upi_lookup_log', 'admin_login_ip_attempts',
      'business_login_id_attempts', 'listing_metric_daily_log', 'pg_invite_attempts'
    )
  ) or (
    schemaname = 'stryt_plans' and tablename not in (
      'control', 'versions', 'publishers', 'audit',
      'assignments', 'billing_events', 'claims', 'followups', 'members', 'orders', 'reminders', 'shifts'
    )
  );

  if v_unknown is not null then
    raise exception 'UNEXPECTED_TABLE_IN_INVENTORY: stop and classify before reset: %', v_unknown;
  end if;

  select count(*) into v_ret_before from private.deleted_account_registrations;
  select count(*) into v_unarchived_before
  from public.users u
  where u.id <> v_admin_id
    and not exists (select 1 from private.deleted_account_registrations d where d.user_id = u.id);
  select count(*) into v_cat_before from public.categories;
  select count(*) into v_mod_before from public.moderation_settings;
  select count(*) into v_aa_before  from public.admin_actions;
  select count(*) into v_aal_before from private.admin_action_logs;

  insert into _reset_ctx values (
    v_admin_id, v_ret_before, v_unarchived_before, v_cat_before, v_mod_before, v_aa_before, v_aal_before
  );

  -- (c) Detach kept users table from societies
  update public.users set society_id = null;

  -- (d) TRUNCATE all emptyable tables in one statement without CASCADE (societies excluded & deleted below)
  select string_agg(format('%I.%I', schemaname, tablename), ', ' order by schemaname, tablename)
  into v_trunc_list
  from pg_tables
  where (schemaname = 'public' and tablename not in (
           'spatial_ref_sys', 'categories', 'moderation_settings', 'admin_actions',
           'users', 'terms_acceptances', 'customer_onboarding_state', 'societies'
         ))
     or (schemaname = 'private' and tablename not in (
           'admin_action_logs', 'deleted_account_registrations', 'notification_digest_state'
         ))
     or (schemaname = 'stryt_plans' and tablename not in (
           'control', 'versions', 'publishers', 'audit'
         ));

  if v_trunc_list is not null then
    execute 'truncate table ' || v_trunc_list || ' restart identity';
  end if;

  delete from public.societies;

  -- (e) Keep only admin rows in per-user tables
  delete from public.terms_acceptances         where user_id <> v_admin_id;
  delete from public.customer_onboarding_state where user_id <> v_admin_id;
  delete from private.notification_digest_state where user_id <> v_admin_id;

  -- (f) Stamp customer_deleted_at so users_keep_registration_on_delete captures the 180-day legal record,
  --     then delete non-admin public profiles and non-admin auth accounts
  update public.users
     set customer_deleted_at = coalesce(customer_deleted_at, now())
   where id <> v_admin_id
     and customer_deleted_at is null;

  -- Ensure rows that already had customer_deleted_at before this script also have a legal copy if missing
  insert into private.deleted_account_registrations
    (user_id, name, alias, phone, email, registered_at, deleted_at, delete_after)
  select
    u.id, u.name, u.alias, nullif(u.phone, '0000000000'), u.email, u.created_at,
    coalesce(u.customer_deleted_at, now()), coalesce(u.customer_deleted_at, now()) + interval '180 days'
  from public.users u
  where u.id <> v_admin_id
  on conflict (user_id) do nothing;

  delete from public.users where id <> v_admin_id;
  delete from auth.users   where id::text <> v_admin_id;

  -- (g) Reset admin profile to clean new-account defaults (derived from all live public.users columns)
  update public.users set
    avatar = null,
    area = null,
    city = null,
    lat = null,
    lng = null,
    society_id = null,
    unit_number = null,
    rating_avg = 0,
    rating_count = 0,
    language = 'en',
    notification_radius_km = 5,
    customer_enabled = true,
    customer_deleted_at = null,
    show_posts_publicly = true,
    show_asks_publicly = true,
    show_badges_publicly = true,
    show_phone_publicly = true,
    show_city_publicly = true,
    show_rating_publicly = true,
    show_email_publicly = false,
    location_public = false,
    show_name_publicly = false,
    whatsapp = null,
    show_whatsapp_publicly = false,
    switch_pin_hash = null,
    business_password_hash = null,
    provider_password_hash = null,
    business_recovery_question_id = null,
    business_recovery_question_text = null,
    business_recovery_answer_hash = null,
    provider_recovery_question_id = null,
    provider_recovery_question_text = null,
    provider_recovery_answer_hash = null,
    notif_new_business = true,
    notif_nearby_requests = true,
    notif_offers = true,
    notif_silent = false,
    notif_quiet_hours = false,
    notif_nearby_alerts = true,
    notif_digest_push = false,
    timezone = null,
    interest_category_ids = null,
    roles = array(select r from unnest(roles) r where r in ('customer', 'admin', 'super_admin'))
            || case when 'customer' = any(roles) then '{}'::text[] else array['customer'] end
  where id = v_admin_id;

  -- (h) Post-reset invariants
  if (select count(*) from public.users) <> 1 then
    raise exception 'Assertion failed: public.users row count must be 1';
  end if;
  if (select count(*) from auth.users) <> 1 then
    raise exception 'Assertion failed: auth.users row count must be 1';
  end if;
  if not exists (select 1 from public.users where id = v_admin_id and roles @> array['admin']) then
    raise exception 'Assertion failed: admin role missing after reset';
  end if;
  if (select count(*) from public.categories) <> v_cat_before then
    raise exception 'Assertion failed: categories count changed';
  end if;
  if (select count(*) from public.moderation_settings) <> v_mod_before then
    raise exception 'Assertion failed: moderation_settings count changed';
  end if;
  if (select count(*) from public.admin_actions) <> v_aa_before then
    raise exception 'Assertion failed: admin_actions count changed';
  end if;
  if (select count(*) from private.admin_action_logs) <> v_aal_before then
    raise exception 'Assertion failed: private.admin_action_logs count changed';
  end if;
  if (select count(*) from private.deleted_account_registrations) <> (v_ret_before + v_unarchived_before) then
    raise exception 'Assertion failed: deleted_account_registrations expected %, got %',
      (v_ret_before + v_unarchived_before),
      (select count(*) from private.deleted_account_registrations);
  end if;

  select string_agg(sch || '.' || tbl, ', ') into v_bad
  from (
    select schemaname as sch, tablename as tbl
    from pg_tables
    where (schemaname = 'public' and tablename not in (
             'spatial_ref_sys', 'categories', 'moderation_settings', 'admin_actions',
             'users', 'terms_acceptances', 'customer_onboarding_state'
           ))
       or (schemaname = 'private' and tablename not in (
             'admin_action_logs', 'deleted_account_registrations', 'notification_digest_state'
           ))
       or (schemaname = 'stryt_plans' and tablename not in (
             'control', 'versions', 'publishers', 'audit'
           ))
  ) e
  where (xpath('/row/c/text()', query_to_xml(format('select count(*) as c from %I.%I', e.sch, e.tbl), false, true, '')))[1]::text::int > 0;

  if v_bad is not null then
    raise exception 'Assertion failed: emptied tables still contain rows: %', v_bad;
  end if;
end $$;

select (select count(*) from public.users) as profiles,
       (select count(*) from auth.users) as auth_users,
       (select count(*) from auth.identities) as identities,
       (select count(*) from public.categories) as categories,
       (select count(*) from public.admin_actions) as admin_actions,
       (select count(*) from private.deleted_account_registrations) as retention_rows,
       (select roles::text from public.users limit 1) as admin_roles;

rollback;

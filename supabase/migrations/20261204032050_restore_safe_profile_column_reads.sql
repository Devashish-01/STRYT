-- Restore the existing column whitelist after PostgreSQL's table-level
-- SELECT revoke also removed the column grants. Sign-in and WhatsApp
-- numbers, email, and precise coordinates stay behind scoped RPCs.
grant select (
  alias, area, avatar, city, created_at, customer_deleted_at, customer_enabled,
  id, interest_category_ids, language, location_public, name, notif_nearby_alerts,
  notif_nearby_requests, notif_new_business, notif_offers, notif_quiet_hours,
  notif_silent, notification_radius_km, onboarding_completed_at, rating_avg,
  rating_count, roles, show_asks_publicly, show_badges_publicly, show_city_publicly,
  show_email_publicly, show_name_publicly, show_phone_publicly, show_posts_publicly,
  show_rating_publicly, society_id, terms_accepted_at, terms_accepted_version,
  timezone
) on public.users to anon, authenticated;

notify pgrst, 'reload schema';

-- ============================================================
-- STRYT live schema snapshot (logical, read from the catalog)
-- project:  gnswxlfmcwyhmzlfipql
-- taken:    2026-12-15T18:05:09.576Z
-- method:   scripts/snapshot-live-schema.mjs (Management API, read-only SELECTs)
-- backups:  pitr_enabled=false walg_enabled=true completed_backups=0 latest=none
-- NOT a pg_dump: no row data. Definitions are verbatim from pg_catalog.
-- ============================================================
-- ════════════════════════════════════════════════════════════
-- Extensions (10)
-- ════════════════════════════════════════════════════════════

-- hypopg 1.4.1 (schema extensions)

-- index_advisor 0.2.0 (schema extensions)

-- pg_cron 1.6.4 (schema pg_catalog)

-- pg_net 0.20.3 (schema public)

-- pg_stat_statements 1.11 (schema extensions)

-- pgcrypto 1.3 (schema extensions)

-- plpgsql 1.0 (schema pg_catalog)

-- postgis 3.3.7 (schema public)

-- supabase_vault 0.3.1 (schema vault)

-- uuid-ossp 1.1 (schema extensions)


-- ════════════════════════════════════════════════════════════
-- Enum types (7)
-- ════════════════════════════════════════════════════════════

CREATE TYPE public.agreement_status AS ENUM ('PENDING', 'ACTIVE', 'COMPLETED', 'CANCELLED', 'DISPUTED', 'DEPOSIT_PAID', 'IN_PROGRESS', 'REVIEW');

CREATE TYPE public.business_operating_model AS ENUM ('RETAIL_COMMERCE', 'FOOD_DINING_TAKEAWAY', 'SERVICE_APPOINTMENT', 'HEALTHCARE_CONSULT', 'FIELD_SERVICE_DISPATCH', 'BATCH_OR_SESSION', 'PROFESSIONAL_QUOTE', 'RETAIL_SHOWROOM');

CREATE TYPE public.category_kind AS ENUM ('BUSINESS', 'SERVICE', 'BOTH');

CREATE TYPE public.entity_status AS ENUM ('DRAFT', 'PENDING', 'ACTIVE', 'REJECTED', 'SUSPENDED', 'DELETED');

CREATE TYPE public.proposal_status AS ENUM ('SUBMITTED', 'ACCEPTED', 'REJECTED', 'WITHDRAWN');

CREATE TYPE public.request_status AS ENUM ('OPEN', 'IN_PROGRESS', 'AGREED', 'COMPLETED', 'CANCELLED', 'EXPIRED');

CREATE TYPE public.stock_status AS ENUM ('IN_STOCK', 'OUT_OF_STOCK', 'LIMITED');


-- ════════════════════════════════════════════════════════════
-- Tables (109)
-- ════════════════════════════════════════════════════════════

CREATE TABLE public.account_appeals (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  entity_type text NOT NULL,
  entity_id text NOT NULL,
  owner_user_id text NOT NULL,
  reason text NOT NULL,
  status text DEFAULT 'PENDING'::text NOT NULL,
  admin_note text,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  resolved_at timestamp with time zone
);

CREATE TABLE public.account_suspensions (
  user_id text NOT NULL,
  reason text NOT NULL,
  suspended_by text NOT NULL,
  suspended_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.admin_actions (
  id text DEFAULT ('aa_'::text || replace((gen_random_uuid())::text, '-'::text, ''::text)) NOT NULL,
  admin_user_id text NOT NULL,
  action text NOT NULL,
  target_type text NOT NULL,
  target_id text NOT NULL,
  details jsonb DEFAULT '{}'::jsonb NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.admin_login_resolve_attempts (
  login_id text NOT NULL,
  fail_count integer DEFAULT 0 NOT NULL,
  locked_until timestamp with time zone,
  last_attempt_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.agreements (
  id text DEFAULT ('ag_'::text || replace((gen_random_uuid())::text, '-'::text, ''::text)) NOT NULL,
  request_id text,
  request_title text,
  proposal_id text,
  requester_user_id text,
  responder_user_id text,
  agreed_price integer NOT NULL,
  terms text,
  scheduled_for text,
  requester_confirmed boolean DEFAULT false,
  responder_confirmed boolean DEFAULT false,
  payment_mode text DEFAULT 'OFFLINE'::text,
  status agreement_status DEFAULT 'PENDING'::agreement_status,
  created_at timestamp with time zone DEFAULT now(),
  dispute_reason text,
  provider_lat double precision,
  provider_lng double precision,
  live_status text DEFAULT 'CONFIRMED'::text,
  tracking_token uuid,
  payment_status text DEFAULT 'UNPAID'::text NOT NULL,
  payment_method text,
  payment_amount integer,
  payment_reference text,
  responder_entity_id text,
  responder_type text
);

CREATE TABLE public.appointment_deliveries (
  id text DEFAULT ('del_'::text || replace((gen_random_uuid())::text, '-'::text, ''::text)) NOT NULL,
  appointment_id text NOT NULL,
  business_id text NOT NULL,
  agent_user_id text,
  status text DEFAULT 'ASSIGNED'::text NOT NULL,
  handoff_code text,
  handoff_verified boolean DEFAULT false NOT NULL,
  lat double precision,
  lng double precision,
  live_status text,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  delivered_at timestamp with time zone,
  batch_id text,
  stop_order integer,
  cancelled_at timestamp with time zone,
  cancelled_by text,
  cancel_reason text,
  cancel_note text,
  picked_up_at timestamp with time zone,
  started_at timestamp with time zone,
  arrived_at timestamp with time zone,
  position_at timestamp with time zone,
  heading double precision,
  proof_photo_url text,
  proof_note text,
  proof_at timestamp with time zone,
  accuracy double precision,
  arrival_notified_at timestamp with time zone
);

CREATE TABLE public.appointment_items (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  appointment_id text NOT NULL,
  catalog_item_id text,
  item_name text NOT NULL,
  unit_price numeric DEFAULT 0 NOT NULL,
  quantity integer NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.appointment_payment_quotes (
  appointment_id text NOT NULL,
  amount numeric NOT NULL
);

CREATE TABLE public.appointments (
  id text DEFAULT ('apt_'::text || replace((gen_random_uuid())::text, '-'::text, ''::text)) NOT NULL,
  target_type text NOT NULL,
  target_id text NOT NULL,
  target_owner_user_id text NOT NULL,
  target_name text,
  target_avatar text,
  customer_user_id text NOT NULL,
  customer_name text,
  customer_avatar text,
  scheduled_for timestamp with time zone NOT NULL,
  date_label text,
  time_label text,
  notes text,
  photo_url text,
  package_id text,
  package_name text,
  package_price numeric,
  status text DEFAULT 'PENDING'::text NOT NULL,
  response_note text,
  created_at timestamp with time zone DEFAULT now(),
  payment_method text,
  payment_status text DEFAULT 'UNPAID'::text NOT NULL,
  payment_amount numeric(10,2),
  payment_reference text,
  cancelled_by text,
  is_walk_in boolean DEFAULT false NOT NULL,
  rescheduled_from text,
  fulfillment_type text DEFAULT 'IN_STORE'::text NOT NULL,
  delivery_address_line text,
  delivery_lat double precision,
  delivery_lng double precision,
  requested_delivery_window text,
  delivery_eta_text text,
  party_size integer DEFAULT 1 NOT NULL,
  target_package_key text,
  is_out_of_range boolean DEFAULT false,
  delivery_fee integer DEFAULT 0 NOT NULL,
  is_asap boolean DEFAULT false NOT NULL,
  ready_at timestamp with time zone,
  cash_collected_at timestamp with time zone,
  cash_settled_at timestamp with time zone,
  cash_collected_amount numeric,
  cash_outstanding_amount numeric,
  nudged_at timestamp with time zone,
  overdue_nudged_at timestamp with time zone,
  business_date date NOT NULL,
  day_no integer NOT NULL,
  day_seq integer NOT NULL,
  order_code text NOT NULL,
  client_claim_id uuid
);

CREATE TABLE public.auth_bridge_attempts (
  id bigint GENERATED ALWAYS AS IDENTITY NOT NULL,
  bucket text NOT NULL,
  key_hash text NOT NULL,
  at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.blocked_slots (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  target_type text NOT NULL,
  target_id text NOT NULL,
  target_owner_user_id text NOT NULL,
  date date,
  weekday integer,
  time_label text,
  reason text,
  recurring boolean DEFAULT false NOT NULL,
  created_at timestamp with time zone DEFAULT now()
);

CREATE TABLE public.bookmarks (
  id text DEFAULT ('bm_'::text || replace((gen_random_uuid())::text, '-'::text, ''::text)) NOT NULL,
  user_id text NOT NULL,
  target_type text NOT NULL,
  target_id text NOT NULL,
  created_at timestamp with time zone DEFAULT now()
);

CREATE TABLE public.boosts (
  id text DEFAULT ('bo_'::text || replace((gen_random_uuid())::text, '-'::text, ''::text)) NOT NULL,
  target_type text NOT NULL,
  target_id text NOT NULL,
  boost_type text NOT NULL,
  starts_at timestamp with time zone DEFAULT now(),
  ends_at timestamp with time zone,
  created_at timestamp with time zone DEFAULT now()
);

CREATE TABLE public.bug_reports (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  user_id text,
  description text NOT NULL,
  status text DEFAULT 'OPEN'::text NOT NULL,
  created_at timestamp with time zone DEFAULT now(),
  reporter_role text
);

CREATE TABLE public.bulk_deal_pledges (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  deal_id text NOT NULL,
  user_id text NOT NULL,
  quantity integer DEFAULT 1 NOT NULL,
  notes text,
  delivery_address text,
  deposit_method text,
  deposit_status text DEFAULT 'UNPAID'::text NOT NULL,
  deposit_amount numeric(10,2),
  deposit_reference text,
  created_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.bulk_deal_tokens (
  id text DEFAULT ('bdt_'::text || replace((gen_random_uuid())::text, '-'::text, ''::text)) NOT NULL,
  token_code text NOT NULL,
  deal_id text NOT NULL,
  holder_user_id text NOT NULL,
  issuer_user_id text NOT NULL,
  business_id text,
  quantity integer DEFAULT 1 NOT NULL,
  unit_price numeric(10,2),
  item_label text,
  status text DEFAULT 'ISSUED'::text NOT NULL,
  redeemed_at timestamp with time zone,
  redeemed_by text,
  valid_until timestamp with time zone,
  pickup_pin text,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  deposit_paid numeric(10,2) DEFAULT 0,
  balance_due numeric(10,2) DEFAULT 0
);

CREATE TABLE public.bulk_deals (
  id text DEFAULT ('bd_'::text || replace((gen_random_uuid())::text, '-'::text, ''::text)) NOT NULL,
  business_id text NOT NULL,
  owner_user_id text NOT NULL,
  catalog_item_id text,
  title text NOT NULL,
  description text,
  image text,
  regular_price numeric(10,2) NOT NULL,
  moq integer DEFAULT 1 NOT NULL,
  tiers jsonb DEFAULT '[]'::jsonb NOT NULL,
  available_quota integer,
  status entity_status DEFAULT 'ACTIVE'::entity_status NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  deposit_amount numeric(10,2),
  closes_at timestamp with time zone,
  pledged_quantity integer DEFAULT 0 NOT NULL,
  closed_at timestamp with time zone,
  close_outcome text,
  fulfillment_type text,
  hidden_at timestamp with time zone,
  hidden_reason text
);

CREATE TABLE public.business_access_sessions (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  business_id text NOT NULL,
  grantee_user_id text NOT NULL,
  status text DEFAULT 'PENDING'::text NOT NULL,
  requested_at timestamp with time zone DEFAULT now() NOT NULL,
  decided_at timestamp with time zone,
  expires_at timestamp with time zone,
  created_ip text,
  access_level text DEFAULT 'FULL'::text NOT NULL,
  scopes text[] DEFAULT '{}'::text[] NOT NULL,
  source text DEFAULT 'GRANT'::text NOT NULL,
  terminal_auth_session_id uuid
);

CREATE TABLE public.business_login_attempts (
  login_id text NOT NULL,
  attempted_by text NOT NULL,
  fail_count integer DEFAULT 0 NOT NULL,
  locked_until timestamp with time zone,
  last_attempt_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.business_login_credentials (
  business_id text NOT NULL,
  login_id text NOT NULL,
  password_hash text NOT NULL,
  require_approval boolean DEFAULT true NOT NULL,
  session_hours integer DEFAULT 8 NOT NULL,
  is_enabled boolean DEFAULT true NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL,
  access_level text DEFAULT 'SCOPED'::text NOT NULL,
  scopes text[] DEFAULT '{appointments,queue,catalog,leads}'::text[] NOT NULL
);

CREATE TABLE public.business_packages (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  business_id text NOT NULL,
  name text NOT NULL,
  "desc" text DEFAULT ''::text NOT NULL,
  price numeric(10,2) NOT NULL,
  duration text DEFAULT ''::text NOT NULL,
  instant_book boolean DEFAULT false NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.business_portfolio_items (
  id text DEFAULT (gen_random_uuid())::text NOT NULL,
  business_id text NOT NULL,
  url text NOT NULL,
  caption text DEFAULT ''::text,
  created_at timestamp with time zone DEFAULT now()
);

CREATE TABLE public.business_qna (
  id text DEFAULT ('qna_'::text || replace((gen_random_uuid())::text, '-'::text, ''::text)) NOT NULL,
  business_id text NOT NULL,
  asker_user_id text NOT NULL,
  question text NOT NULL,
  answer text,
  answered_at timestamp with time zone,
  created_at timestamp with time zone DEFAULT now(),
  upvotes integer DEFAULT 0 NOT NULL
);

CREATE TABLE public.business_team_members (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  business_id text NOT NULL,
  name text NOT NULL,
  phone text NOT NULL,
  avatar text DEFAULT ''::text NOT NULL,
  role text DEFAULT 'STAFF'::text NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.business_view_logs (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  business_id text NOT NULL,
  viewed_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.businesses (
  id text DEFAULT ('b_'::text || replace((gen_random_uuid())::text, '-'::text, ''::text)) NOT NULL,
  owner_user_id text,
  name text NOT NULL,
  slug text,
  category_id text,
  category_name text,
  sub_category text,
  description text,
  address_line1 text,
  city text,
  pincode text,
  lat double precision,
  lng double precision,
  geom geography(Point,4326),
  phone text,
  whatsapp text,
  hours text,
  is_open_now boolean DEFAULT false,
  opening_date date,
  is_new boolean DEFAULT false,
  status entity_status DEFAULT 'PENDING'::entity_status,
  cover_image text,
  gallery text[] DEFAULT '{}'::text[],
  rating_avg numeric(2,1) DEFAULT 0,
  rating_count integer DEFAULT 0,
  view_count integer DEFAULT 0,
  is_featured boolean DEFAULT false,
  is_verified boolean DEFAULT false,
  tags text[] DEFAULT '{}'::text[],
  price_for_two integer,
  delivery_time text,
  offer_text text,
  created_at timestamp with time zone DEFAULT now(),
  call_count integer DEFAULT 0,
  directions_count integer DEFAULT 0,
  is_boosted boolean DEFAULT false,
  boosted_until timestamp with time zone,
  rejection_reason text,
  verification_status text DEFAULT 'NONE'::text,
  verification_document_url text,
  broadcast_radius numeric(7,1) DEFAULT 5 NOT NULL,
  broadcast_radius_km integer DEFAULT 5,
  pro_until timestamp with time zone,
  lead_credits integer DEFAULT 0 NOT NULL,
  aadhaar_doc_url text,
  pan_doc_url text,
  owner_enabled boolean DEFAULT true NOT NULL,
  disabled_at timestamp with time zone,
  deleted_at timestamp with time zone,
  is_available_now boolean,
  available_until timestamp with time zone,
  upi_id text,
  email text,
  show_phone_publicly boolean DEFAULT true,
  show_email_publicly boolean DEFAULT false,
  location_public boolean DEFAULT false,
  payment_timing text DEFAULT 'AT_APPOINTMENT'::text NOT NULL,
  boost_reminder_sent boolean DEFAULT false NOT NULL,
  verification_reason text,
  verification_reviewed_at timestamp with time zone,
  verification_reviewed_by text,
  verification_documents text[] DEFAULT '{}'::text[] NOT NULL,
  pending_lat double precision,
  pending_lng double precision,
  location_review_status text DEFAULT 'NONE'::text NOT NULL,
  pending_location_requested_at timestamp with time zone,
  deposit_percent integer DEFAULT 0 NOT NULL,
  delivery_enabled boolean DEFAULT false NOT NULL,
  default_slot_capacity integer DEFAULT 1 NOT NULL,
  max_concurrent_bookings integer,
  special_hours jsonb,
  package_key text,
  bookings_enabled boolean,
  delivery_radius_km numeric,
  delivery_fee integer DEFAULT 0 NOT NULL,
  free_delivery_above integer,
  min_order_amount integer DEFAULT 0 NOT NULL,
  delivery_prep_min integer DEFAULT 20 NOT NULL,
  delivery_proof_allowed boolean DEFAULT false NOT NULL,
  operating_model business_operating_model DEFAULT 'RETAIL_COMMERCE'::business_operating_model,
  fulfillment_capabilities jsonb DEFAULT '{"queue": false, "pickup": true, "delivery": true, "appointments": false}'::jsonb,
  package_mismatch_dismissed_category text,
  upi_qr_path text,
  enabled_features text[],
  features_configured boolean DEFAULT false NOT NULL,
  stay_profile jsonb,
  client_submission_id uuid
);

CREATE TABLE public.catalog_items (
  id text DEFAULT ('ci_'::text || replace((gen_random_uuid())::text, '-'::text, ''::text)) NOT NULL,
  business_id text,
  name text NOT NULL,
  description text,
  price integer NOT NULL,
  sale_price integer,
  image text,
  stock_status stock_status DEFAULT 'IN_STOCK'::stock_status,
  is_veg boolean,
  best_seller boolean DEFAULT false,
  sort_order integer DEFAULT 0,
  provider_id text,
  is_food boolean DEFAULT false NOT NULL,
  inventory_type text DEFAULT 'INFINITE'::text NOT NULL,
  quantity integer,
  slot_capacity integer,
  max_party_size integer DEFAULT 1 NOT NULL
);

CREATE TABLE public.categories (
  id text NOT NULL,
  parent_id text,
  name text NOT NULL,
  slug text NOT NULL,
  kind category_kind NOT NULL,
  icon text,
  color text,
  status entity_status DEFAULT 'PENDING'::entity_status,
  rejection_reason text,
  package_key text
);

CREATE TABLE public.client_errors (
  id text DEFAULT ('err_'::text || replace((gen_random_uuid())::text, '-'::text, ''::text)) NOT NULL,
  user_id text DEFAULT (auth.uid())::text,
  kind text NOT NULL,
  message text,
  stack text,
  url text,
  user_agent text,
  app_version text,
  context jsonb,
  created_at timestamp with time zone DEFAULT now()
);

CREATE TABLE public.comment_reactions (
  comment_id text NOT NULL,
  user_id text NOT NULL,
  emoji text NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.community_posts (
  id text DEFAULT ('cm_'::text || replace((gen_random_uuid())::text, '-'::text, ''::text)) NOT NULL,
  author_user_id text,
  author_name text DEFAULT 'Neighbor'::text NOT NULL,
  author_avatar text DEFAULT ''::text,
  type text NOT NULL,
  title text NOT NULL,
  body text DEFAULT ''::text,
  area text DEFAULT ''::text,
  image text,
  likes_count integer DEFAULT 0,
  comments_count integer DEFAULT 0,
  poll_options jsonb,
  recommendations jsonb,
  resolved boolean DEFAULT false,
  created_at timestamp with time zone DEFAULT now(),
  lat double precision,
  lng double precision,
  geom geography(Point,4326),
  author_type text DEFAULT 'user'::text NOT NULL,
  author_ref_id text,
  allow_comments boolean DEFAULT false NOT NULL,
  comment_policy text NOT NULL,
  hide_like_count boolean DEFAULT false NOT NULL,
  media text[] DEFAULT '{}'::text[] NOT NULL,
  image_alt text,
  poll_ends_at timestamp with time zone,
  severity text,
  expires_at timestamp with time zone,
  last_seen text,
  reward text,
  pickup_note text,
  tagged_listing jsonb,
  poll_ended_notified_at timestamp with time zone,
  show_on_profile boolean DEFAULT true NOT NULL,
  hidden_at timestamp with time zone,
  hidden_reason text
);

CREATE TABLE public.conversations (
  id text DEFAULT ('cv_'::text || replace((gen_random_uuid())::text, '-'::text, ''::text)) NOT NULL,
  participant_a text NOT NULL,
  participant_b text NOT NULL,
  last_message_at timestamp with time zone DEFAULT now(),
  last_message_preview text DEFAULT ''::text,
  has_unread_a boolean DEFAULT false,
  has_unread_b boolean DEFAULT false,
  created_at timestamp with time zone DEFAULT now(),
  subject_type text,
  subject_id text,
  subject_name text,
  subject_avatar text,
  subject_owner_id text,
  last_read_at_a timestamp with time zone,
  last_read_at_b timestamp with time zone,
  team_entity_id text,
  last_replier_id text,
  last_replied_at timestamp with time zone,
  notification_team_business_id text,
  notification_team_participant_id text
);

CREATE TABLE public.custom_payments (
  id text DEFAULT ('cp_'::text || replace((gen_random_uuid())::text, '-'::text, ''::text)) NOT NULL,
  target_type text NOT NULL,
  target_id text NOT NULL,
  target_owner_user_id text NOT NULL,
  target_name text,
  payer_user_id text NOT NULL,
  payer_name text,
  payer_avatar text,
  amount numeric(10,2) NOT NULL,
  method text NOT NULL,
  status text DEFAULT 'PENDING_CONFIRM'::text NOT NULL,
  reference text,
  note text,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  confirmed_at timestamp with time zone
);

CREATE TABLE public.customer_onboarding_state (
  user_id text NOT NULL,
  step smallint DEFAULT 0 NOT NULL,
  age_confirmed_at timestamp with time zone,
  updated_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.daily_customer_numbers (
  target_id text NOT NULL,
  business_date date NOT NULL,
  day_no integer NOT NULL,
  customer_user_id text,
  created_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.delivery_agent_duty (
  user_id text NOT NULL,
  on_duty boolean DEFAULT true NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.delivery_batches (
  id text DEFAULT ('batch_'::text || replace((gen_random_uuid())::text, '-'::text, ''::text)) NOT NULL,
  business_id text NOT NULL,
  agent_user_id text NOT NULL,
  status text DEFAULT 'PENDING_ACCEPTANCE'::text NOT NULL,
  lat double precision,
  lng double precision,
  accuracy double precision,
  heading double precision,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  accepted_at timestamp with time zone,
  completed_at timestamp with time zone,
  position_at timestamp with time zone
);

CREATE TABLE public.delivery_location_history (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  delivery_id text NOT NULL,
  agent_user_id text NOT NULL,
  lat double precision NOT NULL,
  lng double precision NOT NULL,
  accuracy double precision,
  heading double precision,
  speed double precision,
  simulated boolean DEFAULT false,
  recorded_at timestamp with time zone DEFAULT now() NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.emergency_contacts (
  id text DEFAULT ('ec_'::text || replace((gen_random_uuid())::text, '-'::text, ''::text)) NOT NULL,
  owner_user_id text NOT NULL,
  contact_user_id text NOT NULL,
  created_at timestamp with time zone DEFAULT now()
);

CREATE TABLE public.endorsements (
  id text DEFAULT ('en_'::text || replace((gen_random_uuid())::text, '-'::text, ''::text)) NOT NULL,
  from_user_id text NOT NULL,
  provider_id text NOT NULL,
  skill text NOT NULL,
  created_at timestamp with time zone DEFAULT now()
);

CREATE TABLE public.entity_password_attempts (
  owner_user_id text NOT NULL,
  kind text NOT NULL,
  fail_count integer DEFAULT 0 NOT NULL,
  locked_until timestamp with time zone,
  last_attempt_at timestamp with time zone DEFAULT now() NOT NULL,
  attempted_by text DEFAULT ''::text NOT NULL,
  lockout_count integer DEFAULT 0 NOT NULL
);

CREATE TABLE public.entity_recovery_attempts (
  owner_user_id text NOT NULL,
  kind text NOT NULL,
  fail_count integer DEFAULT 0 NOT NULL,
  locked_until timestamp with time zone,
  last_attempt_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.events (
  id text DEFAULT ('ev_'::text || replace((gen_random_uuid())::text, '-'::text, ''::text)) NOT NULL,
  user_id text DEFAULT (auth.uid())::text,
  session_id text,
  name text NOT NULL,
  props jsonb DEFAULT '{}'::jsonb NOT NULL,
  app_version text,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  source text DEFAULT 'client'::text NOT NULL,
  platform text,
  seller_type text,
  seller_id text,
  actor_role text
);

CREATE TABLE public.fcm_tokens (
  user_id text NOT NULL,
  token text NOT NULL,
  platform text NOT NULL,
  created_at timestamp with time zone DEFAULT now()
);

CREATE TABLE public.follow_requests (
  requester_user_id text NOT NULL,
  target_user_id text NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.follows (
  id text DEFAULT ('f_'::text || replace((gen_random_uuid())::text, '-'::text, ''::text)) NOT NULL,
  follower_user_id text NOT NULL,
  target_type text NOT NULL,
  target_id text NOT NULL,
  created_at timestamp with time zone DEFAULT now()
);

CREATE TABLE public.gate_passes (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  society_id uuid NOT NULL,
  provider_user_id text NOT NULL,
  issued_by_user_id text NOT NULL,
  purpose text DEFAULT ''::text NOT NULL,
  valid_from timestamp with time zone DEFAULT now() NOT NULL,
  valid_until timestamp with time zone NOT NULL,
  status text DEFAULT 'ACTIVE'::text NOT NULL,
  created_at timestamp with time zone DEFAULT now()
);

CREATE TABLE public.group_buy_tokens (
  id text DEFAULT ('gt_'::text || replace((gen_random_uuid())::text, '-'::text, ''::text)) NOT NULL,
  token_code text NOT NULL,
  agreement_id text NOT NULL,
  request_id text NOT NULL,
  holder_user_id text NOT NULL,
  issuer_user_id text NOT NULL,
  business_id text,
  quantity integer DEFAULT 1 NOT NULL,
  unit_price numeric(10,2),
  item_label text,
  status text DEFAULT 'ISSUED'::text NOT NULL,
  redeemed_at timestamp with time zone,
  redeemed_by text,
  valid_until timestamp with time zone,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  pickup_pin text
);

CREATE TABLE public.handoff_attempts (
  delivery_id text NOT NULL,
  fail_count integer DEFAULT 0 NOT NULL,
  locked_until timestamp with time zone,
  last_attempt_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.leaderboard_points (
  user_id text NOT NULL,
  points integer DEFAULT 0 NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.leads (
  id text DEFAULT ('ld_'::text || replace((gen_random_uuid())::text, '-'::text, ''::text)) NOT NULL,
  business_id text,
  provider_id text,
  from_user_id text,
  kind text NOT NULL,
  note text DEFAULT ''::text,
  handled boolean DEFAULT false,
  created_at timestamp with time zone DEFAULT now()
);

CREATE TABLE public.listing_category_change_requests (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  business_id text,
  provider_id text,
  listing_name text NOT NULL,
  current_category_name text,
  requested_category_id text NOT NULL,
  requested_category_name text NOT NULL,
  status text DEFAULT 'PENDING'::text NOT NULL,
  requested_at timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
  reviewed_at timestamp with time zone
);

CREATE TABLE public.listing_private_contacts (
  target_type text NOT NULL,
  target_id text NOT NULL,
  phone text,
  whatsapp text,
  email text,
  address_line1 text,
  lat double precision,
  lng double precision,
  updated_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.listing_verification_notes (
  target_type text NOT NULL,
  target_id text NOT NULL,
  verification_status text,
  verification_reason text,
  verification_reviewed_by text,
  verification_reviewed_at timestamp with time zone,
  updated_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.live_share_recipients (
  share_id text NOT NULL,
  recipient_user_id text NOT NULL,
  conversation_id text,
  message_id text
);

CREATE TABLE public.live_shares (
  id text DEFAULT ('ls_'::text || replace((gen_random_uuid())::text, '-'::text, ''::text)) NOT NULL,
  sharer_user_id text NOT NULL,
  status text DEFAULT 'ACTIVE'::text NOT NULL,
  lat double precision,
  lng double precision,
  accuracy double precision,
  heading double precision,
  started_at timestamp with time zone DEFAULT now(),
  updated_at timestamp with time zone DEFAULT now(),
  ended_at timestamp with time zone,
  expires_at timestamp with time zone DEFAULT (now() + '08:00:00'::interval) NOT NULL
);

CREATE TABLE public.location_share_grants (
  id text DEFAULT ('lsg_'::text || replace((gen_random_uuid())::text, '-'::text, ''::text)) NOT NULL,
  owner_user_id text NOT NULL,
  requester_user_id text NOT NULL,
  status text DEFAULT 'PENDING'::text NOT NULL,
  created_at timestamp with time zone DEFAULT now(),
  updated_at timestamp with time zone DEFAULT now(),
  expires_at timestamp with time zone
);

CREATE TABLE public.loyalty_cards (
  id text DEFAULT ('lc_'::text || replace((gen_random_uuid())::text, '-'::text, ''::text)) NOT NULL,
  business_id text NOT NULL,
  target integer DEFAULT 10 NOT NULL,
  reward text DEFAULT 'Free item'::text NOT NULL,
  is_active boolean DEFAULT true,
  created_at timestamp with time zone DEFAULT now()
);

CREATE TABLE public.messages (
  id text DEFAULT ('msg_'::text || replace((gen_random_uuid())::text, '-'::text, ''::text)) NOT NULL,
  conversation_id text NOT NULL,
  sender_id text NOT NULL,
  body text NOT NULL,
  created_at timestamp with time zone DEFAULT now(),
  image_url text,
  kind text DEFAULT 'TEXT'::text,
  meta jsonb,
  sender_role text,
  entity_id text,
  entity_name text,
  entity_avatar text,
  staff_alias text
);

CREATE TABLE public.moderation_settings (
  id boolean DEFAULT true NOT NULL,
  report_hide_threshold integer DEFAULT 5 NOT NULL,
  content_check_enabled boolean DEFAULT false NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.notifications (
  id text DEFAULT ('n_'::text || replace((gen_random_uuid())::text, '-'::text, ''::text)) NOT NULL,
  user_id text NOT NULL,
  type text NOT NULL,
  title text NOT NULL,
  body text DEFAULT ''::text NOT NULL,
  deep_link text DEFAULT '/home'::text NOT NULL,
  is_read boolean DEFAULT false,
  created_at timestamp with time zone DEFAULT now(),
  entity_type text,
  entity_id text,
  metadata jsonb
);

CREATE TABLE public.offers (
  id text DEFAULT ('o_'::text || replace((gen_random_uuid())::text, '-'::text, ''::text)) NOT NULL,
  business_id text,
  title text NOT NULL,
  description text,
  code text,
  valid_until date,
  is_active boolean DEFAULT true
);

CREATE TABLE public.order_events (
  id bigint GENERATED ALWAYS AS IDENTITY NOT NULL,
  appointment_id text NOT NULL,
  delivery_id text,
  event text NOT NULL,
  actor text,
  detail jsonb DEFAULT '{}'::jsonb NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.package_switch_audit (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  business_id text NOT NULL,
  actor_user_id text NOT NULL,
  old_package_key text,
  new_package_key text NOT NULL,
  reason text,
  open_orders_count integer DEFAULT 0 NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.pg_rent_dues (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  resident_id uuid NOT NULL,
  business_id text NOT NULL,
  billing_month text NOT NULL,
  title text DEFAULT 'Monthly Rent'::text NOT NULL,
  amount integer NOT NULL,
  due_date date NOT NULL,
  status text DEFAULT 'UNPAID'::text NOT NULL,
  payment_method text,
  reference text,
  claimed_by_user_id text,
  claimed_at timestamp with time zone,
  confirmed_by_user_id text,
  confirmed_at timestamp with time zone,
  rejection_reason text,
  created_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.pg_residents (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  business_id text NOT NULL,
  catalog_item_id text,
  user_id text,
  resident_name text NOT NULL,
  resident_phone text NOT NULL,
  room_label text NOT NULL,
  bed_label text,
  monthly_rent integer NOT NULL,
  deposit_amount integer DEFAULT 0 NOT NULL,
  due_day smallint DEFAULT 5 NOT NULL,
  move_in_date date DEFAULT CURRENT_DATE NOT NULL,
  move_out_date date,
  invite_code text,
  link_status text DEFAULT 'UNLINKED'::text NOT NULL,
  status text DEFAULT 'ACTIVE'::text NOT NULL,
  notes text,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.pg_tickets (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  business_id text NOT NULL,
  resident_id uuid NOT NULL,
  created_by_user_id text NOT NULL,
  category text DEFAULT 'MAINTENANCE'::text NOT NULL,
  title text NOT NULL,
  description text,
  status text DEFAULT 'OPEN'::text NOT NULL,
  resolution_note text,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.phone_login_lease (
  user_id text NOT NULL,
  leased_until timestamp with time zone NOT NULL
);

CREATE TABLE public.places (
  id text DEFAULT ('pl_'::text || replace((gen_random_uuid())::text, '-'::text, ''::text)) NOT NULL,
  submitted_by_user_id text NOT NULL,
  name text NOT NULL,
  category text NOT NULL,
  description text,
  address_line1 text,
  city text,
  lat double precision,
  lng double precision,
  geom geography(Point,4326),
  cover_image text,
  gallery text[] DEFAULT '{}'::text[] NOT NULL,
  status entity_status DEFAULT 'PENDING'::entity_status NOT NULL,
  rejection_reason text,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  best_time_to_visit text,
  entry_fee text,
  opening_hours text,
  visit_duration text,
  difficulty text,
  how_to_reach text,
  parking_info text,
  distance_from_city_km numeric(5,1),
  safety_tips text,
  weather_note text
);

CREATE TABLE public.poll_votes (
  post_id text NOT NULL,
  user_id text NOT NULL,
  option_id text NOT NULL,
  created_at timestamp with time zone DEFAULT now()
);

CREATE TABLE public.portfolio_items (
  id text DEFAULT ('pp_'::text || replace((gen_random_uuid())::text, '-'::text, ''::text)) NOT NULL,
  provider_id text,
  url text NOT NULL,
  caption text,
  sort_order integer DEFAULT 0
);

CREATE TABLE public.post_comments (
  id text DEFAULT ('pc_'::text || replace((gen_random_uuid())::text, '-'::text, ''::text)) NOT NULL,
  post_id text NOT NULL,
  author_user_id text,
  author_name text DEFAULT 'Neighbor'::text NOT NULL,
  author_avatar text DEFAULT ''::text,
  body text NOT NULL,
  listing_type text,
  listing_id text,
  created_at timestamp with time zone DEFAULT now(),
  shared_phone text,
  phone_visibility text,
  parent_id text,
  mentions jsonb DEFAULT '[]'::jsonb NOT NULL,
  pinned_at timestamp with time zone,
  edited_at timestamp with time zone,
  hidden_at timestamp with time zone,
  hidden_reason text
);

CREATE TABLE public.post_likes (
  post_id text NOT NULL,
  user_id text NOT NULL,
  created_at timestamp with time zone DEFAULT now()
);

CREATE TABLE public.post_saves (
  post_id text NOT NULL,
  user_id text NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.pro_payments (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  entity_type text NOT NULL,
  entity_id text NOT NULL,
  user_id text NOT NULL,
  plan text NOT NULL,
  amount integer NOT NULL,
  razorpay_order_id text,
  razorpay_payment_id text,
  status text DEFAULT 'PENDING'::text NOT NULL,
  valid_until timestamp with time zone,
  created_at timestamp with time zone DEFAULT now()
);

CREATE TABLE public.profile_deletion_requests (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  user_id text NOT NULL,
  target_type text NOT NULL,
  target_id text,
  reason text,
  status text DEFAULT 'PENDING'::text NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL,
  prev_visibility jsonb,
  purge_lease_until timestamp with time zone
);

CREATE TABLE public.proposal_counters (
  id text DEFAULT (gen_random_uuid())::text NOT NULL,
  proposal_id text NOT NULL,
  by_user_id text NOT NULL,
  amount numeric NOT NULL,
  message text DEFAULT ''::text NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.proposals (
  id text DEFAULT ('pr_'::text || replace((gen_random_uuid())::text, '-'::text, ''::text)) NOT NULL,
  request_id text,
  responder_user_id text,
  responder_type text,
  responder_tagline text,
  price integer NOT NULL,
  message text,
  eta text,
  status proposal_status DEFAULT 'SUBMITTED'::proposal_status,
  is_boosted boolean DEFAULT false,
  created_at timestamp with time zone DEFAULT now(),
  responder_name text,
  responder_avatar text,
  broadcast_to_metoo boolean DEFAULT false NOT NULL,
  responder_entity_id text
);

CREATE TABLE public.provider_packages (
  id text DEFAULT ('pk_'::text || replace((gen_random_uuid())::text, '-'::text, ''::text)) NOT NULL,
  provider_id text NOT NULL,
  name text NOT NULL,
  description text DEFAULT ''::text NOT NULL,
  price integer NOT NULL,
  duration text DEFAULT ''::text NOT NULL,
  instant_book boolean DEFAULT false,
  created_at timestamp with time zone DEFAULT now()
);

CREATE TABLE public.provider_view_logs (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  provider_id text NOT NULL,
  viewed_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.providers (
  id text DEFAULT ('p_'::text || replace((gen_random_uuid())::text, '-'::text, ''::text)) NOT NULL,
  user_id text,
  display_name text NOT NULL,
  category_id text,
  category_name text,
  sub_category text,
  bio text,
  avatar text,
  lat double precision,
  lng double precision,
  geom geography(Point,4326),
  service_radius_km numeric(7,1) DEFAULT 5,
  starting_price integer,
  availability_note text,
  status entity_status DEFAULT 'PENDING'::entity_status,
  is_verified boolean DEFAULT false,
  rating_avg numeric(2,1) DEFAULT 0,
  rating_count integer DEFAULT 0,
  jobs_done integer DEFAULT 0,
  response_time text,
  is_new boolean DEFAULT false,
  skills text[] DEFAULT '{}'::text[],
  phone text,
  created_at timestamp with time zone DEFAULT now(),
  is_available_now boolean DEFAULT false,
  available_until timestamp with time zone,
  view_count integer DEFAULT 0,
  rejection_reason text,
  verification_status text DEFAULT 'NONE'::text,
  verification_document_url text,
  lead_credits integer DEFAULT 0 NOT NULL,
  owner_enabled boolean DEFAULT true NOT NULL,
  disabled_at timestamp with time zone,
  deleted_at timestamp with time zone,
  email text,
  upi_id text,
  show_phone_publicly boolean DEFAULT true,
  show_email_publicly boolean DEFAULT false,
  location_public boolean DEFAULT false,
  payment_timing text DEFAULT 'AT_APPOINTMENT'::text NOT NULL,
  boost_reminder_sent boolean DEFAULT false NOT NULL,
  verification_reason text,
  verification_reviewed_at timestamp with time zone,
  verification_reviewed_by text,
  verification_documents text[] DEFAULT '{}'::text[] NOT NULL,
  deposit_percent integer DEFAULT 0 NOT NULL,
  is_open_now boolean DEFAULT true,
  package_key text,
  bookings_enabled boolean,
  upi_qr_url text,
  enabled_features text[],
  features_configured boolean DEFAULT false NOT NULL
);

CREATE TABLE public.push_subscriptions (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  user_id text NOT NULL,
  endpoint text NOT NULL,
  p256dh text NOT NULL,
  auth text NOT NULL,
  created_at timestamp with time zone DEFAULT now()
);

CREATE TABLE public.qna_upvotes (
  id text DEFAULT ('qu_'::text || replace((gen_random_uuid())::text, '-'::text, ''::text)) NOT NULL,
  qna_id text NOT NULL,
  user_id text NOT NULL,
  created_at timestamp with time zone DEFAULT now()
);

CREATE TABLE public.queue_settings (
  business_id text NOT NULL,
  is_open boolean DEFAULT false NOT NULL,
  avg_service_min integer DEFAULT 8 NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL,
  last_activity_at timestamp with time zone DEFAULT now(),
  line_changed_at timestamp with time zone
);

CREATE TABLE public.queue_tokens (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  business_id text NOT NULL,
  customer_user_id text,
  customer_name text DEFAULT 'Guest'::text NOT NULL,
  party_size text DEFAULT '1 person'::text NOT NULL,
  status text DEFAULT 'WAITING'::text NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  payment_status text DEFAULT 'UNPAID'::text NOT NULL,
  payment_method text,
  payment_amount integer,
  payment_reference text,
  arrived_at timestamp with time zone,
  closed_reason text,
  business_date date NOT NULL,
  day_no integer NOT NULL
);

CREATE TABLE public.ratings (
  id text DEFAULT ('rv_'::text || replace((gen_random_uuid())::text, '-'::text, ''::text)) NOT NULL,
  rater_user_id text,
  ratee_type text NOT NULL,
  ratee_id text NOT NULL,
  rating integer NOT NULL,
  comment text,
  tip integer,
  created_at timestamp with time zone DEFAULT now(),
  is_verified_booking boolean DEFAULT false NOT NULL,
  agreement_id text,
  owner_reply text,
  owner_reply_at timestamp with time zone,
  hidden_at timestamp with time zone,
  hidden_reason text
);

CREATE TABLE public.reports (
  id text DEFAULT ('rp_'::text || replace((gen_random_uuid())::text, '-'::text, ''::text)) NOT NULL,
  target_type text NOT NULL,
  target_id text NOT NULL,
  target_name text NOT NULL,
  reason text NOT NULL,
  details text DEFAULT ''::text,
  reporter_user_id text,
  status text DEFAULT 'OPEN'::text NOT NULL,
  created_at timestamp with time zone DEFAULT now()
);

CREATE TABLE public.request_me_toos (
  request_id text NOT NULL,
  user_id text NOT NULL,
  created_at timestamp with time zone DEFAULT now(),
  quantity integer DEFAULT 1 NOT NULL,
  notes text,
  delivery_address text
);

CREATE TABLE public.requests (
  id text DEFAULT ('r_'::text || replace((gen_random_uuid())::text, '-'::text, ''::text)) NOT NULL,
  requester_user_id text,
  title text NOT NULL,
  description text,
  category_id text,
  category_name text,
  budget_min integer,
  budget_max integer,
  area text,
  lat double precision,
  lng double precision,
  geom geography(Point,4326),
  radius_km numeric(7,1) DEFAULT 5,
  deadline text,
  status request_status DEFAULT 'OPEN'::request_status,
  is_boosted boolean DEFAULT false,
  view_count integer DEFAULT 0,
  photos text[] DEFAULT '{}'::text[],
  me_too_count integer DEFAULT 0,
  is_group_buy boolean DEFAULT false,
  group_buy_target integer,
  is_urgent boolean DEFAULT false,
  is_recurring boolean DEFAULT false,
  is_anonymous boolean DEFAULT false,
  expires_in_hrs integer,
  created_at timestamp with time zone DEFAULT now(),
  expires_at timestamp with time zone,
  sub_category text,
  proposal_count integer DEFAULT 0 NOT NULL,
  bulk_price_per_unit numeric(10,2),
  fulfillment_type text,
  group_agreement_id text,
  hidden_at timestamp with time zone,
  hidden_reason text
);

CREATE TABLE public.saved_searches (
  id text DEFAULT ('ss_'::text || replace((gen_random_uuid())::text, '-'::text, ''::text)) NOT NULL,
  user_id text NOT NULL,
  query text NOT NULL,
  lat double precision,
  lng double precision,
  radius_km numeric DEFAULT 5 NOT NULL,
  created_at timestamp with time zone DEFAULT now()
);

CREATE TABLE public.settlements (
  id text DEFAULT ('stl_'::text || replace((gen_random_uuid())::text, '-'::text, ''::text)) NOT NULL,
  agreement_id text NOT NULL,
  user_id text NOT NULL,
  with_user_id text NOT NULL,
  amount integer DEFAULT 0 NOT NULL,
  mode text DEFAULT 'CASH'::text NOT NULL,
  note text DEFAULT ''::text NOT NULL,
  tip integer DEFAULT 0,
  created_at timestamp with time zone DEFAULT now()
);

CREATE TABLE public.societies (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  name text NOT NULL,
  address text DEFAULT ''::text NOT NULL,
  city text DEFAULT ''::text NOT NULL,
  pincode text DEFAULT ''::text NOT NULL,
  lat double precision,
  lng double precision,
  unit_count integer DEFAULT 0,
  join_code text DEFAULT upper(substr(md5((random())::text), 1, 6)) NOT NULL,
  admin_user_id text,
  verified boolean DEFAULT false,
  created_at timestamp with time zone DEFAULT now()
);

CREATE TABLE public.society_members (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  society_id uuid NOT NULL,
  user_id text NOT NULL,
  unit_number text DEFAULT ''::text NOT NULL,
  role text DEFAULT 'RESIDENT'::text NOT NULL,
  approved boolean DEFAULT false,
  joined_at timestamp with time zone DEFAULT now()
);

CREATE TABLE public.stories (
  id text DEFAULT ('st_'::text || replace((gen_random_uuid())::text, '-'::text, ''::text)) NOT NULL,
  owner_type text NOT NULL,
  owner_id text NOT NULL,
  author_name text NOT NULL,
  author_avatar text DEFAULT ''::text NOT NULL,
  image_url text NOT NULL,
  caption text DEFAULT ''::text NOT NULL,
  cta text DEFAULT 'None'::text NOT NULL,
  expires_at timestamp with time zone NOT NULL,
  created_at timestamp with time zone DEFAULT now(),
  user_id text,
  lat double precision,
  lng double precision,
  geom geography(Point,4326),
  visibility text DEFAULT 'everyone'::text NOT NULL,
  allowed_user_ids text[] DEFAULT '{}'::text[],
  hidden_user_ids text[] DEFAULT '{}'::text[],
  is_highlighted boolean DEFAULT false NOT NULL,
  hidden_at timestamp with time zone,
  hidden_reason text
);

CREATE TABLE public.story_mutes (
  user_id text NOT NULL,
  owner_type text NOT NULL,
  owner_id text NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.story_views (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  story_id text NOT NULL,
  viewer_user_id text NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  reaction text
);

CREATE TABLE public.subscription_logs (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  subscription_id uuid NOT NULL,
  log_date date DEFAULT CURRENT_DATE NOT NULL,
  status text DEFAULT 'PRESENT'::text NOT NULL,
  note text,
  created_at timestamp with time zone DEFAULT now()
);

CREATE TABLE public.subscriptions (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  requester_user_id text NOT NULL,
  provider_user_id text NOT NULL,
  provider_name text DEFAULT ''::text NOT NULL,
  provider_avatar text DEFAULT ''::text NOT NULL,
  title text NOT NULL,
  description text DEFAULT ''::text NOT NULL,
  frequency text DEFAULT 'DAILY'::text NOT NULL,
  price_per_period integer DEFAULT 0 NOT NULL,
  status text DEFAULT 'ACTIVE'::text NOT NULL,
  start_date date DEFAULT CURRENT_DATE NOT NULL,
  next_due date,
  created_at timestamp with time zone DEFAULT now()
);

CREATE TABLE public.support_tickets (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  user_id text,
  category text NOT NULL,
  email text NOT NULL,
  subject text NOT NULL,
  message text NOT NULL,
  status text DEFAULT 'OPEN'::text NOT NULL,
  created_at timestamp with time zone DEFAULT now()
);

CREATE TABLE public.switch_pin_attempts (
  user_id text NOT NULL,
  fail_count integer DEFAULT 0 NOT NULL,
  locked_until timestamp with time zone,
  last_attempt_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.terms_acceptances (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  user_id text NOT NULL,
  version text NOT NULL,
  accepted_at timestamp with time zone DEFAULT now() NOT NULL,
  user_agent text,
  acceptance_method text,
  login_attempt_id uuid
);

CREATE TABLE public.tracking_tokens (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  agreement_id text,
  expires_at timestamp with time zone NOT NULL,
  created_at timestamp with time zone DEFAULT now(),
  appointment_id text
);

CREATE TABLE public.user_blocks (
  blocker_user_id text NOT NULL,
  blocked_user_id text NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.user_list_items (
  id text DEFAULT ('sli_'::text || replace((gen_random_uuid())::text, '-'::text, ''::text)) NOT NULL,
  list_id text NOT NULL,
  target_type text NOT NULL,
  target_id text NOT NULL,
  created_at timestamp with time zone DEFAULT now()
);

CREATE TABLE public.user_lists (
  id text DEFAULT ('sl_'::text || replace((gen_random_uuid())::text, '-'::text, ''::text)) NOT NULL,
  user_id text NOT NULL,
  name text NOT NULL,
  emoji text DEFAULT '🌟'::text NOT NULL,
  shared boolean DEFAULT false,
  created_at timestamp with time zone DEFAULT now()
);

CREATE TABLE public.user_saved_coupons (
  id text DEFAULT ('uco_'::text || replace((gen_random_uuid())::text, '-'::text, ''::text)) NOT NULL,
  user_id text NOT NULL,
  offer_id text NOT NULL,
  created_at timestamp with time zone DEFAULT now()
);

CREATE TABLE public.user_stamps (
  id text DEFAULT ('us_'::text || replace((gen_random_uuid())::text, '-'::text, ''::text)) NOT NULL,
  user_id text NOT NULL,
  card_id text NOT NULL,
  stamps integer DEFAULT 0 NOT NULL,
  updated_at timestamp with time zone DEFAULT now()
);

CREATE TABLE public.users (
  id text NOT NULL,
  name text NOT NULL,
  phone text,
  avatar text,
  roles text[] DEFAULT '{customer}'::text[] NOT NULL,
  area text,
  city text,
  rating_avg numeric(2,1) DEFAULT 0,
  rating_count integer DEFAULT 0,
  language text DEFAULT 'en'::text,
  notification_radius_km numeric(7,1) DEFAULT 5,
  created_at timestamp with time zone DEFAULT now(),
  lat double precision,
  lng double precision,
  society_id uuid,
  unit_number text,
  alias text,
  customer_enabled boolean DEFAULT true NOT NULL,
  customer_deleted_at timestamp with time zone,
  show_posts_publicly boolean DEFAULT true,
  show_asks_publicly boolean DEFAULT true,
  show_badges_publicly boolean DEFAULT true,
  show_phone_publicly boolean DEFAULT true,
  show_city_publicly boolean DEFAULT true,
  show_rating_publicly boolean DEFAULT true,
  admin_login_id text,
  email text,
  show_email_publicly boolean DEFAULT false,
  location_public boolean DEFAULT false,
  onboarding_completed_at timestamp with time zone,
  show_name_publicly boolean DEFAULT false,
  switch_pin_hash text,
  terms_accepted_version text,
  terms_accepted_at timestamp with time zone,
  business_password_hash text,
  provider_password_hash text,
  business_recovery_question_id text,
  business_recovery_question_text text,
  business_recovery_answer_hash text,
  provider_recovery_question_id text,
  provider_recovery_question_text text,
  provider_recovery_answer_hash text,
  notif_new_business boolean DEFAULT true NOT NULL,
  notif_nearby_requests boolean DEFAULT true NOT NULL,
  notif_offers boolean DEFAULT true NOT NULL,
  notif_silent boolean DEFAULT false NOT NULL,
  notif_quiet_hours boolean DEFAULT false NOT NULL,
  timezone text,
  interest_category_ids text[],
  notif_nearby_alerts boolean DEFAULT true NOT NULL,
  notif_digest_push boolean DEFAULT false NOT NULL,
  whatsapp text,
  show_whatsapp_publicly boolean DEFAULT false NOT NULL
);

CREATE TABLE public.vouches (
  id text DEFAULT ('vc_'::text || replace((gen_random_uuid())::text, '-'::text, ''::text)) NOT NULL,
  from_user_id text NOT NULL,
  provider_id text NOT NULL,
  created_at timestamp with time zone DEFAULT now()
);


-- ════════════════════════════════════════════════════════════
-- Constraints (413)
-- ════════════════════════════════════════════════════════════

ALTER TABLE ONLY account_appeals ADD CONSTRAINT account_appeals_entity_type_check CHECK ((entity_type = ANY (ARRAY['BUSINESS'::text, 'PROVIDER'::text])));

ALTER TABLE ONLY account_appeals ADD CONSTRAINT account_appeals_status_check CHECK ((status = ANY (ARRAY['PENDING'::text, 'APPROVED'::text, 'REJECTED'::text])));

ALTER TABLE ONLY account_appeals ADD CONSTRAINT account_appeals_owner_user_id_fkey FOREIGN KEY (owner_user_id) REFERENCES users(id);

ALTER TABLE ONLY account_appeals ADD CONSTRAINT account_appeals_pkey PRIMARY KEY (id);

ALTER TABLE ONLY account_suspensions ADD CONSTRAINT account_suspensions_reason_check CHECK (((char_length(btrim(reason)) >= 5) AND (char_length(btrim(reason)) <= 500)));

ALTER TABLE ONLY account_suspensions ADD CONSTRAINT account_suspensions_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE;

ALTER TABLE ONLY account_suspensions ADD CONSTRAINT account_suspensions_pkey PRIMARY KEY (user_id);

ALTER TABLE ONLY admin_actions ADD CONSTRAINT admin_actions_pkey PRIMARY KEY (id);

ALTER TABLE ONLY admin_login_resolve_attempts ADD CONSTRAINT admin_login_resolve_attempts_pkey PRIMARY KEY (login_id);

ALTER TABLE ONLY agreements ADD CONSTRAINT agreements_request_id_fkey FOREIGN KEY (request_id) REFERENCES requests(id) ON DELETE SET NULL;

ALTER TABLE ONLY agreements ADD CONSTRAINT agreements_requester_user_id_fkey FOREIGN KEY (requester_user_id) REFERENCES users(id);

ALTER TABLE ONLY agreements ADD CONSTRAINT agreements_responder_user_id_fkey FOREIGN KEY (responder_user_id) REFERENCES users(id);

ALTER TABLE ONLY agreements ADD CONSTRAINT agreements_tracking_token_fkey FOREIGN KEY (tracking_token) REFERENCES tracking_tokens(id);

ALTER TABLE ONLY agreements ADD CONSTRAINT agreements_pkey PRIMARY KEY (id);

ALTER TABLE ONLY appointment_deliveries ADD CONSTRAINT appointment_deliveries_cancel_reason_check CHECK (((cancel_reason IS NULL) OR (cancel_reason = ANY (ARRAY['CUSTOMER_UNAVAILABLE'::text, 'ADDRESS_PROBLEM'::text, 'CUSTOMER_REFUSED'::text, 'UNSAFE'::text, 'AGENT_EMERGENCY'::text, 'OTHER'::text, 'ORDER_CANCELLED'::text]))));

ALTER TABLE ONLY appointment_deliveries ADD CONSTRAINT appointment_deliveries_cancelled_by_check CHECK (((cancelled_by IS NULL) OR (cancelled_by = ANY (ARRAY['AGENT'::text, 'BUSINESS'::text, 'SYSTEM'::text]))));

ALTER TABLE ONLY appointment_deliveries ADD CONSTRAINT appointment_deliveries_live_status_check CHECK (((live_status IS NULL) OR (live_status = ANY (ARRAY['LEAVING'::text, 'ON_THE_WAY'::text, 'ARRIVED'::text, 'DONE'::text]))));

ALTER TABLE ONLY appointment_deliveries ADD CONSTRAINT appointment_deliveries_status_check CHECK ((status = ANY (ARRAY['ASSIGNED'::text, 'EN_ROUTE'::text, 'ARRIVED'::text, 'DELIVERED'::text, 'CANCELLED'::text])));

ALTER TABLE ONLY appointment_deliveries ADD CONSTRAINT appointment_deliveries_agent_user_id_fkey FOREIGN KEY (agent_user_id) REFERENCES users(id) ON DELETE SET NULL;

ALTER TABLE ONLY appointment_deliveries ADD CONSTRAINT appointment_deliveries_appointment_id_fkey FOREIGN KEY (appointment_id) REFERENCES appointments(id) ON DELETE CASCADE;

ALTER TABLE ONLY appointment_deliveries ADD CONSTRAINT appointment_deliveries_batch_id_fkey FOREIGN KEY (batch_id) REFERENCES delivery_batches(id) ON DELETE SET NULL;

ALTER TABLE ONLY appointment_deliveries ADD CONSTRAINT appointment_deliveries_business_id_fkey FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE;

ALTER TABLE ONLY appointment_deliveries ADD CONSTRAINT appointment_deliveries_pkey PRIMARY KEY (id);

ALTER TABLE ONLY appointment_items ADD CONSTRAINT appointment_items_quantity_check CHECK ((quantity > 0));

ALTER TABLE ONLY appointment_items ADD CONSTRAINT appointment_items_appointment_id_fkey FOREIGN KEY (appointment_id) REFERENCES appointments(id) ON DELETE CASCADE;

ALTER TABLE ONLY appointment_items ADD CONSTRAINT appointment_items_pkey PRIMARY KEY (id);

ALTER TABLE ONLY appointment_payment_quotes ADD CONSTRAINT appointment_payment_quotes_amount_check CHECK ((amount > (0)::numeric));

ALTER TABLE ONLY appointment_payment_quotes ADD CONSTRAINT appointment_payment_quotes_appointment_id_fkey FOREIGN KEY (appointment_id) REFERENCES appointments(id) ON DELETE CASCADE;

ALTER TABLE ONLY appointment_payment_quotes ADD CONSTRAINT appointment_payment_quotes_pkey PRIMARY KEY (appointment_id);

ALTER TABLE ONLY appointments ADD CONSTRAINT appointments_cancelled_by_check CHECK ((cancelled_by = ANY (ARRAY['CUSTOMER'::text, 'OWNER'::text, 'SYSTEM'::text])));

ALTER TABLE ONLY appointments ADD CONSTRAINT appointments_fulfillment_type_check CHECK ((fulfillment_type = ANY (ARRAY['IN_STORE'::text, 'DELIVERY'::text])));

ALTER TABLE ONLY appointments ADD CONSTRAINT appointments_party_size_positive CHECK ((party_size >= 1));

ALTER TABLE ONLY appointments ADD CONSTRAINT appointments_status_check CHECK ((status = ANY (ARRAY['PENDING'::text, 'ACCEPTED'::text, 'REJECTED'::text, 'COMPLETED'::text, 'CANCELLED'::text, 'NO_SHOW'::text])));

ALTER TABLE ONLY appointments ADD CONSTRAINT appointments_target_package_key_check CHECK (((target_package_key IS NULL) OR (target_package_key = ANY (ARRAY['clinic'::text, 'diagnostics'::text, 'vet'::text, 'pharmacy'::text, 'dining'::text, 'takeaway'::text, 'salon'::text, 'shop'::text, 'homeservice'::text, 'learning'::text, 'fitness'::text, 'professional'::text, 'events'::text, 'generic'::text]))));

ALTER TABLE ONLY appointments ADD CONSTRAINT appointments_target_type_check CHECK ((target_type = ANY (ARRAY['BUSINESS'::text, 'PROVIDER'::text])));

ALTER TABLE ONLY appointments ADD CONSTRAINT appointments_customer_user_id_fkey FOREIGN KEY (customer_user_id) REFERENCES users(id);

ALTER TABLE ONLY appointments ADD CONSTRAINT appointments_rescheduled_from_fkey FOREIGN KEY (rescheduled_from) REFERENCES appointments(id);

ALTER TABLE ONLY appointments ADD CONSTRAINT appointments_target_owner_user_id_fkey FOREIGN KEY (target_owner_user_id) REFERENCES users(id);

ALTER TABLE ONLY appointments ADD CONSTRAINT appointments_pkey PRIMARY KEY (id);

ALTER TABLE ONLY auth_bridge_attempts ADD CONSTRAINT auth_bridge_attempts_bucket_check CHECK ((bucket = ANY (ARRAY['ip'::text, 'phone'::text, 'support'::text])));

ALTER TABLE ONLY auth_bridge_attempts ADD CONSTRAINT auth_bridge_attempts_pkey PRIMARY KEY (id);

ALTER TABLE ONLY blocked_slots ADD CONSTRAINT blocked_slots_date_or_weekday CHECK ((((recurring = false) AND (date IS NOT NULL) AND (weekday IS NULL)) OR ((recurring = true) AND (weekday IS NOT NULL) AND (date IS NULL))));

ALTER TABLE ONLY blocked_slots ADD CONSTRAINT blocked_slots_target_type_check CHECK ((target_type = ANY (ARRAY['BUSINESS'::text, 'PROVIDER'::text])));

ALTER TABLE ONLY blocked_slots ADD CONSTRAINT blocked_slots_weekday_check CHECK (((weekday >= 0) AND (weekday <= 6)));

ALTER TABLE ONLY blocked_slots ADD CONSTRAINT blocked_slots_target_owner_user_id_fkey FOREIGN KEY (target_owner_user_id) REFERENCES users(id);

ALTER TABLE ONLY blocked_slots ADD CONSTRAINT blocked_slots_pkey PRIMARY KEY (id);

ALTER TABLE ONLY bookmarks ADD CONSTRAINT bookmarks_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE;

ALTER TABLE ONLY bookmarks ADD CONSTRAINT bookmarks_pkey PRIMARY KEY (id);

ALTER TABLE ONLY bookmarks ADD CONSTRAINT bookmarks_user_id_target_type_target_id_key UNIQUE (user_id, target_type, target_id);

ALTER TABLE ONLY boosts ADD CONSTRAINT boosts_pkey PRIMARY KEY (id);

ALTER TABLE ONLY bug_reports ADD CONSTRAINT bug_reports_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id);

ALTER TABLE ONLY bug_reports ADD CONSTRAINT bug_reports_pkey PRIMARY KEY (id);

ALTER TABLE ONLY bulk_deal_pledges ADD CONSTRAINT bulk_deal_pledges_deposit_method_check CHECK ((deposit_method = ANY (ARRAY['UPI'::text, 'CASH'::text])));

ALTER TABLE ONLY bulk_deal_pledges ADD CONSTRAINT bulk_deal_pledges_deposit_status_check CHECK ((deposit_status = ANY (ARRAY['UNPAID'::text, 'PENDING_CONFIRM'::text, 'PAID'::text, 'REJECTED'::text])));

ALTER TABLE ONLY bulk_deal_pledges ADD CONSTRAINT bulk_deal_pledges_quantity_check CHECK ((quantity > 0));

ALTER TABLE ONLY bulk_deal_pledges ADD CONSTRAINT bulk_deal_pledges_deal_id_fkey FOREIGN KEY (deal_id) REFERENCES bulk_deals(id) ON DELETE CASCADE;

ALTER TABLE ONLY bulk_deal_pledges ADD CONSTRAINT bulk_deal_pledges_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE;

ALTER TABLE ONLY bulk_deal_pledges ADD CONSTRAINT bulk_deal_pledges_pkey PRIMARY KEY (id);

ALTER TABLE ONLY bulk_deal_pledges ADD CONSTRAINT bulk_deal_pledges_deal_id_user_id_key UNIQUE (deal_id, user_id);

ALTER TABLE ONLY bulk_deal_tokens ADD CONSTRAINT bulk_deal_tokens_quantity_check CHECK ((quantity > 0));

ALTER TABLE ONLY bulk_deal_tokens ADD CONSTRAINT bulk_deal_tokens_status_check CHECK ((status = ANY (ARRAY['ISSUED'::text, 'REDEEMED'::text, 'EXPIRED'::text])));

ALTER TABLE ONLY bulk_deal_tokens ADD CONSTRAINT bulk_deal_tokens_business_id_fkey FOREIGN KEY (business_id) REFERENCES businesses(id);

ALTER TABLE ONLY bulk_deal_tokens ADD CONSTRAINT bulk_deal_tokens_deal_id_fkey FOREIGN KEY (deal_id) REFERENCES bulk_deals(id) ON DELETE CASCADE;

ALTER TABLE ONLY bulk_deal_tokens ADD CONSTRAINT bulk_deal_tokens_holder_user_id_fkey FOREIGN KEY (holder_user_id) REFERENCES users(id);

ALTER TABLE ONLY bulk_deal_tokens ADD CONSTRAINT bulk_deal_tokens_issuer_user_id_fkey FOREIGN KEY (issuer_user_id) REFERENCES users(id);

ALTER TABLE ONLY bulk_deal_tokens ADD CONSTRAINT bulk_deal_tokens_pkey PRIMARY KEY (id);

ALTER TABLE ONLY bulk_deal_tokens ADD CONSTRAINT bulk_deal_tokens_token_code_key UNIQUE (token_code);

ALTER TABLE ONLY bulk_deals ADD CONSTRAINT bulk_deals_available_quota_check CHECK (((available_quota IS NULL) OR (available_quota >= 0)));

ALTER TABLE ONLY bulk_deals ADD CONSTRAINT bulk_deals_close_outcome_valid CHECK (((close_outcome IS NULL) OR (close_outcome = ANY (ARRAY['FULFILLED'::text, 'REFUNDED'::text]))));

ALTER TABLE ONLY bulk_deals ADD CONSTRAINT bulk_deals_deposit_amount_sane CHECK (((deposit_amount IS NULL) OR ((deposit_amount > (0)::numeric) AND (deposit_amount <= regular_price))));

ALTER TABLE ONLY bulk_deals ADD CONSTRAINT bulk_deals_fulfillment_type_check CHECK (((fulfillment_type IS NULL) OR (fulfillment_type = ANY (ARRAY['ON_SITE_CAMP'::text, 'CLINIC_VISIT'::text, 'STORE_PICKUP'::text, 'CENTRAL_DROP'::text, 'DOORSTEP'::text]))));

ALTER TABLE ONLY bulk_deals ADD CONSTRAINT bulk_deals_hidden_reason_check CHECK (((hidden_reason IS NULL) OR (hidden_reason = ANY (ARRAY['REPORTS'::text, 'AUTO_CHECK'::text, 'REMOVED'::text]))));

ALTER TABLE ONLY bulk_deals ADD CONSTRAINT bulk_deals_moq_check CHECK ((moq >= 1));

ALTER TABLE ONLY bulk_deals ADD CONSTRAINT bulk_deals_regular_price_check CHECK ((regular_price > (0)::numeric));

ALTER TABLE ONLY bulk_deals ADD CONSTRAINT bulk_deals_business_id_fkey FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE;

ALTER TABLE ONLY bulk_deals ADD CONSTRAINT bulk_deals_owner_user_id_fkey FOREIGN KEY (owner_user_id) REFERENCES users(id);

ALTER TABLE ONLY bulk_deals ADD CONSTRAINT bulk_deals_pkey PRIMARY KEY (id);

ALTER TABLE ONLY business_access_sessions ADD CONSTRAINT bas_open_shared_login_has_terminal CHECK (((source <> 'SHARED_LOGIN'::text) OR (status <> ALL (ARRAY['PENDING'::text, 'ACTIVE'::text])) OR (terminal_auth_session_id IS NOT NULL)));

ALTER TABLE ONLY business_access_sessions ADD CONSTRAINT business_access_sessions_access_level_check CHECK ((access_level = ANY (ARRAY['FULL'::text, 'SCOPED'::text])));

ALTER TABLE ONLY business_access_sessions ADD CONSTRAINT business_access_sessions_source_check CHECK ((source = ANY (ARRAY['GRANT'::text, 'SHARED_LOGIN'::text])));

ALTER TABLE ONLY business_access_sessions ADD CONSTRAINT business_access_sessions_status_check CHECK ((status = ANY (ARRAY['PENDING'::text, 'ACTIVE'::text, 'EXPIRED'::text, 'REVOKED'::text, 'DENIED'::text])));

ALTER TABLE ONLY business_access_sessions ADD CONSTRAINT business_access_sessions_business_id_fkey FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE;

ALTER TABLE ONLY business_access_sessions ADD CONSTRAINT business_access_sessions_grantee_user_id_fkey FOREIGN KEY (grantee_user_id) REFERENCES users(id) ON DELETE CASCADE;

ALTER TABLE ONLY business_access_sessions ADD CONSTRAINT business_access_sessions_pkey PRIMARY KEY (id);

ALTER TABLE ONLY business_login_attempts ADD CONSTRAINT business_login_attempts_attempted_by_fkey FOREIGN KEY (attempted_by) REFERENCES users(id);

ALTER TABLE ONLY business_login_attempts ADD CONSTRAINT business_login_attempts_pkey PRIMARY KEY (login_id, attempted_by);

ALTER TABLE ONLY business_login_credentials ADD CONSTRAINT business_login_credentials_access_level_check CHECK ((access_level = ANY (ARRAY['FULL'::text, 'SCOPED'::text])));

ALTER TABLE ONLY business_login_credentials ADD CONSTRAINT business_login_credentials_business_id_fkey FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE;

ALTER TABLE ONLY business_login_credentials ADD CONSTRAINT business_login_credentials_pkey PRIMARY KEY (business_id);

ALTER TABLE ONLY business_packages ADD CONSTRAINT business_packages_business_id_fkey FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE;

ALTER TABLE ONLY business_packages ADD CONSTRAINT business_packages_pkey PRIMARY KEY (id);

ALTER TABLE ONLY business_portfolio_items ADD CONSTRAINT business_portfolio_items_business_id_fkey FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE;

ALTER TABLE ONLY business_portfolio_items ADD CONSTRAINT business_portfolio_items_pkey PRIMARY KEY (id);

ALTER TABLE ONLY business_qna ADD CONSTRAINT business_qna_asker_user_id_fkey FOREIGN KEY (asker_user_id) REFERENCES users(id);

ALTER TABLE ONLY business_qna ADD CONSTRAINT business_qna_business_id_fkey FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE;

ALTER TABLE ONLY business_qna ADD CONSTRAINT business_qna_pkey PRIMARY KEY (id);

ALTER TABLE ONLY business_team_members ADD CONSTRAINT business_team_members_role_check CHECK ((role = ANY (ARRAY['OWNER'::text, 'MANAGER'::text, 'STAFF'::text])));

ALTER TABLE ONLY business_team_members ADD CONSTRAINT business_team_members_business_id_fkey FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE;

ALTER TABLE ONLY business_team_members ADD CONSTRAINT business_team_members_pkey PRIMARY KEY (id);

ALTER TABLE ONLY business_view_logs ADD CONSTRAINT business_view_logs_business_id_fkey FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE;

ALTER TABLE ONLY business_view_logs ADD CONSTRAINT business_view_logs_pkey PRIMARY KEY (id);

ALTER TABLE ONLY businesses ADD CONSTRAINT businesses_capacity_positive CHECK (((default_slot_capacity >= 1) AND ((max_concurrent_bookings IS NULL) OR (max_concurrent_bookings >= 1))));

ALTER TABLE ONLY businesses ADD CONSTRAINT businesses_delivery_terms_check CHECK ((((delivery_radius_km IS NULL) OR ((delivery_radius_km > (0)::numeric) AND (delivery_radius_km <= (100)::numeric))) AND ((delivery_fee >= 0) AND (delivery_fee <= 5000)) AND ((free_delivery_above IS NULL) OR (free_delivery_above >= 0)) AND ((min_order_amount >= 0) AND (min_order_amount <= 100000)) AND ((delivery_prep_min >= 0) AND (delivery_prep_min <= 240))));

ALTER TABLE ONLY businesses ADD CONSTRAINT businesses_deposit_percent_check CHECK (((deposit_percent >= 0) AND (deposit_percent <= 100)));

ALTER TABLE ONLY businesses ADD CONSTRAINT businesses_location_review_status_check CHECK ((location_review_status = ANY (ARRAY['NONE'::text, 'PENDING'::text])));

ALTER TABLE ONLY businesses ADD CONSTRAINT businesses_package_key_check CHECK (((package_key IS NULL) OR (package_key = ANY (ARRAY['clinic'::text, 'diagnostics'::text, 'vet'::text, 'pharmacy'::text, 'dining'::text, 'takeaway'::text, 'salon'::text, 'shop'::text, 'homeservice'::text, 'learning'::text, 'fitness'::text, 'professional'::text, 'events'::text, 'stay'::text, 'generic'::text]))));

ALTER TABLE ONLY businesses ADD CONSTRAINT businesses_stay_profile_object_check CHECK (((stay_profile IS NULL) OR (jsonb_typeof(stay_profile) = 'object'::text)));

ALTER TABLE ONLY businesses ADD CONSTRAINT businesses_verification_status_check CHECK ((verification_status = ANY (ARRAY['NONE'::text, 'UNDER_REVIEW'::text, 'APPROVED'::text, 'REJECTED'::text])));

ALTER TABLE ONLY businesses ADD CONSTRAINT businesses_category_id_fkey FOREIGN KEY (category_id) REFERENCES categories(id);

ALTER TABLE ONLY businesses ADD CONSTRAINT businesses_owner_user_id_fkey FOREIGN KEY (owner_user_id) REFERENCES users(id);

ALTER TABLE ONLY businesses ADD CONSTRAINT businesses_pkey PRIMARY KEY (id);

ALTER TABLE ONLY businesses ADD CONSTRAINT businesses_slug_key UNIQUE (slug);

ALTER TABLE ONLY catalog_items ADD CONSTRAINT catalog_items_inventory_type_check CHECK ((inventory_type = ANY (ARRAY['INFINITE'::text, 'FINITE'::text])));

ALTER TABLE ONLY catalog_items ADD CONSTRAINT catalog_items_max_party_positive CHECK ((max_party_size >= 1));

ALTER TABLE ONLY catalog_items ADD CONSTRAINT catalog_items_slot_capacity_positive CHECK (((slot_capacity IS NULL) OR (slot_capacity >= 1)));

ALTER TABLE ONLY catalog_items ADD CONSTRAINT catalog_items_business_id_fkey FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE;

ALTER TABLE ONLY catalog_items ADD CONSTRAINT catalog_items_provider_id_fkey FOREIGN KEY (provider_id) REFERENCES providers(id) ON DELETE CASCADE;

ALTER TABLE ONLY catalog_items ADD CONSTRAINT catalog_items_pkey PRIMARY KEY (id);

ALTER TABLE ONLY categories ADD CONSTRAINT categories_package_key_check CHECK (((package_key IS NULL) OR (package_key = ANY (ARRAY['clinic'::text, 'diagnostics'::text, 'vet'::text, 'pharmacy'::text, 'dining'::text, 'takeaway'::text, 'salon'::text, 'shop'::text, 'homeservice'::text, 'learning'::text, 'fitness'::text, 'professional'::text, 'events'::text, 'stay'::text, 'generic'::text]))));

ALTER TABLE ONLY categories ADD CONSTRAINT categories_parent_id_fkey FOREIGN KEY (parent_id) REFERENCES categories(id);

ALTER TABLE ONLY categories ADD CONSTRAINT categories_pkey PRIMARY KEY (id);

ALTER TABLE ONLY client_errors ADD CONSTRAINT client_errors_pkey PRIMARY KEY (id);

ALTER TABLE ONLY comment_reactions ADD CONSTRAINT comment_reactions_emoji_check CHECK ((emoji = ANY (ARRAY['👍'::text, '❤️'::text, '😂'::text, '😮'::text, '🙏'::text, '💡'::text])));

ALTER TABLE ONLY comment_reactions ADD CONSTRAINT comment_reactions_comment_id_fkey FOREIGN KEY (comment_id) REFERENCES post_comments(id) ON DELETE CASCADE;

ALTER TABLE ONLY comment_reactions ADD CONSTRAINT comment_reactions_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE;

ALTER TABLE ONLY comment_reactions ADD CONSTRAINT comment_reactions_pkey PRIMARY KEY (comment_id, user_id);

ALTER TABLE ONLY community_posts ADD CONSTRAINT community_posts_author_type_check CHECK ((author_type = ANY (ARRAY['user'::text, 'business'::text, 'provider'::text])));

ALTER TABLE ONLY community_posts ADD CONSTRAINT community_posts_comment_policy_check CHECK ((comment_policy = ANY (ARRAY['EVERYONE'::text, 'NEIGHBORS'::text, 'MUTUALS'::text, 'OFF'::text])));

ALTER TABLE ONLY community_posts ADD CONSTRAINT community_posts_hidden_reason_check CHECK (((hidden_reason IS NULL) OR (hidden_reason = ANY (ARRAY['REPORTS'::text, 'AUTO_CHECK'::text, 'REMOVED'::text]))));

ALTER TABLE ONLY community_posts ADD CONSTRAINT community_posts_media_len_check CHECK ((COALESCE(array_length(media, 1), 0) <= 4)) NOT VALID;

ALTER TABLE ONLY community_posts ADD CONSTRAINT community_posts_severity_check CHECK (((severity IS NULL) OR (severity = ANY (ARRAY['INFO'::text, 'WARNING'::text, 'URGENT'::text])))) NOT VALID;

ALTER TABLE ONLY community_posts ADD CONSTRAINT community_posts_author_user_id_fkey FOREIGN KEY (author_user_id) REFERENCES users(id);

ALTER TABLE ONLY community_posts ADD CONSTRAINT community_posts_pkey PRIMARY KEY (id);

ALTER TABLE ONLY conversations ADD CONSTRAINT conversations_participant_a_fkey FOREIGN KEY (participant_a) REFERENCES users(id);

ALTER TABLE ONLY conversations ADD CONSTRAINT conversations_participant_b_fkey FOREIGN KEY (participant_b) REFERENCES users(id);

ALTER TABLE ONLY conversations ADD CONSTRAINT conversations_pkey PRIMARY KEY (id);

ALTER TABLE ONLY custom_payments ADD CONSTRAINT custom_payments_amount_check CHECK ((amount > (0)::numeric));

ALTER TABLE ONLY custom_payments ADD CONSTRAINT custom_payments_method_check CHECK ((method = ANY (ARRAY['UPI'::text, 'CASH'::text])));

ALTER TABLE ONLY custom_payments ADD CONSTRAINT custom_payments_status_check CHECK ((status = ANY (ARRAY['PENDING_CONFIRM'::text, 'PAID'::text, 'REJECTED'::text])));

ALTER TABLE ONLY custom_payments ADD CONSTRAINT custom_payments_target_type_check CHECK ((target_type = ANY (ARRAY['BUSINESS'::text, 'PROVIDER'::text])));

ALTER TABLE ONLY custom_payments ADD CONSTRAINT custom_payments_payer_user_id_fkey FOREIGN KEY (payer_user_id) REFERENCES users(id);

ALTER TABLE ONLY custom_payments ADD CONSTRAINT custom_payments_target_owner_user_id_fkey FOREIGN KEY (target_owner_user_id) REFERENCES users(id);

ALTER TABLE ONLY custom_payments ADD CONSTRAINT custom_payments_pkey PRIMARY KEY (id);

ALTER TABLE ONLY customer_onboarding_state ADD CONSTRAINT customer_onboarding_state_step_check CHECK (((step >= 0) AND (step <= 4)));

ALTER TABLE ONLY customer_onboarding_state ADD CONSTRAINT customer_onboarding_state_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE;

ALTER TABLE ONLY customer_onboarding_state ADD CONSTRAINT customer_onboarding_state_pkey PRIMARY KEY (user_id);

ALTER TABLE ONLY daily_customer_numbers ADD CONSTRAINT daily_customer_numbers_day_no_check CHECK ((day_no > 0));

ALTER TABLE ONLY daily_customer_numbers ADD CONSTRAINT daily_customer_numbers_pkey PRIMARY KEY (target_id, business_date, day_no);

ALTER TABLE ONLY delivery_agent_duty ADD CONSTRAINT delivery_agent_duty_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE;

ALTER TABLE ONLY delivery_agent_duty ADD CONSTRAINT delivery_agent_duty_pkey PRIMARY KEY (user_id);

ALTER TABLE ONLY delivery_batches ADD CONSTRAINT delivery_batches_status_check CHECK ((status = ANY (ARRAY['PENDING_ACCEPTANCE'::text, 'ACCEPTED'::text, 'DECLINED'::text, 'IN_PROGRESS'::text, 'COMPLETED'::text, 'CANCELLED'::text])));

ALTER TABLE ONLY delivery_batches ADD CONSTRAINT delivery_batches_agent_user_id_fkey FOREIGN KEY (agent_user_id) REFERENCES users(id) ON DELETE CASCADE;

ALTER TABLE ONLY delivery_batches ADD CONSTRAINT delivery_batches_business_id_fkey FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE;

ALTER TABLE ONLY delivery_batches ADD CONSTRAINT delivery_batches_pkey PRIMARY KEY (id);

ALTER TABLE ONLY delivery_location_history ADD CONSTRAINT delivery_location_history_delivery_id_fkey FOREIGN KEY (delivery_id) REFERENCES appointment_deliveries(id) ON DELETE CASCADE;

ALTER TABLE ONLY delivery_location_history ADD CONSTRAINT delivery_location_history_pkey PRIMARY KEY (id);

ALTER TABLE ONLY emergency_contacts ADD CONSTRAINT emergency_contacts_contact_user_id_fkey FOREIGN KEY (contact_user_id) REFERENCES users(id) ON DELETE CASCADE;

ALTER TABLE ONLY emergency_contacts ADD CONSTRAINT emergency_contacts_owner_user_id_fkey FOREIGN KEY (owner_user_id) REFERENCES users(id) ON DELETE CASCADE;

ALTER TABLE ONLY emergency_contacts ADD CONSTRAINT emergency_contacts_pkey PRIMARY KEY (id);

ALTER TABLE ONLY emergency_contacts ADD CONSTRAINT emergency_contacts_owner_user_id_contact_user_id_key UNIQUE (owner_user_id, contact_user_id);

ALTER TABLE ONLY endorsements ADD CONSTRAINT endorsements_from_user_id_fkey FOREIGN KEY (from_user_id) REFERENCES users(id) ON DELETE CASCADE;

ALTER TABLE ONLY endorsements ADD CONSTRAINT endorsements_provider_id_fkey FOREIGN KEY (provider_id) REFERENCES providers(id) ON DELETE CASCADE;

ALTER TABLE ONLY endorsements ADD CONSTRAINT endorsements_pkey PRIMARY KEY (id);

ALTER TABLE ONLY endorsements ADD CONSTRAINT endorsements_from_user_id_provider_id_skill_key UNIQUE (from_user_id, provider_id, skill);

ALTER TABLE ONLY entity_password_attempts ADD CONSTRAINT entity_password_attempts_kind_check CHECK ((kind = ANY (ARRAY['business'::text, 'provider'::text])));

ALTER TABLE ONLY entity_password_attempts ADD CONSTRAINT entity_password_attempts_owner_user_id_fkey FOREIGN KEY (owner_user_id) REFERENCES users(id) ON DELETE CASCADE;

ALTER TABLE ONLY entity_password_attempts ADD CONSTRAINT entity_password_attempts_pkey PRIMARY KEY (owner_user_id, kind, attempted_by);

ALTER TABLE ONLY entity_recovery_attempts ADD CONSTRAINT entity_recovery_attempts_kind_check CHECK ((kind = ANY (ARRAY['business'::text, 'provider'::text])));

ALTER TABLE ONLY entity_recovery_attempts ADD CONSTRAINT entity_recovery_attempts_owner_user_id_fkey FOREIGN KEY (owner_user_id) REFERENCES users(id) ON DELETE CASCADE;

ALTER TABLE ONLY entity_recovery_attempts ADD CONSTRAINT entity_recovery_attempts_pkey PRIMARY KEY (owner_user_id, kind);

ALTER TABLE ONLY events ADD CONSTRAINT events_actor_known CHECK (((actor_role IS NULL) OR (actor_role = ANY (ARRAY['customer'::text, 'seller'::text, 'staff'::text, 'system'::text]))));

ALTER TABLE ONLY events ADD CONSTRAINT events_name_known CHECK ((name = ANY (ARRAY['otp_sent'::text, 'otp_verified'::text, 'otp_failed'::text, 'signup_completed'::text, 'request_viewed'::text, 'search_performed'::text, 'seller_viewed'::text, 'seller_contacted'::text, 'notification_opened'::text, 'share_link_opened'::text, 'delivery_declined'::text, 'seller_created'::text, 'seller_verified'::text, 'request_created'::text, 'proposal_created'::text, 'proposal_accepted'::text, 'agreement_cancelled'::text, 'booking_created'::text, 'booking_cancelled'::text, 'deal_completed'::text, 'dispute_opened'::text, 'review_left'::text, 'delivery_status_changed'::text, 'delivery_cash_collected'::text, 'delivery_cash_settled'::text, 'team_member_added'::text, 'conversation_started'::text, 'community_post_created'::text, 'delivery_packed'::text, 'delivery_assigned'::text, 'delivery_picked_up'::text, 'delivery_started'::text, 'delivery_arrived'::text, 'delivery_delivered'::text, 'delivery_failed'::text])));

ALTER TABLE ONLY events ADD CONSTRAINT events_platform_known CHECK (((platform IS NULL) OR (platform = ANY (ARRAY['web'::text, 'android'::text, 'ios'::text, 'server'::text]))));

ALTER TABLE ONLY events ADD CONSTRAINT events_props_small CHECK ((pg_column_size(props) <= 2048));

ALTER TABLE ONLY events ADD CONSTRAINT events_seller_known CHECK (((seller_type IS NULL) OR (seller_type = ANY (ARRAY['business'::text, 'provider'::text]))));

ALTER TABLE ONLY events ADD CONSTRAINT events_seller_pair CHECK (((seller_type IS NULL) = (seller_id IS NULL)));

ALTER TABLE ONLY events ADD CONSTRAINT events_source_known CHECK ((source = ANY (ARRAY['client'::text, 'db'::text])));

ALTER TABLE ONLY events ADD CONSTRAINT events_pkey PRIMARY KEY (id);

ALTER TABLE ONLY fcm_tokens ADD CONSTRAINT fcm_tokens_platform_check CHECK ((platform = ANY (ARRAY['android'::text, 'ios'::text])));

ALTER TABLE ONLY fcm_tokens ADD CONSTRAINT fcm_tokens_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE;

ALTER TABLE ONLY fcm_tokens ADD CONSTRAINT fcm_tokens_pkey PRIMARY KEY (user_id, token);

ALTER TABLE ONLY follow_requests ADD CONSTRAINT follow_requests_check CHECK ((requester_user_id <> target_user_id));

ALTER TABLE ONLY follow_requests ADD CONSTRAINT follow_requests_requester_user_id_fkey FOREIGN KEY (requester_user_id) REFERENCES users(id) ON DELETE CASCADE;

ALTER TABLE ONLY follow_requests ADD CONSTRAINT follow_requests_target_user_id_fkey FOREIGN KEY (target_user_id) REFERENCES users(id) ON DELETE CASCADE;

ALTER TABLE ONLY follow_requests ADD CONSTRAINT follow_requests_pkey PRIMARY KEY (requester_user_id, target_user_id);

ALTER TABLE ONLY follows ADD CONSTRAINT follows_follower_user_id_fkey FOREIGN KEY (follower_user_id) REFERENCES users(id) ON DELETE CASCADE;

ALTER TABLE ONLY follows ADD CONSTRAINT follows_pkey PRIMARY KEY (id);

ALTER TABLE ONLY follows ADD CONSTRAINT follows_follower_user_id_target_type_target_id_key UNIQUE (follower_user_id, target_type, target_id);

ALTER TABLE ONLY gate_passes ADD CONSTRAINT gate_passes_status_check CHECK ((status = ANY (ARRAY['ACTIVE'::text, 'USED'::text, 'EXPIRED'::text, 'REVOKED'::text])));

ALTER TABLE ONLY gate_passes ADD CONSTRAINT gate_passes_issued_by_user_id_fkey FOREIGN KEY (issued_by_user_id) REFERENCES users(id);

ALTER TABLE ONLY gate_passes ADD CONSTRAINT gate_passes_provider_user_id_fkey FOREIGN KEY (provider_user_id) REFERENCES users(id);

ALTER TABLE ONLY gate_passes ADD CONSTRAINT gate_passes_society_id_fkey FOREIGN KEY (society_id) REFERENCES societies(id) ON DELETE CASCADE;

ALTER TABLE ONLY gate_passes ADD CONSTRAINT gate_passes_pkey PRIMARY KEY (id);

ALTER TABLE ONLY group_buy_tokens ADD CONSTRAINT group_buy_tokens_quantity_check CHECK ((quantity > 0));

ALTER TABLE ONLY group_buy_tokens ADD CONSTRAINT group_buy_tokens_status_check CHECK ((status = ANY (ARRAY['ISSUED'::text, 'REDEEMED'::text, 'EXPIRED'::text])));

ALTER TABLE ONLY group_buy_tokens ADD CONSTRAINT group_buy_tokens_holder_user_id_fkey FOREIGN KEY (holder_user_id) REFERENCES users(id);

ALTER TABLE ONLY group_buy_tokens ADD CONSTRAINT group_buy_tokens_issuer_user_id_fkey FOREIGN KEY (issuer_user_id) REFERENCES users(id);

ALTER TABLE ONLY group_buy_tokens ADD CONSTRAINT group_buy_tokens_pkey PRIMARY KEY (id);

ALTER TABLE ONLY group_buy_tokens ADD CONSTRAINT group_buy_tokens_token_code_key UNIQUE (token_code);

ALTER TABLE ONLY handoff_attempts ADD CONSTRAINT handoff_attempts_delivery_id_fkey FOREIGN KEY (delivery_id) REFERENCES appointment_deliveries(id) ON DELETE CASCADE;

ALTER TABLE ONLY handoff_attempts ADD CONSTRAINT handoff_attempts_pkey PRIMARY KEY (delivery_id);

ALTER TABLE ONLY leaderboard_points ADD CONSTRAINT leaderboard_points_pkey PRIMARY KEY (user_id);

ALTER TABLE ONLY leads ADD CONSTRAINT leads_business_id_fkey FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE;

ALTER TABLE ONLY leads ADD CONSTRAINT leads_from_user_id_fkey FOREIGN KEY (from_user_id) REFERENCES users(id);

ALTER TABLE ONLY leads ADD CONSTRAINT leads_provider_id_fkey FOREIGN KEY (provider_id) REFERENCES providers(id) ON DELETE CASCADE;

ALTER TABLE ONLY leads ADD CONSTRAINT leads_pkey PRIMARY KEY (id);

ALTER TABLE ONLY listing_category_change_requests ADD CONSTRAINT listing_category_change_requests_check CHECK (((business_id IS NULL) <> (provider_id IS NULL)));

ALTER TABLE ONLY listing_category_change_requests ADD CONSTRAINT listing_category_change_requests_status_check CHECK ((status = ANY (ARRAY['PENDING'::text, 'APPROVED'::text, 'REJECTED'::text, 'SUPERSEDED'::text])));

ALTER TABLE ONLY listing_category_change_requests ADD CONSTRAINT listing_category_change_requests_business_id_fkey FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE;

ALTER TABLE ONLY listing_category_change_requests ADD CONSTRAINT listing_category_change_requests_provider_id_fkey FOREIGN KEY (provider_id) REFERENCES providers(id) ON DELETE CASCADE;

ALTER TABLE ONLY listing_category_change_requests ADD CONSTRAINT listing_category_change_requests_requested_category_id_fkey FOREIGN KEY (requested_category_id) REFERENCES categories(id) ON DELETE CASCADE;

ALTER TABLE ONLY listing_category_change_requests ADD CONSTRAINT listing_category_change_requests_pkey PRIMARY KEY (id);

ALTER TABLE ONLY listing_private_contacts ADD CONSTRAINT listing_private_contacts_target_type_check CHECK ((target_type = ANY (ARRAY['BUSINESS'::text, 'PROVIDER'::text])));

ALTER TABLE ONLY listing_private_contacts ADD CONSTRAINT listing_private_contacts_pkey PRIMARY KEY (target_type, target_id);

ALTER TABLE ONLY listing_verification_notes ADD CONSTRAINT listing_verification_notes_target_type_check CHECK ((target_type = ANY (ARRAY['BUSINESS'::text, 'PROVIDER'::text])));

ALTER TABLE ONLY listing_verification_notes ADD CONSTRAINT listing_verification_notes_pkey PRIMARY KEY (target_type, target_id);

ALTER TABLE ONLY live_share_recipients ADD CONSTRAINT live_share_recipients_recipient_user_id_fkey FOREIGN KEY (recipient_user_id) REFERENCES users(id) ON DELETE CASCADE;

ALTER TABLE ONLY live_share_recipients ADD CONSTRAINT live_share_recipients_share_id_fkey FOREIGN KEY (share_id) REFERENCES live_shares(id) ON DELETE CASCADE;

ALTER TABLE ONLY live_share_recipients ADD CONSTRAINT live_share_recipients_pkey PRIMARY KEY (share_id, recipient_user_id);

ALTER TABLE ONLY live_shares ADD CONSTRAINT live_shares_status_check CHECK ((status = ANY (ARRAY['ACTIVE'::text, 'ENDED'::text])));

ALTER TABLE ONLY live_shares ADD CONSTRAINT live_shares_sharer_user_id_fkey FOREIGN KEY (sharer_user_id) REFERENCES users(id) ON DELETE CASCADE;

ALTER TABLE ONLY live_shares ADD CONSTRAINT live_shares_pkey PRIMARY KEY (id);

ALTER TABLE ONLY location_share_grants ADD CONSTRAINT location_share_grants_status_check CHECK ((status = ANY (ARRAY['PENDING'::text, 'APPROVED'::text, 'DENIED'::text, 'REVOKED'::text, 'EXPIRED'::text])));

ALTER TABLE ONLY location_share_grants ADD CONSTRAINT location_share_grants_owner_user_id_fkey FOREIGN KEY (owner_user_id) REFERENCES users(id) ON DELETE CASCADE;

ALTER TABLE ONLY location_share_grants ADD CONSTRAINT location_share_grants_requester_user_id_fkey FOREIGN KEY (requester_user_id) REFERENCES users(id) ON DELETE CASCADE;

ALTER TABLE ONLY location_share_grants ADD CONSTRAINT location_share_grants_pkey PRIMARY KEY (id);

ALTER TABLE ONLY location_share_grants ADD CONSTRAINT location_share_grants_owner_user_id_requester_user_id_key UNIQUE (owner_user_id, requester_user_id);

ALTER TABLE ONLY loyalty_cards ADD CONSTRAINT loyalty_cards_business_id_fkey FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE;

ALTER TABLE ONLY loyalty_cards ADD CONSTRAINT loyalty_cards_pkey PRIMARY KEY (id);

ALTER TABLE ONLY loyalty_cards ADD CONSTRAINT loyalty_cards_business_id_key UNIQUE (business_id);

ALTER TABLE ONLY messages ADD CONSTRAINT messages_sender_role_check CHECK (((sender_role IS NULL) OR (sender_role = ANY (ARRAY['customer'::text, 'business_owner'::text, 'business_agent'::text, 'provider'::text, 'rider'::text]))));

ALTER TABLE ONLY messages ADD CONSTRAINT messages_conversation_id_fkey FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE CASCADE;

ALTER TABLE ONLY messages ADD CONSTRAINT messages_sender_id_fkey FOREIGN KEY (sender_id) REFERENCES users(id);

ALTER TABLE ONLY messages ADD CONSTRAINT messages_pkey PRIMARY KEY (id);

ALTER TABLE ONLY moderation_settings ADD CONSTRAINT moderation_settings_id_check CHECK (id);

ALTER TABLE ONLY moderation_settings ADD CONSTRAINT moderation_settings_report_hide_threshold_check CHECK (((report_hide_threshold >= 2) AND (report_hide_threshold <= 100)));

ALTER TABLE ONLY moderation_settings ADD CONSTRAINT moderation_settings_pkey PRIMARY KEY (id);

ALTER TABLE ONLY notifications ADD CONSTRAINT notifications_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE;

ALTER TABLE ONLY notifications ADD CONSTRAINT notifications_pkey PRIMARY KEY (id);

ALTER TABLE ONLY offers ADD CONSTRAINT offers_business_id_fkey FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE;

ALTER TABLE ONLY offers ADD CONSTRAINT offers_pkey PRIMARY KEY (id);

ALTER TABLE ONLY order_events ADD CONSTRAINT order_events_appointment_id_fkey FOREIGN KEY (appointment_id) REFERENCES appointments(id) ON DELETE CASCADE;

ALTER TABLE ONLY order_events ADD CONSTRAINT order_events_pkey PRIMARY KEY (id);

ALTER TABLE ONLY package_switch_audit ADD CONSTRAINT package_switch_audit_business_id_fkey FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE;

ALTER TABLE ONLY package_switch_audit ADD CONSTRAINT package_switch_audit_pkey PRIMARY KEY (id);

ALTER TABLE ONLY pg_rent_dues ADD CONSTRAINT pg_rent_dues_amount_check CHECK ((amount > 0));

ALTER TABLE ONLY pg_rent_dues ADD CONSTRAINT pg_rent_dues_billing_month_check CHECK ((billing_month ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'::text));

ALTER TABLE ONLY pg_rent_dues ADD CONSTRAINT pg_rent_dues_payment_method_check CHECK ((payment_method = ANY (ARRAY['UPI'::text, 'CASH'::text])));

ALTER TABLE ONLY pg_rent_dues ADD CONSTRAINT pg_rent_dues_status_check CHECK ((status = ANY (ARRAY['UNPAID'::text, 'PENDING_CONFIRM'::text, 'PAID'::text, 'WAIVED'::text])));

ALTER TABLE ONLY pg_rent_dues ADD CONSTRAINT pg_rent_dues_business_id_fkey FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE;

ALTER TABLE ONLY pg_rent_dues ADD CONSTRAINT pg_rent_dues_claimed_by_user_id_fkey FOREIGN KEY (claimed_by_user_id) REFERENCES users(id) ON DELETE SET NULL;

ALTER TABLE ONLY pg_rent_dues ADD CONSTRAINT pg_rent_dues_confirmed_by_user_id_fkey FOREIGN KEY (confirmed_by_user_id) REFERENCES users(id) ON DELETE SET NULL;

ALTER TABLE ONLY pg_rent_dues ADD CONSTRAINT pg_rent_dues_resident_id_fkey FOREIGN KEY (resident_id) REFERENCES pg_residents(id) ON DELETE CASCADE;

ALTER TABLE ONLY pg_rent_dues ADD CONSTRAINT pg_rent_dues_pkey PRIMARY KEY (id);

ALTER TABLE ONLY pg_rent_dues ADD CONSTRAINT pg_rent_dues_resident_id_billing_month_title_key UNIQUE (resident_id, billing_month, title);

ALTER TABLE ONLY pg_residents ADD CONSTRAINT pg_residents_deposit_amount_check CHECK ((deposit_amount >= 0));

ALTER TABLE ONLY pg_residents ADD CONSTRAINT pg_residents_due_day_check CHECK (((due_day >= 1) AND (due_day <= 28)));

ALTER TABLE ONLY pg_residents ADD CONSTRAINT pg_residents_link_status_check CHECK ((link_status = ANY (ARRAY['UNLINKED'::text, 'INVITED'::text, 'LINKED'::text, 'DECLINED'::text])));

ALTER TABLE ONLY pg_residents ADD CONSTRAINT pg_residents_monthly_rent_check CHECK ((monthly_rent >= 0));

ALTER TABLE ONLY pg_residents ADD CONSTRAINT pg_residents_status_check CHECK ((status = ANY (ARRAY['ACTIVE'::text, 'NOTICE'::text, 'MOVED_OUT'::text])));

ALTER TABLE ONLY pg_residents ADD CONSTRAINT pg_residents_business_id_fkey FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE;

ALTER TABLE ONLY pg_residents ADD CONSTRAINT pg_residents_catalog_item_id_fkey FOREIGN KEY (catalog_item_id) REFERENCES catalog_items(id) ON DELETE SET NULL;

ALTER TABLE ONLY pg_residents ADD CONSTRAINT pg_residents_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL;

ALTER TABLE ONLY pg_residents ADD CONSTRAINT pg_residents_pkey PRIMARY KEY (id);

ALTER TABLE ONLY pg_tickets ADD CONSTRAINT pg_tickets_category_check CHECK ((category = ANY (ARRAY['MAINTENANCE'::text, 'CLEANING'::text, 'WIFI'::text, 'FOOD'::text, 'OTHER'::text])));

ALTER TABLE ONLY pg_tickets ADD CONSTRAINT pg_tickets_status_check CHECK ((status = ANY (ARRAY['OPEN'::text, 'IN_PROGRESS'::text, 'RESOLVED'::text])));

ALTER TABLE ONLY pg_tickets ADD CONSTRAINT pg_tickets_business_id_fkey FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE;

ALTER TABLE ONLY pg_tickets ADD CONSTRAINT pg_tickets_created_by_user_id_fkey FOREIGN KEY (created_by_user_id) REFERENCES users(id) ON DELETE CASCADE;

ALTER TABLE ONLY pg_tickets ADD CONSTRAINT pg_tickets_resident_id_fkey FOREIGN KEY (resident_id) REFERENCES pg_residents(id) ON DELETE CASCADE;

ALTER TABLE ONLY pg_tickets ADD CONSTRAINT pg_tickets_pkey PRIMARY KEY (id);

ALTER TABLE ONLY phone_login_lease ADD CONSTRAINT phone_login_lease_pkey PRIMARY KEY (user_id);

ALTER TABLE ONLY places ADD CONSTRAINT places_category_check CHECK ((category = ANY (ARRAY['MOUNTAIN'::text, 'TREK'::text, 'SPORTS_VENUE'::text, 'TOURIST_SPOT'::text, 'OTHER'::text])));

ALTER TABLE ONLY places ADD CONSTRAINT places_difficulty_check CHECK (((difficulty IS NULL) OR (difficulty = ANY (ARRAY['EASY'::text, 'MODERATE'::text, 'HARD'::text]))));

ALTER TABLE ONLY places ADD CONSTRAINT places_submitted_by_user_id_fkey FOREIGN KEY (submitted_by_user_id) REFERENCES users(id);

ALTER TABLE ONLY places ADD CONSTRAINT places_pkey PRIMARY KEY (id);

ALTER TABLE ONLY poll_votes ADD CONSTRAINT poll_votes_post_id_fkey FOREIGN KEY (post_id) REFERENCES community_posts(id) ON DELETE CASCADE;

ALTER TABLE ONLY poll_votes ADD CONSTRAINT poll_votes_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id);

ALTER TABLE ONLY poll_votes ADD CONSTRAINT poll_votes_pkey PRIMARY KEY (post_id, user_id);

ALTER TABLE ONLY portfolio_items ADD CONSTRAINT portfolio_items_provider_id_fkey FOREIGN KEY (provider_id) REFERENCES providers(id) ON DELETE CASCADE;

ALTER TABLE ONLY portfolio_items ADD CONSTRAINT portfolio_items_pkey PRIMARY KEY (id);

ALTER TABLE ONLY post_comments ADD CONSTRAINT post_comments_hidden_reason_check CHECK (((hidden_reason IS NULL) OR (hidden_reason = ANY (ARRAY['REPORTS'::text, 'AUTO_CHECK'::text, 'REMOVED'::text]))));

ALTER TABLE ONLY post_comments ADD CONSTRAINT post_comments_phone_visibility_check CHECK (((phone_visibility IS NULL) OR (phone_visibility = ANY (ARRAY['OWNER'::text, 'PUBLIC'::text]))));

ALTER TABLE ONLY post_comments ADD CONSTRAINT post_comments_author_user_id_fkey FOREIGN KEY (author_user_id) REFERENCES users(id);

ALTER TABLE ONLY post_comments ADD CONSTRAINT post_comments_parent_id_fkey FOREIGN KEY (parent_id) REFERENCES post_comments(id) ON DELETE CASCADE;

ALTER TABLE ONLY post_comments ADD CONSTRAINT post_comments_post_id_fkey FOREIGN KEY (post_id) REFERENCES community_posts(id) ON DELETE CASCADE;

ALTER TABLE ONLY post_comments ADD CONSTRAINT post_comments_pkey PRIMARY KEY (id);

ALTER TABLE ONLY post_likes ADD CONSTRAINT post_likes_post_id_fkey FOREIGN KEY (post_id) REFERENCES community_posts(id) ON DELETE CASCADE;

ALTER TABLE ONLY post_likes ADD CONSTRAINT post_likes_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id);

ALTER TABLE ONLY post_likes ADD CONSTRAINT post_likes_pkey PRIMARY KEY (post_id, user_id);

ALTER TABLE ONLY post_saves ADD CONSTRAINT post_saves_post_id_fkey FOREIGN KEY (post_id) REFERENCES community_posts(id) ON DELETE CASCADE;

ALTER TABLE ONLY post_saves ADD CONSTRAINT post_saves_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE;

ALTER TABLE ONLY post_saves ADD CONSTRAINT post_saves_pkey PRIMARY KEY (post_id, user_id);

ALTER TABLE ONLY pro_payments ADD CONSTRAINT pro_payments_entity_type_check CHECK ((entity_type = ANY (ARRAY['BUSINESS'::text, 'PROVIDER'::text])));

ALTER TABLE ONLY pro_payments ADD CONSTRAINT pro_payments_plan_check CHECK ((plan = ANY (ARRAY['BASIC'::text, 'PRO'::text, 'PREMIUM'::text, 'LEAD_PACK_10'::text, 'LEAD_PACK_50'::text])));

ALTER TABLE ONLY pro_payments ADD CONSTRAINT pro_payments_status_check CHECK ((status = ANY (ARRAY['PENDING'::text, 'PAID'::text, 'FAILED'::text])));

ALTER TABLE ONLY pro_payments ADD CONSTRAINT pro_payments_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id);

ALTER TABLE ONLY pro_payments ADD CONSTRAINT pro_payments_pkey PRIMARY KEY (id);

ALTER TABLE ONLY profile_deletion_requests ADD CONSTRAINT deletion_requests_status_check CHECK ((status = ANY (ARRAY['PENDING'::text, 'REVIEWING'::text, 'APPROVED'::text, 'COMPLETED'::text, 'REJECTED'::text])));

ALTER TABLE ONLY profile_deletion_requests ADD CONSTRAINT profile_deletion_requests_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE;

ALTER TABLE ONLY profile_deletion_requests ADD CONSTRAINT profile_deletion_requests_pkey PRIMARY KEY (id);

ALTER TABLE ONLY proposal_counters ADD CONSTRAINT proposal_counters_amount_check CHECK ((amount > (0)::numeric));

ALTER TABLE ONLY proposal_counters ADD CONSTRAINT proposal_counters_proposal_id_fkey FOREIGN KEY (proposal_id) REFERENCES proposals(id) ON DELETE CASCADE;

ALTER TABLE ONLY proposal_counters ADD CONSTRAINT proposal_counters_pkey PRIMARY KEY (id);

ALTER TABLE ONLY proposals ADD CONSTRAINT proposals_price_positive CHECK ((price > 0)) NOT VALID;

ALTER TABLE ONLY proposals ADD CONSTRAINT proposals_request_id_fkey FOREIGN KEY (request_id) REFERENCES requests(id) ON DELETE CASCADE;

ALTER TABLE ONLY proposals ADD CONSTRAINT proposals_responder_user_id_fkey FOREIGN KEY (responder_user_id) REFERENCES users(id);

ALTER TABLE ONLY proposals ADD CONSTRAINT proposals_pkey PRIMARY KEY (id);

ALTER TABLE ONLY provider_packages ADD CONSTRAINT provider_packages_provider_id_fkey FOREIGN KEY (provider_id) REFERENCES providers(id) ON DELETE CASCADE;

ALTER TABLE ONLY provider_packages ADD CONSTRAINT provider_packages_pkey PRIMARY KEY (id);

ALTER TABLE ONLY provider_view_logs ADD CONSTRAINT provider_view_logs_pkey PRIMARY KEY (id);

ALTER TABLE ONLY providers ADD CONSTRAINT providers_deposit_percent_check CHECK (((deposit_percent >= 0) AND (deposit_percent <= 100)));

ALTER TABLE ONLY providers ADD CONSTRAINT providers_package_key_check CHECK (((package_key IS NULL) OR (package_key = ANY (ARRAY['clinic'::text, 'diagnostics'::text, 'vet'::text, 'pharmacy'::text, 'dining'::text, 'takeaway'::text, 'salon'::text, 'shop'::text, 'homeservice'::text, 'learning'::text, 'fitness'::text, 'professional'::text, 'events'::text, 'stay'::text, 'generic'::text]))));

ALTER TABLE ONLY providers ADD CONSTRAINT providers_verification_status_check CHECK ((verification_status = ANY (ARRAY['NONE'::text, 'UNDER_REVIEW'::text, 'APPROVED'::text, 'REJECTED'::text])));

ALTER TABLE ONLY providers ADD CONSTRAINT providers_category_id_fkey FOREIGN KEY (category_id) REFERENCES categories(id);

ALTER TABLE ONLY providers ADD CONSTRAINT providers_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id);

ALTER TABLE ONLY providers ADD CONSTRAINT providers_pkey PRIMARY KEY (id);

ALTER TABLE ONLY push_subscriptions ADD CONSTRAINT push_subscriptions_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE;

ALTER TABLE ONLY push_subscriptions ADD CONSTRAINT push_subscriptions_pkey PRIMARY KEY (id);

ALTER TABLE ONLY push_subscriptions ADD CONSTRAINT push_subscriptions_user_id_endpoint_key UNIQUE (user_id, endpoint);

ALTER TABLE ONLY qna_upvotes ADD CONSTRAINT qna_upvotes_qna_id_fkey FOREIGN KEY (qna_id) REFERENCES business_qna(id) ON DELETE CASCADE;

ALTER TABLE ONLY qna_upvotes ADD CONSTRAINT qna_upvotes_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE;

ALTER TABLE ONLY qna_upvotes ADD CONSTRAINT qna_upvotes_pkey PRIMARY KEY (id);

ALTER TABLE ONLY qna_upvotes ADD CONSTRAINT qna_upvotes_qna_id_user_id_key UNIQUE (qna_id, user_id);

ALTER TABLE ONLY queue_settings ADD CONSTRAINT queue_settings_business_id_fkey FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE;

ALTER TABLE ONLY queue_settings ADD CONSTRAINT queue_settings_pkey PRIMARY KEY (business_id);

ALTER TABLE ONLY queue_tokens ADD CONSTRAINT queue_tokens_status_check CHECK ((status = ANY (ARRAY['WAITING'::text, 'CALLED'::text, 'SERVED'::text, 'LEFT'::text, 'EXPIRED'::text])));

ALTER TABLE ONLY queue_tokens ADD CONSTRAINT queue_tokens_business_id_fkey FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE;

ALTER TABLE ONLY queue_tokens ADD CONSTRAINT queue_tokens_customer_user_id_fkey FOREIGN KEY (customer_user_id) REFERENCES users(id) ON DELETE SET NULL;

ALTER TABLE ONLY queue_tokens ADD CONSTRAINT queue_tokens_pkey PRIMARY KEY (id);

ALTER TABLE ONLY ratings ADD CONSTRAINT ratings_hidden_reason_check CHECK (((hidden_reason IS NULL) OR (hidden_reason = ANY (ARRAY['REPORTS'::text, 'AUTO_CHECK'::text, 'REMOVED'::text]))));

ALTER TABLE ONLY ratings ADD CONSTRAINT ratings_rating_check CHECK (((rating >= 1) AND (rating <= 5)));

ALTER TABLE ONLY ratings ADD CONSTRAINT ratings_rater_user_id_fkey FOREIGN KEY (rater_user_id) REFERENCES users(id);

ALTER TABLE ONLY ratings ADD CONSTRAINT ratings_pkey PRIMARY KEY (id);

ALTER TABLE ONLY reports ADD CONSTRAINT reports_status_check CHECK ((status = ANY (ARRAY['OPEN'::text, 'REVIEWING'::text, 'ACTION_TAKEN'::text, 'DISMISSED'::text])));

ALTER TABLE ONLY reports ADD CONSTRAINT reports_reporter_user_id_fkey FOREIGN KEY (reporter_user_id) REFERENCES users(id);

ALTER TABLE ONLY reports ADD CONSTRAINT reports_pkey PRIMARY KEY (id);

ALTER TABLE ONLY request_me_toos ADD CONSTRAINT request_me_toos_quantity_check CHECK ((quantity > 0));

ALTER TABLE ONLY request_me_toos ADD CONSTRAINT request_me_toos_request_id_fkey FOREIGN KEY (request_id) REFERENCES requests(id) ON DELETE CASCADE;

ALTER TABLE ONLY request_me_toos ADD CONSTRAINT request_me_toos_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id);

ALTER TABLE ONLY request_me_toos ADD CONSTRAINT request_me_toos_pkey PRIMARY KEY (request_id, user_id);

ALTER TABLE ONLY requests ADD CONSTRAINT requests_fulfillment_type_check CHECK (((fulfillment_type IS NULL) OR (fulfillment_type = ANY (ARRAY['ON_SITE_CAMP'::text, 'CLINIC_VISIT'::text, 'STORE_PICKUP'::text, 'CENTRAL_DROP'::text, 'DOORSTEP'::text]))));

ALTER TABLE ONLY requests ADD CONSTRAINT requests_hidden_reason_check CHECK (((hidden_reason IS NULL) OR (hidden_reason = ANY (ARRAY['REPORTS'::text, 'AUTO_CHECK'::text, 'REMOVED'::text]))));

ALTER TABLE ONLY requests ADD CONSTRAINT requests_category_id_fkey FOREIGN KEY (category_id) REFERENCES categories(id);

ALTER TABLE ONLY requests ADD CONSTRAINT requests_requester_user_id_fkey FOREIGN KEY (requester_user_id) REFERENCES users(id);

ALTER TABLE ONLY requests ADD CONSTRAINT requests_pkey PRIMARY KEY (id);

ALTER TABLE ONLY saved_searches ADD CONSTRAINT saved_searches_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE;

ALTER TABLE ONLY saved_searches ADD CONSTRAINT saved_searches_pkey PRIMARY KEY (id);

ALTER TABLE ONLY saved_searches ADD CONSTRAINT saved_searches_user_id_query_key UNIQUE (user_id, query);

ALTER TABLE ONLY settlements ADD CONSTRAINT settlements_agreement_id_fkey FOREIGN KEY (agreement_id) REFERENCES agreements(id) ON DELETE CASCADE;

ALTER TABLE ONLY settlements ADD CONSTRAINT settlements_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE;

ALTER TABLE ONLY settlements ADD CONSTRAINT settlements_with_user_id_fkey FOREIGN KEY (with_user_id) REFERENCES users(id);

ALTER TABLE ONLY settlements ADD CONSTRAINT settlements_pkey PRIMARY KEY (id);

ALTER TABLE ONLY societies ADD CONSTRAINT societies_admin_user_id_fkey FOREIGN KEY (admin_user_id) REFERENCES users(id);

ALTER TABLE ONLY societies ADD CONSTRAINT societies_pkey PRIMARY KEY (id);

ALTER TABLE ONLY societies ADD CONSTRAINT societies_join_code_key UNIQUE (join_code);

ALTER TABLE ONLY society_members ADD CONSTRAINT society_members_role_check CHECK ((role = ANY (ARRAY['ADMIN'::text, 'SECRETARY'::text, 'RESIDENT'::text])));

ALTER TABLE ONLY society_members ADD CONSTRAINT society_members_society_id_fkey FOREIGN KEY (society_id) REFERENCES societies(id) ON DELETE CASCADE;

ALTER TABLE ONLY society_members ADD CONSTRAINT society_members_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE;

ALTER TABLE ONLY society_members ADD CONSTRAINT society_members_pkey PRIMARY KEY (id);

ALTER TABLE ONLY society_members ADD CONSTRAINT society_members_society_id_user_id_key UNIQUE (society_id, user_id);

ALTER TABLE ONLY stories ADD CONSTRAINT stories_expiry_cap CHECK ((expires_at <= (COALESCE(created_at, now()) + '7 days 01:00:00'::interval))) NOT VALID;

ALTER TABLE ONLY stories ADD CONSTRAINT stories_hidden_reason_check CHECK (((hidden_reason IS NULL) OR (hidden_reason = ANY (ARRAY['REPORTS'::text, 'AUTO_CHECK'::text, 'REMOVED'::text]))));

ALTER TABLE ONLY stories ADD CONSTRAINT stories_pkey PRIMARY KEY (id);

ALTER TABLE ONLY story_mutes ADD CONSTRAINT story_mutes_owner_type_check CHECK ((owner_type = ANY (ARRAY['user'::text, 'business'::text, 'provider'::text])));

ALTER TABLE ONLY story_mutes ADD CONSTRAINT story_mutes_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE;

ALTER TABLE ONLY story_mutes ADD CONSTRAINT story_mutes_pkey PRIMARY KEY (user_id, owner_type, owner_id);

ALTER TABLE ONLY story_views ADD CONSTRAINT story_views_story_id_fkey FOREIGN KEY (story_id) REFERENCES stories(id) ON DELETE CASCADE;

ALTER TABLE ONLY story_views ADD CONSTRAINT story_views_viewer_user_id_fkey FOREIGN KEY (viewer_user_id) REFERENCES users(id) ON DELETE CASCADE;

ALTER TABLE ONLY story_views ADD CONSTRAINT story_views_pkey PRIMARY KEY (id);

ALTER TABLE ONLY story_views ADD CONSTRAINT story_views_story_id_viewer_user_id_key UNIQUE (story_id, viewer_user_id);

ALTER TABLE ONLY subscription_logs ADD CONSTRAINT subscription_logs_status_check CHECK ((status = ANY (ARRAY['PRESENT'::text, 'ABSENT'::text, 'SKIPPED'::text])));

ALTER TABLE ONLY subscription_logs ADD CONSTRAINT subscription_logs_subscription_id_fkey FOREIGN KEY (subscription_id) REFERENCES subscriptions(id) ON DELETE CASCADE;

ALTER TABLE ONLY subscription_logs ADD CONSTRAINT subscription_logs_pkey PRIMARY KEY (id);

ALTER TABLE ONLY subscription_logs ADD CONSTRAINT subscription_logs_subscription_id_log_date_key UNIQUE (subscription_id, log_date);

ALTER TABLE ONLY subscriptions ADD CONSTRAINT subscriptions_frequency_check CHECK ((frequency = ANY (ARRAY['DAILY'::text, 'WEEKLY'::text, 'MONTHLY'::text])));

ALTER TABLE ONLY subscriptions ADD CONSTRAINT subscriptions_status_check CHECK ((status = ANY (ARRAY['ACTIVE'::text, 'PAUSED'::text, 'CANCELLED'::text])));

ALTER TABLE ONLY subscriptions ADD CONSTRAINT subscriptions_provider_user_id_fkey FOREIGN KEY (provider_user_id) REFERENCES users(id);

ALTER TABLE ONLY subscriptions ADD CONSTRAINT subscriptions_requester_user_id_fkey FOREIGN KEY (requester_user_id) REFERENCES users(id);

ALTER TABLE ONLY subscriptions ADD CONSTRAINT subscriptions_pkey PRIMARY KEY (id);

ALTER TABLE ONLY support_tickets ADD CONSTRAINT support_tickets_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id);

ALTER TABLE ONLY support_tickets ADD CONSTRAINT support_tickets_pkey PRIMARY KEY (id);

ALTER TABLE ONLY switch_pin_attempts ADD CONSTRAINT switch_pin_attempts_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE;

ALTER TABLE ONLY switch_pin_attempts ADD CONSTRAINT switch_pin_attempts_pkey PRIMARY KEY (user_id);

ALTER TABLE ONLY terms_acceptances ADD CONSTRAINT terms_acceptances_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE;

ALTER TABLE ONLY terms_acceptances ADD CONSTRAINT terms_acceptances_pkey PRIMARY KEY (id);

ALTER TABLE ONLY tracking_tokens ADD CONSTRAINT tracking_tokens_one_target CHECK (((agreement_id IS NOT NULL) <> (appointment_id IS NOT NULL)));

ALTER TABLE ONLY tracking_tokens ADD CONSTRAINT tracking_tokens_agreement_id_fkey FOREIGN KEY (agreement_id) REFERENCES agreements(id) ON DELETE CASCADE;

ALTER TABLE ONLY tracking_tokens ADD CONSTRAINT tracking_tokens_appointment_id_fkey FOREIGN KEY (appointment_id) REFERENCES appointments(id) ON DELETE CASCADE;

ALTER TABLE ONLY tracking_tokens ADD CONSTRAINT tracking_tokens_pkey PRIMARY KEY (id);

ALTER TABLE ONLY user_blocks ADD CONSTRAINT user_blocks_not_self CHECK ((blocker_user_id <> blocked_user_id));

ALTER TABLE ONLY user_blocks ADD CONSTRAINT user_blocks_blocked_user_id_fkey FOREIGN KEY (blocked_user_id) REFERENCES users(id) ON DELETE CASCADE;

ALTER TABLE ONLY user_blocks ADD CONSTRAINT user_blocks_blocker_user_id_fkey FOREIGN KEY (blocker_user_id) REFERENCES users(id) ON DELETE CASCADE;

ALTER TABLE ONLY user_blocks ADD CONSTRAINT user_blocks_pkey PRIMARY KEY (blocker_user_id, blocked_user_id);

ALTER TABLE ONLY user_list_items ADD CONSTRAINT user_list_items_list_id_fkey FOREIGN KEY (list_id) REFERENCES user_lists(id) ON DELETE CASCADE;

ALTER TABLE ONLY user_list_items ADD CONSTRAINT user_list_items_pkey PRIMARY KEY (id);

ALTER TABLE ONLY user_list_items ADD CONSTRAINT user_list_items_list_id_target_type_target_id_key UNIQUE (list_id, target_type, target_id);

ALTER TABLE ONLY user_lists ADD CONSTRAINT user_lists_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE;

ALTER TABLE ONLY user_lists ADD CONSTRAINT user_lists_pkey PRIMARY KEY (id);

ALTER TABLE ONLY user_saved_coupons ADD CONSTRAINT user_saved_coupons_offer_id_fkey FOREIGN KEY (offer_id) REFERENCES offers(id) ON DELETE CASCADE;

ALTER TABLE ONLY user_saved_coupons ADD CONSTRAINT user_saved_coupons_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE;

ALTER TABLE ONLY user_saved_coupons ADD CONSTRAINT user_saved_coupons_pkey PRIMARY KEY (id);

ALTER TABLE ONLY user_saved_coupons ADD CONSTRAINT user_saved_coupons_user_id_offer_id_key UNIQUE (user_id, offer_id);

ALTER TABLE ONLY user_stamps ADD CONSTRAINT user_stamps_card_id_fkey FOREIGN KEY (card_id) REFERENCES loyalty_cards(id) ON DELETE CASCADE;

ALTER TABLE ONLY user_stamps ADD CONSTRAINT user_stamps_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE;

ALTER TABLE ONLY user_stamps ADD CONSTRAINT user_stamps_pkey PRIMARY KEY (id);

ALTER TABLE ONLY user_stamps ADD CONSTRAINT user_stamps_user_id_card_id_key UNIQUE (user_id, card_id);

ALTER TABLE ONLY users ADD CONSTRAINT users_whatsapp_valid CHECK ((((whatsapp IS NULL) OR (whatsapp ~ '^[+][1-9][0-9]{7,14}$'::text)) AND ((NOT show_whatsapp_publicly) OR (whatsapp IS NOT NULL))));

ALTER TABLE ONLY users ADD CONSTRAINT users_society_id_fkey FOREIGN KEY (society_id) REFERENCES societies(id);

ALTER TABLE ONLY users ADD CONSTRAINT users_pkey PRIMARY KEY (id);

ALTER TABLE ONLY vouches ADD CONSTRAINT vouches_from_user_id_fkey FOREIGN KEY (from_user_id) REFERENCES users(id) ON DELETE CASCADE;

ALTER TABLE ONLY vouches ADD CONSTRAINT vouches_provider_id_fkey FOREIGN KEY (provider_id) REFERENCES providers(id) ON DELETE CASCADE;

ALTER TABLE ONLY vouches ADD CONSTRAINT vouches_pkey PRIMARY KEY (id);

ALTER TABLE ONLY vouches ADD CONSTRAINT vouches_from_user_id_provider_id_key UNIQUE (from_user_id, provider_id);


-- ════════════════════════════════════════════════════════════
-- Row level security (109)
-- ════════════════════════════════════════════════════════════

ALTER TABLE public.account_appeals ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.account_suspensions ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.admin_actions ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.admin_login_resolve_attempts ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.agreements ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.appointment_deliveries ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.appointment_items ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.appointment_payment_quotes ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.appointments ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.auth_bridge_attempts ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.blocked_slots ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.bookmarks ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.boosts ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.bug_reports ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.bulk_deal_pledges ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.bulk_deal_tokens ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.bulk_deals ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.business_access_sessions ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.business_login_attempts ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.business_login_credentials ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.business_packages ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.business_portfolio_items ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.business_qna ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.business_team_members ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.business_view_logs ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.businesses ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.catalog_items ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.client_errors ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.comment_reactions ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.community_posts ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.conversations ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.custom_payments ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.customer_onboarding_state ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.daily_customer_numbers ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.delivery_agent_duty ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.delivery_batches ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.delivery_location_history ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.emergency_contacts ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.endorsements ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.entity_password_attempts ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.entity_recovery_attempts ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.events ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.fcm_tokens ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.follow_requests ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.follows ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.gate_passes ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.group_buy_tokens ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.handoff_attempts ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.leaderboard_points ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.leads ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.listing_category_change_requests ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.listing_private_contacts ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.listing_verification_notes ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.live_share_recipients ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.live_shares ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.location_share_grants ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.loyalty_cards ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.moderation_settings ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.offers ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.order_events ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.package_switch_audit ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.pg_rent_dues ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.pg_residents ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.pg_tickets ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.phone_login_lease ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.places ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.poll_votes ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.portfolio_items ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.post_comments ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.post_likes ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.post_saves ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.pro_payments ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.profile_deletion_requests ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.proposal_counters ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.proposals ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.provider_packages ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.provider_view_logs ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.providers ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.qna_upvotes ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.queue_settings ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.queue_tokens ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.ratings ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.reports ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.request_me_toos ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.requests ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.saved_searches ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.settlements ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.societies ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.society_members ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.stories ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.story_mutes ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.story_views ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.subscription_logs ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.subscriptions ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.support_tickets ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.switch_pin_attempts ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.terms_acceptances ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.tracking_tokens ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.user_blocks ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.user_list_items ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.user_lists ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.user_saved_coupons ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.user_stamps ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.vouches ENABLE ROW LEVEL SECURITY;


-- ════════════════════════════════════════════════════════════
-- Views (1)
-- ════════════════════════════════════════════════════════════

CREATE OR REPLACE VIEW public.customer_unified_activity AS
 SELECT a.id,
    a.customer_user_id,
    a.target_type,
    a.target_id,
    a.status,
    a.payment_status,
    a.scheduled_for,
    item_summary.items,
        CASE
            WHEN item_summary.item_count > 0 THEN item_summary.item_total + COALESCE(a.delivery_fee, 0)::numeric
            ELSE COALESCE(a.package_price, 0::numeric) + COALESCE(a.delivery_fee, 0)::numeric
        END AS total_amount,
    a.created_at,
        CASE
            WHEN a.fulfillment_type = 'DELIVERY'::text THEN 'ORDER'::text
            WHEN item_summary.item_count > 0 THEN 'ORDER'::text
            ELSE 'APPOINTMENT'::text
        END AS activity_kind
   FROM appointments a
     LEFT JOIN LATERAL ( SELECT COALESCE(jsonb_agg(jsonb_build_object('name', ai.item_name, 'unitPrice', ai.unit_price, 'quantity', ai.quantity)), '[]'::jsonb) AS items,
            COALESCE(sum(ai.unit_price * ai.quantity::numeric), 0::numeric) AS item_total,
            count(*) AS item_count
           FROM appointment_items ai
          WHERE ai.appointment_id = a.id) item_summary ON true;


-- ════════════════════════════════════════════════════════════
-- Functions (393)
-- ════════════════════════════════════════════════════════════

CREATE OR REPLACE FUNCTION public._award_agreement_points()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if new.status = 'COMPLETED' and old.status is distinct from 'COMPLETED' then
    perform public._award_leaderboard_points(new.requester_user_id, 5);
  end if;
  return new;
end $function$
;

CREATE OR REPLACE FUNCTION public._award_first_business_review_points()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_owner text;
begin
  if new.ratee_type = 'BUSINESS' and
     (select count(*) from public.ratings r where r.ratee_type = 'BUSINESS' and r.ratee_id = new.ratee_id) = 1 then
    select b.owner_user_id into v_owner from public.businesses b where b.id = new.ratee_id;
    perform public._award_leaderboard_points(v_owner, 3);
  end if;
  return new;
end $function$
;

CREATE OR REPLACE FUNCTION public._award_leaderboard_points(p_user_id text, p_points integer)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if p_user_id is null or p_points <= 0 then return; end if;
  insert into public.leaderboard_points(user_id, points, updated_at)
  values (p_user_id, p_points, now())
  on conflict (user_id) do update set
    points = public.leaderboard_points.points + excluded.points,
    updated_at = now();
end $function$
;

CREATE OR REPLACE FUNCTION public._award_request_points()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  perform public._award_leaderboard_points(new.requester_user_id, 2);
  return new;
end $function$
;

CREATE OR REPLACE FUNCTION public._bulk_deal_close_internal(p_deal_id text, p_trigger text, p_outcome text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_deal public.bulk_deals%rowtype;
  v_paid_qty integer;
  v_unit_price numeric;
  v_tier jsonb;
  v_deposit_paid numeric;
  v_balance_due numeric;
  v_token_code text;
  m record;
begin
  select * into v_deal from public.bulk_deals where id = p_deal_id for update;
  if not found then raise exception 'DEAL_NOT_FOUND'; end if;
  if v_deal.closed_at is not null then return; end if; -- already closed

  -- Count pledges where deposit was PAID OR deal had no deposit requirement
  select coalesce(sum(quantity), 0) into v_paid_qty
    from public.bulk_deal_pledges
   where deal_id = p_deal_id
     and (v_deal.deposit_amount is null or v_deal.deposit_amount = 0 or deposit_status = 'PAID');

  if p_outcome is null and v_paid_qty >= v_deal.moq then
    p_outcome := 'FULFILLED';
  end if;

  update public.bulk_deals set closed_at = now(), close_outcome = p_outcome where id = p_deal_id;

  if p_outcome = 'FULFILLED' then
    select t into v_tier
      from jsonb_array_elements(coalesce(v_deal.tiers, '[]'::jsonb)) as t
     where (t->>'minQty')::numeric <= v_paid_qty
     order by (t->>'minQty')::numeric desc
     limit 1;
    v_unit_price := coalesce((v_tier->>'unitPrice')::numeric, v_deal.regular_price);

    for m in
      select user_id, quantity, deposit_amount
        from public.bulk_deal_pledges
       where deal_id = p_deal_id
         and (v_deal.deposit_amount is null or v_deal.deposit_amount = 0 or deposit_status = 'PAID')
    loop
      v_deposit_paid := coalesce(m.deposit_amount, 0);
      v_balance_due := greatest(0, (m.quantity * coalesce(v_unit_price, 0)) - v_deposit_paid);
      v_token_code := 'STRYT-D-' || upper(substr(md5(gen_random_uuid()::text), 1, 4)) || '-' || upper(substr(md5(gen_random_uuid()::text), 1, 4));

      insert into public.bulk_deal_tokens (
        token_code, deal_id, holder_user_id, issuer_user_id, business_id,
        quantity, unit_price, item_label, deposit_paid, balance_due
      ) values (
        v_token_code,
        p_deal_id, m.user_id, v_deal.owner_user_id, v_deal.business_id,
        m.quantity, v_unit_price, v_deal.title, v_deposit_paid, v_balance_due
      )
      on conflict (deal_id, holder_user_id) do update
        set unit_price = excluded.unit_price,
            deposit_paid = excluded.deposit_paid,
            balance_due = excluded.balance_due
      returning token_code into v_token_code;

      begin
        insert into public.notifications (user_id, type, title, body, deep_link, metadata)
        values (
          m.user_id,
          'BULK_DEAL_UNLOCKED',
          'Claim pass ready — "' || left(v_deal.title, 60) || '"',
          'The campaign closed and hit its target — your claim pass is ready.',
          '/community/activity',
          jsonb_build_object(
            'dealId', p_deal_id,
            'dealTitle', v_deal.title,
            'tokenCode', v_token_code,
            'quantity', m.quantity,
            'unitPrice', v_unit_price,
            'depositAmount', v_deposit_paid,
            'balanceDue', v_balance_due,
            'targetId', v_deal.business_id,
            'targetType', 'BUSINESS',
            'statusPill', 'Claim Pass Ready',
            'tone', 'success',
            'actions', jsonb_build_array('VIEW_CLAIM_PASS', 'SHARE_DEAL')
          )
        );
      exception when others then null;
      end;
    end loop;

    -- Notify business owner of campaign success
    begin
      insert into public.notifications (user_id, type, title, body, deep_link, entity_type, entity_id, metadata)
      values (
        v_deal.owner_user_id,
        'BULK_DEAL_UNLOCKED',
        'Campaign target achieved! 🎉',
        '"' || left(v_deal.title, 60) || '" reached its target (' || v_paid_qty || ' units). Claim passes issued to pledgers.',
        '/business/' || v_deal.business_id || '/manage/bulk-deals/' || v_deal.id,
        'BUSINESS',
        v_deal.business_id,
        jsonb_build_object(
          'dealId', p_deal_id,
          'dealTitle', v_deal.title,
          'quantity', v_paid_qty,
          'progressCurrent', v_paid_qty,
          'progressTarget', v_deal.moq,
          'targetId', v_deal.business_id,
          'targetType', 'BUSINESS',
          'statusPill', 'Target Hit',
          'tone', 'success',
          'actions', jsonb_build_array('VIEW_DEAL')
        )
      );
    exception when others then null;
    end;

  elsif p_outcome = 'REFUNDED' then
    for m in select user_id from public.bulk_deal_pledges where deal_id = p_deal_id and deposit_status = 'PAID' loop
      begin
        insert into public.notifications (user_id, type, title, body, deep_link, metadata)
        values (
          m.user_id,
          'BULK_DEAL_REFUNDED',
          '"' || left(v_deal.title, 60) || '" didn''t reach its target',
          'The business will refund your deposit directly.',
          '/business/' || v_deal.business_id,
          jsonb_build_object(
            'dealId', p_deal_id,
            'dealTitle', v_deal.title,
            'targetId', v_deal.business_id,
            'targetType', 'BUSINESS',
            'statusPill', 'Campaign Closed',
            'tone', 'neutral',
            'actions', jsonb_build_array('VIEW_DEAL')
          )
        );
      exception when others then null;
      end;
    end loop;

    -- Notify business owner of refund requirement
    begin
      insert into public.notifications (user_id, type, title, body, deep_link, entity_type, entity_id, metadata)
      values (
        v_deal.owner_user_id,
        'BULK_DEAL_REFUNDED',
        'Campaign closed — target not met',
        '"' || left(v_deal.title, 60) || '" closed without reaching MOQ. Please ensure any collected deposits are refunded.',
        '/business/' || v_deal.business_id || '/manage/bulk-deals/' || v_deal.id,
        'BUSINESS',
        v_deal.business_id,
        jsonb_build_object(
          'dealId', p_deal_id,
          'dealTitle', v_deal.title,
          'progressCurrent', v_paid_qty,
          'progressTarget', v_deal.moq,
          'targetId', v_deal.business_id,
          'targetType', 'BUSINESS',
          'statusPill', 'Closed (Unmet)',
          'tone', 'neutral',
          'actions', jsonb_build_array('VIEW_DEAL')
        )
      );
    exception when others then null;
    end;
  end if;
end;
$function$
;

CREATE OR REPLACE FUNCTION public._enforce_business_owner_limit()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_count integer;
begin
  if new.owner_user_id is null then
    return new;
  end if;

  select count(*) into v_count
  from public.businesses
  where owner_user_id = new.owner_user_id
    and deleted_at is null
    and id <> coalesce(new.id, '');

  if v_count >= 5 then
    raise exception 'BUSINESS_OWNER_LIMIT_REACHED'
      using errcode = 'P0001',
            detail = 'owner_user_id already owns 5 active businesses';
  end if;

  return new;
end;
$function$
;

CREATE OR REPLACE FUNCTION public._normalize_recovery_answer(p_answer text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
  select lower(trim(coalesce(p_answer, '')));
$function$
;

CREATE OR REPLACE FUNCTION public._user_blocks_exists(p_a text, p_b text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select exists (
    select 1 from public.user_blocks
    where (blocker_user_id = p_a and blocked_user_id = p_b)
       or (blocker_user_id = p_b and blocked_user_id = p_a)
  );
$function$
;

CREATE OR REPLACE FUNCTION public._validate_recovery_question(p_kind text, p_question_id text, p_question_text text)
 RETURNS void
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
declare
  v_allowed text[];
begin
  if p_kind not in ('business', 'provider') then
    raise exception 'Invalid kind';
  end if;

  v_allowed := case p_kind
    when 'business' then array['first_shop', 'business_city', 'phone_last4', 'year_started', 'custom']
    else array['first_service', 'work_city', 'upi_last4', 'custom']
  end;

  if p_question_id is null or not (p_question_id = any (v_allowed)) then
    raise exception 'Invalid recovery question';
  end if;

  if p_question_id = 'custom' then
    if length(trim(coalesce(p_question_text, ''))) < 3 then
      raise exception 'Custom question must be at least 3 characters';
    end if;
    if length(trim(p_question_text)) > 120 then
      raise exception 'Custom question must be at most 120 characters';
    end if;
  elsif p_question_text is not null and length(trim(p_question_text)) > 0 then
  -- Preset ids must not carry custom text (ignore stray text rather than fail).
    null;
  end if;
end;
$function$
;

CREATE OR REPLACE FUNCTION public._verify_entity_password(p_kind text, p_owner_user_id text, p_password text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare
  v_hash text;
  v_attempt public.entity_password_attempts%rowtype;
  v_matches boolean;
  v_actor text := coalesce(auth.uid()::text, '');
  v_fails integer;
  v_lockouts integer;
  v_max_attempts constant integer := 5;
  v_entity_max constant integer := 20;
  v_window constant interval := interval '15 minutes';
  v_max_lock constant interval := interval '24 hours';
  v_dummy_hash constant text := '$2a$10$CXSUxhkNpnbyeflgDI/sMei3m6s9krMAI2wx72jT.YBXr.Agkk6H2';
begin
  if p_owner_user_id is null or p_kind not in ('business','provider') then return false; end if;

  -- Per person attempting, so one member's mistakes can't lock anyone else out (SEC-2).
  select * into v_attempt from public.entity_password_attempts
   where owner_user_id = p_owner_user_id and kind = p_kind and attempted_by = v_actor for update;
  if v_attempt.locked_until is not null and v_attempt.locked_until > now() then
    return false;
  end if;

  -- Entity-wide brake: many accounts guessing the same password in parallel. Never applies to the owner, who can
  -- always reach their own shop (SEC-2/SEC-4).
  if v_actor is distinct from p_owner_user_id then
    select coalesce(sum(fail_count), 0) into v_fails
      from public.entity_password_attempts
     where owner_user_id = p_owner_user_id and kind = p_kind and last_attempt_at > now() - v_window;
    if v_fails >= v_entity_max then
      return false;
    end if;
  end if;

  select case p_kind when 'business' then business_password_hash else provider_password_hash end
    into v_hash from public.users where id = p_owner_user_id;

  -- Always run one bcrypt comparison, even with no password set, so response
  -- timing can't reveal whether one exists (same trick as verify_switch_pin).
  v_matches := crypt(coalesce(p_password, ''), coalesce(v_hash, v_dummy_hash)) = coalesce(v_hash, v_dummy_hash);

  if v_hash is not null and v_matches then
    delete from public.entity_password_attempts
     where owner_user_id = p_owner_user_id and kind = p_kind and attempted_by = v_actor;
    return true;
  end if;

  -- A fresh window (or the end of a lockout) starts the count again, but the number of lockouts this person has
  -- collected persists, so each one lasts twice as long as the last, up to a day (SEC-4).
  v_lockouts := coalesce(v_attempt.lockout_count, 0);
  insert into public.entity_password_attempts (owner_user_id, kind, attempted_by, fail_count, last_attempt_at, locked_until, lockout_count)
  values (p_owner_user_id, p_kind, v_actor, 1, now(), null, 0)
  on conflict (owner_user_id, kind, attempted_by) do update
  set fail_count = case
        when entity_password_attempts.last_attempt_at <= now() - v_window
          or entity_password_attempts.locked_until is not null
        then 1 else entity_password_attempts.fail_count + 1 end,
      last_attempt_at = now(),
      lockout_count = case
        when (case
          when entity_password_attempts.last_attempt_at <= now() - v_window
            or entity_password_attempts.locked_until is not null
          then 1 else entity_password_attempts.fail_count + 1 end) >= v_max_attempts
        then v_lockouts + 1 else entity_password_attempts.lockout_count end,
      locked_until = case
        when (case
          when entity_password_attempts.last_attempt_at <= now() - v_window
            or entity_password_attempts.locked_until is not null
          then 1 else entity_password_attempts.fail_count + 1 end) >= v_max_attempts
        then now() + least(v_window * power(2, least(v_lockouts, 10))::integer, v_max_lock)
        else null end;

  return false;
end $function$
;

CREATE OR REPLACE FUNCTION public._verify_entity_recovery_answer(p_kind text, p_owner_user_id text, p_answer text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare
  v_hash text;
  v_attempt public.entity_recovery_attempts%rowtype;
  v_normalized text;
  v_matches boolean;
  v_max_attempts constant integer := 5;
  v_window constant interval := interval '15 minutes';
  v_dummy_hash constant text := '$2a$10$CXSUxhkNpnbyeflgDI/sMei3m6s9krMAI2wx72jT.YBXr.Agkk6H2';
begin
  if p_owner_user_id is null or p_kind not in ('business', 'provider') then
    return false;
  end if;

  select * into v_attempt
    from public.entity_recovery_attempts
   where owner_user_id = p_owner_user_id and kind = p_kind
   for update;

  if v_attempt.locked_until is not null and v_attempt.locked_until > now() then
    return false;
  end if;

  select case p_kind
           when 'business' then business_recovery_answer_hash
           else provider_recovery_answer_hash
         end
    into v_hash
    from public.users
   where id = p_owner_user_id;

  v_normalized := public._normalize_recovery_answer(p_answer);

  -- Always run one bcrypt comparison, even with no recovery set, so response
  -- timing can't reveal whether a recovery question exists.
  v_matches := crypt(
    coalesce(v_normalized, ''),
    coalesce(v_hash, v_dummy_hash)
  ) = coalesce(v_hash, v_dummy_hash);

  if v_hash is not null and v_matches then
    delete from public.entity_recovery_attempts
     where owner_user_id = p_owner_user_id and kind = p_kind;
    return true;
  end if;

  insert into public.entity_recovery_attempts (owner_user_id, kind, fail_count, last_attempt_at, locked_until)
  values (p_owner_user_id, p_kind, 1, now(), null)
  on conflict (owner_user_id, kind) do update
  set fail_count = case
        when entity_recovery_attempts.last_attempt_at <= now() - v_window
          or entity_recovery_attempts.locked_until is not null
        then 1
        else entity_recovery_attempts.fail_count + 1
      end,
      last_attempt_at = now(),
      locked_until = case
        when (case
          when entity_recovery_attempts.last_attempt_at <= now() - v_window
            or entity_recovery_attempts.locked_until is not null
          then 1
          else entity_recovery_attempts.fail_count + 1
        end) >= v_max_attempts
        then now() + v_window
        else null
      end;

  return false;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.accept_delivery_batch(p_batch_id text, p_stop_order text[] DEFAULT NULL::text[])
 RETURNS delivery_batches
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid text := auth.uid()::text;
  v_batch public.delivery_batches%rowtype;
  v_id text;
  v_i int := 0;
  v_stops int;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;
  select * into v_batch from public.delivery_batches where id = p_batch_id for update;
  if not found then raise exception 'BATCH_NOT_FOUND'; end if;
  if v_uid is distinct from v_batch.agent_user_id then raise exception 'NOT_AGENT'; end if;
  if v_batch.status <> 'PENDING_ACCEPTANCE' then raise exception 'INVALID_BATCH_STATE'; end if;

  if p_stop_order is not null then
    select count(*) into v_stops from public.appointment_deliveries where batch_id = p_batch_id;
    -- Exactly the run's stops, each once: no strays, no duplicates, none left unordered.
    if coalesce(array_length(p_stop_order, 1), 0) <> v_stops
       or (select count(distinct x) from unnest(p_stop_order) as x) <> v_stops
       or exists (select 1 from unnest(p_stop_order) as x
                   where not exists (select 1 from public.appointment_deliveries d where d.id = x and d.batch_id = p_batch_id)) then
      raise exception 'INVALID_STOP_ORDER';
    end if;

    foreach v_id in array p_stop_order loop
      v_i := v_i + 1;
      update public.appointment_deliveries set stop_order = v_i
        where id = v_id and batch_id = p_batch_id;
    end loop;
  else
    update public.appointment_deliveries d set stop_order = x.rn
      from (select id, row_number() over (order by created_at, id) as rn
              from public.appointment_deliveries where batch_id = p_batch_id) x
     where d.id = x.id and d.stop_order is null;
  end if;

  update public.delivery_batches set status = 'ACCEPTED', accepted_at = now()
    where id = p_batch_id returning * into v_batch;
  return v_batch;
end $function$
;

CREATE OR REPLACE FUNCTION public.accept_proposal(p_proposal_id text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid text := auth.uid()::text;
  v_proposal public.proposals%rowtype;
  v_request public.requests%rowtype;
  v_agreement_id text;
  v_rejected_responder text;
  v_resp_entity_type text;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;

  select * into v_proposal from public.proposals
  where id = p_proposal_id for update;
  if not found then raise exception 'PROPOSAL_NOT_FOUND'; end if;

  select * into v_request from public.requests
  where id = v_proposal.request_id for update;
  if not found then raise exception 'REQUEST_NOT_FOUND'; end if;

  if v_request.requester_user_id is distinct from v_uid then
    raise exception 'NOT_REQUEST_OWNER';
  end if;
  if v_request.status <> 'OPEN' or v_proposal.status <> 'SUBMITTED' then
    raise exception 'REQUEST_NOT_OPEN';
  end if;
  if v_proposal.price is null or v_proposal.price <= 0 then
    raise exception 'INVALID_PRICE';
  end if;

  if exists (select 1 from public.agreements a
             where a.request_id = v_request.id or a.proposal_id = p_proposal_id) then
    raise exception 'AGREEMENT_ALREADY_EXISTS';
  end if;

  update public.proposals set status = 'ACCEPTED'
  where id = p_proposal_id and status = 'SUBMITTED';
  if not found then raise exception 'PROPOSAL_ALREADY_DECIDED'; end if;

  insert into public.agreements (
    request_id, request_title, proposal_id,
    requester_user_id, responder_user_id,
    responder_entity_id, responder_type,
    agreed_price, terms, requester_confirmed, responder_confirmed, payment_mode, status
  ) values (
    v_request.id, v_request.title, v_proposal.id,
    v_request.requester_user_id, v_proposal.responder_user_id,
    v_proposal.responder_entity_id, v_proposal.responder_type,
    v_proposal.price, coalesce(v_proposal.message, ''), false, false, 'OFFLINE', 'PENDING'
  ) returning id into v_agreement_id;

  update public.requests set status = 'IN_PROGRESS'
  where id = v_request.id and status = 'OPEN';
  if not found then raise exception 'REQUEST_ALREADY_DECIDED'; end if;

  v_resp_entity_type := case when v_proposal.responder_type in ('business', 'provider') then upper(v_proposal.responder_type) else null end;

  -- Notify rejected sibling proposals with metadata
  for v_rejected_responder in
    update public.proposals set status = 'REJECTED'
    where request_id = v_request.id and id <> p_proposal_id and status = 'SUBMITTED'
    returning responder_user_id
  loop
    begin
      insert into public.notifications (user_id, type, title, body, deep_link, metadata)
      values (
        v_rejected_responder,
        'PROPOSAL',
        'Quote not accepted',
        'The requester went with another quote for "' || left(coalesce(v_request.title, 'this request'), 60) || '".',
        '/request/' || v_request.id,
        jsonb_build_object(
          'requestId', v_request.id,
          'statusPill', 'Not Chosen',
          'tone', 'neutral',
          'actions', jsonb_build_array('VIEW_REQUEST')
        )
      );
    exception when others then null;
    end;
  end loop;

  -- Notify winning provider/business with full scoping and actionable CTAs
  insert into public.notifications (
    user_id,
    type,
    title,
    body,
    deep_link,
    metadata,
    entity_type,
    entity_id
  ) values (
    v_proposal.responder_user_id,
    'AGREEMENT',
    'Your quote was accepted! 🎉',
    'Confirm within 12 hours to lock in "' || left(coalesce(v_request.title, 'this request'), 60) || '".',
    '/agreement/' || v_agreement_id,
    jsonb_build_object(
      'agreementId', v_agreement_id,
      'requestId', v_request.id,
      'requestTitle', v_request.title,
      'amount', v_proposal.price,
      'agreedPrice', v_proposal.price,
      'amountLabel', 'Accepted at',
      'statusPill', 'Confirm within 12h',
      'tone', 'success',
      'actions', jsonb_build_array('VIEW_AGREEMENT')
    ),
    v_resp_entity_type,
    v_proposal.responder_entity_id
  );

  return v_agreement_id;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.accept_proposal_at_price(p_proposal_id text, p_final_price integer)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid text := auth.uid()::text;
  v_original_price integer;
  v_counter_id text;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;

  select p.price into v_original_price
  from public.proposals p
  join public.requests r on r.id = p.request_id
  where p.id = p_proposal_id and r.requester_user_id = v_uid;
  if not found then raise exception 'NOT_REQUEST_OWNER'; end if;

  if p_final_price = v_original_price then
    return public.accept_proposal(p_proposal_id);
  end if;

  select c.id into v_counter_id
  from public.proposal_counters c
  join public.proposals p on p.id = c.proposal_id
  where c.proposal_id = p_proposal_id
    and c.by_user_id = p.responder_user_id
    and c.amount = p_final_price
  order by c.created_at desc, c.id desc
  limit 1;

  if v_counter_id is null then raise exception 'PRICE_NOT_NEGOTIATED'; end if;
  return public.accept_proposal_counter(p_proposal_id, v_counter_id);
end
$function$
;

CREATE OR REPLACE FUNCTION public.accept_proposal_counter(p_proposal_id text, p_counter_id text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid text := auth.uid()::text;
  v_proposal public.proposals%rowtype;
  v_request public.requests%rowtype;
  v_counter public.proposal_counters%rowtype;
  v_agreement_id text;
  v_rejected_responder text;
  v_is_requester boolean := false;
  v_is_responder boolean := false;
  v_notif_target text;
  v_target_entity_type text := null;
  v_target_entity_id text := null;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;

  select * into v_proposal from public.proposals
  where id = p_proposal_id for update;
  if not found then raise exception 'PROPOSAL_NOT_FOUND'; end if;

  select * into v_request from public.requests
  where id = v_proposal.request_id for update;
  if not found then raise exception 'REQUEST_NOT_FOUND'; end if;

  if v_request.status <> 'OPEN' or v_proposal.status <> 'SUBMITTED' then
    raise exception 'REQUEST_NOT_OPEN';
  end if;

  select * into v_counter
  from public.proposal_counters c
  where c.proposal_id = p_proposal_id
  order by c.created_at desc, c.id desc
  limit 1 for update;

  if not found or v_counter.id is distinct from p_counter_id then
    raise exception 'COUNTER_NOT_LATEST';
  end if;
  if v_counter.amount is null or v_counter.amount <= 0 then
    raise exception 'INVALID_PRICE';
  end if;

  -- Determine party role and validate bilateral counter offer author
  if v_uid = v_request.requester_user_id then
    v_is_requester := true;
    if v_counter.by_user_id is distinct from v_proposal.responder_user_id then
      raise exception 'COUNTER_NOT_OFFERED_BY_RESPONDER';
    end if;
  elsif v_uid = v_proposal.responder_user_id
        or (v_proposal.responder_type = 'business' and public.has_business_scope(v_proposal.responder_entity_id, v_uid, 'leads'))
        or (v_proposal.responder_type = 'provider' and exists(select 1 from public.providers p where p.id = v_proposal.responder_entity_id and p.user_id = v_uid))
        or public.is_admin(v_uid) then
    v_is_responder := true;
    if v_counter.by_user_id is distinct from v_request.requester_user_id then
      raise exception 'COUNTER_NOT_OFFERED_BY_REQUESTER';
    end if;
  else
    raise exception 'NOT_AUTHORIZED_TO_ACCEPT_COUNTER';
  end if;

  if exists (select 1 from public.agreements a
             where a.request_id = v_request.id or a.proposal_id = p_proposal_id) then
    raise exception 'AGREEMENT_ALREADY_EXISTS';
  end if;

  update public.proposals set status = 'ACCEPTED', price = v_counter.amount
  where id = p_proposal_id and status = 'SUBMITTED';
  if not found then raise exception 'PROPOSAL_ALREADY_DECIDED'; end if;

  insert into public.agreements (
    request_id, request_title, proposal_id,
    requester_user_id, responder_user_id,
    responder_entity_id, responder_type,
    agreed_price, terms, requester_confirmed, responder_confirmed, payment_mode, status
  ) values (
    v_request.id, v_request.title, p_proposal_id,
    v_request.requester_user_id, v_proposal.responder_user_id,
    v_proposal.responder_entity_id, v_proposal.responder_type,
    v_counter.amount::integer, coalesce(v_proposal.message, ''),
    -- Pre-confirm the party that called accept_proposal_counter
    v_is_requester, v_is_responder,
    'OFFLINE', 'PENDING'
  ) returning id into v_agreement_id;

  update public.requests set status = 'IN_PROGRESS'
  where id = v_request.id and status = 'OPEN';
  if not found then raise exception 'REQUEST_ALREADY_DECIDED'; end if;

  -- Notify rejected siblings
  for v_rejected_responder in
    update public.proposals set status = 'REJECTED'
    where request_id = v_request.id and id <> p_proposal_id and status = 'SUBMITTED'
    returning responder_user_id
  loop
    begin
      insert into public.notifications (user_id, type, title, body, deep_link, metadata)
      values (
        v_rejected_responder,
        'PROPOSAL',
        'Quote not accepted',
        'The requester went with another quote for "' || left(coalesce(v_request.title, 'this request'), 60) || '".',
        '/request/' || v_request.id,
        jsonb_build_object('requestId', v_request.id, 'statusPill', 'Not Chosen', 'tone', 'neutral')
      );
    exception when others then null;
    end;
  end loop;

  v_notif_target := case when v_is_requester then v_proposal.responder_user_id else v_request.requester_user_id end;
  if v_is_requester and v_proposal.responder_type in ('business', 'provider') then
    v_target_entity_type := upper(v_proposal.responder_type);
    v_target_entity_id := v_proposal.responder_entity_id;
  end if;

  begin
    insert into public.notifications (
      user_id,
      type,
      title,
      body,
      deep_link,
      metadata,
      entity_type,
      entity_id
    ) values (
      v_notif_target,
      'AGREEMENT',
      'Counter-offer accepted! 🎉',
      'The counter of ₹' || v_counter.amount::text || ' was accepted. Confirm within 12 hours to lock in.',
      '/agreement/' || v_agreement_id,
      jsonb_build_object(
        'agreementId', v_agreement_id,
        'requestId', v_request.id,
        'requestTitle', v_request.title,
        'amount', v_counter.amount,
        'agreedPrice', v_counter.amount,
        'amountLabel', 'Agreed at',
        'statusPill', 'Confirm within 12h',
        'tone', 'success',
        'actions', jsonb_build_array('VIEW_AGREEMENT')
      ),
      v_target_entity_type,
      v_target_entity_id
    );
  exception when others then null;
  end;

  return v_agreement_id;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.admin_cancel_request(p_id text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid text := auth.uid()::text;
  v_author text;
  v_label text;
begin
  if v_uid is null or not public.is_admin(v_uid) then raise exception 'NOT_ALLOWED'; end if;

  select requester_user_id, coalesce(nullif(title, ''), 'your request')
    into v_author, v_label
    from public.requests where id = p_id and status is distinct from 'CANCELLED';
  if v_author is not null then
    insert into public.notifications (user_id, type, title, body, deep_link, metadata)
    values (v_author, 'SYSTEM', 'Your request was closed',
            'STRYT closed "' || v_label || '" because it broke the community rules. Contact support if you think that''s wrong.',
            '/request/' || p_id, jsonb_build_object('statusPill', 'Closed', 'tone', 'danger'));
  end if;

  update public.requests set status = 'CANCELLED' where id = p_id;
end
$function$
;

CREATE OR REPLACE FUNCTION public.admin_delete_comment(p_id text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid text := auth.uid()::text;
  v_author text;
  v_label text;
  v_post text;
begin
  if v_uid is null or not public.is_admin(v_uid) then raise exception 'NOT_ALLOWED'; end if;

  select author_user_id, left(coalesce(body, ''), 60), post_id
    into v_author, v_label, v_post
    from public.post_comments where id = p_id;
  if v_author is not null then
    insert into public.notifications (user_id, type, title, body, deep_link, metadata)
    values (v_author, 'SYSTEM', 'Your comment was removed',
            'STRYT removed your comment' || case when v_label <> '' then ' ("' || v_label || '")' else '' end ||
            ' because it broke the community rules. Contact support if you think that''s wrong.',
            coalesce('/community/' || v_post, '/support'),
            jsonb_build_object('statusPill', 'Removed', 'tone', 'danger'));
  end if;

  -- MOD-3: comment removals were the one moderation action 20260978 didn't audit. Logged here rather than by a
  -- trigger on post_comments, so deleting a post with fifty comments still records one action, not fifty-one.
  insert into public.admin_actions (admin_user_id, action, target_type, target_id, details)
  values (v_uid, 'DELETE', 'post_comments', p_id,
          jsonb_strip_nulls(jsonb_build_object('author_user_id', to_jsonb(v_author), 'post_id', to_jsonb(v_post),
                                               'body_excerpt', to_jsonb(v_label))));

  delete from public.comment_reactions where comment_id = p_id;
  -- Nested replies would otherwise be orphaned behind a removed parent.
  delete from public.post_comments where parent_id = p_id;
  delete from public.post_comments where id = p_id;
end
$function$
;

CREATE OR REPLACE FUNCTION public.admin_delete_post(p_id text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid text := auth.uid()::text;
  v_author text;
  v_label text;
begin
  if v_uid is null or not public.is_admin(v_uid) then raise exception 'NOT_ALLOWED'; end if;

  -- Tell the author before the row goes, so the notification quotes what was removed (MOD-1).
  select author_user_id, coalesce(nullif(title, ''), left(coalesce(body, ''), 60), 'your post')
    into v_author, v_label
    from public.community_posts where id = p_id;
  if v_author is not null then
    insert into public.notifications (user_id, type, title, body, deep_link, metadata)
    values (v_author, 'SYSTEM', 'Your post was removed',
            'STRYT removed "' || v_label || '" because it broke the community rules. Contact support if you think that''s wrong.',
            '/support', jsonb_build_object('statusPill', 'Removed', 'tone', 'danger'));
  end if;

  delete from public.post_comments where post_id = p_id;
  delete from public.post_likes where post_id = p_id;
  delete from public.poll_votes where post_id = p_id;
  delete from public.community_posts where id = p_id;
end
$function$
;

CREATE OR REPLACE FUNCTION public.admin_delivery_overview()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_out jsonb;
begin
  if auth.uid() is null then raise exception 'UNAUTHENTICATED'; end if;
  if not public.is_admin() then raise exception 'NOT_ALLOWED'; end if;

  select jsonb_build_object(
    'active', (select count(*) from public.appointment_deliveries where status in ('ASSIGNED','EN_ROUTE','ARRIVED')),
    'delivered_7d', (select count(*) from public.appointment_deliveries where status = 'DELIVERED' and delivered_at > now() - interval '7 days'),
    'failed_7d', (select count(*) from public.appointment_deliveries where status = 'CANCELLED' and cancelled_at > now() - interval '7 days'),
    'awaiting_rider', (select count(*) from public.appointments a
                        where a.fulfillment_type = 'DELIVERY' and a.status = 'ACCEPTED'
                          and not exists (select 1 from public.appointment_deliveries d
                                           where d.appointment_id = a.id and d.status in ('ASSIGNED','EN_ROUTE','ARRIVED','DELIVERED'))),
    'cash_outstanding', coalesce((select sum(cash_outstanding_amount) from public.appointments
                                   where cash_outstanding_amount > 0 and payment_status is distinct from 'PAID'), 0),
    'cash_unsettled', coalesce((select sum(coalesce(cash_collected_amount, payment_amount, 0)) from public.appointments
                                 where cash_collected_at is not null and cash_settled_at is null), 0),
    'attention', coalesce((
      select jsonb_agg(to_jsonb(y) order by y.since) from (
        select x.* from (
          select d.id as delivery_id, d.appointment_id, d.business_id, b.name as business_name, d.status,
                 case
                   when d.status = 'ASSIGNED' and d.created_at < now() - interval '30 minutes' then 'Not started for 30+ min'
                   when d.status = 'EN_ROUTE' and coalesce(d.position_at, d.started_at) < now() - interval '10 minutes' then 'Location lost for 10+ min'
                   when d.status = 'ARRIVED' and d.arrived_at < now() - interval '20 minutes' then 'At the door for 20+ min'
                 end as issue,
                 d.created_at as since
            from public.appointment_deliveries d
            left join public.businesses b on b.id = d.business_id
           where d.status in ('ASSIGNED','EN_ROUTE','ARRIVED')
        ) x where x.issue is not null order by x.since limit 50
      ) y
    ), '[]'::jsonb)
  ) into v_out;
  return v_out;
end $function$
;

CREATE OR REPLACE FUNCTION public.admin_moderation_remove(p_target_type text, p_target_id text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if not public.is_admin() then
    raise exception 'NOT_ALLOWED';
  end if;
  case p_target_type
    when 'POST'    then perform public.admin_delete_post(p_target_id);
    when 'COMMENT' then perform public.admin_delete_comment(p_target_id);
    when 'STORY'   then delete from public.stories where id = p_target_id;
    when 'REQUEST' then
      perform public.admin_cancel_request(p_target_id);
      update public.requests set hidden_at = coalesce(hidden_at, now()), hidden_reason = 'REMOVED' where id = p_target_id;
    when 'RATING' then
      update public.ratings set hidden_at = coalesce(hidden_at, now()), hidden_reason = 'REMOVED' where id = p_target_id;
    when 'BULK_DEAL' then
      update public.bulk_deals set hidden_at = coalesce(hidden_at, now()), hidden_reason = 'REMOVED' where id = p_target_id;
    else raise exception 'UNSUPPORTED_TARGET';
  end case;
  update public.reports set status = 'ACTION_TAKEN'
    where target_type = p_target_type and target_id = p_target_id and status in ('OPEN', 'REVIEWING');
end
$function$
;

CREATE OR REPLACE FUNCTION public.admin_moderation_restore(p_target_type text, p_target_id text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if not public.is_admin() then
    raise exception 'NOT_ALLOWED';
  end if;
  case p_target_type
    when 'POST'      then update public.community_posts set hidden_at = null, hidden_reason = null where id = p_target_id;
    when 'COMMENT'   then update public.post_comments   set hidden_at = null, hidden_reason = null where id = p_target_id;
    when 'RATING'    then update public.ratings         set hidden_at = null, hidden_reason = null where id = p_target_id;
    when 'REQUEST'   then update public.requests        set hidden_at = null, hidden_reason = null where id = p_target_id;
    when 'STORY'     then update public.stories         set hidden_at = null, hidden_reason = null where id = p_target_id;
    when 'BULK_DEAL' then update public.bulk_deals      set hidden_at = null, hidden_reason = null where id = p_target_id;
    else raise exception 'UNSUPPORTED_TARGET';
  end case;
  update public.reports set status = 'DISMISSED'
    where target_type = p_target_type and target_id = p_target_id and status in ('OPEN', 'REVIEWING');
end
$function$
;

CREATE OR REPLACE FUNCTION public.admin_recent_users()
 RETURNS SETOF users
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if not exists (select 1 from public.users where id = auth.uid()::text and 'admin' = any(roles)) then
    raise exception 'NOT_ADMIN';
  end if;
  return query select * from public.users order by created_at desc limit 30;
end $function$
;

CREATE OR REPLACE FUNCTION public.admin_resolve_agreement_dispute(p_id text, p_resolution text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid text := auth.uid()::text;
  v_agreement public.agreements%rowtype;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;
  if not exists (
    select 1 from public.users u
    where u.id = v_uid and u.roles && array['admin', 'super_admin']::text[]
  ) then raise exception 'ADMIN_REQUIRED'; end if;
  if p_resolution not in ('COMPLETED', 'CANCELLED') then raise exception 'INVALID_RESOLUTION'; end if;

  select * into v_agreement from public.agreements where id = p_id for update;
  if not found then raise exception 'AGREEMENT_NOT_FOUND'; end if;
  if v_agreement.status <> 'DISPUTED' then raise exception 'INVALID_TRANSITION'; end if;

  update public.agreements
  set status = p_resolution::public.agreement_status
  where id = p_id and status = 'DISPUTED';
  if not found then raise exception 'INVALID_TRANSITION'; end if;

  begin
    insert into public.notifications (user_id, type, title, body, deep_link)
    select party_id, 'AGREEMENT', 'Dispute resolved',
      case when p_resolution = 'COMPLETED'
        then 'The disputed agreement was resolved as completed.'
        else 'The disputed agreement was cancelled.' end,
      '/agreement/' || p_id
    from (values (v_agreement.requester_user_id), (v_agreement.responder_user_id)) v(party_id)
    where party_id is not null;
  exception when others then null;
  end;
end
$function$
;

CREATE OR REPLACE FUNCTION public.admin_search_users(term text)
 RETURNS SETOF users
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if not exists (select 1 from public.users where id = auth.uid()::text and 'admin' = any(roles)) then
    raise exception 'NOT_ADMIN';
  end if;
  return query
    select * from public.users
    where name ilike '%' || term || '%'
       or phone ilike '%' || term || '%'
       or email ilike '%' || term || '%'
    limit 20;
end $function$
;

CREATE OR REPLACE FUNCTION public.admin_suspend_user(p_user_id text, p_reason text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_admin  text := (select auth.uid())::text;
  v_reason text := btrim(coalesce(p_reason, ''));
begin
  if v_admin is null or not public.is_admin() then
    raise exception 'NOT_ALLOWED';
  end if;
  if p_user_id is null or p_user_id = v_admin then
    raise exception 'CANNOT_SUSPEND_SELF';
  end if;
  if not exists (select 1 from public.users where id = p_user_id) then
    raise exception 'USER_NOT_FOUND';
  end if;
  if exists (select 1 from public.users where id = p_user_id and roles && array['admin', 'super_admin']::text[]) then
    raise exception 'CANNOT_SUSPEND_ADMIN';
  end if;
  if char_length(v_reason) < 5 or char_length(v_reason) > 500 then
    raise exception 'REASON_REQUIRED';
  end if;

  insert into public.account_suspensions (user_id, reason, suspended_by)
  values (p_user_id, v_reason, v_admin)
  on conflict (user_id) do update
    set reason = excluded.reason, suspended_by = excluded.suspended_by, suspended_at = now();

  -- Auth refuses every sign-in and token refresh while banned_until is in the future. A finite far-future date, not
  -- 'infinity', because the auth server reads this column into a Go time value.
  update auth.users set banned_until = now() + interval '100 years' where id::text = p_user_id;
  delete from auth.sessions where user_id::text = p_user_id;

  update public.reports set status = 'ACTION_TAKEN'
   where target_type = 'USER' and target_id = p_user_id and status in ('OPEN', 'REVIEWING');

  insert into public.admin_actions (admin_user_id, action, target_type, target_id, details)
  values (v_admin, 'SUSPEND', 'users', p_user_id, jsonb_build_object('reason', v_reason));
end
$function$
;

CREATE OR REPLACE FUNCTION public.admin_unsuspend_user(p_user_id text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_admin text := (select auth.uid())::text;
begin
  if v_admin is null or not public.is_admin() then
    raise exception 'NOT_ALLOWED';
  end if;
  delete from public.account_suspensions where user_id = p_user_id;
  if not found then
    raise exception 'NOT_SUSPENDED';
  end if;
  update auth.users set banned_until = null where id::text = p_user_id;
  insert into public.admin_actions (admin_user_id, action, target_type, target_id, details)
  values (v_admin, 'UNSUSPEND', 'users', p_user_id, '{}'::jsonb);
end
$function$
;

CREATE OR REPLACE FUNCTION public.agreement_cancel(p_id text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid text := auth.uid()::text;
  v_agreement public.agreements%rowtype;
  v_other text;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;

  select * into v_agreement from public.agreements where id = p_id for update;
  if not found then raise exception 'AGREEMENT_NOT_FOUND'; end if;

  if v_uid is distinct from v_agreement.requester_user_id
     and v_uid is distinct from v_agreement.responder_user_id
     and not (v_agreement.responder_entity_id is not null and public.has_business_scope(v_agreement.responder_entity_id, v_uid, 'leads'))
     and not public.is_admin(v_uid) then
    raise exception 'NOT_A_PARTY';
  end if;

  if v_agreement.status <> 'ACTIVE' then raise exception 'INVALID_TRANSITION'; end if;
  if coalesce(v_agreement.payment_status, 'UNPAID') not in ('UNPAID', 'REJECTED') then
    raise exception 'PAYMENT_IN_PROGRESS';
  end if;

  update public.agreements set status = 'CANCELLED' where id = p_id and status = 'ACTIVE';
  if not found then raise exception 'INVALID_TRANSITION'; end if;

  update public.requests set status = 'OPEN' where id = v_agreement.request_id;
  update public.proposals set status = 'SUBMITTED'
  where request_id = v_agreement.request_id and status in ('ACCEPTED', 'REJECTED');

  v_other := case when v_uid = v_agreement.requester_user_id
    then v_agreement.responder_user_id else v_agreement.requester_user_id end;
  begin
    insert into public.notifications (user_id, type, title, body, deep_link)
    values (v_other, 'AGREEMENT', 'Agreement cancelled',
      'The agreement for "' || coalesce(v_agreement.request_title, 'your request') || '" was cancelled before payment.',
      '/agreement/' || p_id);
  exception when others then null;
  end;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.agreement_claim_payment(p_id text, p_method text, p_amount integer DEFAULT NULL::integer, p_reference text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid text := auth.uid()::text;
  v_agreement public.agreements%rowtype;
  v_entity_type text;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;
  select * into v_agreement from public.agreements where id = p_id for update;
  if not found then raise exception 'AGREEMENT_NOT_FOUND'; end if;
  if v_uid is distinct from v_agreement.requester_user_id then raise exception 'NOT_REQUESTER'; end if;
  if v_agreement.status <> 'ACTIVE' then raise exception 'INVALID_TRANSITION'; end if;
  if v_agreement.payment_status not in ('UNPAID', 'REJECTED') then raise exception 'PAYMENT_ALREADY_CLAIMED'; end if;
  if p_method not in ('UPI', 'CASH') then raise exception 'INVALID_METHOD'; end if;
  if v_agreement.agreed_price <= 0 then raise exception 'INVALID_AMOUNT'; end if;

  update public.agreements
  set payment_method = p_method,
      payment_status = 'PENDING_CONFIRM',
      payment_amount = agreed_price,
      payment_reference = nullif(left(trim(coalesce(p_reference, '')), 200), '')
  where id = p_id and status = 'ACTIVE'
    and payment_status in ('UNPAID', 'REJECTED');
  if not found then raise exception 'PAYMENT_ALREADY_CLAIMED'; end if;

  v_entity_type := case when v_agreement.responder_type in ('business', 'provider') then upper(v_agreement.responder_type) else null end;

  begin
    insert into public.notifications (
      user_id,
      type,
      title,
      body,
      deep_link,
      metadata,
      entity_type,
      entity_id
    ) values (
      v_agreement.responder_user_id,
      'AGREEMENT',
      'Payment claim to verify',
      'The requester says they paid ₹' || v_agreement.agreed_price::text
        || ' for "' || left(coalesce(v_agreement.request_title, 'this agreement'), 60) || '" — confirm or reject.',
      '/agreement/' || p_id,
      jsonb_build_object(
        'agreementId', p_id,
        'amount', v_agreement.agreed_price,
        'amountLabel', 'Claimed',
        'paymentMethod', p_method,
        'paymentRef', p_reference,
        'statusPill', 'Verify Payment',
        'tone', 'warning',
        'actions', jsonb_build_array('CONFIRM_PAYMENT', 'REJECT_PAYMENT', 'VIEW_AGREEMENT')
      ),
      v_entity_type,
      v_agreement.responder_entity_id
    );
  exception when others then null;
  end;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.agreement_complete(p_id text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_uid text := auth.uid()::text; v_agreement public.agreements%rowtype;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;
  select * into v_agreement from public.agreements where id = p_id for update;
  if not found then raise exception 'AGREEMENT_NOT_FOUND'; end if;
  if v_uid is distinct from v_agreement.requester_user_id then raise exception 'NOT_REQUESTER'; end if;
  if v_agreement.status <> 'REVIEW' then raise exception 'INVALID_TRANSITION'; end if;
  update public.agreements set status = 'COMPLETED'
  where id = p_id and status = 'REVIEW';
  if not found then raise exception 'INVALID_TRANSITION'; end if;
end $function$
;

CREATE OR REPLACE FUNCTION public.agreement_confirm(p_id text)
 RETURNS agreements
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid text := auth.uid()::text;
  v_agreement public.agreements%rowtype;
  v_other text;
  v_was_confirmed boolean;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;

  select * into v_agreement from public.agreements
  where id = p_id for update;
  if not found then raise exception 'AGREEMENT_NOT_FOUND'; end if;
  if v_agreement.status <> 'PENDING' then raise exception 'INVALID_TRANSITION'; end if;
  if v_agreement.created_at is not null
     and v_agreement.created_at <= now() - interval '12 hours' then
    raise exception 'AGREEMENT_EXPIRED';
  end if;

  if v_uid = v_agreement.requester_user_id then
    v_was_confirmed := coalesce(v_agreement.requester_confirmed, false);
    v_other := v_agreement.responder_user_id;
    update public.agreements set requester_confirmed = true where id = p_id;
  elsif v_uid = v_agreement.responder_user_id
        or (v_agreement.responder_entity_id is not null and public.has_business_scope(v_agreement.responder_entity_id, v_uid, 'leads'))
        or (v_agreement.responder_type = 'provider' and exists(select 1 from public.providers p where p.id = v_agreement.responder_entity_id and p.user_id = v_uid))
        or public.is_admin(v_uid) then
    v_was_confirmed := coalesce(v_agreement.responder_confirmed, false);
    v_other := v_agreement.requester_user_id;
    update public.agreements set responder_confirmed = true where id = p_id;
  else
    raise exception 'NOT_A_PARTY';
  end if;

  update public.agreements
  set status = 'ACTIVE'
  where id = p_id
    and coalesce(requester_confirmed, false)
    and coalesce(responder_confirmed, false);

  select * into v_agreement from public.agreements where id = p_id;

  if not v_was_confirmed and v_agreement.status = 'PENDING' and v_other is not null then
    begin
      insert into public.notifications (user_id, type, title, body, deep_link)
      values (v_other, 'AGREEMENT', 'Confirm within 12 hours',
        'The other side confirmed — confirm now or this agreement will auto-cancel.',
        '/agreement/' || p_id);
    exception when others then null;
    end;
  end if;

  return v_agreement;
end
$function$
;

CREATE OR REPLACE FUNCTION public.agreement_confirm_payment(p_id text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid text := auth.uid()::text;
  v_agreement public.agreements%rowtype;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;
  select * into v_agreement from public.agreements where id = p_id for update;
  if not found then raise exception 'AGREEMENT_NOT_FOUND'; end if;
  if v_uid is distinct from v_agreement.responder_user_id
     and not (v_agreement.responder_entity_id is not null and public.has_business_scope(v_agreement.responder_entity_id, v_uid, 'leads'))
     and not public.is_admin(v_uid) then
    raise exception 'NOT_RESPONDER';
  end if;
  if v_agreement.status <> 'ACTIVE' or v_agreement.payment_status <> 'PENDING_CONFIRM' then
    raise exception 'INVALID_TRANSITION';
  end if;

  update public.agreements
  set payment_status = 'PAID', status = 'DEPOSIT_PAID'
  where id = p_id and status = 'ACTIVE' and payment_status = 'PENDING_CONFIRM';
  if not found then raise exception 'INVALID_TRANSITION'; end if;

  begin
    insert into public.notifications (
      user_id,
      type,
      title,
      body,
      deep_link,
      metadata
    ) values (
      v_agreement.requester_user_id,
      'AGREEMENT',
      'Payment confirmed ✓',
      'Your payment for "' || left(coalesce(v_agreement.request_title, 'this agreement'), 60) || '" was confirmed.',
      '/agreement/' || p_id,
      jsonb_build_object(
        'agreementId', p_id,
        'amount', v_agreement.agreed_price,
        'amountLabel', 'Paid',
        'statusPill', 'Payment Confirmed ✓',
        'tone', 'success',
        'actions', jsonb_build_array('VIEW_AGREEMENT')
      )
    );
  exception when others then null;
  end;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.agreement_create_tracking_token(p_id text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid text := auth.uid()::text;
  v_agreement public.agreements%rowtype;
  v_token uuid;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;

  select * into v_agreement from public.agreements where id = p_id for update;
  if not found then raise exception 'AGREEMENT_NOT_FOUND'; end if;
  if v_uid is distinct from v_agreement.requester_user_id then raise exception 'NOT_REQUESTER'; end if;
  if v_agreement.status <> 'IN_PROGRESS' then raise exception 'INVALID_TRANSITION'; end if;

  if v_agreement.tracking_token is not null
     and exists (select 1 from public.tracking_tokens t
                 where t.id = v_agreement.tracking_token and t.expires_at > now()) then
    return v_agreement.tracking_token;
  end if;

  insert into public.tracking_tokens (agreement_id, expires_at)
  values (p_id, now() + interval '4 hours')
  returning id into v_token;

  update public.agreements set tracking_token = v_token where id = p_id;
  return v_token;
end
$function$
;

CREATE OR REPLACE FUNCTION public.agreement_dispute(p_id text, p_reason text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid text := auth.uid()::text;
  v_ag public.agreements%rowtype;
  v_other text;
begin
  select * into v_ag from public.agreements where id = p_id;
  if not found then raise exception 'AGREEMENT_NOT_FOUND'; end if;

  if v_uid not in (v_ag.requester_user_id, v_ag.responder_user_id)
     and not (v_ag.responder_entity_id is not null and public.has_business_scope(v_ag.responder_entity_id, v_uid, 'leads'))
     and not public.is_admin(v_uid) then
    raise exception 'NOT_A_PARTY';
  end if;

  if v_ag.status not in ('IN_PROGRESS', 'REVIEW', 'DEPOSIT_PAID', 'ACTIVE') then
    raise exception 'INVALID_TRANSITION';
  end if;

  update public.agreements set status = 'DISPUTED', dispute_reason = p_reason where id = p_id;

  v_other := case when v_uid = v_ag.requester_user_id then v_ag.responder_user_id else v_ag.requester_user_id end;
  begin
    insert into public.notifications (user_id, type, title, body, deep_link)
    values (v_other, 'AGREEMENT', 'Dispute raised on agreement',
      'A dispute was raised on "' || left(coalesce(v_ag.request_title, 'this agreement'), 60) || '". Reason: ' || left(coalesce(p_reason, 'None stated'), 80),
      '/agreement/' || p_id);
  exception when others then null;
  end;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.agreement_reject_payment(p_id text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid text := auth.uid()::text;
  v_agreement public.agreements%rowtype;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;
  select * into v_agreement from public.agreements where id = p_id for update;
  if not found then raise exception 'AGREEMENT_NOT_FOUND'; end if;
  if v_uid is distinct from v_agreement.responder_user_id
     and not (v_agreement.responder_entity_id is not null and public.has_business_scope(v_agreement.responder_entity_id, v_uid, 'leads'))
     and not public.is_admin(v_uid) then
    raise exception 'NOT_RESPONDER';
  end if;
  if v_agreement.status <> 'ACTIVE' or v_agreement.payment_status <> 'PENDING_CONFIRM' then
    raise exception 'INVALID_TRANSITION';
  end if;

  update public.agreements set payment_status = 'REJECTED'
  where id = p_id and status = 'ACTIVE' and payment_status = 'PENDING_CONFIRM';
  if not found then raise exception 'INVALID_TRANSITION'; end if;

  begin
    insert into public.notifications (
      user_id,
      type,
      title,
      body,
      deep_link,
      metadata
    ) values (
      v_agreement.requester_user_id,
      'AGREEMENT',
      'Payment not verified',
      'Your payment claim for "' || left(coalesce(v_agreement.request_title, 'this agreement'), 60) || '" was not verified. Please try again.',
      '/agreement/' || p_id,
      jsonb_build_object(
        'agreementId', p_id,
        'amount', v_agreement.agreed_price,
        'amountLabel', 'Due',
        'statusPill', 'Payment Rejected',
        'tone', 'danger',
        'actions', jsonb_build_array('PAY', 'VIEW_AGREEMENT')
      )
    );
  exception when others then null;
  end;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.agreement_start_work(p_id text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid text := auth.uid()::text;
  v_ag public.agreements%rowtype;
begin
  select * into v_ag from public.agreements where id = p_id;
  if not found then raise exception 'AGREEMENT_NOT_FOUND'; end if;

  if v_uid is distinct from v_ag.responder_user_id
     and not (v_ag.responder_entity_id is not null and public.has_business_scope(v_ag.responder_entity_id, v_uid, 'leads'))
     and not public.is_admin(v_uid) then
    raise exception 'NOT_RESPONDER';
  end if;

  if v_ag.status <> 'DEPOSIT_PAID' then raise exception 'INVALID_TRANSITION'; end if;
  update public.agreements set status = 'IN_PROGRESS' where id = p_id;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.agreement_submit_review(p_id text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid text := auth.uid()::text;
  v_ag public.agreements%rowtype;
begin
  select * into v_ag from public.agreements where id = p_id;
  if not found then raise exception 'AGREEMENT_NOT_FOUND'; end if;

  if v_uid is distinct from v_ag.responder_user_id
     and not (v_ag.responder_entity_id is not null and public.has_business_scope(v_ag.responder_entity_id, v_uid, 'leads'))
     and not public.is_admin(v_uid) then
    raise exception 'NOT_RESPONDER';
  end if;

  if v_ag.status <> 'IN_PROGRESS' then raise exception 'INVALID_TRANSITION'; end if;
  update public.agreements set status = 'REVIEW' where id = p_id;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.agreement_update_live_status(p_id text, p_status text, p_lat double precision DEFAULT NULL::double precision, p_lng double precision DEFAULT NULL::double precision)
 RETURNS agreements
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid text := auth.uid()::text;
  v_agreement public.agreements%rowtype;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;
  if p_status not in ('CONFIRMED', 'LEAVING', 'ON_THE_WAY', 'ARRIVED', 'WORKING', 'DONE') then
    raise exception 'INVALID_LIVE_STATUS';
  end if;
  if p_lat is not null and (p_lat < -90 or p_lat > 90) then raise exception 'INVALID_LATITUDE'; end if;
  if p_lng is not null and (p_lng < -180 or p_lng > 180) then raise exception 'INVALID_LONGITUDE'; end if;

  select * into v_agreement from public.agreements where id = p_id for update;
  if not found then raise exception 'AGREEMENT_NOT_FOUND'; end if;
  if v_uid is distinct from v_agreement.responder_user_id then raise exception 'NOT_RESPONDER'; end if;
  if v_agreement.status <> 'IN_PROGRESS' then raise exception 'INVALID_TRANSITION'; end if;

  update public.agreements
  set live_status = p_status,
      provider_lat = coalesce(p_lat, provider_lat),
      provider_lng = coalesce(p_lng, provider_lng)
  where id = p_id and status = 'IN_PROGRESS'
  returning * into v_agreement;
  if not found then raise exception 'INVALID_TRANSITION'; end if;
  return v_agreement;
end
$function$
;

CREATE OR REPLACE FUNCTION public.aliases_available(p_aliases text[])
 RETURNS TABLE(alias text, available boolean)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select
    t.candidate as alias,
    not exists (
      select 1
        from public.users u
       where lower(u.alias) = lower(t.candidate)
         and u.alias is not null
         and u.alias <> ''
         and u.id <> coalesce(auth.uid()::text, '')
    ) as available
  from unnest(p_aliases) as t(candidate)
  limit 10;
$function$
;

CREATE OR REPLACE FUNCTION public.analytics_access_sessions_aiu()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if new.status <> 'ACTIVE' or (tg_op = 'UPDATE' and old.status = 'ACTIVE') then
    return null;
  end if;
  -- A returning team member signing in again is not an addition.
  if exists (
    select 1 from public.business_access_sessions s
    where s.business_id = new.business_id and s.grantee_user_id = new.grantee_user_id and s.id <> new.id
      and s.status in ('ACTIVE', 'EXPIRED', 'REVOKED')
  ) then
    return null;
  end if;

  perform public.emit_event('team_member_added', jsonb_build_object(
    'access_level', lower(new.access_level),
    'scope_count', coalesce(cardinality(new.scopes), 0),
    'team_member_count', (select count(distinct s.grantee_user_id) from public.business_access_sessions s
                           where s.business_id = new.business_id and s.status = 'ACTIVE')),
    'business', new.business_id, public.analytics_actor_role('business', new.business_id));
  return null;
end
$function$
;

CREATE OR REPLACE FUNCTION public.analytics_actor_role(p_seller_type text, p_seller_id text)
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select case
    when auth.uid() is null then 'system'
    when p_seller_type = 'business' and exists (
      select 1 from public.businesses b where b.id = p_seller_id and b.owner_user_id = (select auth.uid())::text) then 'seller'
    when p_seller_type = 'provider' and exists (
      select 1 from public.providers p where p.id = p_seller_id and p.user_id = (select auth.uid())::text) then 'seller'
    when p_seller_type = 'business' and public.has_business_access(p_seller_id, (select auth.uid())::text) then 'staff'
    else 'customer'
  end
$function$
;

CREATE OR REPLACE FUNCTION public.analytics_agreements_aiu()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_type text := case when new.responder_type in ('business', 'provider') then new.responder_type end;
  v_id   text := case when new.responder_type in ('business', 'provider') then new.responder_entity_id end;
  v_req  record;
begin
  select r.category_id, r.fulfillment_type, r.created_at into v_req from public.requests r where r.id = new.request_id;

  if tg_op = 'INSERT' then
    -- accept_proposal and accept_proposal_counter both create the agreement, so this covers both paths.
    perform public.emit_event('proposal_accepted', jsonb_build_object(
      'proposal_id', new.proposal_id,
      'request_id', new.request_id,
      'agreement_id', new.id,
      -- accept_proposal_counter writes the counter amount as agreed_price; accept_proposal writes the proposal price.
      'is_via_counter', new.agreed_price is distinct from (select p.price from public.proposals p where p.id = new.proposal_id),
      'proposal_count', (select count(*) from public.proposals p where p.request_id = new.request_id)),
      v_type, v_id, 'customer');
    return null;
  end if;

  if new.status is not distinct from old.status then
    return null;
  end if;

  if new.status = 'COMPLETED' then
    perform public.emit_event('deal_completed', jsonb_build_object(
      'deal_type', 'request',
      'deal_id', new.id,
      'customer_id', new.requester_user_id,
      'category_id', v_req.category_id,
      'fulfillment_type', v_req.fulfillment_type,
      'deal_value', coalesce(new.payment_amount, new.agreed_price),
      'minutes_to_complete', public.analytics_minutes_since(v_req.created_at),
      'is_repeat_customer', exists (
        select 1 from public.agreements a
        where a.requester_user_id = new.requester_user_id
          and coalesce(a.responder_entity_id, a.responder_user_id) = coalesce(new.responder_entity_id, new.responder_user_id)
          and a.status = 'COMPLETED' and a.id <> new.id)),
      v_type, v_id, public.analytics_actor_role(v_type, v_id));
  elsif new.status = 'DISPUTED' then
    perform public.emit_event('dispute_opened', jsonb_build_object(
      'agreement_id', new.id,
      'disputed_from_status', old.status::text),
      v_type, v_id, public.analytics_actor_role(v_type, v_id));
  elsif new.status = 'CANCELLED' then
    perform public.emit_event('agreement_cancelled', jsonb_build_object(
      'agreement_id', new.id,
      'cancelled_from_status', old.status::text,
      -- No session means a sweep: the only one that cancels agreements is the confirmation timeout.
      'cancel_reason', case
        when auth.uid() is null then 'confirmation_timeout'
        when exists (select 1 from public.users u
                      where u.id = (select auth.uid())::text and u.roles && array['admin', 'super_admin']::text[]) then 'admin'
        else 'user_cancelled' end),
      v_type, v_id, public.analytics_actor_role(v_type, v_id));
  end if;
  return null;
end
$function$
;

CREATE OR REPLACE FUNCTION public.analytics_appointments_aiu()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_type text := lower(new.target_type);   -- BUSINESS / PROVIDER → business / provider
  v_role text := public.analytics_actor_role(lower(new.target_type), new.target_id);
  v_delivery_id text;
begin
  if tg_op = 'INSERT' then
    perform public.emit_event('booking_created', jsonb_build_object(
      'booking_id', new.id,
      'booking_type', 'appointment',
      'fulfillment_type', new.fulfillment_type),
      v_type, new.target_id, v_role);
    return null;
  end if;

  if new.status is distinct from old.status and new.status = 'COMPLETED' then
    perform public.emit_event('deal_completed', jsonb_build_object(
      'deal_type', 'appointment',
      'deal_id', new.id,
      'customer_id', new.customer_user_id,
      'category_id', case v_type
        when 'business' then (select b.category_id from public.businesses b where b.id = new.target_id)
        else (select p.category_id from public.providers p where p.id = new.target_id) end,
      'fulfillment_type', new.fulfillment_type,
      'deal_value', coalesce(new.payment_amount, new.package_price)::integer,
      'minutes_to_complete', public.analytics_minutes_since(new.created_at),
      'is_repeat_customer', exists (
        select 1 from public.appointments a
        where a.customer_user_id = new.customer_user_id and a.target_id = new.target_id
          and a.status = 'COMPLETED' and a.id <> new.id)),
      v_type, new.target_id, v_role);
  elsif new.status is distinct from old.status and new.status in ('REJECTED', 'CANCELLED', 'NO_SHOW') then
    perform public.emit_event('booking_cancelled', jsonb_build_object(
      'booking_id', new.id,
      'booking_type', 'appointment',
      'outcome', lower(new.status),
      'cancelled_by', lower(new.cancelled_by),            -- customer / owner / system; null when not recorded
      'fulfillment_type', new.fulfillment_type),
      v_type, new.target_id, v_role);
  end if;

  -- Packed (mark_order_ready). Only delivery orders enter the delivery funnel; a pickup order being ready is not one.
  if new.ready_at is not null and old.ready_at is null and new.fulfillment_type = 'DELIVERY' then
    select d.id into v_delivery_id from public.appointment_deliveries d
     where d.appointment_id = new.id order by d.created_at desc limit 1;
    perform public.emit_event('delivery_status_changed', jsonb_build_object(
      'booking_id', new.id,
      'delivery_id', v_delivery_id,
      'status', 'packed'),
      v_type, new.target_id, v_role);
  end if;

  -- Cash taken at the door (delivery_collect_cash).
  if new.cash_collected_at is not null and old.cash_collected_at is null then
    select d.id into v_delivery_id from public.appointment_deliveries d
     where d.appointment_id = new.id order by d.created_at desc limit 1;
    perform public.emit_event('delivery_cash_collected', jsonb_build_object(
      'delivery_id', v_delivery_id),
      v_type, new.target_id, v_role);
  end if;

  return null;
end
$function$
;

CREATE OR REPLACE FUNCTION public.analytics_businesses_aiu()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if tg_op = 'INSERT' then
    perform public.emit_event('seller_created', jsonb_build_object(
      'category_id', new.category_id,
      'is_first_seller_for_user',
        not exists (select 1 from public.businesses b where b.owner_user_id = new.owner_user_id and b.id <> new.id)
        and not exists (select 1 from public.providers p where p.user_id = new.owner_user_id)),
      'business', new.id, 'seller');
    return null;
  end if;

  if new.verification_status = 'APPROVED' and old.verification_status is distinct from 'APPROVED' then
    perform public.emit_event('seller_verified', jsonb_build_object(
      'days_since_created', floor(extract(epoch from (now() - new.created_at)) / 86400)::integer),
      'business', new.id, 'system');
  end if;
  return null;
end
$function$
;

CREATE OR REPLACE FUNCTION public.analytics_community_posts_ai()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_type text := case when new.author_type in ('business', 'provider') then new.author_type end;
  v_id   text := case when new.author_type in ('business', 'provider') then new.author_ref_id end;
begin
  -- Never the title, body, media, area or coordinates.
  perform public.emit_event('community_post_created', jsonb_build_object(
    'post_id', new.id,
    'post_type', new.type,
    'author_type', coalesce(new.author_type, 'user'),
    'has_media', coalesce(cardinality(new.media), 0) > 0 or new.image is not null),
    v_type, v_id,
    case when v_type is null then 'customer' else public.analytics_actor_role(v_type, v_id) end);
  return null;
end
$function$
;

CREATE OR REPLACE FUNCTION public.analytics_conversations_ai()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_type text := case when new.subject_type in ('business', 'provider') then new.subject_type end;
  v_id   text := case when new.subject_type in ('business', 'provider') then new.subject_id end;
begin
  -- Never subject_name, subject_avatar or the message preview.
  perform public.emit_event('conversation_started', jsonb_build_object(
    'conversation_id', new.id,
    'subject_type', new.subject_type),
    v_type, v_id,
    case when v_type is null then 'customer' else public.analytics_actor_role(v_type, v_id) end);
  return null;
end
$function$
;

CREATE OR REPLACE FUNCTION public.analytics_deliveries_aiu()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_role   text := public.analytics_actor_role('business', new.business_id);
  v_base   jsonb := jsonb_build_object('delivery_id', new.id, 'booking_id', new.appointment_id);
  v_status text;
begin
  if tg_op = 'INSERT' then
    if new.status = 'ASSIGNED' then
      perform public.emit_event('delivery_status_changed', v_base || jsonb_build_object(
        'status', 'assigned',
        'assignment_type', case when new.batch_id is null then 'single' else 'run' end,
        'batch_id', new.batch_id),
        'business', new.business_id, v_role);
    end if;
    return null;
  end if;

  -- cancel_delivery: the delivery failed, with the rider's or owner's categorical reason (never the free-text note).
  if new.status = 'CANCELLED' and old.status is distinct from 'CANCELLED' then
    perform public.emit_event('delivery_status_changed', v_base || jsonb_build_object(
      'status', 'failed',
      'failure_reason', new.cancel_reason,
      'previous_status', lower(old.status)),
      'business', new.business_id, v_role);
    return null;
  end if;

  -- assign_delivery reusing the row: a fresh assignment or a reassignment to another rider.
  if new.status = 'ASSIGNED'
     and (old.status is distinct from 'ASSIGNED' or new.agent_user_id is distinct from old.agent_user_id) then
    perform public.emit_event('delivery_status_changed', v_base || jsonb_build_object(
      'status', 'assigned',
      'assignment_type', case when new.batch_id is null then 'single' else 'run' end,
      'batch_id', new.batch_id,
      'previous_status', lower(old.status)),
      'business', new.business_id, v_role);
  end if;

  if new.picked_up_at is not null and old.picked_up_at is null then
    perform public.emit_event('delivery_status_changed', v_base || jsonb_build_object('status', 'picked_up'),
      'business', new.business_id, v_role);
  end if;

  if new.live_status is distinct from old.live_status and new.live_status is not null then
    v_status := case new.live_status
      when 'LEAVING' then 'leaving'
      when 'ON_THE_WAY' then 'on_the_way'
      when 'ARRIVED' then 'arrived'
      when 'DONE' then 'delivered' end;
    if v_status is not null then
      perform public.emit_event('delivery_status_changed', v_base || jsonb_build_object(
        'status', v_status,
        'previous_status', lower(old.live_status)),
        'business', new.business_id, v_role);
    end if;
  end if;

  return null;
end
$function$
;

CREATE OR REPLACE FUNCTION public.analytics_minutes_since(p_from timestamp with time zone)
 RETURNS integer
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  select case when p_from is null then null
              else greatest(0, floor(extract(epoch from (now() - p_from)) / 60))::integer end
$function$
;

CREATE OR REPLACE FUNCTION public.analytics_proposals_ai()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_type text := case when new.responder_type in ('business', 'provider') then new.responder_type end;
  v_id   text := case when new.responder_type in ('business', 'provider') then new.responder_entity_id end;
begin
  perform public.emit_event('proposal_created', jsonb_build_object(
    'proposal_id', new.id,
    'request_id', new.request_id,
    'is_first_proposal', not exists (
      select 1 from public.proposals p where p.request_id = new.request_id and p.id <> new.id),
    -- Never the price or the message: one is a seller's commercially sensitive quote, the other is free text.
    'minutes_since_request', public.analytics_minutes_since(
      (select r.created_at from public.requests r where r.id = new.request_id))),
    v_type, v_id,
    -- An individual answering as themselves has no seller entity but is still the selling side.
    case when v_type is null then 'seller' else public.analytics_actor_role(v_type, v_id) end);
  return null;
end
$function$
;

CREATE OR REPLACE FUNCTION public.analytics_providers_aiu()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if tg_op = 'INSERT' then
    perform public.emit_event('seller_created', jsonb_build_object(
      'category_id', new.category_id,
      'is_first_seller_for_user',
        not exists (select 1 from public.providers p where p.user_id = new.user_id and p.id <> new.id)
        and not exists (select 1 from public.businesses b where b.owner_user_id = new.user_id)),
      'provider', new.id, 'seller');
    return null;
  end if;

  if new.verification_status = 'APPROVED' and old.verification_status is distinct from 'APPROVED' then
    perform public.emit_event('seller_verified', jsonb_build_object(
      'days_since_created', floor(extract(epoch from (now() - new.created_at)) / 86400)::integer),
      'provider', new.id, 'system');
  end if;
  return null;
end
$function$
;

CREATE OR REPLACE FUNCTION public.analytics_queue_tokens_aiu()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_role text := public.analytics_actor_role('business', new.business_id);
begin
  if tg_op = 'INSERT' then
    perform public.emit_event('booking_created', jsonb_build_object(
      'booking_id', new.id::text,
      'booking_type', 'queue'),
      'business', new.business_id, v_role);
    return null;
  end if;

  if new.status is not distinct from old.status then
    return null;
  end if;

  if new.status = 'SERVED' then
    perform public.emit_event('deal_completed', jsonb_build_object(
      'deal_type', 'queue',
      'deal_id', new.id::text,
      'customer_id', new.customer_user_id,          -- null for a walk-in guest
      'category_id', (select b.category_id from public.businesses b where b.id = new.business_id),
      'deal_value', new.payment_amount,
      'minutes_to_complete', public.analytics_minutes_since(new.created_at),
      'is_repeat_customer', new.customer_user_id is not null and exists (
        select 1 from public.queue_tokens q
        where q.customer_user_id = new.customer_user_id and q.business_id = new.business_id
          and q.status = 'SERVED' and q.id <> new.id)),
      'business', new.business_id, v_role);
  elsif new.status in ('LEFT', 'EXPIRED') then
    perform public.emit_event('booking_cancelled', jsonb_build_object(
      'booking_id', new.id::text,
      'booking_type', 'queue',
      'outcome', lower(new.status)),
      'business', new.business_id, v_role);
  end if;
  return null;
end
$function$
;

CREATE OR REPLACE FUNCTION public.analytics_ratings_ai()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_type text := case upper(new.ratee_type) when 'BUSINESS' then 'business' when 'PROVIDER' then 'provider' end;
begin
  perform public.emit_event('review_left', jsonb_build_object(
    'rating_id', new.id,
    'ratee_type', lower(new.ratee_type),
    'rating', new.rating,
    'has_comment', coalesce(btrim(new.comment), '') <> '',
    'has_tip', coalesce(new.tip, 0) > 0),
    v_type, case when v_type is not null then new.ratee_id end, 'customer');
  return null;
end
$function$
;

CREATE OR REPLACE FUNCTION public.analytics_requests_ai()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  perform public.emit_event('request_created', jsonb_build_object(
    'request_id', new.id,
    'category_id', new.category_id,
    'is_bulk', new.bulk_price_per_unit is not null),
    null, null, 'customer');
  return null;
end
$function$
;

CREATE OR REPLACE FUNCTION public.appointment_accept_with_eta(p_id text, p_eta_text text)
 RETURNS appointments
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid text := auth.uid()::text;
  v_apt public.appointments%rowtype;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;
  select * into v_apt from public.appointments where id = p_id for update;
  if not found then raise exception 'APPOINTMENT_NOT_FOUND'; end if;
  if v_apt.target_type <> 'BUSINESS'
     or not public.has_business_scope(v_apt.target_id, v_uid, 'appointments') then
    raise exception 'NOT_ALLOWED';
  end if;
  if v_apt.status <> 'PENDING' then raise exception 'INVALID_TRANSITION'; end if;

  -- Set the ETA and the status in one UPDATE so the AFTER trigger sees both and
  -- can put the ETA in its message. No notification inserted here — doing so
  -- duplicated the trigger's.
  update public.appointments
     set status = 'ACCEPTED',
         delivery_eta_text = nullif(trim(coalesce(p_eta_text, '')), '')
   where id = p_id returning * into v_apt;

  return v_apt;
end $function$
;

CREATE OR REPLACE FUNCTION public.appointment_claim_payment(p_id text, p_method text, p_amount numeric DEFAULT NULL::numeric, p_reference text DEFAULT NULL::text, p_client_claim_id uuid DEFAULT NULL::uuid)
 RETURNS appointments
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid text := auth.uid()::text;
  v_appointment public.appointments%rowtype;
  v_total numeric;
  v_amount numeric;
  v_quoted numeric;
  v_deposit_pct integer;
  v_deposit_min numeric;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;
  if p_method not in ('UPI', 'CASH') then raise exception 'INVALID_METHOD'; end if;

  select * into v_appointment from public.appointments where id = p_id for update;
  if not found then raise exception 'APPOINTMENT_NOT_FOUND'; end if;
  if v_appointment.customer_user_id is distinct from v_uid or v_appointment.is_walk_in then
    raise exception 'NOT_CUSTOMER';
  end if;
  if v_appointment.target_owner_user_id = v_uid then
    raise exception 'OWNER_CANNOT_SELF_PAY';
  end if;

  if p_client_claim_id is not null and v_appointment.client_claim_id is not distinct from p_client_claim_id
     and v_appointment.payment_status in ('PENDING_CONFIRM', 'PAID')
     and v_appointment.payment_method = p_method then
    return v_appointment;
  end if;

  if v_appointment.status not in ('PENDING', 'ACCEPTED', 'COMPLETED') then
    raise exception 'INVALID_TRANSITION';
  end if;
  if v_appointment.payment_status not in ('UNPAID', 'REJECTED') then
    raise exception 'PAYMENT_ALREADY_CLAIMED';
  end if;

  v_total := case
    when v_appointment.package_price is null then p_amount
    else v_appointment.package_price + coalesce(v_appointment.delivery_fee, 0)
  end;
  if v_total is null or v_total <= 0 then raise exception 'INVALID_AMOUNT'; end if;
  v_amount := v_total;

  if v_appointment.target_type = 'BUSINESS' and p_amount is not null and p_amount > 0 and p_amount < v_total then
    select b.deposit_percent into v_deposit_pct from public.businesses b where b.id = v_appointment.target_id;
    if v_deposit_pct between 1 and 99 then
      v_deposit_min := round(v_total * v_deposit_pct / 100.0);
      if p_amount >= v_deposit_min then v_amount := p_amount; end if;
    end if;
  end if;

  select amount into v_quoted from public.appointment_payment_quotes where appointment_id = p_id;
  if found then
    if p_amount is distinct from v_quoted then raise exception 'PAYMENT_QUOTE_MISMATCH'; end if;
    v_amount := v_quoted;
  end if;

  update public.appointments
     set payment_method = p_method,
         payment_status = 'PENDING_CONFIRM',
         payment_amount = v_amount,
         payment_reference = nullif(left(trim(coalesce(p_reference, '')), 200), ''),
         client_claim_id = coalesce(p_client_claim_id, client_claim_id)
   where id = p_id and payment_status in ('UNPAID', 'REJECTED')
   returning * into v_appointment;
  if not found then raise exception 'PAYMENT_ALREADY_CLAIMED'; end if;
  delete from public.appointment_payment_quotes where appointment_id = p_id;
  return v_appointment;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.appointment_confirm_payment(p_id text)
 RETURNS appointments
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid text := auth.uid()::text;
  v_appointment public.appointments%rowtype;
  v_allowed boolean;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;
  select * into v_appointment from public.appointments where id = p_id for update;
  if not found then raise exception 'APPOINTMENT_NOT_FOUND'; end if;

  v_allowed := v_appointment.target_owner_user_id = v_uid
    or (v_appointment.target_type = 'BUSINESS'
        and public.has_business_scope(v_appointment.target_id, v_uid, 'appointments'));
  if not v_allowed then raise exception 'NOT_TARGET_MANAGER'; end if;
  if v_appointment.payment_status <> 'PENDING_CONFIRM' then raise exception 'INVALID_TRANSITION'; end if;

  update public.appointments set payment_status = 'PAID'
  where id = p_id and payment_status = 'PENDING_CONFIRM'
  returning * into v_appointment;
  if not found then raise exception 'INVALID_TRANSITION'; end if;
  return v_appointment;
end
$function$
;

CREATE OR REPLACE FUNCTION public.appointment_create(p_target_type text, p_target_id text, p_scheduled_for timestamp with time zone, p_date_label text, p_time_label text, p_notes text DEFAULT NULL::text, p_photo_url text DEFAULT NULL::text, p_package_id text DEFAULT NULL::text, p_package_name text DEFAULT NULL::text, p_package_price numeric DEFAULT NULL::numeric, p_items jsonb DEFAULT NULL::jsonb, p_fulfillment_type text DEFAULT 'IN_STORE'::text, p_delivery_address_line text DEFAULT NULL::text, p_delivery_lat double precision DEFAULT NULL::double precision, p_delivery_lng double precision DEFAULT NULL::double precision, p_requested_delivery_window text DEFAULT NULL::text, p_party_size integer DEFAULT 1, p_target_package_key text DEFAULT NULL::text, p_asap boolean DEFAULT false)
 RETURNS appointments
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid text := auth.uid()::text;
  v_owner text; v_target_name text; v_target_avatar text;
  v_status text; v_owner_enabled boolean; v_deleted_at timestamptz;
  v_caps jsonb;
  v_customer_name text; v_customer_avatar text;
  v_appointment public.appointments%rowtype;
  v_items jsonb := p_items;
  v_delivery_ok boolean;
  v_accepting boolean;
  v_target_lat double precision;
  v_target_lng double precision;
  v_own_radius double precision;
  v_delivery_radius double precision;
  v_fee_setting integer;
  v_free_above integer;
  v_min_order integer;
  v_prep integer;
  v_radius double precision;
  v_cust_lat double precision;
  v_cust_lng double precision;
  v_distance_km double precision;
  v_is_out_of_range boolean := false;
  v_subtotal numeric := 0;
  v_fee integer := 0;
  v_scheduled timestamptz := p_scheduled_for;
  v_date_label text := p_date_label;
  v_time_label text := p_time_label;
  v_asap boolean := coalesce(p_asap, false);
  v_hours text;
  v_manual boolean;
  v_until timestamptz;
  v_open_all integer;
  v_open_here integer;
  v_package_price numeric := p_package_price;
  v_priced jsonb;
  v_missing boolean;
  v_unavailable boolean;
  v_bad_qty boolean;
  v_priced_total numeric;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;
  if p_target_type not in ('BUSINESS', 'PROVIDER') then raise exception 'INVALID_TARGET_TYPE'; end if;
  if p_fulfillment_type not in ('IN_STORE', 'DELIVERY') then raise exception 'INVALID_FULFILLMENT_TYPE'; end if;
  if v_asap and p_fulfillment_type <> 'DELIVERY' then raise exception 'ASAP_REQUIRES_DELIVERY'; end if;
  if not v_asap and (p_scheduled_for is null or p_scheduled_for <= now()) then raise exception 'INVALID_APPOINTMENT_TIME'; end if;
  if p_fulfillment_type = 'DELIVERY' and (p_delivery_lat is null or p_delivery_lng is null) then
    raise exception 'DELIVERY_ADDRESS_REQUIRED';
  end if;
  if p_fulfillment_type = 'DELIVERY' and (p_delivery_lat not between -90 and 90 or p_delivery_lng not between -180 and 180) then
    raise exception 'INVALID_LOCATION';
  end if;
  if coalesce(p_party_size, 1) < 1 then raise exception 'INVALID_PARTY_SIZE'; end if;

  if p_target_type = 'BUSINESS' then
    select b.owner_user_id, b.name, b.cover_image, b.delivery_enabled, b.is_open_now,
           b.lat, b.lng, b.broadcast_radius,
           b.delivery_radius_km, b.delivery_fee, b.free_delivery_above, b.min_order_amount, b.delivery_prep_min,
           b.status::text, b.owner_enabled, b.deleted_at, b.fulfillment_capabilities
    into v_owner, v_target_name, v_target_avatar, v_delivery_ok, v_accepting,
         v_target_lat, v_target_lng, v_own_radius,
         v_delivery_radius, v_fee_setting, v_free_above, v_min_order, v_prep,
         v_status, v_owner_enabled, v_deleted_at, v_caps
    from public.businesses b where b.id = p_target_id;
  else
    select p.user_id, p.display_name, p.avatar, false, p.is_open_now,
           p.lat, p.lng, p.service_radius_km,
           p.status::text, p.owner_enabled, p.deleted_at, null::jsonb
    into v_owner, v_target_name, v_target_avatar, v_delivery_ok, v_accepting,
         v_target_lat, v_target_lng, v_own_radius,
         v_status, v_owner_enabled, v_deleted_at, v_caps
    from public.providers p where p.id = p_target_id;
  end if;
  if v_owner is null then raise exception 'TARGET_NOT_FOUND'; end if;
  if v_status is distinct from 'ACTIVE' or coalesce(v_owner_enabled, true) = false or v_deleted_at is not null then
    raise exception 'TARGET_UNAVAILABLE';
  end if;

  if coalesce(v_accepting, true) = false then
    raise exception 'NOT_ACCEPTING_APPOINTMENTS';
  end if;

  if p_fulfillment_type = 'DELIVERY' and (
    coalesce(v_delivery_ok, false) = false
    or p_target_type <> 'BUSINESS'
    or not private.business_supports_commerce(p_target_id)
    or not public.seller_feature_enabled_for_write('business', p_target_id, 'delivery')
  ) then
    raise exception 'DELIVERY_NOT_OFFERED';
  end if;

  if p_target_type = 'BUSINESS' and p_package_id in ('walkin_cart', 'cart') and (
    not private.business_supports_commerce(p_target_id)
    or coalesce(v_caps->>'pickup', 'true') = 'false'
    or not public.seller_feature_enabled_for_write('business', p_target_id, 'catalog')
  ) then
    raise exception 'PICKUP_NOT_OFFERED';
  end if;

  if p_fulfillment_type = 'DELIVERY' then
    select count(*) filter (where a.target_id = p_target_id), count(*)
      into v_open_here, v_open_all
      from public.appointments a
     where a.customer_user_id = v_uid and a.fulfillment_type = 'DELIVERY' and a.status in ('PENDING', 'ACCEPTED');
    if v_open_here >= 3 or v_open_all >= 5 then raise exception 'TOO_MANY_OPEN_ORDERS'; end if;
  end if;

  if v_asap and p_target_type = 'BUSINESS' then
    select bz.hours, bz.is_available_now, bz.available_until into v_hours, v_manual, v_until
      from public.businesses bz where bz.id = p_target_id;
    if not (v_until is not null and v_until > now()) and v_manual is distinct from true then
      if v_manual = false or public.hours_open_at(v_hours, now()) = false then
        raise exception 'SHOP_CLOSED';
      end if;
    end if;
  end if;

  if p_fulfillment_type = 'DELIVERY' and p_target_type = 'BUSINESS' then
    if (v_items is null or jsonb_array_length(v_items) = 0) and p_package_id is not null then
      v_items := jsonb_build_array(jsonb_build_object('catalog_item_id', p_package_id, 'quantity', greatest(coalesce(p_party_size, 1), 1)));
    end if;
  end if;

  if p_target_type = 'BUSINESS' and v_items is not null and jsonb_array_length(v_items) > 0 then
    select bool_or(coalesce(x.quantity, 0) < 1 or x.quantity > 99 or nullif(trim(coalesce(x.catalog_item_id, '')), '') is null)
      into v_bad_qty
      from jsonb_to_recordset(v_items) as x(catalog_item_id text, quantity int);
    if coalesce(v_bad_qty, false) then raise exception 'INVALID_QUANTITY'; end if;

    select jsonb_agg(jsonb_build_object('catalog_item_id', x.catalog_item_id, 'item_name', ci.name,
                                        'unit_price', coalesce(ci.sale_price, ci.price), 'quantity', x.quantity)),
           bool_or(ci.id is null),
           bool_or(ci.stock_status::text = 'OUT_OF_STOCK'),
           coalesce(sum(coalesce(ci.sale_price, ci.price) * x.quantity), 0)
      into v_priced, v_missing, v_unavailable, v_priced_total
      from jsonb_to_recordset(v_items) as x(catalog_item_id text, quantity int)
      left join public.catalog_items ci on ci.id = x.catalog_item_id and ci.business_id = p_target_id;
    if coalesce(v_missing, false) then raise exception 'ITEM_NOT_FOUND'; end if;
    if coalesce(v_unavailable, false) then raise exception 'ITEM_UNAVAILABLE'; end if;
    if p_package_price is not null and abs(p_package_price - v_priced_total) > 0.5 then raise exception 'PRICE_CHANGED'; end if;
    v_items := v_priced;
    v_package_price := v_priced_total;
  end if;

  if v_items is not null and jsonb_array_length(v_items) > 0 then
    select coalesce(sum(coalesce(x.unit_price, 0) * coalesce(x.quantity, 0)), 0) into v_subtotal
      from jsonb_to_recordset(v_items) as x(unit_price numeric, quantity int);
  else
    v_subtotal := coalesce(v_package_price, 0);
  end if;

  if p_fulfillment_type = 'DELIVERY' then
    if coalesce(v_min_order, 0) > 0 and v_subtotal < v_min_order then
      raise exception 'DELIVERY_MIN_ORDER';
    end if;
    v_fee := case
      when v_free_above is not null and v_subtotal >= v_free_above then 0
      else coalesce(v_fee_setting, 0)
    end;
  end if;

  if v_asap then
    v_scheduled := date_trunc('minute', now() + make_interval(mins => coalesce(v_prep, 20) + 1));
    v_date_label := 'Today';
    v_time_label := 'ASAP';
  end if;

  if p_fulfillment_type = 'DELIVERY' then
    v_cust_lat := p_delivery_lat;
    v_cust_lng := p_delivery_lng;
    v_radius := coalesce(nullif(v_delivery_radius, 0), nullif(v_own_radius, 0), 5);
  else
    select u.lat, u.lng into v_cust_lat, v_cust_lng from public.users u where u.id = v_uid;
    v_radius := coalesce(nullif(v_own_radius, 0), 5);
  end if;

  if v_target_lat is not null and v_target_lng is not null and v_cust_lat is not null and v_cust_lng is not null then
    v_distance_km := ST_Distance(
      ST_SetSRID(ST_MakePoint(v_target_lng, v_target_lat), 4326)::geography,
      ST_SetSRID(ST_MakePoint(v_cust_lng, v_cust_lat), 4326)::geography
    ) / 1000.0;
    if v_distance_km > v_radius then
      v_is_out_of_range := true;
    end if;
  end if;

  select coalesce(nullif(trim(u.name), ''), 'Customer'), u.avatar
  into v_customer_name, v_customer_avatar
  from public.users u where u.id = v_uid;
  if not found then raise exception 'PROFILE_NOT_FOUND'; end if;

  insert into public.appointments (
    target_type, target_id, target_owner_user_id, target_name, target_avatar,
    customer_user_id, customer_name, customer_avatar,
    scheduled_for, date_label, time_label, notes, photo_url,
    package_id, package_name, package_price, status,
    fulfillment_type, delivery_address_line, delivery_lat, delivery_lng,
    requested_delivery_window, party_size, target_package_key, is_out_of_range,
    delivery_fee, is_asap
  ) values (
    p_target_type, p_target_id, v_owner, v_target_name, v_target_avatar,
    v_uid, v_customer_name, v_customer_avatar,
    v_scheduled, v_date_label, v_time_label,
    nullif(left(trim(coalesce(p_notes, '')), 2000), ''), p_photo_url,
    p_package_id, p_package_name, v_package_price, 'PENDING',
    p_fulfillment_type, nullif(left(trim(coalesce(p_delivery_address_line, '')), 300), ''), p_delivery_lat, p_delivery_lng,
    nullif(left(trim(coalesce(p_requested_delivery_window, '')), 100), ''), coalesce(p_party_size, 1),
    nullif(p_target_package_key, ''), v_is_out_of_range,
    v_fee, v_asap
  ) returning * into v_appointment;

  if (v_items is null or jsonb_array_length(v_items) = 0) and p_package_id is not null then
    v_items := jsonb_build_array(jsonb_build_object(
      'catalog_item_id', p_package_id,
      'item_name', coalesce(p_package_name, 'Item'),
      'unit_price', round(coalesce(v_package_price, 0) / greatest(coalesce(p_party_size, 1), 1), 2),
      'quantity', greatest(coalesce(p_party_size, 1), 1)
    ));
  end if;

  if v_items is not null and jsonb_array_length(v_items) > 0 then
    insert into public.appointment_items (appointment_id, catalog_item_id, item_name, unit_price, quantity)
    select v_appointment.id, x.catalog_item_id, coalesce(x.item_name, 'Item'), coalesce(x.unit_price, 0), x.quantity
    from jsonb_to_recordset(v_items) as x(catalog_item_id text, item_name text, unit_price numeric, quantity int)
    where coalesce(x.quantity, 0) > 0;

    perform public.reserve_catalog_items(v_items);
  end if;

  return v_appointment;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.appointment_create_tracking_token(p_appointment_id text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_uid text := auth.uid()::text; v_biz text; v_customer text; v_existing uuid; v_token uuid;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;
  select a.target_id, a.customer_user_id into v_biz, v_customer from public.appointments a
    where a.id = p_appointment_id and a.target_type = 'BUSINESS';
  if v_biz is null then raise exception 'APPOINTMENT_NOT_FOUND'; end if;
  if not (public.has_business_scope(v_biz, v_uid, 'appointments')
          or v_uid = v_customer
          or exists (select 1 from public.appointment_deliveries d
                     where d.appointment_id = p_appointment_id and d.agent_user_id = v_uid)) then
    raise exception 'NOT_ALLOWED';
  end if;
  select id into v_existing from public.tracking_tokens
    where appointment_id = p_appointment_id and expires_at > now()
    order by expires_at desc limit 1;
  if v_existing is not null then return v_existing; end if;
  insert into public.tracking_tokens (appointment_id, expires_at)
    values (p_appointment_id, now() + interval '4 hours') returning id into v_token;
  return v_token;
end $function$
;

CREATE OR REPLACE FUNCTION public.appointment_create_walk_in(p_target_type text, p_target_id text, p_customer_name text, p_customer_phone text, p_scheduled_for timestamp with time zone, p_date_label text, p_time_label text, p_package_id text DEFAULT NULL::text, p_package_name text DEFAULT NULL::text, p_package_price numeric DEFAULT NULL::numeric, p_items jsonb DEFAULT NULL::jsonb, p_party_size integer DEFAULT 1, p_target_package_key text DEFAULT NULL::text)
 RETURNS appointments
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid text := auth.uid()::text;
  v_owner text;
  v_target_name text;
  v_target_avatar text;
  v_appointment public.appointments%rowtype;
  v_allowed boolean := false;
  v_items jsonb := p_items;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;
  if p_target_type not in ('BUSINESS', 'PROVIDER') then raise exception 'INVALID_TARGET_TYPE'; end if;
  if nullif(trim(coalesce(p_customer_name, '')), '') is null then raise exception 'CUSTOMER_NAME_REQUIRED'; end if;
  if p_scheduled_for is null or p_scheduled_for <= now() then raise exception 'INVALID_APPOINTMENT_TIME'; end if;
  if coalesce(p_party_size, 1) < 1 then raise exception 'INVALID_PARTY_SIZE'; end if;

  if p_target_type = 'BUSINESS' then
    select b.owner_user_id, b.name, b.cover_image
    into v_owner, v_target_name, v_target_avatar
    from public.businesses b where b.id = p_target_id;
    v_allowed := public.has_business_scope(p_target_id, v_uid, 'appointments');
  else
    select p.user_id, p.display_name, p.avatar
    into v_owner, v_target_name, v_target_avatar
    from public.providers p where p.id = p_target_id;
    v_allowed := v_owner = v_uid;
  end if;
  if v_owner is null then raise exception 'TARGET_NOT_FOUND'; end if;
  if not v_allowed then raise exception 'NOT_TARGET_MANAGER'; end if;

  insert into public.appointments (
    target_type, target_id, target_owner_user_id, target_name, target_avatar,
    customer_user_id, customer_name, scheduled_for, date_label, time_label,
    notes, package_id, package_name, package_price, status, is_walk_in, party_size,
    target_package_key
  ) values (
    p_target_type, p_target_id, v_owner, v_target_name, v_target_avatar,
    v_uid, left(trim(p_customer_name), 200), p_scheduled_for,
    p_date_label, p_time_label,
    case when nullif(trim(coalesce(p_customer_phone, '')), '') is null
      then 'Walk-in'
      else 'Walk-in • ' || left(trim(p_customer_phone), 30) end,
    p_package_id, p_package_name, p_package_price, 'ACCEPTED', true, coalesce(p_party_size, 1),
    nullif(p_target_package_key, '')
  ) returning * into v_appointment;

  if (v_items is null or jsonb_array_length(v_items) = 0) and p_package_id is not null then
    -- package_price is the line TOTAL for the whole party, so the per-unit
    -- price is recovered by dividing it back out. Quantity is the party size,
    -- which is what reserve_catalog_items() needs in order to hold the right
    -- amount of stock.
    v_items := jsonb_build_array(jsonb_build_object(
      'catalog_item_id', p_package_id,
      'item_name', coalesce(p_package_name, 'Item'),
      'unit_price', round(coalesce(p_package_price, 0) / greatest(coalesce(p_party_size, 1), 1), 2),
      'quantity', greatest(coalesce(p_party_size, 1), 1)
    ));
  end if;

  if v_items is not null and jsonb_array_length(v_items) > 0 then
    insert into public.appointment_items (appointment_id, catalog_item_id, item_name, unit_price, quantity)
    select v_appointment.id, x.catalog_item_id, coalesce(x.item_name, 'Item'), coalesce(x.unit_price, 0), x.quantity
    from jsonb_to_recordset(v_items) as x(catalog_item_id text, item_name text, unit_price numeric, quantity int)
    where coalesce(x.quantity, 0) > 0;

    perform public.reserve_catalog_items(v_items);
  end if;

  return v_appointment;
end
$function$
;

CREATE OR REPLACE FUNCTION public.appointment_create_walk_in_payment(p_target_id text, p_package_name text, p_package_price numeric, p_method text, p_reference text DEFAULT NULL::text, p_items jsonb DEFAULT NULL::jsonb, p_operation text DEFAULT 'RETAIL_PICKUP'::text, p_client_claim_id uuid DEFAULT NULL::uuid)
 RETURNS appointments
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid text := auth.uid()::text;
  v_owner text;
  v_target_name text;
  v_target_avatar text;
  v_status text;
  v_owner_enabled boolean;
  v_deleted_at timestamptz;
  v_package_key text;
  v_caps jsonb;
  v_customer_name text;
  v_customer_avatar text;
  v_appointment public.appointments%rowtype;
  v_items jsonb := p_items;
  v_name text := left(trim(coalesce(p_package_name, '')), 200);
  v_price numeric := p_package_price;
  v_operation text := upper(trim(coalesce(p_operation, 'RETAIL_PICKUP')));
  v_pkg_id text;
  v_bad_qty boolean;
  v_missing boolean;
  v_unavailable boolean;
  v_priced jsonb;
  v_priced_total numeric;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;
  if p_method not in ('UPI', 'CASH') then raise exception 'INVALID_METHOD'; end if;
  if v_operation not in ('RETAIL_PICKUP', 'SERVICE_PAYMENT') then raise exception 'INVALID_OPERATION'; end if;
  if p_package_price is null or p_package_price <= 0 then raise exception 'INVALID_AMOUNT'; end if;
  if nullif(v_name, '') is null then raise exception 'PACKAGE_NAME_REQUIRED'; end if;

  if p_client_claim_id is not null then
    perform pg_advisory_xact_lock(hashtext('apt_walkin_claim:' || v_uid || ':' || p_client_claim_id::text));
    select * into v_appointment
      from public.appointments a
     where a.customer_user_id = v_uid
       and a.client_claim_id = p_client_claim_id;
    if found then
      if v_appointment.target_id is distinct from p_target_id then
        raise exception 'CLAIM_CONFLICT';
      end if;
      return v_appointment;
    end if;
  end if;

  select b.owner_user_id, b.name, b.cover_image, b.status::text, b.owner_enabled, b.deleted_at,
         b.package_key, b.fulfillment_capabilities
    into v_owner, v_target_name, v_target_avatar, v_status, v_owner_enabled, v_deleted_at,
         v_package_key, v_caps
    from public.businesses b
   where b.id = p_target_id;
  if v_owner is null then raise exception 'TARGET_NOT_FOUND'; end if;
  if v_status is distinct from 'ACTIVE' or coalesce(v_owner_enabled, true) = false or v_deleted_at is not null then
    raise exception 'TARGET_UNAVAILABLE';
  end if;
  if v_owner = v_uid then raise exception 'OWNER_CANNOT_SELF_PAY'; end if;

  if not public.seller_feature_enabled_for_write('business', p_target_id, 'payments') then
    raise exception 'PAYMENTS_NOT_ENABLED';
  end if;

  if v_operation = 'RETAIL_PICKUP' then
    if not private.business_supports_commerce(p_target_id)
       or coalesce(v_caps->>'pickup', 'true') = 'false'
       or not public.seller_feature_enabled_for_write('business', p_target_id, 'catalog') then
      raise exception 'PICKUP_NOT_OFFERED';
    end if;
  elsif v_operation = 'SERVICE_PAYMENT' then
    if coalesce(v_package_key, '') = 'stay' then
      raise exception 'PICKUP_NOT_OFFERED';
    end if;
    if not private.business_supports_walkin_service(p_target_id) then
      raise exception 'SERVICE_PAYMENT_NOT_OFFERED';
    end if;
    if v_items is not null and jsonb_array_length(v_items) > 0
       and not public.seller_feature_enabled_for_write('business', p_target_id, 'catalog') then
      raise exception 'CATALOG_NOT_ENABLED';
    end if;
  end if;

  select coalesce(nullif(trim(u.name), ''), 'Customer'), u.avatar
    into v_customer_name, v_customer_avatar
    from public.users u
   where u.id = v_uid;
  if not found then raise exception 'PROFILE_NOT_FOUND'; end if;

  if v_items is not null and jsonb_array_length(v_items) > 0 then
    select bool_or(coalesce(x.quantity, 0) < 1 or x.quantity > 99 or nullif(trim(coalesce(x.catalog_item_id, '')), '') is null)
      into v_bad_qty
      from jsonb_to_recordset(v_items) as x(catalog_item_id text, quantity int);
    if coalesce(v_bad_qty, false) then raise exception 'INVALID_QUANTITY'; end if;

    select jsonb_agg(
             jsonb_build_object(
               'catalog_item_id', x.catalog_item_id,
               'item_name', ci.name,
               'unit_price', coalesce(ci.sale_price, ci.price),
               'quantity', x.quantity
             )
           ),
           bool_or(ci.id is null),
           bool_or(ci.stock_status::text = 'OUT_OF_STOCK'),
           coalesce(sum(coalesce(ci.sale_price, ci.price) * x.quantity), 0)
      into v_priced, v_missing, v_unavailable, v_priced_total
      from jsonb_to_recordset(v_items) as x(catalog_item_id text, quantity int)
      left join public.catalog_items ci
        on ci.id = x.catalog_item_id
       and ci.business_id = p_target_id;

    if coalesce(v_missing, false) then raise exception 'ITEM_NOT_FOUND'; end if;
    if coalesce(v_unavailable, false) then raise exception 'ITEM_UNAVAILABLE'; end if;
    if v_priced_total is null or v_priced_total <= 0 then raise exception 'INVALID_AMOUNT'; end if;
    if abs(p_package_price - v_priced_total) > 0.5 then raise exception 'PRICE_CHANGED'; end if;

    v_items := v_priced;
    v_price := v_priced_total;

    select left(string_agg((e.elem->>'item_name') || ' x' || (e.elem->>'quantity'), ', ' order by e.ord), 200)
      into v_name
      from jsonb_array_elements(v_items) with ordinality as e(elem, ord)
     where coalesce((e.elem->>'quantity')::int, 0) > 0;
    v_name := coalesce(nullif(v_name, ''), left(trim(p_package_name), 200));
  end if;

  v_pkg_id := case when v_operation = 'SERVICE_PAYMENT' then 'walkin_service' else 'walkin_cart' end;

  insert into public.appointments (
    target_type, target_id, target_owner_user_id, target_name, target_avatar,
    customer_user_id, customer_name, customer_avatar,
    scheduled_for, date_label, time_label,
    package_id, package_name, package_price, status, is_walk_in,
    payment_method, payment_status, payment_amount, payment_reference,
    target_package_key, client_claim_id
  ) values (
    'BUSINESS', p_target_id, v_owner, v_target_name, v_target_avatar,
    v_uid, v_customer_name, v_customer_avatar,
    now(), 'Today', 'Walk-in',
    v_pkg_id, v_name, v_price, 'ACCEPTED', false,
    p_method, 'PENDING_CONFIRM', v_price,
    nullif(left(trim(coalesce(p_reference, '')), 200), ''),
    nullif(v_package_key, ''), p_client_claim_id
  ) returning * into v_appointment;

  if v_items is not null and jsonb_array_length(v_items) > 0 then
    insert into public.appointment_items (appointment_id, catalog_item_id, item_name, unit_price, quantity)
    select v_appointment.id, x.catalog_item_id, coalesce(x.item_name, 'Item'), coalesce(x.unit_price, 0), x.quantity
      from jsonb_to_recordset(v_items) as x(catalog_item_id text, item_name text, unit_price numeric, quantity int)
     where coalesce(x.quantity, 0) > 0;

    perform public.reserve_catalog_items(v_items);
  end if;

  return v_appointment;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.appointment_record_walk_in_payment(p_id text, p_method text, p_amount numeric DEFAULT NULL::numeric, p_reference text DEFAULT NULL::text)
 RETURNS appointments
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid text := auth.uid()::text;
  v_appointment public.appointments%rowtype;
  v_allowed boolean;
  v_amount numeric;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;
  if p_method not in ('UPI', 'CASH') then raise exception 'INVALID_METHOD'; end if;

  select * into v_appointment from public.appointments where id = p_id for update;
  if not found then raise exception 'APPOINTMENT_NOT_FOUND'; end if;
  v_allowed := v_appointment.target_owner_user_id = v_uid
    or (v_appointment.target_type = 'BUSINESS'
        and public.has_business_scope(v_appointment.target_id, v_uid, 'appointments'));
  if not v_allowed then raise exception 'NOT_APPOINTMENT_MANAGER'; end if;
  if v_appointment.payment_status not in ('UNPAID', 'REJECTED') then raise exception 'INVALID_TRANSITION'; end if;

  v_amount := coalesce(p_amount, v_appointment.package_price);
  if v_amount is null or v_amount <= 0 then raise exception 'INVALID_AMOUNT'; end if;

  update public.appointments
  set payment_method = p_method, payment_status = 'PAID', payment_amount = v_amount,
      payment_reference = nullif(left(trim(coalesce(p_reference, '')), 200), '')
  where id = p_id and payment_status in ('UNPAID', 'REJECTED')
  returning * into v_appointment;
  if not found then raise exception 'INVALID_TRANSITION'; end if;
  return v_appointment;
end
$function$
;

CREATE OR REPLACE FUNCTION public.appointment_reject_payment(p_id text)
 RETURNS appointments
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid text := auth.uid()::text;
  v_appointment public.appointments%rowtype;
  v_allowed boolean;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;
  select * into v_appointment from public.appointments where id = p_id for update;
  if not found then raise exception 'APPOINTMENT_NOT_FOUND'; end if;

  v_allowed := v_appointment.target_owner_user_id = v_uid
    or (v_appointment.target_type = 'BUSINESS'
        and public.has_business_scope(v_appointment.target_id, v_uid, 'appointments'));
  if not v_allowed then raise exception 'NOT_TARGET_MANAGER'; end if;
  if v_appointment.payment_status <> 'PENDING_CONFIRM' then raise exception 'INVALID_TRANSITION'; end if;

  update public.appointments
     set payment_status = 'REJECTED',
         client_claim_id = null
   where id = p_id and payment_status = 'PENDING_CONFIRM'
   returning * into v_appointment;
  if not found then raise exception 'INVALID_TRANSITION'; end if;
  return v_appointment;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.appointment_set_unpaid_amount(p_id text, p_amount numeric)
 RETURNS appointments
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid text := auth.uid()::text;
  v_appointment public.appointments%rowtype;
  v_allowed boolean;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;
  if p_amount is null or p_amount <= 0 then raise exception 'INVALID_AMOUNT'; end if;

  select * into v_appointment from public.appointments where id = p_id for update;
  if not found then raise exception 'APPOINTMENT_NOT_FOUND'; end if;

  v_allowed := v_appointment.target_owner_user_id = v_uid
    or (v_appointment.target_type = 'BUSINESS'
        and public.has_business_scope(v_appointment.target_id, v_uid, 'appointments'));
  if not v_allowed then raise exception 'NOT_APPOINTMENT_MANAGER'; end if;

  -- A confirmed or claimed payment is never overwritten, and a closed order owes nothing.
  if coalesce(v_appointment.payment_status, 'UNPAID') not in ('UNPAID', 'REJECTED')
     or v_appointment.status not in ('PENDING', 'ACCEPTED', 'COMPLETED') then
    raise exception 'INVALID_TRANSITION';
  end if;

  update public.appointments
     set package_price = p_amount, payment_amount = p_amount, payment_status = 'UNPAID'
   where id = p_id
  returning * into v_appointment;
  return v_appointment;
end
$function$
;

CREATE OR REPLACE FUNCTION public.appointment_transition(p_id text, p_status text, p_response_note text DEFAULT NULL::text)
 RETURNS appointments
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid text := auth.uid()::text;
  v_appointment public.appointments%rowtype;
  v_is_customer boolean;
  v_is_manager boolean;
  v_is_slot boolean;
  v_cancelled_by text;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;

  select * into v_appointment from public.appointments where id = p_id for update;
  if not found then raise exception 'APPOINTMENT_NOT_FOUND'; end if;

  v_is_customer := v_appointment.customer_user_id = v_uid and not v_appointment.is_walk_in;
  v_is_manager := v_appointment.target_owner_user_id = v_uid
    or (v_appointment.target_type = 'BUSINESS'
        and public.has_business_scope(v_appointment.target_id, v_uid, 'appointments'));
  v_is_slot := v_appointment.fulfillment_type is distinct from 'DELIVERY';

  if v_is_customer and p_status = 'CANCELLED'
     and v_appointment.status in ('PENDING', 'ACCEPTED') then
    if exists (select 1 from public.appointment_deliveries d
                where d.appointment_id = p_id
                  and (d.status in ('EN_ROUTE', 'ARRIVED') or (d.status = 'ASSIGNED' and d.picked_up_at is not null))) then
      raise exception 'DELIVERY_IN_PROGRESS';
    end if;
    v_cancelled_by := 'CUSTOMER';
  elsif v_is_manager and v_appointment.status = 'PENDING'
        and p_status in ('ACCEPTED', 'REJECTED') then
    v_cancelled_by := null;
  elsif v_is_manager and v_appointment.status = 'ACCEPTED'
        and p_status = 'CANCELLED' then
    v_cancelled_by := 'OWNER';
  elsif v_is_manager and v_is_slot and v_appointment.status = 'ACCEPTED' and p_status = 'COMPLETED' then
    if v_appointment.scheduled_for > now() + interval '60 minutes' then raise exception 'VISIT_NOT_STARTED'; end if;
    v_cancelled_by := null;
  elsif v_is_manager and v_is_slot and v_appointment.status = 'ACCEPTED' and p_status = 'NO_SHOW' then
    if v_appointment.scheduled_for > now() then raise exception 'VISIT_NOT_STARTED'; end if;
    v_cancelled_by := null;
  elsif v_is_manager and v_is_slot and v_appointment.status = 'COMPLETED' and p_status = 'NO_SHOW' then
    v_cancelled_by := null;
  else
    raise exception 'INVALID_TRANSITION';
  end if;

  update public.appointments
  set status = p_status,
      response_note = case when p_response_note is null then response_note
        else nullif(left(trim(p_response_note), 1000), '') end,
      cancelled_by = case when p_status = 'CANCELLED' then v_cancelled_by else cancelled_by end
  where id = p_id and status = v_appointment.status
  returning * into v_appointment;
  if not found then raise exception 'INVALID_TRANSITION'; end if;
  return v_appointment;
end
$function$
;

CREATE OR REPLACE FUNCTION public.appointment_update_delivery_status(p_delivery_id text, p_status text, p_lat double precision DEFAULT NULL::double precision, p_lng double precision DEFAULT NULL::double precision)
 RETURNS appointment_deliveries
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid text := auth.uid()::text;
  v_row public.appointment_deliveries%rowtype;
  v_old_status text;
  v_new text;
  v_batch public.delivery_batches%rowtype;
  v_customer text;
  v_biz text;
  v_biz_name text;
  v_agent_name text;
  v_agent_phone text;
  v_agent_avatar text;
  v_remaining int;
  v_a record;
  v_due numeric;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;
  if p_status not in ('LEAVING','ON_THE_WAY','ARRIVED','DONE') then raise exception 'INVALID_LIVE_STATUS'; end if;
  if p_lat is not null and (p_lat < -90 or p_lat > 90) then raise exception 'INVALID_LATITUDE'; end if;
  if p_lng is not null and (p_lng < -180 or p_lng > 180) then raise exception 'INVALID_LONGITUDE'; end if;
  select * into v_row from public.appointment_deliveries where id = p_delivery_id for update;
  if not found then raise exception 'DELIVERY_NOT_FOUND'; end if;
  if v_uid is distinct from v_row.agent_user_id then raise exception 'NOT_AGENT'; end if;
  if v_row.status in ('DELIVERED','CANCELLED') then raise exception 'INVALID_TRANSITION'; end if;

  -- The order must still be live: a cancelled order is never completed (DLV-010).
  if not exists (select 1 from public.appointments a where a.id = v_row.appointment_id and a.status = 'ACCEPTED') then
    raise exception 'ORDER_NOT_ACTIVE';
  end if;

  -- One legal path: ASSIGNED -> EN_ROUTE -> ARRIVED -> DELIVERED (DLV-022).
  if p_status in ('LEAVING','ON_THE_WAY') and v_row.status not in ('ASSIGNED','EN_ROUTE') then
    raise exception 'INVALID_TRANSITION';
  end if;
  -- Nothing leaves the shop unconfirmed: the rider must have picked the order up first (DLV-018).
  if p_status in ('LEAVING','ON_THE_WAY') and v_row.status = 'ASSIGNED' and v_row.picked_up_at is null then
    raise exception 'NOT_PICKED_UP';
  end if;
  if p_status = 'ARRIVED' and v_row.status not in ('EN_ROUTE','ARRIVED') then
    raise exception 'INVALID_TRANSITION';
  end if;
  if p_status = 'DONE' and v_row.status <> 'ARRIVED' then
    raise exception 'INVALID_TRANSITION';
  end if;
  if p_status = 'DONE' and v_row.handoff_code is not null and not v_row.handoff_verified and v_row.proof_photo_url is null then
    raise exception 'HANDOFF_NOT_VERIFIED';
  end if;

  v_old_status := v_row.status;

  if v_row.batch_id is not null then
    select * into v_batch from public.delivery_batches where id = v_row.batch_id for update;
    if v_batch.status not in ('ACCEPTED','IN_PROGRESS') then
      raise exception 'BATCH_NOT_ACCEPTED';
    end if;
  end if;

  v_new := case when p_status in ('LEAVING','ON_THE_WAY') then 'EN_ROUTE'
                when p_status = 'ARRIVED' then 'ARRIVED'
                when p_status = 'DONE' then 'DELIVERED' end;

  update public.appointment_deliveries
     set live_status = p_status, status = v_new,
         lat = coalesce(p_lat, lat), lng = coalesce(p_lng, lng),
         position_at = case when p_lat is not null and p_lng is not null then now() else position_at end,
         started_at = case when v_new = 'EN_ROUTE' and started_at is null then now() else started_at end,
         arrived_at = case when v_new = 'ARRIVED' and arrived_at is null then now() else arrived_at end,
         delivered_at = case when p_status = 'DONE' then now() else delivered_at end
   where id = p_delivery_id returning * into v_row;

  if v_batch.id is not null then
    if v_batch.status = 'ACCEPTED' and v_new = 'EN_ROUTE' then
      update public.delivery_batches set status = 'IN_PROGRESS' where id = v_batch.id;
    end if;
    if v_new in ('DELIVERED','CANCELLED') then
      select count(*) into v_remaining from public.appointment_deliveries
        where batch_id = v_batch.id and status not in ('DELIVERED','CANCELLED');
      if v_remaining = 0 then
        update public.delivery_batches set status = 'COMPLETED', completed_at = now() where id = v_batch.id;
      end if;
    end if;
  end if;

  -- DLV-013: delivered with money still owed is recorded, so the shop can chase it instead of it silently staying unpaid.
  if v_new = 'DELIVERED' then
    select a.package_price, a.delivery_fee, a.payment_status, a.payment_amount into v_a
      from public.appointments a where a.id = v_row.appointment_id;
    if v_a.payment_status is distinct from 'PENDING_CONFIRM' then
      v_due := coalesce(v_a.package_price, 0) + coalesce(v_a.delivery_fee, 0)
               - case when v_a.payment_status = 'PAID' then coalesce(v_a.payment_amount, 0) else 0 end;
      if v_due > 0 then
        update public.appointments set cash_outstanding_amount = v_due where id = v_row.appointment_id;
      end if;
    end if;
  end if;

  select a.customer_user_id, a.target_id into v_customer, v_biz from public.appointments a where a.id = v_row.appointment_id;
  if v_biz is not null then
    select b.name into v_biz_name from public.businesses b where b.id = v_biz;
  end if;
  if v_row.agent_user_id is not null then
    v_agent_name := public.person_first_name(v_row.agent_user_id);
    select u.phone, u.avatar into v_agent_phone, v_agent_avatar from public.users u where u.id = v_row.agent_user_id;
  end if;

  if v_customer is not null then
    begin
      if v_new = 'EN_ROUTE' and v_old_status is distinct from 'EN_ROUTE' then
        insert into public.notifications (user_id, type, title, body, deep_link, metadata)
        values (
          v_customer,
          'DELIVERY',
          'Your order is out for delivery 🛵',
          coalesce(v_agent_name, 'Your courier') || ' is on the way with your order from ' || coalesce(v_biz_name, 'the store') || '.',
          '/appointments',
          jsonb_build_object(
            'deliveryId', p_delivery_id,
            'appointmentId', v_row.appointment_id,
            'handoffCode', v_row.handoff_code,
            'agentName', v_agent_name,
            'agentPhone', v_agent_phone,
            'avatarUrl', v_agent_avatar,
            'etaText', 'On the way',
            'statusPill', 'En Route',
            'tone', 'brand',
            'actions', case when v_agent_phone is not null then jsonb_build_array('TRACK_DELIVERY', 'CALL_RIDER') else jsonb_build_array('TRACK_DELIVERY') end
          )
        );
      elsif v_new = 'ARRIVED' and v_old_status is distinct from 'ARRIVED' then
        insert into public.notifications (user_id, type, title, body, deep_link, metadata)
        values (
          v_customer,
          'DELIVERY',
          'Courier has arrived! 🛵',
          'Your delivery agent is outside. Share OTP ' || coalesce(v_row.handoff_code, '') || ' to receive your order.',
          '/appointments',
          jsonb_build_object(
            'deliveryId', p_delivery_id,
            'appointmentId', v_row.appointment_id,
            'handoffCode', v_row.handoff_code,
            'agentName', v_agent_name,
            'agentPhone', v_agent_phone,
            'avatarUrl', v_agent_avatar,
            'statusPill', 'Arrived',
            'tone', 'success',
            'actions', case when v_agent_phone is not null then jsonb_build_array('TRACK_DELIVERY', 'CALL_RIDER') else jsonb_build_array('TRACK_DELIVERY') end
          )
        );
      elsif v_new = 'DELIVERED' and v_old_status is distinct from 'DELIVERED' then
        insert into public.notifications (user_id, type, title, body, deep_link, metadata)
        values (
          v_customer,
          'DELIVERY',
          case when v_row.proof_photo_url is not null then 'Order left at your door 📦' else 'Order delivered! 🎉' end,
          case when v_row.proof_photo_url is not null
               then 'Your order from ' || coalesce(v_biz_name, 'the store') || ' was left at your door. The rider took a photo as proof of delivery.'
               else 'Your order from ' || coalesce(v_biz_name, 'the store') || ' was delivered successfully.' end,
          '/appointments',
          jsonb_build_object(
            'deliveryId', p_delivery_id,
            'appointmentId', v_row.appointment_id,
            'statusPill', case when v_row.proof_photo_url is not null then 'Left at door' else 'Delivered' end,
            'tone', 'success',
            'leftAtDoor', v_row.proof_photo_url is not null
          )
        );
      end if;
    exception when others then null; end;
  end if;

  -- The caller is the rider: never hand them the customer's handoff code (20260967).
  v_row.handoff_code := null;
  return v_row;
end $function$
;

CREATE OR REPLACE FUNCTION public.assign_daily_customer_number(p_target_id text, p_business_date date, p_customer_user_id text)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_no integer;
begin
  if p_target_id is null or p_business_date is null then
    return null;
  end if;

  -- Serialise number allocation for this shop+day only.
  perform pg_advisory_xact_lock(hashtext('daily_no|' || p_target_id || '|' || p_business_date::text));

  if p_customer_user_id is not null then
    select d.day_no into v_no
      from public.daily_customer_numbers d
     where d.target_id = p_target_id
       and d.business_date = p_business_date
       and d.customer_user_id = p_customer_user_id;
    if v_no is not null then
      return v_no;
    end if;
  end if;

  select coalesce(max(d.day_no), 0) + 1 into v_no
    from public.daily_customer_numbers d
   where d.target_id = p_target_id
     and d.business_date = p_business_date;

  insert into public.daily_customer_numbers (target_id, business_date, day_no, customer_user_id)
  values (p_target_id, p_business_date, v_no, p_customer_user_id);

  -- Self-cleaning: the shop's first number of a day clears its rows from before yesterday
  -- (measured from TODAY, never from the order's date — a first booking for next week must
  -- not wipe today's numbers). Orders keep their numbers; only the customer<->number link
  -- (personal data, needed only while the day is live) goes.
  if v_no = 1 then
    delete from public.daily_customer_numbers d
     where d.target_id = p_target_id
       and d.business_date < public.stryt_business_date(now()) - 1;
  end if;

  return v_no;
end
$function$
;

CREATE OR REPLACE FUNCTION public.assign_delivery(p_appointment_id text, p_agent_user_id text)
 RETURNS appointment_deliveries
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid text := auth.uid()::text;
  v_biz text;
  v_row public.appointment_deliveries%rowtype;
  v_code text;
  v_apt record;
  v_biz_name text;
  v_biz_address text;
  v_old_batch text;
  v_old_agent text;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;
  select a.id, a.target_id, a.customer_name, a.delivery_address_line, a.package_name, a.package_price, a.customer_user_id,
         a.status, a.fulfillment_type
    into v_apt from public.appointments a
   where a.id = p_appointment_id and a.target_type = 'BUSINESS';
  if v_apt.id is null then raise exception 'APPOINTMENT_NOT_FOUND'; end if;
  v_biz := v_apt.target_id;
  if not public.has_business_scope(v_biz, v_uid, 'appointments') then raise exception 'NOT_ALLOWED'; end if;
  if v_apt.fulfillment_type is distinct from 'DELIVERY' then raise exception 'NOT_A_DELIVERY_ORDER'; end if;
  if v_apt.status is distinct from 'ACCEPTED' then raise exception 'ORDER_NOT_ACCEPTED'; end if;
  if not public.has_business_scope(v_biz, p_agent_user_id, 'delivery') then raise exception 'AGENT_NOT_ELIGIBLE'; end if;

  select b.name, b.address_line1 into v_biz_name, v_biz_address from public.businesses b where b.id = v_biz;

  select * into v_row from public.appointment_deliveries
    where appointment_id = p_appointment_id and status in ('ASSIGNED','EN_ROUTE','ARRIVED') for update;
  if found then
    if v_row.agent_user_id is not distinct from p_agent_user_id then
      v_row.handoff_code := null;
      return v_row;
    end if;

    v_old_batch := v_row.batch_id;
    v_old_agent := v_row.agent_user_id;
    v_code := public.new_handoff_code();
    delete from public.handoff_attempts where delivery_id = v_row.id;
    update public.appointment_deliveries
       set agent_user_id = p_agent_user_id,
           status = 'ASSIGNED',
           handoff_verified = false,
           handoff_code = v_code,
           batch_id = null,
           stop_order = null,
           live_status = null,
           picked_up_at = null,
           started_at = null,
           arrived_at = null,
           lat = null, lng = null, heading = null, position_at = null,
           proof_photo_url = null, proof_note = null, proof_at = null
     where id = v_row.id returning * into v_row;

    if v_old_batch is not null and not exists (
      select 1 from public.appointment_deliveries d
       where d.batch_id = v_old_batch and d.status in ('ASSIGNED','EN_ROUTE','ARRIVED')
    ) then
      update public.delivery_batches set status = 'COMPLETED', completed_at = now()
       where id = v_old_batch and status in ('PENDING_ACCEPTANCE','ACCEPTED','IN_PROGRESS');
    end if;

    if v_old_agent is not null then
      begin
        insert into public.notifications (user_id, type, title, body, deep_link, metadata, entity_type, entity_id)
        values (
          v_old_agent, 'DELIVERY', 'Delivery reassigned — don''t deliver',
          coalesce(v_biz_name, 'The shop') || ' gave this delivery to someone else. You don''t need to deliver it.',
          '/delivery',
          jsonb_build_object('appointmentId', p_appointment_id, 'statusPill', 'Reassigned', 'tone', 'warning'),
          'DELIVERY', v_old_agent
        );
      exception when others then null; end;
    end if;
  else
    v_code := public.new_handoff_code();
    insert into public.appointment_deliveries (appointment_id, business_id, agent_user_id, status, handoff_code)
    values (p_appointment_id, v_biz, p_agent_user_id, 'ASSIGNED', v_code) returning * into v_row;

    begin
      insert into public.notifications (user_id, type, title, body, deep_link, metadata, entity_type, entity_id)
      values (
        v_apt.customer_user_id, 'DELIVERY', 'Delivery partner assigned',
        coalesce(v_biz_name, 'The shop') || ' has arranged a delivery partner for your order.',
        '/appointments',
        jsonb_build_object('appointmentId', p_appointment_id, 'statusPill', 'Assigned', 'tone', 'brand'),
        'CUSTOMER', v_apt.customer_user_id
      );
    exception when others then null; end;
  end if;

  begin
    insert into public.notifications (user_id, type, title, body, deep_link, metadata, entity_type, entity_id)
    values (
      p_agent_user_id,
      'DELIVERY',
      'New delivery assigned',
      coalesce(v_biz_name, 'The business') || ' assigned you a delivery for ' || coalesce(v_apt.customer_name, 'a customer') || '.',
      '/delivery',
      jsonb_build_object(
        'deliveryId', v_row.id,
        'appointmentId', p_appointment_id,
        'pickupAddress', coalesce(v_biz_address, v_biz_name),
        'dropoffAddress', v_apt.delivery_address_line,
        'customerName', v_apt.customer_name,
        'amount', v_apt.package_price,
        'serviceName', v_apt.package_name,
        'statusPill', 'Assigned',
        'tone', 'brand',
        'actions', jsonb_build_array('ACCEPT_DELIVERY', 'DECLINE_DELIVERY')
      ),
      'DELIVERY',
      p_agent_user_id
    );
  exception when others then null; end;

  v_row.handoff_code := null;
  return v_row;
end $function$
;

CREATE OR REPLACE FUNCTION public.assign_delivery_batch(p_appointment_ids text[], p_agent_user_id text)
 RETURNS delivery_batches
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid text := auth.uid()::text;
  v_biz text;
  v_count int;
  v_batch public.delivery_batches%rowtype;
  v_apt_id text;
  v_biz_name text;
  v_biz_address text;
  v_customer text;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;
  if p_appointment_ids is null or array_length(p_appointment_ids, 1) is null then
    raise exception 'NO_APPOINTMENTS_SELECTED';
  end if;

  select a.target_id into v_biz from public.appointments a
    where a.id = p_appointment_ids[1] and a.target_type = 'BUSINESS';
  if v_biz is null then raise exception 'APPOINTMENT_NOT_FOUND'; end if;
  if not public.has_business_scope(v_biz, v_uid, 'appointments') then raise exception 'NOT_ALLOWED'; end if;
  if not public.has_business_scope(v_biz, p_agent_user_id, 'delivery') then raise exception 'AGENT_NOT_ELIGIBLE'; end if;

  select count(*) into v_count
    from public.appointments a
    where a.id = any(p_appointment_ids)
      and a.target_type = 'BUSINESS' and a.target_id = v_biz
      and a.fulfillment_type = 'DELIVERY' and a.status = 'ACCEPTED'
      and not exists (
        select 1 from public.appointment_deliveries d
        where d.appointment_id = a.id and d.status in ('ASSIGNED','EN_ROUTE','ARRIVED')
      );
  if v_count <> array_length(p_appointment_ids, 1) then
    raise exception 'SOME_APPOINTMENTS_NOT_ELIGIBLE';
  end if;

  select b.name, b.address_line1 into v_biz_name, v_biz_address from public.businesses b where b.id = v_biz;

  insert into public.delivery_batches (business_id, agent_user_id)
    values (v_biz, p_agent_user_id) returning * into v_batch;

  foreach v_apt_id in array p_appointment_ids loop
    insert into public.appointment_deliveries (appointment_id, business_id, agent_user_id, status, handoff_code, batch_id)
    values (v_apt_id, v_biz, p_agent_user_id, 'ASSIGNED', public.new_handoff_code(), v_batch.id);

    begin
      select a.customer_user_id into v_customer from public.appointments a where a.id = v_apt_id;
      insert into public.notifications (user_id, type, title, body, deep_link, metadata, entity_type, entity_id)
      values (
        v_customer, 'DELIVERY', 'Delivery partner assigned',
        coalesce(v_biz_name, 'The shop') || ' has arranged a delivery partner for your order.',
        '/appointments',
        jsonb_build_object('appointmentId', v_apt_id, 'statusPill', 'Assigned', 'tone', 'brand'),
        'CUSTOMER', v_customer
      );
    exception when others then null; end;
  end loop;

  begin
    insert into public.notifications (user_id, type, title, body, deep_link, metadata, entity_type, entity_id)
    values (
      p_agent_user_id,
      'DELIVERY',
      'New delivery run',
      'You have ' || array_length(p_appointment_ids, 1) || ' deliveries to accept from ' || coalesce(v_biz_name, 'the store') || '.',
      '/delivery',
      jsonb_build_object(
        'batchId', v_batch.id,
        'stopCount', array_length(p_appointment_ids, 1),
        'pickupAddress', coalesce(v_biz_address, v_biz_name),
        'statusPill', 'Run Assigned',
        'tone', 'brand',
        'actions', jsonb_build_array('ACCEPT_DELIVERY', 'DECLINE_DELIVERY')
      ),
      'DELIVERY',
      p_agent_user_id
    );
  exception when others then null; end;

  return v_batch;
end $function$
;

CREATE OR REPLACE FUNCTION public.auth_user_id_by_phone(p_phone text)
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select a.id::text
  from auth.users a
  where nullif(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g'), '') is not null
    and a.phone = regexp_replace(p_phone, '\D', '', 'g')
  order by a.created_at
  limit 1;
$function$
;

CREATE OR REPLACE FUNCTION public.bind_native_push_token(p_token text, p_platform text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid text := auth.uid()::text;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;
  if p_token is null or length(p_token) not between 16 and 4096
     or p_token ~ '[[:space:]]' or p_platform is distinct from 'android' then
    raise exception 'INVALID_PUSH_REGISTRATION';
  end if;
  insert into public.fcm_tokens(user_id, token, platform)
  values (v_uid, p_token, p_platform)
  on conflict (token) do update
     set user_id = excluded.user_id, platform = excluded.platform, created_at = now();
end $function$
;

CREATE OR REPLACE FUNCTION public.booked_slots(p_target_id text)
 RETURNS TABLE(scheduled_for timestamp with time zone, package_id text, used_spots integer)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select a.scheduled_for, a.package_id, sum(a.party_size)::int
  from public.appointments a
  where a.target_id = p_target_id
    and (
      a.status = 'ACCEPTED'
      or (
        a.status = 'PENDING'
        and a.created_at > now() - interval '2 hours'
        and coalesce(a.is_out_of_range, false) = false
      )
    )
  group by a.scheduled_for, a.package_id;
$function$
;

CREATE OR REPLACE FUNCTION public.bridge_rate_check(p_bucket text, p_key_hash text, p_limit integer, p_window interval)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_count integer;
begin
  if p_bucket not in ('ip', 'phone', 'support') or coalesce(p_key_hash, '') = '' or p_limit < 1 then
    return false;
  end if;

  -- Serialise concurrent checks for the same key so two requests cannot both read "limit - 1".
  perform pg_advisory_xact_lock(hashtextextended(p_bucket || ':' || p_key_hash, 0));

  select count(*) into v_count
  from public.auth_bridge_attempts
  where bucket = p_bucket and key_hash = p_key_hash and at > now() - p_window;

  if v_count >= p_limit then
    return false;
  end if;

  insert into public.auth_bridge_attempts (bucket, key_hash) values (p_bucket, p_key_hash);

  if random() < 0.02 then
    delete from public.auth_bridge_attempts where at < now() - interval '1 day';
  end if;

  return true;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.broadcast_new_listing(p_type text, p_id text)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  r_user record;
  v_count int := 0;
  v_lat double precision;
  v_lng double precision;
  v_radius_km double precision := 5.0;
  v_owner_id text;
  v_name text;
  v_cat text;
  v_img text;
  v_addr text;
  v_phone text;
  v_notif_type text;
  v_title text;
  v_body text;
  v_link text;
  v_meta jsonb;
begin
  if p_type = 'business' then
    select owner_user_id, lat, lng, broadcast_radius, name, category_name, cover_image, address_line1, phone
      into v_owner_id, v_lat, v_lng, v_radius_km, v_name, v_cat, v_img, v_addr, v_phone
      from public.businesses
     where id = p_id;
    if not found then return 0; end if;

    v_radius_km := coalesce(v_radius_km, 5.0);
    v_cat := coalesce(v_cat, 'Shop');
    v_name := coalesce(v_name, 'A new business');
    v_notif_type := 'NEW_BUSINESS';
    v_title := 'New ' || v_cat || ' near you';
    v_body := v_name || ' is now open in your area';
    v_link := '/business/' || p_id;

    v_meta := jsonb_build_object(
      'businessId', p_id, 'businessName', v_name, 'category', v_cat, 'imageUrl', v_img,
      'address', v_addr, 'phone', v_phone, 'lat', v_lat, 'lng', v_lng,
      'statusPill', 'Newly Opened', 'tone', 'primary',
      'actions', jsonb_build_array('VIEW_BUSINESS', 'DIRECTIONS')
    );

  elsif p_type = 'provider' then
    select user_id, lat, lng, service_radius_km, display_name, category_name, avatar, phone
      into v_owner_id, v_lat, v_lng, v_radius_km, v_name, v_cat, v_img, v_phone
      from public.providers
     where id = p_id;
    if not found then return 0; end if;

    v_radius_km := coalesce(v_radius_km, 5.0);
    v_cat := coalesce(v_cat, 'Provider');
    v_name := coalesce(v_name, 'A new provider');
    v_notif_type := 'NEW_PROVIDER';
    v_title := 'New ' || v_cat || ' near you';
    v_body := v_name || ' is now available for bookings';
    v_link := '/provider/' || p_id;

    v_meta := jsonb_build_object(
      'providerId', p_id, 'providerName', v_name, 'category', v_cat, 'imageUrl', v_img,
      'phone', v_phone, 'lat', v_lat, 'lng', v_lng,
      'statusPill', 'New Provider', 'tone', 'positive',
      'actions', jsonb_build_array('VIEW_PROVIDER', 'BOOK_APPOINTMENT')
    );

  elsif p_type = 'place' then
    select submitted_by_user_id, lat, lng, name, category, cover_image, address_line1
      into v_owner_id, v_lat, v_lng, v_name, v_cat, v_img, v_addr
      from public.places
     where id = p_id;
    if not found then return 0; end if;

    v_radius_km := 10.0;
    v_cat := coalesce(v_cat, 'Place');
    v_name := coalesce(v_name, 'A new place');
    v_notif_type := 'NEW_PLACE';
    v_title := 'New ' || v_cat || ' near you';
    v_body := v_name || ' was just added to your neighborhood map';
    v_link := '/place/' || p_id;

    v_meta := jsonb_build_object(
      'placeId', p_id, 'placeName', v_name, 'category', v_cat, 'imageUrl', v_img,
      'address', v_addr, 'lat', v_lat, 'lng', v_lng,
      'statusPill', 'New Landmark', 'tone', 'brand',
      'actions', jsonb_build_array('VIEW_PLACE', 'DIRECTIONS')
    );
  else
    return 0;
  end if;

  if v_owner_id is distinct from auth.uid()::text and not public.is_admin() then
    raise exception 'NOT_ALLOWED';
  end if;

  if v_lat is null or v_lng is null then
    return 0;
  end if;

  for r_user in
    select u.id
      from public.users u
     where u.id <> coalesce(v_owner_id, '')
       and coalesce(u.notif_new_business, true) = true
       and u.lat is not null and u.lng is not null
       and u.lat between v_lat - (least(v_radius_km, 50.0) / 111.0) and v_lat + (least(v_radius_km, 50.0) / 111.0)
       and u.lng between v_lng - (least(v_radius_km, 50.0) / 111.0) and v_lng + (least(v_radius_km, 50.0) / 111.0)
     limit 250
  loop
    insert into public.notifications (
      user_id, type, title, body, deep_link, metadata, entity_type, entity_id
    ) values (
      r_user.id,
      v_notif_type,
      v_title,
      v_body,
      v_link,
      v_meta,
      'CUSTOMER',
      r_user.id
    );
    v_count := v_count + 1;
  end loop;

  return v_count;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.broadcast_offer_to_nearby(p_offer_id text, p_radius_km double precision DEFAULT 5.0)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  r_offer record;
  r_biz record;
  r_user record;
  v_count int := 0;
  v_meta jsonb;
begin
  select * into r_offer
    from public.offers
   where id = p_offer_id;
  if not found then
    return 0;
  end if;

  select * into r_biz
    from public.businesses
   where id = r_offer.business_id;
  if not found then
    return 0;
  end if;

  if r_biz.owner_user_id is distinct from auth.uid()::text and not public.is_admin() then
    raise exception 'NOT_ALLOWED';
  end if;

  v_meta := jsonb_build_object(
    'offerId', r_offer.id,
    'businessId', r_biz.id,
    'businessName', r_biz.name,
    'offerTitle', r_offer.title,
    'offerCode', r_offer.code,
    'discountText', coalesce(r_biz.offer_text, r_offer.title),
    'validUntil', r_offer.valid_until,
    'imageUrl', r_biz.cover_image,
    'category', r_biz.category_name,
    'address', r_biz.address_line1,
    'statusPill', 'Special Offer',
    'tone', 'accent',
    'actions', jsonb_build_array('CLAIM_OFFER', 'VIEW_STORE')
  );

  for r_user in
    select u.id
      from public.users u
     where u.id <> coalesce(r_biz.owner_user_id, '')
       and coalesce(u.notif_offers, true) = true
       and u.lat is not null and u.lng is not null
       and r_biz.lat is not null and r_biz.lng is not null
       and u.lat between r_biz.lat - (least(p_radius_km, 50.0) / 111.0) and r_biz.lat + (least(p_radius_km, 50.0) / 111.0)
       and u.lng between r_biz.lng - (least(p_radius_km, 50.0) / 111.0) and r_biz.lng + (least(p_radius_km, 50.0) / 111.0)
     limit 250
  loop
    insert into public.notifications (
      user_id, type, title, body, deep_link, metadata, entity_type, entity_id
    ) values (
      r_user.id,
      'OFFER',
      'Exclusive Offer from ' || r_biz.name,
      r_offer.title,
      '/business/' || r_biz.id,
      v_meta,
      'CUSTOMER',
      r_user.id
    );
    v_count := v_count + 1;
  end loop;

  return v_count;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.bulk_deal_close(p_deal_id text, p_outcome text DEFAULT NULL::text)
 RETURNS bulk_deals
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid text := auth.uid()::text;
  v_deal public.bulk_deals%rowtype;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;

  select * into v_deal from public.bulk_deals where id = p_deal_id;
  if not found then raise exception 'DEAL_NOT_FOUND'; end if;

  -- BLK-3: Support delegated team member with catalog scope
  if v_deal.owner_user_id <> v_uid
     and not public.has_business_scope(v_deal.business_id, v_uid, 'catalog')
     and not public.is_admin(v_uid) then
    raise exception 'NOT_OWNER';
  end if;

  if v_deal.closed_at is not null then raise exception 'DEAL_ALREADY_CLOSED'; end if;
  if p_outcome is not null and p_outcome not in ('FULFILLED','REFUNDED') then
    raise exception 'INVALID_OUTCOME';
  end if;

  perform public._bulk_deal_close_internal(p_deal_id, 'MANUAL', p_outcome);

  select * into v_deal from public.bulk_deals where id = p_deal_id;
  return v_deal;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.bulk_deal_delete(p_deal_id text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid text := auth.uid()::text;
  v_deal public.bulk_deals%rowtype;
  v_pledger text;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;

  select * into v_deal from public.bulk_deals where id = p_deal_id for update;
  if not found then raise exception 'DEAL_NOT_FOUND'; end if;

  if v_deal.owner_user_id <> v_uid
     and not public.has_business_scope(v_deal.business_id, v_uid, 'catalog')
     and not public.is_admin(v_uid) then
    raise exception 'NOT_ALLOWED';
  end if;

  if exists (
    select 1 from public.bulk_deal_tokens
    where deal_id = p_deal_id and status = 'ISSUED'
  ) then
    raise exception 'CANNOT_DELETE_ACTIVE_TOKENS';
  end if;

  for v_pledger in
    select user_id from public.bulk_deal_pledges
    where deal_id = p_deal_id and deposit_status = 'PAID'
  loop
    begin
      insert into public.notifications (user_id, type, title, body, deep_link, metadata)
      values (
        v_pledger,
        'BULK_DEAL_DEPOSIT_REJECTED',
        'Campaign cancelled',
        'The business removed "' || left(v_deal.title, 60) || '" — your paid deposit needs to be sorted out with them directly.',
        '/business/' || v_deal.business_id,
        jsonb_build_object(
          'dealId', v_deal.id,
          'dealTitle', v_deal.title,
          'targetId', v_deal.business_id,
          'targetType', 'BUSINESS',
          'statusPill', 'Cancelled',
          'tone', 'danger',
          'actions', jsonb_build_array('VIEW_DEAL')
        )
      );
    exception when others then null;
    end;
  end loop;

  delete from public.bulk_deals where id = p_deal_id;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.bulk_deal_extend(p_deal_id text, p_new_closes_at timestamp with time zone)
 RETURNS bulk_deals
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid text := auth.uid()::text;
  v_deal public.bulk_deals%rowtype;
  v_pledger record;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;

  select * into v_deal from public.bulk_deals where id = p_deal_id;
  if not found then raise exception 'DEAL_NOT_FOUND'; end if;

  if v_deal.owner_user_id <> v_uid
     and not public.has_business_scope(v_deal.business_id, v_uid, 'catalog')
     and not public.is_admin(v_uid) then
    raise exception 'NOT_OWNER';
  end if;

  if v_deal.close_outcome is not null then raise exception 'DEAL_ALREADY_RESOLVED'; end if;
  if p_new_closes_at <= now() then raise exception 'DEADLINE_MUST_BE_FUTURE'; end if;

  update public.bulk_deals set closes_at = p_new_closes_at, closed_at = null where id = p_deal_id
  returning * into v_deal;

  for v_pledger in select user_id from public.bulk_deal_pledges where deal_id = p_deal_id loop
    begin
      insert into public.notifications (user_id, type, title, body, deep_link, metadata)
      values (
        v_pledger.user_id,
        'BULK_DEAL_EXTENDED',
        '"' || left(v_deal.title, 60) || '" got more time',
        'The business extended this campaign — it''s still collecting pledges.',
        '/business/' || v_deal.business_id,
        jsonb_build_object(
          'dealId', v_deal.id,
          'dealTitle', v_deal.title,
          'scheduledFor', p_new_closes_at,
          'dateLabel', to_char(p_new_closes_at, 'DD Mon YYYY'),
          'progressCurrent', v_deal.pledged_quantity,
          'progressTarget', v_deal.moq,
          'targetId', v_deal.business_id,
          'targetType', 'BUSINESS',
          'statusPill', 'Extended',
          'tone', 'warning',
          'actions', jsonb_build_array('VIEW_DEAL', 'SHARE_DEAL')
        )
      );
    exception when others then null;
    end;
  end loop;

  return v_deal;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.bulk_deal_pledge_claim_deposit(p_deal_id text, p_method text, p_reference text DEFAULT NULL::text)
 RETURNS bulk_deal_pledges
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid text := auth.uid()::text;
  v_deal public.bulk_deals%rowtype;
  v_pledge public.bulk_deal_pledges%rowtype;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;
  if p_method is null or p_method not in ('UPI','CASH') then
    raise exception 'INVALID_METHOD';
  end if;

  select * into v_deal from public.bulk_deals where id = p_deal_id;
  if not found then raise exception 'DEAL_NOT_FOUND'; end if;
  if v_deal.closed_at is not null then raise exception 'DEAL_CLOSED'; end if;

  select * into v_pledge from public.bulk_deal_pledges where deal_id = p_deal_id and user_id = v_uid for update;
  if not found then raise exception 'NOT_PLEDGED'; end if;
  if v_pledge.deposit_status not in ('UNPAID','REJECTED') then raise exception 'INVALID_TRANSITION'; end if;

  if v_deal.deposit_amount is null then raise exception 'NO_DEPOSIT_REQUIRED'; end if;

  update public.bulk_deal_pledges
     set deposit_method = p_method,
         deposit_status = 'PENDING_CONFIRM',
         deposit_amount = v_deal.deposit_amount,
         deposit_reference = nullif(left(trim(coalesce(p_reference,'')), 200), '')
   where deal_id = p_deal_id and user_id = v_uid
  returning * into v_pledge;

  begin
    insert into public.notifications (user_id, type, title, body, deep_link, entity_type, entity_id, metadata)
    values (
      v_deal.owner_user_id,
      'BULK_DEAL_DEPOSIT_CLAIMED',
      'Deposit claim to verify',
      'A pledger says they paid the ₹' || v_deal.deposit_amount::text
        || ' deposit for "' || left(v_deal.title, 60) || '" — confirm or reject.',
      '/business/' || v_deal.business_id || '/manage/bulk-deals/' || v_deal.id,
      'BUSINESS',
      v_deal.business_id,
      jsonb_build_object(
        'dealId', v_deal.id,
        'dealTitle', v_deal.title,
        'depositAmount', v_deal.deposit_amount,
        'paymentRef', nullif(left(trim(coalesce(p_reference,'')), 200), ''),
        'paymentMethod', p_method,
        'pledgerUserId', v_uid,
        'targetId', v_deal.business_id,
        'targetType', 'BUSINESS',
        'statusPill', 'Pending Verification',
        'tone', 'warning',
        'actions', jsonb_build_array('CONFIRM_DEPOSIT', 'REJECT_DEPOSIT', 'VIEW_DEAL')
      )
    );
  exception when others then null;
  end;

  return v_pledge;
end
$function$
;

CREATE OR REPLACE FUNCTION public.bulk_deal_pledge_confirm_deposit(p_deal_id text, p_pledger_user_id text)
 RETURNS bulk_deal_pledges
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid text := auth.uid()::text;
  v_deal public.bulk_deals%rowtype;
  v_pledge public.bulk_deal_pledges%rowtype;
  v_paid_qty integer;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;

  select * into v_deal from public.bulk_deals where id = p_deal_id;
  if not found then raise exception 'DEAL_NOT_FOUND'; end if;
  if not public.has_business_access(v_deal.business_id, v_uid) then raise exception 'NOT_AUTHORIZED'; end if;

  select * into v_pledge from public.bulk_deal_pledges where deal_id = p_deal_id and user_id = p_pledger_user_id for update;
  if not found then raise exception 'PLEDGE_NOT_FOUND'; end if;
  if v_pledge.deposit_status <> 'PENDING_CONFIRM' then raise exception 'INVALID_TRANSITION'; end if;

  update public.bulk_deal_pledges set deposit_status = 'PAID'
   where deal_id = p_deal_id and user_id = p_pledger_user_id
  returning * into v_pledge;

  select coalesce(sum(quantity), 0) into v_paid_qty
    from public.bulk_deal_pledges
   where deal_id = p_deal_id and deposit_status = 'PAID';

  begin
    insert into public.notifications (user_id, type, title, body, deep_link, metadata)
    values (
      p_pledger_user_id,
      'BULK_DEAL_DEPOSIT_CONFIRMED',
      'Deposit confirmed',
      'Your deposit for "' || left(v_deal.title, 60) || '" was confirmed.',
      '/business/' || v_deal.business_id,
      jsonb_build_object(
        'dealId', v_deal.id,
        'dealTitle', v_deal.title,
        'depositAmount', v_pledge.deposit_amount,
        'progressCurrent', v_paid_qty,
        'progressTarget', v_deal.moq,
        'targetId', v_deal.business_id,
        'targetType', 'BUSINESS',
        'statusPill', 'Deposit Paid',
        'tone', 'success',
        'actions', jsonb_build_array('VIEW_DEAL')
      )
    );
  exception when others then null;
  end;

  return v_pledge;
end
$function$
;

CREATE OR REPLACE FUNCTION public.bulk_deal_pledge_join(p_deal_id text, p_quantity integer DEFAULT 1, p_notes text DEFAULT NULL::text, p_delivery_address text DEFAULT NULL::text)
 RETURNS bulk_deals
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid text := auth.uid()::text;
  v_deal public.bulk_deals%rowtype;
  v_mine integer;
  v_others integer;
  v_total_pledged integer;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;
  if p_quantity is null or p_quantity < 1 then raise exception 'INVALID_QUANTITY'; end if;

  select * into v_deal from public.bulk_deals where id = p_deal_id for update;
  if not found then raise exception 'DEAL_NOT_FOUND'; end if;
  if v_deal.status <> 'ACTIVE' then raise exception 'DEAL_NOT_ACTIVE'; end if;
  if v_deal.closed_at is not null then raise exception 'DEAL_CLOSED'; end if;
  if v_deal.owner_user_id = v_uid then raise exception 'OWNER_CANNOT_PLEDGE'; end if;

  if v_deal.fulfillment_type = 'DOORSTEP'
     and nullif(trim(coalesce(p_delivery_address, '')), '') is null then
    raise exception 'DELIVERY_ADDRESS_REQUIRED';
  end if;

  if exists (
    select 1 from public.bulk_deal_pledges
    where deal_id = p_deal_id and user_id = v_uid and deposit_status in ('PAID', 'PENDING_CONFIRM')
      and quantity <> p_quantity
  ) then
    raise exception 'CANNOT_MODIFY_PAID_PLEDGE';
  end if;

  if v_deal.available_quota is not null then
    select quantity into v_mine
      from public.bulk_deal_pledges where deal_id = p_deal_id and user_id = v_uid;
    v_others := greatest(coalesce(v_deal.pledged_quantity, 0) - coalesce(v_mine, 0), 0);
    if v_others + p_quantity > v_deal.available_quota then
      raise exception 'INSUFFICIENT_QUOTA';
    end if;
  end if;

  insert into public.bulk_deal_pledges (deal_id, user_id, quantity, notes, delivery_address)
  values (p_deal_id, v_uid, p_quantity,
          nullif(left(trim(coalesce(p_notes,'')), 300), ''),
          nullif(left(trim(coalesce(p_delivery_address,'')), 400), ''))
  on conflict (deal_id, user_id) do update
    set quantity = excluded.quantity,
        notes = excluded.notes,
        delivery_address = excluded.delivery_address;

  select coalesce(sum(quantity), 0) into v_total_pledged from public.bulk_deal_pledges where deal_id = p_deal_id;

  update public.bulk_deals
     set pledged_quantity = v_total_pledged
   where id = p_deal_id
  returning * into v_deal;

  begin
    insert into public.notifications (user_id, type, title, body, deep_link, entity_type, entity_id, metadata)
    values (
      v_deal.owner_user_id,
      'BULK_DEAL_PLEDGE',
      'New deal pledge',
      'Someone joined your bulk deal for ' || v_deal.title || '.',
      '/deals/' || p_deal_id,
      case when v_deal.business_id is not null then 'BUSINESS' else 'CUSTOMER' end,
      coalesce(v_deal.business_id, v_deal.owner_user_id),
      jsonb_build_object('deal_id', p_deal_id, 'businessId', v_deal.business_id, 'quantity', p_quantity)
    );
  exception when others then
    null;
  end;

  return v_deal;
end $function$
;

CREATE OR REPLACE FUNCTION public.bulk_deal_pledge_leave(p_deal_id text)
 RETURNS bulk_deals
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid text := auth.uid()::text;
  v_deal public.bulk_deals%rowtype;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;

  select * into v_deal from public.bulk_deals where id = p_deal_id for update;
  if not found then raise exception 'DEAL_NOT_FOUND'; end if;
  if v_deal.closed_at is not null then raise exception 'DEAL_CLOSED'; end if;

  delete from public.bulk_deal_pledges where deal_id = p_deal_id and user_id = v_uid;

  update public.bulk_deals
     set pledged_quantity = (select coalesce(sum(quantity), 0) from public.bulk_deal_pledges where deal_id = p_deal_id)
   where id = p_deal_id
  returning * into v_deal;

  return v_deal;
end
$function$
;

CREATE OR REPLACE FUNCTION public.bulk_deal_pledge_reject_deposit(p_deal_id text, p_pledger_user_id text)
 RETURNS bulk_deal_pledges
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid text := auth.uid()::text;
  v_deal public.bulk_deals%rowtype;
  v_pledge public.bulk_deal_pledges%rowtype;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;

  select * into v_deal from public.bulk_deals where id = p_deal_id;
  if not found then raise exception 'DEAL_NOT_FOUND'; end if;
  if not public.has_business_access(v_deal.business_id, v_uid) then raise exception 'NOT_AUTHORIZED'; end if;

  select * into v_pledge from public.bulk_deal_pledges where deal_id = p_deal_id and user_id = p_pledger_user_id for update;
  if not found then raise exception 'PLEDGE_NOT_FOUND'; end if;
  if v_pledge.deposit_status <> 'PENDING_CONFIRM' then raise exception 'INVALID_TRANSITION'; end if;

  update public.bulk_deal_pledges set deposit_status = 'REJECTED'
   where deal_id = p_deal_id and user_id = p_pledger_user_id
  returning * into v_pledge;

  begin
    insert into public.notifications (user_id, type, title, body, deep_link, metadata)
    values (
      p_pledger_user_id,
      'BULK_DEAL_DEPOSIT_REJECTED',
      'Couldn''t verify your deposit',
      'The business could not verify your deposit for "' || left(v_deal.title, 60) || '". You can try again.',
      '/business/' || v_deal.business_id,
      jsonb_build_object(
        'dealId', v_deal.id,
        'dealTitle', v_deal.title,
        'depositAmount', v_deal.deposit_amount,
        'targetId', v_deal.business_id,
        'targetType', 'BUSINESS',
        'statusPill', 'Deposit Rejected',
        'tone', 'danger',
        'actions', jsonb_build_array('VIEW_DEAL')
      )
    );
  exception when others then null;
  end;

  return v_pledge;
end
$function$
;

CREATE OR REPLACE FUNCTION public.bulk_deal_redemption_stats(p_deal_id text)
 RETURNS TABLE(total integer, redeemed integer, pending integer)
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select count(*)::int,
         count(*) filter (where status = 'REDEEMED')::int,
         count(*) filter (where status = 'ISSUED')::int
    from public.bulk_deal_tokens
   where deal_id = p_deal_id;
$function$
;

CREATE OR REPLACE FUNCTION public.bulk_deal_token_redeem(p_token_code text, p_business_id text DEFAULT NULL::text)
 RETURNS bulk_deal_tokens
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid text := auth.uid()::text;
  v_token public.bulk_deal_tokens%rowtype;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;

  select * into v_token from public.bulk_deal_tokens
   where token_code = upper(trim(p_token_code)) for update;
  if not found then raise exception 'TOKEN_NOT_FOUND'; end if;

  -- BLK-5: Guard against cross-store redemption for multi-location businesses
  if p_business_id is not null and v_token.business_id is not null and v_token.business_id <> p_business_id then
    raise exception 'WRONG_BUSINESS_LOCATION';
  end if;

  if not (
    v_token.issuer_user_id = v_uid
    or (v_token.business_id is not null and public.has_business_scope(v_token.business_id, v_uid, 'appointments'))
    or (v_token.business_id is not null and public.has_business_scope(v_token.business_id, v_uid, 'catalog'))
    or public.is_admin(v_uid)
  ) then
    raise exception 'NOT_AUTHORIZED_TO_REDEEM';
  end if;

  if v_token.status = 'REDEEMED' then raise exception 'ALREADY_REDEEMED'; end if;
  if v_token.status = 'EXPIRED' or (v_token.valid_until is not null and v_token.valid_until < now()) then
    raise exception 'TOKEN_EXPIRED';
  end if;

  update public.bulk_deal_tokens
     set status = 'REDEEMED', redeemed_at = now(), redeemed_by = v_uid
   where id = v_token.id and status = 'ISSUED'
  returning * into v_token;

  if not found then raise exception 'ALREADY_REDEEMED'; end if;
  return v_token;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.bulk_deal_tokens_for_deal(p_deal_id text)
 RETURNS SETOF bulk_deal_tokens
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid text := auth.uid()::text;
  v_deal public.bulk_deals%rowtype;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;
  select * into v_deal from public.bulk_deals where id = p_deal_id;
  if not found then raise exception 'DEAL_NOT_FOUND'; end if;
  if not (public.has_business_access(v_deal.business_id, v_uid) or public.is_admin()) then
    raise exception 'NOT_AUTHORIZED';
  end if;

  return query select * from public.bulk_deal_tokens where deal_id = p_deal_id order by created_at desc;
end
$function$
;

CREATE OR REPLACE FUNCTION public.bump_business_metric(p_business_id text, p_metric text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if p_metric = 'view' then
    update public.businesses
      set view_count = coalesce(view_count, 0) + 1
      where id = p_business_id;

    insert into public.business_view_logs(business_id)
      values (p_business_id);

  elsif p_metric = 'call' then
    update public.businesses
      set call_count = coalesce(call_count, 0) + 1
      where id = p_business_id;

  elsif p_metric = 'directions' then
    update public.businesses
      set directions_count = coalesce(directions_count, 0) + 1
      where id = p_business_id;
  end if;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.bump_provider_views(p_provider_id text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  UPDATE public.providers
     SET view_count = COALESCE(view_count, 0) + 1
   WHERE id = p_provider_id;

  INSERT INTO public.provider_view_logs (provider_id, viewed_at)
  VALUES (p_provider_id, now());
END;
$function$
;

CREATE OR REPLACE FUNCTION public.bump_queue_line_changed()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_business_id text;
begin
  if tg_op = 'DELETE' then
    v_business_id := old.business_id;
  else
    v_business_id := new.business_id;
  end if;

  -- now() is fixed for the transaction, so a bulk change (e.g.
  -- close_stale_queue_tokens) announces each business's line once, not per row.
  update public.queue_settings
     set line_changed_at = now()
   where business_id = v_business_id
     and line_changed_at is distinct from now();

  -- A token moving between businesses isn't expected, but announce both lines.
  if tg_op = 'UPDATE' and old.business_id is distinct from new.business_id then
    update public.queue_settings
       set line_changed_at = now()
     where business_id = old.business_id
       and line_changed_at is distinct from now();
  end if;

  return null;
end $function$
;

CREATE OR REPLACE FUNCTION public.business_active_deliveries(p_business_id text)
 RETURNS TABLE(id text, appointment_id text, status text, live_status text, agent_user_id text, agent_name text, agent_avatar text, agent_phone text, customer_name text, delivery_address_line text, delivery_lat double precision, delivery_lng double precision, delivery_eta_text text, scheduled_for timestamp with time zone, date_label text, time_label text, batch_id text, stop_order integer, batch_status text, agent_lat double precision, agent_lng double precision, agent_heading double precision, handoff_verified boolean, created_at timestamp with time zone, delivered_at timestamp with time zone, position_at timestamp with time zone, picked_up_at timestamp with time zone, started_at timestamp with time zone, arrived_at timestamp with time zone, cancel_reason text, cancel_note text, cancelled_by text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_uid text := auth.uid()::text;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;
  if not public.has_business_scope(p_business_id, v_uid, 'appointments') then
    raise exception 'NOT_ALLOWED';
  end if;

  return query
  select d.id, d.appointment_id,
    d.status, d.live_status,
    d.agent_user_id, coalesce(au.name, 'Delivery agent'), au.avatar, au.phone,
    coalesce(a.customer_name, 'Customer'), a.delivery_address_line,
    a.delivery_lat, a.delivery_lng,
    a.delivery_eta_text,
    a.scheduled_for, a.date_label, a.time_label,
    d.batch_id, d.stop_order, batch.status,
    coalesce(batch.lat, d.lat), coalesce(batch.lng, d.lng), coalesce(batch.heading, d.heading),
    d.handoff_verified,
    d.created_at, d.delivered_at,
    coalesce(batch.position_at, d.position_at), d.picked_up_at, d.started_at, d.arrived_at,
    d.cancel_reason, d.cancel_note, d.cancelled_by
  from public.appointment_deliveries d
  join public.appointments a on a.id = d.appointment_id
  left join public.users au on au.id = d.agent_user_id
  left join public.delivery_batches batch on batch.id = d.batch_id
  where d.business_id = p_business_id
  order by
    case d.status when 'EN_ROUTE' then 0 when 'ARRIVED' then 1 when 'ASSIGNED' then 2 else 3 end,
    coalesce(d.stop_order, 999),
    d.created_at desc;
end $function$
;

CREATE OR REPLACE FUNCTION public.business_cash_outstanding(p_business_id text)
 RETURNS TABLE(appointment_id text, customer_name text, amount numeric, delivered_at timestamp with time zone, agent_name text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if auth.uid() is null then raise exception 'UNAUTHENTICATED'; end if;
  if not public.has_business_scope(p_business_id, auth.uid()::text, 'money') then raise exception 'NOT_ALLOWED'; end if;
  return query
    select a.id, a.customer_name, a.cash_outstanding_amount, d.delivered_at, public.person_first_name(d.agent_user_id)
      from public.appointments a
      join public.appointment_deliveries d on d.appointment_id = a.id and d.status = 'DELIVERED'
     where a.target_type = 'BUSINESS' and a.target_id = p_business_id
       and a.cash_outstanding_amount > 0 and a.payment_status is distinct from 'PAID'
     order by d.delivered_at desc;
end $function$
;

CREATE OR REPLACE FUNCTION public.business_cash_to_settle(p_business_id text)
 RETURNS TABLE(agent_user_id text, agent_name text, orders integer, amount numeric, oldest timestamp with time zone)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if auth.uid() is null then raise exception 'UNAUTHENTICATED'; end if;
  if not public.has_business_scope(p_business_id, auth.uid()::text, 'money') then raise exception 'NOT_ALLOWED'; end if;
  return query
    select d.agent_user_id, coalesce(nullif(trim(u.name), ''), u.alias, 'Rider'),
           count(*)::int, sum(coalesce(a.cash_collected_amount, a.payment_amount, 0)), min(a.cash_collected_at)
      from public.appointments a
      join public.appointment_deliveries d on d.appointment_id = a.id and d.status = 'DELIVERED'
      left join public.users u on u.id = d.agent_user_id
     where a.target_type = 'BUSINESS' and a.target_id = p_business_id
       and a.cash_collected_at is not null and a.cash_settled_at is null
     group by d.agent_user_id, u.name, u.alias
     order by min(a.cash_collected_at);
end $function$
;

CREATE OR REPLACE FUNCTION public.business_delivery_queue(p_business_id text)
 RETURNS TABLE(appointment_id text, customer_name text, delivery_address_line text, scheduled_for timestamp with time zone, time_label text, is_asap boolean, package_name text, package_price numeric, delivery_fee integer, ready_at timestamp with time zone, payment_method text, payment_status text, is_out_of_range boolean, created_at timestamp with time zone)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if auth.uid() is null then raise exception 'UNAUTHENTICATED'; end if;
  if not public.has_business_scope(p_business_id, auth.uid()::text, 'appointments') then raise exception 'NOT_ALLOWED'; end if;
  return query
    select a.id, a.customer_name, a.delivery_address_line, a.scheduled_for, a.time_label, a.is_asap,
           a.package_name, a.package_price, a.delivery_fee, a.ready_at, a.payment_method, a.payment_status,
           coalesce(a.is_out_of_range, false), a.created_at
      from public.appointments a
     where a.target_type = 'BUSINESS' and a.target_id = p_business_id
       and a.fulfillment_type = 'DELIVERY' and a.status = 'ACCEPTED'
       and not exists (
         select 1 from public.appointment_deliveries d
          where d.appointment_id = a.id and d.status in ('ASSIGNED', 'EN_ROUTE', 'ARRIVED', 'DELIVERED')
       )
     order by (a.ready_at is null), a.scheduled_for;
end $function$
;

CREATE OR REPLACE FUNCTION public.business_delivery_stats(p_business_id text, p_days integer DEFAULT 30)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_since timestamptz := now() - make_interval(days => greatest(1, least(coalesce(p_days, 30), 365)));
  v_out jsonb;
begin
  if auth.uid() is null then raise exception 'UNAUTHENTICATED'; end if;
  if not public.has_business_scope(p_business_id, auth.uid()::text, 'money') then raise exception 'NOT_ALLOWED'; end if;

  select jsonb_build_object(
    'days', greatest(1, least(coalesce(p_days, 30), 365)),
    'delivered', count(*) filter (where d.status = 'DELIVERED'),
    'cancelled', count(*) filter (where d.status = 'CANCELLED'),
    'avg_minutes', (round(avg(extract(epoch from (d.delivered_at - coalesce(d.started_at, d.created_at))) / 60.0)
                      filter (where d.status = 'DELIVERED' and d.delivered_at is not null)))::int,
    'fees_collected', coalesce(sum(a.delivery_fee) filter (where d.status = 'DELIVERED'), 0),
    'per_agent', coalesce((
      select jsonb_agg(jsonb_build_object('agent_user_id', x.agent_user_id, 'name', x.name, 'delivered', x.n) order by x.n desc)
        from (
          select d2.agent_user_id, coalesce(nullif(trim(u.name), ''), u.alias, 'Rider') as name, count(*) as n
            from public.appointment_deliveries d2
            left join public.users u on u.id = d2.agent_user_id
           where d2.business_id = p_business_id and d2.status = 'DELIVERED' and d2.created_at >= v_since
           group by d2.agent_user_id, u.name, u.alias
        ) x
    ), '[]'::jsonb)
  ) into v_out
  from public.appointment_deliveries d
  join public.appointments a on a.id = d.appointment_id
  where d.business_id = p_business_id and d.created_at >= v_since;

  return v_out;
end $function$
;

CREATE OR REPLACE FUNCTION public.business_delivery_team(p_business_id text)
 RETURNS TABLE(user_id text, name text, avatar text, is_self boolean, on_duty boolean)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select u.id, coalesce(nullif(u.alias, ''), nullif(u.name, ''), 'Rider'),
         u.avatar, u.id = (select auth.uid())::text, coalesce(d.on_duty, false)
  from (
    select b.owner_user_id as user_id from public.businesses b where b.id = p_business_id
    union
    select s.grantee_user_id from public.business_access_sessions s
    where s.business_id = p_business_id and s.status = 'ACTIVE'
      and (s.expires_at is null or s.expires_at > now())
      and 'delivery' = any(s.scopes)
      and private.business_session_available(s.source, s.terminal_auth_session_id, s.grantee_user_id)
  ) roster
  join public.users u on u.id = roster.user_id
  left join public.delivery_agent_duty d on d.user_id = roster.user_id
  where public.has_business_scope(p_business_id, (select auth.uid())::text, 'appointments')
  order by 4 desc, 2, 1;
$function$
;

CREATE OR REPLACE FUNCTION public.business_login_attempt(p_login_id text, p_password text)
 RETURNS TABLE(status text, business_id text, session_id uuid, business_name text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare
  v_uid text := auth.uid()::text;
  v_auth_session_id uuid := (auth.jwt() ->> 'session_id')::uuid;
  v_login_key text := lower(trim(coalesce(p_login_id, '')));
  v_attempt public.business_login_attempts%rowtype;
  v_cred public.business_login_credentials%rowtype;
  v_owner text;
  v_name text;
  v_grantee text;
  v_existing public.business_access_sessions%rowtype;
  v_status text;
  v_expires timestamptz;
  v_id uuid;
  v_hash text;
  v_password_matches boolean;
  v_max_attempts constant integer := 5;
  v_window constant interval := interval '15 minutes';
  v_dummy_hash constant text := '$2a$10$CXSUxhkNpnbyeflgDI/sMei3m6s9krMAI2wx72jT.YBXr.Agkk6H2';
begin
  if v_uid is null then
    raise exception 'Not authenticated';
  end if;

  if not exists (select 1 from auth.sessions s where s.id = v_auth_session_id and s.user_id::text = v_uid) then
    raise exception 'UNAUTHENTICATED';
  end if;

  if v_login_key = '' then
    return query select 'INVALID_CREDENTIALS'::text, null::text, null::uuid,
      'Invalid login id or password'::text;
    return;
  end if;

  select * into v_attempt
  from public.business_login_attempts
  where login_id = v_login_key and attempted_by = v_uid
  for update;

  if v_attempt.locked_until is not null and v_attempt.locked_until > now() then
    return query select 'LOCKED'::text, null::text, null::uuid,
      ('Too many failed attempts. Try again in ' ||
       greatest(1, ceil(extract(epoch from (v_attempt.locked_until - now())) / 60)::integer) ||
       ' minute(s).')::text;
    return;
  end if;

  select * into v_cred
  from public.business_login_credentials c
  where lower(trim(c.login_id)) = v_login_key and c.is_enabled = true
  for share;

  v_hash := coalesce(nullif(v_cred.password_hash, ''), v_dummy_hash);
  v_password_matches := crypt(coalesce(p_password, ''), v_hash) = v_hash;

  if v_cred.business_id is null or p_password is null or not v_password_matches then
    insert into public.business_login_attempts
      (login_id, attempted_by, fail_count, last_attempt_at, locked_until)
    values (v_login_key, v_uid, 1, now(), null)
    on conflict (login_id, attempted_by) do update
    set fail_count = case
          when business_login_attempts.last_attempt_at <= now() - v_window
            or business_login_attempts.locked_until is not null
          then 1 else business_login_attempts.fail_count + 1 end,
        last_attempt_at = now(),
        locked_until = case
          when (case
            when business_login_attempts.last_attempt_at <= now() - v_window
              or business_login_attempts.locked_until is not null
            then 1 else business_login_attempts.fail_count + 1 end) >= v_max_attempts
          then now() + v_window else null end
    returning * into v_attempt;

    if v_attempt.locked_until is not null then
      return query select 'LOCKED'::text, null::text, null::uuid,
        'Too many failed attempts. Try again in 15 minutes.'::text;
    else
      return query select 'INVALID_CREDENTIALS'::text, null::text, null::uuid,
        'Invalid login id or password'::text;
    end if;
    return;
  end if;

  delete from public.business_login_attempts
  where login_id = v_login_key and attempted_by = v_uid;

  select b.owner_user_id, b.name into v_owner, v_name
  from public.businesses b where b.id = v_cred.business_id;
  if v_owner = v_uid then
    raise exception 'You already own this business';
  end if;

  select coalesce(nullif(trim(u.alias), ''), u.name, 'Someone') into v_grantee
  from public.users u where u.id = v_uid;

  perform pg_advisory_xact_lock(hashtextextended(v_cred.business_id || ':' || v_uid, 0));

  update public.business_access_sessions s
  set status = 'EXPIRED', decided_at = coalesce(s.decided_at, now())
  where s.business_id = v_cred.business_id and s.grantee_user_id = v_uid
    and s.source = 'SHARED_LOGIN' and s.terminal_auth_session_id = v_auth_session_id
    and s.status in ('PENDING', 'ACTIVE') and s.expires_at <= now();

  select * into v_existing
  from public.business_access_sessions s
  where s.business_id = v_cred.business_id and s.grantee_user_id = v_uid
    and s.status in ('PENDING', 'ACTIVE')
    and (s.source = 'GRANT' or s.terminal_auth_session_id = v_auth_session_id)
    and (s.expires_at is null or s.expires_at > now())
  order by s.requested_at desc limit 1;

  if v_existing.id is not null then
    return query select v_existing.status, v_existing.business_id, v_existing.id, v_name;
    return;
  end if;

  if v_cred.require_approval then
    v_status := 'PENDING';
    -- TMA-EXP-01: 24-hour expiration replaces the 30-second trap
    v_expires := now() + interval '24 hours';
  else
    v_status := 'ACTIVE';
    v_expires := now() + make_interval(hours => coalesce(v_cred.session_hours, 8));
  end if;

  -- TMA-SCOPE-01: Propagate owner-configured access_level and scopes to the session
  -- GAPS #53: tagged SHARED_LOGIN, so turning the shop login off can end exactly these sessions
  insert into public.business_access_sessions
    (business_id, grantee_user_id, status, decided_at, expires_at, access_level, scopes, source, terminal_auth_session_id)
  values (
    v_cred.business_id, v_uid, v_status,
    case when v_status = 'ACTIVE' then now() else null end,
    v_expires,
    coalesce(v_cred.access_level, 'SCOPED'),
    coalesce(v_cred.scopes, '{"appointments","queue","catalog","leads"}'),
    'SHARED_LOGIN', v_auth_session_id
  )
  returning id into v_id;

  begin
    insert into public.notifications (user_id, type, title, body, deep_link, entity_type, entity_id)
    values (
      v_owner, 'BUSINESS_ACCESS',
      case when v_status = 'PENDING' then 'Access request' else 'Business login' end,
      v_grantee || case when v_status = 'PENDING'
        then ' wants to manage ' || coalesce(v_name, 'your business') || '. Review in Team & access.'
        else ' logged in to manage ' || coalesce(v_name, 'your business') || '.' end,
      '/account/business-access', 'BUSINESS', v_cred.business_id
    );
  exception when others then null;
  end;

  return query select v_status, v_cred.business_id, v_id, v_name;
end
$function$
;

CREATE OR REPLACE FUNCTION public.business_manager_ids(p_business_id text)
 RETURNS SETOF text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select b.owner_user_id from public.businesses b where b.id = p_business_id and b.owner_user_id is not null
  union
  select s.grantee_user_id from public.business_access_sessions s
   where s.business_id = p_business_id and s.status = 'ACTIVE'
     and (s.expires_at is null or s.expires_at > now())
     and (s.access_level = 'FULL' or 'appointments' = any(s.scopes));
$function$
;

CREATE OR REPLACE FUNCTION public.business_slot_capacities(p_business_id text)
 RETURNS TABLE(package_id text, slot_capacity integer, max_party_size integer)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select ci.id,
         greatest(1, coalesce(ci.slot_capacity,
           (select b.default_slot_capacity from public.businesses b where b.id = p_business_id), 1)),
         greatest(1, ci.max_party_size)
  from public.catalog_items ci
  where ci.business_id = p_business_id;
$function$
;

CREATE OR REPLACE FUNCTION public.business_switch_package(p_business_id text, p_package_key text, p_reason text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
      declare
        v_uid text := (select auth.uid())::text;
        v_old_pkg text;
        v_open_count integer := 0;
      begin
        if v_uid is null then
          raise exception 'UNAUTHENTICATED';
        end if;

        if p_package_key not in (
          'dining','takeaway','salon',
          'shop','homeservice','learning','fitness','professional','events','stay','generic'
        ) then
          raise exception 'INVALID_PACKAGE_KEY';
        end if;

        select b.package_key
        into v_old_pkg
        from public.businesses b
        where b.id = p_business_id
          and b.deleted_at is null
          and (
            b.owner_user_id = v_uid
            or public.has_business_full_access(b.id, v_uid)
            or public.is_admin()
          )
        for update;

        if not found then
          raise exception 'NOT_ALLOWED';
        end if;

        select count(*)
        into v_open_count
        from public.appointments a
        where a.target_id = p_business_id
          and a.target_type = 'BUSINESS'
          and a.status in ('PENDING', 'ACCEPTED');

        update public.businesses
        set package_key = p_package_key,
            package_mismatch_dismissed_category = null
        where id = p_business_id;

        insert into public.package_switch_audit (
          business_id, actor_user_id, old_package_key, new_package_key, reason, open_orders_count
        ) values (
          p_business_id, v_uid, v_old_pkg, p_package_key, p_reason, v_open_count
        );

        return jsonb_build_object(
          'ok', true,
          'oldPackageKey', v_old_pkg,
          'newPackageKey', p_package_key,
          'openOrdersCount', v_open_count
        );
      end;
      $function$
;

CREATE OR REPLACE FUNCTION public.businesses_nearby(in_lng double precision, in_lat double precision, in_radius_km double precision DEFAULT 50, in_category text DEFAULT NULL::text, in_limit integer DEFAULT 20, in_offset integer DEFAULT 0, in_category_ids text[] DEFAULT NULL::text[], in_sort text DEFAULT 'nearby'::text)
 RETURNS SETOF businesses
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public'
AS $function$
declare
  v_effective_radius double precision;
  v_effective_limit  integer;
  v_is_anon          boolean := (auth.role() = 'anon' or auth.uid() is null);
  v_sort             text := lower(coalesce(in_sort, 'nearby'));
begin
  if in_lat is null or in_lng is null then
    return;
  end if;

  if in_lat < -90 or in_lat > 90 or in_lng < -180 or in_lng > 180 then
    raise exception 'INVALID_COORDINATES';
  end if;

  if v_is_anon then
    v_effective_radius := least(greatest(coalesce(in_radius_km, 1.0), 0.05), 1.0);
    v_effective_limit  := least(greatest(coalesce(in_limit, 20), 1), 25);
  else
    v_effective_radius := least(greatest(coalesce(in_radius_km, 50.0), 0.05), 20000.0);
    v_effective_limit  := least(greatest(coalesce(in_limit, 20), 1), 100);
  end if;

  return query
  select b.*
  from public.businesses b
  where b.status = 'ACTIVE'
    and b.owner_enabled = true
    and b.deleted_at is null
    and b.geom is not null
    and (in_category is null or b.category_id = in_category)
    and (in_category_ids is null or b.category_id = any(in_category_ids))
    and ST_DWithin(
      b.geom,
      ST_SetSRID(ST_MakePoint(in_lng, in_lat), 4326)::geography,
      v_effective_radius * 1000
    )
  order by
    case when v_sort = 'rating' then coalesce(b.is_boosted, false) end desc nulls last,
    case when v_sort = 'rating' then coalesce(b.rating_avg, 0) end desc nulls last,
    case when v_sort = 'rating' then coalesce(b.rating_count, 0) end desc nulls last,
    case when v_sort = 'new' then coalesce(b.is_new, false) end desc nulls last,
    case when v_sort = 'new' then b.opening_date end desc nulls last,
    case when v_sort = 'new' then b.created_at end desc nulls last,
    ST_Distance(b.geom, ST_SetSRID(ST_MakePoint(in_lng, in_lat), 4326)::geography) asc
  limit v_effective_limit
  offset greatest(coalesce(in_offset, 0), 0);
end;
$function$
;

CREATE OR REPLACE FUNCTION public.can_comment_on_post(p_post_id text)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  COMMENT_NEIGHBOR_KM constant double precision := 5;
  -- Deliberately generous for a human conversation and cheap for a script:
  -- 10 comments/minute is far past normal typing speed but well short of a flood.
  COMMENT_RATE_LIMIT  constant integer := 10;
  COMMENT_RATE_WINDOW constant interval := interval '1 minute';

  v_uid    text := auth.uid()::text;
  v_post   public.community_posts%rowtype;
  v_policy text;
  v_author text;
  v_radius double precision;
  v_lat    double precision;
  v_lng    double precision;
  v_recent integer;
begin
  if v_uid is null then return false; end if;

  select * into v_post from public.community_posts where id = p_post_id;
  if not found then return false; end if;

  v_author := v_post.author_user_id;
  -- coalesce covers a row written by an old client that only set the boolean.
  v_policy := coalesce(v_post.comment_policy, case when v_post.allow_comments then 'MUTUALS' else 'OFF' end);

  -- (a) The author may always comment on their own post, under every policy,
  --     and is exempt from the rate limit's window being consumed by others.
  if v_author is not null and v_author = v_uid then
    return true;
  end if;

  -- (b) Blocking wins over any policy, in both directions. Calls the internal
  --     pair-checker directly (v_uid/v_author are already known) rather than
  --     the client-facing is_blocked_between(text), which hardcodes one side
  --     to auth.uid() — that's still v_uid here, but going through the
  --     private helper avoids re-deriving it.
  if v_author is not null and public._user_blocks_exists(v_uid, v_author) then
    return false;
  end if;

  -- (c) Rate limit. Applied before the policy branches so it holds no matter
  --     which policy let the caller in. The advisory lock serializes
  --     concurrent calls from the SAME author for the rest of this
  --     transaction, closing the check-then-act race where two parallel
  --     comment inserts both read the count below before either commits and
  --     both slip in under the limit.
  perform pg_advisory_xact_lock(hashtextextended('comment_rate:' || v_uid, 0));
  select count(*) into v_recent
    from public.post_comments
   where author_user_id = v_uid
     and created_at > now() - COMMENT_RATE_WINDOW;
  if v_recent >= COMMENT_RATE_LIMIT then
    return false;
  end if;

  -- (d) The policy itself.
  if v_policy = 'OFF' then
    return false;
  end if;

  if v_policy = 'EVERYONE' then
    return true;
  end if;

  if v_policy = 'NEIGHBORS' and v_post.geom is not null then
    select lat, lng into v_lat, v_lng from public.users where id = v_uid;
    if v_lat is null or v_lng is null then
      -- No location on file: fall through to the MUTUALS test below rather than
      -- treating an unknown distance as "nearby".
      null;
    else
      v_radius := COMMENT_NEIGHBOR_KM;
      if v_post.author_type = 'business' then
        select least(v_radius, greatest(coalesce(nullif(b.broadcast_radius, 0), 5), 0))
          into v_radius
          from public.businesses b where b.id = v_post.author_ref_id;
      elsif v_post.author_type = 'provider' then
        select least(v_radius, greatest(coalesce(nullif(p.service_radius_km, 0), 5), 0))
          into v_radius
          from public.providers p where p.id = v_post.author_ref_id;
      end if;

      if ST_DWithin(
           v_post.geom,
           ST_SetSRID(ST_MakePoint(v_lng, v_lat), 4326)::geography,
           coalesce(v_radius, COMMENT_NEIGHBOR_KM) * 1000
         ) then
        return true;
      end if;
      return false;
    end if;
  end if;

  -- (e) MUTUALS — and the fallback for a NEIGHBORS post that can't be measured.
  --     Unchanged from 20260832: both directions must exist in `follows`.
  if v_author is null then return false; end if;
  return exists (
      select 1 from public.follows f
      where f.follower_user_id = v_uid
        and f.target_id = v_author
        and f.target_type in ('USER', 'user')
    ) and exists (
      select 1 from public.follows f
      where f.follower_user_id = v_author
        and f.target_id = v_uid
        and f.target_type in ('USER', 'user')
    );
end
$function$
;

CREATE OR REPLACE FUNCTION public.can_manage_business(p_business_id text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select public.has_business_access(p_business_id, (select auth.uid())::text);
$function$
;

CREATE OR REPLACE FUNCTION public.can_manage_business_stories(p_business_id text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select public.has_business_scope(p_business_id, (select auth.uid())::text, 'leads')
    or public.has_business_scope(p_business_id, (select auth.uid())::text, 'catalog');
$function$
;

CREATE OR REPLACE FUNCTION public.can_react_to_comment(p_comment_id text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select coalesce(
    (
      select public.can_comment_on_post(c.post_id)
      from public.post_comments c
      where c.id = p_comment_id
    ),
    false
  );
$function$
;

CREATE OR REPLACE FUNCTION public.can_read_business_notification(p_business_id text, p_type text, p_link text, p_metadata jsonb)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select p_type in ('BUSINESS_ACCESS', 'NEW_BUSINESS', 'NEW_PROVIDER', 'OFFER', 'RATING_REPLY')
    or case when private.notification_business_scope(p_type, p_link, p_metadata) is null
      then public.has_business_access(p_business_id, (select auth.uid())::text)
      else public.has_business_scope(p_business_id, (select auth.uid())::text,
                                    private.notification_business_scope(p_type, p_link, p_metadata))
    end;
$function$
;

CREATE OR REPLACE FUNCTION public.cancel_customer_deletion()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid text := auth.uid()::text;
  v_request public.profile_deletion_requests%rowtype;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;
  perform pg_advisory_xact_lock(hashtextextended(v_uid, 587319));
  if exists (select 1 from public.profile_deletion_requests
    where user_id = v_uid and target_type = 'CUSTOMER'
      and status = 'REVIEWING' and purge_lease_until is not null) then
    raise exception 'ACCOUNT_DELETION_CANNOT_CANCEL';
  end if;
  select * into v_request from public.profile_deletion_requests
    where user_id = v_uid and target_type = 'CUSTOMER' and status = 'PENDING'
    order by created_at, id limit 1 for update;
  if not found or v_request.created_at <= now() - interval '720 hours' then
    raise exception 'ACCOUNT_DELETION_CANNOT_CANCEL';
  end if;
  delete from public.profile_deletion_requests
    where user_id = v_uid and target_type = 'CUSTOMER' and status = 'PENDING';
  update public.users
    set customer_enabled = coalesce((v_request.prev_visibility ->> 'customerEnabled')::boolean, true)
    where id = v_uid;
  update public.businesses b
    set owner_enabled = coalesce((v_request.prev_visibility -> 'businesses' ->> b.id)::boolean, true)
    where b.owner_user_id = v_uid
      and (v_request.prev_visibility is null or v_request.prev_visibility -> 'businesses' ? b.id);
  update public.providers p
    set owner_enabled = coalesce((v_request.prev_visibility -> 'providers' ->> p.id)::boolean, true)
    where p.user_id = v_uid
      and (v_request.prev_visibility is null or v_request.prev_visibility -> 'providers' ? p.id);
end $function$
;

CREATE OR REPLACE FUNCTION public.cancel_delivery(p_delivery_id text, p_reason text, p_note text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid        text := auth.uid()::text;
  v_row        public.appointment_deliveries%rowtype;
  v_is_agent   boolean;
  v_is_manager boolean;
  v_actor      text;
  v_note       text := nullif(btrim(coalesce(p_note, '')), '');
  v_remaining  int;
  v_biz_name   text;
  v_customer   text;
  v_agent_uid  text;
  v_agent_name text;
  v_mgr        text;
  v_title      text;
  v_body       text;
  v_actions    jsonb;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;

  if p_reason is null or p_reason not in (
    'CUSTOMER_UNAVAILABLE','ADDRESS_PROBLEM','CUSTOMER_REFUSED',
    'UNSAFE','AGENT_EMERGENCY','OTHER'
  ) then
    raise exception 'INVALID_REASON';
  end if;

  if p_reason = 'OTHER' and v_note is null then
    raise exception 'Add a short note so the business knows what happened.';
  end if;

  select * into v_row from public.appointment_deliveries
   where id = p_delivery_id for update;
  if not found then raise exception 'DELIVERY_NOT_FOUND'; end if;

  if v_row.status in ('DELIVERED','CANCELLED') then
    raise exception 'This delivery is already closed.';
  end if;

  v_is_agent   := v_uid is not distinct from v_row.agent_user_id;
  v_is_manager := public.has_business_scope(v_row.business_id, v_uid, 'appointments');
  if not (v_is_agent or v_is_manager) then raise exception 'NOT_ALLOWED'; end if;
  v_actor := case when v_is_agent then 'AGENT' else 'BUSINESS' end;

  v_agent_uid := v_row.agent_user_id;

  update public.appointment_deliveries
     set status        = 'CANCELLED',
         live_status   = null,
         cancelled_at  = now(),
         cancelled_by  = v_actor,
         cancel_reason = p_reason,
         cancel_note   = v_note
   where id = p_delivery_id;

  if v_row.batch_id is not null then
    select count(*) into v_remaining
      from public.appointment_deliveries
     where batch_id = v_row.batch_id
       and status in ('ASSIGNED','EN_ROUTE','ARRIVED');
    if v_remaining = 0 then
      update public.delivery_batches
         set status = 'COMPLETED', completed_at = now()
       where id = v_row.batch_id
         and status in ('PENDING_ACCEPTANCE','ACCEPTED','IN_PROGRESS');
    end if;
  end if;

  select b.name into v_biz_name from public.businesses b where b.id = v_row.business_id;
  select a.customer_user_id into v_customer
    from public.appointments a where a.id = v_row.appointment_id;
  if v_agent_uid is not null then
    v_agent_name := public.person_first_name(v_agent_uid);
  end if;

  begin
    if v_actor = 'AGENT' then
      -- Everyone who runs the shop's orders is told, not only the owner (DLV-027).
      for v_mgr in select public.business_manager_ids(v_row.business_id) loop
        insert into public.notifications (user_id, type, title, body, deep_link, metadata, entity_type, entity_id)
        values (
          v_mgr,
          'DELIVERY',
          'Delivery couldn''t be completed',
          coalesce(v_agent_name, 'Your courier') || ' marked a delivery undeliverable (' || coalesce(p_reason, 'Issue reported') || ').',
          '/business/' || v_row.business_id || '/manage/appointments?tab=deliveries',
          jsonb_build_object(
            'deliveryId', p_delivery_id,
            'appointmentId', v_row.appointment_id,
            'cancelReason', p_reason,
            'cancelNote', v_note,
            'agentName', v_agent_name,
            'statusPill', 'Reassign',
            'tone', 'warning',
            'actions', jsonb_build_array('REASSIGN_DELIVERY')
          ),
          'BUSINESS',
          v_row.business_id
        );
      end loop;
    else
      if v_agent_uid is not null then
        insert into public.notifications (user_id, type, title, body, deep_link, metadata)
        values (
          v_agent_uid,
          'DELIVERY',
          'Delivery cancelled',
          coalesce(v_biz_name, 'The business') || ' cancelled a delivery on your run.',
          '/delivery',
          jsonb_build_object(
            'deliveryId', p_delivery_id,
            'appointmentId', v_row.appointment_id,
            'cancelReason', p_reason,
            'statusPill', 'Cancelled',
            'tone', 'danger'
          )
        );
      end if;
    end if;

    -- What the customer is told depends on why: "we are arranging another" is wrong when they were the reason.
    if v_customer is not null then
      if v_actor = 'AGENT' and p_reason = 'CUSTOMER_UNAVAILABLE' then
        v_title := 'We couldn''t reach you';
        v_body := coalesce(v_biz_name, 'The shop') || ' tried to deliver but you weren''t available. Tell them when you''re ready and they''ll send it again.';
        v_actions := jsonb_build_array('READY_FOR_REDELIVERY', 'TRACK_DELIVERY');
      elsif v_actor = 'AGENT' and p_reason = 'ADDRESS_PROBLEM' then
        v_title := 'Problem with your address';
        v_body := 'The rider couldn''t reach your address. Contact ' || coalesce(v_biz_name, 'the shop') || ' or tell them when you''re ready to try again.';
        v_actions := jsonb_build_array('READY_FOR_REDELIVERY', 'TRACK_DELIVERY');
      elsif v_actor = 'AGENT' and p_reason = 'CUSTOMER_REFUSED' then
        v_title := 'Delivery not completed';
        v_body := 'This delivery was marked as refused. If that is a mistake, please contact ' || coalesce(v_biz_name, 'the shop') || '.';
        v_actions := jsonb_build_array('TRACK_DELIVERY');
      else
        v_title := 'Delivery delayed';
        v_body := coalesce(v_biz_name, 'The business') || ' is arranging a new delivery for your order.';
        v_actions := jsonb_build_array('TRACK_DELIVERY');
      end if;

      insert into public.notifications (user_id, type, title, body, deep_link, metadata)
      values (
        v_customer,
        'DELIVERY',
        v_title,
        v_body,
        '/appointments',
        jsonb_build_object(
          'deliveryId', p_delivery_id,
          'appointmentId', v_row.appointment_id,
          'cancelReason', p_reason,
          'statusPill', 'Rescheduling',
          'tone', 'warning',
          'actions', v_actions
        )
      );
    end if;
  exception when others then null; end;
end $function$
;

CREATE OR REPLACE FUNCTION public.cancel_expired_agreements()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_ag record;
begin
  -- 12-hour confirmation window for PENDING agreements
  for v_ag in
    select * from public.agreements
    where status = 'PENDING'
      and created_at < now() - interval '12 hours'
  loop
    update public.agreements set status = 'CANCELLED' where id = v_ag.id;
    update public.requests set status = 'OPEN' where id = v_ag.request_id;
    -- Only revert proposals that were accepted or rejected, protecting WITHDRAWN proposals (A11)
    update public.proposals set status = 'SUBMITTED'
    where request_id = v_ag.request_id and status in ('ACCEPTED', 'REJECTED');
  end loop;

  -- 24h payment reminder
  insert into public.notifications (user_id, type, title, body, deep_link)
  select a.requester_user_id, 'AGREEMENT', 'Payment reminder',
         'You still need to pay for "' || coalesce(a.request_title, 'your agreement')
           || '" — this deal auto-cancels after 3 days unpaid.',
         '/agreement/' || a.id
    from public.agreements a
   where a.status = 'ACTIVE'
     and coalesce(a.payment_status, 'UNPAID') in ('UNPAID', 'REJECTED')
     and a.created_at < now() - interval '24 hours'
     and not exists (
       select 1 from public.notifications n
        where n.deep_link = '/agreement/' || a.id and n.title = 'Payment reminder'
     );

  -- 72h unpaid auto-cancel
  for v_ag in
    select * from public.agreements
    where status = 'ACTIVE'
      and coalesce(payment_status, 'UNPAID') in ('UNPAID', 'REJECTED')
      and created_at < now() - interval '72 hours'
  loop
    update public.agreements set status = 'CANCELLED' where id = v_ag.id;
    update public.requests set status = 'OPEN' where id = v_ag.request_id;
    update public.proposals set status = 'SUBMITTED'
    where request_id = v_ag.request_id and status in ('ACCEPTED', 'REJECTED');

    begin
      insert into public.notifications (user_id, type, title, body, deep_link)
      values
        (v_ag.requester_user_id, 'AGREEMENT', 'Agreement auto-cancelled',
         'Payment was never made for "' || coalesce(v_ag.request_title, 'your agreement') || '" — it has been cancelled.',
         '/agreement/' || v_ag.id),
        (v_ag.responder_user_id, 'AGREEMENT', 'Agreement auto-cancelled',
         'The unpaid agreement for "' || coalesce(v_ag.request_title, 'your agreement') || '" has been cancelled.',
         '/agreement/' || v_ag.id);
    exception when others then null;
    end;
  end loop;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.catalog_item_adjust_quantity(p_id text, p_delta integer)
 RETURNS catalog_items
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid text := auth.uid()::text;
  v_item public.catalog_items%rowtype;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;

  select * into v_item from public.catalog_items where id = p_id for update;
  if not found then raise exception 'ITEM_NOT_FOUND'; end if;
  if not public.has_business_scope(v_item.business_id, v_uid, 'catalog') then raise exception 'NOT_CATALOG_MANAGER'; end if;
  if coalesce(v_item.inventory_type, 'INFINITE') <> 'FINITE' then raise exception 'NOT_A_COUNTED_ITEM'; end if;

  update public.catalog_items
     set quantity = greatest(0, coalesce(quantity, 0) + p_delta),
         stock_status = (case when greatest(0, coalesce(quantity, 0) + p_delta) = 0 then 'OUT_OF_STOCK' else 'IN_STOCK' end)::public.stock_status
   where id = p_id
  returning * into v_item;

  return v_item;
end $function$
;

CREATE OR REPLACE FUNCTION public.category_counts_nearby(in_lng double precision DEFAULT NULL::double precision, in_lat double precision DEFAULT NULL::double precision, in_radius_km double precision DEFAULT NULL::double precision)
 RETURNS TABLE(category_id text, kind text, listings integer)
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public'
AS $function$
declare
  v_effective_radius double precision;
  v_is_anon          boolean := (auth.role() = 'anon' or auth.uid() is null);
begin
  if v_is_anon and (in_lat is null or in_lng is null) then
    return;
  end if;
  if in_lat is not null and (in_lat < -90 or in_lat > 90) then
    raise exception 'INVALID_COORDINATES';
  end if;
  if in_lng is not null and (in_lng < -180 or in_lng > 180) then
    raise exception 'INVALID_COORDINATES';
  end if;

  if v_is_anon then
    v_effective_radius := least(greatest(coalesce(in_radius_km, 1.0), 0.05), 1.0);
  elsif in_radius_km is not null then
    v_effective_radius := least(greatest(in_radius_km, 0.05), 20000.0);
  else
    v_effective_radius := null;
  end if;

  return query
  with viewer as (
    select case
      when in_lat is null or in_lng is null or v_effective_radius is null then null
      else ST_SetSRID(ST_MakePoint(in_lng, in_lat), 4326)::geography
    end as pt
  )
  select b.category_id, 'business'::text as kind, count(*)::integer as listings
    from public.businesses b
    cross join viewer v
   where b.status = 'ACTIVE'
     and b.owner_enabled = true
     and b.deleted_at is null
     and b.category_id is not null
     and (v.pt is null or (b.geom is not null and ST_DWithin(b.geom, v.pt, v_effective_radius * 1000)))
   group by b.category_id
  union all
  select p.category_id, 'provider'::text as kind, count(*)::integer as listings
    from public.providers p
    cross join viewer v
   where p.status = 'ACTIVE'
     and p.owner_enabled = true
     and p.deleted_at is null
     and p.category_id is not null
     and (v.pt is null or (p.geom is not null and ST_DWithin(p.geom, v.pt, v_effective_radius * 1000)))
   group by p.category_id;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.check_bulk_deal_target_and_close(p_deal_id text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_deal public.bulk_deals%rowtype;
  v_paid_qty integer;
begin
  select * into v_deal from public.bulk_deals where id = p_deal_id;
  if not found or v_deal.closed_at is not null then return; end if;

  select coalesce(sum(quantity), 0) into v_paid_qty
    from public.bulk_deal_pledges
   where deal_id = p_deal_id and deposit_status = 'PAID';

  if v_paid_qty >= v_deal.moq then
    perform public._bulk_deal_close_internal(p_deal_id, 'TARGET_HIT', 'FULFILLED');
  end if;
end
$function$
;

CREATE OR REPLACE FUNCTION public.check_self_vouch()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if exists (
    select 1 from public.providers
    where id = new.provider_id and user_id = new.from_user_id
  ) then
    raise exception 'CANNOT_VOUCH_FOR_SELF';
  end if;
  return new;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.claim_customer_purge(p_request_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid text;
begin
  select user_id into v_uid from public.profile_deletion_requests
    where id = p_request_id and target_type = 'CUSTOMER';
  if not found then return false; end if;
  perform pg_advisory_xact_lock(hashtextextended(v_uid, 587319));
  if exists (select 1 from public.profile_deletion_requests
    where user_id = v_uid and target_type = 'CUSTOMER'
      and status = 'REVIEWING' and purge_lease_until > now()) then
    return false;
  end if;
  update public.profile_deletion_requests
    set status = 'REVIEWING',
        purge_lease_until = now() + interval '20 minutes',
        updated_at = now()
    where id = p_request_id
      and target_type = 'CUSTOMER'
      and created_at <= now() - interval '720 hours'
      and (
        status = 'PENDING'
        or (status = 'REVIEWING' and purge_lease_until <= now())
      );
  return found;
end $function$
;

CREATE OR REPLACE FUNCTION public.claim_first_admin(p_login_id text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid text := auth.uid()::text;
begin
  if v_uid is null then
    raise exception 'Sign in to your STRYT account first.';
  end if;

  perform pg_advisory_xact_lock(hashtext('claim_first_admin'));

  if exists (select 1 from public.users where roles @> array['admin']) then
    raise exception 'An admin account already exists. Ask an existing admin to grant access from the console.';
  end if;
  if exists (select 1 from public.users where admin_login_id = p_login_id) then
    raise exception 'That admin ID is already taken.';
  end if;

  perform set_config('app.role_change_ok', 'true', true);

  update public.users u
     set roles = array_append(u.roles, 'admin'), admin_login_id = p_login_id
   where u.id = v_uid
     and not exists (select 1 from public.users a where a.roles @> array['admin']);

  if not found then
    raise exception 'Could not claim the admin account. Try again.';
  end if;
end $function$
;

CREATE OR REPLACE FUNCTION public.claim_recent_notification_digest()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_uid text := auth.uid()::text;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;
  perform 1 from public.users where id = v_uid and customer_deleted_at is null for share;
  if not found then return null; end if;
  return private.claim_recent_notification_digest();
end;
$function$
;

CREATE OR REPLACE FUNCTION public.clear_entity_password(p_kind text, p_current_password text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare
  v_uid text := auth.uid()::text;
  v_existing text;
begin
  if v_uid is null then raise exception 'Not authenticated'; end if;
  if p_kind not in ('business', 'provider') then raise exception 'Invalid kind'; end if;

  select case p_kind when 'business' then business_password_hash else provider_password_hash end
    into v_existing
    from public.users
   where id = v_uid;

  if v_existing is null then return; end if;

  if not public._verify_entity_password(p_kind, v_uid, coalesce(p_current_password, '')) then
    raise exception 'Current password is incorrect';
  end if;

  if p_kind = 'business' then
    update public.users
       set business_password_hash = null,
           business_recovery_question_id = null,
           business_recovery_question_text = null,
           business_recovery_answer_hash = null
     where id = v_uid;
  else
    update public.users
       set provider_password_hash = null,
           provider_recovery_question_id = null,
           provider_recovery_question_text = null,
           provider_recovery_answer_hash = null
     where id = v_uid;
  end if;

  delete from public.entity_password_attempts where owner_user_id = v_uid and kind = p_kind;
  delete from public.entity_recovery_attempts where owner_user_id = v_uid and kind = p_kind;

  insert into public.notifications (user_id, type, title, body, deep_link, metadata)
  values (v_uid, 'SYSTEM', 'Console password removed',
          'The ' || p_kind || ' console password on your account was removed just now, along with its backup reset ' ||
          'question. Anyone signed in as you can now open that console. If that wasn''t you, set a new password.',
          '/settings/security', jsonb_build_object('statusPill', 'Security', 'tone', 'danger'));
end;
$function$
;

CREATE OR REPLACE FUNCTION public.clear_switch_pin(p_current_pin text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare
  v_uid text := auth.uid()::text;
  v_existing_hash text;
begin
  if v_uid is null then raise exception 'Not authenticated'; end if;
  select switch_pin_hash into v_existing_hash from public.users where id = v_uid;
  if v_existing_hash is null then return; end if;
  if not public.verify_switch_pin(coalesce(p_current_pin, '')) then
    raise exception 'Current PIN is incorrect';
  end if;
  update public.users set switch_pin_hash = null where id = v_uid;
  delete from public.switch_pin_attempts where user_id = v_uid;
end
$function$
;

CREATE OR REPLACE FUNCTION public.close_expired_bulk_deals()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare d record;
begin
  for d in
    select id from public.bulk_deals
     where closed_at is null and closes_at is not null and closes_at < now()
  loop
    perform public._bulk_deal_close_internal(d.id, 'DEADLINE', null);
  end loop;
end
$function$
;

CREATE OR REPLACE FUNCTION public.close_expired_business_sessions()
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  update public.business_access_sessions
  set status = 'EXPIRED', decided_at = coalesce(decided_at, now())
  where status in ('PENDING', 'ACTIVE')
    and expires_at is not null
    and expires_at <= now();
$function$
;

CREATE OR REPLACE FUNCTION public.close_expired_requests()
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  update public.requests
  set status = 'EXPIRED'
  where status = 'OPEN'
    and expires_at is not null
    and expires_at < now();
$function$
;

CREATE OR REPLACE FUNCTION public.close_stale_queue_tokens()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  max_age     interval := interval '4 hours';
  inactivity  interval := interval '90 minutes';
  tz          text := 'Asia/Kolkata';
  today_start timestamptz := (date_trunc('day', now() at time zone tz) at time zone tz);
begin
  update public.queue_settings s
     set is_open = false, updated_at = now()
   where s.is_open = true
     and coalesce(s.last_activity_at, s.updated_at) < now() - inactivity
     and exists (
       select 1 from public.queue_tokens t
        where t.business_id = s.business_id
          and t.status in ('WAITING', 'CALLED')
          -- Someone has been waiting that long: a customer who has just joined a quiet queue does not close it.
          and t.created_at < now() - inactivity
     );

  with expired as (
    update public.queue_tokens t
       set status = 'EXPIRED',
           closed_reason = case
             when t.created_at < today_start        then 'DAY_ROLLOVER'
             when t.created_at < now() - max_age     then 'STALE'
             else 'SHOP_CLOSED' end
      from public.queue_settings s
     where t.business_id = s.business_id
       and t.status in ('WAITING', 'CALLED')
       and coalesce(t.payment_status, 'UNPAID') not in ('PENDING_CONFIRM', 'PAID')
       and (
            t.created_at < today_start
         or t.created_at < now() - max_age
         or (s.is_open = false and not (t.status = 'CALLED' and t.arrived_at is not null))
       )
    returning t.id, t.customer_user_id, t.business_id, t.closed_reason
  )
  insert into public.notifications (user_id, type, title, body, deep_link, metadata)
  select e.customer_user_id,
         'QUEUE_UPDATE',
         'Queue closed',
         coalesce(b.name, 'The shop') || ' closed its queue — you''ve been removed from the line.',
         '/queues',
         jsonb_build_object('avatarUrl', b.cover_image, 'actorName', b.name, 'statusPill', 'Closed', 'tone', 'neutral')
    from expired e
    left join public.businesses b on b.id = e.business_id
   where e.customer_user_id is not null;
exception
  when others then
    update public.queue_tokens t
       set status = 'EXPIRED',
           closed_reason = case
             when t.created_at < today_start    then 'DAY_ROLLOVER'
             when t.created_at < now() - max_age then 'STALE'
             else 'SHOP_CLOSED' end
      from public.queue_settings s
     where t.business_id = s.business_id
       and t.status in ('WAITING', 'CALLED')
       and coalesce(t.payment_status, 'UNPAID') not in ('PENDING_CONFIRM', 'PAID')
       and (
            t.created_at < today_start
         or t.created_at < now() - max_age
         or (s.is_open = false and not (t.status = 'CALLED' and t.arrived_at is not null))
       );
end
$function$
;

CREATE OR REPLACE FUNCTION public.comment_gate_reason(p_post_id text)
 RETURNS text
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid    text := auth.uid()::text;
  v_post   public.community_posts%rowtype;
  v_policy text;
begin
  if v_uid is null then return 'SIGN_IN'; end if;
  select * into v_post from public.community_posts where id = p_post_id;
  if not found then return 'NOT_FOUND'; end if;

  if v_post.author_user_id = v_uid then return 'OK'; end if;
  if public.can_comment_on_post(p_post_id) then return 'OK'; end if;

  v_policy := coalesce(v_post.comment_policy, case when v_post.allow_comments then 'MUTUALS' else 'OFF' end);
  if v_policy = 'OFF' then return 'OFF'; end if;
  if public._user_blocks_exists(v_uid, v_post.author_user_id) then return 'BLOCKED'; end if;
  if v_policy = 'NEIGHBORS' then return 'TOO_FAR'; end if;
  if v_policy = 'MUTUALS' then return 'NOT_MUTUAL'; end if;
  return 'RATE_LIMITED';
end
$function$
;

CREATE OR REPLACE FUNCTION public.community_comment_delete(p_id text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid text := auth.uid()::text;
  v_comment public.post_comments%rowtype;
  v_post_author text;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;

  select * into v_comment from public.post_comments where id = p_id;
  if not found then raise exception 'COMMENT_NOT_FOUND'; end if;

  select author_user_id into v_post_author from public.community_posts where id = v_comment.post_id;

  if v_comment.author_user_id is distinct from v_uid
     and v_post_author is distinct from v_uid then
    raise exception 'NOT_ALLOWED';
  end if;

  -- Replies would otherwise dangle under a parent that no longer exists.
  delete from public.comment_reactions where comment_id = p_id;
  delete from public.post_comments where parent_id = p_id;
  delete from public.post_comments where id = p_id;
  -- comments_count is corrected by trg_sync_post_comments_count (20260922).
end
$function$
;

CREATE OR REPLACE FUNCTION public.community_comment_set_pinned(p_id text, p_pinned boolean)
 RETURNS post_comments
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid text := auth.uid()::text;
  v_comment public.post_comments%rowtype;
  v_post_author text;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;

  select * into v_comment from public.post_comments where id = p_id;
  if not found then raise exception 'COMMENT_NOT_FOUND'; end if;

  select author_user_id into v_post_author from public.community_posts where id = v_comment.post_id;
  if v_post_author is distinct from v_uid then raise exception 'NOT_POST_AUTHOR'; end if;

  if coalesce(p_pinned, false) then
    update public.post_comments set pinned_at = null
     where post_id = v_comment.post_id and pinned_at is not null;
    update public.post_comments set pinned_at = now() where id = p_id returning * into v_comment;
  else
    update public.post_comments set pinned_at = null where id = p_id returning * into v_comment;
  end if;

  return v_comment;
end
$function$
;

CREATE OR REPLACE FUNCTION public.community_comment_update(p_id text, p_body text)
 RETURNS post_comments
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid text := auth.uid()::text;
  v_comment public.post_comments%rowtype;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;
  if length(trim(coalesce(p_body, ''))) < 1 then raise exception 'EMPTY_BODY'; end if;

  select * into v_comment from public.post_comments where id = p_id for update;
  if not found then raise exception 'COMMENT_NOT_FOUND'; end if;
  if v_comment.author_user_id is distinct from v_uid then raise exception 'NOT_YOUR_COMMENT'; end if;

  update public.post_comments
     set body = left(trim(p_body), 2000), edited_at = now()
   where id = p_id
  returning * into v_comment;

  return v_comment;
end
$function$
;

CREATE OR REPLACE FUNCTION public.community_poll_close(p_id text)
 RETURNS community_posts
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid text := auth.uid()::text;
  v_post public.community_posts%rowtype;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;

  select * into v_post from public.community_posts where id = p_id for update;
  if not found then raise exception 'POST_NOT_FOUND'; end if;
  if v_post.author_user_id is distinct from v_uid then raise exception 'NOT_YOUR_POST'; end if;
  if v_post.type is distinct from 'POLL' then raise exception 'NOT_A_POLL'; end if;

  update public.community_posts
     set poll_ends_at = least(coalesce(poll_ends_at, now()), now())
   where id = p_id
  returning * into v_post;

  return v_post;
end
$function$
;

CREATE OR REPLACE FUNCTION public.community_post_add_recommendation(p_post_id text, p_listing_type text, p_listing_id text, p_by_name text)
 RETURNS community_posts
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_uid  text := auth.uid()::text;
  v_post public.community_posts%rowtype;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;
  if p_listing_type not in ('BUSINESS', 'PROVIDER') then raise exception 'INVALID_LISTING_TYPE'; end if;
  if nullif(trim(coalesce(p_listing_id, '')), '') is null then raise exception 'INVALID_LISTING'; end if;

  -- Row lock: serialises concurrent recommenders, so the append below reads the array as it stands.
  select * into v_post from public.community_posts where id = p_post_id for update;
  if not found or v_post.hidden_at is not null then raise exception 'POST_NOT_FOUND'; end if;
  perform private.assert_not_blocked(v_uid, v_post.author_user_id);

  if not exists (
    select 1 from public.businesses
     where p_listing_type = 'BUSINESS' and id = p_listing_id and status = 'ACTIVE'
    union all
    select 1 from public.providers
     where p_listing_type = 'PROVIDER' and id = p_listing_id and status = 'ACTIVE'
  ) then
    raise exception 'INVALID_LISTING';
  end if;

  -- Recommending the same place again changes nothing, and one person cannot fill a post.
  if exists (
    select 1 from jsonb_array_elements(coalesce(v_post.recommendations, '[]'::jsonb)) r
     where r->>'byUserId' = v_uid and r->>'listingId' = p_listing_id
  ) then
    return v_post;
  end if;
  if (select count(*) from jsonb_array_elements(coalesce(v_post.recommendations, '[]'::jsonb)) r
       where r->>'byUserId' = v_uid) >= 5 then
    raise exception 'RECOMMENDATION_LIMIT';
  end if;

  -- p_by_name is ignored: the name comes from the account. It stays in the signature for installed apps.
  update public.community_posts
     set recommendations = coalesce(recommendations, '[]'::jsonb) || jsonb_build_array(
           jsonb_build_object('listingType', p_listing_type, 'listingId', p_listing_id,
             'byName', private.person_label(v_uid), 'byUserId', v_uid))
   where id = p_post_id
  returning * into v_post;
  return v_post;
end $function$
;

CREATE OR REPLACE FUNCTION public.community_post_delete(p_id text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid text := auth.uid()::text;
  v_author text;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;

  select author_user_id into v_author from public.community_posts where id = p_id for update;
  if not found then raise exception 'POST_NOT_FOUND'; end if;
  if v_author is distinct from v_uid then raise exception 'NOT_YOUR_POST'; end if;

  delete from public.post_comments where post_id = p_id;
  delete from public.post_likes where post_id = p_id;
  delete from public.poll_votes where post_id = p_id;
  delete from public.community_posts where id = p_id;
end
$function$
;

CREATE OR REPLACE FUNCTION public.community_post_hot_score(in_likes integer, in_comments integer, in_created_at timestamp with time zone)
 RETURNS double precision
 LANGUAGE sql
 IMMUTABLE PARALLEL SAFE
 SET search_path TO 'public'
AS $function$
  select (coalesce(in_likes, 0) + coalesce(in_comments, 0) * 2)::double precision
       / power(
           greatest(extract(epoch from (now() - coalesce(in_created_at, now()))) / 3600.0, 0) + 2,
           1.5
         );
$function$
;

CREATE OR REPLACE FUNCTION public.community_post_set_profile_visibility(p_id text, p_show boolean)
 RETURNS community_posts
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid text := auth.uid()::text;
  v_post public.community_posts%rowtype;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;

  select * into v_post from public.community_posts where id = p_id for update;
  if not found then raise exception 'POST_NOT_FOUND'; end if;
  if v_post.author_user_id is distinct from v_uid then raise exception 'NOT_YOUR_POST'; end if;

  update public.community_posts
     set show_on_profile = coalesce(p_show, true)
   where id = p_id
  returning * into v_post;

  return v_post;
end
$function$
;

CREATE OR REPLACE FUNCTION public.community_post_set_resolved(p_id text, p_resolved boolean)
 RETURNS community_posts
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid text := auth.uid()::text;
  v_post public.community_posts%rowtype;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;

  select * into v_post from public.community_posts where id = p_id for update;
  if not found then raise exception 'POST_NOT_FOUND'; end if;
  if v_post.author_user_id is distinct from v_uid then raise exception 'NOT_YOUR_POST'; end if;

  update public.community_posts set resolved = p_resolved where id = p_id returning * into v_post;
  return v_post;
end
$function$
;

CREATE OR REPLACE FUNCTION public.community_post_update(p_id text, p_title text, p_body text DEFAULT NULL::text, p_image text DEFAULT NULL::text, p_media text[] DEFAULT NULL::text[], p_image_alt text DEFAULT NULL::text, p_last_seen text DEFAULT NULL::text, p_reward text DEFAULT NULL::text, p_pickup_note text DEFAULT NULL::text, p_tagged_listing jsonb DEFAULT NULL::jsonb, p_clear_tagged_listing boolean DEFAULT false, p_comment_policy text DEFAULT NULL::text, p_hide_like_count boolean DEFAULT NULL::boolean)
 RETURNS community_posts
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid text := auth.uid()::text;
  v_post public.community_posts%rowtype;
  v_media text[];
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;

  select * into v_post from public.community_posts where id = p_id for update;
  if not found then raise exception 'POST_NOT_FOUND'; end if;
  if v_post.author_user_id is distinct from v_uid then raise exception 'NOT_YOUR_POST'; end if;
  if nullif(trim(coalesce(p_title, '')), '') is null then raise exception 'TITLE_REQUIRED'; end if;

  if p_comment_policy is not null
     and p_comment_policy not in ('EVERYONE', 'NEIGHBORS', 'MUTUALS', 'OFF') then
    raise exception 'INVALID_COMMENT_POLICY';
  end if;

  -- p_media null = "caller didn't say", so fall back to the single p_image it
  -- did send (that's the pre-media client, still shipping in an older app
  -- build / OTA bundle). An explicitly empty array means "remove the photos".
  v_media := coalesce(
    p_media,
    case when nullif(p_image, '') is null then '{}'::text[] else array[p_image] end
  );
  if coalesce(array_length(v_media, 1), 0) > 4 then
    raise exception 'TOO_MANY_PHOTOS';
  end if;

  update public.community_posts
     set title     = left(trim(p_title), 150),
         body      = nullif(left(trim(coalesce(p_body, '')), 2000), ''),
         media     = v_media,
         -- image stays the first photo so older read paths keep working.
         image     = v_media[1],
         image_alt = nullif(trim(coalesce(p_image_alt, '')), ''),

         last_seen = case when p_last_seen is null then last_seen
                          else nullif(left(trim(p_last_seen), 120), '') end,
         reward    = case when p_reward is null then reward
                          else nullif(left(trim(p_reward), 80), '') end,
         pickup_note = case when p_pickup_note is null then pickup_note
                            else nullif(left(trim(p_pickup_note), 140), '') end,
         -- The flag is the explicit "untag it"; a NULL payload without it just
         -- means the caller never mentioned the field.
         tagged_listing = case
                            when coalesce(p_clear_tagged_listing, false) then null
                            when p_tagged_listing is null then tagged_listing
                            when jsonb_typeof(p_tagged_listing) = 'null' then null
                            else p_tagged_listing
                          end,
         comment_policy = coalesce(p_comment_policy, comment_policy),
         -- allow_comments is the legacy mirror resolveCommentPolicy() falls
         -- back to. Kept consistent here so a post edited to OFF doesn't read
         -- as "on" to any path still looking at the boolean.
         allow_comments = case
                            when p_comment_policy is null then allow_comments
                            when p_comment_policy = 'OFF' then false
                            else true
                          end,
         hide_like_count = coalesce(p_hide_like_count, hide_like_count)
   where id = p_id
   returning * into v_post;

  return v_post;
end
$function$
;

CREATE OR REPLACE FUNCTION public.community_posts_feed(in_lng double precision DEFAULT NULL::double precision, in_lat double precision DEFAULT NULL::double precision, in_radius_km double precision DEFAULT 5, in_limit integer DEFAULT 20, in_offset integer DEFAULT 0, in_type text DEFAULT NULL::text, in_sort text DEFAULT 'recent'::text, in_query text DEFAULT NULL::text)
 RETURNS SETOF community_posts
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  with viewer as (
    select
      case
        when in_lat is null or in_lng is null then null
        else ST_SetSRID(ST_MakePoint(in_lng, in_lat), 4326)::geography
      end as pt,
      public.community_search_tsquery(in_query) as q
  )
  select cp.*
  from public.community_posts cp
  cross join viewer v
  left join public.businesses b
    on cp.author_type = 'business' and b.id = cp.author_ref_id
  left join public.providers p
    on cp.author_type = 'provider' and p.id = cp.author_ref_id
  where
    -- Time-boxed posts drop out once they're done (20260891).
    (cp.expires_at is null or cp.expires_at > now())
    and (in_type is null or cp.type = in_type)
    -- A query of only punctuation scrubs down to nothing; v.q is then null and
    -- the search is treated as absent rather than as "match nothing".
    and (
      v.q is null
      or to_tsvector(
           'simple',
           coalesce(cp.title, '') || ' ' || coalesce(cp.body, '') || ' ' || coalesce(cp.author_name, '')
         ) @@ v.q
    )
    and (
      -- No viewer location: fall back to the global feed, the same behaviour
      -- communityService.feed() had on its no-coords branch.
      v.pt is null
      or (
        cp.geom is not null
        and ST_DWithin(
          cp.geom,
          v.pt,
          -- Author-radius capping, carried over verbatim from 20260866: a shop
          -- with a 2 km reach must not appear to someone 5 km away just because
          -- the viewer's own radius is wider.
          least(
            in_radius_km,
            case
              when cp.author_type = 'business' then greatest(coalesce(nullif(b.broadcast_radius, 0), 5), 0)
              when cp.author_type = 'provider'  then greatest(coalesce(nullif(p.service_radius_km, 0), 5), 0)
              else in_radius_km
            end
          ) * 1000
        )
      )
    )
  order by
    case when in_sort = 'trending' then
      public.community_post_hot_score(cp.likes_count, cp.comments_count, cp.created_at)
    end desc nulls last,
    case when in_sort = 'nearest' and v.pt is not null and cp.geom is not null then
      ST_Distance(cp.geom, v.pt)
    end asc nulls last,
    -- Always the final tiebreak, and the whole ordering for 'recent'. Without
    -- it, two posts with an identical hot score could swap places between
    -- pages and the same post would appear twice (or never).
    cp.created_at desc,
    cp.id desc
  limit greatest(coalesce(in_limit, 20), 1)
  offset greatest(coalesce(in_offset, 0), 0);
$function$
;

CREATE OR REPLACE FUNCTION public.community_posts_nearby(in_lng double precision, in_lat double precision, in_radius_km double precision DEFAULT 10, in_limit integer DEFAULT 50, in_offset integer DEFAULT 0)
 RETURNS SETOF community_posts
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public'
AS $function$
declare
  v_effective_radius double precision;
  v_effective_limit  integer;
  v_is_anon          boolean := (auth.role() = 'anon' or auth.uid() is null);
begin
  if in_lat is null or in_lng is null then
    return;
  end if;

  if in_lat < -90 or in_lat > 90 or in_lng < -180 or in_lng > 180 then
    raise exception 'INVALID_COORDINATES';
  end if;

  if v_is_anon then
    v_effective_radius := least(greatest(coalesce(in_radius_km, 1.0), 0.05), 1.0);
    v_effective_limit  := least(greatest(coalesce(in_limit, 50), 1), 30);
  else
    v_effective_radius := least(greatest(coalesce(in_radius_km, 50.0), 0.05), 20000.0);
    v_effective_limit  := least(greatest(coalesce(in_limit, 50), 1), 100);
  end if;

  return query
  select cp.*
  from public.community_posts cp
  left join public.businesses b
    on cp.author_type = 'business' and b.id = cp.author_ref_id
  left join public.providers p
    on cp.author_type = 'provider' and p.id = cp.author_ref_id
  where cp.geom is not null
    and (cp.expires_at is null or cp.expires_at > now())
    and ST_DWithin(
      cp.geom,
      ST_SetSRID(ST_MakePoint(in_lng, in_lat), 4326)::geography,
      least(
        v_effective_radius,
        case
          when cp.author_type = 'business' then greatest(coalesce(nullif(b.broadcast_radius, 0), 5), 0)
          when cp.author_type = 'provider'  then greatest(coalesce(nullif(p.service_radius_km, 0), 5), 0)
          else v_effective_radius
        end
      ) * 1000
    )
  order by cp.created_at desc
  limit v_effective_limit
  offset greatest(coalesce(in_offset, 0), 0);
end;
$function$
;

CREATE OR REPLACE FUNCTION public.community_search_tsquery(p_q text)
 RETURNS tsquery
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
  select (
    select string_agg(tok || ':*', ' & ')::tsquery
    from unnest(
      string_to_array(
        regexp_replace(lower(trim(coalesce(p_q, ''))), '[^[:alnum:][:space:]]', ' ', 'g'),
        ' '
      )
    ) as tok
    where tok <> ''
  );
$function$
;

CREATE OR REPLACE FUNCTION public.complete_merchant_order_action(p_id text, p_action text, p_eta_text text)
 RETURNS appointments
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid text := auth.uid()::text;
  v_apt public.appointments%rowtype;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;
  if p_action is null or p_action not in ('ACCEPT_AND_PACK', 'CONFIRM_AND_ACCEPT') then
    raise exception 'INVALID_ORDER_ACTION';
  end if;
  select * into v_apt from public.appointments where id = p_id for update;
  if not found or v_apt.target_type <> 'BUSINESS'
     or not coalesce(public.has_business_scope(v_apt.target_id, v_uid, 'appointments'), false) then
    raise exception 'NOT_TARGET_MANAGER';
  end if;
  if v_apt.status not in ('PENDING', 'ACCEPTED') then raise exception 'INVALID_TRANSITION'; end if;
  if p_action = 'CONFIRM_AND_ACCEPT' and v_apt.payment_status is distinct from 'PAID' then
    perform public.appointment_confirm_payment(p_id);
  end if;
  if v_apt.status = 'PENDING' then
    if v_apt.fulfillment_type = 'DELIVERY' then
      if nullif(btrim(p_eta_text), '') is null then raise exception 'DELIVERY_ETA_REQUIRED'; end if;
      perform public.appointment_accept_with_eta(p_id, p_eta_text);
    else
      perform public.appointment_transition(p_id, 'ACCEPTED', null);
    end if;
  end if;
  if p_action = 'ACCEPT_AND_PACK' and public.mark_order_ready(p_id) is distinct from true then
    raise exception 'ORDER_NOT_PACKED';
  end if;
  select * into v_apt from public.appointments where id = p_id;
  return v_apt;
end $function$
;

CREATE OR REPLACE FUNCTION public.confirm_handoff(p_delivery_id text, p_code text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid text := auth.uid()::text;
  v_row public.appointment_deliveries%rowtype;
  v_attempt public.handoff_attempts%rowtype;
  v_max_attempts constant integer := 5;
  v_window constant interval := interval '15 minutes';
  v_matches boolean;
  v_clean_code text := nullif(trim(coalesce(p_code, '')), '');
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;
  select * into v_row from public.appointment_deliveries where id = p_delivery_id for update;
  if not found then raise exception 'DELIVERY_NOT_FOUND'; end if;
  if v_uid is distinct from v_row.agent_user_id then raise exception 'NOT_AGENT'; end if;
  if v_row.status not in ('EN_ROUTE', 'ARRIVED') then raise exception 'INVALID_TRANSITION'; end if;

  select * into v_attempt from public.handoff_attempts where delivery_id = p_delivery_id for update;
  if v_attempt.locked_until is not null and v_attempt.locked_until > now() then
    raise exception 'Too many wrong attempts — wait a few minutes and ask the customer to confirm again.';
  end if;

  -- Require both codes to be non-null and non-empty
  if v_row.handoff_code is null or v_clean_code is null then
    v_matches := false;
  else
    v_matches := (v_row.handoff_code = v_clean_code);
  end if;

  if v_matches then
    delete from public.handoff_attempts where delivery_id = p_delivery_id;
    update public.appointment_deliveries
       set handoff_verified = true, status = case when status = 'EN_ROUTE' then 'ARRIVED' else status end
     where id = p_delivery_id;
    return true;
  end if;

  -- Record failed attempt with rate limiting
  insert into public.handoff_attempts (delivery_id, fail_count, last_attempt_at, locked_until)
  values (p_delivery_id, 1, now(), null)
  on conflict (delivery_id) do update
    set fail_count = case
          when handoff_attempts.last_attempt_at <= now() - v_window then 1
          else handoff_attempts.fail_count + 1
        end,
        last_attempt_at = now(),
        locked_until = case
          when (case when handoff_attempts.last_attempt_at <= now() - v_window then 1 else handoff_attempts.fail_count + 1 end) >= v_max_attempts
          then now() + v_window
          else null
        end;

  return false;
end $function$
;

CREATE OR REPLACE FUNCTION public.consume_recent_notification_digest_push(p_user_id text, p_claim_id uuid)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_token text;
  v_state private.notification_digest_state%rowtype;
begin
  select s.* into v_state from private.notification_digest_state s
    where s.user_id = p_user_id and s.pending_push_id = p_claim_id
      and s.pending_push_started_at is null and s.pending_push_through > now() - interval '10 minutes'
    for update;
  if not found or v_state.last_foreground_at > v_state.pending_push_through or not exists (
    select 1 from public.users u where u.id = p_user_id and u.notif_digest_push
      and (not coalesce(u.notif_quiet_hours, false) or not private.digest_push_quiet(u.timezone))
  ) or not exists (
    select 1 from private.recent_digest_candidates(p_user_id, v_state.pending_push_from, v_state.pending_push_through)
  ) then
    return null;
  end if;

  select f.token into v_token from public.fcm_tokens f
    where f.user_id = p_user_id and f.platform = 'android'
    order by f.created_at desc nulls last, f.token limit 1;
  if v_token is not null then
    -- Retrying an uncertain send early could display a second OS reminder.
    -- A known failure can finish the claim and opt into the shorter retry.
    update private.notification_digest_state
      set pending_push_started_at = now(), next_push_attempt_at = now() + interval '4 hours'
      where user_id = p_user_id;
  end if;
  return v_token;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.count_my_active_deliveries(p_business_id text DEFAULT NULL::text)
 RETURNS integer
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT count(*)::int
  FROM public.appointment_deliveries d
  WHERE d.agent_user_id = auth.uid()::text
    AND d.status IN ('ASSIGNED', 'EN_ROUTE', 'ARRIVED')
    AND (p_business_id IS NULL OR d.business_id = p_business_id);
$function$
;

CREATE OR REPLACE FUNCTION public.create_settlements_on_complete()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  req_title text;
  req_price int;
begin
  if new.status = 'COMPLETED' and (old.status is null or old.status <> 'COMPLETED') then
    req_title := coalesce(new.request_title, 'Agreement');
    req_price := coalesce(new.agreed_price, 0);
    insert into public.settlements (agreement_id, user_id, with_user_id, amount, mode, note)
    values (new.id, new.requester_user_id, new.responder_user_id, req_price, 'CASH', req_title)
    on conflict do nothing;
    if new.responder_user_id <> new.requester_user_id then
      insert into public.settlements (agreement_id, user_id, with_user_id, amount, mode, note)
      values (new.id, new.responder_user_id, new.requester_user_id, req_price, 'CASH', req_title)
      on conflict do nothing;
    end if;
  end if;
  return new;
end $function$
;

CREATE OR REPLACE FUNCTION public.custom_payment_confirm(p_id text)
 RETURNS custom_payments
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid text := auth.uid()::text;
  v_row public.custom_payments%rowtype;
  v_allowed boolean;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;
  select * into v_row from public.custom_payments where id = p_id for update;
  if not found then raise exception 'PAYMENT_NOT_FOUND'; end if;

  v_allowed := v_row.target_owner_user_id = v_uid
    or (v_row.target_type = 'BUSINESS' and public.has_business_scope(v_row.target_id, v_uid, 'appointments'));
  if not v_allowed then raise exception 'NOT_TARGET_MANAGER'; end if;
  if v_row.status <> 'PENDING_CONFIRM' then raise exception 'INVALID_TRANSITION'; end if;

  update public.custom_payments set status = 'PAID', confirmed_at = now()
  where id = p_id and status = 'PENDING_CONFIRM'
  returning * into v_row;
  if not found then raise exception 'INVALID_TRANSITION'; end if;

  begin
    insert into public.notifications (
      user_id, type, title, body, deep_link, metadata
    ) values (
      v_row.payer_user_id,
      'CUSTOM_PAYMENT_CONFIRMED',
      'Payment confirmed ✓',
      coalesce(v_row.target_name, 'The business') || ' confirmed your payment of ₹' || v_row.amount::text,
      case when v_row.target_type = 'BUSINESS' then '/business/' || v_row.target_id
           else '/provider/' || v_row.target_id end,
      jsonb_build_object(
        'paymentId', v_row.id,
        'amount', v_row.amount,
        'amountLabel', 'Paid',
        'paymentMethod', v_row.method,
        'paymentRef', v_row.reference,
        'note', v_row.note,
        'targetType', v_row.target_type,
        'targetId', v_row.target_id,
        'targetName', v_row.target_name,
        'actorName', v_row.target_name,
        'statusPill', 'Confirmed ✓',
        'tone', 'success',
        'actions', jsonb_build_array('VIEW_RECEIPT', 'VIEW_STORE')
      )
    );
  exception when others then null;
  end;

  return v_row;
end
$function$
;

CREATE OR REPLACE FUNCTION public.custom_payment_create(p_target_type text, p_target_id text, p_amount numeric, p_method text, p_note text DEFAULT NULL::text, p_reference text DEFAULT NULL::text)
 RETURNS custom_payments
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid text := auth.uid()::text;
  v_owner text;
  v_target_name text;
  v_payer_name text;
  v_payer_avatar text;
  v_row public.custom_payments%rowtype;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;
  if p_target_type not in ('BUSINESS','PROVIDER') then raise exception 'INVALID_TARGET_TYPE'; end if;
  if p_method not in ('UPI','CASH') then raise exception 'INVALID_METHOD'; end if;
  if p_amount is null or p_amount <= 0 then raise exception 'INVALID_AMOUNT'; end if;

  if p_target_type = 'BUSINESS' then
    select b.owner_user_id, b.name into v_owner, v_target_name
    from public.businesses b where b.id = p_target_id and b.status = 'ACTIVE';
  else
    select p.user_id, p.display_name into v_owner, v_target_name
    from public.providers p where p.id = p_target_id and p.status = 'ACTIVE';
  end if;
  if v_owner is null then raise exception 'TARGET_NOT_FOUND'; end if;
  if v_owner = v_uid then raise exception 'OWNER_CANNOT_SELF_PAY'; end if;

  select coalesce(nullif(trim(u.name), ''), 'Customer'), u.avatar
  into v_payer_name, v_payer_avatar
  from public.users u where u.id = v_uid;

  insert into public.custom_payments (
    target_type, target_id, target_owner_user_id, target_name,
    payer_user_id, payer_name, payer_avatar,
    amount, method, status, reference, note
  ) values (
    p_target_type, p_target_id, v_owner, v_target_name,
    v_uid, v_payer_name, v_payer_avatar,
    p_amount, p_method, 'PENDING_CONFIRM',
    nullif(left(trim(coalesce(p_reference, '')), 200), ''),
    nullif(left(trim(coalesce(p_note, '')), 300), '')
  ) returning * into v_row;

  begin
    insert into public.notifications (
      user_id, type, title, body, deep_link, entity_type, entity_id, metadata
    ) values (
      v_owner,
      'CUSTOM_PAYMENT_RECEIVED',
      'Payment claim: ₹' || p_amount::text,
      coalesce(v_payer_name, 'A customer') || ' sent ₹' || p_amount::text || ' via ' || p_method ||
        case when p_note is not null and trim(p_note) <> '' then ' • "' || left(trim(p_note), 50) || '"' else '' end,
      case when p_target_type = 'BUSINESS' then '/business/' || p_target_id || '/manage/payments'
           else '/provider/' || p_target_id || '/manage/money' end,
      p_target_type,
      p_target_id,
      jsonb_build_object(
        'paymentId', v_row.id,
        'amount', p_amount,
        'amountLabel', 'Amount',
        'paymentMethod', p_method,
        'paymentRef', p_reference,
        'note', p_note,
        'targetType', p_target_type,
        'targetId', p_target_id,
        'targetName', v_target_name,
        'actorName', v_payer_name,
        'avatarUrl', v_payer_avatar,
        'statusPill', 'Pending Confirmation',
        'tone', 'warning',
        'actions', jsonb_build_array('CONFIRM_CUSTOM_PAYMENT', 'REJECT_CUSTOM_PAYMENT')
      )
    );
  exception when others then null;
  end;

  return v_row;
end
$function$
;

CREATE OR REPLACE FUNCTION public.custom_payment_reject(p_id text)
 RETURNS custom_payments
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid text := auth.uid()::text;
  v_row public.custom_payments%rowtype;
  v_allowed boolean;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;
  select * into v_row from public.custom_payments where id = p_id for update;
  if not found then raise exception 'PAYMENT_NOT_FOUND'; end if;

  v_allowed := v_row.target_owner_user_id = v_uid
    or (v_row.target_type = 'BUSINESS' and public.has_business_scope(v_row.target_id, v_uid, 'appointments'));
  if not v_allowed then raise exception 'NOT_TARGET_MANAGER'; end if;
  if v_row.status <> 'PENDING_CONFIRM' then raise exception 'INVALID_TRANSITION'; end if;

  update public.custom_payments set status = 'REJECTED'
  where id = p_id and status = 'PENDING_CONFIRM'
  returning * into v_row;
  if not found then raise exception 'INVALID_TRANSITION'; end if;

  begin
    insert into public.notifications (
      user_id, type, title, body, deep_link, metadata
    ) values (
      v_row.payer_user_id,
      'CUSTOM_PAYMENT_REJECTED',
      'Payment claim rejected',
      coalesce(v_row.target_name, 'The business') || ' couldn''t confirm your payment of ₹' || v_row.amount::text || ' — check details or retry',
      case when v_row.target_type = 'BUSINESS' then '/business/' || v_row.target_id
           else '/provider/' || v_row.target_id end,
      jsonb_build_object(
        'paymentId', v_row.id,
        'amount', v_row.amount,
        'amountLabel', 'Claimed',
        'paymentMethod', v_row.method,
        'paymentRef', v_row.reference,
        'note', v_row.note,
        'targetType', v_row.target_type,
        'targetId', v_row.target_id,
        'targetName', v_row.target_name,
        'actorName', v_row.target_name,
        'statusPill', 'Rejected',
        'tone', 'danger',
        'actions', jsonb_build_array('RETRY_PAYMENT', 'VIEW_STORE')
      )
    );
  exception when others then null;
  end;

  return v_row;
end
$function$
;

CREATE OR REPLACE FUNCTION public.customer_onboarding(p_action text DEFAULT 'read'::text, p_payload jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid text := auth.uid()::text;
  v_user public.users%rowtype;
  v_state public.customer_onboarding_state%rowtype;
  v_meta jsonb;
  v_name text;
  v_alias text;
  v_phone text;
  v_interests text[];
  v_lat double precision;
  v_lng double precision;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;
  -- Restore a missing profile without trusting any client-supplied identity.
  insert into public.users(id, name, email, phone, roles)
    select id::text, 'New user', email, phone, array['customer']::text[]
    from auth.users where id = auth.uid()
    on conflict (id) do nothing;
  select * into v_user from public.users where id = v_uid for update;
  if not found then raise exception 'PROFILE_NOT_FOUND'; end if;
  insert into public.customer_onboarding_state(user_id) values(v_uid) on conflict do nothing;
  select * into v_state from public.customer_onboarding_state where user_id = v_uid;

  if p_action = 'read' then
    -- Only hydrate an untouched, incomplete profile. Never overwrite a confirmed name/photo.
    if v_user.onboarding_completed_at is null and v_state.step = 0 then
      select raw_user_meta_data into v_meta from auth.users where id = auth.uid();
      v_name := nullif(btrim(coalesce(v_meta->>'full_name', v_meta->>'name')), '');
      update public.users set
        name = case when (btrim(name) = '' or name = 'New user' or name like '%@%'
          or name ~ '^[+0-9 -]{7,}$') and v_name is not null then left(v_name, 40) else name end,
        avatar = coalesce(nullif(avatar, ''), nullif(v_meta->>'avatar_url', ''), nullif(v_meta->>'picture', ''))
        where id = v_uid;
    end if;
  else
    if v_user.terms_accepted_version is distinct from '2026-12-06.1' then raise exception 'TERMS_REQUIRED'; end if;
    if v_user.onboarding_completed_at is not null then
      return jsonb_build_object('onboardingStep', 4, 'ageConfirmedAt', v_state.age_confirmed_at);
    end if;
    case p_action
      when 'identity' then
        v_name := btrim(p_payload->>'name');
        if v_name is null or length(v_name) not between 1 and 40 or v_name = 'New user'
          or v_name like '%@%' or v_name ~ '^[+0-9 -]{7,}$' then raise exception 'NAME_REQUIRED'; end if;
        if p_payload->'ageConfirmed' is distinct from 'true'::jsonb then raise exception 'AGE_CONFIRMATION_REQUIRED'; end if;
        v_phone := btrim(p_payload->>'phone');
        if v_phone is null or v_phone !~ '^\+91[6-9][0-9]{9}$' then raise exception 'PHONE_REQUIRED'; end if;
        update public.users set name = v_name, avatar = nullif(p_payload->>'avatar', ''), phone = v_phone
          where id = v_uid;
        update public.customer_onboarding_state set step = greatest(step, 1),
          age_confirmed_at = coalesce(age_confirmed_at, now()) where user_id = v_uid;
      when 'handle' then
        if v_state.step < 1 or v_state.age_confirmed_at is null then raise exception 'IDENTITY_REQUIRED'; end if;
        v_alias := lower(btrim(p_payload->>'alias'));
        if v_alias is null or v_alias !~ '^[a-z0-9_.]{3,20}$' then raise exception 'INVALID_ALIAS'; end if;
        update public.users set alias = v_alias where id = v_uid;
        update public.customer_onboarding_state set step = greatest(step, 2) where user_id = v_uid;
      when 'location' then
        if v_state.step < 2 then raise exception 'HANDLE_REQUIRED'; end if;
        if coalesce((p_payload->>'skip')::boolean, false) is not true then
          v_lat := (p_payload->>'lat')::double precision;
          v_lng := (p_payload->>'lng')::double precision;
          if v_lat is null or v_lng is null or not (v_lat between -90 and 90 and v_lng between -180 and 180)
            then raise exception 'INVALID_LOCATION'; end if;
          update public.users set lat = v_lat, lng = v_lng, area = left(p_payload->>'area', 200) where id = v_uid;
        end if;
        update public.customer_onboarding_state set step = greatest(step, 3) where user_id = v_uid;
      when 'finish' then
        if v_state.step < 3 or v_state.age_confirmed_at is null or v_user.alias is null then
          raise exception 'ONBOARDING_INCOMPLETE';
        end if;
        select coalesce(array_agg(distinct value), '{}'::text[]) into v_interests
          from jsonb_array_elements_text(coalesce(p_payload->'interests', '[]'::jsonb));
        if cardinality(v_interests) > 30 or exists (
          select 1 from unnest(v_interests) as chosen(id) where not exists (
            select 1 from public.categories c where c.id = chosen.id and c.parent_id is null and c.status = 'ACTIVE'
          )
        ) then raise exception 'INVALID_INTERESTS'; end if;
        update public.users set interest_category_ids = v_interests, onboarding_completed_at = now() where id = v_uid;
        update public.customer_onboarding_state set step = 4 where user_id = v_uid;
      else raise exception 'INVALID_ONBOARDING_ACTION';
    end case;
    update public.customer_onboarding_state set updated_at = now() where user_id = v_uid;
  end if;
  select * into v_state from public.customer_onboarding_state where user_id = v_uid;
  return jsonb_build_object('onboardingStep', case when v_user.onboarding_completed_at is not null then 4 else v_state.step end,
    'ageConfirmedAt', v_state.age_confirmed_at);
end;
$function$
;

CREATE OR REPLACE FUNCTION public.customer_ready_for_redelivery(p_appointment_id text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid text := auth.uid()::text;
  v_a record;
  v_mgr text;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;
  select a.id, a.target_id, a.target_type, a.customer_user_id, a.status, a.fulfillment_type, a.customer_name
    into v_a from public.appointments a where a.id = p_appointment_id for update;
  if v_a.id is null then raise exception 'APPOINTMENT_NOT_FOUND'; end if;
  if v_a.customer_user_id is distinct from v_uid then raise exception 'NOT_YOUR_BOOKING'; end if;
  if v_a.target_type <> 'BUSINESS' or v_a.fulfillment_type <> 'DELIVERY' or v_a.status <> 'ACCEPTED' then
    raise exception 'INVALID_TRANSITION';
  end if;
  if exists (select 1 from public.appointment_deliveries d
              where d.appointment_id = p_appointment_id and d.status in ('ASSIGNED','EN_ROUTE','ARRIVED')) then
    raise exception 'DELIVERY_IN_PROGRESS';
  end if;

  -- One ping per ten minutes; tapping again must not spam the shop.
  if exists (select 1 from public.notifications n
              where n.entity_id = v_a.target_id and n.type = 'DELIVERY'
                and n.metadata->>'appointmentId' = p_appointment_id
                and n.metadata->>'statusPill' = 'Ready'
                and n.created_at > now() - interval '10 minutes') then
    return false;
  end if;

  for v_mgr in select public.business_manager_ids(v_a.target_id) loop
    insert into public.notifications (user_id, type, title, body, deep_link, metadata, entity_type, entity_id)
    values (
      v_mgr, 'DELIVERY', 'Customer is ready for delivery',
      public.person_first_name(v_uid) || ' is available now — please send a rider.',
      '/business/' || v_a.target_id || '/manage/appointments?tab=deliveries',
      jsonb_build_object('appointmentId', p_appointment_id, 'statusPill', 'Ready', 'tone', 'success',
                         'actions', jsonb_build_array('REASSIGN_DELIVERY')),
      'BUSINESS', v_a.target_id
    );
  end loop;
  return true;
end $function$
;

CREATE OR REPLACE FUNCTION public.decide_business_session(p_session_id uuid, p_approve boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid text := auth.uid()::text;
  v_session public.business_access_sessions%rowtype;
  v_hours integer;
  v_business_name text;
  v_business_cover text;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;

  select s.* into v_session
  from public.business_access_sessions s
  join public.businesses b on b.id = s.business_id
  where s.id = p_session_id and b.owner_user_id = v_uid
  for update of s;

  if not found then raise exception 'NOT_ALLOWED'; end if;
  if v_session.status <> 'PENDING' then raise exception 'ALREADY_DECIDED'; end if;

  if v_session.expires_at is not null and v_session.expires_at <= now() then
    update public.business_access_sessions
    set status = 'EXPIRED', decided_at = coalesce(decided_at, now())
    where id = p_session_id and status = 'PENDING';
    return;
  end if;

  select least(greatest(coalesce(c.session_hours, 8), 1), 720), b.name, b.cover_image
  into v_hours, v_business_name, v_business_cover
  from public.businesses b
  left join public.business_login_credentials c on c.business_id = b.id
  where b.id = v_session.business_id;

  update public.business_access_sessions
  set status = case when p_approve then 'ACTIVE' else 'DENIED' end,
      decided_at = now(),
      expires_at = case when p_approve
        then now() + make_interval(hours => v_hours)
        else null end
  where id = p_session_id and status = 'PENDING';

  if not found then raise exception 'ALREADY_DECIDED'; end if;

  begin
    insert into public.notifications (user_id, type, title, body, deep_link, metadata)
    values (
      v_session.grantee_user_id, 'BUSINESS_ACCESS',
      case when p_approve then 'Access approved' else 'Access denied' end,
      case when p_approve
        then 'You can now manage ' || coalesce(v_business_name, 'the business') || '.'
        else 'Your request to manage ' || coalesce(v_business_name, 'the business') || ' was declined.' end,
      case when p_approve
        then '/business/' || v_session.business_id || '/manage'
        else '/account/business-access' end,
      jsonb_build_object('avatarUrl', v_business_cover, 'actorName', v_business_name,
        'statusPill', case when p_approve then 'Approved' else 'Denied' end,
        'tone', case when p_approve then 'success' else 'danger' end)
    );
  exception when others then null;
  end;
end
$function$
;

CREATE OR REPLACE FUNCTION public.decline_delivery_batch(p_batch_id text)
 RETURNS delivery_batches
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid text := auth.uid()::text;
  v_batch public.delivery_batches%rowtype;
  v_count int;
  v_mgr text;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;
  select * into v_batch from public.delivery_batches where id = p_batch_id for update;
  if not found then raise exception 'BATCH_NOT_FOUND'; end if;
  if v_uid is distinct from v_batch.agent_user_id then raise exception 'NOT_AGENT'; end if;
  if v_batch.status <> 'PENDING_ACCEPTANCE' then raise exception 'INVALID_BATCH_STATE'; end if;

  select count(*) into v_count from public.appointment_deliveries where batch_id = p_batch_id;
  delete from public.appointment_deliveries where batch_id = p_batch_id;

  update public.delivery_batches set status = 'DECLINED'
    where id = p_batch_id returning * into v_batch;

  begin
    for v_mgr in select public.business_manager_ids(v_batch.business_id) loop
      insert into public.notifications (user_id, type, title, body, deep_link, metadata, entity_type, entity_id)
      values (
        v_mgr,
        'DELIVERY',
        'Delivery run declined',
        'Your courier declined ' || v_count || ' ' || (case when v_count = 1 then 'delivery' else 'deliveries' end) || ' — please reassign.',
        '/business/' || v_batch.business_id || '/manage/appointments?tab=deliveries',
        jsonb_build_object(
          'batchId', p_batch_id,
          'stopCount', v_count,
          'statusPill', 'Declined',
          'tone', 'danger',
          'actions', jsonb_build_array('REASSIGN_DELIVERY')
        ),
        'BUSINESS',
        v_batch.business_id
      );
    end loop;
  exception when others then null; end;

  return v_batch;
end $function$
;

CREATE OR REPLACE FUNCTION public.decline_solo_delivery(p_delivery_id text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid text := auth.uid()::text;
  v_row public.appointment_deliveries%rowtype;
  v_mgr text;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;
  select * into v_row from public.appointment_deliveries where id = p_delivery_id for update;
  if not found then raise exception 'DELIVERY_NOT_FOUND'; end if;
  if v_uid is distinct from v_row.agent_user_id then raise exception 'NOT_AGENT'; end if;
  if v_row.batch_id is not null or v_row.status <> 'ASSIGNED' then raise exception 'INVALID_STATE'; end if;

  delete from public.handoff_attempts where delivery_id = p_delivery_id;
  delete from public.appointment_deliveries where id = p_delivery_id;

  begin
    for v_mgr in select public.business_manager_ids(v_row.business_id) loop
      insert into public.notifications (user_id, type, title, body, deep_link, metadata, entity_type, entity_id)
      values (
        v_mgr, 'DELIVERY', 'Delivery declined',
        public.person_first_name(v_uid) || ' declined a delivery — please assign another rider.',
        '/business/' || v_row.business_id || '/manage/appointments?tab=deliveries',
        jsonb_build_object('appointmentId', v_row.appointment_id, 'statusPill', 'Declined', 'tone', 'danger',
                           'actions', jsonb_build_array('REASSIGN_DELIVERY')),
        'BUSINESS', v_row.business_id
      );
    end loop;
  exception when others then null; end;

  return true;
end $function$
;

CREATE OR REPLACE FUNCTION public.delete_business(p_business_id text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid     text := auth.uid()::text;
  v_owner   text;
  v_status  text;
  v_live    int;
  v_biz_name text;
  v_grantee text;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;

  select owner_user_id, status::text into v_owner, v_status
    from public.businesses where id = p_business_id for update;
  if v_owner is null then raise exception 'BUSINESS_NOT_FOUND'; end if;

  if v_owner is distinct from v_uid then
    raise exception 'Only the business owner can delete this business.';
  end if;

  if v_status = 'DELETED' then
    raise exception 'This business is already deleted.';
  end if;

  select count(*) into v_live
    from public.appointments a
   where a.target_type = 'BUSINESS'
     and a.target_id = p_business_id
     and a.status in ('PENDING','ACCEPTED')
     and a.scheduled_for >= now();
  if v_live > 0 then
    raise exception 'You have % upcoming booking(s). Cancel or complete them before deleting.', v_live;
  end if;

  select name into v_biz_name from public.businesses where id = p_business_id;

  update public.businesses
     set status = 'DELETED', deleted_at = now()
   where id = p_business_id;

  for v_grantee in
    update public.business_access_sessions
       set status = 'REVOKED', decided_at = now()
     where business_id = p_business_id
       and status in ('PENDING','ACTIVE')
    returning grantee_user_id
  loop
    begin
      insert into public.notifications (user_id, type, title, body, deep_link)
      values (v_grantee, 'QUEUE_UPDATE', 'Business closed',
              coalesce(v_biz_name, 'A business') || ' was deleted by its owner — your access has ended.',
              '/account/business-access');
    exception when others then null;
    end;
  end loop;
end $function$
;

CREATE OR REPLACE FUNCTION public.delivery_collect_cash(p_delivery_id text)
 RETURNS numeric
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid text := auth.uid()::text;
  v_d public.appointment_deliveries%rowtype;
  v_a record;
  v_total numeric;
  v_paid numeric;
  v_due numeric;
  v_agent_is_owner boolean;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;
  select * into v_d from public.appointment_deliveries where id = p_delivery_id for update;
  if not found then raise exception 'DELIVERY_NOT_FOUND'; end if;
  if v_uid is distinct from v_d.agent_user_id then raise exception 'NOT_AGENT'; end if;
  if v_d.status not in ('EN_ROUTE', 'ARRIVED') then raise exception 'INVALID_TRANSITION'; end if;

  select a.id, a.package_price, a.delivery_fee, a.payment_status, a.payment_amount, a.target_id, a.status
    into v_a from public.appointments a where a.id = v_d.appointment_id for update;
  if v_a.status <> 'ACCEPTED' then raise exception 'ORDER_NOT_ACTIVE'; end if;
  if v_a.payment_status = 'PENDING_CONFIRM' then raise exception 'PAYMENT_ALREADY_CLAIMED'; end if;

  v_total := coalesce(v_a.package_price, 0) + coalesce(v_a.delivery_fee, 0);
  v_paid := case when v_a.payment_status = 'PAID' then coalesce(v_a.payment_amount, 0) else 0 end;
  v_due := v_total - v_paid;
  if v_total <= 0 then raise exception 'NOTHING_TO_COLLECT'; end if;
  if v_due <= 0 then raise exception 'ALREADY_PAID'; end if;

  select exists (select 1 from public.businesses b where b.id = v_a.target_id and b.owner_user_id = v_uid)
    into v_agent_is_owner;

  -- A balance after a deposit keeps the original method (the deposit was paid that way); a fully unpaid order is cash.
  update public.appointments
     set payment_method = case when v_paid > 0 then payment_method else 'CASH' end,
         payment_status = 'PAID', payment_amount = v_total,
         payment_reference = coalesce(payment_reference, 'COD'),
         cash_collected_amount = v_due,
         cash_collected_at = now(),
         cash_settled_at = case when v_agent_is_owner then now() else null end
   where id = v_a.id;

  return v_due;
end $function$
;

CREATE OR REPLACE FUNCTION public.delivery_mark_picked_up(p_delivery_id text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid text := auth.uid()::text;
  v_row public.appointment_deliveries%rowtype;
  v_batch_status text;
  r record;
  v_customer text;
  v_biz_name text;
  v_ready timestamptz;
  v_is_owner boolean;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;
  select * into v_row from public.appointment_deliveries where id = p_delivery_id for update;
  if not found then raise exception 'DELIVERY_NOT_FOUND'; end if;
  if v_uid is distinct from v_row.agent_user_id then raise exception 'NOT_AGENT'; end if;
  if v_row.status <> 'ASSIGNED' then raise exception 'INVALID_TRANSITION'; end if;
  if not exists (select 1 from public.appointments a where a.id = v_row.appointment_id and a.status = 'ACCEPTED') then
    raise exception 'ORDER_NOT_ACTIVE';
  end if;
  if v_row.picked_up_at is not null then return true; end if;

  if v_row.batch_id is not null then
    select status into v_batch_status from public.delivery_batches where id = v_row.batch_id;
    if v_batch_status not in ('ACCEPTED', 'IN_PROGRESS') then raise exception 'BATCH_NOT_ACCEPTED'; end if;
  end if;

  select a.ready_at, (b.owner_user_id = v_uid) into v_ready, v_is_owner
    from public.appointments a join public.businesses b on b.id = a.target_id
   where a.id = v_row.appointment_id;
  if v_ready is null and not coalesce(v_is_owner, false) then raise exception 'ORDER_NOT_READY'; end if;

  select b.name into v_biz_name from public.businesses b where b.id = v_row.business_id;

  -- A run is picked up once: every not-yet-started, packed stop of this rider's run is marked together.
  for r in
    with u as (
      update public.appointment_deliveries d
         set picked_up_at = now()
       where d.agent_user_id = v_uid and d.status = 'ASSIGNED' and d.picked_up_at is null
         and (d.id = v_row.id
              or (v_row.batch_id is not null and d.batch_id = v_row.batch_id
                  and exists (select 1 from public.appointments a2 join public.businesses b2 on b2.id = a2.target_id
                               where a2.id = d.appointment_id and (a2.ready_at is not null or b2.owner_user_id = v_uid))))
      returning d.id, d.appointment_id
    ) select * from u
  loop
    begin
      select a.customer_user_id into v_customer from public.appointments a where a.id = r.appointment_id;
      if v_customer is not null then
        insert into public.notifications (user_id, type, title, body, deep_link, metadata)
        values (
          v_customer, 'DELIVERY', 'Your order has been picked up',
          coalesce(v_biz_name, 'The shop') || ' has handed your order to the rider. It will be on its way shortly.',
          '/appointments',
          jsonb_build_object('deliveryId', r.id, 'appointmentId', r.appointment_id, 'statusPill', 'Picked up', 'tone', 'brand')
        );
      end if;
    exception when others then null; end;
  end loop;

  return true;
end $function$
;

CREATE OR REPLACE FUNCTION public.delivery_proof(p_delivery_id text)
 RETURNS TABLE(proof_allowed boolean, can_record boolean, waited_min integer, proof_photo_url text, proof_note text, proof_at timestamp with time zone)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid text := auth.uid()::text;
  v_row public.appointment_deliveries%rowtype;
  v_customer text;
  v_allowed boolean;
  v_is_agent boolean;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;
  select * into v_row from public.appointment_deliveries where id = p_delivery_id;
  if not found then raise exception 'DELIVERY_NOT_FOUND'; end if;
  select a.customer_user_id into v_customer from public.appointments a where a.id = v_row.appointment_id;
  v_is_agent := v_uid = v_row.agent_user_id;
  if not (v_is_agent or v_uid = v_customer or v_uid in (select public.business_manager_ids(v_row.business_id))) then
    raise exception 'NOT_ALLOWED';
  end if;
  select b.delivery_proof_allowed into v_allowed from public.businesses b where b.id = v_row.business_id;

  return query select
    coalesce(v_allowed, false),
    v_is_agent and coalesce(v_allowed, false) and v_row.status = 'ARRIVED' and not v_row.handoff_verified,
    case when v_row.arrived_at is null then null else greatest(0, floor(extract(epoch from (now() - v_row.arrived_at)) / 60))::integer end,
    case when v_is_agent or v_row.status = 'DELIVERED' then v_row.proof_photo_url else null end,
    case when v_is_agent or v_row.status = 'DELIVERED' then v_row.proof_note else null end,
    v_row.proof_at;
end $function$
;

CREATE OR REPLACE FUNCTION public.delivery_record_proof(p_delivery_id text, p_photo_url text, p_note text DEFAULT NULL::text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid text := auth.uid()::text;
  v_row public.appointment_deliveries%rowtype;
  v_a record;
  v_allowed boolean;
  v_due numeric;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;
  select * into v_row from public.appointment_deliveries where id = p_delivery_id for update;
  if not found then raise exception 'DELIVERY_NOT_FOUND'; end if;
  if v_uid is distinct from v_row.agent_user_id then raise exception 'NOT_AGENT'; end if;
  if v_row.status <> 'ARRIVED' then raise exception 'INVALID_TRANSITION'; end if;
  if v_row.handoff_verified then raise exception 'ALREADY_HANDED_OFF'; end if;

  select a.status, a.package_price, a.delivery_fee, a.payment_status, a.payment_amount, a.target_id into v_a
    from public.appointments a where a.id = v_row.appointment_id;
  if v_a.status is distinct from 'ACCEPTED' then raise exception 'ORDER_NOT_ACTIVE'; end if;

  select b.delivery_proof_allowed into v_allowed from public.businesses b where b.id = v_a.target_id;
  if not coalesce(v_allowed, false) then raise exception 'PROOF_NOT_ALLOWED'; end if;

  -- A door-step drop only works for an order that is already paid: nobody is there to hand money to.
  if v_a.payment_status is distinct from 'PENDING_CONFIRM' then
    v_due := coalesce(v_a.package_price, 0) + coalesce(v_a.delivery_fee, 0)
             - case when v_a.payment_status = 'PAID' then coalesce(v_a.payment_amount, 0) else 0 end;
    if v_due > 0 then raise exception 'PROOF_REQUIRES_PREPAID'; end if;
  end if;

  -- The rider must have actually waited for the customer.
  if v_row.arrived_at is null or v_row.arrived_at > now() - interval '5 minutes' then raise exception 'PROOF_TOO_EARLY'; end if;

  -- The photo has to be one this rider just uploaded for this purpose (uploads/<uid>/delivery-proof/…), not any link.
  if p_photo_url is null or length(p_photo_url) > 600
     or p_photo_url !~ '^https://' or position('/uploads/' || v_uid || '/delivery-proof/' in p_photo_url) = 0 then
    raise exception 'INVALID_PROOF_PHOTO';
  end if;

  update public.appointment_deliveries
     set proof_photo_url = p_photo_url,
         proof_note = nullif(left(btrim(coalesce(p_note, '')), 200), ''),
         proof_at = now()
   where id = p_delivery_id;
  return true;
end $function$
;

CREATE OR REPLACE FUNCTION public.derive_notification_scope()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
begin
  if new.entity_type is null then
    if new.deep_link ~ '^/business/[^/]+/manage' then
      new.entity_type := 'BUSINESS';
      new.entity_id := split_part(new.deep_link, '/', 3);
    elsif new.deep_link ~ '^/provider/[^/]+/manage' then
      new.entity_type := 'PROVIDER';
      new.entity_id := split_part(new.deep_link, '/', 3);
    else
      new.entity_type := 'CUSTOMER';
    end if;
  end if;
  return new;
end $function$
;

CREATE OR REPLACE FUNCTION public.dismiss_business_package_mismatch(p_business_id text, p_category_signature text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid text := (select auth.uid())::text;
begin
  if v_uid is null then
    raise exception 'UNAUTHENTICATED';
  end if;

  update public.businesses b
  set package_mismatch_dismissed_category = nullif(left(trim(coalesce(p_category_signature, '')), 120), '')
  where b.id = p_business_id
    and b.deleted_at is null
    and (
      b.owner_user_id = v_uid
      or public.has_business_full_access(b.id, v_uid)
      or public.is_admin()
    );

  if not found then
    raise exception 'NOT_ALLOWED';
  end if;
end
$function$
;

CREATE OR REPLACE FUNCTION public.distance_km(in_lng double precision, in_lat double precision, row_lng double precision, row_lat double precision)
 RETURNS double precision
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
  select ST_Distance(
    ST_SetSRID(ST_MakePoint(in_lng, in_lat), 4326)::geography,
    ST_SetSRID(ST_MakePoint(row_lng, row_lat), 4326)::geography
  ) / 1000.0;
$function$
;

CREATE OR REPLACE FUNCTION public.emergency_contact_add_by_identifier(p_identifier text)
 RETURNS TABLE(contact_user_id text, contact_name text, contact_avatar text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid text := auth.uid()::text;
  v_identifier text := trim(coalesce(p_identifier, ''));
  v_target text;
  v_name text;
  v_avatar text;
  v_count integer;
  v_max constant integer := 10;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;
  if v_identifier = '' then raise exception 'IDENTIFIER_REQUIRED'; end if;

  v_target := private.user_id_by_identifier(v_identifier);
  if v_target is null or (v_target <> v_uid and public._user_blocks_exists(v_uid, v_target)) then
    raise exception 'USER_NOT_FOUND';
  end if;
  if v_target = v_uid then raise exception 'CANNOT_ADD_YOURSELF'; end if;

  select coalesce(nullif(trim(u.alias), ''), u.name, 'User'), coalesce(u.avatar, '')
    into v_name, v_avatar
    from public.users u where u.id = v_target;

  select count(*) into v_count from public.emergency_contacts where owner_user_id = v_uid;
  if v_count >= v_max then raise exception 'TOO_MANY_CONTACTS'; end if;

  insert into public.emergency_contacts (owner_user_id, contact_user_id)
  values (v_uid, v_target)
  on conflict do nothing;

  return query select v_target, v_name, v_avatar;
end $function$
;

CREATE OR REPLACE FUNCTION public.emit_event(p_name text, p_props jsonb DEFAULT '{}'::jsonb, p_seller_type text DEFAULT NULL::text, p_seller_id text DEFAULT NULL::text, p_actor_role text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid text := (select auth.uid())::text;
begin
  insert into public.events (name, props, user_id, source, platform, seller_type, seller_id, actor_role)
  values (
    p_name,
    jsonb_strip_nulls(coalesce(p_props, '{}'::jsonb)),
    v_uid,
    'db',
    'server',
    case when p_seller_id is not null then p_seller_type end,
    case when p_seller_type is not null then p_seller_id end,
    coalesce(p_actor_role, case when v_uid is null then 'system' else 'customer' end)
  );
exception when others then
  -- An analytics bug must never roll back the booking or deal that triggered it.
  raise warning 'emit_event(%) dropped: %', p_name, sqlerrm;
end
$function$
;

CREATE OR REPLACE FUNCTION public.enforce_business_location_freeze()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if (new.lat is distinct from old.lat or new.lng is distinct from old.lng) then
    if (auth.uid() is not null or auth.role() in ('authenticated', 'anon'))
       and auth.role() is distinct from 'service_role'
       and not public.is_admin() then
      raise exception 'Business location is frozen — submit a location change for admin approval';
    end if;
  end if;
  return new;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.enforce_customer_daily_appointment_limit()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare
  v_count integer;
  v_day_start timestamptz;
begin
  if coalesce(new.is_walk_in, false) then
    return new;
  end if;

  if new.status in ('CANCELLED', 'REJECTED') then
    return new;
  end if;

  -- Walk-in counter payments and deliveries are not advance slot reservations.
  if new.fulfillment_type = 'DELIVERY' or coalesce(new.package_id, '') in ('walkin_cart', 'walkin_service') then
    return new;
  end if;

  v_day_start := date_trunc('day', new.scheduled_for at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata';

  perform pg_advisory_xact_lock(hashtext(new.customer_user_id || '|' || v_day_start::text));

  select count(*)
    into v_count
    from public.appointments a
   where a.customer_user_id = new.customer_user_id
     and a.id is distinct from new.id
     and coalesce(a.is_walk_in, false) = false
     and a.fulfillment_type is distinct from 'DELIVERY'
     and coalesce(a.package_id, '') not in ('walkin_cart', 'walkin_service')
     and a.status not in ('CANCELLED', 'REJECTED')
     and a.scheduled_for >= v_day_start
     and a.scheduled_for <  v_day_start + interval '1 day';

  if v_count >= 5 then
    raise exception 'You''ve reached the limit of 5 bookings for this day. Please pick another date.';
  end if;

  return new;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.enforce_emergency_contact_cap()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare
  v_count integer;
begin
  select count(*) into v_count from public.emergency_contacts where owner_user_id = new.owner_user_id;
  if v_count >= 10 then
    raise exception 'TOO_MANY_CONTACTS';
  end if;
  return new;
end $function$
;

CREATE OR REPLACE FUNCTION public.enforce_manual_verification_decision()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
begin
  if auth.role() is distinct from 'service_role' then
    if tg_op = 'INSERT' then
      if new.verification_status in ('APPROVED', 'REJECTED') then
        raise exception 'verification_status can only be set to % by the verification review service', new.verification_status;
      end if;
      if new.is_verified = true then
        raise exception 'is_verified can only be set by the verification review service';
      end if;
    else
      if new.verification_status is distinct from old.verification_status
         and new.verification_status in ('APPROVED', 'REJECTED') then
        raise exception 'verification_status can only be set to % by the verification review service', new.verification_status;
      end if;
      if new.is_verified is distinct from old.is_verified then
        raise exception 'is_verified can only be changed by the verification review service';
      end if;
    end if;
  end if;
  return new;
end $function$
;

CREATE OR REPLACE FUNCTION public.enforce_places_status_freeze()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if new.status is distinct from old.status then
    if auth.role() is distinct from 'service_role' and not public.is_admin() then
      raise exception 'Only an admin can change a place''s review status';
    end if;
  end if;
  return new;
end
$function$
;

CREATE OR REPLACE FUNCTION public.enforce_proposal_responder_entity_owner()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
begin
  if new.responder_type is null or new.responder_type = 'user' then
    new.responder_type := 'user';
    new.responder_entity_id := null;
    return new;
  end if;

  if new.responder_type = 'business' then
    if new.responder_entity_id is null
       or not public.has_business_scope(new.responder_entity_id, new.responder_user_id, 'leads') then
      raise exception 'You can only submit a business proposal as a business you have leads access to.';
    end if;
    return new;
  end if;

  -- Providers have no delegation system — literal ownership only, unchanged.
  if new.responder_type = 'provider' then
    if new.responder_entity_id is null or not exists (
      select 1 from public.providers p
       where p.id = new.responder_entity_id
         and p.user_id = new.responder_user_id
    ) then
      raise exception 'You can only submit a provider proposal as a provider profile you own.';
    end if;
    return new;
  end if;

  raise exception 'Invalid proposal responder type.';
end $function$
;

CREATE OR REPLACE FUNCTION public.enforce_queue_cancel_rules()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
begin
  if new.status = 'LEFT' and old.status <> 'LEFT'
     and coalesce(old.payment_status, 'UNPAID') in ('PENDING_CONFIRM', 'PAID') then
    raise exception 'This visit has a payment in progress and can''t be cancelled.';
  end if;
  return new;
end $function$
;

CREATE OR REPLACE FUNCTION public.enforce_queue_open_on_join()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_is_open boolean;
begin
  if new.customer_user_id is null then
    return new;
  end if;

  select is_open into v_is_open
    from public.queue_settings
   where business_id = new.business_id;

  if coalesce(v_is_open, false) is false then
    raise exception 'This queue is currently closed — the shop isn''t accepting new joins right now.';
  end if;

  return new;
end $function$
;

CREATE OR REPLACE FUNCTION public.enforce_queue_token_customer_update()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare
  v_uid text := auth.uid()::text;
  v_staff boolean;
  v_os text := old.status;
  v_ns text := new.status;
  v_op text := coalesce(old.payment_status, 'UNPAID');
  v_np text := coalesce(new.payment_status, 'UNPAID');
begin
  -- Server-side context (cron sweep, SECURITY DEFINER functions): nothing to restrict.
  if current_user not in ('authenticated', 'anon') then return new; end if;
  if v_uid is null then raise exception 'NOT_YOUR_TOKEN'; end if;

  v_staff := public.has_business_scope(old.business_id, v_uid, 'queue');
  if not v_staff and old.customer_user_id is distinct from v_uid then
    raise exception 'NOT_YOUR_TOKEN';
  end if;

  -- Ownership columns never move: a token must not be laundered into another shop or holder.
  if new.business_id is distinct from old.business_id
     or new.customer_user_id is distinct from old.customer_user_id then
    raise exception 'IMMUTABLE_FIELD';
  end if;

  if v_ns is distinct from v_os then
    if not (
      (v_staff and (v_os, v_ns) in (('WAITING', 'CALLED'), ('WAITING', 'SERVED'), ('WAITING', 'LEFT'),
                                    ('CALLED', 'SERVED'), ('CALLED', 'LEFT')))
      or (v_os in ('WAITING', 'CALLED') and v_ns = 'LEFT')
    ) then
      raise exception 'QUEUE_STATUS_NOT_YOURS_TO_SET' using errcode = '42501',
        hint = format('%s -> %s is not a move %s can make.', v_os, v_ns, case when v_staff then 'the shop' else 'the customer' end);
    end if;
  end if;

  if v_np is distinct from v_op then
    if not (
      (v_op in ('UNPAID', 'REJECTED') and v_np = 'PENDING_CONFIRM')
      or (v_op = 'PENDING_CONFIRM' and v_np = 'UNPAID')
      or (v_staff and v_op = 'PENDING_CONFIRM' and v_np in ('PAID', 'REJECTED'))
      or (v_staff and v_op in ('UNPAID', 'REJECTED') and v_np = 'PAID')
    ) then
      raise exception 'PAYMENT_STATUS_NOT_YOURS_TO_SET' using errcode = '42501',
        hint = format('%s -> %s is not a payment move %s can make.', v_op, v_np, case when v_staff then 'the shop' else 'the customer' end);
    end if;
  end if;

  -- The customer states the method / amount / reference only as part of a claim.
  if not v_staff
     and (new.payment_method is distinct from old.payment_method
          or new.payment_amount is distinct from old.payment_amount
          or new.payment_reference is distinct from old.payment_reference)
     and not (v_np = 'PENDING_CONFIRM' and v_op in ('UNPAID', 'REJECTED')) then
    raise exception 'PAYMENT_STATUS_NOT_YOURS_TO_SET' using errcode = '42501',
      hint = 'Payment details can only be given while claiming a payment.';
  end if;

  return new;
end
$function$
;

CREATE OR REPLACE FUNCTION public.enforce_role_privilege_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare
  v_role text;
  v_privilege_roles text[] := array['admin', 'super_admin'];
  v_old_roles text[];
begin
  if auth.role() = 'service_role'
     or coalesce(current_setting('app.role_change_ok', true), '') = 'true' then
    return new;
  end if;

  v_old_roles := case when tg_op = 'INSERT' then '{}'::text[] else old.roles end;

  foreach v_role in array v_privilege_roles loop
    if (v_role = any(coalesce(new.roles, '{}')))
       is distinct from (v_role = any(coalesce(v_old_roles, '{}'))) then
      raise exception 'roles: % can only be granted or revoked via the admin console', v_role;
    end if;
  end loop;

  return new;
end $function$
;

CREATE OR REPLACE FUNCTION public.enforce_slot_capacity()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare
  v_capacity int;
  v_used int;
  v_ceiling int;
  v_total int;
  v_max_party int;
  v_is_blocked boolean := false;
  v_appt_date text;
  v_appt_dow int;
begin
  if new.status in ('CANCELLED', 'REJECTED', 'NO_SHOW') then
    return new;
  end if;

  -- An out-of-range request in PENDING state does NOT block the calendar.
  -- It can be inserted without locking capacity. Capacity is only enforced
  -- when the business owner/provider accepts it (transition to ACCEPTED).
  if new.status = 'PENDING' and coalesce(new.is_out_of_range, false) = true then
    return new;
  end if;

  -- Only re-check when something capacity- or schedule-relevant changed, so an unrelated
  -- UPDATE (payment status, notes) never re-validates or takes the lock.
  -- IMPORTANT: If transitioning from an out-of-range PENDING request to ACCEPTED,
  -- capacity was NOT checked at insert, so we MUST run the check now!
  if TG_OP = 'UPDATE'
     and new.scheduled_for is not distinct from old.scheduled_for
     and new.time_label    is not distinct from old.time_label
     and new.date_label    is not distinct from old.date_label
     and new.package_id    is not distinct from old.package_id
     and new.party_size    is not distinct from old.party_size
     and new.target_id     is not distinct from old.target_id
     and old.status not in ('CANCELLED', 'REJECTED', 'NO_SHOW')
     and not (old.status = 'PENDING' and coalesce(old.is_out_of_range, false) = true and new.status = 'ACCEPTED') then
    return new;
  end if;

  -- Serialise concurrent bookings for the same target+timestamp so racing
  -- inserts cannot bypass blocked slots or capacity limits.
  perform pg_advisory_xact_lock(hashtext(new.target_id || '|' || new.scheduled_for::text));

  -- 1) Check blocked slots (SLOT_BLOCKING: S1)
  v_appt_date := coalesce(new.date_label, (new.scheduled_for at time zone 'Asia/Kolkata')::date::text);
  v_appt_dow  := extract(dow from (new.scheduled_for at time zone 'Asia/Kolkata'))::int;

  select exists (
    select 1 from public.blocked_slots bs
     where bs.target_type = new.target_type
       and bs.target_id = new.target_id
       and (
         -- Specific date block (whole day or matching time_label)
         (
           bs.recurring = false
           and bs.date::text = v_appt_date
           and (bs.time_label is null or bs.time_label = new.time_label)
         )
         or
         -- Recurring weekday block (whole day or matching time_label)
         (
           bs.recurring = true
           and bs.weekday = v_appt_dow
           and (bs.time_label is null or bs.time_label = new.time_label)
         )
       )
  ) into v_is_blocked;

  if v_is_blocked then
    raise exception 'SLOT_BLOCKED';
  end if;

  -- 2) Check party size & package capacity
  v_capacity := public.resolve_slot_capacity(new.target_type, new.target_id, new.package_id);

  if new.target_type = 'BUSINESS' and new.package_id is not null then
    select ci.max_party_size into v_max_party from public.catalog_items ci
     where ci.id = new.package_id and ci.business_id = new.target_id;
    if v_max_party is not null and new.party_size > v_max_party then
      raise exception 'PARTY_SIZE_TOO_LARGE';
    end if;
  end if;
  if new.party_size > v_capacity then
    raise exception 'PARTY_SIZE_TOO_LARGE';
  end if;

  -- 3) Check slot capacity usage (exclude out-of-range PENDING bookings)
  select coalesce(sum(a.party_size), 0) into v_used
    from public.appointments a
   where a.target_type = new.target_type
     and a.target_id = new.target_id
     and a.scheduled_for = new.scheduled_for
     and a.package_id is not distinct from new.package_id
     and (
       a.status = 'ACCEPTED'
       or (a.status = 'PENDING' and coalesce(a.is_out_of_range, false) = false)
     )
     and a.id is distinct from new.id;

  if v_used + new.party_size > v_capacity then
    raise exception 'SLOT_FULL';
  end if;

  -- 4) Check business-wide concurrent bookings ceiling (exclude out-of-range PENDING bookings)
  if new.target_type = 'BUSINESS' then
    select b.max_concurrent_bookings into v_ceiling
      from public.businesses b where b.id = new.target_id;
    if v_ceiling is not null then
      select coalesce(sum(a.party_size), 0) into v_total
        from public.appointments a
       where a.target_type = 'BUSINESS' and a.target_id = new.target_id
         and a.scheduled_for = new.scheduled_for
         and (
           a.status = 'ACCEPTED'
           or (a.status = 'PENDING' and coalesce(a.is_out_of_range, false) = false)
         )
         and a.id is distinct from new.id;
      if v_total + new.party_size > v_ceiling then
        raise exception 'SLOT_FULL_OVERALL';
      end if;
    end if;
  end if;

  return new;
end $function$
;

CREATE OR REPLACE FUNCTION public.enqueue_recent_notification_digest_pushes()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_url text;
  v_key text;
  v_user text;
  v_now timestamptz := clock_timestamp();
  v_claim uuid;
  v_state private.notification_digest_state%rowtype;
  v_count integer := 0;
begin
  -- Activate only after the single-device send-push worker is deployed and
  -- verified. Ordinary transactional pushes use their existing configuration.
  if not exists (select 1 from vault.decrypted_secrets
                 where name = 'notification_digest_dispatch_v1' and decrypted_secret = 'enabled') then
    return 0;
  end if;
  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'functions_url';
  select decrypted_secret into v_key from vault.decrypted_secrets where name = 'service_role_key';
  if nullif(v_url, '') is null or nullif(v_key, '') is null then return 0; end if;

  for v_user in
    select u.id from public.users u
    left join private.notification_digest_state s on s.user_id = u.id
    where u.notif_digest_push and (not coalesce(u.notif_quiet_hours, false) or not private.digest_push_quiet(u.timezone))
      and greatest(s.last_presented_at, s.last_foreground_at, '-infinity'::timestamptz) <= v_now - interval '4 hours'
      and exists (select 1 from public.fcm_tokens f where f.user_id = u.id and f.platform = 'android')
      and (s.next_push_attempt_at is null or s.next_push_attempt_at <= v_now)
      and (s.push_attempt_window_at is null or s.push_attempt_window_at <= v_now - interval '12 hours' or s.push_attempts < 3)
      and exists (select 1 from private.recent_digest_candidates(u.id, greatest(s.last_presented_at, v_now - interval '12 hours'), v_now))
    order by s.last_presented_at nulls first, u.id limit 100
  loop
    insert into private.notification_digest_state(user_id)
    values (v_user) on conflict (user_id) do nothing;
    select s.* into v_state from private.notification_digest_state s
      where s.user_id = v_user for update skip locked;
    if not found or greatest(v_state.last_foreground_at, v_state.last_presented_at, '-infinity'::timestamptz)
      > v_now - interval '4 hours' or v_state.next_push_attempt_at > v_now then
      continue;
    end if;

    v_claim := gen_random_uuid();
    update private.notification_digest_state
    set pending_push_id = v_claim, pending_push_started_at = null, pending_push_through = v_now,
        pending_push_from = greatest(v_state.last_presented_at, v_now - interval '12 hours'),
        next_push_attempt_at = v_now + interval '15 minutes',
        push_attempts = case when v_state.push_attempt_window_at > v_now - interval '12 hours'
          then v_state.push_attempts + 1 else 1 end,
        push_attempt_window_at = case when v_state.push_attempt_window_at > v_now - interval '12 hours'
          then v_state.push_attempt_window_at else v_now end
    where user_id = v_user;
    perform net.http_post(
      url := v_url || '/send-push',
      headers := jsonb_build_object('Content-Type', 'application/json', 'apikey', v_key),
      body := jsonb_build_object('userId', v_user, 'type', 'RECENT_DIGEST', 'digestClaimId', v_claim)
    );
    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.escalate_overdue_delivery_orders()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  r record;
  v_mgr text;
  v_n integer := 0;
  v_closed integer := 0;
begin
  for r in
    select a.id, a.target_id, a.customer_name from public.appointments a
     where a.status = 'ACCEPTED' and a.fulfillment_type = 'DELIVERY' and a.target_type = 'BUSINESS'
       and a.overdue_nudged_at is null and a.scheduled_for <= now() - interval '15 minutes'
       and not exists (select 1 from public.appointment_deliveries d
                        where d.appointment_id = a.id and d.status in ('ASSIGNED', 'EN_ROUTE', 'ARRIVED', 'DELIVERED'))
     for update skip locked
  loop
    for v_mgr in select public.business_manager_ids(r.target_id) loop
      insert into public.notifications (user_id, type, title, body, deep_link, metadata, entity_type, entity_id)
      values (
        v_mgr, 'DELIVERY', 'Order is overdue — no rider assigned',
        coalesce(r.customer_name, 'A customer') || '''s delivery was promised a while ago and nobody is carrying it. Assign a rider now.',
        '/business/' || r.target_id || '/manage/appointments?tab=deliveries',
        jsonb_build_object('appointmentId', r.id, 'statusPill', 'Overdue', 'tone', 'danger', 'actions', jsonb_build_array('REASSIGN_DELIVERY')),
        'BUSINESS', r.target_id
      );
    end loop;
    update public.appointments set overdue_nudged_at = now() where id = r.id;
    v_n := v_n + 1;
  end loop;

  update public.appointments a
     set status = 'CANCELLED', cancelled_by = 'SYSTEM',
         response_note = 'We couldn''t get this order delivered in time'
   where a.status = 'ACCEPTED' and a.fulfillment_type = 'DELIVERY' and a.scheduled_for <= now() - interval '3 hours'
     and not exists (select 1 from public.appointment_deliveries d
                      where d.appointment_id = a.id and d.status in ('EN_ROUTE', 'ARRIVED', 'DELIVERED'));
  get diagnostics v_closed = row_count;

  return v_n + v_closed;
end $function$
;

CREATE OR REPLACE FUNCTION public.events_drop_internal()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if new.user_id is not null and exists (
    select 1 from public.users u
    where u.id = new.user_id and u.roles && array['admin', 'super_admin']::text[]
  ) then
    if new.source = 'db' and new.name in ('seller_verified', 'agreement_cancelled') then
      new.user_id := null;
      new.actor_role := 'system';
      return new;
    end if;
    return null;
  end if;
  return new;
end
$function$
;

CREATE OR REPLACE FUNCTION public.expire_stale_asap_orders()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_n integer;
begin
  update public.appointments
     set status = 'CANCELLED', cancelled_by = 'SYSTEM',
         response_note = coalesce(response_note, 'The shop didn''t respond in time')
   where status = 'PENDING' and is_asap and created_at <= now() - interval '30 minutes';
  get diagnostics v_n = row_count;
  return v_n;
end $function$
;

CREATE OR REPLACE FUNCTION public.expire_stale_rows()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_requests int; v_shares int; v_cleared int; v_grants int; v_gb int; v_bd int; v_gp int;
begin
  perform public.close_expired_business_sessions();
  update public.requests set status = 'EXPIRED'
   where status = 'OPEN' and expires_at is not null and expires_at < now();
  get diagnostics v_requests = row_count;

  update public.live_shares set status = 'ENDED', ended_at = expires_at,
         lat = null, lng = null, accuracy = null, heading = null
   where status = 'ACTIVE' and expires_at <= now();
  get diagnostics v_shares = row_count;

  -- a share stopped by hand (stop_live_share / last recipient revoked) keeps no position either
  update public.live_shares set lat = null, lng = null, accuracy = null, heading = null
   where status = 'ENDED' and (lat is not null or lng is not null);
  get diagnostics v_cleared = row_count;

  update public.location_share_grants set status = 'EXPIRED', updated_at = now()
   where status = 'APPROVED' and expires_at is not null and expires_at <= now();
  get diagnostics v_grants = row_count;

  update public.group_buy_tokens set status = 'EXPIRED'
   where status = 'ISSUED' and valid_until is not null and valid_until < now();
  get diagnostics v_gb = row_count;

  update public.bulk_deal_tokens set status = 'EXPIRED'
   where status = 'ISSUED' and valid_until is not null and valid_until < now();
  get diagnostics v_bd = row_count;

  update public.gate_passes set status = 'EXPIRED'
   where status = 'ACTIVE' and valid_until is not null and valid_until < now();
  get diagnostics v_gp = row_count;

  return jsonb_build_object('requests', v_requests, 'live_shares', v_shares, 'positions_cleared', v_cleared,
    'location_grants', v_grants, 'group_buy_tokens', v_gb, 'bulk_deal_tokens', v_bd, 'gate_passes', v_gp);
end
$function$
;

CREATE OR REPLACE FUNCTION public.expire_tokens_on_queue_close()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if old.is_open = true and new.is_open = false then
    begin
      with expired as (
        update public.queue_tokens t
           set status = 'EXPIRED', closed_reason = 'SHOP_CLOSED'
         where t.business_id = new.business_id
           and t.status in ('WAITING', 'CALLED')
           and coalesce(t.payment_status, 'UNPAID') not in ('PENDING_CONFIRM', 'PAID')
           and not (t.status = 'CALLED' and t.arrived_at is not null)
        returning t.id, t.customer_user_id, t.business_id
      )
      insert into public.notifications (user_id, type, title, body, deep_link, metadata)
      select e.customer_user_id, 'QUEUE_UPDATE', 'Queue closed',
             coalesce(b.name, 'The shop') || ' closed its queue — you''ve been removed from the line.',
             '/queues',
             jsonb_build_object('avatarUrl', b.cover_image, 'actorName', b.name, 'statusPill', 'Closed', 'tone', 'neutral')
        from expired e
        left join public.businesses b on b.id = e.business_id;
    exception when others then
      update public.queue_tokens t
         set status = 'EXPIRED', closed_reason = 'SHOP_CLOSED'
       where t.business_id = new.business_id
         and t.status in ('WAITING', 'CALLED')
         and coalesce(t.payment_status, 'UNPAID') not in ('PENDING_CONFIRM', 'PAID')
         and not (t.status = 'CALLED' and t.arrived_at is not null);
    end;
  end if;
  return new;
end $function$
;

CREATE OR REPLACE FUNCTION public.filter_seller_lead_capture()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
begin
  if new.business_id is not null and not public.seller_feature_enabled_for_write('business', new.business_id, 'leads') then
    return null;
  end if;
  if new.provider_id is not null and not public.seller_feature_enabled_for_write('provider', new.provider_id, 'leads') then
    return null;
  end if;
  return new;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.finish_recent_notification_digest_push(p_user_id text, p_claim_id uuid, p_sent boolean)
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  update private.notification_digest_state s
  set last_presented_at = case when p_sent then greatest(s.last_presented_at, s.pending_push_through) else s.last_presented_at end,
      pending_push_id = null, pending_push_started_at = null,
      next_push_attempt_at = now() + case when p_sent then interval '4 hours' else interval '30 minutes' end
  where s.user_id = p_user_id and s.pending_push_id = p_claim_id and s.pending_push_started_at is not null;
$function$
;

CREATE OR REPLACE FUNCTION public.get_delivery_duty()
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid text := auth.uid()::text;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;
  return coalesce((select d.on_duty from public.delivery_agent_duty d where d.user_id = v_uid), false);
end;
$function$
;

CREATE OR REPLACE FUNCTION public.get_entity_recovery_question(p_kind text)
 RETURNS TABLE(question_id text, question_text text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid text := auth.uid()::text;
  v_qid text;
  v_qtext text;
begin
  if v_uid is null then
    return;
  end if;
  if p_kind not in ('business', 'provider') then
    return;
  end if;

  if p_kind = 'business' then
    select business_recovery_question_id, business_recovery_question_text
      into v_qid, v_qtext
      from public.users
     where id = v_uid
       and business_recovery_answer_hash is not null;
  else
    select provider_recovery_question_id, provider_recovery_question_text
      into v_qid, v_qtext
      from public.users
     where id = v_uid
       and provider_recovery_answer_hash is not null;
  end if;

  if v_qid is null then
    return;
  end if;

  question_id := v_qid;
  question_text := case when v_qid = 'custom' then v_qtext else null end;
  return next;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.get_leaderboard()
 RETURNS TABLE(rank bigint, name text, avatar text, metric text, value text, is_provider boolean, target_id text)
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  with top_providers as (
    select
      row_number() over (order by p.rating_avg desc, p.rating_count desc) as rank,
      p.display_name  as name,
      coalesce(p.avatar, '')            as avatar,
      'Avg rating'                      as metric,
      round(p.rating_avg, 1)::text || ' ★' as value,
      true                              as is_provider,
      p.id                              as target_id
    from public.providers p
    where p.status = 'ACTIVE'
      and p.owner_enabled = true
      and p.deleted_at is null
      and p.rating_count >= 1
    limit 10
  ),
  top_neighbors as (
    select
      row_number() over (order by count(*) desc) as rank,
      u.name           as name,
      ''               as avatar,
      'Jobs done'      as metric,
      count(*)::text || ' jobs' as value,
      false            as is_provider,
      u.id             as target_id
    from public.agreements ag
    join public.users u on u.id = ag.responder_user_id
    where ag.status = 'COMPLETED'
      and u.customer_enabled = true
      and u.customer_deleted_at is null
    group by u.id, u.name
    limit 10
  )
  select * from top_providers
  union all
  select * from top_neighbors;
$function$
;

CREATE OR REPLACE FUNCTION public.get_live_share(p_share_id text)
 RETURNS TABLE(id text, sharer_user_id text, sharer_name text, sharer_avatar text, status text, lat double precision, lng double precision, accuracy double precision, heading double precision, updated_at timestamp with time zone, started_at timestamp with time zone, ended_at timestamp with time zone)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid text := auth.uid()::text;
  v_is_recipient boolean := false;
  v_is_sharer    boolean := false;
begin
  if v_uid is null then return; end if;

  select exists (
    select 1 from public.live_shares s
    where s.id = p_share_id and s.sharer_user_id = v_uid
  ) into v_is_sharer;

  if not v_is_sharer then
    select exists (
      select 1 from public.live_share_recipients r
      join public.live_shares s on s.id = r.share_id
      where r.share_id = p_share_id and r.recipient_user_id = v_uid
        and not public._user_blocks_exists(v_uid, s.sharer_user_id)
    ) into v_is_recipient;
  end if;

  if not v_is_sharer and not v_is_recipient then
    return;
  end if;

  -- A position is only ever handed out while the share is live.
  return query
  select
    s.id,
    s.sharer_user_id,
    u.name as sharer_name,
    u.avatar as sharer_avatar,
    case when s.status = 'ACTIVE' and s.expires_at > now() then 'ACTIVE' else 'ENDED' end as status,
    case when s.status = 'ACTIVE' and s.expires_at > now() then s.lat end as lat,
    case when s.status = 'ACTIVE' and s.expires_at > now() then s.lng end as lng,
    case when s.status = 'ACTIVE' and s.expires_at > now() then s.accuracy end as accuracy,
    case when s.status = 'ACTIVE' and s.expires_at > now() then s.heading end as heading,
    s.updated_at,
    s.started_at,
    case when s.status = 'ACTIVE' and s.expires_at <= now() then s.expires_at else s.ended_at end as ended_at
  from public.live_shares s
  left join public.users u on u.id = s.sharer_user_id
  where s.id = p_share_id;
end $function$
;

CREATE OR REPLACE FUNCTION public.get_nearby_user_ids(p_lat double precision, p_lng double precision, p_radius_km double precision)
 RETURNS SETOF text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'NOT_ADMIN';
  END IF;

  RETURN QUERY
    SELECT id FROM public.users
     WHERE lat IS NOT NULL AND lng IS NOT NULL
       AND lat BETWEEN p_lat - (LEAST(p_radius_km, 50) / 111.0) AND p_lat + (LEAST(p_radius_km, 50) / 111.0)
       AND lng BETWEEN p_lng - (LEAST(p_radius_km, 50) / 111.0) AND p_lng + (LEAST(p_radius_km, 50) / 111.0);
END;
$function$
;

CREATE OR REPLACE FUNCTION public.get_own_coords()
 RETURNS TABLE(lat double precision, lng double precision)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select lat, lng from public.users where id = auth.uid()::text;
$function$
;

CREATE OR REPLACE FUNCTION public.get_own_profile()
 RETURNS SETOF users
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select * from public.users where id = auth.uid()::text;
$function$
;

CREATE OR REPLACE FUNCTION public.get_public_profile(target_id text)
 RETURNS TABLE(id text, name text, phone text, avatar text, area text, rating_avg numeric, rating_count integer, created_at timestamp with time zone, show_posts_publicly boolean, show_asks_publicly boolean, show_badges_publicly boolean, show_phone_publicly boolean, show_city_publicly boolean, show_rating_publicly boolean, distance_km numeric, email text, show_email_publicly boolean, show_name_publicly boolean, alias text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_uid text := auth.uid()::text;
  v_is_self_or_admin boolean;
  v_my_lat double precision;
  v_my_lng double precision;
begin
  select (target_id = v_uid) or ('admin' = any(u.roles))
    into v_is_self_or_admin from public.users u where u.id = v_uid;
  select u.lat, u.lng into v_my_lat, v_my_lng from public.users u where u.id = v_uid;

  return query
    select u.id,
      case when v_is_self_or_admin or coalesce(u.show_name_publicly, false) then u.name end,
      null::text,
      u.avatar,
      case when v_is_self_or_admin or u.show_city_publicly then u.area end,
      u.rating_avg, u.rating_count, u.created_at, u.show_posts_publicly, u.show_asks_publicly,
      u.show_badges_publicly, false, u.show_city_publicly, u.show_rating_publicly,
      case when v_my_lat is null or v_my_lng is null or u.lat is null or u.lng is null then null
           else round((2 * 6371 * asin(sqrt(
             sin(radians(u.lat - v_my_lat) / 2) ^ 2 +
             cos(radians(v_my_lat)) * cos(radians(u.lat)) * sin(radians(u.lng - v_my_lng) / 2) ^ 2
           )))::numeric, 1)
      end,
      case when v_is_self_or_admin or
        (coalesce(u.show_email_publicly, false) and (v_uid is null or not public._user_blocks_exists(v_uid, u.id)))
        then u.email end,
      coalesce(u.show_email_publicly, false), coalesce(u.show_name_publicly, false), u.alias
    from public.users u
    where u.id = target_id
      and (v_is_self_or_admin or (u.customer_enabled = true and u.customer_deleted_at is null) or u.id = v_uid);
end $function$
;

CREATE OR REPLACE FUNCTION public.get_public_whatsapp(p_user_id text)
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  select u.whatsapp from public.users u
  where u.id = p_user_id and u.customer_enabled and u.customer_deleted_at is null
    and u.show_whatsapp_publicly
    and ((select auth.uid()) is null or not public._user_blocks_exists((select auth.uid())::text, u.id));
$function$
;

CREATE OR REPLACE FUNCTION public.get_shared_location(p_target text)
 RETURNS TABLE(lat double precision, lng double precision)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid text := auth.uid()::text;
begin
  return query
    select u.lat, u.lng
    from public.users u
    where u.id = p_target
      and (
        u.id = v_uid
        or exists (select 1 from public.users a where a.id = v_uid and 'admin' = any(a.roles))
        or (
          -- A block ends access both ways, including to a location the person had made public.
          not public._user_blocks_exists(v_uid, u.id)
          and (
            coalesce(u.location_public, false)
            or exists (
              select 1 from public.location_share_grants g
              where g.owner_user_id = p_target
                and g.requester_user_id = v_uid
                and g.status = 'APPROVED'
                and (g.expires_at is null or g.expires_at > now())
            )
          )
        )
      );
end $function$
;

CREATE OR REPLACE FUNCTION public.get_tracking(p_token text)
 RETURNS TABLE(agreement_id text, provider_lat double precision, provider_lng double precision, live_status text, provider_name text, provider_avatar text, stops_before integer, dest_lat double precision, dest_lng double precision, store_lat double precision, store_lng double precision, store_name text, agent_heading double precision, eta_minutes integer, is_delivery boolean)
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  -- Agreements: provider live-share (unchanged)
  select a.id,
         a.provider_lat,
         a.provider_lng,
         a.live_status,
         u.name,
         u.avatar,
         null::int,
         null::double precision as dest_lat,
         null::double precision as dest_lng,
         null::double precision as store_lat,
         null::double precision as store_lng,
         null::text as store_name,
         null::double precision as agent_heading,
         null::integer as eta_minutes,
         false as is_delivery
  from public.tracking_tokens t
  join public.agreements a on a.id = t.agreement_id
  left join public.users u on u.id = a.responder_user_id
  where t.id::text = p_token and t.expires_at > now() and t.agreement_id is not null
  union all
  -- Deliveries: withhold rider and destination coordinates.
  select d.appointment_id,
         null::double precision,
         null::double precision,
         case when d.status = 'DELIVERED' then 'DONE' when d.status = 'CANCELLED' then 'CANCELLED' else d.live_status end,
         case when d.status in ('EN_ROUTE','ARRIVED','DELIVERED') then public.person_first_name(d.agent_user_id) else null end,
         case when d.status in ('EN_ROUTE','ARRIVED','DELIVERED') then u.avatar else null end,
         (select count(*)::int from public.appointment_deliveries d2
            where d2.batch_id = d.batch_id and d.batch_id is not null
              and d2.stop_order is not null and d.stop_order is not null
              and d2.stop_order < d.stop_order
              and d2.status not in ('DELIVERED','CANCELLED')),
         null::double precision,
         null::double precision,
         null::double precision,
         null::double precision,
         b.name,
         null::double precision,
         case
           when d.status = 'EN_ROUTE'
            and coalesce(batch.position_at, d.position_at) > now() - interval '5 minutes'
            and coalesce(batch.lat, d.lat) is not null and coalesce(batch.lng, d.lng) is not null
            and a.delivery_lat is not null and a.delivery_lng is not null
           then greatest(
                  2,
                  ceil(
                    ST_Distance(
                      ST_SetSRID(ST_MakePoint(coalesce(batch.lng, d.lng), coalesce(batch.lat, d.lat)), 4326)::geography,
                      ST_SetSRID(ST_MakePoint(a.delivery_lng, a.delivery_lat), 4326)::geography
                    ) / 1000.0 / 18.0 * 60.0
                  )
                  + 6 * coalesce((select count(*) from public.appointment_deliveries d3
                                   where d3.batch_id = d.batch_id and d.batch_id is not null
                                     and d3.stop_order is not null and d.stop_order is not null
                                     and d3.stop_order < d.stop_order
                                     and d3.status not in ('DELIVERED','CANCELLED')), 0)
                )::int
           else null
         end,
         true as is_delivery
  from public.tracking_tokens t
  join public.appointments a on a.id = t.appointment_id
  left join lateral (
    select d0.* from public.appointment_deliveries d0
     where d0.appointment_id = t.appointment_id
     order by d0.created_at desc limit 1
  ) d on true
  left join public.businesses b on b.id = a.target_id
  left join public.users u on u.id = d.agent_user_id
  left join public.delivery_batches batch on batch.id = d.batch_id
  where t.id::text = p_token and t.expires_at > now() and t.appointment_id is not null;
$function$
;

CREATE OR REPLACE FUNCTION public.grant_business_access(p_business_id text, p_identifier text)
 RETURNS TABLE(session_id uuid, grantee_name text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid      text := auth.uid()::text;
  v_target   text;
  v_name     text;
  v_biz_name text;
  v_session_id uuid;
begin
  if v_uid is null then raise exception 'Sign in to your STRYT account first.'; end if;

  select b.name into v_biz_name from public.businesses b
   where b.id = p_business_id and b.owner_user_id = v_uid;
  if v_biz_name is null then raise exception 'Only the business owner can grant access.'; end if;

  v_target := private.user_id_by_identifier(p_identifier);
  if v_target is null or (v_target <> v_uid and public._user_blocks_exists(v_uid, v_target)) then
    raise exception 'No STRYT account has that verified mobile number, email or username.';
  end if;
  if v_target = v_uid then
    raise exception 'You already own this business.';
  end if;
  select name into v_name from public.users where id = v_target;

  perform pg_advisory_xact_lock(hashtextextended(p_business_id || ':' || v_target, 0));

  insert into public.business_access_sessions
    (business_id, grantee_user_id, status, decided_at, expires_at, access_level, scopes, source)
  values (p_business_id, v_target, 'ACTIVE', now(), null, 'FULL', '{}', 'GRANT')
  on conflict (business_id, grantee_user_id) where source = 'GRANT' and status in ('PENDING', 'ACTIVE')
  do update set status = 'ACTIVE', decided_at = now(), expires_at = null,
    access_level = excluded.access_level, scopes = excluded.scopes
  returning id into v_session_id;

  begin
    insert into public.notifications (user_id, type, title, body, deep_link, entity_type, entity_id)
    values (v_target, 'BUSINESS_ACCESS', 'Business access granted',
            'You can now manage ' || coalesce(v_biz_name, 'a business') || ' from Switch account.',
            '/account/business-access', 'BUSINESS', p_business_id);
  exception when others then null; end;

  session_id := v_session_id;
  grantee_name := coalesce(v_name, 'User');
  return next;
end $function$
;

CREATE OR REPLACE FUNCTION public.grant_team_access(p_business_id text, p_identifier text, p_scopes text[])
 RETURNS TABLE(session_id uuid, grantee_name text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid text := auth.uid()::text;
  v_target text;
  v_name text;
  v_biz_name text;
  v_scopes text[] := coalesce((select array_agg(distinct s) from unnest(p_scopes) as s
                                 where s in ('appointments','queue','catalog','leads','delivery','money','residents')), '{}');
  v_session_id uuid;
  v_meta jsonb;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;
  if not exists (select 1 from public.businesses where id = p_business_id and owner_user_id = v_uid) then
    raise exception 'NOT_ALLOWED';
  end if;

  select name into v_biz_name from public.businesses where id = p_business_id;

  select id, coalesce(name, alias, 'User')
    into v_target, v_name
    from public.users
   where lower(phone) = lower(p_identifier)
      or lower(alias) = lower(p_identifier)
      or id = p_identifier
   limit 1;

  if v_target is null then raise exception 'USER_NOT_FOUND'; end if;
  if v_target = v_uid then raise exception 'CANNOT_GRANT_TO_SELF'; end if;
  if array_length(v_scopes, 1) is null then raise exception 'Pick at least one section to grant access to.'; end if;

  perform pg_advisory_xact_lock(hashtextextended(p_business_id || ':' || v_target, 0));

  insert into public.business_access_sessions
    (business_id, grantee_user_id, status, decided_at, expires_at, access_level, scopes, source)
  values (p_business_id, v_target, 'ACTIVE', now(), null, 'SCOPED', v_scopes, 'GRANT')
  on conflict (business_id, grantee_user_id) where source = 'GRANT' and status in ('PENDING', 'ACTIVE')
  do update set status = 'ACTIVE', decided_at = now(), expires_at = null,
    access_level = excluded.access_level, scopes = excluded.scopes
  returning id into v_session_id;

  v_meta := jsonb_build_object(
    'businessId', p_business_id,
    'businessName', coalesce(v_biz_name, 'a business'),
    'scopes', v_scopes,
    'statusPill', 'Team Access',
    'tone', 'brand',
    'actions', jsonb_build_array('SWITCH_BUSINESS')
  );

  begin
    insert into public.notifications (
      user_id, type, title, body, deep_link, metadata, entity_type, entity_id
    ) values (
      v_target,
      'BUSINESS_ACCESS',
      'Team access granted',
      'You can now help manage ' || coalesce(v_biz_name, 'a business') || ' from Switch account.',
      '/account/business-access',
      v_meta,
      'BUSINESS',
      p_business_id
    );
  exception when others then null; end;

  session_id := v_session_id;
  grantee_name := coalesce(v_name, 'User');
  return next;
end $function$
;

CREATE OR REPLACE FUNCTION public.grant_team_member_access(p_business_id text, p_identifier text, p_scopes text[])
 RETURNS TABLE(session_id uuid, grantee_name text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid      text := auth.uid()::text;
  v_target   text;
  v_name     text;
  v_biz_name text;
  v_session_id uuid;
  v_scopes   text[] := coalesce((select array_agg(distinct s) from unnest(p_scopes) as s
                                   where s in ('appointments','queue','catalog','leads','delivery','money','residents')), '{}');
begin
  if v_uid is null then raise exception 'Sign in to your STRYT account first.'; end if;
  if array_length(v_scopes, 1) is null then raise exception 'Pick at least one section to grant access to.'; end if;

  select b.name into v_biz_name from public.businesses b
   where b.id = p_business_id and b.owner_user_id = v_uid;
  if v_biz_name is null then raise exception 'Only the business owner can add team members.'; end if;

  v_target := private.user_id_by_identifier(p_identifier);
  if v_target is null or (v_target <> v_uid and public._user_blocks_exists(v_uid, v_target)) then
    raise exception 'No STRYT account has that verified mobile number, email or username.';
  end if;
  if v_target = v_uid then
    raise exception 'You already own this business.';
  end if;
  select name into v_name from public.users where id = v_target;

  perform pg_advisory_xact_lock(hashtextextended(p_business_id || ':' || v_target, 0));

  insert into public.business_access_sessions
    (business_id, grantee_user_id, status, decided_at, expires_at, access_level, scopes, source)
  values (p_business_id, v_target, 'ACTIVE', now(), null, 'SCOPED', v_scopes, 'GRANT')
  on conflict (business_id, grantee_user_id) where source = 'GRANT' and status in ('PENDING', 'ACTIVE')
  do update set status = 'ACTIVE', decided_at = now(), expires_at = null,
    access_level = excluded.access_level, scopes = excluded.scopes
  returning id into v_session_id;

  begin
    insert into public.notifications (user_id, type, title, body, deep_link, entity_type, entity_id)
    values (v_target, 'BUSINESS_ACCESS', 'Team access granted',
            'You can now help manage ' || coalesce(v_biz_name, 'a business') || ' from Switch account.',
            '/account/business-access', 'BUSINESS', p_business_id);
  exception when others then null; end;

  session_id := v_session_id;
  grantee_name := coalesce(v_name, 'User');
  return next;
end $function$
;

CREATE OR REPLACE FUNCTION public.group_buy_issue_tokens(p_request_id text, p_agreement_id text, p_business_id text DEFAULT NULL::text, p_unit_price numeric DEFAULT NULL::numeric, p_valid_until timestamp with time zone DEFAULT NULL::timestamp with time zone)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid text := auth.uid()::text;
  v_req public.requests%rowtype;
  v_agr public.agreements%rowtype;
  v_issued integer := 0;
  m record;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;

  select * into v_req from public.requests where id = p_request_id;
  if not found then raise exception 'REQUEST_NOT_FOUND'; end if;
  if v_req.requester_user_id <> v_uid then raise exception 'NOT_INITIATOR'; end if;

  select * into v_agr from public.agreements where id = p_agreement_id;
  if not found then raise exception 'AGREEMENT_NOT_FOUND'; end if;

  for m in
    select user_id, quantity from public.request_me_toos where request_id = p_request_id
    union
    select v_req.requester_user_id, coalesce(
      (select quantity from public.request_me_toos
        where request_id = p_request_id and user_id = v_req.requester_user_id), 1)
  loop
    begin
      insert into public.group_buy_tokens (
        token_code, agreement_id, request_id, holder_user_id, issuer_user_id,
        business_id, quantity, unit_price, item_label, valid_until, pickup_pin
      ) values (
        'STRYT-' || upper(substring(md5(gen_random_uuid()::text) from 1 for 4))
                 || '-' || upper(substring(md5(gen_random_uuid()::text) from 1 for 4)),
        p_agreement_id, p_request_id, m.user_id, v_uid,
        p_business_id, coalesce(m.quantity, 1),
        coalesce(p_unit_price, v_agr.agreed_price), v_req.title, p_valid_until,
        case when v_req.fulfillment_type = 'CENTRAL_DROP'
             then lpad((floor(random() * 10000))::int::text, 4, '0')
             else null end
      );
      v_issued := v_issued + 1;
    exception when unique_violation then
      null;
    end;
  end loop;

  update public.requests set group_agreement_id = p_agreement_id where id = p_request_id;

  insert into public.notifications (user_id, type, title, body, deep_link)
  select mt.user_id, 'GROUP_BUY_UNLOCKED', 'Group buy confirmed',
         'Your claim pass for "' || v_req.title || '" is ready',
         '/request/' || p_request_id
    from public.request_me_toos mt
   where mt.request_id = p_request_id and mt.user_id <> v_uid;

  return v_issued;
end
$function$
;

CREATE OR REPLACE FUNCTION public.group_buy_join(p_request_id text, p_quantity integer DEFAULT 1, p_notes text DEFAULT NULL::text, p_delivery_address text DEFAULT NULL::text)
 RETURNS requests
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid text := auth.uid()::text;
  v_req public.requests%rowtype;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;
  if p_quantity is null or p_quantity < 1 then raise exception 'INVALID_QUANTITY'; end if;

  select * into v_req from public.requests where id = p_request_id;
  if not found then raise exception 'REQUEST_NOT_FOUND'; end if;
  if v_req.status <> 'OPEN' then raise exception 'REQUEST_CLOSED'; end if;

  -- A doorstep group buy is undeliverable without an address, so it's
  -- required at pledge time rather than chased down after the deal closes.
  if v_req.fulfillment_type = 'DOORSTEP'
     and nullif(trim(coalesce(p_delivery_address, '')), '') is null then
    raise exception 'DELIVERY_ADDRESS_REQUIRED';
  end if;

  insert into public.request_me_toos (request_id, user_id, quantity, notes, delivery_address)
  values (p_request_id, v_uid, p_quantity,
          nullif(left(trim(coalesce(p_notes,'')), 300), ''),
          nullif(left(trim(coalesce(p_delivery_address,'')), 400), ''))
  on conflict (request_id, user_id) do update
    set quantity = excluded.quantity,
        notes = excluded.notes,
        delivery_address = excluded.delivery_address;

  update public.requests
     set me_too_count = (select count(*) from public.request_me_toos where request_id = p_request_id)
   where id = p_request_id
  returning * into v_req;

  return v_req;
end
$function$
;

CREATE OR REPLACE FUNCTION public.group_buy_leave(p_request_id text)
 RETURNS requests
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid text := auth.uid()::text;
  v_req public.requests%rowtype;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;
  delete from public.request_me_toos where request_id = p_request_id and user_id = v_uid;
  update public.requests
     set me_too_count = (select count(*) from public.request_me_toos where request_id = p_request_id)
   where id = p_request_id
  returning * into v_req;
  return v_req;
end
$function$
;

CREATE OR REPLACE FUNCTION public.group_buy_redemption_stats(p_agreement_id text)
 RETURNS TABLE(total integer, redeemed integer, pending integer)
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select count(*)::integer,
         count(*) filter (where status = 'REDEEMED')::integer,
         count(*) filter (where status = 'ISSUED')::integer
    from public.group_buy_tokens
   where agreement_id = p_agreement_id;
$function$
;

CREATE OR REPLACE FUNCTION public.group_buy_token_redeem(p_token_code text)
 RETURNS group_buy_tokens
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid text := auth.uid()::text;
  v_tok public.group_buy_tokens%rowtype;
  v_allowed boolean;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;

  select * into v_tok from public.group_buy_tokens
   where token_code = upper(trim(p_token_code)) for update;
  if not found then raise exception 'TOKEN_NOT_FOUND'; end if;

  v_allowed := v_tok.issuer_user_id = v_uid
    or (v_tok.business_id is not null
        and public.has_business_scope(v_tok.business_id, v_uid, 'appointments'))
    or exists (
      select 1 from public.agreements a
       where a.id = v_tok.agreement_id and a.responder_user_id = v_uid
    );
  if not v_allowed then raise exception 'NOT_AUTHORIZED_TO_REDEEM'; end if;

  if v_tok.status = 'REDEEMED' then raise exception 'ALREADY_REDEEMED'; end if;
  if v_tok.status = 'EXPIRED' then raise exception 'TOKEN_EXPIRED'; end if;
  if v_tok.valid_until is not null and v_tok.valid_until < now() then
    raise exception 'TOKEN_EXPIRED';
  end if;

  update public.group_buy_tokens
     set status = 'REDEEMED', redeemed_at = now(), redeemed_by = v_uid
   where id = v_tok.id and status = 'ISSUED'
  returning * into v_tok;
  if not found then raise exception 'ALREADY_REDEEMED'; end if;

  return v_tok;
end
$function$
;

CREATE OR REPLACE FUNCTION public.group_buy_tokens_for_agreement(p_agreement_id text)
 RETURNS SETOF group_buy_tokens
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$ declare v_uid text := auth.uid()::text; v_allowed boolean; begin if v_uid is null then raise exception 'UNAUTHENTICATED'; end if; select exists (select 1 from public.agreements a where a.id = p_agreement_id and (a.responder_user_id = v_uid or a.requester_user_id = v_uid)) or exists (select 1 from public.group_buy_tokens t where t.agreement_id = p_agreement_id and t.business_id is not null and public.has_business_scope(t.business_id, v_uid, 'appointments')) or public.is_admin() into v_allowed; if not v_allowed then raise exception 'NOT_AUTHORIZED'; end if; return query select * from public.group_buy_tokens where agreement_id = p_agreement_id order by created_at desc; end $function$
;

CREATE OR REPLACE FUNCTION public.guard_appointment_state_columns()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
begin
  if current_user not in ('authenticated', 'anon') then return new; end if;
  if new.status                  is distinct from old.status
  or new.payment_status          is distinct from old.payment_status
  or new.payment_amount          is distinct from old.payment_amount
  or new.payment_method          is distinct from old.payment_method
  or new.payment_reference       is distinct from old.payment_reference
  or new.package_price           is distinct from old.package_price
  or new.delivery_fee            is distinct from old.delivery_fee
  or new.cancelled_by            is distinct from old.cancelled_by
  or new.cash_collected_at       is distinct from old.cash_collected_at
  or new.cash_settled_at         is distinct from old.cash_settled_at
  or new.cash_collected_amount   is distinct from old.cash_collected_amount
  or new.cash_outstanding_amount is distinct from old.cash_outstanding_amount
  or new.target_type             is distinct from old.target_type
  or new.target_id               is distinct from old.target_id
  or new.target_owner_user_id    is distinct from old.target_owner_user_id
  or new.customer_user_id        is distinct from old.customer_user_id
  or new.client_claim_id         is distinct from old.client_claim_id
  or new.created_at              is distinct from old.created_at
  then
    raise exception 'APPOINTMENT_CHANGE_NEEDS_FUNCTION' using errcode = '42501',
      hint = 'Status and payment changes go through appointment_transition and the payment functions.';
  end if;
  return new;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.guard_business_upi_qr_path()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid text := auth.uid()::text;
begin
  if tg_op = 'UPDATE' then
    if new.upi_qr_path is not distinct from old.upi_qr_path then return new; end if;
  elsif new.upi_qr_path is null then
    return new;
  end if;

  if v_uid is null or new.owner_user_id is distinct from v_uid
     or (tg_op = 'UPDATE' and old.owner_user_id is distinct from v_uid) then
    raise exception 'NOT_BUSINESS_OWNER';
  end if;
  if new.upi_qr_path is not null and (
    split_part(new.upi_qr_path, '/', 1) <> v_uid
    or new.upi_qr_path !~ '^[^/]+/business-payment-qr/[a-zA-Z0-9_-]+\.[a-zA-Z0-9]+$'
    or not exists (
      select 1 from storage.objects o where o.bucket_id = 'uploads' and o.name = new.upi_qr_path
    )
  ) then
    raise exception 'INVALID_PAYMENT_QR';
  end if;
  return new;
end $function$
;

CREATE OR REPLACE FUNCTION public.guard_deal_status()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
begin
  if current_user not in ('authenticated', 'anon') then return new; end if;
  if public.is_admin() then return new; end if;

  if tg_op = 'INSERT' then
    if tg_table_name = 'requests' and new.status::text is distinct from 'OPEN'
       or tg_table_name = 'proposals' and new.status::text is distinct from 'SUBMITTED' then
      raise exception 'DEAL_STATUS_NEEDS_FUNCTION' using errcode = '42501',
        hint = format('A new %s starts as %s.', tg_table_name, case when tg_table_name = 'requests' then 'OPEN' else 'SUBMITTED' end);
    end if;
    return new;
  end if;

  if new.status is distinct from old.status then
    raise exception 'DEAL_STATUS_NEEDS_FUNCTION' using errcode = '42501',
      hint = format('%s -> %s on %s goes through the deal functions.', old.status, new.status, tg_table_name);
  end if;

  -- Nested on purpose: PL/pgSQL does not short-circuit AND, so new.request_id must
  -- never be evaluated for a requests row (it has no such column).
  if tg_table_name = 'proposals' then
    if new.request_id is distinct from old.request_id
       or new.responder_user_id is distinct from old.responder_user_id
       or new.responder_type is distinct from old.responder_type
       or new.responder_entity_id is distinct from old.responder_entity_id then
      raise exception 'IMMUTABLE_FIELD' using errcode = '42501',
        hint = 'A proposal stays on its request and with its responder.';
    end if;
  end if;

  return new;
end
$function$
;

CREATE OR REPLACE FUNCTION public.guard_listing_contact()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if auth.uid() is null then
    return new;  -- service role, SQL and seeds
  end if;

  if tg_op = 'INSERT' then
    new.phone := private.stored_contact_number(new.phone, null, true);
  elsif new.phone is distinct from old.phone
        and not (btrim(coalesce(new.phone, '')) = '' and btrim(coalesce(old.phone, '')) = '') then
    new.phone := private.stored_contact_number(new.phone, old.phone, true);
  end if;

  -- Only businesses have a WhatsApp column; the references below are never evaluated for providers.
  if tg_table_name = 'businesses' then
    if tg_op = 'INSERT' then
      new.whatsapp := private.stored_contact_number(new.whatsapp, null, false);
    elsif new.whatsapp is distinct from old.whatsapp then
      new.whatsapp := private.stored_contact_number(new.whatsapp, old.whatsapp, false);
    end if;
  end if;

  return new;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.guard_listing_status()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare
  v_old text := case when tg_op = 'UPDATE' then old.status::text end;
  v_new text := new.status::text;
begin
  -- Admin RPCs, cron jobs and SECURITY DEFINER functions run as their owner, not as a client role.
  if current_user not in ('authenticated', 'anon') then return new; end if;
  if public.is_admin() then return new; end if;

  if tg_op = 'INSERT' then
    if tg_table_name = 'providers' and coalesce(v_new, 'ACTIVE') in ('ACTIVE', 'PENDING', 'DRAFT') then return new; end if;
    if tg_table_name = 'businesses' and coalesce(v_new, 'PENDING') in ('PENDING', 'DRAFT') then return new; end if;
    if tg_table_name = 'categories' and coalesce(v_new, 'PENDING') = 'PENDING' then return new; end if;
    raise exception 'LISTING_STATUS_NOT_YOURS_TO_SET' using errcode = '42501',
      hint = format('A new %s cannot start as %s.', tg_table_name, v_new);
  end if;

  if v_new is not distinct from v_old then return new; end if;

  if tg_table_name = 'businesses' and v_old in ('DRAFT', 'REJECTED') and v_new = 'PENDING' then return new; end if;
  if tg_table_name = 'providers' and v_old = 'DRAFT' and v_new in ('PENDING', 'ACTIVE') then return new; end if;

  raise exception 'LISTING_STATUS_NOT_YOURS_TO_SET' using errcode = '42501',
    hint = format('%s -> %s on %s is an admin decision.', v_old, v_new, tg_table_name);
end
$function$
;

CREATE OR REPLACE FUNCTION public.guard_moderation_columns()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
begin
  if (new.hidden_at is distinct from old.hidden_at or new.hidden_reason is distinct from old.hidden_reason)
     and current_user in ('authenticated', 'anon') then
    raise exception 'MODERATION_FIELDS_READ_ONLY' using errcode = '42501';
  end if;
  return new;
end
$function$
;

CREATE OR REPLACE FUNCTION public.guard_moderation_columns_on_insert()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
begin
  if (new.hidden_at is not null or new.hidden_reason is not null) and current_user in ('authenticated', 'anon') then
    raise exception 'MODERATION_FIELDS_READ_ONLY' using errcode = '42501';
  end if;
  return new;
end
$function$
;

CREATE OR REPLACE FUNCTION public.guard_seller_catalog_inventory_mode()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_changes_reservation boolean := false;
begin
  if tg_op = 'UPDATE' then
    if new.inventory_type is not distinct from old.inventory_type
      and new.business_id is not distinct from old.business_id
      and new.provider_id is not distinct from old.provider_id then
      return new;
    end if;
    v_changes_reservation := old.inventory_type = 'FINITE' or new.inventory_type = 'FINITE';
  elsif tg_op = 'DELETE' then
    -- Direct SKU removal is guarded. The listing's FK cascade still has to
    -- complete during account cleanup.
    if pg_trigger_depth() > 1 then return old; end if;
    v_changes_reservation := true;
  end if;

  -- Changing mode in either direction would make reservation and release
  -- use different rules for the same order. Qty-only reserve/release writes
  -- do not enter this trigger.
  if v_changes_reservation then
    if exists (
      select 1 from public.appointment_items i
      join public.appointments a on a.id = i.appointment_id
      where i.catalog_item_id = old.id and a.status in ('PENDING','ACCEPTED') and (
        (a.target_type = 'BUSINESS' and a.target_id = old.business_id)
        or (a.target_type = 'PROVIDER' and a.target_id = old.provider_id)
      )
    ) then
      raise exception 'Finish active orders for this item before changing stock tracking or deleting it';
    end if;
  end if;

  if tg_op = 'DELETE' then return old; end if;
  if new.inventory_type = 'FINITE' then
    -- A PG's room tiers count beds under the residents feature, without stock tracking.
    if (new.business_id is not null
          and not public.seller_feature_enabled_for_write('business', new.business_id, 'inventory')
          and not public.seller_feature_enabled_for_write('business', new.business_id, 'residents'))
      or (new.provider_id is not null and not public.seller_feature_enabled_for_write('provider', new.provider_id, 'inventory')) then
      raise exception 'Turn on stock tracking before setting a finite quantity';
    end if;
  end if;
  return new;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  insert into public.users (id, name, phone, email, roles)
  values (
    new.id::text,
    'New user',
    new.phone,
    new.email,
    '{customer}'
  )
  on conflict (id) do update set email = coalesce(public.users.email, excluded.email)
  where public.users.email is null;
  return new;
exception when others then
  return new;
end $function$
;

CREATE OR REPLACE FUNCTION public.has_business_access(p_business_id text, p_uid text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select exists (
    select 1 from public.businesses b where b.id = p_business_id and b.owner_user_id = p_uid
  ) or exists (
    select 1 from public.business_access_sessions s
    where s.business_id = p_business_id and s.grantee_user_id = p_uid and s.status = 'ACTIVE'
      and (s.expires_at is null or s.expires_at > now())
      and private.business_session_available(s.source, s.terminal_auth_session_id, s.grantee_user_id)
  );
$function$
;

CREATE OR REPLACE FUNCTION public.has_business_full_access(p_business_id text, p_uid text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select exists (select 1 from public.businesses b where b.id = p_business_id and b.owner_user_id = p_uid)
      or exists (select 1 from public.business_access_sessions s
                  where s.business_id = p_business_id and s.grantee_user_id = p_uid
                    and s.status = 'ACTIVE' and (s.expires_at is null or s.expires_at > now())
                    and private.business_session_available(s.source, s.terminal_auth_session_id, s.grantee_user_id)
                    and s.access_level = 'FULL');
$function$
;

CREATE OR REPLACE FUNCTION public.has_business_scope(p_business_id text, p_uid text, p_scope text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select exists (
    select 1 from public.businesses b where b.id = p_business_id and b.owner_user_id = p_uid
  ) or exists (
    select 1 from public.business_access_sessions s
    where s.business_id = p_business_id and s.grantee_user_id = p_uid and s.status = 'ACTIVE'
      and (s.expires_at is null or s.expires_at > now())
      and private.business_session_available(s.source, s.terminal_auth_session_id, s.grantee_user_id)
      and (p_scope = any(s.scopes) or (p_scope <> 'delivery' and s.access_level = 'FULL'))
  );
$function$
;

CREATE OR REPLACE FUNCTION public.haversine_km(lat1 double precision, lng1 double precision, lat2 double precision, lng2 double precision)
 RETURNS double precision
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
  select 6371 * 2 * asin(sqrt(
    sin(radians(lat2 - lat1) / 2) ^ 2 +
    cos(radians(lat1)) * cos(radians(lat2)) * sin(radians(lng2 - lng1) / 2) ^ 2
  ));
$function$
;

CREATE OR REPLACE FUNCTION public.hide_after_reports()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_threshold integer;
  v_reporters integer;
begin
  if new.target_type not in ('POST', 'COMMENT', 'STORY') or new.reporter_user_id is null then
    return new;
  end if;

  -- Serialise the count per target. Two reports arriving together would otherwise each count the other as not yet
  -- there, and a story with five reporters could stay up until a sixth.
  perform pg_advisory_xact_lock(hashtext('report-hide:' || new.target_type || ':' || new.target_id));

  select coalesce((select report_hide_threshold from public.moderation_settings where id), 5) into v_threshold;

  select count(distinct reporter_user_id) into v_reporters
  from public.reports
  where target_type = new.target_type
    and target_id = new.target_id
    and reporter_user_id is not null
    and status in ('OPEN', 'REVIEWING');

  if v_reporters >= v_threshold then
    if new.target_type = 'POST' then
      update public.community_posts
        set hidden_at = now(), hidden_reason = 'REPORTS'
        where id = new.target_id and hidden_at is null;
    elsif new.target_type = 'STORY' then
      update public.stories
        set hidden_at = now(), hidden_reason = 'REPORTS'
        where id = new.target_id and hidden_at is null;
    else
      update public.post_comments
        set hidden_at = now(), hidden_reason = 'REPORTS'
        where id = new.target_id and hidden_at is null;
    end if;
  end if;
  return new;
end
$function$
;

CREATE OR REPLACE FUNCTION public.hook_before_user_created(event jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
begin
  if coalesce(event -> 'user' -> 'app_metadata' ->> 'provider', '') = 'email' then
    return jsonb_build_object(
      'error', jsonb_build_object(
        'http_code', 403,
        'message', 'Email sign-up is not available. Sign in with Google or your phone number.'
      )
    );
  end if;
  return '{}'::jsonb;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.hook_send_sms_blocked(event jsonb)
 RETURNS jsonb
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
  select jsonb_build_object(
    'error', jsonb_build_object(
      'http_code', 403,
      'message', 'SMS sign-in codes are sent by Firebase, not by this endpoint.'
    )
  );
$function$
;

CREATE OR REPLACE FUNCTION public.hours_minutes(p_time text)
 RETURNS integer
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
declare
  s text := upper(btrim(coalesce(p_time, '')));
  num text;
  h integer;
  m integer;
begin
  num := btrim(regexp_replace(s, '(AM|PM)', '', 'g'));
  if num !~ '^\d{1,2}(:\d{2})?$' then return null; end if;
  h := split_part(num, ':', 1)::integer;
  m := coalesce(nullif(split_part(num, ':', 2), ''), '0')::integer;
  if s like '%PM%' and h < 12 then h := h + 12; end if;
  if s like '%AM%' and h = 12 then h := 0; end if;
  return h * 60 + m;
end $function$
;

CREATE OR REPLACE FUNCTION public.hours_open_at(p_hours text, p_at timestamp with time zone)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public'
AS $function$
declare
  v_local timestamp := p_at at time zone 'Asia/Kolkata';
  v_dow integer := extract(dow from v_local)::integer;
  v_codes text[] := array['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
  v_today text := v_codes[v_dow + 1];
  v_prev text := v_codes[((v_dow + 6) % 7) + 1];
  v_now integer := extract(hour from v_local)::integer * 60 + extract(minute from v_local)::integer;
  v_text text := btrim(coalesce(p_hours, ''));
  v_main text;
  v_doc jsonb;
  v_day text;
  v_range jsonb;
  v_f integer;
  v_t integer;
  v_days text[];
begin
  if v_text = '' then return null; end if;

  -- Current format (v2): per-day ranges, up to two a day, overnight ranges allowed.
  if left(v_text, 1) = '{' then
    begin
      v_doc := v_text::jsonb;
    exception when others then
      return null;
    end;
    if (v_doc->>'v') is distinct from '2' or jsonb_typeof(v_doc->'days') is distinct from 'object' then return null; end if;
    foreach v_day in array array[v_today, v_prev] loop
      if coalesce((v_doc->'days'->v_day->>'open')::boolean, false) then
        for v_range in
          select r.value from jsonb_array_elements(coalesce(v_doc->'days'->v_day->'ranges', '[]'::jsonb)) with ordinality as r(value, ord)
          order by r.ord limit 2
        loop
          v_f := public.hours_minutes(v_range->>'from');
          v_t := public.hours_minutes(v_range->>'to');
          if v_f is null or v_t is null then return null; end if;
          if public.hours_range_hit(v_f, v_t, v_now, v_day = v_prev) then return true; end if;
        end loop;
      end if;
    end loop;
    return false;
  end if;

  v_main := btrim(split_part(v_text, '|', 1));
  if v_main = 'Open 24×7' then return true; end if;
  -- The old per-day list ("Mon 11:00–23:30, Tue Closed, …") isn't read here.
  if v_main like '%, %' or v_main like '%Closed%' or v_main ~ '^[A-Za-z]{3}\s\d{2}:\d{2}' then return null; end if;

  -- Old day-group pattern: "Mon–Sat from 09:00 AM to 07:00 PM".
  if position(' from ' in v_main) = 0 or position(' to ' in v_main) = 0 then return null; end if;
  v_f := public.hours_minutes(btrim(split_part(split_part(v_main, ' from ', 2), ' to ', 1)));
  v_t := public.hours_minutes(btrim(split_part(v_main, ' to ', 2)));
  if v_f is null or v_t is null then return null; end if;
  v_days := case
    when v_main like '%Mon' || chr(8211) || 'Sat%' or v_main like '%Mon-Sat%' then array['Mon','Tue','Wed','Thu','Fri','Sat']
    when v_main like '%Mon' || chr(8211) || 'Fri%' or v_main like '%Mon-Fri%' then array['Mon','Tue','Wed','Thu','Fri']
    when v_main like '%Sat' || chr(8211) || 'Sun%' or v_main like '%Sat-Sun%' then array['Sat','Sun']
    else array['Mon','Tue','Wed','Thu','Fri','Sat','Sun']
  end;
  if v_today = any(v_days) and public.hours_range_hit(v_f, v_t, v_now, false) then return true; end if;
  if v_prev = any(v_days) and public.hours_range_hit(v_f, v_t, v_now, true) then return true; end if;
  return false;
end $function$
;

CREATE OR REPLACE FUNCTION public.hours_range_hit(p_from integer, p_to integer, p_now integer, p_spill boolean)
 RETURNS boolean
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
  select case
    when p_to = p_from then false
    when p_spill then p_to > 0 and p_to < p_from and p_now <= p_to
    else p_now >= p_from and p_now <= case when p_to < p_from then 1440 else p_to end
  end;
$function$
;

CREATE OR REPLACE FUNCTION public.increment_stamp(p_card_id text, p_user_id text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_target int := 10;
  v_reward text := '';
  v_stamps int := 0;
  v_earned bool := false;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'UNAUTHENTICATED';
  END IF;
  IF auth.uid()::text <> p_user_id THEN
    RAISE EXCEPTION 'NOT_ALLOWED';
  END IF;

  SELECT target, COALESCE(reward, '')
    INTO v_target, v_reward
    FROM public.loyalty_cards
   WHERE id = p_card_id AND is_active = true
   LIMIT 1;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('stamps', 0, 'needed', 10, 'rewardEarned', false, 'reward', '');
  END IF;

  INSERT INTO public.user_stamps (user_id, card_id, stamps, updated_at)
  VALUES (p_user_id, p_card_id, 1, now())
  ON CONFLICT (user_id, card_id)
  DO UPDATE SET stamps = user_stamps.stamps + 1, updated_at = now()
  RETURNING stamps INTO v_stamps;

  IF v_stamps >= v_target THEN
    v_earned := true;
    UPDATE public.user_stamps
       SET stamps = v_stamps % v_target, updated_at = now()
     WHERE user_id = p_user_id AND card_id = p_card_id;
    v_stamps := v_stamps % v_target;
  END IF;

  RETURN jsonb_build_object(
    'stamps',      v_stamps,
    'needed',      v_target,
    'rewardEarned', v_earned,
    'reward',      v_reward
  );
END;
$function$
;

CREATE OR REPLACE FUNCTION public.is_admin()
 RETURNS boolean
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select exists (
    select 1 from public.users
    where id = auth.uid()::text
      and 'admin' = any(roles)
  );
$function$
;

CREATE OR REPLACE FUNCTION public.is_admin(p_user_id text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select exists (
    select 1 from public.users
    where id = p_user_id and 'admin' = any(roles)
  );
$function$
;

CREATE OR REPLACE FUNCTION public.is_blocked_between(p_other_user_id text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select case
    when auth.uid() is null or p_other_user_id is null then false
    else public._user_blocks_exists(auth.uid()::text, p_other_user_id)
  end;
$function$
;

CREATE OR REPLACE FUNCTION public.is_entity_password_set(p_kind text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select case p_kind
    when 'business' then (business_password_hash is not null)
    when 'provider' then (provider_password_hash is not null)
    else false end
  from public.users where id = auth.uid()::text;
$function$
;

CREATE OR REPLACE FUNCTION public.is_entity_recovery_set(p_kind text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select case p_kind
    when 'business' then (business_recovery_answer_hash is not null)
    when 'provider' then (provider_recovery_answer_hash is not null)
    else false
  end
  from public.users
  where id = auth.uid()::text;
$function$
;

CREATE OR REPLACE FUNCTION public.is_society_admin(p_society_id uuid, p_user_id text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select exists (
    select 1 from public.society_members
    where society_id = p_society_id and user_id = p_user_id
      and approved = true and role in ('ADMIN', 'SECRETARY')
  );
$function$
;

CREATE OR REPLACE FUNCTION public.is_society_member(p_society_id uuid, p_user_id text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select exists (
    select 1 from public.society_members
    where society_id = p_society_id and user_id = p_user_id and approved = true
  );
$function$
;

CREATE OR REPLACE FUNCTION public.is_switch_pin_set()
 RETURNS boolean
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select (switch_pin_hash is not null) from public.users where id = auth.uid()::text;
$function$
;

CREATE OR REPLACE FUNCTION public.log_admin_action()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid text := auth.uid()::text;
  v_new jsonb;
  v_old jsonb;
  v_changes jsonb := '{}'::jsonb;
  v_col text;
begin
  if v_uid is null or not public.is_admin() then
    return coalesce(new, old);
  end if;

  if tg_op = 'DELETE' then
    v_old := to_jsonb(old);
    insert into public.admin_actions (admin_user_id, action, target_type, target_id, details)
    values (
      v_uid, 'DELETE', tg_table_name, v_old->>'id',
      jsonb_strip_nulls(jsonb_build_object(
        'title', v_old->'title',
        'author_user_id', v_old->'author_user_id',
        'body_excerpt', left(v_old->>'body', 280)
      ))
    );
    return old;
  end if;

  v_new := to_jsonb(new);
  v_old := to_jsonb(old);
  foreach v_col in array tg_argv loop
    if v_old->v_col is distinct from v_new->v_col then
      v_changes := v_changes || jsonb_build_object(v_col, jsonb_build_object('from', v_old->v_col, 'to', v_new->v_col));
    end if;
  end loop;
  if v_changes = '{}'::jsonb then
    return new;
  end if;

  insert into public.admin_actions (admin_user_id, action, target_type, target_id, details)
  values (
    v_uid, 'UPDATE', tg_table_name, v_new->>'id',
    jsonb_strip_nulls(jsonb_build_object(
      'changes', v_changes,
      'report_target_type', case when tg_table_name = 'reports' then v_new->'target_type' end,
      'report_target_id', case when tg_table_name = 'reports' then v_new->'target_id' end,
      'reason', coalesce(v_new->'rejection_reason', case when tg_table_name = 'reports' then v_new->'reason' end)
    ))
  );
  return new;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.mark_order_ready(p_appointment_id text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid text := auth.uid()::text;
  v_apt record;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;
  select a.id, a.target_id, a.status, a.fulfillment_type, a.customer_user_id, a.target_name, a.ready_at
    into v_apt from public.appointments a
   where a.id = p_appointment_id and a.target_type = 'BUSINESS' for update;
  if v_apt.id is null then raise exception 'APPOINTMENT_NOT_FOUND'; end if;
  if not public.has_business_scope(v_apt.target_id, v_uid, 'appointments') then raise exception 'NOT_ALLOWED'; end if;
  if v_apt.status <> 'ACCEPTED' then raise exception 'ORDER_NOT_ACCEPTED'; end if;
  if v_apt.ready_at is not null then return true; end if;

  update public.appointments set ready_at = now() where id = p_appointment_id;

  begin
    insert into public.notifications (user_id, type, title, body, deep_link, metadata)
    values (
      v_apt.customer_user_id,
      'DELIVERY',
      case when v_apt.fulfillment_type = 'DELIVERY' then 'Your order is packed' else 'Your order is ready for pickup' end,
      case when v_apt.fulfillment_type = 'DELIVERY'
           then coalesce(v_apt.target_name, 'The shop') || ' has packed your order and is arranging a rider.'
           else coalesce(v_apt.target_name, 'The shop') || ' has your order ready — come and collect it.' end,
      '/appointments',
      jsonb_build_object('appointmentId', p_appointment_id, 'statusPill', 'Packed', 'tone', 'success')
    );
  exception when others then null; end;

  return true;
end $function$
;

CREATE OR REPLACE FUNCTION public.mark_outstanding_paid(p_appointment_id text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid text := auth.uid()::text;
  v_a record;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;
  select a.id, a.target_id, a.package_price, a.delivery_fee, a.cash_outstanding_amount, a.payment_status
    into v_a from public.appointments a where a.id = p_appointment_id and a.target_type = 'BUSINESS' for update;
  if v_a.id is null then raise exception 'APPOINTMENT_NOT_FOUND'; end if;
  if not public.has_business_scope(v_a.target_id, v_uid, 'appointments') then raise exception 'NOT_ALLOWED'; end if;
  if coalesce(v_a.cash_outstanding_amount, 0) <= 0 then raise exception 'NOTHING_OUTSTANDING'; end if;

  update public.appointments
     set payment_status = 'PAID',
         payment_method = coalesce(payment_method, 'CASH'),
         payment_amount = coalesce(package_price, 0) + coalesce(delivery_fee, 0),
         payment_reference = coalesce(payment_reference, 'COD'),
         cash_outstanding_amount = null
   where id = p_appointment_id;
  return true;
end $function$
;

CREATE OR REPLACE FUNCTION public.marketplace_health(p_days integer DEFAULT 30)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  with
  admin_check as (
    select 1 from public.users a
    where a.id = (select auth.uid())::text
      and (a.roles @> array['admin'] or a.roles @> array['super_admin'])
  ),
  win as (select now() - make_interval(days => greatest(p_days, 1)) as since),
  r as (
    select q.id, q.created_at,
           (select min(p.created_at) from public.proposals p where p.request_id = q.id) as first_proposal_at,
           (select count(*) from public.proposals p where p.request_id = q.id) as proposal_count
    from public.requests q, win
    where q.created_at >= win.since
  )
  select case when not exists (select 1 from admin_check) then
    jsonb_build_object('error', 'ADMIN_REQUIRED')
  else
    jsonb_build_object(
      'window_days', greatest(p_days, 1),
      'requests', (select count(*) from r),
      -- Liquidity: the share of asks that got at least one answer. The single most important number.
      'requests_answered', (select count(*) from r where proposal_count > 0),
      'answer_rate', (select round(
          case when count(*) = 0 then 0
               else count(*) filter (where proposal_count > 0)::numeric * 100 / count(*) end, 1) from r),
      -- Perceived value: how long someone waits before the first reply.
      'median_minutes_to_first_proposal', (
        select round((percentile_cont(0.5) within group (
          order by extract(epoch from (first_proposal_at - created_at)) / 60))::numeric, 1)
        from r where first_proposal_at is not null),
      -- Competition: more answers per ask means a healthier supply side.
      'median_proposals_per_answered_request', (
        select percentile_cont(0.5) within group (order by proposal_count)
        from r where proposal_count > 0),
      'agreements', (select count(*) from public.agreements a, win where a.created_at >= win.since),
      'deals_completed', (select count(*) from public.agreements a, win
                          where a.created_at >= win.since and a.status = 'COMPLETED'),
      'disputes', (select count(*) from public.agreements a, win
                   where a.created_at >= win.since and a.status = 'DISPUTED'),
      'active_sellers', (
        select count(distinct p.responder_user_id) from public.proposals p, win
        where p.created_at >= win.since),
      'generated_at', now()
    )
  end
$function$
;

CREATE OR REPLACE FUNCTION public.me_too_toggle(p_request_id text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid text := auth.uid()::text;
  v_req public.requests%rowtype;
  v_exists boolean;
  v_count integer;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;

  select * into v_req from public.requests where id = p_request_id;
  if not found then raise exception 'REQUEST_NOT_FOUND'; end if;
  if v_req.status <> 'OPEN' then raise exception 'REQUEST_CLOSED'; end if;

  select exists(
    select 1 from public.request_me_toos
    where request_id = p_request_id and user_id = v_uid
  ) into v_exists;

  if v_exists then
    delete from public.request_me_toos
    where request_id = p_request_id and user_id = v_uid;

    select count(*) into v_count
    from public.request_me_toos where request_id = p_request_id;

    update public.requests set me_too_count = v_count where id = p_request_id;
    return jsonb_build_object('ok', true, 'meTooed', false, 'count', v_count);
  else
    insert into public.request_me_toos (request_id, user_id, quantity)
    values (p_request_id, v_uid, 1)
    on conflict (request_id, user_id) do nothing;

    select count(*) into v_count
    from public.request_me_toos where request_id = p_request_id;

    update public.requests set me_too_count = v_count where id = p_request_id;
    return jsonb_build_object('ok', true, 'meTooed', true, 'count', v_count);
  end if;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.my_business_access_scope(p_business_id text)
 RETURNS TABLE(access_level text, scopes text[])
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select 'FULL'::text, '{}'::text[]
   where exists (select 1 from public.businesses b where b.id = p_business_id and b.owner_user_id = auth.uid()::text)
  union all
  select s.access_level, s.scopes
    from public.business_access_sessions s
   where s.business_id = p_business_id and s.grantee_user_id = auth.uid()::text
     and private.business_session_available(s.source, s.terminal_auth_session_id, s.grantee_user_id)
     and s.status = 'ACTIVE' and (s.expires_at is null or s.expires_at > now())
   limit 1;
$function$
;

CREATE OR REPLACE FUNCTION public.my_business_access_status(p_business_id text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select (select auth.uid()) is not null
    and public.has_business_access(p_business_id, (select auth.uid())::text);
$function$
;

CREATE OR REPLACE FUNCTION public.my_day_no_at(p_target_id text)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid text := auth.uid()::text;
begin
  if v_uid is null then
    raise exception 'UNAUTHENTICATED' using errcode = '42501';
  end if;
  if not exists (select 1 from public.businesses b where b.id = p_target_id)
     and not exists (select 1 from public.providers p where p.id = p_target_id) then
    raise exception 'TARGET_NOT_FOUND' using errcode = 'P0002';
  end if;
  return public.assign_daily_customer_number(p_target_id, public.stryt_business_date(now()), v_uid);
end
$function$
;

CREATE OR REPLACE FUNCTION public.my_delegated_business_password_status()
 RETURNS TABLE(business_id text, required boolean)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select s.business_id, bool_or(s.source = 'GRANT' and u.business_password_hash is not null)
  from public.business_access_sessions s
  join public.businesses b on b.id = s.business_id
  join public.users u on u.id = b.owner_user_id
  where s.grantee_user_id = (select auth.uid())::text and s.status = 'ACTIVE'
    and (s.expires_at is null or s.expires_at > now())
    and private.business_session_available(s.source, s.terminal_auth_session_id, s.grantee_user_id)
    and b.owner_user_id <> (select auth.uid())::text
  group by s.business_id;
$function$
;

CREATE OR REPLACE FUNCTION public.my_delegated_businesses()
 RETURNS SETOF text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select distinct s.business_id from public.business_access_sessions s
   where s.grantee_user_id = (select auth.uid())::text and s.status = 'ACTIVE'
     and (s.expires_at is null or s.expires_at > now())
     and private.business_session_available(s.source, s.terminal_auth_session_id, s.grantee_user_id);
$function$
;

CREATE OR REPLACE FUNCTION public.my_deliveries()
 RETURNS TABLE(id text, appointment_id text, business_id text, business_name text, customer_name text, customer_area text, delivery_address_line text, delivery_lat double precision, delivery_lng double precision, scheduled_for timestamp with time zone, date_label text, time_label text, status text, live_status text, handoff_code text, handoff_verified boolean, lat double precision, lng double precision, batch_id text, stop_order integer, batch_status text, batch_lat double precision, batch_lng double precision, created_at timestamp with time zone, delivered_at timestamp with time zone, amount_due numeric, delivery_fee integer, payment_method text, payment_status text, cash_collected_at timestamp with time zone, customer_phone text, business_phone text, order_notes text, requested_window text, package_name text, items jsonb, picked_up_at timestamp with time zone, business_lat double precision, business_lng double precision, business_address text, order_ready_at timestamp with time zone, is_owner_delivery boolean)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select d.id, d.appointment_id, d.business_id, b.name,
    case when d.status in ('ASSIGNED','EN_ROUTE','ARRIVED')
         then coalesce(a.customer_name, cu.name, 'Customer')
         else coalesce(cu.alias, 'Customer') end,
    cu.area, a.delivery_address_line, a.delivery_lat, a.delivery_lng,
    a.scheduled_for, a.date_label, a.time_label,
    d.status, d.live_status,
    null::text,
    d.handoff_verified, d.lat, d.lng,
    d.batch_id, d.stop_order, batch.status, batch.lat, batch.lng,
    d.created_at, d.delivered_at,
    -- Nothing to collect while the customer's own payment claim is awaiting the shop's confirmation.
    case when a.payment_status = 'PENDING_CONFIRM' then 0 else greatest(
      0,
      coalesce(a.package_price, 0) + coalesce(a.delivery_fee, 0)
        - case when a.payment_status = 'PAID' then coalesce(a.payment_amount, 0) else 0 end
    ) end,
    a.delivery_fee, a.payment_method, a.payment_status, a.cash_collected_at,
    -- The customer's number is only handed over once the rider is actually on the way to them.
    case when d.status in ('EN_ROUTE','ARRIVED') then cu.phone else null end,
    b.phone,
    a.notes,
    a.requested_delivery_window,
    a.package_name,
    (select jsonb_agg(jsonb_build_object('name', i.item_name, 'quantity', i.quantity) order by i.item_name)
       from public.appointment_items i where i.appointment_id = a.id),
    d.picked_up_at, b.lat, b.lng, b.address_line1,
    a.ready_at, (b.owner_user_id = d.agent_user_id)
  from public.appointment_deliveries d
  join public.appointments a on a.id = d.appointment_id
  left join public.businesses b on b.id = d.business_id
  left join public.users cu on cu.id = a.customer_user_id
  left join public.delivery_batches batch on batch.id = d.batch_id
  where d.agent_user_id = (auth.uid())::text
  order by
    case d.status when 'EN_ROUTE' then 0 when 'ARRIVED' then 1 when 'ASSIGNED' then 2 else 3 end,
    coalesce(d.stop_order, 999),
    coalesce(a.scheduled_for, d.created_at) desc;
$function$
;

CREATE OR REPLACE FUNCTION public.my_delivery_progress(p_appointment_id text)
 RETURNS TABLE(id text, status text, live_status text, handoff_code text, handoff_verified boolean, agent_name text, agent_phone text, agent_avatar text, agent_revealed boolean, eta_text text, stops_before integer, cancel_reason text, cancel_note text, eta_minutes integer, business_phone text, picked_up boolean, agent_lat double precision, agent_lng double precision, agent_heading double precision, agent_position_at timestamp with time zone, store_lat double precision, store_lng double precision, store_name text, store_address text, dest_lat double precision, dest_lng double precision, dest_address text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_uid text := auth.uid()::text;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;

  return query
  select d.id,
    d.status,
    d.live_status,
    d.handoff_code,
    d.handoff_verified,
    case when d.status in ('EN_ROUTE','ARRIVED','DELIVERED') then public.person_first_name(d.agent_user_id) else null end,
    case when d.status in ('EN_ROUTE','ARRIVED') then u.phone else null end,
    case when d.status in ('EN_ROUTE','ARRIVED','DELIVERED') then u.avatar else null end,
    (d.status in ('EN_ROUTE','ARRIVED','DELIVERED')),
    a.delivery_eta_text,
    (select count(*)::int from public.appointment_deliveries d2
       where d2.batch_id = d.batch_id and d.batch_id is not null
         and d2.stop_order is not null and d.stop_order is not null
         and d2.stop_order < d.stop_order
         and d2.status not in ('DELIVERED','CANCELLED')),
    d.cancel_reason,
    d.cancel_note,
    -- Dynamic ETA in minutes from live rider position
    case
      when d.status = 'EN_ROUTE'
       and coalesce(batch.position_at, d.position_at) > now() - interval '5 minutes'
       and coalesce(batch.lat, d.lat) is not null and coalesce(batch.lng, d.lng) is not null
       and a.delivery_lat is not null and a.delivery_lng is not null
      then greatest(
             2,
             ceil(
               ST_Distance(
                 ST_SetSRID(ST_MakePoint(coalesce(batch.lng, d.lng), coalesce(batch.lat, d.lat)), 4326)::geography,
                 ST_SetSRID(ST_MakePoint(a.delivery_lng, a.delivery_lat), 4326)::geography
               ) / 1000.0 / 18.0 * 60.0
             )
             + 6 * coalesce((select count(*) from public.appointment_deliveries d3
                              where d3.batch_id = d.batch_id and d.batch_id is not null
                                and d3.stop_order is not null and d.stop_order is not null
                                and d3.stop_order < d.stop_order
                                and d3.status not in ('DELIVERED','CANCELLED')), 0)
           )::int
      else null
    end,
    b.phone,
    (d.picked_up_at is not null),
    -- Keep response types compatible with installed clients.
    null::double precision,
    null::double precision,
    null::double precision,
    null::timestamptz,
    -- Store / Pickup info
    b.lat,
    b.lng,
    b.name,
    b.address_line1,
    -- Customer destination info
    a.delivery_lat,
    a.delivery_lng,
    a.delivery_address_line
  from public.appointment_deliveries d
  join public.appointments a on a.id = d.appointment_id
  left join public.users u on u.id = d.agent_user_id
  left join public.businesses b on b.id = a.target_id
  left join public.delivery_batches batch on batch.id = d.batch_id
  where d.appointment_id = p_appointment_id
    and a.customer_user_id = v_uid
  order by d.created_at desc
  limit 1;
end $function$
;

CREATE OR REPLACE FUNCTION public.my_duty_blockers()
 RETURNS TABLE(blocking_count integer, blocking_delivery_id text, blocking_batch_id text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid text := auth.uid()::text;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;

  select count(*)::int,
         min(d.id) filter (where d.status in ('ASSIGNED','EN_ROUTE','ARRIVED'))
    into blocking_count, blocking_delivery_id
    from public.appointment_deliveries d
   where d.agent_user_id = v_uid
     and d.status in ('ASSIGNED','EN_ROUTE','ARRIVED');

  if blocking_count = 0 then
    select count(*)::int, min(b.id)
      into blocking_count, blocking_batch_id
      from public.delivery_batches b
     where b.agent_user_id = v_uid
       and b.status in ('PENDING_ACCEPTANCE','ACCEPTED','IN_PROGRESS');
  end if;

  return next;
end $function$
;

CREATE OR REPLACE FUNCTION public.my_engagement_summary()
 RETURNS TABLE(has_stay boolean, has_stay_invite boolean, has_queues boolean, has_agreements boolean)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid text := auth.uid()::text;
begin
  if v_uid is null then
    raise exception 'UNAUTHENTICATED' using errcode = '42501';
  end if;

  return query
  select
    -- Any linked residency, past ones included: a resident who moved out still needs
    -- their rent receipts and deposit history.
    exists (
      select 1 from public.pg_residents r
       where r.user_id = v_uid and r.link_status = 'LINKED'
    ),
    -- Same rule as pg_my_pending_invites() (named invite, or phone-matched unlinked bed).
    exists (select 1 from public.pg_my_pending_invites()),
    exists (select 1 from public.queue_tokens q where q.customer_user_id = v_uid),
    exists (
      select 1 from public.agreements a
       where a.requester_user_id = v_uid or a.responder_user_id = v_uid
    );
end
$function$
;

CREATE OR REPLACE FUNCTION public.my_live_share_recipients()
 RETURNS TABLE(recipient_user_id text, recipient_name text, recipient_avatar text)
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select r.recipient_user_id, u.name, u.avatar
  from public.live_share_recipients r
  join public.live_shares s on s.id = r.share_id
  join public.users u on u.id = r.recipient_user_id
  where s.sharer_user_id = auth.uid()::text and s.status = 'ACTIVE';
$function$
;

CREATE OR REPLACE FUNCTION public.neighborhood_today(in_lat double precision, in_lng double precision, in_radius_m integer DEFAULT 3000)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  origin  geography := ST_SetSRID(ST_MakePoint(in_lng, in_lat), 4326)::geography;
  result  json;
begin
  select json_build_object(

    -- New businesses approved/created in last 24h within radius
    'new_businesses', (
      select count(*)
      from businesses b
      where b.status = 'ACTIVE'
        and b.created_at > now() - interval '24 hours'
        and b.geom is not null
        and ST_DWithin(b.geom, origin, in_radius_m)
    ),

    -- Agreements marked COMPLETED in last 24h within the originating request's radius
    -- (agreements have no geom; join to requests for location)
    'jobs_completed', (
      select count(*)
      from agreements a
      join requests r on r.id = a.request_id
      where a.status = 'COMPLETED'
        and a.created_at > now() - interval '24 hours'
        and r.geom is not null
        and ST_DWithin(r.geom, origin, in_radius_m)
    ),

    -- Active providers (is_available_now OR available_until in the future) within radius
    'providers_available', (
      select count(*)
      from providers p
      where p.status = 'ACTIVE'
        and (p.is_available_now = true or p.available_until > now())
        and p.geom is not null
        and ST_DWithin(p.geom, origin, in_radius_m)
    ),

    -- Open, non-expired requests within radius
    -- expires_in_hrs is integer hours from created_at (no separate expires_at column)
    'open_requests', (
      select count(*)
      from requests r
      where r.status = 'OPEN'
        and (
          r.expires_in_hrs is null
          or r.created_at + (r.expires_in_hrs * interval '1 hour') > now()
        )
        and r.geom is not null
        and ST_DWithin(r.geom, origin, in_radius_m)
    ),

    -- Alerts that are resolved and were created in the last 24h
    -- (no resolved_at column; approximated by created_at + resolved=true)
    'alerts_resolved', (
      select count(*)
      from community_posts c
      where c.type = 'ALERT'
        and c.resolved = true
        and c.created_at > now() - interval '24 hours'
        and c.geom is not null
        and ST_DWithin(c.geom, origin, in_radius_m)
    ),

    -- Lost & found posts that are resolved and were created in the last 24h
    'lost_found_resolved', (
      select count(*)
      from community_posts c
      where c.type = 'LOST_FOUND'
        and c.resolved = true
        and c.created_at > now() - interval '24 hours'
        and c.geom is not null
        and ST_DWithin(c.geom, origin, in_radius_m)
    ),

    -- Most recent unresolved ALERT created in the last 24h (urgency signal)
    'active_alert', (
      select json_build_object('id', c.id, 'title', c.title)
      from community_posts c
      where c.type = 'ALERT'
        and (c.resolved is null or c.resolved = false)
        and c.created_at > now() - interval '24 hours'
        and c.geom is not null
        and ST_DWithin(c.geom, origin, in_radius_m)
      order by c.created_at desc
      limit 1
    )

  ) into result;

  return result;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.new_handoff_code()
 RETURNS text
 LANGUAGE sql
 SET search_path TO 'public'
AS $function$
  select lpad(((('x' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 7))::bit(28))::bigint % 1000000)::text, 6, '0')
$function$
;

CREATE OR REPLACE FUNCTION public.new_order_code()
 RETURNS text
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare
  v_alphabet constant text := '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
  v_code text;
  i integer;
begin
  loop
    v_code := 'ST-';
    for i in 1..6 loop
      v_code := v_code || substr(v_alphabet, 1 + floor(random() * 32)::integer, 1);
    end loop;
    exit when not exists (select 1 from public.appointments a where a.order_code = v_code);
  end loop;
  return v_code;
end
$function$
;

CREATE OR REPLACE FUNCTION public.notification_push_health()
 RETURNS TABLE(pg_net_installed boolean, functions_url_configured boolean, service_role_key_configured boolean, trigger_installed boolean)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select
    exists(select 1 from pg_extension where extname = 'pg_net') as pg_net_installed,
    coalesce(current_setting('app.settings.functions_url', true), '') <> '' as functions_url_configured,
    coalesce(current_setting('app.settings.service_role_key', true), '') <> '' as service_role_key_configured,
    exists(
      select 1
        from pg_trigger t
        join pg_class c on c.oid = t.tgrelid
        join pg_namespace n on n.oid = c.relnamespace
       where n.nspname = 'public'
         and c.relname = 'notifications'
         and t.tgname = 'trg_push_on_notification'
         and not t.tgisinternal
    ) as trigger_installed;
$function$
;

CREATE OR REPLACE FUNCTION public.notify_admins_business_pending()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_admin record;
begin
  if new.status is distinct from 'PENDING' then
    return new;
  end if;
  if TG_OP = 'UPDATE' and old.status is not distinct from 'PENDING' then
    return new;
  end if;

  for v_admin in
    select id from public.users where 'admin' = any(roles)
  loop
    begin
      insert into public.notifications (
        user_id, type, title, body, deep_link, entity_type, entity_id, metadata
      ) values (
        v_admin.id,
        'ADMIN_REVIEW_QUEUE',
        'Business awaiting review: ' || coalesce(new.name, 'Store'),
        coalesce(new.name, 'A business') ||
          coalesce(' · ' || nullif(new.city, ''), '') ||
          ' is waiting for admin verification.',
        '/admin',
        'BUSINESS',
        new.id,
        jsonb_build_object(
          'businessName', new.name,
          'category', coalesce(nullif(new.sub_category, ''), new.category_name),
          'imageUrl', new.cover_image,
          'targetId', new.id,
          'targetType', 'BUSINESS',
          'statusPill', 'Pending Approval',
          'tone', 'warning',
          'actions', jsonb_build_array('REVIEW_BUSINESS', 'VIEW_ADMIN')
        )
      );
    exception when others then
      null;
    end;
  end loop;

  return new;
end
$function$
;

CREATE OR REPLACE FUNCTION public.notify_agreement_confirm(p_agreement_id text, p_recipient_user_id text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid text := auth.uid()::text;
  v_requester text;
  v_responder text;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;

  select requester_user_id, responder_user_id
  into v_requester, v_responder
  from public.agreements where id = p_agreement_id;
  if not found then raise exception 'AGREEMENT_NOT_FOUND'; end if;

  if v_uid not in (v_requester, v_responder) then raise exception 'NOT_A_PARTY'; end if;
  if p_recipient_user_id not in (v_requester, v_responder)
     or p_recipient_user_id = v_uid then
    raise exception 'RECIPIENT_MUST_BE_OTHER_PARTY';
  end if;

  insert into public.notifications (user_id, type, title, body, deep_link)
  values (p_recipient_user_id, 'AGREEMENT', 'Confirm within 10 minutes',
    'The other side confirmed — confirm now or this agreement will auto-cancel.',
    '/agreement/' || p_agreement_id);
end
$function$
;

CREATE OR REPLACE FUNCTION public.notify_ended_polls()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_post   record;
  v_count  integer := 0;
begin
  for v_post in
    select id, title, author_user_id
      from public.community_posts
     where type = 'POLL'
       and poll_ends_at is not null
       and poll_ends_at <= now()
       and poll_ended_notified_at is null
     limit 200
  loop
    -- Everyone who voted, plus the author (who wants the result most).
    insert into public.notifications (user_id, type, title, body, deep_link, metadata)
    select
      u.uid,
      'COMMUNITY_POLL_ENDED',
      'Poll results are in',
      'Voting closed on "' || left(v_post.title, 50) || '"',
      '/community/' || v_post.id,
      jsonb_build_object('tone', 'info', 'statusPill', 'Closed')
    from (
      select user_id as uid from public.poll_votes where post_id = v_post.id
      union
      select v_post.author_user_id as uid
    ) u
    where u.uid is not null;

    update public.community_posts
       set poll_ended_notified_at = now()
     where id = v_post.id;
    v_count := v_count + 1;
  end loop;

  return v_count;
end
$function$
;

CREATE OR REPLACE FUNCTION public.notify_on_agreement()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if new.status = 'ACTIVE' and (old.status is null or old.status <> 'ACTIVE') then
    insert into public.notifications (user_id, type, title, body, deep_link, metadata)
    values (
      new.requester_user_id,
      'AGREEMENT',
      'Agreement confirmed',
      '"' || coalesce(new.request_title, 'Your agreement') || '" is now active.',
      '/agreement/' || new.id,
      jsonb_build_object('amount', new.agreed_price, 'amountLabel', 'Deal value', 'statusPill', 'Active', 'tone', 'success')
    );
    if new.responder_user_id <> new.requester_user_id then
      insert into public.notifications (user_id, type, title, body, deep_link, metadata)
      values (
        new.responder_user_id,
        'AGREEMENT',
        'Agreement confirmed',
        '"' || coalesce(new.request_title, 'The agreement') || '" is active — good luck!',
        '/agreement/' || new.id,
        jsonb_build_object('amount', new.agreed_price, 'amountLabel', 'Deal value', 'statusPill', 'Active', 'tone', 'success')
      );
    end if;
  end if;
  return new;
end $function$
;

CREATE OR REPLACE FUNCTION public.notify_on_appointment_created()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_link text;
  v_orig_time text;
  v_is_order boolean;
  v_is_consult boolean;
  v_is_test boolean;
  v_is_dining boolean;
  v_service_fallback text;
  v_resched_title text;
  v_new_title text;
  v_resched_verb text;
begin
  v_link := case when new.target_type = 'PROVIDER'
                 then '/provider/' || new.target_id || '/manage/jobs'
                 else '/business/' || new.target_id || '/manage/appointments' end;

  v_is_order := (new.fulfillment_type = 'DELIVERY')
    or (coalesce(new.target_package_key, '') in ('shop', 'pharmacy', 'takeaway'));
  v_is_test := (not v_is_order) and coalesce(new.target_package_key, '') = 'diagnostics';
  v_is_consult := (not v_is_order) and coalesce(new.target_package_key, '') in ('clinic', 'vet', 'professional');
  v_is_dining := (not v_is_order) and coalesce(new.target_package_key, '') = 'dining';

  v_service_fallback := case
    when v_is_order then 'Order'
    when v_is_test then 'Test'
    when v_is_consult then 'Consultation'
    when v_is_dining then 'Reservation'
    else 'Appointment'
  end;

  v_resched_title := case
    when v_is_order then 'Order rescheduled'
    when v_is_test then 'Test rescheduled'
    when v_is_consult then 'Consultation rescheduled'
    when v_is_dining then 'Reservation rescheduled'
    else 'Booking rescheduled'
  end;

  v_new_title := case
    when v_is_order then 'New order received'
    when v_is_test then 'New test booking'
    when v_is_consult then 'New consultation request'
    when v_is_dining then 'New table reservation'
    else 'New booking request'
  end;

  v_resched_verb := case
    when v_is_order then 'moved their order to '
    when v_is_dining then 'moved their reservation to '
    else 'moved their booking to '
  end;

  if new.rescheduled_from is not null then
    select time_label into v_orig_time from public.appointments where id = new.rescheduled_from;

    if new.target_owner_user_id is not null then
      insert into public.notifications (user_id, type, title, body, deep_link, metadata, entity_type, entity_id)
      values (
        new.target_owner_user_id,
        'APPOINTMENT',
        v_resched_title,
        coalesce(new.customer_name, 'A customer') || ' ' || v_resched_verb || coalesce(new.time_label, 'a new slot')
          || coalesce(' — ' || new.package_name, ''),
        v_link,
        jsonb_build_object(
          'appointmentId', new.id,
          'avatarUrl', new.customer_avatar,
          'actorName', new.customer_name,
          'scheduledFor', new.scheduled_for,
          'dateLabel', new.date_label,
          'timeLabel', new.time_label,
          'originalTimeLabel', v_orig_time,
          'serviceName', coalesce(new.package_name, v_service_fallback),
          'amount', new.package_price,
          'amountLabel', case when v_is_order then 'Total' else 'Fee' end,
          'partySize', new.party_size,
          'fulfillmentType', new.fulfillment_type,
          'statusPill', 'Rescheduled',
          'tone', 'info',
          'actions', jsonb_build_array('VIEW'),
          'targetType', new.target_type,
          'targetId', new.target_id,
          'targetPackageKey', new.target_package_key
        ),
        case when new.target_type = 'PROVIDER' then 'PROVIDER' else 'BUSINESS' end,
        new.target_id
      );
    end if;
    return new;
  end if;

  if new.is_walk_in then
    return new;
  end if;

  if new.target_type = 'BUSINESS' and new.package_id = 'walkin_cart' and new.target_owner_user_id is not null then
    insert into public.notifications (user_id, type, title, body, deep_link, metadata, entity_type, entity_id)
    values (
      new.target_owner_user_id,
      'APPOINTMENT',
      'Purchase to confirm',
      coalesce(new.customer_name, 'A customer') || ' bought ' || coalesce(new.package_name, 'items')
        || coalesce(' — ₹' || new.package_price::text, '')
        || case when new.payment_method = 'CASH' then ', paying cash' else ' by UPI' end
        || '. Confirm once you have received it.',
      v_link,
      jsonb_build_object(
        'appointmentId', new.id,
        'avatarUrl', new.customer_avatar,
        'actorName', new.customer_name,
        'serviceName', coalesce(new.package_name, 'Purchase'),
        'amount', new.package_price,
        'amountLabel', 'To confirm',
        'paymentMethod', new.payment_method,
        'statusPill', 'Verify',
        'tone', 'warning',
        'targetType', new.target_type,
        'targetId', new.target_id,
        'targetPackageKey', new.target_package_key
      ),
      new.target_type,
      new.target_id
    );
    return new;
  end if;

  if new.target_type = 'BUSINESS' and new.package_id = 'walkin_service' and new.target_owner_user_id is not null then
    insert into public.notifications (user_id, type, title, body, deep_link, metadata, entity_type, entity_id)
    values (
      new.target_owner_user_id,
      'APPOINTMENT',
      'Payment claim to verify',
      coalesce(new.customer_name, 'A customer') || ' submitted a claim for ' || coalesce(new.package_name, v_service_fallback)
        || coalesce(' — ₹' || new.package_price::text, '')
        || case when new.payment_method = 'CASH' then ' in cash' else ' by UPI' end
        || '. Confirm once you have received it.',
      '/business/' || new.target_id || '/manage/payments',
      jsonb_build_object(
        'appointmentId', new.id,
        'avatarUrl', new.customer_avatar,
        'actorName', new.customer_name,
        'serviceName', coalesce(new.package_name, v_service_fallback),
        'amount', new.package_price,
        'amountLabel', 'Claimed',
        'paymentMethod', new.payment_method,
        'statusPill', 'Verify',
        'tone', 'warning',
        'targetType', new.target_type,
        'targetId', new.target_id,
        'targetPackageKey', new.target_package_key
      ),
      new.target_type,
      new.target_id
    );
    return new;
  end if;

  if new.target_owner_user_id is not null then
    insert into public.notifications (user_id, type, title, body, deep_link, metadata, entity_type, entity_id)
    values (
      new.target_owner_user_id,
      'APPOINTMENT',
      v_new_title,
      coalesce(new.customer_name, 'A customer') || ' requested ' || coalesce(new.time_label, 'a slot')
        || coalesce(' — ' || new.package_name, ''),
      v_link,
      jsonb_build_object(
        'appointmentId', new.id,
        'avatarUrl', new.customer_avatar,
        'actorName', new.customer_name,
        'scheduledFor', new.scheduled_for,
        'dateLabel', new.date_label,
        'timeLabel', new.time_label,
        'serviceName', coalesce(new.package_name, v_service_fallback),
        'amount', new.package_price,
        'amountLabel', case when v_is_order then 'Total' else 'Fee' end,
        'partySize', new.party_size,
        'fulfillmentType', new.fulfillment_type,
        'statusPill', 'Pending',
        'tone', 'info',
        'actions', jsonb_build_array('ACCEPT', 'DECLINE'),
        'targetType', new.target_type,
        'targetId', new.target_id,
        'targetPackageKey', new.target_package_key
      ),
      case when new.target_type = 'PROVIDER' then 'PROVIDER' else 'BUSINESS' end,
      new.target_id
    );
  end if;

  return new;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.notify_on_appointment_status()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_is_order boolean;
  v_is_consult boolean;
  v_is_test boolean;
  v_is_dining boolean;
  v_confirmed_title text;
  v_service_fallback text;
  v_slot_fallback text;
begin
  v_is_order := (new.fulfillment_type = 'DELIVERY')
    or (coalesce(new.target_package_key, '') in ('shop', 'pharmacy', 'takeaway'));
  v_is_test := (not v_is_order) and coalesce(new.target_package_key, '') = 'diagnostics';
  v_is_consult := (not v_is_order) and coalesce(new.target_package_key, '') in ('clinic', 'vet', 'professional');
  v_is_dining := (not v_is_order) and coalesce(new.target_package_key, '') = 'dining';

  v_confirmed_title := case
    when v_is_order then 'Order confirmed ✓'
    when v_is_test then 'Test confirmed ✓'
    when v_is_consult then 'Consultation confirmed ✓'
    when v_is_dining then 'Table reservation confirmed ✓'
    else 'Booking confirmed ✓'
  end;

  v_service_fallback := case
    when v_is_order then 'Order'
    when v_is_test then 'Test'
    when v_is_consult then 'Consultation'
    when v_is_dining then 'Reservation'
    else 'Appointment'
  end;

  v_slot_fallback := case
    when v_is_order then 'order'
    when v_is_test then 'test'
    when v_is_consult then 'consultation'
    when v_is_dining then 'reservation'
    else 'appointment'
  end;

  if new.status is distinct from old.status then
    if new.status = 'ACCEPTED' then
      insert into public.notifications (user_id, type, title, body, deep_link, metadata, entity_type, entity_id)
      values (
        new.customer_user_id,
        'APPOINTMENT',
        v_confirmed_title,
        coalesce(new.target_name, 'The shop') || ' confirmed your ' || coalesce(new.time_label, v_slot_fallback)
          || case when new.fulfillment_type = 'DELIVERY' and nullif(trim(coalesce(new.delivery_eta_text, '')), '') is not null
                  then ' — arriving in ' || new.delivery_eta_text
                  else '' end
          || '.',
        '/appointments',
        jsonb_build_object(
          'appointmentId', new.id,
          'avatarUrl', new.target_avatar,
          'actorName', new.target_name,
          'scheduledFor', new.scheduled_for,
          'dateLabel', new.date_label,
          'timeLabel', new.time_label,
          'serviceName', coalesce(new.package_name, v_service_fallback),
          'amount', new.package_price,
          'amountLabel', case when v_is_order then 'Total' else 'Fee' end,
          'partySize', new.party_size,
          'fulfillmentType', new.fulfillment_type,
          'statusPill', 'Confirmed',
          'tone', 'success',
          'actions', jsonb_build_array('CALENDAR', 'RESCHEDULE'),
          'targetType', new.target_type,
          'targetId', new.target_id,
          'targetPackageKey', new.target_package_key
        ),
        'CUSTOMER',
        new.customer_user_id
      );
    elsif new.status = 'REJECTED' then
      insert into public.notifications (user_id, type, title, body, deep_link, metadata, entity_type, entity_id)
      values (
        new.customer_user_id,
        'APPOINTMENT',
        case when v_is_order then 'Order declined' else 'Booking declined' end,
        coalesce(new.target_name, 'The shop') || ' couldn''t take your ' || coalesce(new.time_label, v_slot_fallback)
          || case when nullif(trim(coalesce(new.response_note, '')), '') is not null then ': ' || new.response_note else '. Try another slot.' end,
        '/appointments',
        jsonb_build_object(
          'appointmentId', new.id,
          'avatarUrl', new.target_avatar,
          'actorName', new.target_name,
          'scheduledFor', new.scheduled_for,
          'dateLabel', new.date_label,
          'timeLabel', new.time_label,
          'serviceName', coalesce(new.package_name, v_service_fallback),
          'statusPill', 'Declined',
          'tone', 'danger',
          'reason', new.response_note,
          'targetType', new.target_type,
          'targetId', new.target_id,
          'targetPackageKey', new.target_package_key
        ),
        'CUSTOMER',
        new.customer_user_id
      );
    elsif new.status = 'NO_SHOW' then
      insert into public.notifications (user_id, type, title, body, deep_link, metadata, entity_type, entity_id)
      values (
        new.customer_user_id,
        'APPOINTMENT',
        'Marked as no-show',
        coalesce(new.target_name, 'The shop') || ' marked you as a no-show for your ' || coalesce(new.time_label, v_slot_fallback) || '.',
        '/appointments',
        jsonb_build_object(
          'appointmentId', new.id,
          'avatarUrl', new.target_avatar,
          'actorName', new.target_name,
          'scheduledFor', new.scheduled_for,
          'dateLabel', new.date_label,
          'timeLabel', new.time_label,
          'serviceName', coalesce(new.package_name, v_service_fallback),
          'statusPill', 'No-show',
          'tone', 'warning',
          'targetType', new.target_type,
          'targetId', new.target_id,
          'targetPackageKey', new.target_package_key
        ),
        'CUSTOMER',
        new.customer_user_id
      );
    elsif new.status = 'CANCELLED' and new.cancelled_by = 'SYSTEM' then
      insert into public.notifications (user_id, type, title, body, deep_link, metadata, entity_type, entity_id)
      values (
        new.customer_user_id,
        'APPOINTMENT',
        'Booking auto-cancelled',
        coalesce(new.target_name, 'The shop')
          || case when nullif(trim(coalesce(new.response_note, '')), '') is not null and new.response_note !~* 'respond'
                  then ' couldn''t complete your ' || coalesce(new.time_label, v_slot_fallback) || ': ' || new.response_note
                  else ' didn''t respond in time, so your ' || coalesce(new.time_label, v_slot_fallback) || ' was auto-cancelled.' end,
        '/appointments',
        jsonb_build_object(
          'appointmentId', new.id,
          'avatarUrl', new.target_avatar,
          'actorName', new.target_name,
          'scheduledFor', new.scheduled_for,
          'dateLabel', new.date_label,
          'timeLabel', new.time_label,
          'serviceName', coalesce(new.package_name, v_service_fallback),
          'statusPill', 'Cancelled',
          'tone', 'danger',
          'targetType', new.target_type,
          'targetId', new.target_id,
          'targetPackageKey', new.target_package_key
        ),
        'CUSTOMER',
        new.customer_user_id
      );
    elsif new.status = 'CANCELLED' and coalesce(new.cancelled_by, '') <> 'CUSTOMER' then
      insert into public.notifications (user_id, type, title, body, deep_link, metadata, entity_type, entity_id)
      values (
        new.customer_user_id,
        'APPOINTMENT',
        'Booking cancelled',
        coalesce(new.target_name, 'The shop') || ' cancelled your ' || coalesce(new.time_label, v_slot_fallback)
          || case when nullif(trim(coalesce(new.response_note, '')), '') is not null then ': ' || new.response_note else '.' end,
        '/appointments',
        jsonb_build_object(
          'appointmentId', new.id,
          'avatarUrl', new.target_avatar,
          'actorName', new.target_name,
          'scheduledFor', new.scheduled_for,
          'dateLabel', new.date_label,
          'timeLabel', new.time_label,
          'serviceName', coalesce(new.package_name, v_service_fallback),
          'statusPill', 'Cancelled',
          'tone', 'danger',
          'reason', new.response_note,
          'targetType', new.target_type,
          'targetId', new.target_id,
          'targetPackageKey', new.target_package_key
        ),
        'CUSTOMER',
        new.customer_user_id
      );
    elsif new.status = 'CANCELLED' and new.cancelled_by = 'CUSTOMER' and new.target_owner_user_id is not null then
      insert into public.notifications (user_id, type, title, body, deep_link, metadata, entity_type, entity_id)
      values (
        new.target_owner_user_id,
        'APPOINTMENT',
        'Booking cancelled by customer',
        coalesce(new.customer_name, 'A customer') || ' cancelled their ' || coalesce(new.time_label, v_slot_fallback) || '.',
        case when new.target_type = 'PROVIDER'
             then '/provider/' || new.target_id || '/manage/jobs'
             else '/business/' || new.target_id || '/manage/appointments' end,
        jsonb_build_object(
          'appointmentId', new.id,
          'avatarUrl', new.customer_avatar,
          'actorName', new.customer_name,
          'scheduledFor', new.scheduled_for,
          'dateLabel', new.date_label,
          'timeLabel', new.time_label,
          'serviceName', coalesce(new.package_name, v_service_fallback),
          'statusPill', 'Cancelled',
          'tone', 'neutral',
          'targetType', new.target_type,
          'targetId', new.target_id,
          'targetPackageKey', new.target_package_key
        ),
        new.target_type,
        new.target_id
      );
    end if;
  end if;

  if new.payment_status is distinct from old.payment_status then
    if new.payment_status = 'PAID' then
      insert into public.notifications (user_id, type, title, body, deep_link, metadata, entity_type, entity_id)
      values (
        new.customer_user_id,
        'APPOINTMENT',
        'Payment confirmed ✓',
        coalesce(new.target_name, 'The shop') || ' confirmed your payment.',
        '/appointments',
        jsonb_build_object(
          'appointmentId', new.id,
          'avatarUrl', new.target_avatar,
          'actorName', new.target_name,
          'amount', new.payment_amount,
          'amountLabel', 'Paid',
          'statusPill', 'Paid',
          'tone', 'success',
          'targetType', new.target_type,
          'targetId', new.target_id
        ),
        'CUSTOMER',
        new.customer_user_id
      );
    elsif new.payment_status = 'PENDING_CONFIRM' and new.target_owner_user_id is not null then
      insert into public.notifications (user_id, type, title, body, deep_link, metadata, entity_type, entity_id)
      values (
        new.target_owner_user_id,
        'APPOINTMENT',
        'Payment claim to verify',
        coalesce(new.customer_name, 'A customer') || ' says they paid'
          || coalesce(' ₹' || new.payment_amount::text, '') || ' — confirm or reject in your console.',
        case when new.target_type = 'PROVIDER'
             then '/provider/' || new.target_id || '/manage/jobs'
             else '/business/' || new.target_id || '/manage/appointments' end,
        jsonb_build_object(
          'appointmentId', new.id,
          'avatarUrl', new.customer_avatar,
          'actorName', new.customer_name,
          'amount', new.payment_amount,
          'amountLabel', 'Claimed',
          'statusPill', 'Verify',
          'tone', 'warning',
          'targetType', new.target_type,
          'targetId', new.target_id
        ),
        new.target_type,
        new.target_id
      );
    elsif new.payment_status = 'REJECTED' then
      insert into public.notifications (user_id, type, title, body, deep_link, metadata, entity_type, entity_id)
      values (
        new.customer_user_id,
        'APPOINTMENT',
        'Payment not verified',
        coalesce(new.target_name, 'The shop') || ' couldn''t verify your payment. Please retry.',
        '/appointments',
        jsonb_build_object(
          'appointmentId', new.id,
          'avatarUrl', new.target_avatar,
          'actorName', new.target_name,
          'statusPill', 'Rejected',
          'tone', 'danger',
          'targetType', new.target_type,
          'targetId', new.target_id
        ),
        'CUSTOMER',
        new.customer_user_id
      );
    end if;
  end if;

  return new;
end
$function$
;

CREATE OR REPLACE FUNCTION public.notify_on_chat_message()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_recipient text;
  v_conversation public.conversations%rowtype;
  v_entity_type text := 'CUSTOMER';
  v_entity_id text;
  v_business_id text;
  v_sender_name text;
  v_sender_avatar text;
begin
  select * into v_conversation from public.conversations c where c.id = new.conversation_id;
  v_recipient := case when v_conversation.participant_a = new.sender_id then v_conversation.participant_b
                      when v_conversation.participant_b = new.sender_id then v_conversation.participant_a end;
  if v_recipient is null or public._user_blocks_exists(new.sender_id, v_recipient) then return new; end if;

  v_entity_id := v_recipient;
  v_business_id := private.chat_recipient_business(v_conversation, v_recipient);
  if v_business_id is not null then
    if not public.has_business_scope(v_business_id, v_recipient, 'leads') then return new; end if;
    v_entity_type := 'BUSINESS';
    v_entity_id := v_business_id;
  elsif lower(v_conversation.subject_type) = 'provider' and exists (
    select 1 from public.providers p where p.id = v_conversation.subject_id and p.user_id = v_recipient
  ) then
    v_entity_type := 'PROVIDER';
    v_entity_id := v_conversation.subject_id;
  end if;

  select coalesce(name, alias, 'Someone'), avatar into v_sender_name, v_sender_avatar
    from public.users where id = new.sender_id;

  begin
    insert into public.notifications (user_id, type, title, body, deep_link, metadata, entity_type, entity_id)
    values (
      v_recipient, 'CHAT', coalesce(v_sender_name, 'New message'),
      case when new.image_url is not null and (new.body is null or new.body = '')
        then '📷 Sent a photo' else substring(new.body from 1 for 100) end,
      '/chat/' || new.conversation_id,
      jsonb_build_object(
        'conversationId', new.conversation_id, 'senderId', new.sender_id,
        'senderName', v_sender_name, 'avatarUrl', v_sender_avatar, 'statusPill', 'New Message',
        'tone', 'brand', 'actions', jsonb_build_array('REPLY_CHAT', 'OPEN_CHAT')
      ),
      v_entity_type, v_entity_id
    );
  exception when others then null; end;
  return new;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.notify_on_comment_mention()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_post_title text;
begin
  if coalesce(jsonb_array_length(coalesce(new.mentions, '[]'::jsonb)), 0) = 0 then
    return new;
  end if;

  select title into v_post_title from public.community_posts where id = new.post_id;

  insert into public.notifications (user_id, type, title, body, deep_link, metadata)
  select
    m ->> 'userId',
    'COMMUNITY_MENTION',
    coalesce(new.author_name, 'Someone') || ' mentioned you',
    'In a comment on "' || left(coalesce(v_post_title, 'a post'), 50) || '": "' || left(new.body, 60) || '"',
    '/community/' || new.post_id,
    jsonb_build_object('actorName', new.author_name, 'avatarUrl', new.author_avatar, 'tone', 'brand')
  from jsonb_array_elements(new.mentions) m
  where nullif(m ->> 'userId', '') is not null
    -- Mentioning yourself is filtered client-side too; belt and braces.
    and m ->> 'userId' <> coalesce(new.author_user_id, '')
    -- A block in either direction means no notification, matching the comment
    -- gate: an @mention must not become a way to reach someone who blocked you.
    -- Calls the internal pair-checker (20260892) directly: neither side here
    -- is necessarily auth.uid() (this trigger can fire for a comment inserted
    -- by any source), so the caller-bound is_blocked_between(text) wrapper
    -- doesn't apply.
    and not public._user_blocks_exists(m ->> 'userId', coalesce(new.author_user_id, ''));
  return new;
end
$function$
;

CREATE OR REPLACE FUNCTION public.notify_on_comment_reaction()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_comment public.post_comments%rowtype;
begin
  select * into v_comment from public.post_comments where id = new.comment_id;
  if not found or v_comment.author_user_id is null then return new; end if;
  -- Reacting to your own comment is not news.
  if v_comment.author_user_id = new.user_id then return new; end if;
  if public._user_blocks_exists(v_comment.author_user_id, new.user_id) then return new; end if;

  insert into public.notifications (user_id, type, title, body, deep_link, metadata)
  values (
    v_comment.author_user_id,
    'COMMUNITY_COMMENT_REACTION',
    new.emoji || ' on your comment',
    'Someone reacted ' || new.emoji || ' to: "' || left(v_comment.body, 60) || '"',
    '/community/' || v_comment.post_id,
    jsonb_build_object('tone', 'brand')
  );
  return new;
end $function$
;

CREATE OR REPLACE FUNCTION public.notify_on_nearby_alert()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  ALERT_FANOUT_CAP  constant integer  := 500;
  ALERT_RATE_LIMIT  constant integer  := 2;
  ALERT_RATE_WINDOW constant interval := interval '1 hour';

  v_radius_km double precision := 5;
  v_lat_delta double precision;
  v_recent    integer;
begin
  if new.type <> 'ALERT' or new.geom is null or new.author_user_id is null then
    return new;
  end if;

  perform pg_advisory_xact_lock(hashtextextended('alert_rate:' || new.author_user_id, 0));

  select count(*) into v_recent
    from public.community_posts
   where author_user_id = new.author_user_id
     and type = 'ALERT'
     and id <> new.id
     and created_at > now() - ALERT_RATE_WINDOW;
  if v_recent >= ALERT_RATE_LIMIT then
    return new;
  end if;

  if new.author_type = 'business' then
    select least(v_radius_km, greatest(coalesce(nullif(b.broadcast_radius, 0), 5), 0))
      into v_radius_km from public.businesses b where b.id = new.author_ref_id;
  elsif new.author_type = 'provider' then
    select least(v_radius_km, greatest(coalesce(nullif(p.service_radius_km, 0), 5), 0))
      into v_radius_km from public.providers p where p.id = new.author_ref_id;
  end if;

  v_lat_delta := coalesce(v_radius_km, 5) / 111.0;

  insert into public.notifications (user_id, type, title, body, deep_link, metadata)
  select
    u.id,
    'NEARBY_ALERT',
    case coalesce(new.severity, 'INFO')
      when 'URGENT'  then '🚨 Urgent Street Alert'
      when 'WARNING' then '⚠️ Nearby Warning'
      else 'ℹ️ Neighbourhood Notice'
    end,
    left(new.title, 90),
    '/community/' || new.id,
    jsonb_build_object(
      'postId', new.id,
      'actorName', new.author_name,
      'avatarUrl', new.author_avatar,
      'severity', coalesce(new.severity, 'INFO'),
      'area', new.area,
      'tone', case coalesce(new.severity, 'INFO')
                when 'URGENT' then 'danger'
                when 'WARNING' then 'warning'
                else 'info' end,
      'statusPill', coalesce(new.severity, 'INFO'),
      'actions', jsonb_build_array('VIEW_POST', 'SHARE_ALERT')
    )
  from public.users u
  where u.id <> new.author_user_id
    and u.notif_nearby_alerts
    and u.lat is not null
    and u.lng is not null
    and u.lat between new.lat - v_lat_delta and new.lat + v_lat_delta
    and u.lng between new.lng - v_lat_delta and new.lng + v_lat_delta
    and ST_DWithin(
      ST_SetSRID(ST_MakePoint(u.lng, u.lat), 4326)::geography,
      new.geom,
      coalesce(v_radius_km, 5) * 1000
    )
    and not public._user_blocks_exists(u.id, new.author_user_id)
  order by ST_Distance(ST_SetSRID(ST_MakePoint(u.lng, u.lat), 4326)::geography, new.geom)
  limit ALERT_FANOUT_CAP;

  return new;
end
$function$
;

CREATE OR REPLACE FUNCTION public.notify_on_post_comment()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_post          public.community_posts%rowtype;
  v_parent_author text;
  v_entity_type   text;
  v_entity_id     text;
begin
  select * into v_post from public.community_posts where id = new.post_id;
  if not found then return new; end if;

  if new.parent_id is not null then
    select author_user_id into v_parent_author
      from public.post_comments where id = new.parent_id;
  end if;

  if v_post.author_type = 'business' and v_post.author_ref_id is not null then
    v_entity_type := 'BUSINESS';
    v_entity_id   := v_post.author_ref_id;
  elsif v_post.author_type = 'provider' and v_post.author_ref_id is not null then
    v_entity_type := 'PROVIDER';
    v_entity_id   := v_post.author_ref_id;
  end if;

  -- 1) The person being replied to.
  if v_parent_author is not null and v_parent_author <> new.author_user_id then
    insert into public.notifications (user_id, type, title, body, deep_link, metadata)
    values (
      v_parent_author,
      'COMMUNITY_REPLY',
      'New reply to your comment',
      coalesce(new.author_name, 'Someone') || ' replied: "' || left(new.body, 60) || '"',
      '/community/' || new.post_id,
      jsonb_build_object(
        'postId', new.post_id,
        'commentId', new.id,
        'avatarUrl', new.author_avatar,
        'actorName', new.author_name,
        'tone', 'brand',
        'actions', jsonb_build_array('REPLY_COMMENT')
      )
    );
  end if;

  -- 2) The post's author — unless they wrote this comment, or they already got
  --    the reply notification above as the parent commenter.
  if v_post.author_user_id is not null
     and v_post.author_user_id <> new.author_user_id
     and v_post.author_user_id is distinct from v_parent_author then
    insert into public.notifications (user_id, type, title, body, deep_link, metadata, entity_type, entity_id)
    values (
      v_post.author_user_id,
      'COMMUNITY_COMMENT',
      'New comment on your post',
      coalesce(new.author_name, 'Someone') || ' commented: "' || left(new.body, 60) || '"',
      '/community/' || new.post_id,
      jsonb_build_object(
        'postId', new.post_id,
        'commentId', new.id,
        'avatarUrl', new.author_avatar,
        'actorName', new.author_name,
        'tone', 'brand',
        'actions', jsonb_build_array('REPLY_COMMENT')
      ),
      v_entity_type,
      v_entity_id
    );
  end if;

  return new;
end $function$
;

CREATE OR REPLACE FUNCTION public.notify_on_post_like()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_post        public.community_posts%rowtype;
  v_actor       text;
  v_avatar      text;
  v_entity_type text;
  v_entity_id   text;
begin
  select * into v_post from public.community_posts where id = new.post_id;
  if not found or v_post.author_user_id is null or v_post.author_user_id = new.user_id
     or public._user_blocks_exists(v_post.author_user_id, new.user_id) then
    return new;
  end if;

  select coalesce(nullif(alias, ''), 'A neighbour'), avatar
    into v_actor, v_avatar
    from public.users where id = new.user_id;

  if v_post.author_type = 'business' and v_post.author_ref_id is not null then
    v_entity_type := 'BUSINESS';
    v_entity_id   := v_post.author_ref_id;
  elsif v_post.author_type = 'provider' and v_post.author_ref_id is not null then
    v_entity_type := 'PROVIDER';
    v_entity_id   := v_post.author_ref_id;
  end if;

  insert into public.notifications (user_id, type, title, body, deep_link, metadata, entity_type, entity_id)
  values (
    v_post.author_user_id,
    'COMMUNITY_LIKE',
    'Someone liked your post',
    coalesce(v_actor, 'A neighbour') || ' liked "' || left(v_post.title, 50) || '"',
    '/community/' || new.post_id,
    jsonb_build_object(
      'postId', new.post_id,
      'actorName', v_actor,
      'avatarUrl', v_avatar,
      'tone', 'brand',
      'actions', jsonb_build_array('VIEW_POST')
    ),
    v_entity_type,
    v_entity_id
  );
  return new;
end
$function$
;

CREATE OR REPLACE FUNCTION public.notify_on_post_recommendation()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_old_len       int := coalesce(jsonb_array_length(coalesce(old.recommendations, '[]'::jsonb)), 0);
  v_new_len       int := coalesce(jsonb_array_length(coalesce(new.recommendations, '[]'::jsonb)), 0);
  v_latest        jsonb;
  v_by            text;
  v_by_uid        text;
  v_listing_type  text;
  v_listing_id    text;
  v_rec_name      text;
  v_rec_avatar    text;
  v_rec_owner     text;
begin
  if v_new_len <= v_old_len then
    return new;
  end if;

  v_latest       := new.recommendations -> (v_new_len - 1);
  v_by           := coalesce(v_latest ->> 'byName', 'A neighbour');
  v_by_uid       := v_latest ->> 'byUserId';
  v_listing_type := v_latest ->> 'listingType';
  v_listing_id   := v_latest ->> 'listingId';

  -- Resolve the recommended entity details & owner
  if v_listing_type = 'BUSINESS' and v_listing_id is not null then
    select name, cover_image, owner_user_id
      into v_rec_name, v_rec_avatar, v_rec_owner
      from public.businesses where id = v_listing_id;
  elsif v_listing_type = 'PROVIDER' and v_listing_id is not null then
    select display_name, avatar, user_id
      into v_rec_name, v_rec_avatar, v_rec_owner
      from public.providers where id = v_listing_id;
  end if;

  -- 1) Notify the post author who asked for recommendations
  if new.author_user_id is not null then
    insert into public.notifications (user_id, type, title, body, deep_link, metadata)
    values (
      new.author_user_id,
      'COMMUNITY_RECOMMENDATION',
      'You got a recommendation',
      v_by || ' recommended ' || coalesce(v_rec_name, 'a place') || ' on "' || left(new.title, 40) || '"',
      '/community/' || new.id,
      jsonb_build_object(
        'postId', new.id,
        'actorName', v_by,
        'recommendedName', v_rec_name,
        'recommendedId', v_listing_id,
        'recommendedType', v_listing_type,
        'recommendedAvatar', v_rec_avatar,
        'statusPill', 'Recommended',
        'tone', 'success',
        'actions', case when v_listing_id is not null
                        then jsonb_build_array('VIEW_RECOMMENDED', 'VIEW_POST')
                        else jsonb_build_array('VIEW_POST') end
      )
    );
  end if;

  -- 2) Notify the recommended business/provider owner (closing the loop!)
  if v_rec_owner is not null and v_rec_owner is distinct from v_by_uid then
    insert into public.notifications (user_id, type, title, body, deep_link, metadata, entity_type, entity_id)
    values (
      v_rec_owner,
      'COMMUNITY_RECOMMENDATION',
      'Your ' || case when v_listing_type = 'BUSINESS' then 'business' else 'service' end || ' was recommended! 🌟',
      v_by || ' recommended ' || coalesce(v_rec_name, 'your place') || ' to neighbours on: "' || left(new.title, 40) || '".',
      '/community/' || new.id,
      jsonb_build_object(
        'postId', new.id,
        'actorName', v_by,
        'recommendedName', v_rec_name,
        'recommendedId', v_listing_id,
        'recommendedType', v_listing_type,
        'statusPill', 'Recommended',
        'tone', 'success',
        'actions', jsonb_build_array('VIEW_POST')
      ),
      v_listing_type,
      v_listing_id
    );
  end if;

  return new;
end
$function$
;

CREATE OR REPLACE FUNCTION public.notify_on_post_resolved()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_title text := left(new.title, 50);
begin
  if coalesce(new.resolved, false) = coalesce(old.resolved, false) or not coalesce(new.resolved, false) then
    return new;
  end if;

  insert into public.notifications (user_id, type, title, body, deep_link, metadata)
  select
    u.uid,
    'COMMUNITY_RESOLVED',
    case when new.type = 'LOST_FOUND' then 'Good news — it was found' else 'That alert is over' end,
    '"' || v_title || '" was marked resolved',
    '/community/' || new.id,
    jsonb_build_object(
      'postId', new.id,
      'tone', 'success',
      'statusPill', 'Resolved',
      'actions', jsonb_build_array('VIEW_POST')
    )
  from (
    select author_user_id as uid from public.post_comments where post_id = new.id
    union
    select user_id as uid from public.post_likes where post_id = new.id
  ) u
  where u.uid is not null
    and u.uid <> coalesce(new.author_user_id, '')
    and not public._user_blocks_exists(u.uid, new.author_user_id);
  return new;
end
$function$
;

CREATE OR REPLACE FUNCTION public.notify_on_proposal()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  req_owner text;
  req_title text;
  v_meta jsonb;
begin
  select requester_user_id, title
    into req_owner, req_title
    from public.requests
   where id = new.request_id;

  if req_owner is null or req_owner = new.responder_user_id then
    return new;
  end if;

  v_meta := jsonb_build_object(
    'requestId', new.request_id,
    'requestTitle', coalesce(req_title, 'Custom Request'),
    'proposalId', new.id,
    'proposerName', new.responder_name,
    'avatarUrl', new.responder_avatar,
    'actorName', new.responder_name,
    'amount', new.price,
    'quotedPrice', new.price,
    'amountLabel', 'Quoted',
    'message', coalesce(new.message, ''),
    'statusPill', 'New Quote',
    'tone', 'brand',
    'actions', jsonb_build_array('VIEW_QUOTE', 'ACCEPT_QUOTE', 'COUNTER_QUOTE')
  );

  insert into public.notifications (
    user_id,
    type,
    title,
    body,
    deep_link,
    metadata,
    entity_type,
    entity_id
  ) values (
    req_owner,
    'PROPOSAL',
    coalesce(new.responder_name, 'A provider') || ' sent a quote',
    '₹' || new.price::text || ' for "' || left(coalesce(req_title, 'your request'), 60) || '"',
    '/request/' || new.request_id,
    v_meta,
    null,
    null
  );

  return new;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.notify_on_proposal_broadcast()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  req_owner text;
  req_title text;
  v_meta jsonb;
begin
  select requester_user_id, title
    into req_owner, req_title
    from public.requests
   where id = new.request_id;

  v_meta := jsonb_build_object(
    'requestId', new.request_id,
    'requestTitle', coalesce(req_title, 'Group Request'),
    'proposalId', new.id,
    'proposerName', new.responder_name,
    'avatarUrl', new.responder_avatar,
    'actorName', new.responder_name,
    'amount', new.price,
    'quotedPrice', new.price,
    'amountLabel', 'Group Quote',
    'message', coalesce(new.message, ''),
    'statusPill', 'Group Deal',
    'tone', 'brand',
    'actions', jsonb_build_array('VIEW_QUOTE', 'JOIN_DEAL')
  );

  insert into public.notifications (
    user_id,
    type,
    title,
    body,
    deep_link,
    metadata
  )
  select mt.user_id,
         'QUOTE_BROADCAST',
         coalesce(new.responder_name, 'A provider') || ' sent a group quote',
         '₹' || new.price::text || ' on "' || left(coalesce(req_title, 'a request you joined'), 60) || '"',
         '/request/' || new.request_id,
         v_meta
    from public.request_me_toos mt
   where mt.request_id = new.request_id
     and mt.user_id <> coalesce(req_owner, '')
     and mt.user_id <> new.responder_user_id;

  return new;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.notify_on_qna_answered()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_biz_name text;
begin
  if new.answer is not null and old.answer is null then
    select name into v_biz_name from public.businesses where id = new.business_id;
    begin
      insert into public.notifications (
        user_id,
        type,
        title,
        body,
        deep_link,
        metadata
      ) values (
        new.asker_user_id,
        'QNA',
        'Your question was answered',
        coalesce(v_biz_name, 'The business') || ' replied: "' || left(new.answer, 120) || '"',
        '/business/' || new.business_id,
        jsonb_build_object(
          'businessId', new.business_id,
          'businessName', v_biz_name,
          'question', new.question,
          'answer', new.answer,
          'statusPill', 'Answered ✓',
          'tone', 'success',
          'actions', jsonb_build_array('VIEW_QNA', 'VIEW_STORE')
        )
      );
    exception when others then null;
    end;
  end if;
  return new;
end $function$
;

CREATE OR REPLACE FUNCTION public.notify_on_qna_asked()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_owner text;
  v_asker_name text;
begin
  select owner_user_id into v_owner from public.businesses where id = new.business_id;
  select coalesce(name, alias, 'A customer') into v_asker_name from public.users where id = new.asker_user_id;

  if v_owner is not null and v_owner <> new.asker_user_id then
    begin
      insert into public.notifications (
        user_id,
        type,
        title,
        body,
        deep_link,
        metadata,
        entity_type,
        entity_id
      ) values (
        v_owner,
        'QNA',
        'New question from ' || coalesce(v_asker_name, 'a customer'),
        '"' || left(new.question, 120) || '"',
        '/business/' || new.business_id || '/manage/community',
        jsonb_build_object(
          'businessId', new.business_id,
          'question', new.question,
          'senderName', v_asker_name,
          'statusPill', 'New Question',
          'tone', 'brand',
          'actions', jsonb_build_array('ANSWER_QNA', 'VIEW_STORE')
        ),
        'BUSINESS',
        new.business_id
      );
    exception when others then null;
    end;
  end if;
  return new;
end $function$
;

CREATE OR REPLACE FUNCTION public.notify_on_queue_called()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_shop text; v_avatar text;
begin
  if new.status = 'CALLED' and old.status is distinct from 'CALLED' and new.customer_user_id is not null then
    select name, cover_image into v_shop, v_avatar from public.businesses where id = new.business_id;
    insert into public.notifications (user_id, type, title, body, deep_link, metadata)
    values (new.customer_user_id, 'QUEUE_UPDATE', 'It''s your turn! 🔔',
            'Head in now — ' || coalesce(v_shop, 'the shop') || ' is ready for you.', '/queues',
            jsonb_build_object('avatarUrl', v_avatar, 'actorName', v_shop, 'statusPill', 'Called', 'tone', 'success'));
  end if;
  return new;
end $function$
;

CREATE OR REPLACE FUNCTION public.notify_on_queue_payment_status()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_biz record;
begin
  if new.payment_status is distinct from old.payment_status then
    select name, owner_user_id into v_biz from public.businesses where id = new.business_id;

    if new.payment_status = 'PENDING_CONFIRM' and v_biz.owner_user_id is not null then
      begin
        insert into public.notifications (user_id, type, title, body, deep_link)
        values (v_biz.owner_user_id, 'QUEUE_UPDATE', 'Payment claim to verify',
          coalesce(new.customer_name, 'A customer') || ' says they paid'
            || coalesce(' ₹' || new.payment_amount::text, '') || ' — confirm or reject in your queue console.',
          '/business/' || new.business_id || '/manage/queue');
      exception when others then null;
      end;
    elsif new.payment_status = 'PAID' and new.customer_user_id is not null then
      begin
        insert into public.notifications (user_id, type, title, body, deep_link)
        values (new.customer_user_id, 'QUEUE_UPDATE', 'Payment confirmed ✓',
          coalesce(v_biz.name, 'The shop') || ' confirmed your payment.', '/queues');
      exception when others then null;
      end;
    elsif new.payment_status = 'REJECTED' and new.customer_user_id is not null then
      begin
        insert into public.notifications (user_id, type, title, body, deep_link)
        values (new.customer_user_id, 'QUEUE_UPDATE', 'Payment not verified',
          coalesce(v_biz.name, 'The shop') || ' couldn''t verify your payment. Please retry.', '/queues');
      exception when others then null;
      end;
    end if;
  end if;
  return new;
end $function$
;

CREATE OR REPLACE FUNCTION public.notify_on_rating()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_target_user text;
  v_deep_link text;
  v_name text;
  v_avatar text;
  v_tone text;
begin
  if new.rater_user_id is null then
    return new;
  end if;

  select name, avatar into v_name, v_avatar from public.users where id = new.rater_user_id;

  if new.ratee_type = 'BUSINESS' then
    select owner_user_id into v_target_user from public.businesses where id = new.ratee_id;
    v_deep_link := '/business/' || new.ratee_id || '/manage/reviews';
  elsif new.ratee_type = 'PROVIDER' then
    select user_id into v_target_user from public.providers where id = new.ratee_id;
    v_deep_link := '/provider/' || new.ratee_id || '/manage/reviews';
  elsif new.ratee_type = 'USER' then
    v_target_user := new.ratee_id;
    v_deep_link := coalesce('/agreement/' || new.agreement_id, '/u/' || new.ratee_id);
  end if;

  if new.rating >= 4 then
    v_tone := 'success';
  elsif new.rating = 3 then
    v_tone := 'warning';
  else
    v_tone := 'danger';
  end if;

  if v_target_user is not null and v_target_user != new.rater_user_id then
    begin
      insert into public.notifications (
        user_id, type, title, body, deep_link, entity_type, entity_id, metadata
      ) values (
        v_target_user,
        'RATING',
        'New customer review (' || new.rating || '★)',
        coalesce(v_name, 'A customer') || ' gave ' ||
          case when new.rating >= 4 then '⭐ ' else '' end || new.rating || '/5' ||
          case when new.comment is not null and length(trim(new.comment)) > 0
               then ' — "' || left(trim(new.comment), 80) || '"' else '' end,
        v_deep_link,
        case when new.ratee_type in ('BUSINESS', 'PROVIDER') then new.ratee_type else null end,
        case when new.ratee_type in ('BUSINESS', 'PROVIDER') then new.ratee_id else null end,
        jsonb_build_object(
          'ratingId', new.id,
          'rating', new.rating,
          'comment', new.comment,
          'raterName', v_name,
          'actorName', v_name,
          'avatarUrl', v_avatar,
          'rateeType', new.ratee_type,
          'rateeId', new.ratee_id,
          'statusPill', new.rating || '/5 ★',
          'tone', v_tone,
          'actions', jsonb_build_array('REPLY_RATING', 'VIEW_REVIEW')
        )
      );
    exception when others then null;
    end;
  end if;

  return new;
end $function$
;

CREATE OR REPLACE FUNCTION public.notify_on_report_resolved()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_deep_link text;
  v_status_pill text;
  v_tone text;
begin
  if new.status not in ('DISMISSED', 'ACTION_TAKEN') then
    return new;
  end if;
  if old.status = new.status then
    return new;
  end if;
  if new.reporter_user_id is null then
    return new;
  end if;

  v_deep_link := case new.target_type
    when 'POST' then '/community/' || new.target_id
    when 'BUSINESS' then '/business/' || new.target_id
    when 'PROVIDER' then '/provider/' || new.target_id
    when 'REQUEST' then '/request/' || new.target_id
    else '/community'
  end;

  if new.status = 'ACTION_TAKEN' then
    v_status_pill := 'Action Taken';
    v_tone := 'success';
  else
    v_status_pill := 'Reviewed';
    v_tone := 'neutral';
  end if;

  begin
    insert into public.notifications (
      user_id, type, title, body, deep_link, entity_type, entity_id, metadata
    ) values (
      new.reporter_user_id,
      'REPORT_RESOLVED',
      'Report reviewed: ' || coalesce(new.target_name, 'Item'),
      case
        when new.status = 'ACTION_TAKEN'
        then 'Thank you for helping keep our street safe. Action has been taken regarding "' || coalesce(new.target_name, 'this item') || '".'
        else 'Our team reviewed your report on "' || coalesce(new.target_name, 'this item') || '" and found it adheres to community standards.'
      end,
      v_deep_link,
      new.target_type,
      new.target_id,
      jsonb_build_object(
        'reportId', new.id,
        'targetType', new.target_type,
        'targetId', new.target_id,
        'targetName', new.target_name,
        'statusPill', v_status_pill,
        'tone', v_tone,
        'actions', jsonb_build_array('VIEW_REPORT_TARGET')
      )
    );
  exception when others then null;
  end;

  return new;
end $function$
;

CREATE OR REPLACE FUNCTION public.notify_on_request()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  delta double precision;
  v_meta jsonb;
  v_req_parent text;
  v_req_root text;
begin
  if new.lat is null or new.lng is null then
    return new;
  end if;
  delta := coalesce(new.radius_km, 5) / 111.0;

  v_meta := jsonb_build_object(
    'requestId', new.id,
    'category', new.category_name,
    'imageUrl', new.photos[1],
    'amount', new.budget_max,
    'amountLabel', case when new.budget_min is not null and new.budget_max is not null
                        and new.budget_min <> new.budget_max
                     then '₹' || new.budget_min::text || '–' || new.budget_max::text
                     else 'Budget' end,
    'statusPill', case when coalesce(new.is_urgent, false) then 'Urgent' else null end,
    'tone', case when coalesce(new.is_urgent, false) then 'warning' else 'info' end
  );


  if new.category_id is not null then
    -- Requests carry a top-level group (c-home); shops and providers pick a speciality (c-home-plumb). Match on the
    -- group, or the exact speciality when both sides are specialities (same rule as src/lib/categoryMatch.ts).
    select c.parent_id into v_req_parent from public.categories c where c.id = new.category_id;
    v_req_root := coalesce(v_req_parent, new.category_id);

    insert into public.notifications (user_id, type, title, body, deep_link, metadata)
    select b.owner_user_id, 'NEARBY_REQUEST',
           'New ' || coalesce(new.category_name, 'request') || ' request',
           left(coalesce(new.title, new.description, 'A customer nearby needs help'), 80),
           '/business/' || b.id || '/manage/requests',
           v_meta
      from public.businesses b
      left join public.categories bc on bc.id = b.category_id
     where (b.category_id = new.category_id
            or ((bc.parent_id is null or v_req_parent is null) and coalesce(bc.parent_id, b.category_id) = v_req_root))
       and b.status = 'ACTIVE'
       and coalesce(b.owner_user_id, '') <> new.requester_user_id
       and not public._user_blocks_exists(b.owner_user_id, new.requester_user_id)
       and b.lat is not null and b.lng is not null
       and b.lat between new.lat - delta and new.lat + delta
       and b.lng between new.lng - delta and new.lng + delta
     limit 200;

    insert into public.notifications (user_id, type, title, body, deep_link, metadata)
    select p.user_id, 'NEARBY_REQUEST',
           'New ' || coalesce(new.category_name, 'request') || ' request',
           left(coalesce(new.title, new.description, 'A customer nearby needs help'), 80),
           '/provider/' || p.id || '/manage/find-work',
           v_meta
      from public.providers p
      left join public.categories pc on pc.id = p.category_id
     where (p.category_id = new.category_id
            or ((pc.parent_id is null or v_req_parent is null) and coalesce(pc.parent_id, p.category_id) = v_req_root))
       and p.status = 'ACTIVE'
       and coalesce(p.user_id, '') <> new.requester_user_id
       and not public._user_blocks_exists(p.user_id, new.requester_user_id)
       and p.lat is not null and p.lng is not null
       and p.lat between new.lat - delta and new.lat + delta
       and p.lng between new.lng - delta and new.lng + delta
     limit 200;
  end if;

  -- Everyone else nearby.
  insert into public.notifications (user_id, type, title, body, deep_link, metadata)
  select u.id, 'NEARBY_REQUEST',
         'New request near you',
         coalesce(new.category_name, 'Someone') || ' needs help: "' || left(coalesce(new.title, new.description, 'a request'), 60) || '"',
         '/request/' || new.id,
         v_meta
    from public.users u
   where u.id <> new.requester_user_id
     and not public._user_blocks_exists(u.id, new.requester_user_id)
     and u.lat is not null and u.lng is not null
     -- Shops and providers already told about this request by the targeted inserts above don't get it twice.
     and not exists (
       select 1 from public.notifications n
        where n.user_id = u.id and n.type = 'NEARBY_REQUEST' and n.metadata->>'requestId' = new.id
     )
     and u.lat between new.lat - delta and new.lat + delta
     and u.lng between new.lng - delta and new.lng + delta
   limit 200;

  return new;
end $function$
;

CREATE OR REPLACE FUNCTION public.notify_on_story_reaction()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_story_owner   text;
  v_story_image   text;
  v_story_type    text;
  v_story_entity  text;
  v_viewer_name   text;
  v_viewer_avatar text;
  v_entity_type   text;
begin
  if new.reaction is null then
    return new;
  end if;
  if TG_OP = 'UPDATE' and old.reaction is not distinct from new.reaction then
    return new;
  end if;

  select user_id, image_url, owner_type, owner_id into v_story_owner, v_story_image, v_story_type, v_story_entity
    from public.stories where id = new.story_id;

  if v_story_owner is null or v_story_owner = new.viewer_user_id
     or public._user_blocks_exists(v_story_owner, new.viewer_user_id) then
    return new;
  end if;

  select coalesce(nullif(alias, ''), 'A neighbour'), avatar
    into v_viewer_name, v_viewer_avatar
    from public.users where id = new.viewer_user_id;

  -- Seller stories are owned by the business/provider (owner_type/owner_id); user stories have no entity.
  v_entity_type := case v_story_type when 'business' then 'BUSINESS' when 'provider' then 'PROVIDER' end;
  if v_entity_type is null then
    v_story_entity := null;
  end if;

  insert into public.notifications (user_id, type, title, body, deep_link, metadata, entity_type, entity_id)
  values (
    v_story_owner,
    'STORY_REACTION',
    coalesce(v_viewer_name, 'A neighbour') || ' reacted ' || new.reaction,
    'Reacted ' || new.reaction || ' to your story',
    '/stories',
    jsonb_build_object(
      'storyId', new.story_id,
      'actorName', v_viewer_name,
      'avatarUrl', v_viewer_avatar,
      'imageUrl', v_story_image,
      'emoji', new.reaction,
      'tone', 'brand'
    ),
    v_entity_type,
    v_story_entity
  );
  return new;
end $function$
;

CREATE OR REPLACE FUNCTION public.notify_saved_search_matches_business()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  s record;
begin
  if new.status is distinct from 'ACTIVE' then
    return new;
  end if;
  if tg_op = 'UPDATE' then
    if old.status in ('ACTIVE', 'SUSPENDED') then
      return new;
    end if;
  end if;

  for s in
    select * from public.saved_searches q
    where (new.name ilike '%' || replace(replace(replace(q.query, '\', '\\'), '%', '\%'), '_', '\_') || '%'
       or coalesce(new.sub_category, '') ilike '%' || replace(replace(replace(q.query, '\', '\\'), '%', '\%'), '_', '\_') || '%'
       or coalesce(new.category_name, '') ilike '%' || replace(replace(replace(q.query, '\', '\\'), '%', '\%'), '_', '\_') || '%')
      and q.user_id is distinct from new.owner_user_id
      and not public._user_blocks_exists(q.user_id, new.owner_user_id)
  loop
    if s.lat is not null and s.lng is not null and new.lat is not null and new.lng is not null
       and public.haversine_km(s.lat, s.lng, new.lat, new.lng) > s.radius_km then
      continue;
    end if;

    insert into public.notifications (user_id, type, title, body, deep_link, metadata)
    values (
      s.user_id,
      'SAVED_SEARCH_MATCH',
      'New match for "' || s.query || '"',
      new.name || ' just joined nearby',
      '/business/' || new.id,
      jsonb_build_object('imageUrl', new.cover_image, 'actorName', new.name, 'category', new.category_name, 'tone', 'brand')
    );
  end loop;
  return new;
end $function$
;

CREATE OR REPLACE FUNCTION public.notify_saved_search_matches_provider()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  s record;
begin
  if new.status is distinct from 'ACTIVE' then
    return new;
  end if;
  if tg_op = 'UPDATE' then
    if old.status in ('ACTIVE', 'SUSPENDED') then
      return new;
    end if;
  end if;

  for s in
    select * from public.saved_searches q
    where (new.display_name ilike '%' || replace(replace(replace(q.query, '\', '\\'), '%', '\%'), '_', '\_') || '%'
       or coalesce(new.sub_category, '') ilike '%' || replace(replace(replace(q.query, '\', '\\'), '%', '\%'), '_', '\_') || '%'
       or coalesce(new.category_name, '') ilike '%' || replace(replace(replace(q.query, '\', '\\'), '%', '\%'), '_', '\_') || '%')
      and q.user_id is distinct from new.user_id
      and not public._user_blocks_exists(q.user_id, new.user_id)
  loop
    if s.lat is not null and s.lng is not null and new.lat is not null and new.lng is not null
       and public.haversine_km(s.lat, s.lng, new.lat, new.lng) > s.radius_km then
      continue;
    end if;

    insert into public.notifications (user_id, type, title, body, deep_link, metadata)
    values (
      s.user_id,
      'SAVED_SEARCH_MATCH',
      'New match for "' || s.query || '"',
      new.display_name || ' just joined nearby',
      '/provider/' || new.id,
      jsonb_build_object('avatarUrl', new.avatar, 'actorName', new.display_name, 'category', new.category_name, 'tone', 'brand')
    );
  end loop;
  return new;
end $function$
;

CREATE OR REPLACE FUNCTION public.notify_verification_decision_business()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_reason text;
begin
  if new.is_verified = true and old.is_verified is distinct from true then
    insert into public.notifications (user_id, type, title, body, deep_link, metadata)
    values (
      new.owner_user_id,
      'VERIFICATION_DECIDED',
      'You are verified!',
      new.name || ' is now a verified business.',
      '/business/' || new.id || '/manage/verify',
      jsonb_build_object('avatarUrl', new.cover_image, 'actorName', new.name, 'statusPill', 'Verified', 'tone', 'success')
    );
  elsif new.verification_status = 'REJECTED' and old.verification_status is distinct from 'REJECTED' then
    select coalesce(
      nullif(btrim(coalesce(new.verification_reason, '')), ''),
      lvn.verification_reason
    )
    into v_reason
    from public.listing_verification_notes lvn
    where lvn.target_type = 'BUSINESS' and lvn.target_id = new.id;

    insert into public.notifications (user_id, type, title, body, deep_link, metadata)
    values (
      new.owner_user_id,
      'VERIFICATION_DECIDED',
      'Verification needs another look',
      case when v_reason is not null and v_reason <> ''
        then 'Reason: ' || v_reason || ' — resubmit from Settings.'
        else 'Your documents for ' || new.name || ' were not approved — resubmit from Settings.'
      end,
      '/business/' || new.id || '/manage/verify',
      jsonb_build_object('avatarUrl', new.cover_image, 'actorName', new.name, 'reason', v_reason, 'statusPill', 'Needs changes', 'tone', 'danger')
    );
  end if;
  return new;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.notify_verification_decision_provider()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_reason text;
begin
  if new.is_verified = true and old.is_verified is distinct from true then
    insert into public.notifications (user_id, type, title, body, deep_link, metadata)
    values (
      new.user_id,
      'VERIFICATION_DECIDED',
      'You are verified!',
      new.display_name || ' is now a verified provider.',
      '/provider/' || new.id || '/manage/verify',
      jsonb_build_object('avatarUrl', new.avatar, 'actorName', new.display_name, 'statusPill', 'Verified', 'tone', 'success')
    );
  elsif new.verification_status = 'REJECTED' and old.verification_status is distinct from 'REJECTED' then
    select coalesce(
      nullif(btrim(coalesce(new.verification_reason, '')), ''),
      lvn.verification_reason
    )
    into v_reason
    from public.listing_verification_notes lvn
    where lvn.target_type = 'PROVIDER' and lvn.target_id = new.id;

    insert into public.notifications (user_id, type, title, body, deep_link, metadata)
    values (
      new.user_id,
      'VERIFICATION_DECIDED',
      'Verification needs another look',
      case when v_reason is not null and v_reason <> ''
        then 'Reason: ' || v_reason || ' — resubmit from Settings.'
        else 'Your documents for ' || new.display_name || ' were not approved — resubmit from Settings.'
      end,
      '/provider/' || new.id || '/manage/verify',
      jsonb_build_object('avatarUrl', new.avatar, 'actorName', new.display_name, 'reason', v_reason, 'statusPill', 'Needs changes', 'tone', 'danger')
    );
  end if;
  return new;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.nudge_pending_asap_orders()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  r record;
  v_mgr text;
  v_n integer := 0;
begin
  for r in
    select a.id, a.target_id, a.customer_name from public.appointments a
     where a.status = 'PENDING' and a.is_asap and a.nudged_at is null and a.target_type = 'BUSINESS'
       and a.created_at <= now() - interval '10 minutes' and a.created_at > now() - interval '30 minutes'
     for update skip locked
  loop
    for v_mgr in select public.business_manager_ids(r.target_id) loop
      insert into public.notifications (user_id, type, title, body, deep_link, metadata, entity_type, entity_id)
      values (
        v_mgr, 'APPOINTMENT', 'An order is waiting for you',
        coalesce(r.customer_name, 'A customer') || ' asked for delivery as soon as possible — accept or decline it soon, it expires in 20 minutes.',
        '/business/' || r.target_id || '/manage/appointments',
        jsonb_build_object('appointmentId', r.id, 'statusPill', 'Waiting', 'tone', 'warning'),
        'BUSINESS', r.target_id
      );
    end loop;
    update public.appointments set nudged_at = now() where id = r.id;
    v_n := v_n + 1;
  end loop;
  return v_n;
end $function$
;

CREATE OR REPLACE FUNCTION public.on_queue_token_update()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_owner text;
  v_shop text;
  v_actor text := auth.uid()::text;
begin
  if (new.status in ('CALLED', 'SERVED') and new.status is distinct from old.status)
     or (new.arrived_at is not null and old.arrived_at is null) then
    update public.queue_settings set last_activity_at = now() where business_id = new.business_id;
  end if;

  if new.status = 'LEFT' and old.status is distinct from 'LEFT' then
    begin
      if old.status in ('CALLED', 'SERVED') and new.customer_user_id is not null and v_actor = new.customer_user_id then
        -- The customer left on their own.
        select b.owner_user_id into v_owner from public.businesses b where b.id = new.business_id;
        if v_owner is not null then
          insert into public.notifications (user_id, type, title, body, deep_link, metadata)
          values (v_owner, 'QUEUE_UPDATE', 'Customer left the queue',
                  coalesce(new.customer_name, 'A customer') || ' left before paying.',
                  '/business/' || new.business_id || '/manage/queue',
                  jsonb_build_object('actorName', new.customer_name, 'statusPill', 'Left', 'tone', 'neutral'));
        end if;
      elsif new.closed_reason = 'NO_SHOW' and new.customer_user_id is not null and v_actor is distinct from new.customer_user_id then
        -- The shop removed a customer who didn't turn up.
        select b.name into v_shop from public.businesses b where b.id = new.business_id;
        insert into public.notifications (user_id, type, title, body, deep_link, metadata)
        values (new.customer_user_id, 'QUEUE_UPDATE', 'Removed from the queue',
                coalesce(nullif(v_shop, ''), 'The shop') || ' called you but you weren''t there, so your place in the queue was released.',
                '/queues',
                jsonb_build_object('statusPill', 'No-show', 'tone', 'neutral'));
      end if;
    exception when others then null;
    end;
  end if;
  return new;
end $function$
;

CREATE OR REPLACE FUNCTION public.orphan_story_files(p_limit integer DEFAULT 500)
 RETURNS TABLE(name text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select o.name
  from storage.objects o
  where o.bucket_id = 'uploads'
    and o.name like '%/story/%'
    and o.created_at < now() - interval '2 hours'
    and not exists (select 1 from public.stories s where position(o.name in s.image_url) > 0)
  order by o.created_at
  limit greatest(1, least(coalesce(p_limit, 500), 1000));
$function$
;

CREATE OR REPLACE FUNCTION public.orphan_verification_files(p_limit integer DEFAULT 200)
 RETURNS TABLE(name text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select o.name from storage.objects o
  where o.bucket_id = 'verification-docs'
    and o.created_at < now() - interval '7 days'
    and not exists (
      select 1 from public.businesses b
      where o.name = b.verification_document_url or b.verification_documents @> array[o.name]
    )
    and not exists (
      select 1 from public.providers p
      where o.name = p.verification_document_url or p.verification_documents @> array[o.name]
    )
  order by o.created_at, o.name
  limit greatest(1, least(coalesce(p_limit, 200), 500));
$function$
;

CREATE OR REPLACE FUNCTION public.person_first_name(p_uid text)
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select coalesce(nullif(split_part(trim(u.name), ' ', 1), ''), nullif(u.alias, ''), 'Someone')
    from public.users u where u.id = p_uid;
$function$
;

CREATE OR REPLACE FUNCTION public.pg_accept_stay_invite(p_resident_id uuid DEFAULT NULL::uuid, p_invite_code text DEFAULT NULL::text)
 RETURNS pg_residents
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_uid text := (select auth.uid())::text;
  v_my_phone10 text;
  v_code text := upper(trim(coalesce(p_invite_code, '')));
  v_row public.pg_residents%rowtype;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;
  select private.pg_normalize_phone_last10(u.phone) into v_my_phone10 from public.users u where u.id = v_uid;

  if p_resident_id is not null then
    select * into v_row from public.pg_residents where id = p_resident_id for update;
    if not found or v_row.status not in ('ACTIVE', 'NOTICE') then
      raise exception 'INVITE_NOT_FOUND';
    end if;
    if not (
      (v_row.user_id = v_uid and v_row.link_status in ('INVITED', 'LINKED'))
      or (v_row.user_id is null and length(coalesce(v_my_phone10, '')) = 10 and v_row.resident_phone = v_my_phone10)
      or (v_row.user_id is null and v_code <> '' and upper(coalesce(v_row.invite_code, '')) = v_code)
    ) then
      raise exception 'NOT_ALLOWED' using errcode = '42501';
    end if;
  elsif v_code <> '' then
    select * into v_row
    from public.pg_residents
    where upper(coalesce(invite_code, '')) = v_code
      and status in ('ACTIVE', 'NOTICE')
    for update;
    if not found then
      raise exception 'Invalid or expired PG join code';
    end if;
    if v_row.user_id is not null and v_row.user_id <> v_uid then
      raise exception 'This join code is already linked to another account';
    end if;
  else
    raise exception 'Provide an invite or join code';
  end if;

  if exists (
    select 1 from public.pg_residents r
    where r.business_id = v_row.business_id
      and r.user_id = v_uid
      and r.status in ('ACTIVE', 'NOTICE')
      and r.link_status = 'LINKED'
      and r.id <> v_row.id
  ) then
    raise exception 'You are already linked as an active resident in this PG';
  end if;

  update public.pg_residents
     set user_id = v_uid,
         link_status = 'LINKED',
         updated_at = now()
   where id = v_row.id
  returning * into v_row;

  return v_row;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.pg_claim_rent_payment(p_due_id uuid, p_method text, p_reference text DEFAULT NULL::text)
 RETURNS pg_rent_dues
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_uid text := (select auth.uid())::text;
  v_due public.pg_rent_dues%rowtype;
  v_res public.pg_residents%rowtype;
  v_owner text;
  v_biz_name text;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;
  if p_method not in ('UPI', 'CASH') then raise exception 'INVALID_METHOD'; end if;

  select * into v_due from public.pg_rent_dues where id = p_due_id for update;
  if not found then raise exception 'DUE_NOT_FOUND'; end if;

  select * into v_res from public.pg_residents where id = v_due.resident_id;
  if v_res.user_id is distinct from v_uid then
    raise exception 'NOT_ALLOWED' using errcode = '42501';
  end if;
  if v_due.status not in ('UNPAID') then
    raise exception 'INVALID_TRANSITION';
  end if;

  update public.pg_rent_dues
     set status = 'PENDING_CONFIRM',
         payment_method = p_method,
         reference = nullif(trim(coalesce(p_reference, '')), ''),
         claimed_by_user_id = v_uid,
         claimed_at = now(),
         rejection_reason = null
   where id = p_due_id
  returning * into v_due;

  select owner_user_id, name into v_owner, v_biz_name from public.businesses where id = v_due.business_id;
  if v_owner is not null then
    begin
      insert into public.notifications (
        user_id, type, title, body, deep_link, metadata, entity_type, entity_id
      ) values (
        v_owner,
        'PG_RENT_CLAIM',
        'Rent payment claimed',
        v_res.resident_name || ' (Room ' || v_res.room_label || ') claims ₹' || v_due.amount || ' via ' || p_method || '.',
        '/business/' || v_due.business_id || '/manage/residents?tab=rent',
        jsonb_build_object('businessId', v_due.business_id, 'dueId', v_due.id, 'amount', v_due.amount),
        'BUSINESS',
        v_due.business_id
      );
    exception when others then null; end;
  end if;

  return v_due;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.pg_create_rent_due(p_resident_id uuid, p_billing_month text, p_title text, p_amount integer, p_due_date date DEFAULT NULL::date)
 RETURNS pg_rent_dues
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_uid text := (select auth.uid())::text;
  v_res public.pg_residents%rowtype;
  v_biz_name text;
  v_title text := coalesce(nullif(trim(p_title), ''), 'Extra Charge');
  v_due public.pg_rent_dues%rowtype;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;
  if p_billing_month !~ '^[0-9]{4}-(0[1-9]|1[0-2])$' then
    raise exception 'Use YYYY-MM format for billing month';
  end if;
  if p_amount is null or p_amount <= 0 then
    raise exception 'Enter a valid amount';
  end if;

  select * into v_res from public.pg_residents where id = p_resident_id;
  if not found then raise exception 'RESIDENT_NOT_FOUND'; end if;
  if v_res.status = 'MOVED_OUT' then raise exception 'Cannot add rent dues for a moved-out resident'; end if;
  if not public.has_business_scope(v_res.business_id, v_uid, 'residents') then
    raise exception 'NOT_ALLOWED' using errcode = '42501';
  end if;

  select name into v_biz_name from public.businesses where id = v_res.business_id;

  insert into public.pg_rent_dues (
    resident_id, business_id, billing_month, title, amount, due_date, status
  ) values (
    v_res.id,
    v_res.business_id,
    p_billing_month,
    v_title,
    p_amount,
    coalesce(p_due_date, current_date + 5),
    'UNPAID'
  )
  on conflict (resident_id, billing_month, title)
  do update set amount = excluded.amount, due_date = excluded.due_date
  where public.pg_rent_dues.status = 'UNPAID'
  returning * into v_due;

  if not found then
    raise exception 'This month already has a pending or paid entry for that label';
  end if;

  if v_res.user_id is not null and v_res.link_status = 'LINKED' then
    begin
      insert into public.notifications (
        user_id, type, title, body, deep_link, metadata, entity_type, entity_id
      ) values (
        v_res.user_id,
        'PG_RENT_DUE',
        v_title || ' due (' || p_billing_month || ')',
        coalesce(v_biz_name, 'Your PG') || ' · ₹' || p_amount || ' added to your stay dues.',
        '/my-stay',
        jsonb_build_object('businessId', v_res.business_id, 'dueId', v_due.id, 'amount', p_amount),
        'CUSTOMER',
        v_res.user_id
      );
    exception when others then null; end;
  end if;

  return v_due;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.pg_create_ticket(p_resident_id uuid, p_category text, p_title text, p_description text DEFAULT NULL::text)
 RETURNS pg_tickets
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_uid text := (select auth.uid())::text;
  v_res public.pg_residents%rowtype;
  v_owner text;
  v_ticket public.pg_tickets%rowtype;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;
  if p_category not in ('MAINTENANCE', 'CLEANING', 'WIFI', 'FOOD', 'OTHER') then
    raise exception 'INVALID_TICKET_CATEGORY';
  end if;
  if trim(coalesce(p_title, '')) = '' then raise exception 'Issue title is required'; end if;

  select * into v_res from public.pg_residents where id = p_resident_id;
  if not found or v_res.user_id is distinct from v_uid or v_res.status not in ('ACTIVE', 'NOTICE') then
    raise exception 'NOT_ALLOWED' using errcode = '42501';
  end if;

  insert into public.pg_tickets (
    business_id, resident_id, created_by_user_id, category, title, description, status
  ) values (
    v_res.business_id,
    v_res.id,
    v_uid,
    p_category,
    trim(p_title),
    nullif(trim(coalesce(p_description, '')), ''),
    'OPEN'
  )
  returning * into v_ticket;

  select owner_user_id into v_owner from public.businesses where id = v_res.business_id;
  if v_owner is not null then
    begin
      insert into public.notifications (
        user_id, type, title, body, deep_link, metadata, entity_type, entity_id
      ) values (
        v_owner,
        'PG_TICKET',
        'New PG issue · Room ' || v_res.room_label,
        v_res.resident_name || ': ' || v_ticket.title,
        '/business/' || v_res.business_id || '/manage/residents?tab=issues',
        jsonb_build_object('businessId', v_res.business_id, 'ticketId', v_ticket.id),
        'BUSINESS',
        v_res.business_id
      );
    exception when others then null; end;
  end if;

  return v_ticket;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.pg_decide_rent_payment(p_due_id uuid, p_action text, p_reason text DEFAULT NULL::text)
 RETURNS pg_rent_dues
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_uid text := (select auth.uid())::text;
  v_due public.pg_rent_dues%rowtype;
  v_res public.pg_residents%rowtype;
  v_biz_name text;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;
  if p_action not in ('CONFIRM', 'REJECT', 'MARK_CASH_PAID', 'MARK_UPI_PAID', 'WAIVE') then
    raise exception 'INVALID_ACTION';
  end if;

  select * into v_due from public.pg_rent_dues where id = p_due_id for update;
  if not found then raise exception 'DUE_NOT_FOUND'; end if;
  if not public.has_business_scope(v_due.business_id, v_uid, 'residents') then
    raise exception 'NOT_ALLOWED' using errcode = '42501';
  end if;

  select * into v_res from public.pg_residents where id = v_due.resident_id;
  select name into v_biz_name from public.businesses where id = v_due.business_id;

  if p_action = 'CONFIRM' then
    if v_due.status <> 'PENDING_CONFIRM' then raise exception 'INVALID_TRANSITION'; end if;
    update public.pg_rent_dues
       set status = 'PAID', confirmed_by_user_id = v_uid, confirmed_at = now(), rejection_reason = null
     where id = p_due_id
    returning * into v_due;
  elsif p_action = 'REJECT' then
    if v_due.status <> 'PENDING_CONFIRM' then raise exception 'INVALID_TRANSITION'; end if;
    update public.pg_rent_dues
       set status = 'UNPAID',
           rejection_reason = coalesce(nullif(trim(coalesce(p_reason, '')), ''), 'Payment could not be verified')
     where id = p_due_id
    returning * into v_due;
  elsif p_action in ('MARK_CASH_PAID', 'MARK_UPI_PAID') then
    if v_due.status not in ('UNPAID', 'PENDING_CONFIRM') then raise exception 'INVALID_TRANSITION'; end if;
    update public.pg_rent_dues
       set status = 'PAID',
           payment_method = case when p_action = 'MARK_UPI_PAID' then 'UPI' else 'CASH' end,
           confirmed_by_user_id = v_uid,
           confirmed_at = now(),
           rejection_reason = null
     where id = p_due_id
    returning * into v_due;
  elsif p_action = 'WAIVE' then
    if v_due.status = 'PAID' then raise exception 'INVALID_TRANSITION'; end if;
    update public.pg_rent_dues
       set status = 'WAIVED', confirmed_by_user_id = v_uid, confirmed_at = now()
     where id = p_due_id
    returning * into v_due;
  end if;

  if v_res.user_id is not null and v_res.link_status = 'LINKED' then
    begin
      if p_action in ('CONFIRM', 'MARK_CASH_PAID', 'MARK_UPI_PAID') then
        insert into public.notifications (
          user_id, type, title, body, deep_link, metadata, entity_type, entity_id
        ) values (
          v_res.user_id,
          'PG_RENT_CONFIRMED',
          'Rent payment confirmed',
          coalesce(v_biz_name, 'Your PG') || ' confirmed ₹' || v_due.amount || ' for ' || v_due.billing_month || '.',
          '/my-stay',
          jsonb_build_object('businessId', v_due.business_id, 'dueId', v_due.id),
          'CUSTOMER',
          v_res.user_id
        );
      elsif p_action = 'REJECT' then
        insert into public.notifications (
          user_id, type, title, body, deep_link, metadata, entity_type, entity_id
        ) values (
          v_res.user_id,
          'PG_RENT_DUE',
          'Rent payment needs another look',
          coalesce(v_biz_name, 'Your PG') || ' could not verify ₹' || v_due.amount || ': ' || coalesce(v_due.rejection_reason, 'Please retry'),
          '/my-stay',
          jsonb_build_object('businessId', v_due.business_id, 'dueId', v_due.id),
          'CUSTOMER',
          v_res.user_id
        );
      end if;
    exception when others then null; end;
  end if;

  return v_due;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.pg_decline_stay_invite(p_resident_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_uid text := (select auth.uid())::text;
  v_my_phone10 text;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;
  select private.pg_normalize_phone_last10(u.phone) into v_my_phone10 from public.users u where u.id = v_uid;

  update public.pg_residents
     set user_id = null,
         link_status = 'DECLINED',
         updated_at = now()
   where id = p_resident_id
     and (
       user_id = v_uid
       or (user_id is null and length(coalesce(v_my_phone10, '')) = 10 and resident_phone = v_my_phone10)
     );
end;
$function$
;

CREATE OR REPLACE FUNCTION public.pg_generate_monthly_rent(p_business_id text, p_billing_month text, p_title text DEFAULT 'Monthly Rent'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_uid text := (select auth.uid())::text;
  v_title text := coalesce(nullif(trim(p_title), ''), 'Monthly Rent');
  v_month_start date;
  v_month_last_day integer;
  v_biz_name text;
  v_generated integer := 0;
  r record;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;
  if not public.has_business_scope(p_business_id, v_uid, 'residents') then
    raise exception 'NOT_ALLOWED' using errcode = '42501';
  end if;
  if p_billing_month !~ '^[0-9]{4}-(0[1-9]|1[0-2])$' then
    raise exception 'Use YYYY-MM format for billing month';
  end if;

  v_month_start := to_date(p_billing_month || '-01', 'YYYY-MM-DD');
  v_month_last_day := extract(day from (v_month_start + interval '1 month - 1 day'))::integer;
  select name into v_biz_name from public.businesses where id = p_business_id;

  for r in
    select res.*
    from public.pg_residents res
    where res.business_id = p_business_id
      and res.status in ('ACTIVE', 'NOTICE')
      and res.monthly_rent > 0
      and not exists (
        select 1 from public.pg_rent_dues d
        where d.resident_id = res.id
          and d.billing_month = p_billing_month
          and d.title = v_title
      )
  loop
    insert into public.pg_rent_dues (
      resident_id, business_id, billing_month, title, amount, due_date, status
    ) values (
      r.id,
      p_business_id,
      p_billing_month,
      v_title,
      r.monthly_rent,
      v_month_start + (least(r.due_day::integer, v_month_last_day) - 1),
      'UNPAID'
    )
    on conflict (resident_id, billing_month, title) do nothing;

    if found then
      v_generated := v_generated + 1;
      if r.user_id is not null and r.link_status = 'LINKED' then
        begin
          insert into public.notifications (
            user_id, type, title, body, deep_link, metadata, entity_type, entity_id
          ) values (
            r.user_id,
            'PG_RENT_DUE',
            'PG rent due for ' || p_billing_month,
            coalesce(v_biz_name, 'Your PG') || ' · Room ' || r.room_label || ' — ₹' || r.monthly_rent || ' due.',
            '/my-stay',
            jsonb_build_object('businessId', p_business_id, 'residentId', r.id, 'billingMonth', p_billing_month, 'amount', r.monthly_rent),
            'CUSTOMER',
            r.user_id
          );
        exception when others then null; end;
      end if;
    end if;
  end loop;

  return jsonb_build_object('generatedCount', v_generated, 'billingMonth', p_billing_month);
end;
$function$
;

CREATE OR REPLACE FUNCTION public.pg_my_pending_invites()
 RETURNS TABLE(resident_id uuid, business_id text, business_name text, business_avatar text, business_area text, room_label text, bed_label text, monthly_rent integer, deposit_amount integer, due_day smallint, link_status text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_uid text := (select auth.uid())::text;
  v_my_phone10 text;
begin
  if v_uid is null then return; end if;
  select private.pg_normalize_phone_last10(u.phone) into v_my_phone10 from public.users u where u.id = v_uid;

  return query
    select
      r.id as resident_id,
      r.business_id,
      b.name as business_name,
      b.cover_image as business_avatar,
      b.address_line1 as business_area,
      r.room_label,
      r.bed_label,
      r.monthly_rent,
      r.deposit_amount,
      r.due_day,
      r.link_status
    from public.pg_residents r
    join public.businesses b on b.id = r.business_id
    where r.status in ('ACTIVE', 'NOTICE')
      and b.deleted_at is null
      and (
        (r.user_id = v_uid and r.link_status = 'INVITED')
        or (
          r.user_id is null
          and r.link_status <> 'DECLINED'
          and length(coalesce(v_my_phone10, '')) = 10
          and r.resident_phone = v_my_phone10
        )
      )
    order by r.created_at desc;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.pg_my_stays()
 RETURNS TABLE(resident_id uuid, business_id text, business_name text, business_avatar text, business_area text, business_city text, business_phone text, business_upi_id text, business_upi_qr_path text, room_label text, bed_label text, monthly_rent integer, deposit_amount integer, due_day smallint, move_in_date date, move_out_date date, link_status text, status text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  select
    r.id as resident_id,
    r.business_id,
    b.name as business_name,
    b.cover_image as business_avatar,
    b.address_line1 as business_area,
    b.city as business_city,
    b.phone as business_phone,
    b.upi_id as business_upi_id,
    b.upi_qr_path as business_upi_qr_path,
    r.room_label,
    r.bed_label,
    r.monthly_rent,
    r.deposit_amount,
    r.due_day,
    r.move_in_date,
    r.move_out_date,
    r.link_status,
    r.status
  from public.pg_residents r
  join public.businesses b on b.id = r.business_id
  where r.user_id = (select auth.uid())::text
    and r.status in ('ACTIVE', 'NOTICE')
    and r.link_status = 'LINKED'
    and b.deleted_at is null
  order by r.created_at desc;
$function$
;

CREATE OR REPLACE FUNCTION public.pg_update_resident_status(p_resident_id uuid, p_status text, p_move_out_date date DEFAULT NULL::date)
 RETURNS pg_residents
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_uid text := (select auth.uid())::text;
  v_row public.pg_residents%rowtype;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;
  if p_status not in ('ACTIVE', 'NOTICE', 'MOVED_OUT') then
    raise exception 'INVALID_RESIDENT_STATUS';
  end if;

  select * into v_row from public.pg_residents where id = p_resident_id for update;
  if not found then raise exception 'RESIDENT_NOT_FOUND'; end if;
  if not public.has_business_scope(v_row.business_id, v_uid, 'residents') then
    raise exception 'NOT_ALLOWED' using errcode = '42501';
  end if;

  update public.pg_residents
     set status = p_status,
         move_out_date = case
           when p_status = 'MOVED_OUT' then coalesce(p_move_out_date, current_date)
           when p_status = 'ACTIVE' then null
           else coalesce(p_move_out_date, move_out_date)
         end,
         updated_at = now()
   where id = p_resident_id
  returning * into v_row;

  return v_row;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.pg_update_ticket_status(p_ticket_id uuid, p_status text, p_resolution_note text DEFAULT NULL::text)
 RETURNS pg_tickets
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_uid text := (select auth.uid())::text;
  v_ticket public.pg_tickets%rowtype;
  v_res public.pg_residents%rowtype;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;
  if p_status not in ('OPEN', 'IN_PROGRESS', 'RESOLVED') then
    raise exception 'INVALID_TICKET_STATUS';
  end if;

  select * into v_ticket from public.pg_tickets where id = p_ticket_id for update;
  if not found then raise exception 'TICKET_NOT_FOUND'; end if;
  if not public.has_business_scope(v_ticket.business_id, v_uid, 'residents') then
    raise exception 'NOT_ALLOWED' using errcode = '42501';
  end if;

  update public.pg_tickets
     set status = p_status,
         resolution_note = coalesce(nullif(trim(coalesce(p_resolution_note, '')), ''), resolution_note),
         updated_at = now()
   where id = p_ticket_id
  returning * into v_ticket;

  select * into v_res from public.pg_residents where id = v_ticket.resident_id;
  if v_res.user_id is not null and v_res.link_status = 'LINKED' then
    begin
      insert into public.notifications (
        user_id, type, title, body, deep_link, metadata, entity_type, entity_id
      ) values (
        v_res.user_id,
        'PG_TICKET',
        'Issue ' || lower(replace(p_status, '_', ' ')),
        v_ticket.title || case when v_ticket.resolution_note is not null then ' — ' || v_ticket.resolution_note else '' end,
        '/my-stay',
        jsonb_build_object('businessId', v_ticket.business_id, 'ticketId', v_ticket.id),
        'CUSTOMER',
        v_res.user_id
      );
    exception when others then null; end;
  end if;

  return v_ticket;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.pg_upsert_resident(p_business_id text, p_resident_name text, p_resident_phone text, p_room_label text, p_monthly_rent integer, p_bed_label text DEFAULT NULL::text, p_deposit_amount integer DEFAULT 0, p_due_day smallint DEFAULT 5, p_move_in_date date DEFAULT CURRENT_DATE, p_catalog_item_id text DEFAULT NULL::text, p_notes text DEFAULT NULL::text, p_invite_alias text DEFAULT NULL::text, p_resident_id uuid DEFAULT NULL::uuid)
 RETURNS pg_residents
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_uid text := (select auth.uid())::text;
  v_phone10 text := private.pg_normalize_phone_last10(p_resident_phone);
  v_biz_name text;
  v_invite_uid text;
  v_row public.pg_residents%rowtype;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;
  if not public.has_business_scope(p_business_id, v_uid, 'residents') then
    raise exception 'NOT_ALLOWED' using errcode = '42501';
  end if;
  if not public.seller_feature_enabled_for_write('business', p_business_id, 'residents') then
    raise exception 'Turn on PG residents & monthly rent before managing residents';
  end if;
  if trim(coalesce(p_resident_name, '')) = '' then raise exception 'Resident name is required'; end if;
  if length(v_phone10) < 10 then raise exception 'Enter a valid 10-digit mobile number'; end if;
  if trim(coalesce(p_room_label, '')) = '' then raise exception 'Room number or label is required'; end if;
  if p_monthly_rent is null or p_monthly_rent < 0 then raise exception 'Enter a valid monthly rent'; end if;

  if p_catalog_item_id is not null and not exists (
    select 1 from public.catalog_items ci where ci.id = p_catalog_item_id and ci.business_id = p_business_id
  ) then
    raise exception 'Selected room tier does not belong to this PG';
  end if;

  select name into v_biz_name from public.businesses where id = p_business_id;

  -- Optional @username invite: resolves strictly by alias (never exposes login phone to owner).
  if trim(coalesce(p_invite_alias, '')) <> '' then
    select id into v_invite_uid
    from public.users
    where lower(alias) = lower(ltrim(trim(p_invite_alias), '@'))
      and customer_enabled and customer_deleted_at is null
    limit 1;
    if v_invite_uid is null then
      raise exception 'No STRYT user found with that @username';
    end if;
    if exists (
      select 1 from public.pg_residents r
      where r.business_id = p_business_id
        and r.user_id = v_invite_uid
        and r.status in ('ACTIVE', 'NOTICE')
        and (p_resident_id is null or r.id <> p_resident_id)
    ) then
      raise exception 'That user is already listed as an active resident in this PG';
    end if;
  end if;

  if p_resident_id is not null then
    update public.pg_residents
       set resident_name = trim(p_resident_name),
           resident_phone = v_phone10,
           room_label = trim(p_room_label),
           bed_label = nullif(trim(coalesce(p_bed_label, '')), ''),
           monthly_rent = p_monthly_rent,
           deposit_amount = greatest(0, coalesce(p_deposit_amount, 0)),
           due_day = least(28, greatest(1, coalesce(p_due_day, 5))),
           move_in_date = coalesce(p_move_in_date, move_in_date),
           catalog_item_id = p_catalog_item_id,
           notes = nullif(trim(coalesce(p_notes, '')), ''),
           user_id = case
             when user_id is null and v_invite_uid is not null then v_invite_uid
             else user_id
           end,
           link_status = case
             when user_id is null and v_invite_uid is not null then 'INVITED'
             when user_id is null and resident_phone is distinct from v_phone10 then 'UNLINKED'
             else link_status
           end,
           updated_at = now()
     where id = p_resident_id and business_id = p_business_id
    returning * into v_row;
    if not found then raise exception 'RESIDENT_NOT_FOUND'; end if;
  else
    insert into public.pg_residents (
      business_id, catalog_item_id, user_id, resident_name, resident_phone,
      room_label, bed_label, monthly_rent, deposit_amount, due_day,
      move_in_date, invite_code, link_status, status, notes
    ) values (
      p_business_id, p_catalog_item_id, v_invite_uid, trim(p_resident_name), v_phone10,
      trim(p_room_label), nullif(trim(coalesce(p_bed_label, '')), ''),
      p_monthly_rent, greatest(0, coalesce(p_deposit_amount, 0)),
      least(28, greatest(1, coalesce(p_due_day, 5))),
      coalesce(p_move_in_date, current_date),
      private.pg_make_invite_code(),
      case when v_invite_uid is not null then 'INVITED' else 'UNLINKED' end,
      'ACTIVE',
      nullif(trim(coalesce(p_notes, '')), '')
    )
    returning * into v_row;
  end if;

  if v_invite_uid is not null and v_row.link_status = 'INVITED' then
    begin
      insert into public.notifications (
        user_id, type, title, body, deep_link, metadata, entity_type, entity_id
      ) values (
        v_invite_uid,
        'PG_RESIDENT_INVITE',
        'PG stay invite',
        coalesce(v_biz_name, 'A PG') || ' added you to Room ' || v_row.room_label || '. Tap to confirm.',
        '/my-stay',
        jsonb_build_object('businessId', p_business_id, 'residentId', v_row.id, 'roomLabel', v_row.room_label),
        'CUSTOMER',
        v_invite_uid
      );
    exception when others then null; end;
  end if;

  return v_row;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.preserve_listing_category_until_review()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_uid text := (select auth.uid())::text;
  v_business boolean := tg_table_name = 'businesses';
  v_category public.categories%rowtype;
  v_business_id text;
  v_provider_id text;
  v_name text;
begin
  if v_uid is null or public.is_admin() then return new; end if;

  if new.category_id is distinct from old.category_id then
    if v_business then
      if old.owner_user_id is distinct from v_uid then raise exception 'Only the listing owner can request a category change' using errcode = '42501'; end if;
    elsif old.user_id is distinct from v_uid then
      raise exception 'Only the listing owner can request a category change' using errcode = '42501';
    end if;
    if old.deleted_at is not null then raise exception 'This listing is unavailable'; end if;

    select c.* into v_category from public.categories c
      where c.id = new.category_id and c.status = 'ACTIVE'
        and (c.kind = 'BOTH' or (v_business and c.kind = 'BUSINESS') or (not v_business and c.kind = 'SERVICE'));
    if not found then raise exception 'Choose an available category for this listing'; end if;

    if v_business then
      v_business_id := old.id;
      v_name := new.name;
      new.operating_model := old.operating_model;
      new.fulfillment_capabilities := old.fulfillment_capabilities;
      new.delivery_enabled := old.delivery_enabled;
      new.package_mismatch_dismissed_category := old.package_mismatch_dismissed_category;
    else
      v_provider_id := old.id;
      v_name := new.display_name;
    end if;

    -- The profile UPDATE already locks this listing. Superseding a pending
    -- request retains its history and creates a new ID the reviewer must see.
    update public.listing_category_change_requests
      set status = 'SUPERSEDED'
      where status = 'PENDING' and (business_id = v_business_id or provider_id = v_provider_id)
        and requested_category_id is distinct from v_category.id;
    insert into public.listing_category_change_requests(
      business_id, provider_id, listing_name, current_category_name, requested_category_id, requested_category_name
    ) values (v_business_id, v_provider_id, v_name, old.category_name, v_category.id, v_category.name)
    on conflict do nothing;

    new.category_id := old.category_id;
    new.package_key := old.package_key;
    new.bookings_enabled := old.bookings_enabled;
    new.features_configured := old.features_configured;
    new.enabled_features := old.enabled_features;
  end if;

  new.category_name := old.category_name;
  new.sub_category := old.sub_category;
  return new;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.proposal_submit_counter(p_proposal_id text, p_amount numeric, p_message text DEFAULT NULL::text)
 RETURNS proposal_counters
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid text := auth.uid()::text;
  v_proposal public.proposals%rowtype;
  v_request public.requests%rowtype;
  v_counter public.proposal_counters%rowtype;
  v_other text;
  v_is_requester boolean;
  v_entity_type text;
  v_entity_id text;
  v_meta jsonb;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;
  if p_amount is null or p_amount <= 0 then raise exception 'INVALID_AMOUNT'; end if;

  select * into v_proposal from public.proposals
  where id = p_proposal_id for update;
  if not found then raise exception 'PROPOSAL_NOT_FOUND'; end if;

  select * into v_request from public.requests
  where id = v_proposal.request_id for update;
  if not found then raise exception 'REQUEST_NOT_FOUND'; end if;

  if v_uid not in (v_request.requester_user_id, v_proposal.responder_user_id)
     and not (v_proposal.responder_type = 'business' and public.has_business_scope(v_proposal.responder_entity_id, v_uid, 'leads'))
     and not (v_proposal.responder_type = 'provider' and exists(select 1 from public.providers p where p.id = v_proposal.responder_entity_id and p.user_id = v_uid))
     and not public.is_admin(v_uid) then
    raise exception 'NOT_A_PARTY';
  end if;

  if v_request.status <> 'OPEN' or v_proposal.status <> 'SUBMITTED' then
    raise exception 'NEGOTIATION_CLOSED';
  end if;

  insert into public.proposal_counters (proposal_id, by_user_id, amount, message)
  values (p_proposal_id, v_uid, p_amount, left(coalesce(p_message, ''), 1000))
  returning * into v_counter;


  v_is_requester := (v_uid = v_request.requester_user_id);
  v_other := case when v_is_requester then v_proposal.responder_user_id else v_request.requester_user_id end;

  -- Scoping for responder when counter is sent to them
  if not v_is_requester then
    v_entity_type := null;
    v_entity_id := null;
  else
    v_entity_type := case when v_proposal.responder_type in ('business', 'provider') then upper(v_proposal.responder_type) else null end;
    v_entity_id := v_proposal.responder_entity_id;
  end if;

  v_meta := jsonb_build_object(
    'requestId', v_request.id,
    'requestTitle', coalesce(v_request.title, 'Request'),
    'proposalId', p_proposal_id,
    'counterId', v_counter.id,
    'amount', p_amount,
    'counterPrice', p_amount,
    'amountLabel', 'Counter-offer',
    'message', coalesce(p_message, ''),
    'statusPill', 'Counter-offer',
    'tone', 'warning',
    'actions', jsonb_build_array('ACCEPT_COUNTER', 'DECLINE_COUNTER', 'VIEW_QUOTE')
  );

  begin
    insert into public.notifications (
      user_id,
      type,
      title,
      body,
      deep_link,
      metadata,
      entity_type,
      entity_id
    ) values (
      v_other,
      'PROPOSAL_COUNTER',
      'New counter-offer: ₹' || p_amount::text,
      coalesce(p_message, 'Counter-offer on "' || left(coalesce(v_request.title, 'your request'), 50) || '"'),
      '/request/' || v_request.id,
      v_meta,
      v_entity_type,
      v_entity_id
    );
  exception when others then null;
  end;

  return v_counter;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.protect_business_owner()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if new.owner_user_id is distinct from old.owner_user_id then
    if not (old.owner_user_id = (auth.uid())::text or public.is_admin()) then
      raise exception 'Cannot change business owner';
    end if;
  end if;
  return new;
end $function$
;

CREATE OR REPLACE FUNCTION public.provider_leads(p_provider_id text)
 RETURNS TABLE(id text, provider_id text, from_user_id text, kind text, note text, handled boolean, created_at timestamp with time zone, from_name text, from_alias text, from_avatar text, from_phone text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  select l.id, l.provider_id, l.from_user_id, l.kind, l.note, l.handled, l.created_at,
         case when coalesce(u.show_name_publicly, false) then u.name end, u.alias, u.avatar, null::text
  from public.leads l left join public.users u on u.id = l.from_user_id
  where l.provider_id = p_provider_id and exists (
    select 1 from public.providers p
    where p.id = p_provider_id and p.user_id = (select auth.uid())::text
  )
  order by l.created_at desc limit 100;
$function$
;

CREATE OR REPLACE FUNCTION public.providers_nearby(in_lng double precision, in_lat double precision, in_radius_km double precision DEFAULT 50, in_category text DEFAULT NULL::text, in_limit integer DEFAULT 20, in_offset integer DEFAULT 0, in_category_ids text[] DEFAULT NULL::text[], in_sort text DEFAULT 'nearby'::text)
 RETURNS SETOF providers
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public'
AS $function$
declare
  v_effective_radius double precision;
  v_effective_limit  integer;
  v_is_anon          boolean := (auth.role() = 'anon' or auth.uid() is null);
  v_sort             text := lower(coalesce(in_sort, 'nearby'));
begin
  if in_lat is null or in_lng is null then
    return;
  end if;

  if in_lat < -90 or in_lat > 90 or in_lng < -180 or in_lng > 180 then
    raise exception 'INVALID_COORDINATES';
  end if;

  if v_is_anon then
    v_effective_radius := least(greatest(coalesce(in_radius_km, 1.0), 0.05), 1.0);
    v_effective_limit  := least(greatest(coalesce(in_limit, 20), 1), 25);
  else
    v_effective_radius := least(greatest(coalesce(in_radius_km, 50.0), 0.05), 20000.0);
    v_effective_limit  := least(greatest(coalesce(in_limit, 20), 1), 100);
  end if;

  return query
  select p.*
  from public.providers p
  where p.status = 'ACTIVE'
    and p.owner_enabled = true
    and p.deleted_at is null
    and p.geom is not null
    and (in_category is null or p.category_id = in_category)
    and (in_category_ids is null or p.category_id = any(in_category_ids))
    and ST_DWithin(
      p.geom,
      ST_SetSRID(ST_MakePoint(in_lng, in_lat), 4326)::geography,
      v_effective_radius * 1000
    )
  order by
    case when v_sort = 'rating' then coalesce(p.rating_avg, 0) end desc nulls last,
    case when v_sort = 'rating' then coalesce(p.rating_count, 0) end desc nulls last,
    case when v_sort = 'new' then coalesce(p.is_new, false) end desc nulls last,
    case when v_sort = 'new' then p.created_at end desc nulls last,
    ST_Distance(p.geom, ST_SetSRID(ST_MakePoint(in_lng, in_lat), 4326)::geography) asc
  limit v_effective_limit
  offset greatest(coalesce(in_offset, 0), 0);
end;
$function$
;

CREATE OR REPLACE FUNCTION public.purge_expired_stories()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_deleted integer;
begin
  delete from public.stories s
  where not s.is_highlighted
    and s.expires_at < now() - interval '1 hour'
    and not exists (
      select 1 from public.reports r
      where r.target_type = 'STORY' and r.target_id = s.id and r.status in ('OPEN', 'REVIEWING')
    );
  get diagnostics v_deleted = row_count;
  return v_deleted;
end
$function$
;

CREATE OR REPLACE FUNCTION public.purge_old_rows()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'private'
AS $function$
declare
  v_out jsonb := '{}'::jsonb;
  n int;
begin
  delete from public.events             where created_at < now() - interval '12 months'; get diagnostics n = row_count; v_out := v_out || jsonb_build_object('events', n);
  delete from public.client_errors      where created_at < now() - interval '12 months'; get diagnostics n = row_count; v_out := v_out || jsonb_build_object('client_errors', n);
  delete from public.business_view_logs where viewed_at  < now() - interval '12 months'; get diagnostics n = row_count; v_out := v_out || jsonb_build_object('business_view_logs', n);
  delete from public.provider_view_logs where viewed_at  < now() - interval '12 months'; get diagnostics n = row_count; v_out := v_out || jsonb_build_object('provider_view_logs', n);
  delete from public.notifications      where created_at < now() - interval '12 months'; get diagnostics n = row_count; v_out := v_out || jsonb_build_object('notifications', n);

  delete from public.support_tickets t
  where t.created_at < now() - interval '24 months'
     or (
       t.user_id is not null
       and exists (
         select 1 from public.users u
         where u.id = t.user_id
           and u.customer_deleted_at is not null
           and u.customer_deleted_at < now() - interval '180 days'
       )
     );
  get diagnostics n = row_count;
  v_out := v_out || jsonb_build_object('support_tickets', n);

  delete from public.bug_reports t
  where t.created_at < now() - interval '24 months'
     or (
       t.user_id is not null
       and exists (
         select 1 from public.users u
         where u.id = t.user_id
           and u.customer_deleted_at is not null
           and u.customer_deleted_at < now() - interval '180 days'
       )
     );
  get diagnostics n = row_count;
  v_out := v_out || jsonb_build_object('bug_reports', n);

  delete from public.admin_actions      where created_at < now() - interval '3 years';   get diagnostics n = row_count; v_out := v_out || jsonb_build_object('admin_actions', n);
  delete from private.deleted_account_registrations where delete_after < now();          get diagnostics n = row_count; v_out := v_out || jsonb_build_object('deleted_account_registrations', n);
  return v_out;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.push_on_notification_insert()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_url text;
  v_key text;
  v_seller boolean := new.entity_type in ('BUSINESS', 'PROVIDER');
begin
  if new.metadata->>'suppressPush' = 'true' then return new; end if;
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
$function$
;

CREATE OR REPLACE FUNCTION public.qna_to_lead()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  insert into public.leads (business_id, from_user_id, kind, note)
  values (new.business_id, new.asker_user_id, 'QUESTION', left(new.question, 120))
  on conflict do nothing;
  return new;
end $function$
;

CREATE OR REPLACE FUNCTION public.queue_token_create_walk_in(p_business_id text, p_customer_name text, p_party_size text DEFAULT '1 person'::text)
 RETURNS queue_tokens
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid text := auth.uid()::text;
  v_token public.queue_tokens%rowtype;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;
  if nullif(trim(coalesce(p_customer_name, '')), '') is null then raise exception 'CUSTOMER_NAME_REQUIRED'; end if;
  if not public.has_business_scope(p_business_id, v_uid, 'queue') then raise exception 'NOT_TARGET_MANAGER'; end if;

  insert into public.queue_tokens (business_id, customer_user_id, customer_name, party_size, status, payment_status)
  values (p_business_id, null, left(trim(p_customer_name), 200), coalesce(nullif(trim(p_party_size), ''), '1 person'), 'WAITING', 'UNPAID')
  returning * into v_token;

  return v_token;
end
$function$
;

CREATE OR REPLACE FUNCTION public.queue_waiting_line(p_business_ids text[])
 RETURNS TABLE(business_id text, line_position integer, party_size text, my_token_id uuid)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select t.business_id,
         (row_number() over (partition by t.business_id order by t.created_at, t.id))::integer,
         t.party_size,
         case when t.customer_user_id = (select auth.uid())::text then t.id end
    from public.queue_tokens t
   where t.status = 'WAITING'
     and t.business_id = any (p_business_ids)
     -- Bounded so one call can't sweep every queue; a customer is in a handful
     -- of queues at most and the business page asks for exactly one.
     and cardinality(p_business_ids) between 1 and 50
   order by t.business_id, t.created_at, t.id;
$function$
;

CREATE OR REPLACE FUNCTION public.quote_appointment_payment(p_id text)
 RETURNS numeric
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid text := auth.uid()::text;
  v_apt public.appointments%rowtype;
  v_total numeric;
  v_amount numeric;
  v_pct numeric;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;
  select * into v_apt from public.appointments where id = p_id for update;
  if not found or v_apt.customer_user_id is distinct from v_uid or v_apt.is_walk_in then
    raise exception 'NOT_CUSTOMER';
  end if;
  if v_apt.status not in ('PENDING', 'ACCEPTED', 'COMPLETED')
     or v_apt.payment_status not in ('UNPAID', 'REJECTED') then
    raise exception 'PAYMENT_NOT_AVAILABLE';
  end if;
  select amount into v_amount from public.appointment_payment_quotes where appointment_id = p_id;
  if found then return v_amount; end if;
  if v_apt.package_price is null then return null; end if;
  v_total := round(v_apt.package_price + coalesce(v_apt.delivery_fee, 0), 2);
  if v_total <= 0 then raise exception 'INVALID_AMOUNT'; end if;
  if v_apt.target_type = 'BUSINESS' then
    select deposit_percent into v_pct from public.businesses where id = v_apt.target_id;
  end if;
  v_amount := case when v_pct between 1 and 99 and round(v_total * v_pct / 100) between 1 and v_total
    then round(v_total * v_pct / 100) else v_total end;
  insert into public.appointment_payment_quotes(appointment_id, amount) values (p_id, v_amount);
  return v_amount;
end $function$
;

CREATE OR REPLACE FUNCTION public.recompute_rating_aggregates()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_type text := coalesce(new.ratee_type, old.ratee_type);
  v_id text := coalesce(new.ratee_id, old.ratee_id);
  v_avg numeric(3,2);
  v_count int;
begin
  select coalesce(round(avg(rating), 2), 0), count(*)
  into v_avg, v_count
  from public.ratings
  where ratee_type = v_type and ratee_id = v_id and hidden_at is null;

  if v_type = 'BUSINESS' then
    update public.businesses
    set rating_avg = v_avg, rating_count = v_count
    where id = v_id;
  elsif v_type = 'PROVIDER' then
    update public.providers
    set rating_avg = v_avg, rating_count = v_count
    where id = v_id;
  elsif v_type = 'USER' then
    update public.users
    set rating_avg = v_avg, rating_count = v_count
    where id = v_id;
  end if;

  return coalesce(new, old);
end $function$
;

CREATE OR REPLACE FUNCTION public.record_login_acceptance(p_version text, p_attempt_id uuid, p_user_agent text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  raise exception 'CLICKWRAP_REQUIRED';
end;
$function$
;

CREATE OR REPLACE FUNCTION public.record_terms_acceptance(p_version text, p_user_agent text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid text := auth.uid()::text;
  v_version text := nullif(trim(coalesce(p_version, '')), '');
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;
  if v_version is null then raise exception 'VERSION_REQUIRED'; end if;

  insert into public.terms_acceptances (user_id, version, user_agent)
  values (
    v_uid,
    left(v_version, 40),
    nullif(left(trim(coalesce(p_user_agent, '')), 400), '')
  );

  update public.users
     set terms_accepted_version = left(v_version, 40),
         terms_accepted_at = now()
   where id = v_uid;
end
$function$
;

CREATE OR REPLACE FUNCTION public.release_phone_login(p_user_id text)
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  delete from public.phone_login_lease where user_id = p_user_id;
$function$
;

CREATE OR REPLACE FUNCTION public.renew_location_share(p_requester text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid text := auth.uid()::text;
begin
  if v_uid is null then return; end if;
  update public.location_share_grants
    set expires_at = now() + interval '24 hours', updated_at = now()
  where owner_user_id = v_uid and requester_user_id = p_requester and status = 'APPROVED';
end $function$
;

CREATE OR REPLACE FUNCTION public.reply_to_rating(p_rating_id text, p_reply text)
 RETURNS ratings
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid text := auth.uid()::text;
  v_ratee_type text;
  v_ratee_id text;
  v_owner text;
  v_ratee_name text;
  v_ratee_avatar text;
  v_is_authorized boolean := false;
  v_clean_reply text := trim(coalesce(p_reply, ''));
  v_rating public.ratings%rowtype;
  v_deep_link text;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;

  select * into v_rating
  from public.ratings where id = p_rating_id;
  if not found then raise exception 'RATING_NOT_FOUND'; end if;

  v_ratee_type := v_rating.ratee_type;
  v_ratee_id := v_rating.ratee_id;

  if v_ratee_type = 'BUSINESS' then
    select owner_user_id, name, cover_image into v_owner, v_ratee_name, v_ratee_avatar
    from public.businesses where id = v_ratee_id;
    v_deep_link := '/business/' || v_ratee_id;
    if v_owner = v_uid then
      v_is_authorized := true;
    else
      -- Team members with the Leads & quotes scope (or full access) answer customers, reviews included.
      v_is_authorized := public.has_business_scope(v_ratee_id, v_uid, 'leads');
    end if;
  elsif v_ratee_type = 'PROVIDER' then
    select user_id, display_name, avatar into v_owner, v_ratee_name, v_ratee_avatar
    from public.providers where id = v_ratee_id;
    v_deep_link := '/provider/' || v_ratee_id;
    if v_owner = v_uid then
      v_is_authorized := true;
    end if;
  else
    raise exception 'NOT_REPLYABLE';
  end if;

  if not v_is_authorized then
    raise exception 'FORBIDDEN';
  end if;

  if length(v_clean_reply) = 0 then
    -- Clear existing reply
    update public.ratings
    set owner_reply = null, owner_reply_at = null
    where id = p_rating_id
    returning * into v_rating;
  else
    if length(v_clean_reply) < 2 then raise exception 'REPLY_TOO_SHORT'; end if;
    update public.ratings
    set owner_reply = left(v_clean_reply, 2000), owner_reply_at = now()
    where id = p_rating_id
    returning * into v_rating;

    -- Notify the customer about the owner's reply
    if v_rating.rater_user_id is not null and v_rating.rater_user_id <> v_uid then
      begin
        insert into public.notifications (
          user_id, type, title, body, deep_link, entity_type, entity_id, metadata
        ) values (
          v_rating.rater_user_id,
          'RATING_REPLY',
          coalesce(v_ratee_name, 'Owner') || ' replied to your review',
          coalesce(v_ratee_name, 'They') || ': "' || left(v_clean_reply, 120) || '"',
          v_deep_link,
          v_ratee_type,
          v_ratee_id,
          jsonb_build_object(
            'ratingId', v_rating.id,
            'rating', v_rating.rating,
            'replyText', v_clean_reply,
            'actorName', v_ratee_name,
            'avatarUrl', v_ratee_avatar,
            'targetType', v_ratee_type,
            'targetId', v_ratee_id,
            'statusPill', 'Owner Replied',
            'tone', 'brand',
            'actions', jsonb_build_array('VIEW_REVIEW', 'VIEW_STORE')
          )
        );
      exception when others then null;
      end;
    end if;
  end if;

  return v_rating;
end
$function$
;

CREATE OR REPLACE FUNCTION public.request_content_check()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_url text;
  v_key text;
begin
  if not coalesce((select content_check_enabled from public.moderation_settings where id), false) then
    return new;
  end if;

  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'functions_url';
  select decrypted_secret into v_key from vault.decrypted_secrets where name = 'service_role_key';
  if v_url is null or v_url = '' or v_key is null or v_key = '' then
    return new;
  end if;

  perform net.http_post(
    url     := v_url || '/moderation',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      -- apikey only: the secret key is not a JWT (see 20260883).
      'apikey',       v_key
    ),
    body    := jsonb_build_object('action', 'check_content', 'targetType', tg_argv[0], 'targetId', new.id)
  );
  return new;
exception
  -- A failed check must never block someone from posting.
  when others then
    return new;
end
$function$
;

CREATE OR REPLACE FUNCTION public.request_location_share(p_owner text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_uid text := auth.uid()::text;
  v_status text;
  v_expires timestamptz;
  v_name text;
  v_avatar text;
  v_quiet boolean;
begin
  if v_uid is null or p_owner is null or v_uid = p_owner then return; end if;
  -- A blocked pair gets the same quiet answer as a request nobody reads.
  if public._user_blocks_exists(v_uid, p_owner) then return; end if;

  select status, expires_at into v_status, v_expires from public.location_share_grants
   where owner_user_id = p_owner and requester_user_id = v_uid for update;
  if v_status = 'PENDING' or (v_status = 'APPROVED' and (v_expires is null or v_expires > now())) then return; end if;
  v_quiet := not private.notice_allowed(v_uid, p_owner, 'LOCATION_REQUEST');

  insert into public.location_share_grants (owner_user_id, requester_user_id, status)
  values (p_owner, v_uid, 'PENDING')
  on conflict (owner_user_id, requester_user_id) do update
    set status = 'PENDING', expires_at = null, updated_at = now();

  v_name := private.person_label(v_uid);
  select avatar into v_avatar from public.users where id = v_uid;
  -- One open request per person in the inbox.
  delete from public.notifications
   where user_id = p_owner and type = 'LOCATION_REQUEST' and metadata->>'requesterUserId' = v_uid;
  insert into public.notifications (user_id, type, title, body, deep_link, entity_type, entity_id, metadata)
  values (p_owner, 'LOCATION_REQUEST', 'Location request',
    v_name || ' wants to see your exact location for 24 hours', '/settings/location', 'CUSTOMER', p_owner,
    jsonb_build_object('avatarUrl', v_avatar, 'actorName', v_name, 'requesterUserId', v_uid,
      'statusPill', 'Pending Approval', 'tone', 'warning', 'suppressPush', v_quiet,
      'actions', jsonb_build_array('APPROVE_LOCATION', 'DECLINE_LOCATION')));
end $function$
;

CREATE OR REPLACE FUNCTION public.request_payment_nudge(p_kind text, p_id text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid text := auth.uid()::text;
  v_recipient text;
  v_title text := 'Payment Requested 🔔';
  v_body text;
  v_link text;
  v_type text := 'SYSTEM';
  v_metadata jsonb;
  v_cooldown interval := interval '10 minutes';
  v_key text := p_kind || ':' || p_id;
  v_apt public.appointments%rowtype;
  v_token public.queue_tokens%rowtype;
  v_ag public.agreements%rowtype;
  v_name text;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;

  if p_kind = 'APPOINTMENT' then
    select * into v_apt from public.appointments where id = p_id;
    if not found then raise exception 'NOT_FOUND'; end if;
    if not (v_apt.target_owner_user_id = v_uid
            or (v_apt.target_type = 'BUSINESS' and public.has_business_scope(v_apt.target_id, v_uid, 'appointments'))) then
      raise exception 'NOT_ALLOWED';
    end if;
    -- Walk-ins are stored under the owner's own id; there is nobody to notify.
    if v_apt.customer_user_id is null or v_apt.customer_user_id = v_apt.target_owner_user_id then raise exception 'NO_CUSTOMER'; end if;
    if v_apt.payment_status = 'PAID' then raise exception 'ALREADY_PAID'; end if;
    v_recipient := v_apt.customer_user_id;
    v_body := coalesce(nullif(v_apt.target_name, ''), 'The shop') || ' requested payment'
      || case when v_apt.package_price is not null and v_apt.package_price > 0 then ' ₹' || v_apt.package_price else '' end
      || ' for your booking on ' || coalesce(v_apt.date_label, '') || ' at ' || coalesce(v_apt.time_label, '') || '.';
    v_link := '/appointments';

  elsif p_kind = 'QUEUE' then
    select * into v_token from public.queue_tokens where id::text = p_id;
    if not found then raise exception 'NOT_FOUND'; end if;
    if not public.has_business_scope(v_token.business_id, v_uid, 'queue') then raise exception 'NOT_ALLOWED'; end if;
    if v_token.customer_user_id is null then raise exception 'NO_CUSTOMER'; end if;
    if coalesce(v_token.payment_status, 'UNPAID') = 'PAID' then raise exception 'ALREADY_PAID'; end if;
    select name into v_name from public.businesses where id = v_token.business_id;
    v_recipient := v_token.customer_user_id;
    v_body := coalesce(nullif(v_name, ''), 'The shop') || ' requested payment'
      || case when v_token.payment_amount is not null and v_token.payment_amount > 0 then ' ₹' || v_token.payment_amount else '' end
      || ' for your visit.';
    v_link := '/queues';

  elsif p_kind = 'AGREEMENT' then
    select * into v_ag from public.agreements where id = p_id;
    if not found then raise exception 'NOT_FOUND'; end if;
    if v_uid is distinct from v_ag.responder_user_id
       and not (v_ag.responder_entity_id is not null and public.has_business_scope(v_ag.responder_entity_id, v_uid, 'leads')) then
      raise exception 'NOT_ALLOWED';
    end if;
    if v_ag.payment_status = 'PAID' then raise exception 'ALREADY_PAID'; end if;
    -- Same identity as the agreement screen: the name the offer was made under (E2E-026).
    select coalesce(nullif(p.responder_name, ''), u.name, 'The provider') into v_name
      from public.users u left join public.proposals p on p.id = v_ag.proposal_id
     where u.id = v_ag.responder_user_id;
    v_recipient := v_ag.requester_user_id;
    v_body := coalesce(v_name, 'The provider') || ' requested payment of ₹' || coalesce(v_ag.agreed_price::text, '0')
      || ' for "' || coalesce(v_ag.request_title, 'your request') || '".';
    v_link := '/agreement/' || p_id;
    v_type := 'AGREEMENT';
    v_cooldown := interval '6 hours';
    v_metadata := jsonb_build_object('amount', v_ag.agreed_price, 'amountLabel', 'Payment Due', 'statusPill', 'Pay Now',
      'tone', 'warning', 'agreementId', p_id, 'actions', jsonb_build_array('PAY', 'VIEW_AGREEMENT'));

  else
    raise exception 'INVALID_KIND';
  end if;

  if exists (select 1 from public.notifications n
              where n.user_id = v_recipient and n.metadata->>'nudgeFor' = v_key and n.created_at > now() - v_cooldown) then
    raise exception 'NUDGE_COOLDOWN';
  end if;

  insert into public.notifications (user_id, type, title, body, deep_link, metadata)
  values (v_recipient, v_type, v_title, v_body, v_link, coalesce(v_metadata, '{}'::jsonb) || jsonb_build_object('nudgeFor', v_key));

  return jsonb_build_object('ok', true);
end $function$
;

CREATE OR REPLACE FUNCTION public.require_seller_feature_on_insert()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_feature text := tg_argv[0];
  v_business_id text;
  v_provider_id text;
  v_configured boolean;
  v_features text[];
  v_row jsonb := to_jsonb(new);
begin
  v_business_id := v_row ->> 'business_id';
  v_provider_id := v_row ->> 'provider_id';
  if tg_table_name in ('appointments','custom_payments') then
    if new.target_type = 'BUSINESS' then v_business_id := new.target_id;
    elsif new.target_type = 'PROVIDER' then v_provider_id := new.target_id;
    end if;
  elsif tg_table_name = 'community_posts' then
    if new.author_type = 'business' then v_business_id := new.author_ref_id;
    elsif new.author_type = 'provider' then v_provider_id := new.author_ref_id;
    end if;
  elsif tg_table_name = 'stories' then
    if new.owner_type = 'business' then v_business_id := new.owner_id;
    elsif new.owner_type = 'provider' then v_provider_id := new.owner_id;
    end if;
  end if;

  if v_business_id is not null then
    select features_configured, enabled_features into v_configured, v_features
    from public.businesses where id = v_business_id for share;
  elsif v_provider_id is not null then
    select features_configured, enabled_features into v_configured, v_features
    from public.providers where id = v_provider_id for share;
  end if;

  if not coalesce(v_configured, false) then return new; end if;
  if tg_table_name = 'appointments' and v_business_id is not null then
    if new.fulfillment_type = 'DELIVERY' then v_feature := 'delivery';
    elsif new.package_id = 'cart' then v_feature := 'catalog';
    elsif new.package_id in ('walkin_cart', 'walkin_service') then v_feature := 'payments';
    end if;
  end if;
  if not coalesce(v_feature = any(v_features), false) then
    raise exception 'Seller feature % is turned off', v_feature;
  end if;
  return new;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.require_seller_proposal_feature()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
begin
  if tg_op = 'UPDATE' then
    if new.responder_type is not distinct from old.responder_type
      and new.responder_entity_id is not distinct from old.responder_entity_id
      and new.responder_user_id is not distinct from old.responder_user_id then
      return new;
    end if;
  end if;
  if new.responder_type in ('business','provider')
    and not public.seller_feature_enabled_for_write(new.responder_type, new.responder_entity_id, 'leads') then
    raise exception 'Turn on customer requests and quotes before submitting a seller proposal';
  end if;
  return new;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.reschedule_appointment(p_original_id text, p_scheduled_for timestamp with time zone, p_date_label text, p_time_label text, p_notes text DEFAULT NULL::text, p_photo_url text DEFAULT NULL::text, p_package_id text DEFAULT NULL::text, p_package_name text DEFAULT NULL::text, p_package_price numeric DEFAULT NULL::numeric)
 RETURNS appointments
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_prior_reschedule text := current_setting('stryt.reschedule_source', true);
  v_uid text := auth.uid()::text;
  v_original public.appointments%rowtype;
  v_new public.appointments%rowtype;
  v_changed integer;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;
  if p_scheduled_for is null or p_scheduled_for <= now() then raise exception 'INVALID_APPOINTMENT_TIME'; end if;

  select * into v_original from public.appointments
  where id = p_original_id for update;
  if not found then raise exception 'APPOINTMENT_NOT_FOUND'; end if;

  if v_original.customer_user_id is distinct from v_uid or v_original.is_walk_in then
    raise exception 'NOT_YOUR_BOOKING';
  end if;
  if v_original.status not in ('PENDING', 'ACCEPTED') then
    raise exception 'INVALID_TRANSITION';
  end if;
  if v_original.is_asap then raise exception 'ASAP_CANNOT_RESCHEDULE'; end if;
  if exists (select 1 from public.appointment_deliveries d
              where d.appointment_id = p_original_id
                and (d.status in ('EN_ROUTE', 'ARRIVED') or (d.status = 'ASSIGNED' and d.picked_up_at is not null))) then
    raise exception 'DELIVERY_IN_PROGRESS';
  end if;

  perform set_config('stryt.reschedule_source', p_original_id, true);
  update public.appointments
  set status = 'CANCELLED', cancelled_by = 'CUSTOMER',
      response_note = coalesce(response_note, 'Rescheduled')
  where id = p_original_id and status = v_original.status;
  get diagnostics v_changed = row_count;
  perform set_config('stryt.reschedule_source', coalesce(v_prior_reschedule, ''), true);
  if v_changed <> 1 then raise exception 'INVALID_TRANSITION'; end if;

  insert into public.appointments (
    target_type, target_id, target_owner_user_id, target_name, target_avatar,
    customer_user_id, customer_name, customer_avatar,
    scheduled_for, date_label, time_label, notes, photo_url,
    package_id, package_name, package_price,
    fulfillment_type, delivery_address_line, delivery_lat, delivery_lng,
    requested_delivery_window, party_size, rescheduled_from, target_package_key,
    payment_status, payment_method, payment_amount, payment_reference,
    delivery_fee, is_out_of_range
  ) values (
    v_original.target_type, v_original.target_id, v_original.target_owner_user_id,
    v_original.target_name, v_original.target_avatar,
    v_uid, v_original.customer_name, v_original.customer_avatar,
    p_scheduled_for, p_date_label, p_time_label,
    v_original.notes, v_original.photo_url,
    v_original.package_id, v_original.package_name, v_original.package_price,
    v_original.fulfillment_type, v_original.delivery_address_line,
    v_original.delivery_lat, v_original.delivery_lng,
    v_original.requested_delivery_window,
    coalesce(v_original.party_size, 1),
    p_original_id,
    v_original.target_package_key,
    v_original.payment_status,
    v_original.payment_method,
    v_original.payment_amount,
    v_original.payment_reference,
    v_original.delivery_fee,
    coalesce(v_original.is_out_of_range, false)
  ) returning * into v_new;

  insert into public.appointment_items (appointment_id, catalog_item_id, item_name, unit_price, quantity)
  select v_new.id, catalog_item_id, item_name, unit_price, quantity
  from public.appointment_items
  where appointment_id = p_original_id;

  perform public.reserve_catalog_items(
    (select jsonb_agg(jsonb_build_object('catalog_item_id', i.catalog_item_id, 'quantity', i.quantity))
       from public.appointment_items i where i.appointment_id = v_new.id)
  );

  update public.appointment_payment_quotes set appointment_id = v_new.id
    where appointment_id = p_original_id;

  return v_new;
end
$function$
;

CREATE OR REPLACE FUNCTION public.reserve_catalog_item(p_item_id text)
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  update public.catalog_items
     set quantity = greatest(coalesce(quantity, 0) - 1, 0),
         stock_status = case when coalesce(quantity, 0) - 1 <= 0 then 'OUT_OF_STOCK' else stock_status end
   where id::text = p_item_id
     and inventory_type = 'FINITE'
     and coalesce(quantity, 0) > 0;
$function$
;

CREATE OR REPLACE FUNCTION public.reserve_catalog_items(p_items jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_item record;
  v_row public.catalog_items%rowtype;
begin
  if p_items is null then return; end if;

  for v_item in
    select * from jsonb_to_recordset(p_items) as x(catalog_item_id text, quantity int)
  loop
    if v_item.catalog_item_id is null or coalesce(v_item.quantity, 0) <= 0 then
      continue;
    end if;

    select * into v_row from public.catalog_items
      where id::text = v_item.catalog_item_id
      for update;

    if not found or v_row.inventory_type is distinct from 'FINITE' then
      continue;
    end if;

    if coalesce(v_row.quantity, 0) < v_item.quantity then
      raise exception 'INSUFFICIENT_STOCK: %', v_row.name;
    end if;

    update public.catalog_items
       set quantity = v_row.quantity - v_item.quantity,
           stock_status = case when v_row.quantity - v_item.quantity <= 0 then 'OUT_OF_STOCK' else stock_status end
     where id = v_row.id;
  end loop;
end
$function$
;

CREATE OR REPLACE FUNCTION public.reset_boost_reminder()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
begin
  if new.boosted_until is distinct from old.boosted_until and new.boosted_until is not null then
    new.boost_reminder_sent := false;
  end if;
  return new;
end $function$
;

CREATE OR REPLACE FUNCTION public.reset_entity_password_via_recovery(p_kind text, p_answer text, p_new_password text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare
  v_uid text := auth.uid()::text;
  v_recovery_hash text;
begin
  if v_uid is null then raise exception 'Not authenticated'; end if;
  if p_kind not in ('business', 'provider') then raise exception 'Invalid kind'; end if;
  if length(coalesce(p_new_password, '')) < 6 then
    raise exception 'Password must be at least 6 characters';
  end if;

  select case p_kind
           when 'business' then business_recovery_answer_hash
           else provider_recovery_answer_hash
         end
    into v_recovery_hash
    from public.users
   where id = v_uid;

  if v_recovery_hash is null then
    raise exception 'No recovery question is set';
  end if;

  if not public._verify_entity_recovery_answer(p_kind, v_uid, p_answer) then
    raise exception 'Recovery answer is incorrect';
  end if;

  if p_kind = 'business' then
    update public.users
       set business_password_hash = crypt(p_new_password, gen_salt('bf'))
     where id = v_uid;
  else
    update public.users
       set provider_password_hash = crypt(p_new_password, gen_salt('bf'))
     where id = v_uid;
  end if;

  delete from public.entity_password_attempts where owner_user_id = v_uid and kind = p_kind;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.resolve_admin_email(p_login_id text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_key text := lower(trim(coalesce(p_login_id, '')));
  v_attempt public.admin_login_resolve_attempts%rowtype;
  v_email text;
  v_next_fail_count integer;
  v_max_attempts constant integer := 5;
  v_window constant interval := interval '15 minutes';
begin
  if v_key = '' then return null; end if;
  select * into v_attempt from public.admin_login_resolve_attempts where login_id = v_key for update;
  if v_attempt.locked_until is not null and v_attempt.locked_until > now() then return null; end if;
  select au.email into v_email from public.users u join auth.users au on au.id::text = u.id where u.admin_login_id = v_key and u.roles @> array['admin'] limit 1;
  if v_email is not null then
    delete from public.admin_login_resolve_attempts where login_id = v_key;
    return v_email;
  end if;
  v_next_fail_count := case when v_attempt.login_id is null or v_attempt.last_attempt_at <= now() - v_window or v_attempt.locked_until is not null then 1 else v_attempt.fail_count + 1 end;
  insert into public.admin_login_resolve_attempts (login_id, fail_count, last_attempt_at, locked_until)
  values (v_key, v_next_fail_count, now(), case when v_next_fail_count >= v_max_attempts then now() + v_window else null end)
  on conflict (login_id) do update set fail_count = excluded.fail_count, last_attempt_at = excluded.last_attempt_at, locked_until = excluded.locked_until;
  return null;
end
$function$
;

CREATE OR REPLACE FUNCTION public.resolve_slot_capacity(p_target_type text, p_target_id text, p_package_id text)
 RETURNS integer
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  select case
    when p_target_type <> 'BUSINESS' then 1
    else greatest(1, coalesce(
      (select ci.slot_capacity from public.catalog_items ci
         where ci.id = p_package_id and ci.business_id = p_target_id),
      (select b.default_slot_capacity from public.businesses b where b.id = p_target_id),
      1))
  end;
$function$
;

CREATE OR REPLACE FUNCTION public.respond_location_share(p_requester text, p_approve boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid text := auth.uid()::text;
  v_owner_name text;
  v_owner_avatar text;
begin
  if v_uid is null or p_approve is null or public._user_blocks_exists(v_uid, p_requester) then return; end if;

  update public.location_share_grants
    set status = case when p_approve then 'APPROVED' else 'DENIED' end,
        expires_at = case when p_approve then now() + interval '24 hours' else null end,
        updated_at = now()
  where owner_user_id = v_uid and requester_user_id = p_requester
    and (status is distinct from case when p_approve then 'APPROVED' else 'DENIED' end
         or (p_approve and expires_at <= now()));
  -- Nothing was waiting for this answer, so there is nobody to tell. Without this, anyone could send anyone an
  -- "approved your location request" notice.
  if not found then return; end if;

  select avatar into v_owner_avatar from public.users where id = v_uid;
  v_owner_name := private.person_label(v_uid);

  if p_approve then
    begin
      insert into public.notifications (user_id, type, title, body, deep_link, metadata)
      values (
        p_requester,
        'LOCATION_APPROVED',
        'Location shared',
        coalesce(v_owner_name, 'They') || ' approved your location request for 24 hours.',
        '/u/' || v_uid,
        jsonb_build_object(
          'avatarUrl', v_owner_avatar,
          'actorName', v_owner_name,
          'ownerUserId', v_uid,
          'statusPill', 'Approved (24h)',
          'tone', 'success',
          'actions', jsonb_build_array('VIEW_ON_MAP')
        )
      );
    exception when others then null;
    end;
  else
    begin
      insert into public.notifications (user_id, type, title, body, deep_link, metadata)
      values (
        p_requester,
        'LOCATION_DENIED',
        'Location request declined',
        coalesce(v_owner_name, 'They') || ' didn''t approve your location request',
        '/u/' || v_uid,
        jsonb_build_object(
          'avatarUrl', v_owner_avatar,
          'actorName', v_owner_name,
          'ownerUserId', v_uid,
          'statusPill', 'Declined',
          'tone', 'neutral',
          'actions', jsonb_build_array()
        )
      );
    exception when others then null;
    end;
  end if;
end $function$
;

CREATE OR REPLACE FUNCTION public.respond_to_follow_request(p_requester_user_id text, p_accept boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_uid text := auth.uid()::text;
  v_requested boolean;
begin
  if v_uid is null or p_requester_user_id is null or v_uid = p_requester_user_id or p_accept is null then
    raise exception 'This follow request is unavailable.' using errcode = '42501';
  end if;
  perform private.lock_follow_pair(v_uid, p_requester_user_id);
  -- Lock users before touching the request. Finalized deletion takes the
  -- user lock first, then clears its requests and accepted relationships.
  if p_accept and not private.lock_active_personal_follow_parties(v_uid, p_requester_user_id) then
    raise exception 'This follow request is unavailable.' using errcode = '42501';
  end if;
  delete from public.follow_requests where requester_user_id = p_requester_user_id and target_user_id = v_uid;
  v_requested := found;
  perform private.remove_follow_request_notice(p_requester_user_id, v_uid);
  if not v_requested or not p_accept then return; end if;
  perform private.assert_not_blocked(v_uid, p_requester_user_id);
  insert into public.follows (follower_user_id, target_type, target_id)
  select p_requester_user_id, 'USER', v_uid
  where not exists (
    select 1 from public.follows f where f.follower_user_id = p_requester_user_id
      and f.target_id = v_uid and f.target_type in ('USER', 'user')
  ) on conflict do nothing;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.review_listing_category_change(p_request_id uuid, p_approve boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_request public.listing_category_change_requests%rowtype;
  v_category public.categories%rowtype;
  v_uid text := (select auth.uid())::text;
  v_status text := case when p_approve then 'APPROVED' else 'REJECTED' end;
begin
  if v_uid is null or public.is_admin() is distinct from true then
    raise exception 'Only an administrator can review a category change' using errcode = '42501';
  end if;
  if p_approve is null then raise exception 'Choose whether to approve the request'; end if;

  select * into v_request from public.listing_category_change_requests where id = p_request_id and status = 'PENDING';
  if not found then raise exception 'This category request has already changed. Reload the queue'; end if;
  -- Use the listing -> request lock order shared with owner profile updates.
  if v_request.business_id is not null then
    perform 1 from public.businesses where id = v_request.business_id and deleted_at is null for update;
  else
    perform 1 from public.providers where id = v_request.provider_id and deleted_at is null for update;
  end if;
  if not found then raise exception 'This listing is unavailable'; end if;
  select * into v_request from public.listing_category_change_requests where id = p_request_id and status = 'PENDING' for update;
  if not found then raise exception 'This category request has already changed. Reload the queue'; end if;

  if p_approve then
    select c.* into v_category from public.categories c
      where c.id = v_request.requested_category_id and c.status = 'ACTIVE' and
        (c.kind = 'BOTH' or (v_request.business_id is not null and c.kind = 'BUSINESS')
          or (v_request.provider_id is not null and c.kind = 'SERVICE'))
      for share;
    if not found then raise exception 'The requested category is no longer available'; end if;
    if v_request.business_id is not null then
      update public.businesses set category_id = v_category.id, category_name = v_category.name,
        sub_category = '', package_mismatch_dismissed_category = null where id = v_request.business_id;
    else
      update public.providers set category_id = v_category.id, category_name = v_category.name,
        sub_category = '' where id = v_request.provider_id;
    end if;
  end if;

  update public.listing_category_change_requests
    set status = v_status, reviewed_at = now()
    where id = p_request_id;
  insert into public.admin_actions(admin_user_id, action, target_type, target_id, details)
    values (v_uid, 'UPDATE', 'listing_category_change_requests', p_request_id::text, jsonb_strip_nulls(jsonb_build_object(
      'business_id', v_request.business_id, 'provider_id', v_request.provider_id,
      'requested_category_id', v_request.requested_category_id,
      'changes', jsonb_build_object('status', jsonb_build_object('from', 'PENDING', 'to', v_status))
    )));
end;
$function$
;

CREATE OR REPLACE FUNCTION public.revoke_business_session(p_session_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid text := auth.uid()::text;
  v_session public.business_access_sessions%rowtype;
  v_biz_name text;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;

  select * into v_session
  from public.business_access_sessions
  where id = p_session_id
  for update;

  if not found then raise exception 'SESSION_NOT_FOUND'; end if;
  if v_session.grantee_user_id is distinct from v_uid
     and not exists (
       select 1 from public.businesses b
       where b.id = v_session.business_id and b.owner_user_id = v_uid
     ) then
    raise exception 'NOT_ALLOWED';
  end if;

  update public.business_access_sessions
  set status = 'REVOKED', decided_at = now(),
      expires_at = case when status = 'ACTIVE' then now() else expires_at end
  where id = p_session_id and status in ('PENDING', 'ACTIVE');

  -- Only when the OWNER revoked someone ELSE's access — a grantee revoking
  -- their own (leaving the team) doesn't need to be told they did the thing
  -- they just did.
  if v_uid is distinct from v_session.grantee_user_id then
    select name into v_biz_name from public.businesses where id = v_session.business_id;
    begin
      insert into public.notifications (user_id, type, title, body, deep_link)
      values (v_session.grantee_user_id, 'BUSINESS_ACCESS', 'Access removed',
              'Your access to ' || coalesce(v_biz_name, 'a business') || ' was removed.',
              '/account/business-access');
    exception when others then null; end;
  end if;
end $function$
;

CREATE OR REPLACE FUNCTION public.revoke_live_share_recipient(p_recipient_user_id text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid   text := auth.uid()::text;
  v_share text;
  v_message_id text;
  v_left integer;
begin
  if v_uid is null then return; end if;

  select id into v_share from public.live_shares
    where sharer_user_id = v_uid and status = 'ACTIVE';
  if v_share is null then return; end if;

  select message_id into v_message_id from public.live_share_recipients
    where share_id = v_share and recipient_user_id = p_recipient_user_id;
  if v_message_id is null then return; end if;

  delete from public.live_share_recipients
    where share_id = v_share and recipient_user_id = p_recipient_user_id;

  update public.messages
    set meta = coalesce(meta, '{}'::jsonb) || jsonb_build_object('status', 'ENDED')
    where id = v_message_id;

  -- Nobody left to share with: end the share so the device stops broadcasting (LOC-5).
  select count(*) into v_left from public.live_share_recipients where share_id = v_share;
  if v_left = 0 then
    update public.live_shares
       set status = 'ENDED',
           ended_at = now()
     where id = v_share and status = 'ACTIVE';
  end if;
end $function$
;

CREATE OR REPLACE FUNCTION public.revoke_location_share(p_requester text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid text := auth.uid()::text;
  v_owner_name text;
  v_owner_avatar text;
  v_previous text;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;

  select status into v_previous from public.location_share_grants
   where owner_user_id = v_uid and requester_user_id = p_requester for update;
  if v_previous is null or v_previous not in ('APPROVED', 'PENDING') then return; end if;
  update public.location_share_grants
    set status = 'REVOKED', updated_at = now()
  where owner_user_id = v_uid and requester_user_id = p_requester;
  -- Only someone who could see the location is told that it ended.
  if v_previous <> 'APPROVED' or public._user_blocks_exists(v_uid, p_requester) then return; end if;

  select avatar into v_owner_avatar from public.users where id = v_uid;
  v_owner_name := private.person_label(v_uid);
  begin
    insert into public.notifications (user_id, type, title, body, deep_link, metadata)
    values (
      p_requester,
      'LOCATION_REVOKED',
      'Location access ended',
      coalesce(v_owner_name, 'Someone') || ' stopped sharing their exact location with you',
      '/u/' || v_uid,
      jsonb_build_object(
        'avatarUrl', v_owner_avatar,
        'actorName', v_owner_name,
        'ownerUserId', v_uid,
        'statusPill', 'Access Ended',
        'tone', 'neutral',
        'actions', jsonb_build_array()
      )
    );
  exception when others then null;
  end;
end $function$
;

CREATE OR REPLACE FUNCTION public.revoke_my_shared_login_sessions()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_count integer;
begin
  if auth.uid() is null then raise exception 'UNAUTHENTICATED'; end if;
  update public.business_access_sessions
  set status = 'REVOKED', decided_at = now()
  where grantee_user_id = (select auth.uid())::text and source = 'SHARED_LOGIN'
    and status in ('ACTIVE', 'PENDING')
    and terminal_auth_session_id::text = (select auth.jwt() ->> 'session_id');
  get diagnostics v_count = row_count;
  return v_count;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.rls_auto_enable()
 RETURNS event_trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
DECLARE
  cmd record;
BEGIN
  FOR cmd IN
    SELECT *
    FROM pg_event_trigger_ddl_commands()
    WHERE command_tag IN ('CREATE TABLE', 'CREATE TABLE AS', 'SELECT INTO')
      AND object_type IN ('table','partitioned table')
  LOOP
     IF cmd.schema_name IS NOT NULL AND cmd.schema_name IN ('public') AND cmd.schema_name NOT IN ('pg_catalog','information_schema') AND cmd.schema_name NOT LIKE 'pg_toast%' AND cmd.schema_name NOT LIKE 'pg_temp%' THEN
      BEGIN
        EXECUTE format('alter table if exists %s enable row level security', cmd.object_identity);
        RAISE LOG 'rls_auto_enable: enabled RLS on %', cmd.object_identity;
      EXCEPTION
        WHEN OTHERS THEN
          RAISE LOG 'rls_auto_enable: failed to enable RLS on %', cmd.object_identity;
      END;
     ELSE
        RAISE LOG 'rls_auto_enable: skip % (either system schema or not in enforced list: %.)', cmd.object_identity, cmd.schema_name;
     END IF;
  END LOOP;
END;
$function$
;

CREATE OR REPLACE FUNCTION public.search_businesses_nearby(in_q text, in_lng double precision DEFAULT NULL::double precision, in_lat double precision DEFAULT NULL::double precision, in_radius_km double precision DEFAULT 25, in_limit integer DEFAULT 20, in_offset integer DEFAULT 0)
 RETURNS SETOF businesses
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public'
AS $function$
declare
  v_effective_radius double precision;
  v_effective_limit  integer;
  v_is_anon          boolean := (auth.role() = 'anon' or auth.uid() is null);
  v_raw_q            text := nullif(regexp_replace(trim(coalesce(in_q, '')), '\s+', ' ', 'g'), '');
  v_esc_q            text;
  v_alnum_q          text;
begin
  if v_is_anon and (in_lat is null or in_lng is null) then
    return;
  end if;
  if in_lat is not null and (in_lat < -90 or in_lat > 90) then
    raise exception 'INVALID_COORDINATES';
  end if;
  if in_lng is not null and (in_lng < -180 or in_lng > 180) then
    raise exception 'INVALID_COORDINATES';
  end if;

  if v_raw_q is not null then
    v_esc_q := replace(replace(replace(v_raw_q, '\', '\\'), '%', '\%'), '_', '\_');
    v_alnum_q := nullif(regexp_replace(trim(regexp_replace(v_raw_q, '[^[:alnum:]]+', ' ', 'g')), '\s+', ' ', 'g'), '');
    if v_alnum_q is not null then
      v_alnum_q := replace(replace(replace(v_alnum_q, '\', '\\'), '%', '\%'), '_', '\_');
    end if;
  end if;

  if v_is_anon then
    v_effective_radius := least(greatest(coalesce(in_radius_km, 1.0), 0.05), 1.0);
    v_effective_limit  := least(greatest(coalesce(in_limit, 20), 1), 25);
  else
    v_effective_radius := least(greatest(coalesce(in_radius_km, 50.0), 0.05), 20000.0);
    v_effective_limit  := least(greatest(coalesce(in_limit, 20), 1), 100);
  end if;

  return query
  with viewer as (
    select case
      when in_lat is null or in_lng is null then null
      else ST_SetSRID(ST_MakePoint(in_lng, in_lat), 4326)::geography
    end as pt
  )
  select b.*
  from public.businesses b
  cross join viewer v
  where b.status = 'ACTIVE'
    and b.owner_enabled = true
    and b.deleted_at is null
    and (
      v.pt is null
      or (b.geom is null and not v_is_anon and char_length(v_raw_q) >= 2)
      or (b.geom is not null and (
        (
          ST_DWithin(b.geom, v.pt, (v_effective_radius * 1000.0) + 5.0)
          and ST_Distance(b.geom, v.pt, false) <= (v_effective_radius * 1000.0) + 0.01
        )
        or (not v_is_anon and char_length(v_raw_q) >= 2
            and ST_DWithin(b.geom, v.pt, (case when coalesce(b.broadcast_radius, 0) >= 20000 then 20050.0 else greatest(coalesce(b.broadcast_radius, 0), 0) end) * 1000.0))
      ))
    )
    and (
      v_esc_q is null
      or b.name ilike '%' || v_esc_q || '%' escape '\'
      or (v_alnum_q is not null and regexp_replace(trim(regexp_replace(b.name, '[^[:alnum:]]+', ' ', 'g')), '\s+', ' ', 'g') ilike '%' || v_alnum_q || '%' escape '\')
      or b.category_name ilike '%' || v_esc_q || '%' escape '\'
      or coalesce(b.sub_category, '') ilike '%' || v_esc_q || '%' escape '\'
      or exists (
        select 1 from public.catalog_items ci
        where ci.business_id = b.id
          and (ci.name ilike '%' || v_esc_q || '%' escape '\' or coalesce(ci.description, '') ilike '%' || v_esc_q || '%' escape '\')
      )
    )
  order by
    case
      when v.pt is null then 0
      when b.geom is null then 2
      when ST_Distance(b.geom, v.pt, false) <= (v_effective_radius * 1000.0) + 0.01 then 0
      else 1
    end asc,
    case when v.pt is not null and b.geom is not null then ST_Distance(b.geom, v.pt, false) end asc nulls last,
    case
      when v_esc_q is null then 0
      when lower(b.name) = lower(v_raw_q) then 0
      when b.name ilike v_esc_q || '%' escape '\' then 1
      when b.name ilike '%' || v_esc_q || '%' escape '\' then 2
      when v_alnum_q is not null and regexp_replace(trim(regexp_replace(b.name, '[^[:alnum:]]+', ' ', 'g')), '\s+', ' ', 'g') ilike '%' || v_alnum_q || '%' escape '\' then 2
      else 3
    end asc,
    b.rating_avg desc nulls last,
    b.id asc
  limit v_effective_limit
  offset greatest(coalesce(in_offset, 0), 0);
end;
$function$
;

CREATE OR REPLACE FUNCTION public.search_providers_nearby(in_q text, in_lng double precision DEFAULT NULL::double precision, in_lat double precision DEFAULT NULL::double precision, in_radius_km double precision DEFAULT 25, in_limit integer DEFAULT 20, in_offset integer DEFAULT 0)
 RETURNS SETOF providers
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public'
AS $function$
declare
  v_effective_radius double precision;
  v_effective_limit  integer;
  v_is_anon          boolean := (auth.role() = 'anon' or auth.uid() is null);
  v_raw_q            text := nullif(regexp_replace(trim(coalesce(in_q, '')), '\s+', ' ', 'g'), '');
  v_esc_q            text;
  v_alnum_q          text;
begin
  if v_is_anon and (in_lat is null or in_lng is null) then
    return;
  end if;
  if in_lat is not null and (in_lat < -90 or in_lat > 90) then
    raise exception 'INVALID_COORDINATES';
  end if;
  if in_lng is not null and (in_lng < -180 or in_lng > 180) then
    raise exception 'INVALID_COORDINATES';
  end if;

  if v_raw_q is not null then
    v_esc_q := replace(replace(replace(v_raw_q, '\', '\\'), '%', '\%'), '_', '\_');
    v_alnum_q := nullif(regexp_replace(trim(regexp_replace(v_raw_q, '[^[:alnum:]]+', ' ', 'g')), '\s+', ' ', 'g'), '');
    if v_alnum_q is not null then
      v_alnum_q := replace(replace(replace(v_alnum_q, '\', '\\'), '%', '\%'), '_', '\_');
    end if;
  end if;

  if v_is_anon then
    v_effective_radius := least(greatest(coalesce(in_radius_km, 1.0), 0.05), 1.0);
    v_effective_limit  := least(greatest(coalesce(in_limit, 20), 1), 25);
  else
    v_effective_radius := least(greatest(coalesce(in_radius_km, 50.0), 0.05), 20000.0);
    v_effective_limit  := least(greatest(coalesce(in_limit, 20), 1), 100);
  end if;

  return query
  with viewer as (
    select case
      when in_lat is null or in_lng is null then null
      else ST_SetSRID(ST_MakePoint(in_lng, in_lat), 4326)::geography
    end as pt
  )
  select p.*
  from public.providers p
  cross join viewer v
  where p.status = 'ACTIVE'
    and p.owner_enabled = true
    and p.deleted_at is null
    and (
      v.pt is null
      or (p.geom is null and not v_is_anon and char_length(v_raw_q) >= 2)
      or (p.geom is not null and (
        (
          ST_DWithin(p.geom, v.pt, (v_effective_radius * 1000.0) + 5.0)
          and ST_Distance(p.geom, v.pt, false) <= (v_effective_radius * 1000.0) + 0.01
        )
        or (not v_is_anon and char_length(v_raw_q) >= 2
            and ST_DWithin(p.geom, v.pt, (case when coalesce(p.service_radius_km, 0) >= 20000 then 20050.0 else greatest(coalesce(p.service_radius_km, 0), 0) end) * 1000.0))
      ))
    )
    and (
      v_esc_q is null
      or p.display_name ilike '%' || v_esc_q || '%' escape '\'
      or (v_alnum_q is not null and regexp_replace(trim(regexp_replace(p.display_name, '[^[:alnum:]]+', ' ', 'g')), '\s+', ' ', 'g') ilike '%' || v_alnum_q || '%' escape '\')
      or p.category_name ilike '%' || v_esc_q || '%' escape '\'
      or coalesce(p.sub_category, '') ilike '%' || v_esc_q || '%' escape '\'
      or exists (
        select 1 from public.catalog_items ci
        where ci.provider_id = p.id
          and (ci.name ilike '%' || v_esc_q || '%' escape '\' or coalesce(ci.description, '') ilike '%' || v_esc_q || '%' escape '\')
      )
    )
  order by
    case
      when v.pt is null then 0
      when p.geom is null then 2
      when ST_Distance(p.geom, v.pt, false) <= (v_effective_radius * 1000.0) + 0.01 then 0
      else 1
    end asc,
    case when v.pt is not null and p.geom is not null then ST_Distance(p.geom, v.pt, false) end asc nulls last,
    case
      when v_esc_q is null then 0
      when lower(p.display_name) = lower(v_raw_q) then 0
      when p.display_name ilike v_esc_q || '%' escape '\' then 1
      when p.display_name ilike '%' || v_esc_q || '%' escape '\' then 2
      when v_alnum_q is not null and regexp_replace(trim(regexp_replace(p.display_name, '[^[:alnum:]]+', ' ', 'g')), '\s+', ' ', 'g') ilike '%' || v_alnum_q || '%' escape '\' then 2
      else 3
    end asc,
    p.rating_avg desc nulls last,
    p.id asc
  limit v_effective_limit
  offset greatest(coalesce(in_offset, 0), 0);
end;
$function$
;

CREATE OR REPLACE FUNCTION public.seller_content_visible(p_kind text, p_id text, p_feature text)
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
  select case p_kind
    when 'business' then exists (
      select 1 from public.businesses b where b.id = p_id and
        (not b.features_configured or p_feature = any(b.enabled_features) or b.owner_user_id = (select auth.uid())::text)
    )
    when 'provider' then exists (
      select 1 from public.providers p where p.id = p_id and
        (not p.features_configured or p_feature = any(p.enabled_features) or p.user_id = (select auth.uid())::text)
    )
    else true
  end;
$function$
;

CREATE OR REPLACE FUNCTION public.seller_feature_enabled_for_write(p_kind text, p_id text, p_feature text)
 RETURNS boolean
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_configured boolean;
  v_features text[];
begin
  if p_kind = 'business' then
    select b.features_configured, b.enabled_features into v_configured, v_features
    from public.businesses b where b.id = p_id for share;
  elsif p_kind = 'provider' then
    select p.features_configured, p.enabled_features into v_configured, v_features
    from public.providers p where p.id = p_id for share;
  end if;
  return not coalesce(v_configured, false) or coalesce(p_feature = any(v_features), false);
end;
$function$
;

CREATE OR REPLACE FUNCTION public.seller_plan_access(p_kind text, p_id text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
begin
 if auth.uid() is null or (stryt_plans.listing(p_kind,p_id)->>'owner') is distinct from auth.uid()::text
 or exists(select 1 from public.account_suspensions where user_id=auth.uid()::text) then raise exception 'Owner required'; end if;
 return stryt_plans.access_for(p_kind,p_id);
end $function$
;

CREATE OR REPLACE FUNCTION public.seller_plan_admin(p_action text, p_data jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
 actor_id uuid:=auth.uid(); curr uuid; rev uuid; k text:=p_data->>'kind'; ref text:=p_data->>'id';
 detail jsonb; days integer;
begin
 if actor_id is null or not exists(select 1 from public.users where id=actor_id::text and ('admin'=any(roles) or 'super_admin'=any(roles)))
    or exists(select 1 from public.account_suspensions where user_id=actor_id::text) then raise exception 'Administrator required'; end if;
 if not exists(select from stryt_plans.publishers where user_id=actor_id::text) then raise exception 'Plan administrator required'; end if;
 if p_action is distinct from 'read' then
   if not exists(select 1 from jsonb_array_elements(coalesce(auth.jwt()->'amr','[]')) a
     where a->>'method' in ('password','totp') and to_timestamp((a->>'timestamp')::double precision) between now()-interval '15 minutes' and now()+interval '30 seconds')
     then raise exception 'Sign in again within 15 minutes of making changes'; end if;
   select current_id into curr from stryt_plans.control for update;
   detail:=jsonb_build_object('kind',k,'listing',ref);
   if p_action='draft' then
    if (p_data->>'base')::uuid is distinct from curr then raise exception 'Refresh before saving'; end if;
    perform stryt_plans.validate_book(p_data->'groups');
    if exists(select 1 from jsonb_each(p_data->'groups') g cross join lateral jsonb_array_elements(g.value) item
      where (item?'assignments' and jsonb_typeof(item->'assignments')<>'boolean')
       or (item?'reminders' and jsonb_typeof(item->'reminders')<>'boolean')
       or (item->>'assignments'='true' and (g.key not like 'business:%' or not (item->'features' ?& array['team','bookings'])))
       or (item->>'reminders'='true' and (g.key not like 'provider:%' or not (item->'features' ? 'leads'))))
    then raise exception 'Invalid workflow permissions'; end if;
    insert into stryt_plans.versions(author,groups,base) values(actor_id,p_data->'groups',curr) returning id into rev;
    detail:=jsonb_build_object('version',rev);
   elsif p_action='publish' then
    rev:=ref::uuid;
    update stryt_plans.versions set published=now(),approved_by=actor_id
     where id=rev and published is null and base is not distinct from curr;
    if not found then raise exception 'Refresh and review a current draft before publishing'; end if;
    update stryt_plans.control set current_id=rev;
    detail:=jsonb_build_object('version',rev,'previous',curr);
   elsif p_action='promotion' and jsonb_typeof(p_data->'enabled')='boolean' then
    days:=(p_data->>'days')::int;
    if days is null or days not between 1 and 3650 then raise exception 'Invalid duration'; end if;
    update stryt_plans.control set promotion=(p_data->>'enabled')::boolean,duration_days=days;
    detail:=jsonb_build_object('enabled',p_data->'enabled','days',days);
   elsif p_action='extend' then
    days:=(p_data->>'days')::int;
    if days is null or days not between 1 and 365 then raise exception 'Extend by 1 to 365 days'; end if;
    update stryt_plans.claims set ends=ends+make_interval(days=>days)
      where kind=k and listing=ref and ends>now() and ends=(p_data->>'previous')::timestamptz;
    if not found then raise exception 'No matching active year. Refresh and check expiry.'; end if;
    detail:=detail||jsonb_build_object('days',days);
   else raise exception 'Invalid operation'; end if;
   insert into stryt_plans.audit(actor,action,detail) values(actor_id,p_action,detail);
 end if;
 return jsonb_build_object(
 'promotion',(select promotion from stryt_plans.control),'days',(select duration_days from stryt_plans.control),
 'current',(select current_id from stryt_plans.control),
 'versions',coalesce((select jsonb_agg(to_jsonb(v) order by created desc) from
 (select * from stryt_plans.versions order by (id=(select current_id from stryt_plans.control)) desc nulls last,created desc limit 20) v),'[]'),
 'members',coalesce((select jsonb_agg(jsonb_build_object(
   'kind',m.kind,'trade',stryt_plans.trade_for(m.kind,m.id),'id',m.id,'start',m.joined,'claimed',a.info->'started','interested',m.interested,
   'mode',coalesce(a.info->>'mode','preview'),'active',case when a.info->>'mode'<>'preview' then a.info->>'tier' end,'expiry',a.info->'expires',
   'completed',stats.jobs,'week3',coalesce(stats.w3,false),'week4',coalesce(stats.w4,false),
   'firstWeek',coalesce(stats.enquiries,false) or exists(select 1 from public.leads l where
     (case when m.kind='business' then l.business_id else l.provider_id end)=m.id and
     l.created_at>=m.joined and l.created_at<m.joined+interval '7 days'
     and not exists(select 1 from public.users u where u.id=l.from_user_id and (u.phone like '%919876543210' or 'admin'=any(u.roles) or 'super_admin'=any(u.roles)))),
   'paid',payments.paid,'revenue',payments.revenue
 )) from stryt_plans.members m
 cross join lateral (select stryt_plans.access_for(m.kind,m.id) info) a
 cross join lateral (
  select count(distinct (props->>'deal_type',props->>'deal_id')) filter(where name='deal_completed' and props->>'deal_id' is not null) jobs,
    bool_or(name='deal_completed' and created_at>=m.joined+interval '14 days' and created_at<m.joined+interval '21 days') w3,
    bool_or(name='deal_completed' and created_at>=m.joined+interval '21 days') w4,
    bool_or(name in ('booking_created','deal_completed') and created_at<m.joined+interval '7 days') enquiries
  from public.events e where lower(e.seller_type)=m.kind and e.seller_id=m.id and e.source='db'
    and e.created_at>=m.joined and e.created_at<m.joined+interval '28 days'
    and not exists(select 1 from public.users u where u.id in (e.user_id::text,e.props->>'customer_id')
     and (u.phone like '%919876543210' or 'admin'=any(u.roles) or 'super_admin'=any(u.roles)))
 ) stats
 cross join lateral (select count(*) filter(where refunded<amount) paid,coalesce(sum(amount-refunded),0) revenue
   from stryt_plans.orders where kind=m.kind and listing=m.id and captured is not null) payments
 where m.owner_id=stryt_plans.listing(m.kind,m.id)->>'owner' and not exists(select from public.users u where u.id=m.owner_id and (u.phone like '%919876543210' or 'admin'=any(u.roles) or 'super_admin'=any(u.roles)))),'[]'));
end $function$
;

CREATE OR REPLACE FUNCTION public.seller_plan_tools(p_kind text, p_id text)
 RETURNS text[]
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare info jsonb;
begin
 if p_kind not in ('business','provider') or not exists(select from stryt_plans.members where kind=p_kind and id=p_id)
 then return null; end if;
 info:=stryt_plans.access_for(p_kind,p_id);
 if info->>'mode'='enforce' then
   return array(select jsonb_array_elements_text(info->'allowed'));
 end if;
 return null;
end $function$
;

CREATE OR REPLACE FUNCTION public.seller_select_plan(p_kind text, p_id text, p_tier text, p_version uuid, p_days integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
 uid text:=auth.uid()::text; info jsonb; ctl stryt_plans.control; current_owner text;
begin
 if uid is null or p_kind is null or p_kind not in ('business','provider')
   or exists(select from public.account_suspensions where user_id=uid) then raise exception 'Owner required'; end if;
 if p_kind='business' then
   select owner_user_id into current_owner from public.businesses where id=p_id and deleted_at is null for update;
 else
   select user_id into current_owner from public.providers where id=p_id and deleted_at is null for update;
 end if;
 if current_owner is distinct from uid then raise exception 'Owner required'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_kind||':'||uid,0));
 select * into ctl from stryt_plans.control for share;
 if not ctl.enforcement or ctl.current_id is null then raise exception 'Enrolment unavailable'; end if;
 if ctl.current_id is distinct from p_version or ctl.duration_days is distinct from p_days then raise exception 'Offer changed. Refresh the plans.'; end if;
 info:=stryt_plans.access_for(p_kind,p_id);
 if not exists(select from jsonb_array_elements(info->'offers') o where o->>'id'=p_tier) then raise exception 'Invalid plan'; end if;
 if (info->>'enrolled')::boolean and info->>'tier'=p_tier then return info; end if;
 if p_tier<>'free' then
   if (info->>'eligible')::boolean is not true then raise exception 'No active promotion for this listing'; end if;
   insert into stryt_plans.claims(kind,owner_id,listing,ends) values(p_kind,uid,p_id,now()+make_interval(days=>ctl.duration_days))
    on conflict do nothing;
   if not exists(select from stryt_plans.claims where kind=p_kind and owner_id=uid and listing=p_id and ends>now())
    then raise exception 'Promotion already used'; end if;
 end if;
 insert into stryt_plans.members(kind,id,owner_id,trade,trial_version,selected)
 values(p_kind,p_id,uid,info->>'trade',ctl.current_id,p_tier)
 on conflict(kind,id) do update set trade=excluded.trade,trial_version=excluded.trial_version,selected=excluded.selected,
 owner_id=excluded.owner_id,paused=false;
 insert into stryt_plans.audit(actor,action,detail) values(auth.uid(),'select_plan',
   jsonb_build_object('kind',p_kind,'listing',p_id,'tier',p_tier,'version',p_version,'amount',0));
 return stryt_plans.access_for(p_kind,p_id);
end $function$
;

CREATE OR REPLACE FUNCTION public.seller_workflow(p_kind text, p_id text, p_action text, p_data jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
 uid text:=auth.uid()::text; access_info jsonb; staff_id text:=p_data->>'staff'; item text:=p_data->>'item';
 appt public.appointments; local_start timestamp; day_key date; start_at time; finish_at time; absent boolean;
 duration int; due_at timestamptz; shift stryt_plans.shifts;
begin
 if uid is null or uid is distinct from (stryt_plans.listing(p_kind,p_id)->>'owner')
   or exists(select from public.account_suspensions where user_id=uid) then raise exception 'Owner required'; end if;
 access_info:=stryt_plans.access_for(p_kind,p_id);
 if access_info->>'mode' is distinct from 'enforce' or
   (access_info->'current'->>(case when p_kind='business' then 'assignments' else 'reminders' end)) is distinct from 'true'
 then raise exception 'Workflow unavailable on this plan'; end if;
 if p_kind='provider' then
   if not exists(select from public.providers where id=p_id and (not features_configured or 'leads'=any(enabled_features))) then raise exception 'Enable requests first'; end if;
   if p_action='remind' then
     due_at:=(p_data->>'due')::timestamptz;
     if due_at is null or due_at<=now() or due_at>now()+interval '365 days' then raise exception 'Select a future time in the next year'; end if;
     if not exists(select from public.proposals where id=item and responder_type='provider' and responder_entity_id=p_id and responder_user_id=uid)
       then raise exception 'Select your own quote'; end if;
     insert into stryt_plans.followups(provider,owner_id,proposal,due) values(p_id,uid,item,due_at)
       on conflict(provider,owner_id,proposal) do update set due=excluded.due,done=false,notified=null;
   elsif p_action in ('complete','dismiss') then
     if p_action='dismiss' then delete from stryt_plans.followups where provider=p_id and owner_id=uid and proposal=item;
     else update stryt_plans.followups set done=true where provider=p_id and owner_id=uid and proposal=item; end if;
   elsif p_action is distinct from 'read' then raise exception 'Invalid action'; end if;
   return jsonb_build_object('quotes',coalesce((select jsonb_agg(q) from (
     select p.id,r.title,f.due,f.done from public.proposals p join public.requests r on p.request_id=r.id
     left join stryt_plans.followups f on f.proposal=p.id and f.provider=p_id and f.owner_id=uid
     where p.responder_entity_id=p_id and p.responder_type='provider' and p.responder_user_id=uid
     order by f.done asc nulls last,f.due,p.created_at desc limit 150) q),'[]'));
 end if;
 if not exists(select from public.businesses where id=p_id and (not features_configured or enabled_features @> array['team','bookings']))
 then raise exception 'Enable staff and bookings first'; end if;
 if p_action in ('assign','shift') then
   if not exists(select from public.business_access_sessions s where business_id=p_id and grantee_user_id=staff_id
     and source='GRANT' and status='ACTIVE' and (expires_at is null or expires_at>now())
     and (access_level='FULL' or 'appointments'=any(scopes))
     and not exists(select from public.account_suspensions where user_id=staff_id)) then raise exception 'Choose active appointment staff'; end if;
   perform pg_advisory_xact_lock(hashtextextended(p_id||':'||staff_id,1));
 end if;
 if p_action='assign' then
   select * into appt from public.appointments where id=item and target_id=p_id and target_type='BUSINESS'
    and status in ('PENDING','ACCEPTED') and scheduled_for>=now() for update;
   if not found then raise exception 'Choose an upcoming appointment'; end if;
   duration:=(p_data->>'minutes')::int;
   local_start:=appt.scheduled_for at time zone 'Asia/Kolkata';
   select * into shift from stryt_plans.shifts where business=p_id and staff=staff_id and work_day=local_start::date;
   if shift.on_leave or local_start::time<coalesce(shift.starts,'09:00'::time) or
      local_start+make_interval(mins=>duration)>local_start::date+coalesce(shift.finishes,'18:00'::time)
      or exists(select from stryt_plans.assignments where business=p_id and staff=staff_id and appointment<>item
       and starts<appt.scheduled_for+make_interval(mins=>duration) and starts+make_interval(mins=>minutes)>appt.scheduled_for)
   then raise exception 'Employee is busy, off duty or on leave'; end if;
   insert into stryt_plans.assignments values(item,p_id,staff_id,appt.scheduled_for,duration)
    on conflict(appointment) do update set staff=excluded.staff,starts=excluded.starts,minutes=excluded.minutes;
 elsif p_action='unassign' then
   delete from stryt_plans.assignments where appointment=item and business=p_id;
 elsif p_action='shift' then
   day_key:=(p_data->>'day')::date; start_at:=(p_data->>'start')::time; finish_at:=(p_data->>'finish')::time; absent:=(p_data->>'leave')::boolean;
   if day_key<(now() at time zone 'Asia/Kolkata')::date or exists(select from stryt_plans.assignments where
     business=p_id and staff=staff_id and (starts at time zone 'Asia/Kolkata')::date=day_key and
     (absent or (starts at time zone 'Asia/Kolkata')<day_key+start_at or
       (starts at time zone 'Asia/Kolkata')+make_interval(mins=>minutes)>day_key+finish_at))
   then raise exception 'Select an upcoming day and reassign affected appointments first'; end if;
   insert into stryt_plans.shifts values(p_id,staff_id,day_key,start_at,finish_at,absent)
    on conflict(business,staff,work_day) do update set starts=excluded.starts,finishes=excluded.finishes,on_leave=excluded.on_leave;
 elsif p_action is distinct from 'read' then raise exception 'Invalid action'; end if;
 return jsonb_build_object(
  'staff',coalesce((select jsonb_agg(jsonb_build_object('id',u.id,'name',u.name)) from public.business_access_sessions s
   join public.users u on u.id=s.grantee_user_id where s.business_id=p_id and s.source='GRANT' and s.status='ACTIVE'
   and (s.access_level='FULL' or 'appointments'=any(s.scopes)) and (s.expires_at is null or s.expires_at>now())
   and not exists(select from public.account_suspensions where user_id=u.id)),'[]'),
  'shifts',coalesce((select jsonb_agg(s order by work_day) from stryt_plans.shifts s where business=p_id and work_day>=(now() at time zone 'Asia/Kolkata')::date),'[]'),
  'visits',coalesce((select jsonb_agg(v) from (select a.id,a.scheduled_for as starts,a.package_name as title,a.customer_name as customer,x.staff,x.minutes
   from public.appointments a left join stryt_plans.assignments x on x.appointment=a.id and x.business=p_id
   where a.target_id=p_id and a.target_type='BUSINESS' and a.status in ('ACCEPTED','PENDING') and a.scheduled_for>=now()
   order by a.scheduled_for limit 150) v),'[]'));
end $function$
;

CREATE OR REPLACE FUNCTION public.set_admin_login_id(p_new_id text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if not exists (select 1 from public.users where id = auth.uid()::text and roles @> array['admin']) then
    raise exception 'Only an admin can change the admin login ID.';
  end if;
  if exists (select 1 from public.users where admin_login_id = p_new_id and id <> auth.uid()::text) then
    raise exception 'That admin ID is already taken.';
  end if;
  update public.users set admin_login_id = p_new_id where id = auth.uid()::text;
end $function$
;

CREATE OR REPLACE FUNCTION public.set_business_availability(p_business_id text, p_available_now boolean, p_available_until timestamp with time zone DEFAULT NULL::timestamp with time zone)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if not public.has_business_access(p_business_id, auth.uid()::text) then
    raise exception 'NOT_ALLOWED';
  end if;

  update public.businesses
     set is_available_now = p_available_now,
         available_until = case when p_available_now then p_available_until else null end,
         updated_at = now()
   where id = p_business_id;
end $function$
;

CREATE OR REPLACE FUNCTION public.set_business_login(p_business_id text, p_login_id text, p_password text, p_require_approval boolean, p_session_hours integer, p_enabled boolean, p_access_level text DEFAULT 'SCOPED'::text, p_scopes text[] DEFAULT '{appointments,queue,catalog,leads}'::text[])
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare
  v_uid text := auth.uid()::text;
  v_scopes text[];
  v_level text;
  v_login text := lower(trim(coalesce(p_login_id, '')));
  v_bphone text;
  v_uphone text;
  v_biz_name text;
  r record;
begin
  if v_uid is null then raise exception 'Not authenticated'; end if;
  select b.name into v_biz_name from public.businesses b where b.id = p_business_id and b.owner_user_id = v_uid;
  if not found then
    raise exception 'Only the business owner can set login access.';
  end if;

  if v_login = '' then raise exception 'Login id required'; end if;
  if v_login ~ '^[0-9]+$' then
    if length(v_login) <> 10 then
      raise exception 'A numeric login id must be your 10-digit mobile number';
    end if;
    select regexp_replace(coalesce(b.phone, ''), '\D', '', 'g'),
           regexp_replace(coalesce(u.phone, ''), '\D', '', 'g')
      into v_bphone, v_uphone
      from public.businesses b
      left join public.users u on u.id = b.owner_user_id
     where b.id = p_business_id;
    if right(coalesce(v_bphone, ''), 10) <> v_login and right(coalesce(v_uphone, ''), 10) <> v_login then
      raise exception 'A number can only be your own mobile number';
    end if;
  elsif v_login !~ '^[a-z0-9._-]{4,40}$' or v_login !~ '[a-z]' then
    raise exception 'Use 4-40 letters/numbers (with at least one letter), or your own mobile number';
  end if;

  v_level := case when p_access_level = 'FULL' then 'FULL' else 'SCOPED' end;
  v_scopes := coalesce((select array_agg(distinct s) from unnest(p_scopes) as s
                         where s in ('appointments','queue','catalog','leads','delivery','money','residents')), '{}');
  if v_level = 'SCOPED' and array_length(v_scopes, 1) is null then
    v_scopes := array['appointments','queue','catalog','leads'];
  end if;

  insert into public.business_login_credentials (
    business_id, login_id, password_hash, require_approval, session_hours, is_enabled,
    access_level, scopes, updated_at
  )
  values (
    p_business_id, v_login,
    case when coalesce(p_password, '') <> '' then crypt(p_password, gen_salt('bf')) else '' end,
    p_require_approval, greatest(1, least(p_session_hours, 720)), p_enabled,
    v_level, v_scopes, now()
  )
  on conflict (business_id) do update set
    login_id = excluded.login_id,
    password_hash = case when coalesce(p_password, '') <> '' then crypt(p_password, gen_salt('bf')) else public.business_login_credentials.password_hash end,
    require_approval = excluded.require_approval,
    session_hours = excluded.session_hours,
    is_enabled = excluded.is_enabled,
    access_level = excluded.access_level,
    scopes = excluded.scopes,
    updated_at = now();

  if p_enabled is false then
    for r in
      update public.business_access_sessions
         set status = 'REVOKED', decided_at = now(),
             expires_at = case when status = 'ACTIVE' then now() else expires_at end
       where business_id = p_business_id and source = 'SHARED_LOGIN' and status in ('PENDING', 'ACTIVE')
      returning grantee_user_id
    loop
      begin
        insert into public.notifications (user_id, type, title, body, deep_link)
        values (r.grantee_user_id, 'BUSINESS_ACCESS', 'Shop login turned off',
                'The owner of ' || coalesce(v_biz_name, 'the business') || ' turned off the shop login, so you were signed out.',
                '/account/business-access');
      exception when others then null; end;
    end loop;
  end if;
end $function$
;

CREATE OR REPLACE FUNCTION public.set_default_user_alias()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NEW.alias IS NULL OR btrim(NEW.alias) = '' THEN
    NEW.alias := 'member_' || substr(md5(coalesce(NEW.id::text, gen_random_uuid()::text)), 1, 10);
  END IF;
  RETURN NEW;
END $function$
;

CREATE OR REPLACE FUNCTION public.set_delivery_duty(p_on_duty boolean)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid text := auth.uid()::text;
  v_has_work boolean;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;
  if p_on_duty is null then raise exception 'A duty status is required.'; end if;

  select exists (
    select 1 from public.appointment_deliveries d
    where d.agent_user_id = v_uid and d.status in ('ASSIGNED', 'EN_ROUTE', 'ARRIVED')
  ) or exists (
    select 1 from public.delivery_batches b
    where b.agent_user_id = v_uid and b.status in ('PENDING_ACCEPTANCE', 'ACCEPTED', 'IN_PROGRESS')
  ) into v_has_work;

  if not p_on_duty and v_has_work then
    raise exception 'Finish your current delivery before going off duty.';
  end if;

  -- An existing assignment is enough to finish a run after a grant ends.
  -- New availability otherwise requires an eligible shop relationship.
  if p_on_duty and not v_has_work and not exists (
    select 1 from public.businesses b
    where b.owner_user_id = v_uid and b.delivery_enabled is true
  ) and not exists (
    select 1 from public.business_access_sessions s
    join public.businesses b on b.id = s.business_id and b.delivery_enabled is true
    where s.grantee_user_id = v_uid and s.status = 'ACTIVE'
      and (s.expires_at is null or s.expires_at > now())
      and 'delivery' = any(s.scopes)
      and private.business_session_available(s.source, s.terminal_auth_session_id, s.grantee_user_id)
  ) then
    raise exception 'Delivery access is required to go on duty.' using errcode = '42501';
  end if;

  insert into public.delivery_agent_duty (user_id, on_duty, updated_at)
  values (v_uid, p_on_duty, now())
  on conflict (user_id) do update set on_duty = excluded.on_duty, updated_at = now();
  return p_on_duty;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.set_entity_password(p_kind text, p_new_password text, p_current_password text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare
  v_uid text := auth.uid()::text;
  v_existing text;
begin
  if v_uid is null then raise exception 'Not authenticated'; end if;
  if p_kind not in ('business','provider') then raise exception 'Invalid kind'; end if;
  if length(coalesce(p_new_password, '')) < 6 then
    raise exception 'Password must be at least 6 characters';
  end if;

  select case p_kind when 'business' then business_password_hash else provider_password_hash end
    into v_existing from public.users where id = v_uid;

  -- Reuses _verify_entity_password (not a second unguarded comparison) so
  -- changing a password shares the exact same rate limit as the switch gate
  -- itself — otherwise a hijacked session could brute force it here instead.
  if v_existing is not null then
    if not public._verify_entity_password(p_kind, v_uid, coalesce(p_current_password, '')) then
      raise exception 'Current password is incorrect';
    end if;
  end if;

  if p_kind = 'business' then
    update public.users set business_password_hash = crypt(p_new_password, gen_salt('bf')) where id = v_uid;
  else
    update public.users set provider_password_hash = crypt(p_new_password, gen_salt('bf')) where id = v_uid;
  end if;
  delete from public.entity_password_attempts where owner_user_id = v_uid and kind = p_kind;

  insert into public.notifications (user_id, type, title, body, deep_link, metadata)
  values (v_uid, 'SYSTEM',
          case when v_existing is null then 'Console password set' else 'Console password changed' end,
          'The ' || p_kind || ' console password on your account was ' ||
          case when v_existing is null then 'set' else 'changed' end ||
          ' just now. If that wasn''t you, change it again straight away.',
          '/settings/security', jsonb_build_object('statusPill', 'Security', 'tone', 'neutral'));
end $function$
;

CREATE OR REPLACE FUNCTION public.set_entity_recovery(p_kind text, p_question_id text, p_question_text text DEFAULT NULL::text, p_answer text DEFAULT NULL::text, p_current_password text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare
  v_uid text := auth.uid()::text;
  v_password_hash text;
  v_normalized text;
begin
  if v_uid is null then raise exception 'Not authenticated'; end if;
  if p_kind not in ('business', 'provider') then raise exception 'Invalid kind'; end if;

  perform public._validate_recovery_question(p_kind, p_question_id, p_question_text);

  v_normalized := public._normalize_recovery_answer(p_answer);
  if length(v_normalized) < 3 then
    raise exception 'Answer must be at least 3 characters';
  end if;
  if length(v_normalized) > 80 then
    raise exception 'Answer must be at most 80 characters';
  end if;

  select case p_kind when 'business' then business_password_hash else provider_password_hash end
    into v_password_hash
    from public.users
   where id = v_uid;

  if v_password_hash is null then
    raise exception 'Set a password first';
  end if;

  if not public._verify_entity_password(p_kind, v_uid, coalesce(p_current_password, '')) then
    raise exception 'Current password is incorrect';
  end if;

  if p_kind = 'business' then
    update public.users
       set business_recovery_question_id = p_question_id,
           business_recovery_question_text = case when p_question_id = 'custom' then trim(p_question_text) else null end,
           business_recovery_answer_hash = crypt(v_normalized, gen_salt('bf'))
     where id = v_uid;
  else
    update public.users
       set provider_recovery_question_id = p_question_id,
           provider_recovery_question_text = case when p_question_id = 'custom' then trim(p_question_text) else null end,
           provider_recovery_answer_hash = crypt(v_normalized, gen_salt('bf'))
     where id = v_uid;
  end if;

  delete from public.entity_recovery_attempts where owner_user_id = v_uid and kind = p_kind;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.set_personal_follow(p_target_user_id text, p_follow boolean)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_uid text := auth.uid()::text;
begin
  if v_uid is null or p_target_user_id is null or p_target_user_id = v_uid or p_follow is null then
    raise exception 'This follow is unavailable.' using errcode = '42501';
  end if;
  perform private.lock_follow_pair(v_uid, p_target_user_id);
  if not p_follow then
    delete from public.follow_requests where requester_user_id = v_uid and target_user_id = p_target_user_id;
    perform private.remove_follow_request_notice(v_uid, p_target_user_id);
    delete from public.follows where follower_user_id = v_uid and target_id = p_target_user_id
      and target_type in ('USER', 'user');
    return 'NONE';
  end if;

  if not private.lock_active_personal_follow_parties(v_uid, p_target_user_id) then
    raise exception 'This follow is unavailable.' using errcode = '42501';
  end if;
  perform private.assert_not_blocked(v_uid, p_target_user_id);
  if exists (
    select 1 from public.follows f where f.follower_user_id = v_uid and f.target_id = p_target_user_id
      and f.target_type in ('USER', 'user')
  ) then return 'FOLLOWING'; end if;
  insert into public.follow_requests (requester_user_id, target_user_id)
  values (v_uid, p_target_user_id) on conflict do nothing;
  if found then
    insert into public.notifications (user_id, type, title, body, deep_link, entity_type, entity_id, metadata)
    values (p_target_user_id, 'SYSTEM', 'New follow request',
      private.person_label(v_uid) || ' wants to follow you.',
      '/followers', 'CUSTOMER', p_target_user_id,
      -- Withdrawing and asking again within an hour updates the inbox without buzzing the phone again.
      jsonb_build_object('followRequesterId', v_uid,
        'suppressPush', not private.notice_allowed(v_uid, p_target_user_id, 'FOLLOW_REQUEST')));
  end if;
  return 'REQUESTED';
end;
$function$
;

CREATE OR REPLACE FUNCTION public.set_switch_pin(p_new_pin text, p_current_pin text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare
  v_uid text := auth.uid()::text;
  v_existing_hash text;
begin
  if v_uid is null then raise exception 'Not authenticated'; end if;
  if p_new_pin !~ '^\d{4,6}$' then raise exception 'PIN must be 4 to 6 digits'; end if;
  select switch_pin_hash into v_existing_hash from public.users where id = v_uid;
  if v_existing_hash is not null then
    if not public.verify_switch_pin(coalesce(p_current_pin, '')) then
      raise exception 'Current PIN is incorrect';
    end if;
  end if;
  update public.users set switch_pin_hash = crypt(p_new_pin, gen_salt('bf')) where id = v_uid;
  delete from public.switch_pin_attempts where user_id = v_uid;
end
$function$
;

CREATE OR REPLACE FUNCTION public.settle_agent_cash(p_business_id text, p_agent_user_id text)
 RETURNS numeric
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_total numeric;
  v_count integer;
begin
  if auth.uid() is null then raise exception 'UNAUTHENTICATED'; end if;
  if not public.has_business_scope(p_business_id, auth.uid()::text, 'money') then raise exception 'NOT_ALLOWED'; end if;

  with settled as (
    update public.appointments a
       set cash_settled_at = now()
      from public.appointment_deliveries d
     where d.appointment_id = a.id and d.status = 'DELIVERED' and d.agent_user_id = p_agent_user_id
       and a.target_type = 'BUSINESS' and a.target_id = p_business_id
       and a.cash_collected_at is not null and a.cash_settled_at is null
    returning coalesce(a.cash_collected_amount, a.payment_amount, 0) as amt
  )
  select coalesce(sum(amt), 0), count(*) into v_total, v_count from settled;

  if v_count > 0 then
    perform public.emit_event('delivery_cash_settled', jsonb_build_object('delivery_count', v_count),
      'business', p_business_id, public.analytics_actor_role('business', p_business_id));
  end if;

  return v_total;
end $function$
;

CREATE OR REPLACE FUNCTION public.setup_entity_password_with_recovery(p_kind text, p_new_password text, p_question_id text, p_question_text text DEFAULT NULL::text, p_answer text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare
  v_uid text := auth.uid()::text;
  v_existing text;
  v_normalized text;
begin
  if v_uid is null then raise exception 'Not authenticated'; end if;
  if p_kind not in ('business', 'provider') then raise exception 'Invalid kind'; end if;
  if length(coalesce(p_new_password, '')) < 6 then
    raise exception 'Password must be at least 6 characters';
  end if;

  perform public._validate_recovery_question(p_kind, p_question_id, p_question_text);

  v_normalized := public._normalize_recovery_answer(p_answer);
  if length(v_normalized) < 3 then
    raise exception 'Answer must be at least 3 characters';
  end if;
  if length(v_normalized) > 80 then
    raise exception 'Answer must be at most 80 characters';
  end if;

  select case p_kind when 'business' then business_password_hash else provider_password_hash end
    into v_existing
    from public.users
   where id = v_uid;

  if v_existing is not null then
    raise exception 'Password already set — use set_entity_password and set_entity_recovery instead';
  end if;

  if p_kind = 'business' then
    update public.users
       set business_password_hash = crypt(p_new_password, gen_salt('bf')),
           business_recovery_question_id = p_question_id,
           business_recovery_question_text = case when p_question_id = 'custom' then trim(p_question_text) else null end,
           business_recovery_answer_hash = crypt(v_normalized, gen_salt('bf'))
     where id = v_uid;
  else
    update public.users
       set provider_password_hash = crypt(p_new_password, gen_salt('bf')),
           provider_recovery_question_id = p_question_id,
           provider_recovery_question_text = case when p_question_id = 'custom' then trim(p_question_text) else null end,
           provider_recovery_answer_hash = crypt(v_normalized, gen_salt('bf'))
     where id = v_uid;
  end if;

  delete from public.entity_password_attempts where owner_user_id = v_uid and kind = p_kind;
  delete from public.entity_recovery_attempts where owner_user_id = v_uid and kind = p_kind;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.start_live_share(p_lat double precision, p_lng double precision)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid   text := auth.uid()::text;
  v_share text;
  v_name  text;
  v_avatar text;
  v_pa    text;
  v_pb    text;
  v_conv  text;
  v_msg   text;
  r       record;
begin
  if v_uid is null then return null; end if;

  -- LOC-3: Reject Null Island coordinates
  if (p_lat = 0 and p_lng = 0) or p_lat is null or p_lng is null then
    raise exception 'INVALID_COORDINATES';
  end if;

  -- ECON-2: Guard against broadcasting to zero contacts
  -- A contact in a block relationship is never told where you are, and no longer makes the whole share fail
  -- (the new-chat block guard raised for them, so nobody got the location).
  if not exists (select 1 from public.emergency_contacts where owner_user_id = v_uid
                   and not public._user_blocks_exists(v_uid, contact_user_id)) then
    raise exception 'NO_EMERGENCY_CONTACTS';
  end if;

  -- Expire old sessions that exceeded their time window
  update public.live_shares
    set status = 'ENDED', ended_at = now()
    where sharer_user_id = v_uid and status = 'ACTIVE' and expires_at <= now();

  -- Resume an active unexpired session if one exists
  select id into v_share from public.live_shares
    where sharer_user_id = v_uid and status = 'ACTIVE' and expires_at > now();

  if v_share is not null then
    update public.live_shares
      set lat = p_lat, lng = p_lng, updated_at = now()
      where id = v_share;
    return v_share;
  end if;

  insert into public.live_shares (sharer_user_id, lat, lng, expires_at)
    values (v_uid, p_lat, p_lng, now() + interval '8 hours')
    returning id into v_share;

  select name, avatar into v_name, v_avatar from public.users where id = v_uid;

  for r in
    select contact_user_id from public.emergency_contacts where owner_user_id = v_uid
      and not public._user_blocks_exists(v_uid, contact_user_id)
  loop
    v_pa := least(v_uid, r.contact_user_id);
    v_pb := greatest(v_uid, r.contact_user_id);
    select id into v_conv from public.conversations
      where participant_a = v_pa and participant_b = v_pb and subject_id is null
      limit 1;
    if v_conv is null then
      insert into public.conversations (participant_a, participant_b)
        values (v_pa, v_pb) returning id into v_conv;
    end if;

    insert into public.messages (conversation_id, sender_id, body, kind, meta)
      values (v_conv, v_uid, '📍 Live location', 'LIVE_LOCATION',
              jsonb_build_object('share_id', v_share, 'status', 'ACTIVE'))
      returning id into v_msg;

    update public.conversations set
      last_message_at = now(),
      last_message_preview = '📍 Live location',
      has_unread_a = (v_pa <> v_uid),
      has_unread_b = (v_pb <> v_uid)
      where id = v_conv;

    insert into public.live_share_recipients (share_id, recipient_user_id, conversation_id, message_id)
      values (v_share, r.contact_user_id, v_conv, v_msg);

    begin
      insert into public.notifications (user_id, type, title, body, deep_link, metadata)
      values (
        r.contact_user_id,
        'LIVE_LOCATION',
        coalesce(v_name, 'Someone') || ' is sharing live location',
        'Tap to follow their live location in real time',
        '/chat/' || v_conv,
        jsonb_build_object(
          'shareId', v_share,
          'conversationId', v_conv,
          'actorName', v_name,
          'avatarUrl', v_avatar,
          'lat', p_lat,
          'lng', p_lng,
          'statusPill', 'Live Now',
          'tone', 'success',
          'actions', jsonb_build_array('TRACK_LIVE', 'OPEN_CHAT')
        )
      );
    exception when others then null;
    end;
  end loop;

  return v_share;
end $function$
;

CREATE OR REPLACE FUNCTION public.stop_live_share()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_uid text := auth.uid()::text; v_share text; r record;
begin
  if v_uid is null then return; end if;
  select id into v_share from public.live_shares where sharer_user_id = v_uid and status = 'ACTIVE';
  if v_share is null then return; end if;
  update public.live_shares set status = 'ENDED', ended_at = now() where id = v_share;
  for r in select message_id from public.live_share_recipients where share_id = v_share loop
    update public.messages set meta = coalesce(meta, '{}'::jsonb) || jsonb_build_object('status', 'ENDED') where id = r.message_id;
  end loop;
end $function$
;

CREATE OR REPLACE FUNCTION public.stop_live_share(p_share_id text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid text := auth.uid()::text;
  v_ended text;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;
  update public.live_shares
    set status = 'ENDED', ended_at = now()
    where id = p_share_id and sharer_user_id = v_uid and status = 'ACTIVE'
    returning id into v_ended;
  if not found then return; end if;
  update public.messages m
    set meta = coalesce(m.meta, '{}'::jsonb) || jsonb_build_object('status', 'ENDED')
    from public.live_share_recipients r
    where r.share_id = v_ended and r.message_id = m.id;
end $function$
;

CREATE OR REPLACE FUNCTION public.stories_nearby(in_lng double precision, in_lat double precision, in_radius_km double precision DEFAULT 5, in_limit integer DEFAULT 50)
 RETURNS SETOF stories
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public'
AS $function$
declare
  v_effective_radius double precision;
  v_effective_limit  integer;
  v_is_anon          boolean := (auth.role() = 'anon' or auth.uid() is null);
begin
  if in_lat is null or in_lng is null then
    return;
  end if;

  if in_lat < -90 or in_lat > 90 or in_lng < -180 or in_lng > 180 then
    raise exception 'INVALID_COORDINATES';
  end if;

  if v_is_anon then
    v_effective_radius := least(greatest(coalesce(in_radius_km, 1.0), 0.05), 1.0);
    v_effective_limit  := least(greatest(coalesce(in_limit, 50), 1), 30);
  else
    v_effective_radius := least(greatest(coalesce(in_radius_km, 50.0), 0.05), 20000.0);
    v_effective_limit  := least(greatest(coalesce(in_limit, 50), 1), 100);
  end if;

  return query
  select s.*
  from public.stories s
  left join public.businesses b on s.owner_type = 'business' and b.id = s.owner_id
  left join public.providers  p on s.owner_type = 'provider'  and p.id = s.owner_id
  where s.expires_at > now()
    and (not v_is_anon or s.geom is not null)
    and (
      s.geom is null
      or ST_DWithin(
        s.geom,
        ST_SetSRID(ST_MakePoint(in_lng, in_lat), 4326)::geography,
        least(
          v_effective_radius,
          case
            when s.owner_type = 'business' then greatest(coalesce(nullif(b.broadcast_radius, 0), 5), 0)
            when s.owner_type = 'provider'  then greatest(coalesce(nullif(p.service_radius_km, 0), 5), 0)
            else v_effective_radius
          end
        ) * 1000
      )
    )
  order by s.created_at desc
  limit v_effective_limit;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.stryt_business_date(p_at timestamp with time zone)
 RETURNS date
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
  select (p_at at time zone 'Asia/Kolkata')::date
$function$
;

CREATE OR REPLACE FUNCTION public.suggest_business_login(p_business_id text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid text := auth.uid()::text;
  v_name text;
  v_slug text;
  v_hex text;
  v_suffix text;
  v_candidate text;
  v_try int := 0;
begin
  if v_uid is null then raise exception 'Not authenticated'; end if;
  select name into v_name from public.businesses where id = p_business_id and owner_user_id = v_uid;
  if v_name is null then raise exception 'Not allowed'; end if;

  v_slug := trim(both '-' from lower(regexp_replace(coalesce(v_name,''), '[^a-zA-Z0-9]+', '-', 'g')));
  v_slug := left(nullif(v_slug, ''), 20);
  if v_slug is null or v_slug = '' then v_slug := 'shop'; end if;
  if v_slug !~ '[a-z]' then v_slug := 'shop-' || v_slug; end if;

  v_hex := regexp_replace(p_business_id, '[^a-f0-9]', '', 'g');
  v_suffix := right(v_hex, 4);

  loop
    v_candidate := v_slug || '-' || v_suffix;
    exit when not exists (select 1 from public.business_login_credentials c where lower(c.login_id) = v_candidate);
    v_try := v_try + 1;
    exit when v_try > 6;
    v_suffix := right(v_hex, 4 + v_try) || substr(md5(random()::text), 1, 2);
  end loop;

  return v_candidate;
end $function$
;

CREATE OR REPLACE FUNCTION public.supersede_deleted_listing_category_changes()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
begin
  if tg_table_name = 'businesses' then
    update public.listing_category_change_requests set status = 'SUPERSEDED'
    where business_id = new.id and status = 'PENDING';
  else
    update public.listing_category_change_requests set status = 'SUPERSEDED'
    where provider_id = new.id and status = 'PENDING';
  end if;
  return new;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.sweep_my_appointments()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_uid text := auth.uid()::text;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;

  update public.appointments
  set status = 'CANCELLED', cancelled_by = 'SYSTEM',
      response_note = coalesce(response_note, 'business not responded')
  where status = 'PENDING' and scheduled_for <= now() and not is_asap
    and (customer_user_id = v_uid or target_owner_user_id = v_uid
      or (target_type = 'BUSINESS' and public.has_business_access(target_id, v_uid)));

  update public.appointments set status = 'COMPLETED'
  where status = 'ACCEPTED' and scheduled_for <= now() - interval '6 hours' and fulfillment_type is distinct from 'DELIVERY'
    and (customer_user_id = v_uid or target_owner_user_id = v_uid
      or (target_type = 'BUSINESS' and public.has_business_access(target_id, v_uid)));
end
$function$
;

CREATE OR REPLACE FUNCTION public.sweep_stale_appointment_holds()
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  update public.appointments
  set status = 'CANCELLED',
      cancelled_by = 'SYSTEM',
      response_note = coalesce(response_note, 'Hold expired — booking was not accepted in time')
  where status = 'PENDING'
    and created_at <= now() - interval '2 hours'
    and scheduled_for > now();
$function$
;

CREATE OR REPLACE FUNCTION public.sweep_stale_appointments()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  update public.appointments
  set status = 'CANCELLED', cancelled_by = 'SYSTEM',
      response_note = coalesce(response_note, 'business not responded')
  where status = 'PENDING' and scheduled_for <= now() and not is_asap;

  update public.appointments set status = 'COMPLETED'
  where status = 'ACCEPTED' and scheduled_for <= now() - interval '6 hours' and fulfillment_type is distinct from 'DELIVERY';
end
$function$
;

CREATE OR REPLACE FUNCTION public.sync_allow_comments_from_policy()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
begin
  if TG_OP = 'INSERT' then
    if new.comment_policy is not null then
      new.allow_comments := (new.comment_policy <> 'OFF');
    elsif new.allow_comments is not null then
      -- An old client wrote only the boolean: translate it to the equivalent
      -- policy rather than leaving the two columns disagreeing.
      new.comment_policy := case when new.allow_comments then 'MUTUALS' else 'OFF' end;
    else
      -- Neither column was sent. Everywhere else in this schema that's a
      -- column DEFAULT's job; comment_policy deliberately has none (see
      -- above), so the trigger supplies the default itself.
      new.comment_policy := 'NEIGHBORS';
      new.allow_comments := true;
    end if;
    return new;
  end if;

  -- TG_OP = 'UPDATE'. comment_policy is NOT NULL, so compare against OLD
  -- rather than checking for null.
  if new.comment_policy is distinct from old.comment_policy then
    -- The policy itself changed (a new-style write, whether or not
    -- allow_comments was touched in the same statement) — policy wins.
    new.allow_comments := (new.comment_policy <> 'OFF');
  elsif new.allow_comments is distinct from old.allow_comments then
    -- Only the legacy boolean changed: translate it, same rule as INSERT.
    new.comment_policy := case when new.allow_comments then 'MUTUALS' else 'OFF' end;
  end if;

  return new;
end
$function$
;

CREATE OR REPLACE FUNCTION public.sync_community_post_geom()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NEW.lat IS NOT NULL AND NEW.lng IS NOT NULL THEN
    NEW.geom := ST_SetSRID(ST_MakePoint(NEW.lng, NEW.lat), 4326)::geography;
  END IF;
  RETURN NEW;
END;
$function$
;

CREATE OR REPLACE FUNCTION public.sync_geom()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
begin
  if new.lat is not null and new.lng is not null then
    new.geom := ST_SetSRID(ST_MakePoint(new.lng, new.lat), 4326)::geography;
  end if;
  return new;
end $function$
;

CREATE OR REPLACE FUNCTION public.sync_is_verified()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NEW.verification_status = 'APPROVED' THEN
    NEW.is_verified := true;
  ELSE
    NEW.is_verified := false;
  END IF;
  RETURN NEW;
END $function$
;

CREATE OR REPLACE FUNCTION public.sync_me_too_count()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if tg_op = 'INSERT' then
    update public.requests set me_too_count = coalesce(me_too_count, 0) + 1 where id = new.request_id;
    return new;
  elsif tg_op = 'DELETE' then
    update public.requests set me_too_count = greatest(0, coalesce(me_too_count, 0) - 1) where id = old.request_id;
    return old;
  end if;
  return null;
end $function$
;

CREATE OR REPLACE FUNCTION public.sync_post_comments_count()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_post text;
begin
  -- NEW is unassigned on DELETE and OLD on INSERT — referencing the wrong one
  -- raises "record is not assigned yet", so branch on TG_OP rather than
  -- coalesce(new, old).
  if TG_OP = 'DELETE' then v_post := old.post_id; else v_post := new.post_id; end if;

  update public.community_posts
     set comments_count = (select count(*) from public.post_comments where post_id = v_post)
   where id = v_post;

  return case when TG_OP = 'DELETE' then old else new end;
end
$function$
;

CREATE OR REPLACE FUNCTION public.sync_post_likes_count()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_post text;
begin
  if TG_OP = 'DELETE' then v_post := old.post_id; else v_post := new.post_id; end if;

  update public.community_posts
     set likes_count = (select count(*) from public.post_likes where post_id = v_post)
   where id = v_post;

  return case when TG_OP = 'DELETE' then old else new end;
end
$function$
;

CREATE OR REPLACE FUNCTION public.sync_request_me_too()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  req_owner text;
  req_title text;
  req_is_group_buy boolean;
  req_group_target int;
  new_count int;
  v_joiner record;
begin
  if tg_op = 'INSERT' then
    update public.requests
       set me_too_count = coalesce(me_too_count, 0) + 1
     where id = new.request_id
    returning requester_user_id, title, is_group_buy, group_buy_target, me_too_count
      into req_owner, req_title, req_is_group_buy, req_group_target, new_count;

    if req_owner is not null and req_owner <> new.user_id
       and not public._user_blocks_exists(req_owner, new.user_id) then
      insert into public.notifications (user_id, type, title, body, deep_link, metadata)
      values (
        req_owner, 'ME_TOO', 'Someone said "me too"',
        'A neighbor needs "' || coalesce(left(req_title, 60), 'your request') || '" too.',
        '/request/' || new.request_id,
        case when req_is_group_buy and req_group_target is not null
          then jsonb_build_object(
            'dealTitle', req_title,
            'progressCurrent', new_count,
            'progressTarget', req_group_target,
            'tone', 'brand',
            'actions', jsonb_build_array('VIEW_DEAL')
          )
          else null end
      );
    end if;

    if req_is_group_buy and req_group_target is not null and new_count = req_group_target then
      if req_owner is not null then
        -- Notify request owner
        insert into public.notifications (user_id, type, title, body, deep_link, metadata)
        values (
          req_owner, 'GROUP_BUY_UNLOCKED', 'Group buy unlocked!',
          req_group_target || ' neighbors joined "' || coalesce(left(req_title, 60), 'your request') || '" — bulk price unlocked.',
          '/request/' || new.request_id,
          jsonb_build_object(
            'dealTitle', req_title,
            'progressCurrent', new_count,
            'progressTarget', req_group_target,
            'statusPill', 'Unlocked',
            'tone', 'success',
            'actions', jsonb_build_array('VIEW_DEAL', 'SHARE_DEAL')
          )
        );
      end if;

      -- Notify all me_too participants who helped unlock the group buy
      for v_joiner in
        select distinct user_id from public.request_me_toos
        where request_id = new.request_id and user_id is distinct from req_owner
      loop
        begin
          insert into public.notifications (user_id, type, title, body, deep_link, metadata)
          values (
            v_joiner.user_id, 'GROUP_BUY_UNLOCKED', 'Group buy unlocked!',
            'The group buy target of ' || req_group_target || ' was reached for "' || coalesce(left(req_title, 60), 'the request') || '" — bulk price unlocked.',
            '/request/' || new.request_id,
            jsonb_build_object(
              'dealTitle', req_title,
              'progressCurrent', new_count,
              'progressTarget', req_group_target,
              'statusPill', 'Unlocked',
              'tone', 'success',
              'actions', jsonb_build_array('VIEW_DEAL', 'SHARE_DEAL')
            )
          );
        exception when others then null;
        end;
      end loop;
    end if;
    return new;

  elsif tg_op = 'DELETE' then
    update public.requests
       set me_too_count = greatest(0, coalesce(me_too_count, 0) - 1)
     where id = old.request_id;
    return old;
  end if;
  return null;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.sync_request_proposal_count()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if tg_op = 'INSERT' then
    update public.requests set proposal_count = proposal_count + 1 where id = new.request_id;
  elsif tg_op = 'DELETE' then
    update public.requests set proposal_count = greatest(0, proposal_count - 1) where id = old.request_id;
  end if;
  return null;
end
$function$
;

CREATE OR REPLACE FUNCTION public.sync_seller_features()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_business boolean := tg_table_name = 'businesses';
  v_owner text;
  v_features text[];
  v_removed text[] := '{}';
  v_target_type text;
  v_active_work boolean;
begin
  if v_business then
    v_owner := new.owner_user_id;
    v_target_type := 'BUSINESS';
  else
    v_owner := new.user_id;
    v_target_type := 'PROVIDER';
  end if;

  if tg_op = 'UPDATE' then
    if old.features_configured and not new.features_configured then
      raise exception 'Feature settings cannot be reset';
    end if;
    if new.enabled_features is distinct from old.enabled_features or new.features_configured is distinct from old.features_configured then
      if auth.uid() is not null and auth.uid()::text is distinct from v_owner then
        raise exception 'Only the listing owner can manage features' using errcode = '42501';
      end if;
    elsif new.features_configured then
      if new.bookings_enabled is distinct from old.bookings_enabled then
        new.enabled_features := array_remove(new.enabled_features, 'bookings');
        if new.bookings_enabled then new.enabled_features := array_append(new.enabled_features, 'bookings'); end if;
      end if;
      if v_business then
        if new.delivery_enabled is distinct from old.delivery_enabled then
          new.enabled_features := array_remove(new.enabled_features, 'delivery');
          if new.delivery_enabled then new.enabled_features := array_append(new.enabled_features, 'delivery'); end if;
        end if;
      end if;
      if new.enabled_features is distinct from old.enabled_features and auth.uid() is not null and auth.uid()::text is distinct from v_owner then
        raise exception 'Only the listing owner can manage features' using errcode = '42501';
      end if;
    end if;
  end if;

  if not new.features_configured then return new; end if;

  v_features := coalesce(new.enabled_features, '{}');
  if array_position(v_features, null) is not null or not v_features <@ (
    case when v_business then array['catalog','inventory','bookings','queue','delivery','bulk_deals','leads','qna','payments','portfolio','posts','team','residents']
    else array['catalog','inventory','bookings','leads','payments','portfolio','posts'] end
  ) then
    raise exception 'Unknown or unsupported seller feature';
  end if;
  if v_features && array['delivery','inventory'] then
    v_features := array_append(v_features, 'catalog');
  end if;
  select coalesce(array_agg(distinct feature order by feature), '{}')
    into v_features from unnest(v_features) as feature;

  if tg_op = 'UPDATE' then
    select coalesce(array_agg(feature), '{}') into v_removed
    from unnest(coalesce(old.enabled_features, '{}')) as feature where not feature = any(v_features);

    if v_removed && array['bookings','catalog','delivery','payments'] then
      select exists (
        select 1 from public.appointments a
        where a.target_type = v_target_type and a.target_id = new.id
          and ((a.payment_status = 'PENDING_CONFIRM' and 'payments' = any(v_removed))
            or (a.status in ('PENDING','ACCEPTED') and
              case
                when a.fulfillment_type = 'DELIVERY' then v_removed && array['delivery','catalog']
                when v_business and a.package_id in ('cart','walkin_cart') then 'catalog' = any(v_removed)
                when v_business and a.package_id = 'walkin_service' then 'payments' = any(v_removed)
                else 'bookings' = any(v_removed)
              end))
      ) into v_active_work;
      if v_active_work then raise exception 'Finish active bookings, orders or payments before turning off this feature'; end if;
    end if;
    if 'payments' = any(v_removed) then
      if exists (select 1 from public.custom_payments p where p.target_type = v_target_type and p.target_id = new.id and p.status = 'PENDING_CONFIRM')
        or (v_business and exists (select 1 from public.queue_tokens q where q.business_id = new.id and q.payment_status = 'PENDING_CONFIRM'))
        or (v_business and exists (select 1 from public.pg_rent_dues d where d.business_id = new.id and d.status = 'PENDING_CONFIRM')) then
        raise exception 'Resolve pending payment claims before turning off payments';
      end if;
    end if;
    if 'queue' = any(v_removed) and exists (select 1 from public.queue_tokens q where q.business_id = new.id and q.status in ('WAITING','CALLED')) then
      raise exception 'Serve or close active queue tickets before turning off the queue';
    end if;
    if 'bulk_deals' = any(v_removed) and exists (
      select 1 from public.bulk_deals d
      where d.business_id = new.id and (
        (d.status = 'ACTIVE' and d.closed_at is null)
        or exists (select 1 from public.bulk_deal_tokens t where t.deal_id = d.id and t.status = 'ISSUED' and (t.valid_until is null or t.valid_until > now()))
        or exists (select 1 from public.bulk_deal_pledges p where p.deal_id = d.id and p.deposit_status = 'PENDING_CONFIRM')
      )
    ) then
      raise exception 'Resolve open deals, deposits and collection passes before turning off bulk deals';
    end if;
    if 'team' = any(v_removed) and (
      exists (select 1 from public.business_access_sessions s
        where s.business_id = new.id and s.status in ('ACTIVE','PENDING') and (s.expires_at is null or s.expires_at > now()))
      or exists (select 1 from public.business_login_credentials c where c.business_id = new.id and c.is_enabled)
    ) then
      raise exception 'Disable shop-terminal login and remove active team access before turning off staff access';
    end if;
    if v_business and 'residents' = any(v_removed) and (
      exists (select 1 from public.pg_residents r where r.business_id = new.id and r.status in ('ACTIVE', 'NOTICE'))
      or exists (select 1 from public.pg_rent_dues d where d.business_id = new.id and d.status = 'PENDING_CONFIRM')
    ) then
      raise exception 'Move out active residents and resolve pending rent claims before turning off PG residents';
    end if;
  end if;

  new.enabled_features := v_features;
  new.bookings_enabled := 'bookings' = any(v_features);
  if v_business then
    new.delivery_enabled := 'delivery' = any(v_features);
    new.fulfillment_capabilities := coalesce(new.fulfillment_capabilities, '{}'::jsonb) || jsonb_build_object(
      'appointments', new.bookings_enabled, 'delivery', new.delivery_enabled,
      'pickup', 'catalog' = any(v_features), 'queue', 'queue' = any(v_features)
    );
  end if;
  return new;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.sync_story_geom()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NEW.lat IS NOT NULL AND NEW.lng IS NOT NULL THEN
    NEW.geom := ST_SetSRID(ST_MakePoint(NEW.lng, NEW.lat), 4326)::geography;
  END IF;
  RETURN NEW;
END;
$function$
;

CREATE OR REPLACE FUNCTION public.tg_appointments_assign_day_number()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_customer text;
begin
  new.business_date := public.stryt_business_date(coalesce(new.scheduled_for, now()));
  -- A walk-in recorded by the shop is stored under the shop user's id, so it is not a
  -- customer identity: give it its own number.
  v_customer := case when coalesce(new.is_walk_in, false) then null else new.customer_user_id end;
  new.day_no := public.assign_daily_customer_number(new.target_id, new.business_date, v_customer);

  if v_customer is null then
    new.day_seq := 1;
  else
    select count(*) + 1 into new.day_seq
      from public.appointments a
     where a.target_id = new.target_id
       and a.business_date = new.business_date
       and a.day_no = new.day_no;
  end if;

  new.order_code := public.new_order_code();
  return new;
end
$function$
;

CREATE OR REPLACE FUNCTION public.tg_cancel_delivery_on_order_cancel()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  r record;
  v_remaining int;
  v_note text;
begin
  if new.status not in ('CANCELLED', 'REJECTED') or old.status is not distinct from new.status then
    return new;
  end if;

  v_note := case new.cancelled_by
    when 'CUSTOMER' then 'The customer cancelled the order.'
    when 'OWNER' then 'The shop cancelled the order.'
    else 'The order was cancelled.'
  end;

  for r in
    select * from public.appointment_deliveries
     where appointment_id = new.id and status in ('ASSIGNED', 'EN_ROUTE', 'ARRIVED')
     for update
  loop
    update public.appointment_deliveries
       set status = 'CANCELLED', live_status = null, cancelled_at = now(), cancelled_by = 'SYSTEM',
           cancel_reason = 'ORDER_CANCELLED', cancel_note = v_note
     where id = r.id;

    if r.batch_id is not null then
      select count(*) into v_remaining from public.appointment_deliveries
       where batch_id = r.batch_id and status in ('ASSIGNED', 'EN_ROUTE', 'ARRIVED');
      if v_remaining = 0 then
        update public.delivery_batches set status = 'COMPLETED', completed_at = now()
         where id = r.batch_id and status in ('PENDING_ACCEPTANCE', 'ACCEPTED', 'IN_PROGRESS');
      end if;
    end if;

    begin
      if r.agent_user_id is not null then
        insert into public.notifications (user_id, type, title, body, deep_link, metadata)
        values (
          r.agent_user_id, 'DELIVERY', 'Order cancelled — don''t deliver',
          v_note || ' Stop this delivery; no need to go on.',
          '/delivery',
          jsonb_build_object('deliveryId', r.id, 'appointmentId', new.id, 'cancelReason', 'ORDER_CANCELLED',
                             'statusPill', 'Cancelled', 'tone', 'danger')
        );
      end if;
    exception when others then null; end;
  end loop;

  return new;
end $function$
;

CREATE OR REPLACE FUNCTION public.tg_complete_appointment_on_delivery()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if new.status is distinct from 'DELIVERED' then return new; end if;
  if old.status is not distinct from new.status then return new; end if;

  update public.appointments a
     set status = 'COMPLETED'
   where a.id = new.appointment_id
     and a.fulfillment_type = 'DELIVERY'
     and a.status in ('PENDING', 'ACCEPTED');

  return new;
end $function$
;

CREATE OR REPLACE FUNCTION public.tg_delivery_batch_in_progress()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if new.batch_id is null then return new; end if;
  if new.status = 'ASSIGNED' then return new; end if;
  if old.status is not distinct from new.status then return new; end if;

  update public.delivery_batches
     set status = 'IN_PROGRESS'
   where id = new.batch_id
     and status = 'ACCEPTED';

  return new;
end $function$
;

CREATE OR REPLACE FUNCTION public.tg_erase_batch_position()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  new.lat := null; new.lng := null; new.accuracy := null; new.heading := null; new.position_at := null;
  return new;
end $function$
;

CREATE OR REPLACE FUNCTION public.tg_erase_delivery_position()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  new.lat := null; new.lng := null; new.heading := null; new.position_at := null;
  return new;
end $function$
;

CREATE OR REPLACE FUNCTION public.tg_guard_day_number_columns()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
begin
  if current_user not in ('authenticated', 'anon') then
    return new;
  end if;
  if new.business_date is distinct from old.business_date
  or new.day_no        is distinct from old.day_no
  or (TG_TABLE_NAME = 'appointments' and (
        (to_jsonb(new) ->> 'day_seq')    is distinct from (to_jsonb(old) ->> 'day_seq')
     or (to_jsonb(new) ->> 'order_code') is distinct from (to_jsonb(old) ->> 'order_code')))
  then
    raise exception 'ORDER_NUMBER_IMMUTABLE' using errcode = '42501',
      hint = 'Daily numbers and order codes are assigned by the database.';
  end if;
  return new;
end
$function$
;

CREATE OR REPLACE FUNCTION public.tg_keep_registration_on_delete()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'private'
AS $function$
begin
  if old.customer_deleted_at is null and new.customer_deleted_at is not null then
    insert into private.deleted_account_registrations
      (user_id, name, alias, phone, email, registered_at, deleted_at, delete_after)
    values
      (old.id, old.name, old.alias, nullif(old.phone, '0000000000'), old.email, old.created_at, now(), now() + interval '180 days')
    on conflict (user_id) do update
      set name = excluded.name, alias = excluded.alias, phone = excluded.phone, email = excluded.email,
          registered_at = excluded.registered_at, deleted_at = excluded.deleted_at, delete_after = excluded.delete_after;
  end if;
  return null;
end
$function$
;

CREATE OR REPLACE FUNCTION public.tg_log_delivery_events()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_actor text := coalesce(auth.uid()::text, 'SYSTEM');
begin
  if tg_op = 'INSERT' then
    insert into public.order_events (appointment_id, delivery_id, event, actor, detail)
    values (new.appointment_id, new.id, 'DELIVERY_ASSIGNED', v_actor,
            jsonb_build_object('agent', new.agent_user_id, 'batch', new.batch_id));
    return new;
  end if;
  if tg_op = 'DELETE' then
    -- Skipped when the order itself is being deleted (the cascade has already removed it).
    if exists (select 1 from public.appointments a where a.id = old.appointment_id) then
      insert into public.order_events (appointment_id, delivery_id, event, actor, detail)
      values (old.appointment_id, old.id, 'DELIVERY_REMOVED', v_actor, jsonb_build_object('agent', old.agent_user_id));
    end if;
    return old;
  end if;
  if new.agent_user_id is distinct from old.agent_user_id then
    insert into public.order_events (appointment_id, delivery_id, event, actor, detail)
    values (new.appointment_id, new.id, 'DELIVERY_REASSIGNED', v_actor,
            jsonb_build_object('from', old.agent_user_id, 'to', new.agent_user_id));
  end if;
  if new.status is distinct from old.status then
    insert into public.order_events (appointment_id, delivery_id, event, actor, detail)
    values (new.appointment_id, new.id, 'DELIVERY_' || new.status, v_actor,
            jsonb_build_object('from', old.status, 'reason', new.cancel_reason));
  end if;
  if old.picked_up_at is null and new.picked_up_at is not null then
    insert into public.order_events (appointment_id, delivery_id, event, actor) values (new.appointment_id, new.id, 'DELIVERY_PICKED_UP', v_actor);
  end if;
  if not old.handoff_verified and new.handoff_verified then
    insert into public.order_events (appointment_id, delivery_id, event, actor) values (new.appointment_id, new.id, 'DELIVERY_HANDOFF_VERIFIED', v_actor);
  end if;
  if old.proof_at is null and new.proof_at is not null then
    insert into public.order_events (appointment_id, delivery_id, event, actor) values (new.appointment_id, new.id, 'DELIVERY_PROOF_RECORDED', v_actor);
  end if;
  return new;
end $function$
;

CREATE OR REPLACE FUNCTION public.tg_log_order_events()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_actor text := coalesce(auth.uid()::text, 'SYSTEM');
begin
  if tg_op = 'INSERT' then
    insert into public.order_events (appointment_id, event, actor, detail)
    values (new.id, 'ORDER_PLACED', v_actor, jsonb_build_object('fulfillment', new.fulfillment_type, 'asap', new.is_asap));
    return new;
  end if;
  if new.status is distinct from old.status then
    insert into public.order_events (appointment_id, event, actor, detail)
    values (new.id, 'ORDER_' || new.status, v_actor,
            jsonb_build_object('from', old.status, 'cancelled_by', new.cancelled_by, 'note', new.response_note));
  end if;
  if old.ready_at is null and new.ready_at is not null then
    insert into public.order_events (appointment_id, event, actor) values (new.id, 'ORDER_PACKED', v_actor);
  end if;
  if old.cash_collected_at is null and new.cash_collected_at is not null then
    insert into public.order_events (appointment_id, event, actor, detail)
    values (new.id, 'CASH_COLLECTED', v_actor, jsonb_build_object('amount', new.cash_collected_amount));
  end if;
  if old.cash_settled_at is null and new.cash_settled_at is not null then
    insert into public.order_events (appointment_id, event, actor) values (new.id, 'CASH_SETTLED', v_actor);
  end if;
  return new;
end $function$
;

CREATE OR REPLACE FUNCTION public.tg_queue_tokens_assign_day_number()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  new.business_date := public.stryt_business_date(coalesce(new.created_at, now()));
  new.day_no := public.assign_daily_customer_number(new.business_id, new.business_date, new.customer_user_id);
  return new;
end
$function$
;

CREATE OR REPLACE FUNCTION public.tg_restock_on_order_end()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare r record;
begin
  for r in select ai.catalog_item_id, ai.quantity from public.appointment_items ai where ai.appointment_id = new.id loop
    update public.catalog_items ci
       set quantity = coalesce(ci.quantity, 0) + r.quantity,
           stock_status = case when coalesce(ci.quantity, 0) <= 0 and ci.stock_status = 'OUT_OF_STOCK' then 'IN_STOCK' else ci.stock_status end
     where ci.id::text = r.catalog_item_id and ci.inventory_type = 'FINITE';
  end loop;
  return new;
end $function$
;

CREATE OR REPLACE FUNCTION public.tg_unassign_deliveries_on_access_end()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  r record;
  v_mgr text;
  v_inflight int := 0;
  v_returned int := 0;
begin
  if old.status is distinct from 'ACTIVE' or new.status not in ('REVOKED', 'EXPIRED', 'DENIED') then
    return new;
  end if;

  for r in
    select * from public.appointment_deliveries
     where business_id = new.business_id and agent_user_id = new.grantee_user_id
       and status in ('ASSIGNED', 'EN_ROUTE', 'ARRIVED')
     for update
  loop
    if r.status = 'ASSIGNED' then
      -- Not started: take it back, so the order returns to the dispatch list instead of waiting on someone who can't act.
      delete from public.handoff_attempts where delivery_id = r.id;
      delete from public.appointment_deliveries where id = r.id;
      v_returned := v_returned + 1;
      if r.batch_id is not null and not exists (
        select 1 from public.appointment_deliveries d where d.batch_id = r.batch_id and d.status in ('ASSIGNED','EN_ROUTE','ARRIVED')
      ) then
        update public.delivery_batches set status = 'CANCELLED', completed_at = now()
         where id = r.batch_id and status in ('PENDING_ACCEPTANCE','ACCEPTED','IN_PROGRESS');
      end if;
    else
      v_inflight := v_inflight + 1;
    end if;
  end loop;

  if v_returned + v_inflight > 0 then
    begin
      for v_mgr in select public.business_manager_ids(new.business_id) loop
        insert into public.notifications (user_id, type, title, body, deep_link, metadata, entity_type, entity_id)
        values (
          v_mgr, 'DELIVERY', 'A rider''s access ended',
          case when v_inflight > 0
               then v_inflight || ' delivery(ies) are still out with them — check the live board. ' || v_returned || ' not started were taken back.'
               else v_returned || ' delivery(ies) were taken back and need a new rider.' end,
          '/business/' || new.business_id || '/manage/appointments?tab=deliveries',
          jsonb_build_object('statusPill', 'Reassign', 'tone', 'warning', 'actions', jsonb_build_array('REASSIGN_DELIVERY')),
          'BUSINESS', new.business_id
        );
      end loop;
    exception when others then null; end;
  end if;

  return new;
end $function$
;

CREATE OR REPLACE FUNCTION public.trg_bulk_deal_pledge_check_target()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  perform public.check_bulk_deal_target_and_close(coalesce(new.deal_id, old.deal_id));
  return coalesce(new, old);
end
$function$
;

CREATE OR REPLACE FUNCTION public.try_lease_phone_login(p_user_id text, p_seconds integer DEFAULT 15)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_rows integer;
begin
  if coalesce(p_user_id, '') = '' then
    return false;
  end if;

  insert into public.phone_login_lease (user_id, leased_until)
  values (p_user_id, now() + make_interval(secs => greatest(p_seconds, 1)))
  on conflict (user_id) do update
    set leased_until = excluded.leased_until
    where public.phone_login_lease.leased_until < now();

  get diagnostics v_rows = row_count;
  return v_rows > 0;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.update_delivery_batch_position(p_batch_id text, p_lat double precision, p_lng double precision, p_accuracy double precision DEFAULT NULL::double precision, p_heading double precision DEFAULT NULL::double precision)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_uid text := auth.uid()::text;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;
  if p_lat < -90 or p_lat > 90 then raise exception 'INVALID_LATITUDE'; end if;
  if p_lng < -180 or p_lng > 180 then raise exception 'INVALID_LONGITUDE'; end if;
  if not exists (select 1 from public.delivery_batches
                  where id = p_batch_id and agent_user_id = v_uid and status in ('ACCEPTED','IN_PROGRESS')) then
    raise exception 'NOT_ALLOWED';
  end if;
  update public.delivery_batches
     set lat = p_lat, lng = p_lng, accuracy = p_accuracy, heading = p_heading, position_at = now()
   where id = p_batch_id and agent_user_id = v_uid and status in ('ACCEPTED','IN_PROGRESS')
     and (position_at is null or position_at < now() - interval '2 seconds');
end $function$
;

CREATE OR REPLACE FUNCTION public.update_delivery_batch_position(p_batch_id text, p_lat double precision, p_lng double precision, p_accuracy double precision DEFAULT NULL::double precision, p_heading double precision DEFAULT NULL::double precision, p_recorded_at timestamp with time zone DEFAULT NULL::timestamp with time zone, p_simulated boolean DEFAULT false)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid text := auth.uid()::text;
  v_batch public.delivery_batches%rowtype;
  v_client_time timestamptz := coalesce(p_recorded_at, now());
  v_delta_seconds double precision;
  v_delta_meters double precision;
  v_speed_kmh double precision;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;
  if p_lat < -90 or p_lat > 90 then raise exception 'INVALID_LATITUDE'; end if;
  if p_lng < -180 or p_lng > 180 then raise exception 'INVALID_LONGITUDE'; end if;

  select * into v_batch from public.delivery_batches
   where id = p_batch_id and agent_user_id = v_uid and status in ('ACCEPTED', 'IN_PROGRESS')
   for update;

  if not found then raise exception 'NOT_ALLOWED'; end if;

  if v_batch.lat is not null and v_batch.lng is not null and v_batch.position_at is not null then
    v_delta_seconds := extract(epoch from (v_client_time - v_batch.position_at));
    if v_delta_seconds > 1.5 then
      v_delta_meters := ST_Distance(
        ST_SetSRID(ST_MakePoint(v_batch.lng, v_batch.lat), 4326)::geography,
        ST_SetSRID(ST_MakePoint(p_lng, p_lat), 4326)::geography
      );
      v_speed_kmh := (v_delta_meters / v_delta_seconds) * 3.6;
      if v_speed_kmh > 130.0 and v_delta_meters > 250.0 then
        raise exception 'IMPLAUSIBLE_SPEED_DETECTED';
      end if;
    end if;
  end if;

  if v_batch.position_at is null or v_client_time >= v_batch.position_at then
    update public.delivery_batches
       set lat = p_lat,
           lng = p_lng,
           accuracy = p_accuracy,
           heading = p_heading,
           position_at = v_client_time
     where id = p_batch_id and agent_user_id = v_uid;
  end if;
end $function$
;

CREATE OR REPLACE FUNCTION public.update_delivery_position(p_delivery_id text, p_lat double precision, p_lng double precision, p_accuracy double precision DEFAULT NULL::double precision, p_heading double precision DEFAULT NULL::double precision)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid text := auth.uid()::text;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;
  if p_lat < -90  or p_lat > 90  then raise exception 'INVALID_LATITUDE';  end if;
  if p_lng < -180 or p_lng > 180 then raise exception 'INVALID_LONGITUDE'; end if;

  -- At most one write every 2 s per delivery: a client stuck in a loop can't hammer the table.
  update public.appointment_deliveries
     set lat = p_lat, lng = p_lng, heading = coalesce(p_heading, heading), position_at = now()
   where id = p_delivery_id
     and agent_user_id = v_uid
     and status in ('EN_ROUTE','ARRIVED')
     and (position_at is null or position_at < now() - interval '2 seconds');
end $function$
;

CREATE OR REPLACE FUNCTION public.update_delivery_position(p_delivery_id text, p_lat double precision, p_lng double precision, p_accuracy double precision DEFAULT NULL::double precision, p_heading double precision DEFAULT NULL::double precision, p_recorded_at timestamp with time zone DEFAULT NULL::timestamp with time zone, p_simulated boolean DEFAULT false)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid text := auth.uid()::text;
  v_row public.appointment_deliveries%rowtype;
  v_appt record;
  v_client_time timestamptz := coalesce(p_recorded_at, now());
  v_delta_seconds double precision;
  v_delta_meters double precision;
  v_speed_kmh double precision;
  v_dest_distance double precision;
  v_effective_accuracy double precision := coalesce(p_accuracy, 25.0);
  v_agent_name text;
  v_agent_phone text;
  v_agent_avatar text;
  v_biz_name text;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;
  if p_lat < -90 or p_lat > 90 then raise exception 'INVALID_LATITUDE'; end if;
  if p_lng < -180 or p_lng > 180 then raise exception 'INVALID_LONGITUDE'; end if;

  select * into v_row from public.appointment_deliveries where id = p_delivery_id for update;
  if not found then raise exception 'DELIVERY_NOT_FOUND'; end if;
  if v_row.agent_user_id is distinct from v_uid then raise exception 'NOT_AGENT'; end if;
  if v_row.status not in ('EN_ROUTE', 'ARRIVED') then return; end if;

  -- ── A. Teleportation / Implausible Speed Validation ──────────────────────────
  if v_row.lat is not null and v_row.lng is not null and v_row.position_at is not null then
    v_delta_seconds := extract(epoch from (v_client_time - v_row.position_at));
    
    -- Sub-second bursts: preserve historical log but throttle live table write
    if v_delta_seconds > 1.5 then
      v_delta_meters := ST_Distance(
        ST_SetSRID(ST_MakePoint(v_row.lng, v_row.lat), 4326)::geography,
        ST_SetSRID(ST_MakePoint(p_lng, p_lat), 4326)::geography
      );

      v_speed_kmh := (v_delta_meters / v_delta_seconds) * 3.6;

      -- Speed ceiling: 130 km/h over more than 250m displacement
      if v_speed_kmh > 130.0 and v_delta_meters > 250.0 then
        -- A table insert would be rolled back by the exception below. Log the
        -- rejection in Postgres logs instead of writing nonexistent columns.
        raise log 'LOCATION_TELEPORTATION_SUSPECTED delivery=% agent=% speed_kmh=%',
          p_delivery_id, v_uid, round(v_speed_kmh::numeric, 1);
        raise exception 'IMPLAUSIBLE_SPEED_DETECTED';
      end if;
    end if;
  end if;

  -- ── B. Historical Trail Logging (Always preserved for offline flushes) ───────
  begin
    insert into public.delivery_location_history (
      delivery_id, agent_user_id, lat, lng, accuracy, heading, speed, simulated, recorded_at
    ) values (
      p_delivery_id, v_uid, p_lat, p_lng, p_accuracy, p_heading,
      case when v_delta_seconds > 0 then (v_delta_meters / v_delta_seconds) else null end,
      p_simulated, v_client_time
    );
  exception when others then null; end;

  -- ── C. Out-of-Order Check: Live Position Only Updated If Monotonically Newer ─
  if v_row.position_at is null or v_client_time >= v_row.position_at then
    update public.appointment_deliveries
       set lat = p_lat,
           lng = p_lng,
           accuracy = coalesce(p_accuracy, accuracy),
           heading = coalesce(p_heading, heading),
           position_at = v_client_time
     where id = p_delivery_id;
  end if;

  -- ── D. Idempotent Arrival Geofence Detection (100m Drop-Off Zone) ───────────
  if v_row.status = 'EN_ROUTE' and v_row.arrival_notified_at is null then
    select a.customer_user_id, a.target_id, a.delivery_lat, a.delivery_lng
      into v_appt
      from public.appointments a
     where a.id = v_row.appointment_id;

    if v_appt.delivery_lat is not null and v_appt.delivery_lng is not null then
      v_dest_distance := ST_Distance(
        ST_SetSRID(ST_MakePoint(p_lng, p_lat), 4326)::geography,
        ST_SetSRID(ST_MakePoint(v_appt.delivery_lng, v_appt.delivery_lat), 4326)::geography
      );

      -- Conservative entry condition: distance + horizontal uncertainty <= 100 meters
      if (v_dest_distance + v_effective_accuracy) <= 100.0 then
        update public.appointment_deliveries
           set status = 'ARRIVED',
               arrival_notified_at = now(),
               arrived_at = coalesce(arrived_at, now())
         where id = p_delivery_id;

        -- Fetch sender info for push alert
        if v_appt.target_id is not null then
          select name into v_biz_name from public.businesses where id = v_appt.target_id;
        end if;
        if v_row.agent_user_id is not null then
          v_agent_name := public.person_first_name(v_row.agent_user_id);
          select phone, avatar into v_agent_phone, v_agent_avatar from public.users where id = v_row.agent_user_id;
        end if;

        if v_appt.customer_user_id is not null then
          begin
            insert into public.notifications (user_id, type, title, body, deep_link, metadata)
            values (
              v_appt.customer_user_id,
              'DELIVERY',
              'Courier has arrived! 🛵',
              'Your delivery agent is outside. Share OTP ' || coalesce(v_row.handoff_code, '') || ' to receive your order.',
              '/appointments',
              jsonb_build_object(
                'deliveryId', p_delivery_id,
                'appointmentId', v_row.appointment_id,
                'handoffCode', v_row.handoff_code,
                'agentName', v_agent_name,
                'agentPhone', v_agent_phone,
                'avatarUrl', v_agent_avatar,
                'statusPill', 'Arrived',
                'tone', 'success',
                'actions', case when v_agent_phone is not null then jsonb_build_array('TRACK_DELIVERY', 'CALL_RIDER') else jsonb_build_array('TRACK_DELIVERY') end
              )
            );
          exception when others then null; end;
        end if;
      end if;
    end if;
  end if;
end $function$
;

CREATE OR REPLACE FUNCTION public.update_live_share(p_lat double precision, p_lng double precision, p_accuracy double precision DEFAULT NULL::double precision, p_heading double precision DEFAULT NULL::double precision)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_uid text := auth.uid()::text;
begin
  if v_uid is null then return; end if;
  update public.live_shares
    set lat = p_lat, lng = p_lng, accuracy = p_accuracy, heading = p_heading, updated_at = now()
    where sharer_user_id = v_uid and status = 'ACTIVE' and expires_at > now();
end $function$
;

CREATE OR REPLACE FUNCTION public.update_rating_avg()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NEW.ratee_type = 'BUSINESS' THEN
    UPDATE public.businesses SET
      rating_avg   = (SELECT ROUND(AVG(rating)::numeric, 1) FROM public.ratings WHERE ratee_type = 'BUSINESS' AND ratee_id = NEW.ratee_id),
      rating_count = (SELECT COUNT(*)                        FROM public.ratings WHERE ratee_type = 'BUSINESS' AND ratee_id = NEW.ratee_id)
    WHERE id = NEW.ratee_id;

  ELSIF NEW.ratee_type = 'PROVIDER' THEN
    UPDATE public.providers SET
      rating_avg   = (SELECT ROUND(AVG(rating)::numeric, 1) FROM public.ratings WHERE ratee_type = 'PROVIDER' AND ratee_id = NEW.ratee_id),
      rating_count = (SELECT COUNT(*)                        FROM public.ratings WHERE ratee_type = 'PROVIDER' AND ratee_id = NEW.ratee_id)
    WHERE id = NEW.ratee_id;

  ELSIF NEW.ratee_type = 'USER' THEN
    UPDATE public.users SET
      rating_avg   = (SELECT ROUND(AVG(rating)::numeric, 1) FROM public.ratings WHERE ratee_type = 'USER' AND ratee_id = NEW.ratee_id),
      rating_count = (SELECT COUNT(*)                        FROM public.ratings WHERE ratee_type = 'USER' AND ratee_id = NEW.ratee_id)
    WHERE id = NEW.ratee_id;
  END IF;

  RETURN NEW;
END;
$function$
;

CREATE OR REPLACE FUNCTION public.update_team_member_scopes(p_session_id uuid, p_scopes text[])
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid text := auth.uid()::text;
  v_scopes text[] := coalesce((select array_agg(distinct s) from unnest(p_scopes) as s
                                 where s in ('appointments','queue','catalog','leads','delivery','money','residents')), '{}');
  v_grantee text;
  v_biz_name text;
  v_biz_id text;
  v_meta jsonb;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;

  update public.business_access_sessions s
     set scopes = case when s.access_level = 'FULL'
       then array_remove(s.scopes, 'delivery') || case when 'delivery' = any(v_scopes) then array['delivery']::text[] else '{}'::text[] end
       else v_scopes end
    from public.businesses b
   where s.id = p_session_id and b.id = s.business_id and b.owner_user_id = v_uid
     and s.status = 'ACTIVE' and (s.expires_at is null or s.expires_at > now())
     and (s.access_level = 'FULL' or cardinality(v_scopes) > 0)
  returning s.grantee_user_id, b.name, b.id into v_grantee, v_biz_name, v_biz_id;
  if not found then raise exception 'NOT_ALLOWED'; end if;

  v_meta := jsonb_build_object(
    'businessId', v_biz_id,
    'businessName', coalesce(v_biz_name, 'a business'),
    'scopes', v_scopes,
    'statusPill', 'Access Updated',
    'tone', 'warning',
    'actions', jsonb_build_array('SWITCH_BUSINESS')
  );

  begin
    insert into public.notifications (
      user_id, type, title, body, deep_link, metadata, entity_type, entity_id
    ) values (
      v_grantee,
      'BUSINESS_ACCESS',
      'Access updated',
      'Your access to ' || coalesce(v_biz_name, 'a business') || ' was updated by the owner.',
      '/account/business-access',
      v_meta,
      'BUSINESS',
      v_biz_id
    );
  exception when others then null; end;
end $function$
;

CREATE OR REPLACE FUNCTION public.verify_business_password(p_business_id text, p_password text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare
  v_owner text;
  v_uid text := auth.uid()::text;
begin
  if v_uid is null then return false; end if;
  if p_business_id is null then
    v_owner := v_uid;
  else
    select owner_user_id into v_owner from public.businesses where id = p_business_id;
    -- Only the owner or someone they granted access to may even try, so a stranger can neither guess the password nor
    -- burn the owner's attempts (SEC-2).
    if v_owner is distinct from v_uid
       and not exists (select 1 from public.business_access_sessions s
                        where s.business_id = p_business_id and s.grantee_user_id = v_uid
                          and s.status = 'ACTIVE' and (s.expires_at is null or s.expires_at > now())) then
      return false;
    end if;
  end if;
  return public._verify_entity_password('business', v_owner, p_password);
end $function$
;

CREATE OR REPLACE FUNCTION public.verify_provider_password(p_provider_id text, p_password text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare
  v_owner text;
  v_uid text := auth.uid()::text;
begin
  if v_uid is null then return false; end if;
  if p_provider_id is null then
    v_owner := v_uid;
  else
    select user_id into v_owner from public.providers where id = p_provider_id;
    -- A provider profile has no delegated access, so only its owner may try (SEC-2).
    if v_owner is distinct from v_uid then return false; end if;
  end if;
  return public._verify_entity_password('provider', v_owner, p_password);
end $function$
;

CREATE OR REPLACE FUNCTION public.verify_seller_feature_disable()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_business boolean := tg_table_name = 'businesses';
  v_kind text := case when tg_table_name = 'businesses' then 'business' else 'provider' end;
  v_counts_before boolean;
  v_counts_after boolean;
begin
  if old.enabled_features is not distinct from new.enabled_features then return new; end if;

  -- Counted (FINITE) items need inventory, or residents on a business (a PG's beds).
  v_counts_before := 'inventory' = any(old.enabled_features) or (v_business and 'residents' = any(old.enabled_features));
  v_counts_after  := 'inventory' = any(new.enabled_features) or (v_business and 'residents' = any(new.enabled_features));
  if v_counts_before and not v_counts_after and exists (
    select 1 from public.catalog_items i where i.inventory_type = 'FINITE'
      and ((v_business and i.business_id = new.id) or (not v_business and i.provider_id = new.id))
  ) then
    raise exception 'Switch counted catalog items to always available before turning off stock tracking';
  end if;

  if 'leads' = any(old.enabled_features) and not ('leads' = any(new.enabled_features)) and exists (
    select 1 from public.proposals p join public.requests r on r.id = p.request_id
    where p.responder_type = v_kind and p.responder_entity_id = new.id and p.status = 'SUBMITTED' and r.status = 'OPEN'
  ) then
    raise exception 'Resolve open quotes before turning off customer requests and quotes';
  end if;

  return new;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.verify_switch_pin(p_pin text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare
  v_uid text := auth.uid()::text;
  v_hash text;
  v_attempt public.switch_pin_attempts%rowtype;
  v_matches boolean;
  v_max_attempts constant integer := 5;
  v_window constant interval := interval '15 minutes';
  v_dummy_hash constant text := '$2a$10$CXSUxhkNpnbyeflgDI/sMei3m6s9krMAI2wx72jT.YBXr.Agkk6H2';
begin
  if v_uid is null then return false; end if;
  select * into v_attempt from public.switch_pin_attempts where user_id = v_uid for update;
  if v_attempt.locked_until is not null and v_attempt.locked_until > now() then return false; end if;
  select switch_pin_hash into v_hash from public.users where id = v_uid;
  v_matches := crypt(coalesce(p_pin, ''), coalesce(v_hash, v_dummy_hash)) = coalesce(v_hash, v_dummy_hash);
  if v_hash is not null and v_matches then
    delete from public.switch_pin_attempts where user_id = v_uid;
    return true;
  end if;
  insert into public.switch_pin_attempts (user_id, fail_count, last_attempt_at, locked_until)
  values (v_uid, 1, now(), null)
  on conflict (user_id) do update
  set fail_count = case when switch_pin_attempts.last_attempt_at <= now() - v_window or switch_pin_attempts.locked_until is not null then 1 else switch_pin_attempts.fail_count + 1 end,
      last_attempt_at = now(),
      locked_until = case when (case when switch_pin_attempts.last_attempt_at <= now() - v_window or switch_pin_attempts.locked_until is not null then 1 else switch_pin_attempts.fail_count + 1 end) >= v_max_attempts then now() + v_window else null end;
  return false;
end
$function$
;

CREATE OR REPLACE FUNCTION public.withdraw_proposal(p_proposal_id text)
 RETURNS proposals
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid text := auth.uid()::text;
  v_proposal public.proposals%rowtype;
  v_request public.requests%rowtype;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;

  select * into v_proposal from public.proposals where id = p_proposal_id for update;
  if not found then raise exception 'PROPOSAL_NOT_FOUND'; end if;

  if v_proposal.responder_user_id is distinct from v_uid
     and not (v_proposal.responder_type = 'business' and public.has_business_scope(v_proposal.responder_entity_id, v_uid, 'leads'))
     and not (v_proposal.responder_type = 'provider' and exists(select 1 from public.providers p where p.id = v_proposal.responder_entity_id and p.user_id = v_uid))
     and not public.is_admin(v_uid) then
    raise exception 'NOT_YOUR_PROPOSAL';
  end if;

  if v_proposal.status <> 'SUBMITTED' then
    raise exception 'INVALID_TRANSITION';
  end if;

  select * into v_request from public.requests where id = v_proposal.request_id;
  if found and v_request.status <> 'OPEN' then
    raise exception 'REQUEST_NOT_OPEN';
  end if;

  update public.proposals set status = 'WITHDRAWN' where id = p_proposal_id;
  select * into v_proposal from public.proposals where id = p_proposal_id;
  return v_proposal;
end;
$function$
;


-- ════════════════════════════════════════════════════════════
-- Function EXECUTE grants (effective) (393)
-- ════════════════════════════════════════════════════════════

GRANT EXECUTE ON FUNCTION public._award_agreement_points() TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public._award_first_business_review_points() TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public._award_leaderboard_points(p_user_id text, p_points integer) TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public._award_request_points() TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public._bulk_deal_close_internal(p_deal_id text, p_trigger text, p_outcome text) TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public._enforce_business_owner_limit() TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public._normalize_recovery_answer(p_answer text) TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public._user_blocks_exists(p_a text, p_b text) TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public._validate_recovery_question(p_kind text, p_question_id text, p_question_text text) TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public._verify_entity_password(p_kind text, p_owner_user_id text, p_password text) TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public._verify_entity_recovery_answer(p_kind text, p_owner_user_id text, p_answer text) TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public.accept_delivery_batch(p_batch_id text, p_stop_order text[]) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.accept_proposal(p_proposal_id text) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.accept_proposal_at_price(p_proposal_id text, p_final_price integer) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.accept_proposal_counter(p_proposal_id text, p_counter_id text) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.admin_cancel_request(p_id text) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.admin_delete_comment(p_id text) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.admin_delete_post(p_id text) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.admin_delivery_overview() TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.admin_moderation_remove(p_target_type text, p_target_id text) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.admin_moderation_restore(p_target_type text, p_target_id text) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.admin_recent_users() TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.admin_resolve_agreement_dispute(p_id text, p_resolution text) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.admin_search_users(term text) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.admin_suspend_user(p_user_id text, p_reason text) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.admin_unsuspend_user(p_user_id text) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.agreement_cancel(p_id text) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.agreement_claim_payment(p_id text, p_method text, p_amount integer, p_reference text) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.agreement_complete(p_id text) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.agreement_confirm(p_id text) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.agreement_confirm_payment(p_id text) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.agreement_create_tracking_token(p_id text) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.agreement_dispute(p_id text, p_reason text) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.agreement_reject_payment(p_id text) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.agreement_start_work(p_id text) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.agreement_submit_review(p_id text) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.agreement_update_live_status(p_id text, p_status text, p_lat double precision, p_lng double precision) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.aliases_available(p_aliases text[]) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.analytics_access_sessions_aiu() TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public.analytics_actor_role(p_seller_type text, p_seller_id text) TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public.analytics_agreements_aiu() TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public.analytics_appointments_aiu() TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public.analytics_businesses_aiu() TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public.analytics_community_posts_ai() TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public.analytics_conversations_ai() TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public.analytics_deliveries_aiu() TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public.analytics_minutes_since(p_from timestamp with time zone) TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public.analytics_proposals_ai() TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public.analytics_providers_aiu() TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public.analytics_queue_tokens_aiu() TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public.analytics_ratings_ai() TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public.analytics_requests_ai() TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public.appointment_accept_with_eta(p_id text, p_eta_text text) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.appointment_claim_payment(p_id text, p_method text, p_amount numeric, p_reference text, p_client_claim_id uuid) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.appointment_confirm_payment(p_id text) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.appointment_create(p_target_type text, p_target_id text, p_scheduled_for timestamp with time zone, p_date_label text, p_time_label text, p_notes text, p_photo_url text, p_package_id text, p_package_name text, p_package_price numeric, p_items jsonb, p_fulfillment_type text, p_delivery_address_line text, p_delivery_lat double precision, p_delivery_lng double precision, p_requested_delivery_window text, p_party_size integer, p_target_package_key text, p_asap boolean) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.appointment_create_tracking_token(p_appointment_id text) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.appointment_create_walk_in(p_target_type text, p_target_id text, p_customer_name text, p_customer_phone text, p_scheduled_for timestamp with time zone, p_date_label text, p_time_label text, p_package_id text, p_package_name text, p_package_price numeric, p_items jsonb, p_party_size integer, p_target_package_key text) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.appointment_create_walk_in_payment(p_target_id text, p_package_name text, p_package_price numeric, p_method text, p_reference text, p_items jsonb, p_operation text, p_client_claim_id uuid) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.appointment_record_walk_in_payment(p_id text, p_method text, p_amount numeric, p_reference text) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.appointment_reject_payment(p_id text) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.appointment_set_unpaid_amount(p_id text, p_amount numeric) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.appointment_transition(p_id text, p_status text, p_response_note text) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.appointment_update_delivery_status(p_delivery_id text, p_status text, p_lat double precision, p_lng double precision) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.assign_daily_customer_number(p_target_id text, p_business_date date, p_customer_user_id text) TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public.assign_delivery(p_appointment_id text, p_agent_user_id text) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.assign_delivery_batch(p_appointment_ids text[], p_agent_user_id text) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.auth_user_id_by_phone(p_phone text) TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public.bind_native_push_token(p_token text, p_platform text) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.booked_slots(p_target_id text) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.bridge_rate_check(p_bucket text, p_key_hash text, p_limit integer, p_window interval) TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public.broadcast_new_listing(p_type text, p_id text) TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public.broadcast_offer_to_nearby(p_offer_id text, p_radius_km double precision) TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public.bulk_deal_close(p_deal_id text, p_outcome text) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.bulk_deal_delete(p_deal_id text) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.bulk_deal_extend(p_deal_id text, p_new_closes_at timestamp with time zone) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.bulk_deal_pledge_claim_deposit(p_deal_id text, p_method text, p_reference text) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.bulk_deal_pledge_confirm_deposit(p_deal_id text, p_pledger_user_id text) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.bulk_deal_pledge_join(p_deal_id text, p_quantity integer, p_notes text, p_delivery_address text) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.bulk_deal_pledge_leave(p_deal_id text) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.bulk_deal_pledge_reject_deposit(p_deal_id text, p_pledger_user_id text) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.bulk_deal_redemption_stats(p_deal_id text) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.bulk_deal_token_redeem(p_token_code text, p_business_id text) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.bulk_deal_tokens_for_deal(p_deal_id text) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.bump_business_metric(p_business_id text, p_metric text) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.bump_provider_views(p_provider_id text) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.bump_queue_line_changed() TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public.business_active_deliveries(p_business_id text) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.business_cash_outstanding(p_business_id text) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.business_cash_to_settle(p_business_id text) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.business_delivery_queue(p_business_id text) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.business_delivery_stats(p_business_id text, p_days integer) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.business_delivery_team(p_business_id text) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.business_login_attempt(p_login_id text, p_password text) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.business_manager_ids(p_business_id text) TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public.business_slot_capacities(p_business_id text) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.business_switch_package(p_business_id text, p_package_key text, p_reason text) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.businesses_nearby(in_lng double precision, in_lat double precision, in_radius_km double precision, in_category text, in_limit integer, in_offset integer, in_category_ids text[], in_sort text) TO anon, authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.can_comment_on_post(p_post_id text) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.can_manage_business(p_business_id text) TO anon, authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.can_manage_business_stories(p_business_id text) TO anon, authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.can_react_to_comment(p_comment_id text) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.can_read_business_notification(p_business_id text, p_type text, p_link text, p_metadata jsonb) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.cancel_customer_deletion() TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.cancel_delivery(p_delivery_id text, p_reason text, p_note text) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.cancel_expired_agreements() TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.catalog_item_adjust_quantity(p_id text, p_delta integer) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.category_counts_nearby(in_lng double precision, in_lat double precision, in_radius_km double precision) TO anon, authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.check_bulk_deal_target_and_close(p_deal_id text) TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public.check_self_vouch() TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.claim_customer_purge(p_request_id uuid) TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public.claim_first_admin(p_login_id text) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.claim_recent_notification_digest() TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.clear_entity_password(p_kind text, p_current_password text) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.clear_switch_pin(p_current_pin text) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.close_expired_bulk_deals() TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.close_expired_business_sessions() TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.close_expired_requests() TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.close_stale_queue_tokens() TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.comment_gate_reason(p_post_id text) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.community_comment_delete(p_id text) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.community_comment_set_pinned(p_id text, p_pinned boolean) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.community_comment_update(p_id text, p_body text) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.community_poll_close(p_id text) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.community_post_add_recommendation(p_post_id text, p_listing_type text, p_listing_id text, p_by_name text) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.community_post_delete(p_id text) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.community_post_hot_score(in_likes integer, in_comments integer, in_created_at timestamp with time zone) TO anon, authenticated, postgres, service_role, PUBLIC;

GRANT EXECUTE ON FUNCTION public.community_post_set_profile_visibility(p_id text, p_show boolean) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.community_post_set_resolved(p_id text, p_resolved boolean) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.community_post_update(p_id text, p_title text, p_body text, p_image text, p_media text[], p_image_alt text, p_last_seen text, p_reward text, p_pickup_note text, p_tagged_listing jsonb, p_clear_tagged_listing boolean, p_comment_policy text, p_hide_like_count boolean) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.community_posts_feed(in_lng double precision, in_lat double precision, in_radius_km double precision, in_limit integer, in_offset integer, in_type text, in_sort text, in_query text) TO anon, authenticated, postgres, service_role, PUBLIC;

GRANT EXECUTE ON FUNCTION public.community_posts_nearby(in_lng double precision, in_lat double precision, in_radius_km double precision, in_limit integer, in_offset integer) TO anon, authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.community_search_tsquery(p_q text) TO anon, authenticated, postgres, service_role, PUBLIC;

GRANT EXECUTE ON FUNCTION public.complete_merchant_order_action(p_id text, p_action text, p_eta_text text) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.confirm_handoff(p_delivery_id text, p_code text) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.consume_recent_notification_digest_push(p_user_id text, p_claim_id uuid) TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public.count_my_active_deliveries(p_business_id text) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.create_settlements_on_complete() TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public.custom_payment_confirm(p_id text) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.custom_payment_create(p_target_type text, p_target_id text, p_amount numeric, p_method text, p_note text, p_reference text) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.custom_payment_reject(p_id text) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.customer_onboarding(p_action text, p_payload jsonb) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.customer_ready_for_redelivery(p_appointment_id text) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.decide_business_session(p_session_id uuid, p_approve boolean) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.decline_delivery_batch(p_batch_id text) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.decline_solo_delivery(p_delivery_id text) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.delete_business(p_business_id text) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.delivery_collect_cash(p_delivery_id text) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.delivery_mark_picked_up(p_delivery_id text) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.delivery_proof(p_delivery_id text) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.delivery_record_proof(p_delivery_id text, p_photo_url text, p_note text) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.derive_notification_scope() TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public.dismiss_business_package_mismatch(p_business_id text, p_category_signature text) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.distance_km(in_lng double precision, in_lat double precision, row_lng double precision, row_lat double precision) TO anon, authenticated, postgres, service_role, PUBLIC;

GRANT EXECUTE ON FUNCTION public.emergency_contact_add_by_identifier(p_identifier text) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.emit_event(p_name text, p_props jsonb, p_seller_type text, p_seller_id text, p_actor_role text) TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public.enforce_business_location_freeze() TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public.enforce_customer_daily_appointment_limit() TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public.enforce_emergency_contact_cap() TO anon, authenticated, postgres, service_role, PUBLIC;

GRANT EXECUTE ON FUNCTION public.enforce_manual_verification_decision() TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public.enforce_places_status_freeze() TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.enforce_proposal_responder_entity_owner() TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public.enforce_queue_cancel_rules() TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public.enforce_queue_open_on_join() TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public.enforce_queue_token_customer_update() TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public.enforce_role_privilege_guard() TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public.enforce_slot_capacity() TO anon, authenticated, postgres, service_role, PUBLIC;

GRANT EXECUTE ON FUNCTION public.enqueue_recent_notification_digest_pushes() TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public.escalate_overdue_delivery_orders() TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public.events_drop_internal() TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public.expire_stale_asap_orders() TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public.expire_stale_rows() TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public.expire_tokens_on_queue_close() TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public.filter_seller_lead_capture() TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public.finish_recent_notification_digest_push(p_user_id text, p_claim_id uuid, p_sent boolean) TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public.get_delivery_duty() TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.get_entity_recovery_question(p_kind text) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.get_leaderboard() TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.get_live_share(p_share_id text) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.get_nearby_user_ids(p_lat double precision, p_lng double precision, p_radius_km double precision) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.get_own_coords() TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.get_own_profile() TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.get_public_profile(target_id text) TO anon, authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.get_public_whatsapp(p_user_id text) TO anon, authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.get_shared_location(p_target text) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.get_tracking(p_token text) TO anon, authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.grant_business_access(p_business_id text, p_identifier text) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.grant_team_access(p_business_id text, p_identifier text, p_scopes text[]) TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public.grant_team_member_access(p_business_id text, p_identifier text, p_scopes text[]) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.group_buy_issue_tokens(p_request_id text, p_agreement_id text, p_business_id text, p_unit_price numeric, p_valid_until timestamp with time zone) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.group_buy_join(p_request_id text, p_quantity integer, p_notes text, p_delivery_address text) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.group_buy_leave(p_request_id text) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.group_buy_redemption_stats(p_agreement_id text) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.group_buy_token_redeem(p_token_code text) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.group_buy_tokens_for_agreement(p_agreement_id text) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.guard_appointment_state_columns() TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public.guard_business_upi_qr_path() TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public.guard_deal_status() TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public.guard_listing_contact() TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public.guard_listing_status() TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public.guard_moderation_columns() TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public.guard_moderation_columns_on_insert() TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public.guard_seller_catalog_inventory_mode() TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public.handle_new_auth_user() TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public.has_business_access(p_business_id text, p_uid text) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.has_business_full_access(p_business_id text, p_uid text) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.has_business_scope(p_business_id text, p_uid text, p_scope text) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.haversine_km(lat1 double precision, lng1 double precision, lat2 double precision, lng2 double precision) TO anon, authenticated, postgres, service_role, PUBLIC;

GRANT EXECUTE ON FUNCTION public.hide_after_reports() TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public.hook_before_user_created(event jsonb) TO postgres, service_role, supabase_auth_admin;

GRANT EXECUTE ON FUNCTION public.hook_send_sms_blocked(event jsonb) TO postgres, service_role, supabase_auth_admin;

GRANT EXECUTE ON FUNCTION public.hours_minutes(p_time text) TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public.hours_open_at(p_hours text, p_at timestamp with time zone) TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public.hours_range_hit(p_from integer, p_to integer, p_now integer, p_spill boolean) TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public.increment_stamp(p_card_id text, p_user_id text) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.is_admin() TO anon, authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.is_admin(p_user_id text) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.is_blocked_between(p_other_user_id text) TO anon, authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.is_entity_password_set(p_kind text) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.is_entity_recovery_set(p_kind text) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.is_society_admin(p_society_id uuid, p_user_id text) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.is_society_member(p_society_id uuid, p_user_id text) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.is_switch_pin_set() TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.log_admin_action() TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public.mark_order_ready(p_appointment_id text) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.mark_outstanding_paid(p_appointment_id text) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.marketplace_health(p_days integer) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.me_too_toggle(p_request_id text) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.my_business_access_scope(p_business_id text) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.my_business_access_status(p_business_id text) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.my_day_no_at(p_target_id text) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.my_delegated_business_password_status() TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.my_delegated_businesses() TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.my_deliveries() TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.my_delivery_progress(p_appointment_id text) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.my_duty_blockers() TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.my_engagement_summary() TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.my_live_share_recipients() TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.neighborhood_today(in_lat double precision, in_lng double precision, in_radius_m integer) TO anon, authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.new_handoff_code() TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public.new_order_code() TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public.notification_push_health() TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.notify_admins_business_pending() TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public.notify_agreement_confirm(p_agreement_id text, p_recipient_user_id text) TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public.notify_ended_polls() TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public.notify_on_agreement() TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public.notify_on_appointment_created() TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public.notify_on_appointment_status() TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public.notify_on_chat_message() TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public.notify_on_comment_mention() TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public.notify_on_comment_reaction() TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public.notify_on_nearby_alert() TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public.notify_on_post_comment() TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public.notify_on_post_like() TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public.notify_on_post_recommendation() TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public.notify_on_post_resolved() TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public.notify_on_proposal() TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public.notify_on_proposal_broadcast() TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public.notify_on_qna_answered() TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public.notify_on_qna_asked() TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.notify_on_queue_called() TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public.notify_on_queue_payment_status() TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.notify_on_rating() TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.notify_on_report_resolved() TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public.notify_on_request() TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public.notify_on_story_reaction() TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public.notify_saved_search_matches_business() TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public.notify_saved_search_matches_provider() TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public.notify_verification_decision_business() TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public.notify_verification_decision_provider() TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public.nudge_pending_asap_orders() TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public.on_queue_token_update() TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public.orphan_story_files(p_limit integer) TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public.orphan_verification_files(p_limit integer) TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public.person_first_name(p_uid text) TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public.pg_accept_stay_invite(p_resident_id uuid, p_invite_code text) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.pg_claim_rent_payment(p_due_id uuid, p_method text, p_reference text) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.pg_create_rent_due(p_resident_id uuid, p_billing_month text, p_title text, p_amount integer, p_due_date date) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.pg_create_ticket(p_resident_id uuid, p_category text, p_title text, p_description text) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.pg_decide_rent_payment(p_due_id uuid, p_action text, p_reason text) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.pg_decline_stay_invite(p_resident_id uuid) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.pg_generate_monthly_rent(p_business_id text, p_billing_month text, p_title text) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.pg_my_pending_invites() TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.pg_my_stays() TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.pg_update_resident_status(p_resident_id uuid, p_status text, p_move_out_date date) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.pg_update_ticket_status(p_ticket_id uuid, p_status text, p_resolution_note text) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.pg_upsert_resident(p_business_id text, p_resident_name text, p_resident_phone text, p_room_label text, p_monthly_rent integer, p_bed_label text, p_deposit_amount integer, p_due_day smallint, p_move_in_date date, p_catalog_item_id text, p_notes text, p_invite_alias text, p_resident_id uuid) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.preserve_listing_category_until_review() TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public.proposal_submit_counter(p_proposal_id text, p_amount numeric, p_message text) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.protect_business_owner() TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public.provider_leads(p_provider_id text) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.providers_nearby(in_lng double precision, in_lat double precision, in_radius_km double precision, in_category text, in_limit integer, in_offset integer, in_category_ids text[], in_sort text) TO anon, authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.purge_expired_stories() TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public.purge_old_rows() TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public.push_on_notification_insert() TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public.qna_to_lead() TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public.queue_token_create_walk_in(p_business_id text, p_customer_name text, p_party_size text) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.queue_waiting_line(p_business_ids text[]) TO anon, authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.quote_appointment_payment(p_id text) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.recompute_rating_aggregates() TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public.record_login_acceptance(p_version text, p_attempt_id uuid, p_user_agent text) TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public.record_terms_acceptance(p_version text, p_user_agent text) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.release_phone_login(p_user_id text) TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public.renew_location_share(p_requester text) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.reply_to_rating(p_rating_id text, p_reply text) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.request_content_check() TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public.request_location_share(p_owner text) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.request_payment_nudge(p_kind text, p_id text) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.require_seller_feature_on_insert() TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public.require_seller_proposal_feature() TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public.reschedule_appointment(p_original_id text, p_scheduled_for timestamp with time zone, p_date_label text, p_time_label text, p_notes text, p_photo_url text, p_package_id text, p_package_name text, p_package_price numeric) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.reserve_catalog_item(p_item_id text) TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public.reserve_catalog_items(p_items jsonb) TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public.reset_boost_reminder() TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public.reset_entity_password_via_recovery(p_kind text, p_answer text, p_new_password text) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.resolve_admin_email(p_login_id text) TO anon, authenticated, postgres, service_role, PUBLIC;

GRANT EXECUTE ON FUNCTION public.resolve_slot_capacity(p_target_type text, p_target_id text, p_package_id text) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.respond_location_share(p_requester text, p_approve boolean) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.respond_to_follow_request(p_requester_user_id text, p_accept boolean) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.review_listing_category_change(p_request_id uuid, p_approve boolean) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.revoke_business_session(p_session_id uuid) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.revoke_live_share_recipient(p_recipient_user_id text) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.revoke_location_share(p_requester text) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.revoke_my_shared_login_sessions() TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.rls_auto_enable() TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.search_businesses_nearby(in_q text, in_lng double precision, in_lat double precision, in_radius_km double precision, in_limit integer, in_offset integer) TO anon, authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.search_providers_nearby(in_q text, in_lng double precision, in_lat double precision, in_radius_km double precision, in_limit integer, in_offset integer) TO anon, authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.seller_content_visible(p_kind text, p_id text, p_feature text) TO anon, authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.seller_feature_enabled_for_write(p_kind text, p_id text, p_feature text) TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public.seller_plan_access(p_kind text, p_id text) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.seller_plan_admin(p_action text, p_data jsonb) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.seller_plan_tools(p_kind text, p_id text) TO anon, authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.seller_select_plan(p_kind text, p_id text, p_tier text, p_version uuid, p_days integer) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.seller_workflow(p_kind text, p_id text, p_action text, p_data jsonb) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.set_admin_login_id(p_new_id text) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.set_business_availability(p_business_id text, p_available_now boolean, p_available_until timestamp with time zone) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.set_business_login(p_business_id text, p_login_id text, p_password text, p_require_approval boolean, p_session_hours integer, p_enabled boolean, p_access_level text, p_scopes text[]) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.set_default_user_alias() TO anon, authenticated, postgres, service_role, PUBLIC;

GRANT EXECUTE ON FUNCTION public.set_delivery_duty(p_on_duty boolean) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.set_entity_password(p_kind text, p_new_password text, p_current_password text) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.set_entity_recovery(p_kind text, p_question_id text, p_question_text text, p_answer text, p_current_password text) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.set_personal_follow(p_target_user_id text, p_follow boolean) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.set_switch_pin(p_new_pin text, p_current_pin text) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.settle_agent_cash(p_business_id text, p_agent_user_id text) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.setup_entity_password_with_recovery(p_kind text, p_new_password text, p_question_id text, p_question_text text, p_answer text) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.start_live_share(p_lat double precision, p_lng double precision) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.stop_live_share() TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.stop_live_share(p_share_id text) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.stories_nearby(in_lng double precision, in_lat double precision, in_radius_km double precision, in_limit integer) TO anon, authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.stryt_business_date(p_at timestamp with time zone) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.suggest_business_login(p_business_id text) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.supersede_deleted_listing_category_changes() TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public.sweep_my_appointments() TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.sweep_stale_appointment_holds() TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.sweep_stale_appointments() TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public.sync_allow_comments_from_policy() TO anon, authenticated, postgres, service_role, PUBLIC;

GRANT EXECUTE ON FUNCTION public.sync_community_post_geom() TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public.sync_geom() TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public.sync_is_verified() TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public.sync_me_too_count() TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public.sync_post_comments_count() TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public.sync_post_likes_count() TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public.sync_request_me_too() TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.sync_request_proposal_count() TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public.sync_seller_features() TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public.sync_story_geom() TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public.tg_appointments_assign_day_number() TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public.tg_cancel_delivery_on_order_cancel() TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public.tg_complete_appointment_on_delivery() TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public.tg_delivery_batch_in_progress() TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public.tg_erase_batch_position() TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public.tg_erase_delivery_position() TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public.tg_guard_day_number_columns() TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public.tg_keep_registration_on_delete() TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public.tg_log_delivery_events() TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public.tg_log_order_events() TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public.tg_queue_tokens_assign_day_number() TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public.tg_restock_on_order_end() TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public.tg_unassign_deliveries_on_access_end() TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public.trg_bulk_deal_pledge_check_target() TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.try_lease_phone_login(p_user_id text, p_seconds integer) TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public.update_delivery_batch_position(p_batch_id text, p_lat double precision, p_lng double precision, p_accuracy double precision, p_heading double precision) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.update_delivery_batch_position(p_batch_id text, p_lat double precision, p_lng double precision, p_accuracy double precision, p_heading double precision, p_recorded_at timestamp with time zone, p_simulated boolean) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.update_delivery_position(p_delivery_id text, p_lat double precision, p_lng double precision, p_accuracy double precision, p_heading double precision) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.update_delivery_position(p_delivery_id text, p_lat double precision, p_lng double precision, p_accuracy double precision, p_heading double precision, p_recorded_at timestamp with time zone, p_simulated boolean) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.update_live_share(p_lat double precision, p_lng double precision, p_accuracy double precision, p_heading double precision) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.update_rating_avg() TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public.update_team_member_scopes(p_session_id uuid, p_scopes text[]) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.verify_business_password(p_business_id text, p_password text) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.verify_provider_password(p_provider_id text, p_password text) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.verify_seller_feature_disable() TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public.verify_switch_pin(p_pin text) TO authenticated, postgres, service_role;

GRANT EXECUTE ON FUNCTION public.withdraw_proposal(p_proposal_id text) TO authenticated, postgres, service_role;


-- ════════════════════════════════════════════════════════════
-- Triggers (218)
-- ════════════════════════════════════════════════════════════

CREATE TRIGGER on_auth_user_created AFTER INSERT OR UPDATE ON auth.users FOR EACH ROW EXECUTE FUNCTION handle_new_auth_user();

CREATE TRIGGER award_agreement_points AFTER UPDATE OF status ON agreements FOR EACH ROW EXECUTE FUNCTION _award_agreement_points();

CREATE TRIGGER trg_admin_audit_agreements AFTER UPDATE OF status ON agreements FOR EACH ROW WHEN (old.status IS DISTINCT FROM new.status) EXECUTE FUNCTION log_admin_action('status');

CREATE TRIGGER trg_analytics_agreements AFTER INSERT OR UPDATE OF status ON agreements FOR EACH ROW EXECUTE FUNCTION analytics_agreements_aiu();

CREATE TRIGGER trg_notify_agreement AFTER UPDATE ON agreements FOR EACH ROW EXECUTE FUNCTION notify_on_agreement();

CREATE TRIGGER trg_settlements AFTER UPDATE ON agreements FOR EACH ROW EXECUTE FUNCTION create_settlements_on_complete();

CREATE TRIGGER trg_analytics_deliveries AFTER INSERT OR UPDATE OF status, live_status, picked_up_at, agent_user_id ON appointment_deliveries FOR EACH ROW EXECUTE FUNCTION analytics_deliveries_aiu();

CREATE TRIGGER trg_complete_appointment_on_delivery AFTER UPDATE OF status ON appointment_deliveries FOR EACH ROW EXECUTE FUNCTION tg_complete_appointment_on_delivery();

CREATE TRIGGER trg_delivery_batch_in_progress AFTER UPDATE OF status ON appointment_deliveries FOR EACH ROW EXECUTE FUNCTION tg_delivery_batch_in_progress();

CREATE TRIGGER trg_erase_delivery_position BEFORE UPDATE OF status ON appointment_deliveries FOR EACH ROW WHEN ((new.status = ANY (ARRAY['DELIVERED'::text, 'CANCELLED'::text])) AND old.status IS DISTINCT FROM new.status) EXECUTE FUNCTION tg_erase_delivery_position();

CREATE TRIGGER trg_log_delivery_events_insdel AFTER INSERT OR DELETE ON appointment_deliveries FOR EACH ROW EXECUTE FUNCTION tg_log_delivery_events();

CREATE TRIGGER trg_log_delivery_events_upd AFTER UPDATE OF agent_user_id, status, picked_up_at, handoff_verified, proof_at ON appointment_deliveries FOR EACH ROW EXECUTE FUNCTION tg_log_delivery_events();

CREATE TRIGGER guard_new_blocked_appointment BEFORE INSERT ON appointments FOR EACH ROW EXECUTE FUNCTION private.guard_new_blocked_interaction();

CREATE TRIGGER seller_bookings_enabled BEFORE INSERT ON appointments FOR EACH ROW EXECUTE FUNCTION require_seller_feature_on_insert('bookings');

CREATE TRIGGER trg_analytics_appointments AFTER INSERT OR UPDATE OF status, ready_at, cash_collected_at ON appointments FOR EACH ROW EXECUTE FUNCTION analytics_appointments_aiu();

CREATE TRIGGER trg_cancel_delivery_on_order_cancel AFTER UPDATE OF status ON appointments FOR EACH ROW EXECUTE FUNCTION tg_cancel_delivery_on_order_cancel();

CREATE TRIGGER trg_customer_daily_appointment_limit BEFORE INSERT OR UPDATE OF customer_user_id, scheduled_for, status ON appointments FOR EACH ROW EXECUTE FUNCTION enforce_customer_daily_appointment_limit();

CREATE TRIGGER trg_enforce_slot_capacity BEFORE INSERT OR UPDATE ON appointments FOR EACH ROW EXECUTE FUNCTION enforce_slot_capacity();

CREATE TRIGGER trg_guard_appointment_state_columns BEFORE UPDATE ON appointments FOR EACH ROW EXECUTE FUNCTION guard_appointment_state_columns();

CREATE TRIGGER trg_guard_day_number_columns BEFORE UPDATE ON appointments FOR EACH ROW EXECUTE FUNCTION tg_guard_day_number_columns();

CREATE TRIGGER trg_log_order_events_ins AFTER INSERT ON appointments FOR EACH ROW EXECUTE FUNCTION tg_log_order_events();

CREATE TRIGGER trg_log_order_events_upd AFTER UPDATE OF status, ready_at, cash_collected_at, cash_settled_at ON appointments FOR EACH ROW EXECUTE FUNCTION tg_log_order_events();

CREATE TRIGGER trg_notify_appointment_created AFTER INSERT ON appointments FOR EACH ROW EXECUTE FUNCTION notify_on_appointment_created();

CREATE TRIGGER trg_notify_appointment_receipts AFTER INSERT OR UPDATE OF status ON appointments FOR EACH ROW EXECUTE FUNCTION private.notify_appointment_receipts();

CREATE TRIGGER trg_notify_appointment_status AFTER UPDATE ON appointments FOR EACH ROW WHEN (new.id IS DISTINCT FROM current_setting('stryt.reschedule_source'::text, true)) EXECUTE FUNCTION notify_on_appointment_status();

CREATE TRIGGER trg_restock_on_order_end AFTER UPDATE OF status ON appointments FOR EACH ROW WHEN ((new.status = ANY (ARRAY['CANCELLED'::text, 'REJECTED'::text])) AND (old.status = ANY (ARRAY['PENDING'::text, 'ACCEPTED'::text]))) EXECUTE FUNCTION tg_restock_on_order_end();

CREATE TRIGGER zz_assign_day_number BEFORE INSERT ON appointments FOR EACH ROW EXECUTE FUNCTION tg_appointments_assign_day_number();

CREATE TRIGGER zz_assignment_changed AFTER UPDATE OF status, scheduled_for, target_id ON appointments FOR EACH ROW EXECUTE FUNCTION stryt_plans.clear_assignment();

CREATE TRIGGER zz_plan_new_work BEFORE INSERT ON appointments FOR EACH ROW EXECUTE FUNCTION stryt_plans.guard_addition('bookings');

CREATE TRIGGER trg_admin_audit_bug_reports AFTER UPDATE OF status ON bug_reports FOR EACH ROW WHEN (old.status IS DISTINCT FROM new.status) EXECUTE FUNCTION log_admin_action('status');

CREATE TRIGGER trg_check_bulk_deal_target AFTER INSERT OR UPDATE OF quantity, deposit_status ON bulk_deal_pledges FOR EACH ROW EXECUTE FUNCTION trg_bulk_deal_pledge_check_target();

CREATE TRIGGER seller_bulk_deals_enabled BEFORE INSERT ON bulk_deals FOR EACH ROW EXECUTE FUNCTION require_seller_feature_on_insert('bulk_deals');

CREATE TRIGGER trg_content_check_bulk_deals AFTER INSERT OR UPDATE OF title, description ON bulk_deals FOR EACH ROW EXECUTE FUNCTION request_content_check('BULK_DEAL');

CREATE TRIGGER trg_guard_moderation_bulk_deals BEFORE UPDATE OF hidden_at, hidden_reason ON bulk_deals FOR EACH ROW EXECUTE FUNCTION guard_moderation_columns();

CREATE TRIGGER trg_guard_moderation_insert_bulk_deals BEFORE INSERT ON bulk_deals FOR EACH ROW EXECUTE FUNCTION guard_moderation_columns_on_insert();

CREATE TRIGGER zz_plan_new_work BEFORE INSERT ON bulk_deals FOR EACH ROW EXECUTE FUNCTION stryt_plans.guard_addition('bulk_deals');

CREATE TRIGGER seller_team_enabled BEFORE INSERT ON business_access_sessions FOR EACH ROW EXECUTE FUNCTION require_seller_feature_on_insert('team');

CREATE TRIGGER trg_analytics_access_sessions AFTER INSERT OR UPDATE OF status ON business_access_sessions FOR EACH ROW EXECUTE FUNCTION analytics_access_sessions_aiu();

CREATE TRIGGER trg_unassign_deliveries_on_access_end AFTER UPDATE OF status ON business_access_sessions FOR EACH ROW EXECUTE FUNCTION tg_unassign_deliveries_on_access_end();

CREATE TRIGGER zz_plan_seats BEFORE INSERT OR UPDATE OF status, business_id ON business_access_sessions FOR EACH ROW EXECUTE FUNCTION stryt_plans.guard_addition('team');

CREATE TRIGGER seller_business_portfolio_enabled BEFORE INSERT ON business_portfolio_items FOR EACH ROW EXECUTE FUNCTION require_seller_feature_on_insert('portfolio');

CREATE TRIGGER zz_plan_new_work BEFORE INSERT ON business_portfolio_items FOR EACH ROW EXECUTE FUNCTION stryt_plans.guard_addition('portfolio');

CREATE TRIGGER guard_new_blocked_qna BEFORE INSERT OR UPDATE OF answer ON business_qna FOR EACH ROW EXECUTE FUNCTION private.guard_new_blocked_interaction();

CREATE TRIGGER seller_qna_enabled BEFORE INSERT ON business_qna FOR EACH ROW EXECUTE FUNCTION require_seller_feature_on_insert('qna');

CREATE TRIGGER trg_notify_qna_answered AFTER UPDATE ON business_qna FOR EACH ROW EXECUTE FUNCTION notify_on_qna_answered();

CREATE TRIGGER trg_notify_qna_asked AFTER INSERT ON business_qna FOR EACH ROW EXECUTE FUNCTION notify_on_qna_asked();

CREATE TRIGGER trg_qna_lead AFTER INSERT ON business_qna FOR EACH ROW EXECUTE FUNCTION qna_to_lead();

CREATE TRIGGER zz_plan_new_work BEFORE INSERT ON business_qna FOR EACH ROW EXECUTE FUNCTION stryt_plans.guard_addition('qna');

CREATE TRIGGER businesses_geom BEFORE INSERT OR UPDATE ON businesses FOR EACH ROW EXECUTE FUNCTION sync_geom();

CREATE TRIGGER guard_business_upi_qr_path BEFORE INSERT OR UPDATE OF upi_qr_path ON businesses FOR EACH ROW EXECUTE FUNCTION guard_business_upi_qr_path();

CREATE TRIGGER keep_server_owned_columns BEFORE INSERT OR UPDATE ON businesses FOR EACH ROW EXECUTE FUNCTION private.keep_server_owned_columns();

CREATE TRIGGER preserve_business_category_until_review BEFORE UPDATE OF category_id, category_name, sub_category ON businesses FOR EACH ROW EXECUTE FUNCTION preserve_listing_category_until_review();

CREATE TRIGGER supersede_deleted_business_category_changes AFTER UPDATE OF deleted_at ON businesses FOR EACH ROW WHEN (old.deleted_at IS NULL AND new.deleted_at IS NOT NULL) EXECUTE FUNCTION supersede_deleted_listing_category_changes();

CREATE TRIGGER sync_business_seller_features BEFORE INSERT OR UPDATE OF enabled_features, features_configured, bookings_enabled, delivery_enabled, fulfillment_capabilities ON businesses FOR EACH ROW EXECUTE FUNCTION sync_seller_features();

CREATE TRIGGER sync_businesses_verified BEFORE INSERT OR UPDATE ON businesses FOR EACH ROW EXECUTE FUNCTION sync_is_verified();

CREATE TRIGGER trg_admin_audit_businesses AFTER UPDATE OF status, location_review_status ON businesses FOR EACH ROW WHEN (old.status IS DISTINCT FROM new.status OR old.location_review_status IS DISTINCT FROM new.location_review_status) EXECUTE FUNCTION log_admin_action('status', 'location_review_status', 'lat', 'lng');

CREATE TRIGGER trg_analytics_businesses AFTER INSERT OR UPDATE OF verification_status ON businesses FOR EACH ROW EXECUTE FUNCTION analytics_businesses_aiu();

CREATE TRIGGER trg_content_check_businesses AFTER INSERT OR UPDATE OF name, description ON businesses FOR EACH ROW EXECUTE FUNCTION request_content_check('BUSINESS');

CREATE TRIGGER trg_enforce_business_location_freeze BEFORE UPDATE ON businesses FOR EACH ROW EXECUTE FUNCTION enforce_business_location_freeze();

CREATE TRIGGER trg_enforce_business_owner_limit BEFORE INSERT OR UPDATE OF owner_user_id ON businesses FOR EACH ROW EXECUTE FUNCTION _enforce_business_owner_limit();

CREATE TRIGGER trg_enforce_verification_business BEFORE INSERT OR UPDATE ON businesses FOR EACH ROW EXECUTE FUNCTION enforce_manual_verification_decision();

CREATE TRIGGER trg_guard_listing_status BEFORE INSERT OR UPDATE OF status ON businesses FOR EACH ROW EXECUTE FUNCTION guard_listing_status();

CREATE TRIGGER trg_notify_admins_business_pending AFTER INSERT OR UPDATE OF status ON businesses FOR EACH ROW EXECUTE FUNCTION notify_admins_business_pending();

CREATE TRIGGER trg_notify_listing_submitted AFTER INSERT ON businesses FOR EACH ROW EXECUTE FUNCTION private.notify_listing_submitted();

CREATE TRIGGER trg_notify_saved_search_business AFTER INSERT OR UPDATE OF status ON businesses FOR EACH ROW EXECUTE FUNCTION notify_saved_search_matches_business();

CREATE TRIGGER trg_notify_verification_business AFTER UPDATE OF is_verified, verification_status ON businesses FOR EACH ROW EXECUTE FUNCTION notify_verification_decision_business();

CREATE TRIGGER trg_protect_business_owner BEFORE UPDATE ON businesses FOR EACH ROW EXECUTE FUNCTION protect_business_owner();

CREATE TRIGGER trg_reset_boost_reminder_business BEFORE UPDATE OF boosted_until ON businesses FOR EACH ROW EXECUTE FUNCTION reset_boost_reminder();

CREATE TRIGGER trg_validate_listing_contact BEFORE INSERT OR UPDATE OF phone, whatsapp ON businesses FOR EACH ROW EXECUTE FUNCTION guard_listing_contact();

CREATE TRIGGER verify_business_seller_feature_disable BEFORE UPDATE OF enabled_features ON businesses FOR EACH ROW EXECUTE FUNCTION verify_seller_feature_disable();

CREATE TRIGGER zz_cleanup_listing_privacy AFTER DELETE ON businesses FOR EACH ROW EXECUTE FUNCTION private.cleanup_listing_privacy_on_delete();

CREATE TRIGGER zz_plan_listing BEFORE INSERT OR UPDATE OF enabled_features, package_key, category_id, gallery ON businesses FOR EACH ROW EXECUTE FUNCTION stryt_plans.guard_addition('listing');

CREATE TRIGGER zz_start_free AFTER INSERT ON businesses FOR EACH ROW EXECUTE FUNCTION stryt_plans.start_free();

CREATE TRIGGER zz_sync_listing_privacy BEFORE INSERT OR UPDATE ON businesses FOR EACH ROW EXECUTE FUNCTION private.sync_listing_privacy();

CREATE TRIGGER guard_seller_catalog_inventory_delete BEFORE DELETE ON catalog_items FOR EACH ROW WHEN (old.inventory_type = 'FINITE'::text) EXECUTE FUNCTION guard_seller_catalog_inventory_mode();

CREATE TRIGGER guard_seller_catalog_inventory_mode BEFORE INSERT OR UPDATE OF inventory_type, business_id, provider_id ON catalog_items FOR EACH ROW EXECUTE FUNCTION guard_seller_catalog_inventory_mode();

CREATE TRIGGER seller_catalog_enabled BEFORE INSERT ON catalog_items FOR EACH ROW EXECUTE FUNCTION require_seller_feature_on_insert('catalog');

CREATE TRIGGER zz_plan_catalog BEFORE INSERT OR UPDATE OF inventory_type, business_id, provider_id ON catalog_items FOR EACH ROW EXECUTE FUNCTION stryt_plans.guard_addition('catalog');

CREATE TRIGGER zz_plan_stock BEFORE UPDATE OF quantity ON catalog_items FOR EACH ROW EXECUTE FUNCTION stryt_plans.guard_stock();

CREATE TRIGGER trg_guard_listing_status BEFORE INSERT OR UPDATE OF status ON categories FOR EACH ROW EXECUTE FUNCTION guard_listing_status();

CREATE TRIGGER trg_notify_comment_reaction AFTER INSERT ON comment_reactions FOR EACH ROW EXECUTE FUNCTION notify_on_comment_reaction();

CREATE TRIGGER aa_stamp_authorship BEFORE INSERT OR UPDATE ON community_posts FOR EACH ROW EXECUTE FUNCTION private.stamp_authorship();

CREATE TRIGGER seller_posts_enabled BEFORE INSERT ON community_posts FOR EACH ROW EXECUTE FUNCTION require_seller_feature_on_insert('posts');

CREATE TRIGGER trg_admin_audit_community_posts AFTER DELETE ON community_posts FOR EACH ROW EXECUTE FUNCTION log_admin_action();

CREATE TRIGGER trg_analytics_community_posts AFTER INSERT ON community_posts FOR EACH ROW EXECUTE FUNCTION analytics_community_posts_ai();

CREATE TRIGGER trg_content_check_community_posts AFTER INSERT OR UPDATE OF title, body ON community_posts FOR EACH ROW EXECUTE FUNCTION request_content_check('POST');

CREATE TRIGGER trg_guard_moderation_community_posts BEFORE UPDATE OF hidden_at, hidden_reason ON community_posts FOR EACH ROW EXECUTE FUNCTION guard_moderation_columns();

CREATE TRIGGER trg_guard_moderation_insert_community_posts BEFORE INSERT ON community_posts FOR EACH ROW EXECUTE FUNCTION guard_moderation_columns_on_insert();

CREATE TRIGGER trg_notify_nearby_alert AFTER INSERT ON community_posts FOR EACH ROW EXECUTE FUNCTION notify_on_nearby_alert();

CREATE TRIGGER trg_notify_post_recommendation AFTER UPDATE OF recommendations ON community_posts FOR EACH ROW EXECUTE FUNCTION notify_on_post_recommendation();

CREATE TRIGGER trg_notify_post_resolved AFTER UPDATE OF resolved ON community_posts FOR EACH ROW EXECUTE FUNCTION notify_on_post_resolved();

CREATE TRIGGER trg_sync_allow_comments BEFORE INSERT OR UPDATE OF comment_policy, allow_comments ON community_posts FOR EACH ROW EXECUTE FUNCTION sync_allow_comments_from_policy();

CREATE TRIGGER trg_sync_community_post_geom BEFORE INSERT OR UPDATE OF lat, lng ON community_posts FOR EACH ROW EXECUTE FUNCTION sync_community_post_geom();

CREATE TRIGGER zz_plan_new_work BEFORE INSERT ON community_posts FOR EACH ROW EXECUTE FUNCTION stryt_plans.guard_addition('posts');

CREATE TRIGGER guard_new_blocked_chat BEFORE INSERT ON conversations FOR EACH ROW EXECUTE FUNCTION private.guard_new_blocked_interaction();

CREATE TRIGGER record_team_chat_participant BEFORE INSERT OR UPDATE ON conversations FOR EACH ROW EXECUTE FUNCTION private.record_team_chat_participant();

CREATE TRIGGER trg_analytics_conversations AFTER INSERT ON conversations FOR EACH ROW EXECUTE FUNCTION analytics_conversations_ai();

CREATE TRIGGER seller_payments_enabled BEFORE INSERT ON custom_payments FOR EACH ROW EXECUTE FUNCTION require_seller_feature_on_insert('payments');

CREATE TRIGGER zz_plan_new_work BEFORE INSERT ON custom_payments FOR EACH ROW EXECUTE FUNCTION stryt_plans.guard_addition('payments');

CREATE TRIGGER trg_erase_batch_position BEFORE UPDATE OF status ON delivery_batches FOR EACH ROW WHEN ((new.status = ANY (ARRAY['COMPLETED'::text, 'CANCELLED'::text, 'DECLINED'::text])) AND old.status IS DISTINCT FROM new.status) EXECUTE FUNCTION tg_erase_batch_position();

CREATE TRIGGER trg_emergency_contact_cap BEFORE INSERT ON emergency_contacts FOR EACH ROW EXECUTE FUNCTION enforce_emergency_contact_cap();

CREATE TRIGGER trg_prevent_self_endorsement BEFORE INSERT OR UPDATE ON endorsements FOR EACH ROW EXECUTE FUNCTION check_self_vouch();

CREATE TRIGGER trg_events_drop_internal BEFORE INSERT ON events FOR EACH ROW EXECUTE FUNCTION events_drop_internal();

CREATE TRIGGER guard_follow_write BEFORE INSERT OR UPDATE OF follower_user_id, target_type, target_id ON follows FOR EACH ROW EXECUTE FUNCTION private.guard_follow_write();

CREATE TRIGGER check_single_lead_target BEFORE INSERT ON leads FOR EACH ROW EXECUTE FUNCTION private.require_single_lead_target();

CREATE TRIGGER filter_seller_lead_capture BEFORE INSERT ON leads FOR EACH ROW EXECUTE FUNCTION filter_seller_lead_capture();

CREATE TRIGGER guard_new_blocked_lead BEFORE INSERT ON leads FOR EACH ROW EXECUTE FUNCTION private.guard_new_blocked_interaction();

CREATE TRIGGER protect_lead_identities BEFORE UPDATE OF business_id, provider_id, from_user_id ON leads FOR EACH ROW EXECUTE FUNCTION private.protect_lead_identities();

CREATE TRIGGER zz_plan_new_work BEFORE INSERT ON leads FOR EACH ROW EXECUTE FUNCTION stryt_plans.guard_addition('leads');

CREATE TRIGGER tr_notify_on_chat_message AFTER INSERT ON messages FOR EACH ROW EXECUTE FUNCTION notify_on_chat_message();

CREATE TRIGGER distribute_business_notification AFTER INSERT ON notifications FOR EACH ROW EXECUTE FUNCTION private.distribute_business_notification();

CREATE TRIGGER tag_notification_console BEFORE INSERT ON notifications FOR EACH ROW EXECUTE FUNCTION private.tag_notification_console();

CREATE TRIGGER trg_derive_notification_scope BEFORE INSERT ON notifications FOR EACH ROW EXECUTE FUNCTION derive_notification_scope();

CREATE TRIGGER trg_push_on_notification AFTER INSERT ON notifications FOR EACH ROW EXECUTE FUNCTION push_on_notification_insert();

CREATE TRIGGER zz_plan_new_work BEFORE INSERT ON pg_residents FOR EACH ROW EXECUTE FUNCTION stryt_plans.guard_addition('residents');

CREATE TRIGGER places_geom BEFORE INSERT OR UPDATE ON places FOR EACH ROW EXECUTE FUNCTION sync_geom();

CREATE TRIGGER trg_admin_audit_places AFTER UPDATE OF status ON places FOR EACH ROW WHEN (old.status IS DISTINCT FROM new.status) EXECUTE FUNCTION log_admin_action('status');

CREATE TRIGGER trg_enforce_places_status_freeze BEFORE UPDATE ON places FOR EACH ROW EXECUTE FUNCTION enforce_places_status_freeze();

CREATE TRIGGER guard_poll_vote BEFORE INSERT OR UPDATE ON poll_votes FOR EACH ROW EXECUTE FUNCTION private.guard_poll_vote();

CREATE TRIGGER seller_provider_portfolio_enabled BEFORE INSERT ON portfolio_items FOR EACH ROW EXECUTE FUNCTION require_seller_feature_on_insert('portfolio');

CREATE TRIGGER zz_plan_new_work BEFORE INSERT ON portfolio_items FOR EACH ROW EXECUTE FUNCTION stryt_plans.guard_addition('portfolio');

CREATE TRIGGER aa_stamp_authorship BEFORE INSERT ON post_comments FOR EACH ROW EXECUTE FUNCTION private.stamp_authorship();

CREATE TRIGGER guard_blocked_comment BEFORE INSERT ON post_comments FOR EACH ROW EXECUTE FUNCTION private.guard_blocked_comment();

CREATE TRIGGER trg_content_check_post_comments AFTER INSERT OR UPDATE OF body ON post_comments FOR EACH ROW EXECUTE FUNCTION request_content_check('COMMENT');

CREATE TRIGGER trg_guard_moderation_insert_post_comments BEFORE INSERT ON post_comments FOR EACH ROW EXECUTE FUNCTION guard_moderation_columns_on_insert();

CREATE TRIGGER trg_guard_moderation_post_comments BEFORE UPDATE OF hidden_at, hidden_reason ON post_comments FOR EACH ROW EXECUTE FUNCTION guard_moderation_columns();

CREATE TRIGGER trg_notify_comment_mention AFTER INSERT ON post_comments FOR EACH ROW EXECUTE FUNCTION notify_on_comment_mention();

CREATE TRIGGER trg_notify_post_comment AFTER INSERT ON post_comments FOR EACH ROW EXECUTE FUNCTION notify_on_post_comment();

CREATE TRIGGER trg_sync_post_comments_count AFTER INSERT OR DELETE ON post_comments FOR EACH ROW EXECUTE FUNCTION sync_post_comments_count();

CREATE TRIGGER trg_notify_post_like AFTER INSERT ON post_likes FOR EACH ROW EXECUTE FUNCTION notify_on_post_like();

CREATE TRIGGER trg_sync_post_likes_count AFTER INSERT OR DELETE ON post_likes FOR EACH ROW EXECUTE FUNCTION sync_post_likes_count();

CREATE TRIGGER guard_new_blocked_proposal BEFORE INSERT ON proposals FOR EACH ROW EXECUTE FUNCTION private.guard_new_blocked_interaction();

CREATE TRIGGER require_seller_proposal_feature BEFORE INSERT OR UPDATE OF responder_type, responder_entity_id, responder_user_id ON proposals FOR EACH ROW EXECUTE FUNCTION require_seller_proposal_feature();

CREATE TRIGGER trg_analytics_proposals AFTER INSERT ON proposals FOR EACH ROW EXECUTE FUNCTION analytics_proposals_ai();

CREATE TRIGGER trg_guard_deal_status BEFORE INSERT OR UPDATE ON proposals FOR EACH ROW EXECUTE FUNCTION guard_deal_status();

CREATE TRIGGER trg_notify_proposal AFTER INSERT ON proposals FOR EACH ROW EXECUTE FUNCTION notify_on_proposal();

CREATE TRIGGER trg_notify_proposal_broadcast AFTER INSERT ON proposals FOR EACH ROW WHEN (new.broadcast_to_metoo = true) EXECUTE FUNCTION notify_on_proposal_broadcast();

CREATE TRIGGER trg_proposal_responder_entity_owner BEFORE INSERT OR UPDATE OF responder_type, responder_entity_id, responder_user_id ON proposals FOR EACH ROW EXECUTE FUNCTION enforce_proposal_responder_entity_owner();

CREATE TRIGGER trg_sync_request_proposal_count AFTER INSERT OR DELETE ON proposals FOR EACH ROW EXECUTE FUNCTION sync_request_proposal_count();

CREATE TRIGGER zz_plan_new_work BEFORE INSERT ON proposals FOR EACH ROW EXECUTE FUNCTION stryt_plans.guard_addition('leads');

CREATE TRIGGER keep_server_owned_columns BEFORE INSERT OR UPDATE ON providers FOR EACH ROW EXECUTE FUNCTION private.keep_server_owned_columns();

CREATE TRIGGER preserve_provider_category_until_review BEFORE UPDATE OF category_id, category_name, sub_category ON providers FOR EACH ROW EXECUTE FUNCTION preserve_listing_category_until_review();

CREATE TRIGGER providers_geom BEFORE INSERT OR UPDATE ON providers FOR EACH ROW EXECUTE FUNCTION sync_geom();

CREATE TRIGGER supersede_deleted_provider_category_changes AFTER UPDATE OF deleted_at ON providers FOR EACH ROW WHEN (old.deleted_at IS NULL AND new.deleted_at IS NOT NULL) EXECUTE FUNCTION supersede_deleted_listing_category_changes();

CREATE TRIGGER sync_provider_seller_features BEFORE INSERT OR UPDATE OF enabled_features, features_configured, bookings_enabled ON providers FOR EACH ROW EXECUTE FUNCTION sync_seller_features();

CREATE TRIGGER sync_providers_verified BEFORE INSERT OR UPDATE ON providers FOR EACH ROW EXECUTE FUNCTION sync_is_verified();

CREATE TRIGGER trg_admin_audit_providers AFTER UPDATE OF status ON providers FOR EACH ROW WHEN (old.status IS DISTINCT FROM new.status) EXECUTE FUNCTION log_admin_action('status');

CREATE TRIGGER trg_analytics_providers AFTER INSERT OR UPDATE OF verification_status ON providers FOR EACH ROW EXECUTE FUNCTION analytics_providers_aiu();

CREATE TRIGGER trg_content_check_providers AFTER INSERT OR UPDATE OF display_name, bio ON providers FOR EACH ROW EXECUTE FUNCTION request_content_check('PROVIDER');

CREATE TRIGGER trg_enforce_verification_provider BEFORE INSERT OR UPDATE ON providers FOR EACH ROW EXECUTE FUNCTION enforce_manual_verification_decision();

CREATE TRIGGER trg_guard_listing_status BEFORE INSERT OR UPDATE OF status ON providers FOR EACH ROW EXECUTE FUNCTION guard_listing_status();

CREATE TRIGGER trg_notify_listing_submitted AFTER INSERT ON providers FOR EACH ROW EXECUTE FUNCTION private.notify_listing_submitted();

CREATE TRIGGER trg_notify_saved_search_provider AFTER INSERT OR UPDATE OF status ON providers FOR EACH ROW EXECUTE FUNCTION notify_saved_search_matches_provider();

CREATE TRIGGER trg_notify_verification_provider AFTER UPDATE OF is_verified, verification_status ON providers FOR EACH ROW EXECUTE FUNCTION notify_verification_decision_provider();

CREATE TRIGGER trg_validate_listing_contact BEFORE INSERT OR UPDATE OF phone ON providers FOR EACH ROW EXECUTE FUNCTION guard_listing_contact();

CREATE TRIGGER verify_provider_seller_feature_disable BEFORE UPDATE OF enabled_features ON providers FOR EACH ROW EXECUTE FUNCTION verify_seller_feature_disable();

CREATE TRIGGER zz_cleanup_listing_privacy AFTER DELETE ON providers FOR EACH ROW EXECUTE FUNCTION private.cleanup_listing_privacy_on_delete();

CREATE TRIGGER zz_plan_listing BEFORE UPDATE OF enabled_features ON providers FOR EACH ROW EXECUTE FUNCTION stryt_plans.guard_addition('listing');

CREATE TRIGGER zz_start_free AFTER INSERT ON providers FOR EACH ROW EXECUTE FUNCTION stryt_plans.start_free();

CREATE TRIGGER zz_sync_listing_privacy BEFORE INSERT OR UPDATE ON providers FOR EACH ROW EXECUTE FUNCTION private.sync_listing_privacy();

CREATE TRIGGER trg_expire_on_queue_close AFTER UPDATE ON queue_settings FOR EACH ROW EXECUTE FUNCTION expire_tokens_on_queue_close();

CREATE TRIGGER aa_guard_queue_token_client_columns BEFORE INSERT OR UPDATE ON queue_tokens FOR EACH ROW EXECUTE FUNCTION private.guard_queue_token_client_columns();

CREATE TRIGGER guard_new_blocked_queue BEFORE INSERT ON queue_tokens FOR EACH ROW EXECUTE FUNCTION private.guard_new_blocked_interaction();

CREATE TRIGGER seller_queue_enabled BEFORE INSERT ON queue_tokens FOR EACH ROW EXECUTE FUNCTION require_seller_feature_on_insert('queue');

CREATE TRIGGER trg_analytics_queue_tokens AFTER INSERT OR UPDATE OF status ON queue_tokens FOR EACH ROW EXECUTE FUNCTION analytics_queue_tokens_aiu();

CREATE TRIGGER trg_enforce_queue_cancel BEFORE UPDATE ON queue_tokens FOR EACH ROW EXECUTE FUNCTION enforce_queue_cancel_rules();

CREATE TRIGGER trg_enforce_queue_open_on_join BEFORE INSERT ON queue_tokens FOR EACH ROW EXECUTE FUNCTION enforce_queue_open_on_join();

CREATE TRIGGER trg_enforce_queue_token_customer_update BEFORE UPDATE ON queue_tokens FOR EACH ROW EXECUTE FUNCTION enforce_queue_token_customer_update();

CREATE TRIGGER trg_guard_day_number_columns BEFORE UPDATE ON queue_tokens FOR EACH ROW EXECUTE FUNCTION tg_guard_day_number_columns();

CREATE TRIGGER trg_notify_queue_called AFTER UPDATE ON queue_tokens FOR EACH ROW EXECUTE FUNCTION notify_on_queue_called();

CREATE TRIGGER trg_notify_queue_payment_status AFTER UPDATE ON queue_tokens FOR EACH ROW EXECUTE FUNCTION notify_on_queue_payment_status();

CREATE TRIGGER trg_on_queue_token_update AFTER UPDATE ON queue_tokens FOR EACH ROW EXECUTE FUNCTION on_queue_token_update();

CREATE TRIGGER trg_queue_line_changed AFTER INSERT OR DELETE OR UPDATE OF status, party_size, business_id ON queue_tokens FOR EACH ROW EXECUTE FUNCTION bump_queue_line_changed();

CREATE TRIGGER zz_assign_day_number BEFORE INSERT ON queue_tokens FOR EACH ROW EXECUTE FUNCTION tg_queue_tokens_assign_day_number();

CREATE TRIGGER zz_plan_new_work BEFORE INSERT ON queue_tokens FOR EACH ROW EXECUTE FUNCTION stryt_plans.guard_addition('queue');

CREATE TRIGGER aa_guard_rating_write BEFORE INSERT OR UPDATE ON ratings FOR EACH ROW EXECUTE FUNCTION private.guard_rating_write();

CREATE TRIGGER award_first_business_review_points AFTER INSERT ON ratings FOR EACH ROW EXECUTE FUNCTION _award_first_business_review_points();

CREATE TRIGGER ratings_update_avg AFTER INSERT ON ratings FOR EACH ROW EXECUTE FUNCTION update_rating_avg();

CREATE TRIGGER trg_analytics_ratings AFTER INSERT ON ratings FOR EACH ROW EXECUTE FUNCTION analytics_ratings_ai();

CREATE TRIGGER trg_content_check_ratings AFTER INSERT OR UPDATE OF comment ON ratings FOR EACH ROW WHEN (COALESCE(new.comment, ''::text) <> ''::text) EXECUTE FUNCTION request_content_check('RATING');

CREATE TRIGGER trg_guard_moderation_insert_ratings BEFORE INSERT ON ratings FOR EACH ROW EXECUTE FUNCTION guard_moderation_columns_on_insert();

CREATE TRIGGER trg_guard_moderation_ratings BEFORE UPDATE OF hidden_at, hidden_reason ON ratings FOR EACH ROW EXECUTE FUNCTION guard_moderation_columns();

CREATE TRIGGER trg_notify_on_rating AFTER INSERT ON ratings FOR EACH ROW EXECUTE FUNCTION notify_on_rating();

CREATE TRIGGER trg_recompute_ratings AFTER INSERT OR DELETE OR UPDATE ON ratings FOR EACH ROW EXECUTE FUNCTION recompute_rating_aggregates();

CREATE TRIGGER trg_admin_audit_reports AFTER UPDATE OF status ON reports FOR EACH ROW WHEN (old.status IS DISTINCT FROM new.status) EXECUTE FUNCTION log_admin_action('status');

CREATE TRIGGER trg_hide_after_reports AFTER INSERT ON reports FOR EACH ROW EXECUTE FUNCTION hide_after_reports();

CREATE TRIGGER trg_notify_report_resolved AFTER UPDATE ON reports FOR EACH ROW EXECUTE FUNCTION notify_on_report_resolved();

CREATE TRIGGER me_too_count_trigger AFTER INSERT OR DELETE ON request_me_toos FOR EACH ROW EXECUTE FUNCTION sync_request_me_too();

CREATE TRIGGER award_request_points AFTER INSERT ON requests FOR EACH ROW EXECUTE FUNCTION _award_request_points();

CREATE TRIGGER keep_server_owned_columns BEFORE INSERT OR UPDATE ON requests FOR EACH ROW EXECUTE FUNCTION private.keep_server_owned_columns();

CREATE TRIGGER requests_geom BEFORE INSERT OR UPDATE ON requests FOR EACH ROW EXECUTE FUNCTION sync_geom();

CREATE TRIGGER trg_admin_audit_requests AFTER UPDATE OF status ON requests FOR EACH ROW WHEN (old.status IS DISTINCT FROM new.status) EXECUTE FUNCTION log_admin_action('status');

CREATE TRIGGER trg_analytics_requests AFTER INSERT ON requests FOR EACH ROW EXECUTE FUNCTION analytics_requests_ai();

CREATE TRIGGER trg_content_check_requests AFTER INSERT OR UPDATE OF title, description ON requests FOR EACH ROW EXECUTE FUNCTION request_content_check('REQUEST');

CREATE TRIGGER trg_guard_deal_status BEFORE INSERT OR UPDATE ON requests FOR EACH ROW EXECUTE FUNCTION guard_deal_status();

CREATE TRIGGER trg_guard_moderation_insert_requests BEFORE INSERT ON requests FOR EACH ROW EXECUTE FUNCTION guard_moderation_columns_on_insert();

CREATE TRIGGER trg_guard_moderation_requests BEFORE UPDATE OF hidden_at, hidden_reason ON requests FOR EACH ROW EXECUTE FUNCTION guard_moderation_columns();

CREATE TRIGGER trg_limit_request_posting BEFORE INSERT ON requests FOR EACH ROW EXECUTE FUNCTION private.limit_request_posting();

CREATE TRIGGER trg_notify_request AFTER INSERT ON requests FOR EACH ROW EXECUTE FUNCTION notify_on_request();

CREATE TRIGGER guard_spatial_ref_sys BEFORE INSERT OR DELETE OR UPDATE OR TRUNCATE ON spatial_ref_sys FOR EACH STATEMENT EXECUTE FUNCTION private.guard_spatial_ref_sys();

CREATE TRIGGER aa_stamp_authorship BEFORE INSERT OR UPDATE ON stories FOR EACH ROW EXECUTE FUNCTION private.stamp_authorship();

CREATE TRIGGER seller_stories_enabled BEFORE INSERT ON stories FOR EACH ROW EXECUTE FUNCTION require_seller_feature_on_insert('posts');

CREATE TRIGGER trg_content_check_stories AFTER INSERT OR UPDATE OF caption ON stories FOR EACH ROW WHEN (COALESCE(new.caption, ''::text) <> ''::text) EXECUTE FUNCTION request_content_check('STORY');

CREATE TRIGGER trg_guard_moderation_insert_stories BEFORE INSERT ON stories FOR EACH ROW EXECUTE FUNCTION guard_moderation_columns_on_insert();

CREATE TRIGGER trg_guard_moderation_stories BEFORE UPDATE OF hidden_at, hidden_reason ON stories FOR EACH ROW EXECUTE FUNCTION guard_moderation_columns();

CREATE TRIGGER trg_sync_story_geom BEFORE INSERT OR UPDATE ON stories FOR EACH ROW EXECUTE FUNCTION sync_story_geom();

CREATE TRIGGER zz_plan_new_work BEFORE INSERT ON stories FOR EACH ROW EXECUTE FUNCTION stryt_plans.guard_addition('posts');

CREATE TRIGGER trg_notify_story_reaction AFTER INSERT OR UPDATE ON story_views FOR EACH ROW EXECUTE FUNCTION notify_on_story_reaction();

CREATE TRIGGER trg_admin_audit_support_tickets AFTER UPDATE OF status ON support_tickets FOR EACH ROW WHEN (old.status IS DISTINCT FROM new.status) EXECUTE FUNCTION log_admin_action('status');

CREATE TRIGGER remove_blocked_follows AFTER INSERT ON user_blocks FOR EACH ROW EXECUTE FUNCTION private.remove_blocked_follows();

CREATE TRIGGER clear_deleted_customer_whatsapp BEFORE UPDATE OF customer_deleted_at, whatsapp, show_whatsapp_publicly, notif_digest_push ON users FOR EACH ROW EXECUTE FUNCTION private.clear_deleted_customer_whatsapp();

CREATE TRIGGER keep_server_owned_columns BEFORE INSERT OR UPDATE ON users FOR EACH ROW EXECUTE FUNCTION private.keep_server_owned_columns();

CREATE TRIGGER protect_login_phone BEFORE UPDATE OF phone ON users FOR EACH ROW EXECUTE FUNCTION private.protect_login_phone();

CREATE TRIGGER remove_deleted_customer_follow_requests AFTER UPDATE OF customer_deleted_at ON users FOR EACH ROW WHEN (old.customer_deleted_at IS NULL AND new.customer_deleted_at IS NOT NULL) EXECUTE FUNCTION private.remove_deleted_customer_follow_requests();

CREATE TRIGGER trg_enforce_role_privilege_guard BEFORE INSERT OR UPDATE ON users FOR EACH ROW EXECUTE FUNCTION enforce_role_privilege_guard();

CREATE TRIGGER trg_set_default_user_alias BEFORE INSERT ON users FOR EACH ROW EXECUTE FUNCTION set_default_user_alias();

CREATE TRIGGER users_keep_registration_on_delete AFTER UPDATE OF customer_deleted_at ON users FOR EACH ROW EXECUTE FUNCTION tg_keep_registration_on_delete();

CREATE TRIGGER trg_prevent_self_vouch BEFORE INSERT OR UPDATE ON vouches FOR EACH ROW EXECUTE FUNCTION check_self_vouch();


-- ════════════════════════════════════════════════════════════
-- Indexes (not backing a constraint) (223)
-- ════════════════════════════════════════════════════════════

CREATE INDEX account_appeals_owner_idx ON public.account_appeals USING btree (owner_user_id, created_at DESC);

CREATE INDEX account_appeals_status_idx ON public.account_appeals USING btree (status, created_at DESC);

CREATE INDEX admin_actions_admin_idx ON public.admin_actions USING btree (admin_user_id, created_at DESC);

CREATE INDEX admin_actions_created_idx ON public.admin_actions USING btree (created_at DESC);

CREATE INDEX admin_actions_target_idx ON public.admin_actions USING btree (target_type, target_id);

CREATE UNIQUE INDEX agreements_one_per_proposal ON public.agreements USING btree (proposal_id) WHERE (proposal_id IS NOT NULL);

CREATE UNIQUE INDEX agreements_one_per_request ON public.agreements USING btree (request_id) WHERE (request_id IS NOT NULL);

CREATE INDEX agreements_repeat_idx ON public.agreements USING btree (requester_user_id, responder_entity_id) WHERE (status = 'COMPLETED'::agreement_status);

CREATE INDEX agreements_request_idx ON public.agreements USING btree (request_id);

CREATE INDEX agreements_requester_idx ON public.agreements USING btree (requester_user_id);

CREATE INDEX agreements_responder_idx ON public.agreements USING btree (responder_user_id);

CREATE INDEX agreements_status_idx ON public.agreements USING btree (status);

CREATE INDEX agreements_tracking_token_idx ON public.agreements USING btree (tracking_token);

CREATE INDEX idx_agreements_responder_entity ON public.agreements USING btree (responder_entity_id) WHERE (responder_entity_id IS NOT NULL);

CREATE INDEX appointment_deliveries_agent_idx ON public.appointment_deliveries USING btree (agent_user_id);

CREATE INDEX appointment_deliveries_batch_idx ON public.appointment_deliveries USING btree (batch_id);

CREATE INDEX appointment_deliveries_business_idx ON public.appointment_deliveries USING btree (business_id);

CREATE UNIQUE INDEX appointment_deliveries_one_active ON public.appointment_deliveries USING btree (appointment_id) WHERE (status = ANY (ARRAY['ASSIGNED'::text, 'EN_ROUTE'::text, 'ARRIVED'::text]));

CREATE INDEX appointment_items_appointment_idx ON public.appointment_items USING btree (appointment_id);

CREATE INDEX appointment_items_catalog_item_idx ON public.appointment_items USING btree (catalog_item_id);

CREATE UNIQUE INDEX appointments_customer_client_claim_uidx ON public.appointments USING btree (customer_user_id, client_claim_id) WHERE (client_claim_id IS NOT NULL);

CREATE INDEX appointments_customer_idx ON public.appointments USING btree (customer_user_id);

CREATE UNIQUE INDEX appointments_order_code_uq ON public.appointments USING btree (order_code);

CREATE INDEX appointments_owner_idx ON public.appointments USING btree (target_owner_user_id);

CREATE INDEX appointments_repeat_idx ON public.appointments USING btree (customer_user_id, target_id) WHERE (status = 'COMPLETED'::text);

CREATE INDEX appointments_rescheduled_from_idx ON public.appointments USING btree (rescheduled_from);

CREATE INDEX appointments_slot_usage_idx ON public.appointments USING btree (target_id, scheduled_for) WHERE (status = ANY (ARRAY['PENDING'::text, 'ACCEPTED'::text]));

CREATE INDEX appointments_target_day_idx ON public.appointments USING btree (target_id, business_date, day_no);

CREATE INDEX appointments_target_idx ON public.appointments USING btree (target_id);

CREATE INDEX idx_appointments_cash_unsettled ON public.appointments USING btree (target_id) WHERE ((cash_collected_at IS NOT NULL) AND (cash_settled_at IS NULL));

CREATE INDEX idx_appointments_out_of_range ON public.appointments USING btree (target_id, scheduled_for) WHERE (is_out_of_range = true);

CREATE INDEX auth_bridge_attempts_lookup ON public.auth_bridge_attempts USING btree (bucket, key_hash, at DESC);

CREATE INDEX blocked_slots_target_idx ON public.blocked_slots USING btree (target_id, date);

CREATE INDEX blocked_slots_target_owner_idx ON public.blocked_slots USING btree (target_owner_user_id);

CREATE UNIQUE INDEX blocked_slots_unique_recurring ON public.blocked_slots USING btree (target_id, weekday, COALESCE(time_label, ''::text)) WHERE (recurring = true);

CREATE UNIQUE INDEX blocked_slots_unique_specific ON public.blocked_slots USING btree (target_id, date, COALESCE(time_label, ''::text)) WHERE (recurring = false);

CREATE INDEX bookmarks_user_idx ON public.bookmarks USING btree (user_id);

CREATE INDEX bug_reports_user_id_idx ON public.bug_reports USING btree (user_id);

CREATE INDEX bulk_deal_pledges_deal_idx ON public.bulk_deal_pledges USING btree (deal_id);

CREATE INDEX bulk_deal_pledges_user_idx ON public.bulk_deal_pledges USING btree (user_id);

CREATE INDEX bulk_deal_tokens_business_idx ON public.bulk_deal_tokens USING btree (business_id);

CREATE INDEX bulk_deal_tokens_holder_idx ON public.bulk_deal_tokens USING btree (holder_user_id);

CREATE INDEX bulk_deal_tokens_issuer_idx ON public.bulk_deal_tokens USING btree (issuer_user_id);

CREATE UNIQUE INDEX bulk_deal_tokens_one_per_holder ON public.bulk_deal_tokens USING btree (deal_id, holder_user_id);

CREATE INDEX bulk_deals_active_idx ON public.bulk_deals USING btree (status) WHERE (status = 'ACTIVE'::entity_status);

CREATE INDEX bulk_deals_business_idx ON public.bulk_deals USING btree (business_id);

CREATE INDEX bulk_deals_owner_idx ON public.bulk_deals USING btree (owner_user_id);

CREATE UNIQUE INDEX bas_open_named_grant_idx ON public.business_access_sessions USING btree (business_id, grantee_user_id) WHERE ((source = 'GRANT'::text) AND (status = ANY (ARRAY['PENDING'::text, 'ACTIVE'::text])));

CREATE UNIQUE INDEX bas_open_terminal_session_idx ON public.business_access_sessions USING btree (business_id, grantee_user_id, terminal_auth_session_id) WHERE ((source = 'SHARED_LOGIN'::text) AND (status = ANY (ARRAY['PENDING'::text, 'ACTIVE'::text])));

CREATE INDEX business_access_sessions_active_idx ON public.business_access_sessions USING btree (business_id) WHERE (status = 'ACTIVE'::text);

CREATE INDEX business_access_sessions_biz_status_idx ON public.business_access_sessions USING btree (business_id, status);

CREATE INDEX business_access_sessions_grantee_status_idx ON public.business_access_sessions USING btree (grantee_user_id, status);

CREATE INDEX business_login_attempts_by_idx ON public.business_login_attempts USING btree (attempted_by);

CREATE UNIQUE INDEX business_login_credentials_login_id_key ON public.business_login_credentials USING btree (lower(login_id));

CREATE INDEX business_packages_business_id_idx ON public.business_packages USING btree (business_id);

CREATE INDEX business_portfolio_business_idx ON public.business_portfolio_items USING btree (business_id, created_at DESC);

CREATE INDEX business_qna_asker_idx ON public.business_qna USING btree (asker_user_id);

CREATE INDEX qna_biz_idx ON public.business_qna USING btree (business_id, created_at DESC);

CREATE INDEX business_team_members_biz_idx ON public.business_team_members USING btree (business_id, created_at);

CREATE INDEX business_view_logs_biz_time ON public.business_view_logs USING btree (business_id, viewed_at);

CREATE INDEX businesses_category_idx ON public.businesses USING btree (category_id);

CREATE INDEX businesses_geom_idx ON public.businesses USING gist (geom);

CREATE INDEX businesses_location_review_pending_idx ON public.businesses USING btree (location_review_status) WHERE (location_review_status = 'PENDING'::text);

CREATE INDEX businesses_owner_idx ON public.businesses USING btree (owner_user_id);

CREATE UNIQUE INDEX idx_businesses_owner_submission ON public.businesses USING btree (owner_user_id, client_submission_id) WHERE ((client_submission_id IS NOT NULL) AND (status <> 'DELETED'::entity_status));

CREATE INDEX catalog_items_business_idx ON public.catalog_items USING btree (business_id);

CREATE INDEX catalog_items_provider_idx ON public.catalog_items USING btree (provider_id);

CREATE INDEX categories_parent_idx ON public.categories USING btree (parent_id);

CREATE INDEX client_errors_created_idx ON public.client_errors USING btree (created_at DESC);

CREATE INDEX client_errors_user_idx ON public.client_errors USING btree (user_id);

CREATE INDEX comment_reactions_user_idx ON public.comment_reactions USING btree (user_id);

CREATE INDEX community_posts_author_ref_idx ON public.community_posts USING btree (author_type, author_ref_id);

CREATE INDEX community_posts_author_user_idx ON public.community_posts USING btree (author_user_id);

CREATE INDEX community_posts_expires_at_idx ON public.community_posts USING btree (expires_at) WHERE (expires_at IS NOT NULL);

CREATE INDEX community_posts_geom_idx ON public.community_posts USING gist (geom);

CREATE INDEX community_posts_poll_ends_at_idx ON public.community_posts USING btree (poll_ends_at) WHERE (poll_ends_at IS NOT NULL);

CREATE INDEX community_posts_poll_pending_notify_idx ON public.community_posts USING btree (poll_ends_at) WHERE ((type = 'POLL'::text) AND (poll_ended_notified_at IS NULL));

CREATE INDEX community_posts_search_idx ON public.community_posts USING gin (to_tsvector('simple'::regconfig, ((((COALESCE(title, ''::text) || ' '::text) || COALESCE(body, ''::text)) || ' '::text) || COALESCE(author_name, ''::text))));

CREATE INDEX community_posts_type_created_idx ON public.community_posts USING btree (type, created_at DESC);

CREATE INDEX cp_created_idx ON public.community_posts USING btree (created_at DESC);

CREATE INDEX conv_a_idx ON public.conversations USING btree (participant_a, last_message_at DESC);

CREATE INDEX conv_b_idx ON public.conversations USING btree (participant_b, last_message_at DESC);

CREATE UNIQUE INDEX conversations_pair_subject_uidx ON public.conversations USING btree (participant_a, participant_b, COALESCE(subject_id, ''::text));

CREATE INDEX conversations_participant_a_idx ON public.conversations USING btree (participant_a);

CREATE INDEX conversations_participant_b_idx ON public.conversations USING btree (participant_b);

CREATE INDEX conversations_subject_owner_idx ON public.conversations USING btree (subject_owner_id, subject_type, subject_id) WHERE (subject_owner_id IS NOT NULL);

CREATE INDEX conversations_team_entity_idx ON public.conversations USING btree (team_entity_id) WHERE (team_entity_id IS NOT NULL);

CREATE INDEX conversations_unread_a_idx ON public.conversations USING btree (participant_a) WHERE has_unread_a;

CREATE INDEX conversations_unread_b_idx ON public.conversations USING btree (participant_b) WHERE has_unread_b;

CREATE INDEX custom_payments_owner_idx ON public.custom_payments USING btree (target_owner_user_id);

CREATE INDEX custom_payments_payer_idx ON public.custom_payments USING btree (payer_user_id);

CREATE INDEX custom_payments_pending_idx ON public.custom_payments USING btree (target_id) WHERE (status = 'PENDING_CONFIRM'::text);

CREATE INDEX custom_payments_target_idx ON public.custom_payments USING btree (target_id);

CREATE UNIQUE INDEX daily_customer_numbers_customer_uq ON public.daily_customer_numbers USING btree (target_id, business_date, customer_user_id) WHERE (customer_user_id IS NOT NULL);

CREATE INDEX delivery_batches_agent_idx ON public.delivery_batches USING btree (agent_user_id);

CREATE INDEX delivery_batches_business_idx ON public.delivery_batches USING btree (business_id);

CREATE INDEX idx_dlv_loc_hist_delivery ON public.delivery_location_history USING btree (delivery_id, recorded_at);

CREATE INDEX ec_owner_idx ON public.emergency_contacts USING btree (owner_user_id);

CREATE INDEX emergency_contacts_contact_user_idx ON public.emergency_contacts USING btree (contact_user_id);

CREATE INDEX endorsements_from_idx ON public.endorsements USING btree (from_user_id);

CREATE INDEX endorsements_provider_idx ON public.endorsements USING btree (provider_id, skill);

CREATE INDEX entity_password_attempts_window_idx ON public.entity_password_attempts USING btree (owner_user_id, kind, last_attempt_at DESC);

CREATE INDEX events_created_idx ON public.events USING btree (created_at DESC);

CREATE INDEX events_name_created_idx ON public.events USING btree (name, created_at DESC);

CREATE INDEX events_seller_name_created_idx ON public.events USING btree (seller_id, name, created_at DESC) WHERE (seller_id IS NOT NULL);

CREATE INDEX events_user_created_idx ON public.events USING btree (user_id, created_at DESC);

CREATE UNIQUE INDEX fcm_tokens_token_key ON public.fcm_tokens USING btree (token);

CREATE INDEX follow_requests_inbox_idx ON public.follow_requests USING btree (target_user_id, created_at DESC);

CREATE INDEX follows_follower_idx ON public.follows USING btree (follower_user_id);

CREATE INDEX follows_target_idx ON public.follows USING btree (target_type, target_id);

CREATE INDEX gate_passes_issued_by_idx ON public.gate_passes USING btree (issued_by_user_id);

CREATE INDEX idx_gate_passes_provider ON public.gate_passes USING btree (provider_user_id);

CREATE INDEX idx_gate_passes_society ON public.gate_passes USING btree (society_id);

CREATE INDEX group_buy_tokens_agreement_idx ON public.group_buy_tokens USING btree (agreement_id);

CREATE INDEX group_buy_tokens_holder_idx ON public.group_buy_tokens USING btree (holder_user_id);

CREATE INDEX group_buy_tokens_issuer_idx ON public.group_buy_tokens USING btree (issuer_user_id);

CREATE UNIQUE INDEX group_buy_tokens_one_per_holder ON public.group_buy_tokens USING btree (agreement_id, holder_user_id);

CREATE INDEX leads_biz_idx ON public.leads USING btree (business_id, created_at DESC);

CREATE INDEX leads_from_user_idx ON public.leads USING btree (from_user_id);

CREATE INDEX leads_prov_idx ON public.leads USING btree (provider_id, created_at DESC);

CREATE INDEX listing_category_business_history_idx ON public.listing_category_change_requests USING btree (business_id, requested_at DESC) WHERE (business_id IS NOT NULL);

CREATE UNIQUE INDEX listing_category_business_pending_idx ON public.listing_category_change_requests USING btree (business_id) WHERE ((status = 'PENDING'::text) AND (business_id IS NOT NULL));

CREATE INDEX listing_category_change_pending_idx ON public.listing_category_change_requests USING btree (requested_at) WHERE (status = 'PENDING'::text);

CREATE INDEX listing_category_provider_history_idx ON public.listing_category_change_requests USING btree (provider_id, requested_at DESC) WHERE (provider_id IS NOT NULL);

CREATE UNIQUE INDEX listing_category_provider_pending_idx ON public.listing_category_change_requests USING btree (provider_id) WHERE ((status = 'PENDING'::text) AND (provider_id IS NOT NULL));

CREATE INDEX lsr_recipient_idx ON public.live_share_recipients USING btree (recipient_user_id);

CREATE UNIQUE INDEX live_shares_one_active ON public.live_shares USING btree (sharer_user_id) WHERE (status = 'ACTIVE'::text);

CREATE INDEX lsg_owner_idx ON public.location_share_grants USING btree (owner_user_id, status);

CREATE INDEX lsg_requester_idx ON public.location_share_grants USING btree (requester_user_id, status);

CREATE INDEX messages_conversation_idx ON public.messages USING btree (conversation_id, created_at);

CREATE INDEX messages_entity_id_idx ON public.messages USING btree (entity_id) WHERE (entity_id IS NOT NULL);

CREATE INDEX messages_sender_idx ON public.messages USING btree (sender_id);

CREATE INDEX notif_scope_idx ON public.notifications USING btree (user_id, entity_type, entity_id, is_read);

CREATE INDEX notifications_user_idx ON public.notifications USING btree (user_id, created_at DESC);

CREATE INDEX offers_business_idx ON public.offers USING btree (business_id);

CREATE INDEX order_events_appointment_idx ON public.order_events USING btree (appointment_id, created_at);

CREATE INDEX pg_rent_dues_business_month_idx ON public.pg_rent_dues USING btree (business_id, billing_month, status);

CREATE INDEX pg_rent_dues_resident_idx ON public.pg_rent_dues USING btree (resident_id, billing_month DESC);

CREATE UNIQUE INDEX pg_residents_active_user_per_pg_uidx ON public.pg_residents USING btree (business_id, user_id) WHERE ((user_id IS NOT NULL) AND (status = ANY (ARRAY['ACTIVE'::text, 'NOTICE'::text])));

CREATE INDEX pg_residents_business_status_idx ON public.pg_residents USING btree (business_id, status, room_label);

CREATE UNIQUE INDEX pg_residents_invite_code_uidx ON public.pg_residents USING btree (upper(invite_code)) WHERE (invite_code IS NOT NULL);

CREATE INDEX pg_residents_phone_unlinked_idx ON public.pg_residents USING btree (resident_phone) WHERE ((user_id IS NULL) AND (status = ANY (ARRAY['ACTIVE'::text, 'NOTICE'::text])));

CREATE INDEX pg_residents_user_status_idx ON public.pg_residents USING btree (user_id, status) WHERE (user_id IS NOT NULL);

CREATE INDEX pg_tickets_business_status_idx ON public.pg_tickets USING btree (business_id, status, created_at DESC);

CREATE INDEX pg_tickets_resident_idx ON public.pg_tickets USING btree (resident_id, created_at DESC);

CREATE INDEX places_geom_idx ON public.places USING gist (geom);

CREATE INDEX places_status_pending_idx ON public.places USING btree (status) WHERE (status = 'PENDING'::entity_status);

CREATE INDEX places_submitted_by_idx ON public.places USING btree (submitted_by_user_id);

CREATE INDEX poll_votes_user_idx ON public.poll_votes USING btree (user_id);

CREATE INDEX portfolio_items_provider_idx ON public.portfolio_items USING btree (provider_id);

CREATE INDEX pc_post_idx ON public.post_comments USING btree (post_id, created_at);

CREATE INDEX post_comments_author_idx ON public.post_comments USING btree (author_user_id);

CREATE INDEX post_comments_parent_idx ON public.post_comments USING btree (parent_id) WHERE (parent_id IS NOT NULL);

CREATE INDEX post_comments_post_idx ON public.post_comments USING btree (post_id);

CREATE INDEX post_comments_post_pinned_idx ON public.post_comments USING btree (post_id, pinned_at DESC NULLS LAST, created_at);

CREATE INDEX post_likes_user_idx ON public.post_likes USING btree (user_id);

CREATE INDEX post_saves_user_idx ON public.post_saves USING btree (user_id, created_at DESC);

CREATE INDEX pro_payments_user_idx ON public.pro_payments USING btree (user_id);

CREATE INDEX profile_deletion_requests_user_idx ON public.profile_deletion_requests USING btree (user_id);

CREATE INDEX proposal_counters_proposal_idx ON public.proposal_counters USING btree (proposal_id);

CREATE UNIQUE INDEX idx_proposals_active_user ON public.proposals USING btree (request_id, responder_user_id) WHERE (status = 'SUBMITTED'::proposal_status);

CREATE INDEX proposals_request_idx ON public.proposals USING btree (request_id);

CREATE INDEX proposals_responder_entity_idx ON public.proposals USING btree (responder_entity_id) WHERE (responder_entity_id IS NOT NULL);

CREATE INDEX proposals_responder_idx ON public.proposals USING btree (responder_user_id);

CREATE INDEX pkg_provider_idx ON public.provider_packages USING btree (provider_id);

CREATE INDEX provider_view_logs_provider_viewed_idx ON public.provider_view_logs USING btree (provider_id, viewed_at);

CREATE UNIQUE INDEX idx_providers_one_per_user ON public.providers USING btree (user_id);

CREATE INDEX providers_category_idx ON public.providers USING btree (category_id);

CREATE INDEX providers_geom_idx ON public.providers USING gist (geom);

CREATE INDEX idx_push_user ON public.push_subscriptions USING btree (user_id);

CREATE INDEX qna_upvotes_qna_idx ON public.qna_upvotes USING btree (qna_id);

CREATE INDEX qna_upvotes_user_idx ON public.qna_upvotes USING btree (user_id);

CREATE INDEX queue_tokens_business_day_idx ON public.queue_tokens USING btree (business_id, business_date, day_no);

CREATE INDEX queue_tokens_business_status ON public.queue_tokens USING btree (business_id, status, created_at);

CREATE INDEX queue_tokens_customer_idx ON public.queue_tokens USING btree (customer_user_id);

CREATE INDEX queue_tokens_live_idx ON public.queue_tokens USING btree (business_id, status) WHERE (status = ANY (ARRAY['WAITING'::text, 'CALLED'::text]));

CREATE UNIQUE INDEX queue_tokens_one_active_per_biz ON public.queue_tokens USING btree (business_id, customer_user_id) WHERE (status = ANY (ARRAY['WAITING'::text, 'CALLED'::text]));

CREATE INDEX queue_tokens_repeat_idx ON public.queue_tokens USING btree (customer_user_id, business_id) WHERE (status = 'SERVED'::text);

CREATE UNIQUE INDEX ratings_one_per_agreement ON public.ratings USING btree (rater_user_id, agreement_id) WHERE (agreement_id IS NOT NULL);

CREATE UNIQUE INDEX ratings_one_plain_per_listing ON public.ratings USING btree (rater_user_id, ratee_type, ratee_id) WHERE (agreement_id IS NULL);

CREATE INDEX ratings_ratee_idx ON public.ratings USING btree (ratee_type, ratee_id);

CREATE INDEX ratings_rater_idx ON public.ratings USING btree (rater_user_id);

CREATE UNIQUE INDEX reports_one_open_per_reporter ON public.reports USING btree (reporter_user_id, target_type, target_id) WHERE ((reporter_user_id IS NOT NULL) AND (status = ANY (ARRAY['OPEN'::text, 'REVIEWING'::text])));

CREATE INDEX reports_reporter_idx ON public.reports USING btree (reporter_user_id);

CREATE INDEX reports_status_idx ON public.reports USING btree (status, created_at DESC);

CREATE INDEX reports_target_idx ON public.reports USING btree (target_type, target_id);

CREATE INDEX request_me_toos_user_idx ON public.request_me_toos USING btree (user_id);

CREATE INDEX requests_category_idx ON public.requests USING btree (category_id);

CREATE INDEX requests_expires_idx ON public.requests USING btree (expires_at) WHERE (status = 'OPEN'::request_status);

CREATE INDEX requests_geom_idx ON public.requests USING gist (geom);

CREATE INDEX requests_requester_idx ON public.requests USING btree (requester_user_id);

CREATE INDEX requests_status_idx ON public.requests USING btree (status);

CREATE INDEX saved_searches_user_idx ON public.saved_searches USING btree (user_id);

CREATE INDEX settlements_agreement_idx ON public.settlements USING btree (agreement_id);

CREATE INDEX settlements_user_idx ON public.settlements USING btree (user_id, created_at DESC);

CREATE INDEX settlements_with_user_idx ON public.settlements USING btree (with_user_id);

CREATE INDEX societies_admin_user_idx ON public.societies USING btree (admin_user_id);

CREATE INDEX idx_soc_members_society ON public.society_members USING btree (society_id);

CREATE INDEX idx_soc_members_user ON public.society_members USING btree (user_id);

CREATE INDEX stories_expires_idx ON public.stories USING btree (expires_at DESC);

CREATE INDEX stories_geom_idx ON public.stories USING gist (geom);

CREATE INDEX story_views_viewer_idx ON public.story_views USING btree (viewer_user_id);

CREATE INDEX idx_sublog_date ON public.subscription_logs USING btree (log_date);

CREATE INDEX idx_sublog_sub ON public.subscription_logs USING btree (subscription_id);

CREATE INDEX idx_sub_provider ON public.subscriptions USING btree (provider_user_id);

CREATE INDEX idx_sub_requester ON public.subscriptions USING btree (requester_user_id);

CREATE INDEX support_tickets_user_id_idx ON public.support_tickets USING btree (user_id);

CREATE UNIQUE INDEX terms_acceptances_login_attempt_unique ON public.terms_acceptances USING btree (user_id, login_attempt_id) WHERE (login_attempt_id IS NOT NULL);

CREATE INDEX terms_acceptances_user_idx ON public.terms_acceptances USING btree (user_id);

CREATE INDEX idx_tt_agreement ON public.tracking_tokens USING btree (agreement_id);

CREATE INDEX tracking_tokens_appointment_idx ON public.tracking_tokens USING btree (appointment_id);

CREATE INDEX user_blocks_blocked_idx ON public.user_blocks USING btree (blocked_user_id);

CREATE INDEX user_list_items_list_idx ON public.user_list_items USING btree (list_id);

CREATE INDEX user_lists_user_idx ON public.user_lists USING btree (user_id);

CREATE INDEX user_saved_coupons_offer_idx ON public.user_saved_coupons USING btree (offer_id);

CREATE INDEX user_saved_coupons_user_idx ON public.user_saved_coupons USING btree (user_id);

CREATE INDEX user_stamps_card_idx ON public.user_stamps USING btree (card_id);

CREATE UNIQUE INDEX users_admin_login_id_key ON public.users USING btree (admin_login_id) WHERE (admin_login_id IS NOT NULL);

CREATE INDEX users_alias_search_idx ON public.users USING btree (lower(alias));

CREATE UNIQUE INDEX users_alias_unique ON public.users USING btree (lower(alias)) WHERE ((alias IS NOT NULL) AND (alias <> ''::text));

CREATE INDEX users_society_idx ON public.users USING btree (society_id);

CREATE INDEX vouches_from_idx ON public.vouches USING btree (from_user_id);

CREATE INDEX vouches_provider_idx ON public.vouches USING btree (provider_id);


-- ════════════════════════════════════════════════════════════
-- Policies (public + storage) (223)
-- ════════════════════════════════════════════════════════════

CREATE POLICY insert_own_appeal ON public.account_appeals AS PERMISSIVE FOR INSERT TO PUBLIC
  WITH CHECK ((owner_user_id = (( SELECT auth.uid() AS uid))::text));

CREATE POLICY select_own_or_admin_appeal ON public.account_appeals AS PERMISSIVE FOR SELECT TO PUBLIC
  USING (((owner_user_id = (( SELECT auth.uid() AS uid))::text) OR (EXISTS ( SELECT 1
   FROM users u
  WHERE ((u.id = (( SELECT auth.uid() AS uid))::text) AND ((u.roles @> ARRAY['admin'::text]) OR (u.roles @> ARRAY['super_admin'::text])))))));

CREATE POLICY update_appeal_admin ON public.account_appeals AS PERMISSIVE FOR UPDATE TO PUBLIC
  USING ((EXISTS ( SELECT 1
   FROM users u
  WHERE ((u.id = (( SELECT auth.uid() AS uid))::text) AND ((u.roles @> ARRAY['admin'::text]) OR (u.roles @> ARRAY['super_admin'::text]))))));

CREATE POLICY account_suspensions_read ON public.account_suspensions AS PERMISSIVE FOR SELECT TO authenticated
  USING (((user_id = (( SELECT auth.uid() AS uid))::text) OR is_admin()));

CREATE POLICY admin_actions_admin_read ON public.admin_actions AS PERMISSIVE FOR SELECT TO authenticated
  USING (is_admin());

CREATE POLICY read_agreements ON public.agreements AS PERMISSIVE FOR SELECT TO authenticated
  USING (((( SELECT auth.uid() AS uid) IS NOT NULL) AND ((((( SELECT auth.uid() AS uid))::text = requester_user_id) OR ((( SELECT auth.uid() AS uid))::text = responder_user_id)) OR ((responder_entity_id IS NOT NULL) AND has_business_scope(responder_entity_id, (( SELECT auth.uid() AS uid))::text, 'leads'::text)) OR (EXISTS ( SELECT 1
   FROM users u
  WHERE ((u.id = (( SELECT auth.uid() AS uid))::text) AND (u.roles && ARRAY['admin'::text, 'super_admin'::text])))))));

CREATE POLICY appointment_deliveries_select ON public.appointment_deliveries AS PERMISSIVE FOR SELECT TO authenticated
  USING ((has_business_scope(business_id, (( SELECT auth.uid() AS uid))::text, 'delivery'::text) OR has_business_scope(business_id, (( SELECT auth.uid() AS uid))::text, 'appointments'::text) OR (agent_user_id = (( SELECT auth.uid() AS uid))::text)));

CREATE POLICY appointment_items_select ON public.appointment_items AS PERMISSIVE FOR SELECT TO PUBLIC
  USING ((EXISTS ( SELECT 1
   FROM appointments a
  WHERE ((a.id = appointment_items.appointment_id) AND (((( SELECT auth.uid() AS uid))::text = a.customer_user_id) OR ((( SELECT auth.uid() AS uid))::text = a.target_owner_user_id) OR ((a.target_type = 'BUSINESS'::text) AND has_business_scope(a.target_id, (( SELECT auth.uid() AS uid))::text, 'appointments'::text)))))));

CREATE POLICY appt_select ON public.appointments AS PERMISSIVE FOR SELECT TO PUBLIC
  USING ((((( SELECT auth.uid() AS uid))::text = customer_user_id) OR ((( SELECT auth.uid() AS uid))::text = target_owner_user_id) OR ((target_type = 'BUSINESS'::text) AND has_business_scope(target_id, (( SELECT auth.uid() AS uid))::text, 'appointments'::text))));

CREATE POLICY appt_update ON public.appointments AS PERMISSIVE FOR UPDATE TO PUBLIC
  USING ((((( SELECT auth.uid() AS uid))::text = target_owner_user_id) OR ((target_type = 'BUSINESS'::text) AND has_business_scope(target_id, (( SELECT auth.uid() AS uid))::text, 'appointments'::text))))
  WITH CHECK ((((( SELECT auth.uid() AS uid))::text = target_owner_user_id) OR ((target_type = 'BUSINESS'::text) AND has_business_scope(target_id, (( SELECT auth.uid() AS uid))::text, 'appointments'::text))));

CREATE POLICY blocked_slots_select ON public.blocked_slots AS PERMISSIVE FOR SELECT TO PUBLIC
  USING (true);

CREATE POLICY blocked_slots_write ON public.blocked_slots AS PERMISSIVE FOR ALL TO PUBLIC
  USING ((((( SELECT auth.uid() AS uid))::text = target_owner_user_id) OR ((target_type = 'BUSINESS'::text) AND has_business_scope(target_id, (( SELECT auth.uid() AS uid))::text, 'appointments'::text))))
  WITH CHECK ((((( SELECT auth.uid() AS uid))::text = target_owner_user_id) OR ((target_type = 'BUSINESS'::text) AND has_business_scope(target_id, (( SELECT auth.uid() AS uid))::text, 'appointments'::text))));

CREATE POLICY del_bm ON public.bookmarks AS PERMISSIVE FOR DELETE TO PUBLIC
  USING ((user_id = (( SELECT auth.uid() AS uid))::text));

CREATE POLICY ins_bm ON public.bookmarks AS PERMISSIVE FOR INSERT TO PUBLIC
  WITH CHECK ((user_id = (( SELECT auth.uid() AS uid))::text));

CREATE POLICY read_bm ON public.bookmarks AS PERMISSIVE FOR SELECT TO PUBLIC
  USING ((user_id = (( SELECT auth.uid() AS uid))::text));

CREATE POLICY read_boosts ON public.boosts AS PERMISSIVE FOR SELECT TO PUBLIC
  USING ((( SELECT auth.role() AS role) = 'authenticated'::text));

CREATE POLICY insert_bug_reports ON public.bug_reports AS PERMISSIVE FOR INSERT TO authenticated
  WITH CHECK (((user_id IS NULL) OR (user_id = (( SELECT auth.uid() AS uid))::text)));

CREATE POLICY select_bug_reports_admin ON public.bug_reports AS PERMISSIVE FOR SELECT TO PUBLIC
  USING ((EXISTS ( SELECT 1
   FROM users u
  WHERE ((u.id = (( SELECT auth.uid() AS uid))::text) AND ((u.roles @> ARRAY['admin'::text]) OR (u.roles @> ARRAY['super_admin'::text]))))));

CREATE POLICY update_bug_reports_admin ON public.bug_reports AS PERMISSIVE FOR UPDATE TO PUBLIC
  USING ((EXISTS ( SELECT 1
   FROM users u
  WHERE ((u.id = (( SELECT auth.uid() AS uid))::text) AND ((u.roles @> ARRAY['admin'::text]) OR (u.roles @> ARRAY['super_admin'::text]))))));

CREATE POLICY read_bulk_deal_pledges ON public.bulk_deal_pledges AS PERMISSIVE FOR SELECT TO authenticated
  USING (((user_id = (( SELECT auth.uid() AS uid))::text) OR (EXISTS ( SELECT 1
   FROM bulk_deals d
  WHERE ((d.id = bulk_deal_pledges.deal_id) AND has_business_access(d.business_id, (( SELECT auth.uid() AS uid))::text)))) OR is_admin((( SELECT auth.uid() AS uid))::text)));

CREATE POLICY read_bulk_deal_tokens ON public.bulk_deal_tokens AS PERMISSIVE FOR SELECT TO authenticated
  USING (((holder_user_id = (( SELECT auth.uid() AS uid))::text) OR (issuer_user_id = (( SELECT auth.uid() AS uid))::text) OR ((business_id IS NOT NULL) AND has_business_access(business_id, (( SELECT auth.uid() AS uid))::text)) OR is_admin((( SELECT auth.uid() AS uid))::text)));

CREATE POLICY read_bulk_deals ON public.bulk_deals AS PERMISSIVE FOR SELECT TO PUBLIC
  USING ((((status = 'ACTIVE'::entity_status) AND (hidden_at IS NULL)) OR (owner_user_id = (( SELECT auth.uid() AS uid))::text) OR is_admin()));

CREATE POLICY write_bulk_deals ON public.bulk_deals AS PERMISSIVE FOR ALL TO authenticated
  USING (((owner_user_id = (( SELECT auth.uid() AS uid))::text) OR has_business_scope(business_id, (( SELECT auth.uid() AS uid))::text, 'catalog'::text) OR is_admin()))
  WITH CHECK (((owner_user_id = (( SELECT auth.uid() AS uid))::text) OR has_business_scope(business_id, (( SELECT auth.uid() AS uid))::text, 'catalog'::text) OR is_admin()));

CREATE POLICY read_bas ON public.business_access_sessions AS PERMISSIVE FOR SELECT TO authenticated
  USING ((((grantee_user_id = (( SELECT auth.uid() AS uid))::text) AND private.business_session_available(source, terminal_auth_session_id, grantee_user_id)) OR (EXISTS ( SELECT 1
   FROM businesses b
  WHERE ((b.id = business_access_sessions.business_id) AND (b.owner_user_id = (( SELECT auth.uid() AS uid))::text))))));

CREATE POLICY blc_owner_select ON public.business_login_credentials AS PERMISSIVE FOR SELECT TO authenticated
  USING ((EXISTS ( SELECT 1
   FROM businesses b
  WHERE ((b.id = business_login_credentials.business_id) AND (b.owner_user_id = (( SELECT auth.uid() AS uid))::text)))));

CREATE POLICY "owner can manage their packages" ON public.business_packages AS PERMISSIVE FOR ALL TO PUBLIC
  USING ((EXISTS ( SELECT 1
   FROM businesses
  WHERE ((businesses.id = business_packages.business_id) AND (businesses.owner_user_id = (( SELECT auth.uid() AS uid))::text)))))
  WITH CHECK ((EXISTS ( SELECT 1
   FROM businesses
  WHERE ((businesses.id = business_packages.business_id) AND (businesses.owner_user_id = (( SELECT auth.uid() AS uid))::text)))));

CREATE POLICY "public can read business packages" ON public.business_packages AS PERMISSIVE FOR SELECT TO PUBLIC
  USING (true);

CREATE POLICY delegated_access_biz_portfolio ON public.business_portfolio_items AS PERMISSIVE FOR ALL TO PUBLIC
  USING ((has_business_scope(business_id, (( SELECT auth.uid() AS uid))::text, 'catalog'::text) OR (EXISTS ( SELECT 1
   FROM businesses b
  WHERE ((b.id = business_portfolio_items.business_id) AND (b.owner_user_id = (( SELECT auth.uid() AS uid))::text))))))
  WITH CHECK ((has_business_scope(business_id, (( SELECT auth.uid() AS uid))::text, 'catalog'::text) OR (EXISTS ( SELECT 1
   FROM businesses b
  WHERE ((b.id = business_portfolio_items.business_id) AND (b.owner_user_id = (( SELECT auth.uid() AS uid))::text))))));

CREATE POLICY read_business_portfolio ON public.business_portfolio_items AS PERMISSIVE FOR SELECT TO PUBLIC
  USING (true);

CREATE POLICY seller_business_portfolio_visible ON public.business_portfolio_items AS RESTRICTIVE FOR SELECT TO PUBLIC
  USING (seller_content_visible('business'::text, business_id, 'portfolio'::text));

CREATE POLICY delegated_access_qna ON public.business_qna AS PERMISSIVE FOR ALL TO PUBLIC
  USING (has_business_scope(business_id, (( SELECT auth.uid() AS uid))::text, 'leads'::text))
  WITH CHECK (has_business_scope(business_id, (( SELECT auth.uid() AS uid))::text, 'leads'::text));

CREATE POLICY ins_qna ON public.business_qna AS PERMISSIVE FOR INSERT TO PUBLIC
  WITH CHECK ((asker_user_id = (( SELECT auth.uid() AS uid))::text));

CREATE POLICY read_qna ON public.business_qna AS PERMISSIVE FOR SELECT TO PUBLIC
  USING (true);

CREATE POLICY seller_public_qna_visible ON public.business_qna AS RESTRICTIVE FOR SELECT TO PUBLIC
  USING (seller_content_visible('business'::text, business_id, 'qna'::text));

CREATE POLICY upd_qna ON public.business_qna AS PERMISSIVE FOR UPDATE TO PUBLIC
  USING (((EXISTS ( SELECT 1
   FROM businesses b
  WHERE ((b.id = business_qna.business_id) AND (b.owner_user_id = (( SELECT auth.uid() AS uid))::text)))) OR has_business_scope(business_id, (( SELECT auth.uid() AS uid))::text, 'leads'::text)))
  WITH CHECK (((EXISTS ( SELECT 1
   FROM businesses b
  WHERE ((b.id = business_qna.business_id) AND (b.owner_user_id = (( SELECT auth.uid() AS uid))::text)))) OR has_business_scope(business_id, (( SELECT auth.uid() AS uid))::text, 'leads'::text)));

CREATE POLICY owner_rw_team_members ON public.business_team_members AS PERMISSIVE FOR ALL TO PUBLIC
  USING ((EXISTS ( SELECT 1
   FROM businesses b
  WHERE ((b.id = business_team_members.business_id) AND (b.owner_user_id = (( SELECT auth.uid() AS uid))::text)))))
  WITH CHECK ((EXISTS ( SELECT 1
   FROM businesses b
  WHERE ((b.id = business_team_members.business_id) AND (b.owner_user_id = (( SELECT auth.uid() AS uid))::text)))));

CREATE POLICY view_logs_owner_select ON public.business_view_logs AS PERMISSIVE FOR SELECT TO PUBLIC
  USING ((business_id IN ( SELECT businesses.id
   FROM businesses
  WHERE (businesses.owner_user_id = (( SELECT auth.uid() AS uid))::text))));

CREATE POLICY admin_upd_businesses ON public.businesses AS PERMISSIVE FOR UPDATE TO PUBLIC
  USING (((EXISTS ( SELECT 1
   FROM users
  WHERE ((users.id = (( SELECT auth.uid() AS uid))::text) AND ('admin'::text = ANY (users.roles))))) OR (owner_user_id = (( SELECT auth.uid() AS uid))::text)))
  WITH CHECK (((EXISTS ( SELECT 1
   FROM users
  WHERE ((users.id = (( SELECT auth.uid() AS uid))::text) AND ('admin'::text = ANY (users.roles))))) OR (owner_user_id = (( SELECT auth.uid() AS uid))::text)));

CREATE POLICY del_businesses ON public.businesses AS PERMISSIVE FOR DELETE TO PUBLIC
  USING ((owner_user_id = (( SELECT auth.uid() AS uid))::text));

CREATE POLICY ins_businesses ON public.businesses AS PERMISSIVE FOR INSERT TO PUBLIC
  WITH CHECK ((owner_user_id = (( SELECT auth.uid() AS uid))::text));

CREATE POLICY read_businesses ON public.businesses AS PERMISSIVE FOR SELECT TO PUBLIC
  USING ((((status = 'ACTIVE'::entity_status) AND (owner_enabled = true) AND (deleted_at IS NULL)) OR (owner_user_id = (( SELECT auth.uid() AS uid))::text) OR is_admin()));

CREATE POLICY delegated_access_catalog ON public.catalog_items AS PERMISSIVE FOR ALL TO PUBLIC
  USING ((has_business_scope(business_id, (( SELECT auth.uid() AS uid))::text, 'catalog'::text) OR ((business_id IS NOT NULL) AND (EXISTS ( SELECT 1
   FROM businesses b
  WHERE ((b.id = catalog_items.business_id) AND (b.owner_user_id = (( SELECT auth.uid() AS uid))::text))))) OR ((provider_id IS NOT NULL) AND (EXISTS ( SELECT 1
   FROM providers p
  WHERE ((p.id = catalog_items.provider_id) AND (p.user_id = (( SELECT auth.uid() AS uid))::text)))))))
  WITH CHECK ((has_business_scope(business_id, (( SELECT auth.uid() AS uid))::text, 'catalog'::text) OR ((business_id IS NOT NULL) AND (EXISTS ( SELECT 1
   FROM businesses b
  WHERE ((b.id = catalog_items.business_id) AND (b.owner_user_id = (( SELECT auth.uid() AS uid))::text))))) OR ((provider_id IS NOT NULL) AND (EXISTS ( SELECT 1
   FROM providers p
  WHERE ((p.id = catalog_items.provider_id) AND (p.user_id = (( SELECT auth.uid() AS uid))::text)))))));

CREATE POLICY read_catalog_items ON public.catalog_items AS PERMISSIVE FOR SELECT TO PUBLIC
  USING (true);

CREATE POLICY seller_catalog_visible ON public.catalog_items AS RESTRICTIVE FOR SELECT TO PUBLIC
  USING ((((business_id IS NULL) OR seller_content_visible('business'::text, business_id, 'catalog'::text)) AND ((provider_id IS NULL) OR seller_content_visible('provider'::text, provider_id, 'catalog'::text))));

CREATE POLICY admin_upd_categories ON public.categories AS PERMISSIVE FOR UPDATE TO PUBLIC
  USING (((EXISTS ( SELECT 1
   FROM users
  WHERE ((users.id = (( SELECT auth.uid() AS uid))::text) AND ('admin'::text = ANY (users.roles))))) OR (EXISTS ( SELECT 1
   FROM users u
  WHERE ((u.id = (( SELECT auth.uid() AS uid))::text) AND ('admin'::text = ANY (u.roles)))))))
  WITH CHECK ((EXISTS ( SELECT 1
   FROM users
  WHERE ((users.id = (( SELECT auth.uid() AS uid))::text) AND ('admin'::text = ANY (users.roles))))));

CREATE POLICY ins_categories ON public.categories AS PERMISSIVE FOR INSERT TO PUBLIC
  WITH CHECK ((( SELECT auth.role() AS role) = 'authenticated'::text));

CREATE POLICY read_categories ON public.categories AS PERMISSIVE FOR SELECT TO PUBLIC
  USING (((status = 'ACTIVE'::entity_status) OR (EXISTS ( SELECT 1
   FROM users u
  WHERE ((u.id = (( SELECT auth.uid() AS uid))::text) AND ('admin'::text = ANY (u.roles)))))));

CREATE POLICY ce_admin_read ON public.client_errors AS PERMISSIVE FOR SELECT TO authenticated
  USING ((EXISTS ( SELECT 1
   FROM users a
  WHERE ((a.id = (( SELECT auth.uid() AS uid))::text) AND ((a.roles @> ARRAY['admin'::text]) OR (a.roles @> ARRAY['super_admin'::text]))))));

CREATE POLICY ce_insert ON public.client_errors AS PERMISSIVE FOR INSERT TO authenticated
  WITH CHECK ((user_id = (( SELECT auth.uid() AS uid))::text));

CREATE POLICY delete_own_comment_reaction ON public.comment_reactions AS PERMISSIVE FOR DELETE TO authenticated
  USING ((user_id = (( SELECT auth.uid() AS uid))::text));

CREATE POLICY insert_own_comment_reaction ON public.comment_reactions AS PERMISSIVE FOR INSERT TO authenticated
  WITH CHECK (((user_id = (( SELECT auth.uid() AS uid))::text) AND can_react_to_comment(comment_id)));

CREATE POLICY read_comment_reactions ON public.comment_reactions AS PERMISSIVE FOR SELECT TO PUBLIC
  USING (true);

CREATE POLICY update_own_comment_reaction ON public.comment_reactions AS PERMISSIVE FOR UPDATE TO authenticated
  USING ((user_id = (( SELECT auth.uid() AS uid))::text))
  WITH CHECK (((user_id = (( SELECT auth.uid() AS uid))::text) AND can_react_to_comment(comment_id)));

CREATE POLICY "Allow insert access to community_posts for authenticated" ON public.community_posts AS PERMISSIVE FOR INSERT TO PUBLIC
  WITH CHECK (((( SELECT auth.role() AS role) = 'authenticated'::text) AND (author_user_id = (( SELECT auth.uid() AS uid))::text)));

CREATE POLICY "Allow read access to community_posts for all" ON public.community_posts AS PERMISSIVE FOR SELECT TO PUBLIC
  USING (((NOT is_blocked_between(author_user_id)) AND ((hidden_at IS NULL) OR (author_user_id = (( SELECT auth.uid() AS uid))::text) OR ( SELECT is_admin() AS is_admin))));

CREATE POLICY del_own_community_posts ON public.community_posts AS PERMISSIVE FOR DELETE TO PUBLIC
  USING ((author_user_id = (( SELECT auth.uid() AS uid))::text));

CREATE POLICY seller_feed_posts_visible ON public.community_posts AS RESTRICTIVE FOR SELECT TO PUBLIC
  USING (seller_content_visible(author_type, author_ref_id, 'posts'::text));

CREATE POLICY ins_conversations ON public.conversations AS PERMISSIVE FOR INSERT TO PUBLIC
  WITH CHECK (((participant_a = (( SELECT auth.uid() AS uid))::text) OR (participant_b = (( SELECT auth.uid() AS uid))::text) OR ((( SELECT auth.role() AS role) = 'authenticated'::text) AND ((participant_a = (( SELECT auth.uid() AS uid))::text) OR (participant_b = (( SELECT auth.uid() AS uid))::text)))));

CREATE POLICY read_conversations ON public.conversations AS PERMISSIVE FOR SELECT TO PUBLIC
  USING (((participant_a = (( SELECT auth.uid() AS uid))::text) OR (participant_b = (( SELECT auth.uid() AS uid))::text) OR ((participant_a = (( SELECT auth.uid() AS uid))::text) OR (participant_b = (( SELECT auth.uid() AS uid))::text))));

CREATE POLICY upd_conversations ON public.conversations AS PERMISSIVE FOR UPDATE TO PUBLIC
  USING (((participant_a = (( SELECT auth.uid() AS uid))::text) OR (participant_b = (( SELECT auth.uid() AS uid))::text) OR ((participant_a = (( SELECT auth.uid() AS uid))::text) OR (participant_b = (( SELECT auth.uid() AS uid))::text))))
  WITH CHECK (((participant_a = (( SELECT auth.uid() AS uid))::text) OR (participant_b = (( SELECT auth.uid() AS uid))::text)));

CREATE POLICY select_custom_payments ON public.custom_payments AS PERMISSIVE FOR SELECT TO authenticated
  USING ((((( SELECT auth.uid() AS uid))::text = payer_user_id) OR ((( SELECT auth.uid() AS uid))::text = target_owner_user_id) OR ((target_type = 'BUSINESS'::text) AND has_business_scope(target_id, (( SELECT auth.uid() AS uid))::text, 'appointments'::text)) OR is_admin()));

CREATE POLICY onboarding_read_own ON public.customer_onboarding_state AS PERMISSIVE FOR SELECT TO authenticated
  USING ((user_id = (( SELECT auth.uid() AS uid))::text));

CREATE POLICY delivery_agent_duty_select ON public.delivery_agent_duty AS PERMISSIVE FOR SELECT TO authenticated
  USING (((user_id = (( SELECT auth.uid() AS uid))::text) OR (EXISTS ( SELECT 1
   FROM business_access_sessions s
  WHERE ((s.grantee_user_id = delivery_agent_duty.user_id) AND (s.status = 'ACTIVE'::text) AND ((s.expires_at IS NULL) OR (s.expires_at > now())) AND ('delivery'::text = ANY (s.scopes)) AND has_business_scope(s.business_id, (( SELECT auth.uid() AS uid))::text, 'appointments'::text))))));

CREATE POLICY delivery_batches_select ON public.delivery_batches AS PERMISSIVE FOR SELECT TO PUBLIC
  USING (((agent_user_id = (( SELECT auth.uid() AS uid))::text) OR has_business_scope(business_id, (( SELECT auth.uid() AS uid))::text, 'delivery'::text) OR has_business_scope(business_id, (( SELECT auth.uid() AS uid))::text, 'appointments'::text)));

CREATE POLICY dlv_loc_hist_select ON public.delivery_location_history AS PERMISSIVE FOR SELECT TO authenticated
  USING (((agent_user_id = (( SELECT auth.uid() AS uid))::text) OR (EXISTS ( SELECT 1
   FROM (appointment_deliveries ad
     JOIN appointments a ON ((a.id = ad.appointment_id)))
  WHERE ((ad.id = delivery_location_history.delivery_id) AND ((a.customer_user_id = (( SELECT auth.uid() AS uid))::text) OR has_business_scope(ad.business_id, (( SELECT auth.uid() AS uid))::text, 'appointments'::text)))))));

CREATE POLICY ec_owner_all ON public.emergency_contacts AS PERMISSIVE FOR ALL TO PUBLIC
  USING ((owner_user_id = (( SELECT auth.uid() AS uid))::text))
  WITH CHECK ((owner_user_id = (( SELECT auth.uid() AS uid))::text));

CREATE POLICY del_endorsements ON public.endorsements AS PERMISSIVE FOR DELETE TO PUBLIC
  USING ((from_user_id = (( SELECT auth.uid() AS uid))::text));

CREATE POLICY ins_endorsements ON public.endorsements AS PERMISSIVE FOR INSERT TO PUBLIC
  WITH CHECK (((from_user_id = (( SELECT auth.uid() AS uid))::text) AND (NOT (EXISTS ( SELECT 1
   FROM providers p
  WHERE ((p.id = endorsements.provider_id) AND (p.user_id = endorsements.from_user_id)))))));

CREATE POLICY read_endorsements ON public.endorsements AS PERMISSIVE FOR SELECT TO PUBLIC
  USING (true);

CREATE POLICY events_admin_read ON public.events AS PERMISSIVE FOR SELECT TO authenticated
  USING ((EXISTS ( SELECT 1
   FROM users a
  WHERE ((a.id = (( SELECT auth.uid() AS uid))::text) AND ((a.roles @> ARRAY['admin'::text]) OR (a.roles @> ARRAY['super_admin'::text]))))));

CREATE POLICY events_insert_guest ON public.events AS PERMISSIVE FOR INSERT TO anon
  WITH CHECK (((user_id IS NULL) AND (source = 'client'::text) AND (actor_role IS DISTINCT FROM 'system'::text)));

CREATE POLICY events_insert_own ON public.events AS PERMISSIVE FOR INSERT TO authenticated
  WITH CHECK (((user_id = (( SELECT auth.uid() AS uid))::text) AND (source = 'client'::text) AND (actor_role IS DISTINCT FROM 'system'::text)));

CREATE POLICY own_fcm_tokens ON public.fcm_tokens AS PERMISSIVE FOR ALL TO PUBLIC
  USING ((user_id = (( SELECT auth.uid() AS uid))::text))
  WITH CHECK ((user_id = (( SELECT auth.uid() AS uid))::text));

CREATE POLICY read_own_follow_requests ON public.follow_requests AS PERMISSIVE FOR SELECT TO authenticated
  USING ((((( SELECT auth.uid() AS uid))::text = requester_user_id) OR ((( SELECT auth.uid() AS uid))::text = target_user_id)));

CREATE POLICY del_follows ON public.follows AS PERMISSIVE FOR DELETE TO PUBLIC
  USING ((follower_user_id = (( SELECT auth.uid() AS uid))::text));

CREATE POLICY ins_follows ON public.follows AS PERMISSIVE FOR INSERT TO PUBLIC
  WITH CHECK ((follower_user_id = (( SELECT auth.uid() AS uid))::text));

CREATE POLICY read_followers_of_user ON public.follows AS PERMISSIVE FOR SELECT TO PUBLIC
  USING (((target_type = ANY (ARRAY['USER'::text, 'user'::text])) OR (follower_user_id = (( SELECT auth.uid() AS uid))::text)));

CREATE POLICY gp_read ON public.gate_passes AS PERMISSIVE FOR SELECT TO PUBLIC
  USING ((((( SELECT auth.uid() AS uid))::text = provider_user_id) OR ((( SELECT auth.uid() AS uid))::text = issued_by_user_id) OR ((( SELECT auth.uid() AS uid))::text = ( SELECT societies.admin_user_id
   FROM societies
  WHERE (societies.id = gate_passes.society_id)))));

CREATE POLICY read_group_buy_tokens ON public.group_buy_tokens AS PERMISSIVE FOR SELECT TO PUBLIC
  USING (((holder_user_id = (( SELECT auth.uid() AS uid))::text) OR (issuer_user_id = (( SELECT auth.uid() AS uid))::text) OR is_admin()));

CREATE POLICY owner_upd_leaderboard_points ON public.leaderboard_points AS PERMISSIVE FOR ALL TO PUBLIC
  USING ((user_id = (( SELECT auth.uid() AS uid))::text));

CREATE POLICY public_sel_leaderboard_points ON public.leaderboard_points AS PERMISSIVE FOR SELECT TO PUBLIC
  USING (true);

CREATE POLICY ins_leads ON public.leads AS PERMISSIVE FOR INSERT TO PUBLIC
  WITH CHECK (((( SELECT auth.uid() AS uid) IS NOT NULL) AND (from_user_id = (( SELECT auth.uid() AS uid))::text)));

CREATE POLICY read_leads ON public.leads AS PERMISSIVE FOR SELECT TO PUBLIC
  USING ((((business_id IS NOT NULL) AND (EXISTS ( SELECT 1
   FROM businesses b
  WHERE ((b.id = leads.business_id) AND (b.owner_user_id = (( SELECT auth.uid() AS uid))::text))))) OR ((provider_id IS NOT NULL) AND (EXISTS ( SELECT 1
   FROM providers p
  WHERE ((p.id = leads.provider_id) AND (p.user_id = (( SELECT auth.uid() AS uid))::text)))))));

CREATE POLICY seller_leads_visible ON public.leads AS RESTRICTIVE FOR SELECT TO PUBLIC
  USING ((((business_id IS NULL) OR seller_content_visible('business'::text, business_id, 'leads'::text)) AND ((provider_id IS NULL) OR seller_content_visible('provider'::text, provider_id, 'leads'::text))));

CREATE POLICY upd_leads ON public.leads AS PERMISSIVE FOR UPDATE TO PUBLIC
  USING ((((business_id IS NOT NULL) AND (EXISTS ( SELECT 1
   FROM businesses b
  WHERE ((b.id = leads.business_id) AND (b.owner_user_id = (( SELECT auth.uid() AS uid))::text))))) OR ((provider_id IS NOT NULL) AND (EXISTS ( SELECT 1
   FROM providers p
  WHERE ((p.id = leads.provider_id) AND (p.user_id = (( SELECT auth.uid() AS uid))::text)))))));

CREATE POLICY listing_category_changes_read ON public.listing_category_change_requests AS PERMISSIVE FOR SELECT TO authenticated
  USING ((( SELECT is_admin() AS is_admin) OR (EXISTS ( SELECT 1
   FROM businesses b
  WHERE ((b.id = listing_category_change_requests.business_id) AND (b.owner_user_id = (( SELECT auth.uid() AS uid))::text)))) OR (EXISTS ( SELECT 1
   FROM providers p
  WHERE ((p.id = listing_category_change_requests.provider_id) AND (p.user_id = (( SELECT auth.uid() AS uid))::text))))));

CREATE POLICY lpc_select_owner_or_admin ON public.listing_private_contacts AS PERMISSIVE FOR SELECT TO authenticated
  USING ((is_admin() OR ((target_type = 'BUSINESS'::text) AND (EXISTS ( SELECT 1
   FROM businesses b
  WHERE ((b.id = listing_private_contacts.target_id) AND (b.owner_user_id = (( SELECT auth.uid() AS uid))::text))))) OR ((target_type = 'PROVIDER'::text) AND (EXISTS ( SELECT 1
   FROM providers p
  WHERE ((p.id = listing_private_contacts.target_id) AND (p.user_id = (( SELECT auth.uid() AS uid))::text)))))));

CREATE POLICY lvn_select_owner_or_admin ON public.listing_verification_notes AS PERMISSIVE FOR SELECT TO authenticated
  USING ((is_admin() OR ((target_type = 'BUSINESS'::text) AND (EXISTS ( SELECT 1
   FROM businesses b
  WHERE ((b.id = listing_verification_notes.target_id) AND (b.owner_user_id = (( SELECT auth.uid() AS uid))::text))))) OR ((target_type = 'PROVIDER'::text) AND (EXISTS ( SELECT 1
   FROM providers p
  WHERE ((p.id = listing_verification_notes.target_id) AND (p.user_id = (( SELECT auth.uid() AS uid))::text)))))));

CREATE POLICY lsr_read ON public.live_share_recipients AS PERMISSIVE FOR SELECT TO PUBLIC
  USING (((recipient_user_id = (( SELECT auth.uid() AS uid))::text) OR (EXISTS ( SELECT 1
   FROM live_shares s
  WHERE ((s.id = live_share_recipients.share_id) AND (s.sharer_user_id = (( SELECT auth.uid() AS uid))::text))))));

CREATE POLICY ls_owner_all ON public.live_shares AS PERMISSIVE FOR ALL TO PUBLIC
  USING ((sharer_user_id = (( SELECT auth.uid() AS uid))::text))
  WITH CHECK ((sharer_user_id = (( SELECT auth.uid() AS uid))::text));

CREATE POLICY lsg_delete ON public.location_share_grants AS PERMISSIVE FOR DELETE TO PUBLIC
  USING (((owner_user_id = (( SELECT auth.uid() AS uid))::text) OR (requester_user_id = (( SELECT auth.uid() AS uid))::text)));

CREATE POLICY lsg_read ON public.location_share_grants AS PERMISSIVE FOR SELECT TO PUBLIC
  USING (((owner_user_id = (( SELECT auth.uid() AS uid))::text) OR (requester_user_id = (( SELECT auth.uid() AS uid))::text)));

CREATE POLICY lsg_update ON public.location_share_grants AS PERMISSIVE FOR UPDATE TO PUBLIC
  USING ((owner_user_id = (( SELECT auth.uid() AS uid))::text))
  WITH CHECK ((owner_user_id = (( SELECT auth.uid() AS uid))::text));

CREATE POLICY delegated_access_loyalty ON public.loyalty_cards AS PERMISSIVE FOR ALL TO PUBLIC
  USING ((has_business_full_access(business_id, (( SELECT auth.uid() AS uid))::text) OR (EXISTS ( SELECT 1
   FROM businesses b
  WHERE ((b.id = loyalty_cards.business_id) AND (b.owner_user_id = (( SELECT auth.uid() AS uid))::text))))))
  WITH CHECK ((has_business_full_access(business_id, (( SELECT auth.uid() AS uid))::text) OR (EXISTS ( SELECT 1
   FROM businesses b
  WHERE ((b.id = loyalty_cards.business_id) AND (b.owner_user_id = (( SELECT auth.uid() AS uid))::text))))));

CREATE POLICY read_loyalty_cards ON public.loyalty_cards AS PERMISSIVE FOR SELECT TO PUBLIC
  USING (true);

CREATE POLICY insert_own_messages ON public.messages AS PERMISSIVE FOR INSERT TO authenticated
  WITH CHECK (((sender_id = (( SELECT auth.uid() AS uid))::text) AND (EXISTS ( SELECT 1
   FROM conversations c
  WHERE ((c.id = messages.conversation_id) AND ((c.participant_a = (( SELECT auth.uid() AS uid))::text) OR (c.participant_b = (( SELECT auth.uid() AS uid))::text)) AND (NOT is_blocked_between(
        CASE
            WHEN (c.participant_a = (( SELECT auth.uid() AS uid))::text) THEN c.participant_b
            ELSE c.participant_a
        END)))))));

CREATE POLICY read_conversation_messages ON public.messages AS PERMISSIVE FOR SELECT TO PUBLIC
  USING (((EXISTS ( SELECT 1
   FROM conversations c
  WHERE ((c.id = messages.conversation_id) AND ((c.participant_a = (( SELECT auth.uid() AS uid))::text) OR (c.participant_b = (( SELECT auth.uid() AS uid))::text))))) OR (EXISTS ( SELECT 1
   FROM conversations c
  WHERE ((c.id = messages.conversation_id) AND ((c.participant_a = (( SELECT auth.uid() AS uid))::text) OR (c.participant_b = (( SELECT auth.uid() AS uid))::text)))))));

CREATE POLICY moderation_settings_admin_read ON public.moderation_settings AS PERMISSIVE FOR SELECT TO authenticated
  USING (( SELECT is_admin() AS is_admin));

CREATE POLICY moderation_settings_admin_update ON public.moderation_settings AS PERMISSIVE FOR UPDATE TO authenticated
  USING (( SELECT is_admin() AS is_admin))
  WITH CHECK (( SELECT is_admin() AS is_admin));

CREATE POLICY delete_own_notifications ON public.notifications AS PERMISSIVE FOR DELETE TO PUBLIC
  USING ((user_id = (( SELECT auth.uid() AS uid))::text));

CREATE POLICY insert_notifications ON public.notifications AS PERMISSIVE FOR INSERT TO authenticated
  WITH CHECK (((user_id = (( SELECT auth.uid() AS uid))::text) OR ( SELECT is_admin() AS is_admin)));

CREATE POLICY read_own_notifications ON public.notifications AS PERMISSIVE FOR SELECT TO authenticated
  USING (((user_id = (( SELECT auth.uid() AS uid))::text) AND ((entity_type IS DISTINCT FROM 'BUSINESS'::text) OR can_read_business_notification(entity_id, type, deep_link, metadata))));

CREATE POLICY upd_notif ON public.notifications AS PERMISSIVE FOR UPDATE TO PUBLIC
  USING (((user_id = (( SELECT auth.uid() AS uid))::text) OR (user_id = (( SELECT auth.uid() AS uid))::text)))
  WITH CHECK (((user_id = (( SELECT auth.uid() AS uid))::text) OR (user_id = (( SELECT auth.uid() AS uid))::text)));

CREATE POLICY read_offers ON public.offers AS PERMISSIVE FOR SELECT TO PUBLIC
  USING (true);

CREATE POLICY write_offers ON public.offers AS PERMISSIVE FOR ALL TO PUBLIC
  USING (((EXISTS ( SELECT 1
   FROM businesses b
  WHERE ((b.id = offers.business_id) AND (b.owner_user_id = (( SELECT auth.uid() AS uid))::text)))) OR has_business_scope(business_id, (( SELECT auth.uid() AS uid))::text, 'catalog'::text)))
  WITH CHECK (((EXISTS ( SELECT 1
   FROM businesses b
  WHERE ((b.id = offers.business_id) AND (b.owner_user_id = (( SELECT auth.uid() AS uid))::text)))) OR has_business_scope(business_id, (( SELECT auth.uid() AS uid))::text, 'catalog'::text)));

CREATE POLICY order_events_select ON public.order_events AS PERMISSIVE FOR SELECT TO authenticated
  USING ((EXISTS ( SELECT 1
   FROM appointments a
  WHERE ((a.id = order_events.appointment_id) AND ((a.customer_user_id = (( SELECT auth.uid() AS uid))::text) OR (a.target_owner_user_id = (( SELECT auth.uid() AS uid))::text) OR ((a.target_type = 'BUSINESS'::text) AND has_business_scope(a.target_id, (( SELECT auth.uid() AS uid))::text, 'appointments'::text)))))));

CREATE POLICY read_package_switch_audit ON public.package_switch_audit AS PERMISSIVE FOR SELECT TO authenticated
  USING ((is_admin() OR (EXISTS ( SELECT 1
   FROM businesses b
  WHERE ((b.id = package_switch_audit.business_id) AND ((b.owner_user_id = (( SELECT auth.uid() AS uid))::text) OR has_business_full_access(b.id, (( SELECT auth.uid() AS uid))::text)))))));

CREATE POLICY pg_rent_dues_select ON public.pg_rent_dues AS PERMISSIVE FOR SELECT TO authenticated
  USING ((has_business_scope(business_id, (( SELECT auth.uid() AS uid))::text, 'residents'::text) OR (EXISTS ( SELECT 1
   FROM pg_residents r
  WHERE ((r.id = pg_rent_dues.resident_id) AND (r.user_id = (( SELECT auth.uid() AS uid))::text))))));

CREATE POLICY pg_residents_select ON public.pg_residents AS PERMISSIVE FOR SELECT TO authenticated
  USING (((user_id = (( SELECT auth.uid() AS uid))::text) OR has_business_scope(business_id, (( SELECT auth.uid() AS uid))::text, 'residents'::text)));

CREATE POLICY pg_tickets_select ON public.pg_tickets AS PERMISSIVE FOR SELECT TO authenticated
  USING ((has_business_scope(business_id, (( SELECT auth.uid() AS uid))::text, 'residents'::text) OR (EXISTS ( SELECT 1
   FROM pg_residents r
  WHERE ((r.id = pg_tickets.resident_id) AND (r.user_id = (( SELECT auth.uid() AS uid))::text))))));

CREATE POLICY insert_places ON public.places AS PERMISSIVE FOR INSERT TO PUBLIC
  WITH CHECK (((submitted_by_user_id = (( SELECT auth.uid() AS uid))::text) AND ((status = 'PENDING'::entity_status) OR is_admin())));

CREATE POLICY select_places ON public.places AS PERMISSIVE FOR SELECT TO PUBLIC
  USING (((status = 'ACTIVE'::entity_status) OR (submitted_by_user_id = (( SELECT auth.uid() AS uid))::text) OR is_admin()));

CREATE POLICY update_places_admin ON public.places AS PERMISSIVE FOR UPDATE TO PUBLIC
  USING (is_admin())
  WITH CHECK (is_admin());

CREATE POLICY update_places_owner ON public.places AS PERMISSIVE FOR UPDATE TO PUBLIC
  USING ((submitted_by_user_id = (( SELECT auth.uid() AS uid))::text))
  WITH CHECK ((submitted_by_user_id = (( SELECT auth.uid() AS uid))::text));

CREATE POLICY "Allow insert/update for owners of poll_votes" ON public.poll_votes AS PERMISSIVE FOR ALL TO PUBLIC
  USING (((( SELECT auth.uid() AS uid))::text = user_id))
  WITH CHECK (((( SELECT auth.uid() AS uid))::text = user_id));

CREATE POLICY "Allow read access to poll_votes for all" ON public.poll_votes AS PERMISSIVE FOR SELECT TO PUBLIC
  USING ((true OR true));

CREATE POLICY ins_poll_votes ON public.poll_votes AS PERMISSIVE FOR INSERT TO PUBLIC
  WITH CHECK ((user_id = (( SELECT auth.uid() AS uid))::text));

CREATE POLICY read_portfolio_items ON public.portfolio_items AS PERMISSIVE FOR SELECT TO PUBLIC
  USING (true);

CREATE POLICY seller_provider_portfolio_visible ON public.portfolio_items AS RESTRICTIVE FOR SELECT TO PUBLIC
  USING (seller_content_visible('provider'::text, provider_id, 'portfolio'::text));

CREATE POLICY write_portfolio ON public.portfolio_items AS PERMISSIVE FOR ALL TO PUBLIC
  USING ((EXISTS ( SELECT 1
   FROM providers p
  WHERE ((p.id = portfolio_items.provider_id) AND (p.user_id = (( SELECT auth.uid() AS uid))::text)))))
  WITH CHECK ((EXISTS ( SELECT 1
   FROM providers p
  WHERE ((p.id = portfolio_items.provider_id) AND (p.user_id = (( SELECT auth.uid() AS uid))::text)))));

CREATE POLICY "Allow read access to post_comments for all" ON public.post_comments AS PERMISSIVE FOR SELECT TO PUBLIC
  USING (((hidden_at IS NULL) OR (author_user_id = (( SELECT auth.uid() AS uid))::text) OR ( SELECT is_admin() AS is_admin)));

CREATE POLICY del_post_comments ON public.post_comments AS PERMISSIVE FOR DELETE TO PUBLIC
  USING (((author_user_id = (( SELECT auth.uid() AS uid))::text) OR (author_user_id = (( SELECT auth.uid() AS uid))::text)));

CREATE POLICY insert_own_post_comment ON public.post_comments AS PERMISSIVE FOR INSERT TO PUBLIC
  WITH CHECK (((( SELECT auth.role() AS role) = 'authenticated'::text) AND (author_user_id = (( SELECT auth.uid() AS uid))::text) AND can_comment_on_post(post_id)));

CREATE POLICY "Allow insert/delete for owners of post_likes" ON public.post_likes AS PERMISSIVE FOR ALL TO PUBLIC
  USING (((( SELECT auth.uid() AS uid))::text = user_id))
  WITH CHECK (((( SELECT auth.uid() AS uid))::text = user_id));

CREATE POLICY "Allow read access to post_likes for all" ON public.post_likes AS PERMISSIVE FOR SELECT TO PUBLIC
  USING ((true OR true));

CREATE POLICY del_post_likes ON public.post_likes AS PERMISSIVE FOR DELETE TO PUBLIC
  USING (((user_id = (( SELECT auth.uid() AS uid))::text) OR (user_id = (( SELECT auth.uid() AS uid))::text)));

CREATE POLICY ins_post_likes ON public.post_likes AS PERMISSIVE FOR INSERT TO PUBLIC
  WITH CHECK (((user_id = (( SELECT auth.uid() AS uid))::text) OR ((( SELECT auth.role() AS role) = 'authenticated'::text) AND (user_id = (( SELECT auth.uid() AS uid))::text))));

CREATE POLICY delete_own_post_saves ON public.post_saves AS PERMISSIVE FOR DELETE TO authenticated
  USING ((user_id = (( SELECT auth.uid() AS uid))::text));

CREATE POLICY insert_own_post_saves ON public.post_saves AS PERMISSIVE FOR INSERT TO authenticated
  WITH CHECK ((user_id = (( SELECT auth.uid() AS uid))::text));

CREATE POLICY read_own_post_saves ON public.post_saves AS PERMISSIVE FOR SELECT TO authenticated
  USING ((user_id = (( SELECT auth.uid() AS uid))::text));

CREATE POLICY pro_insert ON public.pro_payments AS PERMISSIVE FOR INSERT TO PUBLIC
  WITH CHECK (((( SELECT auth.uid() AS uid))::text = user_id));

CREATE POLICY pro_own ON public.pro_payments AS PERMISSIVE FOR ALL TO PUBLIC
  USING (((( SELECT auth.uid() AS uid))::text = user_id));

CREATE POLICY customer_deletion_lease_insert_guard ON public.profile_deletion_requests AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (((purge_lease_until IS NULL) AND ((target_type <> 'CUSTOMER'::text) OR (status = 'PENDING'::text))));

CREATE POLICY customer_deletion_lease_update_guard ON public.profile_deletion_requests AS RESTRICTIVE FOR UPDATE TO authenticated
  USING ((purge_lease_until IS NULL))
  WITH CHECK ((purge_lease_until IS NULL));

CREATE POLICY delete_own_deletion_requests ON public.profile_deletion_requests AS PERMISSIVE FOR DELETE TO PUBLIC
  USING (((user_id = (( SELECT auth.uid() AS uid))::text) OR is_admin()));

CREATE POLICY insert_own_deletion_requests ON public.profile_deletion_requests AS PERMISSIVE FOR INSERT TO PUBLIC
  WITH CHECK ((user_id = (( SELECT auth.uid() AS uid))::text));

CREATE POLICY read_own_deletion_requests ON public.profile_deletion_requests AS PERMISSIVE FOR SELECT TO PUBLIC
  USING (((user_id = (( SELECT auth.uid() AS uid))::text) OR is_admin()));

CREATE POLICY update_deletion_requests_admin ON public.profile_deletion_requests AS PERMISSIVE FOR UPDATE TO PUBLIC
  USING (is_admin());

CREATE POLICY "Proposal parties can read counters" ON public.proposal_counters AS PERMISSIVE FOR SELECT TO PUBLIC
  USING (((EXISTS ( SELECT 1
   FROM (proposals p
     JOIN requests r ON ((r.id = p.request_id)))
  WHERE ((p.id = proposal_counters.proposal_id) AND ((p.responder_user_id = (( SELECT auth.uid() AS uid))::text) OR (r.requester_user_id = (( SELECT auth.uid() AS uid))::text))))) OR (EXISTS ( SELECT 1
   FROM (proposals p
     JOIN requests r ON ((r.id = p.request_id)))
  WHERE ((p.id = proposal_counters.proposal_id) AND (((( SELECT auth.uid() AS uid))::text = r.requester_user_id) OR ((( SELECT auth.uid() AS uid))::text = p.responder_user_id)))))));

CREATE POLICY accept_proposals ON public.proposals AS PERMISSIVE FOR UPDATE TO PUBLIC
  USING (((EXISTS ( SELECT 1
   FROM requests r
  WHERE ((r.id = proposals.request_id) AND (r.requester_user_id = (( SELECT auth.uid() AS uid))::text)))) OR (responder_user_id = (( SELECT auth.uid() AS uid))::text)))
  WITH CHECK ((responder_user_id = (( SELECT auth.uid() AS uid))::text));

CREATE POLICY ins_proposals ON public.proposals AS PERMISSIVE FOR INSERT TO PUBLIC
  WITH CHECK ((responder_user_id = (( SELECT auth.uid() AS uid))::text));

CREATE POLICY read_proposals ON public.proposals AS PERMISSIVE FOR SELECT TO authenticated
  USING (((responder_user_id = (( SELECT auth.uid() AS uid))::text) OR ((responder_type = 'business'::text) AND has_business_scope(responder_entity_id, (( SELECT auth.uid() AS uid))::text, 'leads'::text)) OR (EXISTS ( SELECT 1
   FROM requests r
  WHERE ((r.id = proposals.request_id) AND (r.requester_user_id = (( SELECT auth.uid() AS uid))::text)))) OR is_admin()));

CREATE POLICY read_packages ON public.provider_packages AS PERMISSIVE FOR SELECT TO PUBLIC
  USING (true);

CREATE POLICY write_packages ON public.provider_packages AS PERMISSIVE FOR ALL TO PUBLIC
  USING ((EXISTS ( SELECT 1
   FROM providers p
  WHERE ((p.id = provider_packages.provider_id) AND (p.user_id = (( SELECT auth.uid() AS uid))::text)))))
  WITH CHECK ((EXISTS ( SELECT 1
   FROM providers p
  WHERE ((p.id = provider_packages.provider_id) AND (p.user_id = (( SELECT auth.uid() AS uid))::text)))));

CREATE POLICY owner_sel_provider_view_logs ON public.provider_view_logs AS PERMISSIVE FOR SELECT TO PUBLIC
  USING ((EXISTS ( SELECT 1
   FROM providers
  WHERE ((providers.id = provider_view_logs.provider_id) AND (providers.user_id = (( SELECT auth.uid() AS uid))::text)))));

CREATE POLICY admin_upd_providers ON public.providers AS PERMISSIVE FOR UPDATE TO PUBLIC
  USING (((EXISTS ( SELECT 1
   FROM users
  WHERE ((users.id = (( SELECT auth.uid() AS uid))::text) AND ('admin'::text = ANY (users.roles))))) OR (user_id = (( SELECT auth.uid() AS uid))::text)))
  WITH CHECK (((EXISTS ( SELECT 1
   FROM users
  WHERE ((users.id = (( SELECT auth.uid() AS uid))::text) AND ('admin'::text = ANY (users.roles))))) OR (user_id = (( SELECT auth.uid() AS uid))::text)));

CREATE POLICY del_providers ON public.providers AS PERMISSIVE FOR DELETE TO PUBLIC
  USING ((user_id = (( SELECT auth.uid() AS uid))::text));

CREATE POLICY ins_providers ON public.providers AS PERMISSIVE FOR INSERT TO PUBLIC
  WITH CHECK ((user_id = (( SELECT auth.uid() AS uid))::text));

CREATE POLICY read_providers ON public.providers AS PERMISSIVE FOR SELECT TO PUBLIC
  USING ((((status = 'ACTIVE'::entity_status) AND (owner_enabled = true) AND (deleted_at IS NULL)) OR (user_id = (( SELECT auth.uid() AS uid))::text) OR is_admin()));

CREATE POLICY push_delete ON public.push_subscriptions AS PERMISSIVE FOR DELETE TO PUBLIC
  USING (((( SELECT auth.uid() AS uid))::text = user_id));

CREATE POLICY push_insert ON public.push_subscriptions AS PERMISSIVE FOR INSERT TO PUBLIC
  WITH CHECK (((( SELECT auth.uid() AS uid))::text = user_id));

CREATE POLICY push_own ON public.push_subscriptions AS PERMISSIVE FOR ALL TO PUBLIC
  USING (((( SELECT auth.uid() AS uid))::text = user_id));

CREATE POLICY qna_upvotes_delete ON public.qna_upvotes AS PERMISSIVE FOR DELETE TO PUBLIC
  USING ((user_id = (( SELECT auth.uid() AS uid))::text));

CREATE POLICY qna_upvotes_insert ON public.qna_upvotes AS PERMISSIVE FOR INSERT TO PUBLIC
  WITH CHECK ((user_id = (( SELECT auth.uid() AS uid))::text));

CREATE POLICY qna_upvotes_read ON public.qna_upvotes AS PERMISSIVE FOR SELECT TO PUBLIC
  USING (true);

CREATE POLICY delegated_access_queue_settings ON public.queue_settings AS PERMISSIVE FOR ALL TO PUBLIC
  USING ((has_business_scope(business_id, (( SELECT auth.uid() AS uid))::text, 'queue'::text) OR (business_id IN ( SELECT businesses.id
   FROM businesses
  WHERE (businesses.owner_user_id = (( SELECT auth.uid() AS uid))::text)))))
  WITH CHECK ((has_business_scope(business_id, (( SELECT auth.uid() AS uid))::text, 'queue'::text) OR (business_id IN ( SELECT businesses.id
   FROM businesses
  WHERE (businesses.owner_user_id = (( SELECT auth.uid() AS uid))::text)))));

CREATE POLICY queue_settings_select_all ON public.queue_settings AS PERMISSIVE FOR SELECT TO PUBLIC
  USING (true);

CREATE POLICY delegated_access_queue_tokens ON public.queue_tokens AS PERMISSIVE FOR ALL TO PUBLIC
  USING (has_business_scope(business_id, (( SELECT auth.uid() AS uid))::text, 'queue'::text))
  WITH CHECK (has_business_scope(business_id, (( SELECT auth.uid() AS uid))::text, 'queue'::text));

CREATE POLICY insert_own_queue_token ON public.queue_tokens AS PERMISSIVE FOR INSERT TO PUBLIC
  WITH CHECK ((((( SELECT auth.role() AS role) = 'authenticated'::text) AND (customer_user_id = (( SELECT auth.uid() AS uid))::text)) OR ((( SELECT auth.uid() AS uid) IS NOT NULL) AND (customer_user_id = (( SELECT auth.uid() AS uid))::text))));

CREATE POLICY queue_tokens_owner_update ON public.queue_tokens AS PERMISSIVE FOR UPDATE TO PUBLIC
  USING (((business_id IN ( SELECT businesses.id
   FROM businesses
  WHERE (businesses.owner_user_id = (( SELECT auth.uid() AS uid))::text))) OR has_business_scope(business_id, (( SELECT auth.uid() AS uid))::text, 'queue'::text) OR ((( SELECT auth.role() AS role) = 'authenticated'::text) AND ((customer_user_id = (( SELECT auth.uid() AS uid))::text) OR (EXISTS ( SELECT 1
   FROM businesses b
  WHERE ((b.id = queue_tokens.business_id) AND (b.owner_user_id = (( SELECT auth.uid() AS uid))::text)))) OR has_business_scope(business_id, (( SELECT auth.uid() AS uid))::text, 'queue'::text)))));

CREATE POLICY queue_tokens_select_participants ON public.queue_tokens AS PERMISSIVE FOR SELECT TO authenticated
  USING (((customer_user_id = (( SELECT auth.uid() AS uid))::text) OR (EXISTS ( SELECT 1
   FROM businesses b
  WHERE ((b.id = queue_tokens.business_id) AND (b.owner_user_id = (( SELECT auth.uid() AS uid))::text))))));

CREATE POLICY ins_ratings ON public.ratings AS PERMISSIVE FOR INSERT TO PUBLIC
  WITH CHECK ((rater_user_id = (( SELECT auth.uid() AS uid))::text));

CREATE POLICY read_ratings ON public.ratings AS PERMISSIVE FOR SELECT TO PUBLIC
  USING (((hidden_at IS NULL) OR (rater_user_id = (( SELECT auth.uid() AS uid))::text) OR ( SELECT is_admin() AS is_admin)));

CREATE POLICY upd_ratings ON public.ratings AS PERMISSIVE FOR UPDATE TO PUBLIC
  USING ((rater_user_id = (( SELECT auth.uid() AS uid))::text))
  WITH CHECK ((rater_user_id = (( SELECT auth.uid() AS uid))::text));

CREATE POLICY admin_read_reports ON public.reports AS PERMISSIVE FOR SELECT TO PUBLIC
  USING ((EXISTS ( SELECT 1
   FROM users u
  WHERE ((u.id = (( SELECT auth.uid() AS uid))::text) AND ('admin'::text = ANY (u.roles))))));

CREATE POLICY admin_upd_reports ON public.reports AS PERMISSIVE FOR UPDATE TO PUBLIC
  USING ((EXISTS ( SELECT 1
   FROM users u
  WHERE ((u.id = (( SELECT auth.uid() AS uid))::text) AND ('admin'::text = ANY (u.roles))))));

CREATE POLICY ins_reports ON public.reports AS PERMISSIVE FOR INSERT TO authenticated
  WITH CHECK ((reporter_user_id = (( SELECT auth.uid() AS uid))::text));

CREATE POLICY del_me_toos ON public.request_me_toos AS PERMISSIVE FOR DELETE TO PUBLIC
  USING ((user_id = (( SELECT auth.uid() AS uid))::text));

CREATE POLICY ins_me_toos ON public.request_me_toos AS PERMISSIVE FOR INSERT TO PUBLIC
  WITH CHECK ((user_id = (( SELECT auth.uid() AS uid))::text));

CREATE POLICY read_me_toos ON public.request_me_toos AS PERMISSIVE FOR SELECT TO PUBLIC
  USING (true);

CREATE POLICY del_requests ON public.requests AS PERMISSIVE FOR DELETE TO PUBLIC
  USING ((requester_user_id = (( SELECT auth.uid() AS uid))::text));

CREATE POLICY ins_requests ON public.requests AS PERMISSIVE FOR INSERT TO PUBLIC
  WITH CHECK ((requester_user_id = (( SELECT auth.uid() AS uid))::text));

CREATE POLICY read_requests ON public.requests AS PERMISSIVE FOR SELECT TO PUBLIC
  USING (((hidden_at IS NULL) OR (requester_user_id = (( SELECT auth.uid() AS uid))::text) OR ( SELECT is_admin() AS is_admin)));

CREATE POLICY upd_requests ON public.requests AS PERMISSIVE FOR UPDATE TO PUBLIC
  USING ((requester_user_id = (( SELECT auth.uid() AS uid))::text))
  WITH CHECK ((requester_user_id = (( SELECT auth.uid() AS uid))::text));

CREATE POLICY saved_searches_all ON public.saved_searches AS PERMISSIVE FOR ALL TO PUBLIC
  USING ((user_id = (( SELECT auth.uid() AS uid))::text))
  WITH CHECK ((user_id = (( SELECT auth.uid() AS uid))::text));

CREATE POLICY read_settlements ON public.settlements AS PERMISSIVE FOR SELECT TO PUBLIC
  USING ((user_id = (( SELECT auth.uid() AS uid))::text));

CREATE POLICY soc_read ON public.societies AS PERMISSIVE FOR SELECT TO PUBLIC
  USING (true);

CREATE POLICY mem_read ON public.society_members AS PERMISSIVE FOR SELECT TO authenticated
  USING ((((( SELECT auth.uid() AS uid))::text = user_id) OR is_society_member(society_id, (( SELECT auth.uid() AS uid))::text)));

CREATE POLICY seller_feed_stories_visible ON public.stories AS RESTRICTIVE FOR SELECT TO PUBLIC
  USING (seller_content_visible(owner_type, owner_id, 'posts'::text));

CREATE POLICY stories_delete_own ON public.stories AS PERMISSIVE FOR DELETE TO authenticated
  USING ((((owner_type = 'user'::text) AND (user_id = (( SELECT auth.uid() AS uid))::text)) OR ((owner_type = 'business'::text) AND can_manage_business(owner_id)) OR ((owner_type = 'provider'::text) AND (EXISTS ( SELECT 1
   FROM providers p
  WHERE ((p.id = stories.owner_id) AND (p.user_id = (( SELECT auth.uid() AS uid))::text)))))));

CREATE POLICY stories_insert_own ON public.stories AS PERMISSIVE FOR INSERT TO authenticated
  WITH CHECK (((user_id = (( SELECT auth.uid() AS uid))::text) AND (((owner_type = 'user'::text) AND (owner_id = (( SELECT auth.uid() AS uid))::text)) OR ((owner_type = 'business'::text) AND can_manage_business(owner_id)) OR ((owner_type = 'provider'::text) AND (EXISTS ( SELECT 1
   FROM providers p
  WHERE ((p.id = stories.owner_id) AND (p.user_id = (( SELECT auth.uid() AS uid))::text))))))));

CREATE POLICY stories_select ON public.stories AS PERMISSIVE FOR SELECT TO PUBLIC
  USING (((((visibility = 'everyone'::text) AND (NOT COALESCE(((( SELECT auth.uid() AS uid))::text = ANY (hidden_user_ids)), false))) OR ((visibility = 'close_friends'::text) AND COALESCE(((( SELECT auth.uid() AS uid))::text = ANY (allowed_user_ids)), false)) OR ((user_id IS NOT NULL) AND (user_id = (( SELECT auth.uid() AS uid))::text)) OR ((( SELECT auth.uid() AS uid) IS NOT NULL) AND (owner_type = 'business'::text) AND can_manage_business_stories(owner_id))) AND ((expires_at > now()) OR is_highlighted OR ((user_id IS NOT NULL) AND (user_id = (( SELECT auth.uid() AS uid))::text)) OR ((( SELECT auth.uid() AS uid) IS NOT NULL) AND (owner_type = 'business'::text) AND can_manage_business_stories(owner_id)) OR ((owner_type = 'provider'::text) AND (EXISTS ( SELECT 1
   FROM providers p
  WHERE ((p.id = stories.owner_id) AND (p.user_id = (( SELECT auth.uid() AS uid))::text)))))) AND ((user_id IS NULL) OR (user_id = (( SELECT auth.uid() AS uid))::text) OR (NOT is_blocked_between(user_id))) AND ((hidden_at IS NULL) OR (user_id = (( SELECT auth.uid() AS uid))::text) OR ((owner_type = 'business'::text) AND can_manage_business_stories(owner_id)) OR ((owner_type = 'provider'::text) AND (EXISTS ( SELECT 1
   FROM providers p
  WHERE ((p.id = stories.owner_id) AND (p.user_id = (( SELECT auth.uid() AS uid))::text))))) OR ( SELECT is_admin() AS is_admin))));

CREATE POLICY stories_update_own ON public.stories AS PERMISSIVE FOR UPDATE TO authenticated
  USING ((((owner_type = 'user'::text) AND (user_id = (( SELECT auth.uid() AS uid))::text)) OR ((owner_type = 'business'::text) AND can_manage_business(owner_id)) OR ((owner_type = 'provider'::text) AND (EXISTS ( SELECT 1
   FROM providers p
  WHERE ((p.id = stories.owner_id) AND (p.user_id = (( SELECT auth.uid() AS uid))::text)))))))
  WITH CHECK ((((owner_type = 'user'::text) AND (user_id = (( SELECT auth.uid() AS uid))::text)) OR ((owner_type = 'business'::text) AND can_manage_business(owner_id)) OR ((owner_type = 'provider'::text) AND (EXISTS ( SELECT 1
   FROM providers p
  WHERE ((p.id = stories.owner_id) AND (p.user_id = (( SELECT auth.uid() AS uid))::text)))))));

CREATE POLICY story_mutes_delete_own ON public.story_mutes AS PERMISSIVE FOR DELETE TO authenticated
  USING ((user_id = (( SELECT auth.uid() AS uid))::text));

CREATE POLICY story_mutes_insert_own ON public.story_mutes AS PERMISSIVE FOR INSERT TO authenticated
  WITH CHECK ((user_id = (( SELECT auth.uid() AS uid))::text));

CREATE POLICY story_mutes_select_own ON public.story_mutes AS PERMISSIVE FOR SELECT TO authenticated
  USING ((user_id = (( SELECT auth.uid() AS uid))::text));

CREATE POLICY insert_story_views_viewer ON public.story_views AS PERMISSIVE FOR INSERT TO PUBLIC
  WITH CHECK ((viewer_user_id = (( SELECT auth.uid() AS uid))::text));

CREATE POLICY read_story_views ON public.story_views AS PERMISSIVE FOR SELECT TO PUBLIC
  USING (((viewer_user_id = (( SELECT auth.uid() AS uid))::text) OR (EXISTS ( SELECT 1
   FROM stories s
  WHERE ((s.id = story_views.story_id) AND ((s.user_id = (( SELECT auth.uid() AS uid))::text) OR ((s.owner_type = 'business'::text) AND can_manage_business_stories(s.owner_id)) OR ((s.owner_type = 'provider'::text) AND (EXISTS ( SELECT 1
           FROM providers p
          WHERE ((p.id = s.owner_id) AND (p.user_id = (( SELECT auth.uid() AS uid))::text))))))))) OR (EXISTS ( SELECT 1
   FROM users u
  WHERE ((u.id = (( SELECT auth.uid() AS uid))::text) AND ('admin'::text = ANY (u.roles)))))));

CREATE POLICY update_story_views_viewer ON public.story_views AS PERMISSIVE FOR UPDATE TO PUBLIC
  USING ((viewer_user_id = (( SELECT auth.uid() AS uid))::text))
  WITH CHECK ((viewer_user_id = (( SELECT auth.uid() AS uid))::text));

CREATE POLICY sublog_insert ON public.subscription_logs AS PERMISSIVE FOR INSERT TO PUBLIC
  WITH CHECK ((EXISTS ( SELECT 1
   FROM subscriptions s
  WHERE ((s.id = subscription_logs.subscription_id) AND ((s.requester_user_id = (( SELECT auth.uid() AS uid))::text) OR (s.provider_user_id = (( SELECT auth.uid() AS uid))::text))))));

CREATE POLICY sublog_own ON public.subscription_logs AS PERMISSIVE FOR ALL TO PUBLIC
  USING ((EXISTS ( SELECT 1
   FROM subscriptions s
  WHERE ((s.id = subscription_logs.subscription_id) AND ((s.requester_user_id = (( SELECT auth.uid() AS uid))::text) OR (s.provider_user_id = (( SELECT auth.uid() AS uid))::text))))));

CREATE POLICY sublog_update ON public.subscription_logs AS PERMISSIVE FOR UPDATE TO PUBLIC
  USING ((EXISTS ( SELECT 1
   FROM subscriptions s
  WHERE ((s.id = subscription_logs.subscription_id) AND ((s.requester_user_id = (( SELECT auth.uid() AS uid))::text) OR (s.provider_user_id = (( SELECT auth.uid() AS uid))::text))))));

CREATE POLICY sub_insert ON public.subscriptions AS PERMISSIVE FOR INSERT TO PUBLIC
  WITH CHECK (((( SELECT auth.uid() AS uid))::text = requester_user_id));

CREATE POLICY sub_own ON public.subscriptions AS PERMISSIVE FOR ALL TO PUBLIC
  USING ((((( SELECT auth.uid() AS uid))::text = requester_user_id) OR ((( SELECT auth.uid() AS uid))::text = provider_user_id)));

CREATE POLICY insert_support_tickets ON public.support_tickets AS PERMISSIVE FOR INSERT TO authenticated
  WITH CHECK (((user_id IS NULL) OR (user_id = (( SELECT auth.uid() AS uid))::text)));

CREATE POLICY select_support_tickets_admin ON public.support_tickets AS PERMISSIVE FOR SELECT TO PUBLIC
  USING ((EXISTS ( SELECT 1
   FROM users u
  WHERE ((u.id = (( SELECT auth.uid() AS uid))::text) AND ((u.roles @> ARRAY['admin'::text]) OR (u.roles @> ARRAY['super_admin'::text]))))));

CREATE POLICY update_support_tickets_admin ON public.support_tickets AS PERMISSIVE FOR UPDATE TO PUBLIC
  USING ((EXISTS ( SELECT 1
   FROM users u
  WHERE ((u.id = (( SELECT auth.uid() AS uid))::text) AND ((u.roles @> ARRAY['admin'::text]) OR (u.roles @> ARRAY['super_admin'::text]))))));

CREATE POLICY "own terms acceptances readable" ON public.terms_acceptances AS PERMISSIVE FOR SELECT TO PUBLIC
  USING ((user_id = (( SELECT auth.uid() AS uid))::text));

CREATE POLICY delete_own_blocks ON public.user_blocks AS PERMISSIVE FOR DELETE TO authenticated
  USING ((blocker_user_id = (( SELECT auth.uid() AS uid))::text));

CREATE POLICY insert_own_blocks ON public.user_blocks AS PERMISSIVE FOR INSERT TO authenticated
  WITH CHECK ((blocker_user_id = (( SELECT auth.uid() AS uid))::text));

CREATE POLICY read_own_blocks ON public.user_blocks AS PERMISSIVE FOR SELECT TO authenticated
  USING ((blocker_user_id = (( SELECT auth.uid() AS uid))::text));

CREATE POLICY del_list_items ON public.user_list_items AS PERMISSIVE FOR DELETE TO PUBLIC
  USING ((EXISTS ( SELECT 1
   FROM user_lists l
  WHERE ((l.id = user_list_items.list_id) AND (l.user_id = (( SELECT auth.uid() AS uid))::text)))));

CREATE POLICY ins_list_items ON public.user_list_items AS PERMISSIVE FOR INSERT TO PUBLIC
  WITH CHECK ((EXISTS ( SELECT 1
   FROM user_lists l
  WHERE ((l.id = user_list_items.list_id) AND (l.user_id = (( SELECT auth.uid() AS uid))::text)))));

CREATE POLICY read_list_items ON public.user_list_items AS PERMISSIVE FOR SELECT TO PUBLIC
  USING ((EXISTS ( SELECT 1
   FROM user_lists l
  WHERE ((l.id = user_list_items.list_id) AND (l.user_id = (( SELECT auth.uid() AS uid))::text)))));

CREATE POLICY del_lists ON public.user_lists AS PERMISSIVE FOR DELETE TO PUBLIC
  USING ((user_id = (( SELECT auth.uid() AS uid))::text));

CREATE POLICY ins_lists ON public.user_lists AS PERMISSIVE FOR INSERT TO PUBLIC
  WITH CHECK ((user_id = (( SELECT auth.uid() AS uid))::text));

CREATE POLICY read_lists ON public.user_lists AS PERMISSIVE FOR SELECT TO PUBLIC
  USING ((user_id = (( SELECT auth.uid() AS uid))::text));

CREATE POLICY upd_lists ON public.user_lists AS PERMISSIVE FOR UPDATE TO PUBLIC
  USING ((user_id = (( SELECT auth.uid() AS uid))::text));

CREATE POLICY del_saved_coupons ON public.user_saved_coupons AS PERMISSIVE FOR DELETE TO PUBLIC
  USING ((user_id = (( SELECT auth.uid() AS uid))::text));

CREATE POLICY ins_saved_coupons ON public.user_saved_coupons AS PERMISSIVE FOR INSERT TO PUBLIC
  WITH CHECK ((user_id = (( SELECT auth.uid() AS uid))::text));

CREATE POLICY read_saved_coupons ON public.user_saved_coupons AS PERMISSIVE FOR SELECT TO PUBLIC
  USING ((user_id = (( SELECT auth.uid() AS uid))::text));

CREATE POLICY read_user_stamps ON public.user_stamps AS PERMISSIVE FOR SELECT TO PUBLIC
  USING ((user_id = (( SELECT auth.uid() AS uid))::text));

CREATE POLICY ins_users ON public.users AS PERMISSIVE FOR INSERT TO PUBLIC
  WITH CHECK ((id = (( SELECT auth.uid() AS uid))::text));

CREATE POLICY read_users ON public.users AS PERMISSIVE FOR SELECT TO authenticated
  USING (((( SELECT auth.role() AS role) = 'authenticated'::text) AND (((customer_enabled = true) AND (customer_deleted_at IS NULL)) OR (id = (( SELECT auth.uid() AS uid))::text) OR is_admin((( SELECT auth.uid() AS uid))::text))));

CREATE POLICY upd_users ON public.users AS PERMISSIVE FOR UPDATE TO PUBLIC
  USING (((id = (( SELECT auth.uid() AS uid))::text) OR (id = (( SELECT auth.uid() AS uid))::text)))
  WITH CHECK ((id = (( SELECT auth.uid() AS uid))::text));

CREATE POLICY del_vouches ON public.vouches AS PERMISSIVE FOR DELETE TO PUBLIC
  USING ((from_user_id = (( SELECT auth.uid() AS uid))::text));

CREATE POLICY ins_vouches ON public.vouches AS PERMISSIVE FOR INSERT TO PUBLIC
  WITH CHECK (((from_user_id = (( SELECT auth.uid() AS uid))::text) AND (NOT (EXISTS ( SELECT 1
   FROM providers p
  WHERE ((p.id = vouches.provider_id) AND (p.user_id = vouches.from_user_id)))))));

CREATE POLICY read_vouches ON public.vouches AS PERMISSIVE FOR SELECT TO PUBLIC
  USING (true);

CREATE POLICY "User scoped delete" ON storage.objects AS PERMISSIVE FOR DELETE TO PUBLIC
  USING (((bucket_id = 'uploads'::text) AND (auth.role() = 'authenticated'::text) AND ((storage.foldername(name))[1] = (auth.uid())::text)));

CREATE POLICY "User scoped insert" ON storage.objects AS PERMISSIVE FOR INSERT TO PUBLIC
  WITH CHECK (((bucket_id = 'uploads'::text) AND (auth.role() = 'authenticated'::text) AND ((storage.foldername(name))[1] = (auth.uid())::text)));

CREATE POLICY "User scoped select" ON storage.objects AS PERMISSIVE FOR SELECT TO PUBLIC
  USING (((bucket_id = 'uploads'::text) AND (auth.role() = 'authenticated'::text) AND ((storage.foldername(name))[1] = (( SELECT auth.uid() AS uid))::text)));

CREATE POLICY "User scoped update" ON storage.objects AS PERMISSIVE FOR UPDATE TO PUBLIC
  USING (((bucket_id = 'uploads'::text) AND (auth.role() = 'authenticated'::text) AND ((storage.foldername(name))[1] = (auth.uid())::text)));

CREATE POLICY verification_docs_owner_insert ON storage.objects AS PERMISSIVE FOR INSERT TO PUBLIC
  WITH CHECK (((bucket_id = 'verification-docs'::text) AND (auth.role() = 'authenticated'::text) AND ((storage.foldername(name))[1] = (auth.uid())::text)));


-- ════════════════════════════════════════════════════════════
-- Table grants (API roles) (297)
-- ════════════════════════════════════════════════════════════

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.account_appeals TO anon;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.account_appeals TO authenticated;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.account_appeals TO service_role;

GRANT SELECT ON public.account_suspensions TO authenticated;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.account_suspensions TO service_role;

GRANT SELECT ON public.admin_actions TO authenticated;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.admin_actions TO service_role;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.admin_login_resolve_attempts TO service_role;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.agreements TO authenticated;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.agreements TO service_role;

GRANT DELETE, INSERT, REFERENCES, TRIGGER, TRUNCATE, UPDATE ON public.appointment_deliveries TO anon;

GRANT DELETE, INSERT, REFERENCES, TRIGGER, TRUNCATE, UPDATE ON public.appointment_deliveries TO authenticated;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.appointment_deliveries TO service_role;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.appointment_items TO authenticated;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.appointment_items TO service_role;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.appointment_payment_quotes TO service_role;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.appointments TO authenticated;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.appointments TO service_role;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.auth_bridge_attempts TO service_role;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.blocked_slots TO anon;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.blocked_slots TO authenticated;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.blocked_slots TO service_role;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.bookmarks TO anon;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.bookmarks TO authenticated;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.bookmarks TO service_role;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.boosts TO anon;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.boosts TO authenticated;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.boosts TO service_role;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.bug_reports TO anon;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.bug_reports TO authenticated;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.bug_reports TO service_role;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.bulk_deal_pledges TO anon;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.bulk_deal_pledges TO authenticated;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.bulk_deal_pledges TO service_role;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.bulk_deal_tokens TO anon;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.bulk_deal_tokens TO authenticated;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.bulk_deal_tokens TO service_role;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.bulk_deals TO anon;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.bulk_deals TO authenticated;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.bulk_deals TO service_role;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.business_access_sessions TO authenticated;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.business_access_sessions TO service_role;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.business_login_attempts TO service_role;

GRANT DELETE, INSERT, REFERENCES, TRIGGER, TRUNCATE, UPDATE ON public.business_login_credentials TO authenticated;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.business_login_credentials TO service_role;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.business_packages TO anon;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.business_packages TO authenticated;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.business_packages TO service_role;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.business_portfolio_items TO anon;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.business_portfolio_items TO authenticated;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.business_portfolio_items TO service_role;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.business_qna TO anon;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.business_qna TO authenticated;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.business_qna TO service_role;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.business_team_members TO anon;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.business_team_members TO authenticated;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.business_team_members TO service_role;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.business_view_logs TO anon;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.business_view_logs TO authenticated;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.business_view_logs TO service_role;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.businesses TO anon;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.businesses TO authenticated;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.businesses TO service_role;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.catalog_items TO anon;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.catalog_items TO authenticated;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.catalog_items TO service_role;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.categories TO anon;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.categories TO authenticated;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.categories TO service_role;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.client_errors TO anon;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.client_errors TO authenticated;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.client_errors TO service_role;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.comment_reactions TO anon;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.comment_reactions TO authenticated;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.comment_reactions TO service_role;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.community_posts TO anon;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.community_posts TO authenticated;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.community_posts TO service_role;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.conversations TO anon;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.conversations TO authenticated;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.conversations TO service_role;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.custom_payments TO anon;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.custom_payments TO authenticated;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.custom_payments TO service_role;

GRANT SELECT ON public.customer_onboarding_state TO authenticated;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.customer_onboarding_state TO service_role;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.customer_unified_activity TO anon;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.customer_unified_activity TO authenticated;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.customer_unified_activity TO service_role;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.daily_customer_numbers TO service_role;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.delivery_agent_duty TO anon;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.delivery_agent_duty TO authenticated;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.delivery_agent_duty TO service_role;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.delivery_batches TO anon;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.delivery_batches TO authenticated;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.delivery_batches TO service_role;

GRANT REFERENCES, SELECT, TRIGGER, TRUNCATE ON public.delivery_location_history TO anon;

GRANT REFERENCES, SELECT, TRIGGER, TRUNCATE ON public.delivery_location_history TO authenticated;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.delivery_location_history TO service_role;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.emergency_contacts TO anon;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.emergency_contacts TO authenticated;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.emergency_contacts TO service_role;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.endorsements TO anon;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.endorsements TO authenticated;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.endorsements TO service_role;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.entity_password_attempts TO service_role;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.entity_recovery_attempts TO service_role;

GRANT INSERT ON public.events TO anon;

GRANT INSERT, SELECT ON public.events TO authenticated;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.events TO service_role;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.fcm_tokens TO anon;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.fcm_tokens TO authenticated;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.fcm_tokens TO service_role;

GRANT SELECT ON public.follow_requests TO authenticated;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.follow_requests TO service_role;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.follows TO anon;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.follows TO authenticated;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.follows TO service_role;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.gate_passes TO anon;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.gate_passes TO authenticated;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.gate_passes TO service_role;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.geography_columns TO anon;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.geography_columns TO authenticated;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.geography_columns TO service_role;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.geometry_columns TO anon;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.geometry_columns TO authenticated;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.geometry_columns TO service_role;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.group_buy_tokens TO anon;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.group_buy_tokens TO authenticated;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.group_buy_tokens TO service_role;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.handoff_attempts TO service_role;

GRANT REFERENCES, SELECT, TRIGGER, TRUNCATE ON public.leaderboard_points TO anon;

GRANT REFERENCES, SELECT, TRIGGER, TRUNCATE ON public.leaderboard_points TO authenticated;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.leaderboard_points TO service_role;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.leads TO anon;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.leads TO authenticated;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.leads TO service_role;

GRANT SELECT ON public.listing_category_change_requests TO authenticated;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.listing_category_change_requests TO service_role;

GRANT SELECT ON public.listing_private_contacts TO authenticated;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.listing_private_contacts TO service_role;

GRANT SELECT ON public.listing_verification_notes TO authenticated;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.listing_verification_notes TO service_role;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.live_share_recipients TO anon;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.live_share_recipients TO authenticated;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.live_share_recipients TO service_role;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.live_shares TO anon;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.live_shares TO authenticated;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.live_shares TO service_role;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.location_share_grants TO anon;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.location_share_grants TO authenticated;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.location_share_grants TO service_role;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.loyalty_cards TO anon;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.loyalty_cards TO authenticated;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.loyalty_cards TO service_role;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.messages TO anon;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.messages TO authenticated;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.messages TO service_role;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.moderation_settings TO authenticated;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.moderation_settings TO service_role;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE ON public.notifications TO anon;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE ON public.notifications TO authenticated;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.notifications TO service_role;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.offers TO anon;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.offers TO authenticated;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.offers TO service_role;

GRANT SELECT ON public.order_events TO authenticated;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.order_events TO service_role;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.package_switch_audit TO anon;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.package_switch_audit TO authenticated;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.package_switch_audit TO service_role;

GRANT SELECT ON public.pg_rent_dues TO authenticated;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.pg_rent_dues TO service_role;

GRANT SELECT ON public.pg_residents TO authenticated;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.pg_residents TO service_role;

GRANT SELECT ON public.pg_tickets TO authenticated;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.pg_tickets TO service_role;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.phone_login_lease TO service_role;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.places TO anon;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.places TO authenticated;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.places TO service_role;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.poll_votes TO anon;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.poll_votes TO authenticated;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.poll_votes TO service_role;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.portfolio_items TO anon;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.portfolio_items TO authenticated;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.portfolio_items TO service_role;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.post_comments TO anon;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.post_comments TO authenticated;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.post_comments TO service_role;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.post_likes TO anon;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.post_likes TO authenticated;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.post_likes TO service_role;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.post_saves TO anon;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.post_saves TO authenticated;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.post_saves TO service_role;

GRANT REFERENCES, SELECT, TRIGGER ON public.pro_payments TO anon;

GRANT REFERENCES, SELECT, TRIGGER ON public.pro_payments TO authenticated;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.pro_payments TO service_role;

GRANT INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.profile_deletion_requests TO anon;

GRANT INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.profile_deletion_requests TO authenticated;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.profile_deletion_requests TO service_role;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.proposal_counters TO authenticated;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.proposal_counters TO service_role;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.proposals TO anon;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.proposals TO authenticated;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.proposals TO service_role;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.provider_packages TO anon;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.provider_packages TO authenticated;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.provider_packages TO service_role;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.provider_view_logs TO anon;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.provider_view_logs TO authenticated;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.provider_view_logs TO service_role;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.providers TO anon;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.providers TO authenticated;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.providers TO service_role;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.push_subscriptions TO anon;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.push_subscriptions TO authenticated;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.push_subscriptions TO service_role;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.qna_upvotes TO anon;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.qna_upvotes TO authenticated;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.qna_upvotes TO service_role;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.queue_settings TO anon;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.queue_settings TO authenticated;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.queue_settings TO service_role;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.queue_tokens TO authenticated;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.queue_tokens TO service_role;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.ratings TO anon;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.ratings TO authenticated;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.ratings TO service_role;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.reports TO anon;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.reports TO authenticated;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.reports TO service_role;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.request_me_toos TO anon;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.request_me_toos TO authenticated;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.request_me_toos TO service_role;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.requests TO anon;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.requests TO authenticated;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.requests TO service_role;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.saved_searches TO anon;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.saved_searches TO authenticated;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.saved_searches TO service_role;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.settlements TO anon;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.settlements TO authenticated;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.settlements TO service_role;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.societies TO anon;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.societies TO authenticated;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.societies TO service_role;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.society_members TO anon;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.society_members TO authenticated;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.society_members TO service_role;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.spatial_ref_sys TO anon;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.spatial_ref_sys TO authenticated;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.spatial_ref_sys TO service_role;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.stories TO anon;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.stories TO authenticated;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.stories TO service_role;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.story_mutes TO authenticated;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.story_mutes TO service_role;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.story_views TO anon;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.story_views TO authenticated;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.story_views TO service_role;

GRANT REFERENCES, SELECT, TRIGGER ON public.subscription_logs TO anon;

GRANT REFERENCES, SELECT, TRIGGER ON public.subscription_logs TO authenticated;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.subscription_logs TO service_role;

GRANT REFERENCES, SELECT, TRIGGER ON public.subscriptions TO anon;

GRANT REFERENCES, SELECT, TRIGGER ON public.subscriptions TO authenticated;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.subscriptions TO service_role;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.support_tickets TO anon;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.support_tickets TO authenticated;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.support_tickets TO service_role;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.switch_pin_attempts TO service_role;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.terms_acceptances TO anon;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.terms_acceptances TO authenticated;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.terms_acceptances TO service_role;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.tracking_tokens TO service_role;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.user_blocks TO anon;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.user_blocks TO authenticated;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.user_blocks TO service_role;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.user_list_items TO anon;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.user_list_items TO authenticated;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.user_list_items TO service_role;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.user_lists TO anon;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.user_lists TO authenticated;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.user_lists TO service_role;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.user_saved_coupons TO anon;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.user_saved_coupons TO authenticated;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.user_saved_coupons TO service_role;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.user_stamps TO anon;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.user_stamps TO authenticated;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.user_stamps TO service_role;

GRANT DELETE, INSERT, REFERENCES, TRIGGER, TRUNCATE, UPDATE ON public.users TO anon;

GRANT DELETE, INSERT, REFERENCES, TRIGGER, TRUNCATE, UPDATE ON public.users TO authenticated;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.users TO service_role;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.vouches TO anon;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.vouches TO authenticated;

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.vouches TO service_role;


-- ════════════════════════════════════════════════════════════
-- Realtime publication (37)
-- ════════════════════════════════════════════════════════════

ALTER PUBLICATION supabase_realtime ADD TABLE public.agreements;

ALTER PUBLICATION supabase_realtime ADD TABLE public.appointments;

ALTER PUBLICATION supabase_realtime ADD TABLE public.bug_reports;

ALTER PUBLICATION supabase_realtime ADD TABLE public.business_access_sessions;

ALTER PUBLICATION supabase_realtime ADD TABLE public.business_qna;

ALTER PUBLICATION supabase_realtime ADD TABLE public.business_team_members;

ALTER PUBLICATION supabase_realtime ADD TABLE public.business_view_logs;

ALTER PUBLICATION supabase_realtime ADD TABLE public.businesses;

ALTER PUBLICATION supabase_realtime ADD TABLE public.categories;

ALTER PUBLICATION supabase_realtime ADD TABLE public.comment_reactions;

ALTER PUBLICATION supabase_realtime ADD TABLE public.community_posts;

ALTER PUBLICATION supabase_realtime ADD TABLE public.conversations;

ALTER PUBLICATION supabase_realtime ADD TABLE public.endorsements;

ALTER PUBLICATION supabase_realtime ADD TABLE public.gate_passes;

ALTER PUBLICATION supabase_realtime ADD TABLE public.leads;

ALTER PUBLICATION supabase_realtime ADD TABLE public.live_shares;

ALTER PUBLICATION supabase_realtime ADD TABLE public.location_share_grants;

ALTER PUBLICATION supabase_realtime ADD TABLE public.messages;

ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;

ALTER PUBLICATION supabase_realtime ADD TABLE public.pg_rent_dues;

ALTER PUBLICATION supabase_realtime ADD TABLE public.pg_residents;

ALTER PUBLICATION supabase_realtime ADD TABLE public.pg_tickets;

ALTER PUBLICATION supabase_realtime ADD TABLE public.poll_votes;

ALTER PUBLICATION supabase_realtime ADD TABLE public.post_comments;

ALTER PUBLICATION supabase_realtime ADD TABLE public.proposal_counters;

ALTER PUBLICATION supabase_realtime ADD TABLE public.proposals;

ALTER PUBLICATION supabase_realtime ADD TABLE public.provider_view_logs;

ALTER PUBLICATION supabase_realtime ADD TABLE public.providers;

ALTER PUBLICATION supabase_realtime ADD TABLE public.queue_settings;

ALTER PUBLICATION supabase_realtime ADD TABLE public.queue_tokens;

ALTER PUBLICATION supabase_realtime ADD TABLE public.ratings;

ALTER PUBLICATION supabase_realtime ADD TABLE public.reports;

ALTER PUBLICATION supabase_realtime ADD TABLE public.requests;

ALTER PUBLICATION supabase_realtime ADD TABLE public.society_members;

ALTER PUBLICATION supabase_realtime ADD TABLE public.stories;

ALTER PUBLICATION supabase_realtime ADD TABLE public.story_views;

ALTER PUBLICATION supabase_realtime ADD TABLE public.vouches;


-- ════════════════════════════════════════════════════════════
-- Sequences (0)
-- ════════════════════════════════════════════════════════════




-- ════════════════════════════════════════════════════════════
-- Migration ledger (supabase_migrations.schema_migrations) (251)
-- ════════════════════════════════════════════════════════════

-- 20260604044649  create_ratings_table

-- 20260604044700  r3_categories_insert_policy

-- 20260604045218  r4_chat_schema

-- 20260604060617  r5_community_schema

-- 20260604062514  r6_rating_aggregate_trigger

-- 20260604071103  r7_proposal_accept_rls_and_metoo_table

-- 20260604071204  r7_proposals_denormalized_names

-- 20260604082100  r8_notifications_bookmarks_follows_lists

-- 20260604082125  r9_stories_available_now_vouches_endorsements_leaderboard

-- 20260604085218  r10_wallet_loyalty_coupons_settlements

-- 20260604092127  r11_advanced_business_provider

-- 20260604133505  chat_subject_context

-- 20260606122828  create_queue_tables

-- 20260606123933  view_logs_and_bump_metric_update

-- 20260606125905  phase1_spatial_rls_defaults

-- 20260606130340  add_broadcast_radius_to_businesses

-- 20260606132503  provider_view_logs_and_bump_metric_update

-- 20260606132807  agreement_status_enum_extend

-- 20260606133308  community_posts_geo_columns

-- 20260606133315  create_increment_stamp_rpc

-- 20260606133318  create_leaderboard_points

-- 20260606133345  community_posts_nearby_rpc

-- 20260606142607  create_proposal_counters

-- 20260606182700  user_stories_and_location

-- 20260608135150  trust_layer

-- 20260608151140  payments_and_push_subscriptions

-- 20260608153448  societies_subscriptions_pro_escrow

-- 20260608173708  neighborhood_today_rpc

-- 20260609064736  mvp_one_per_owner_cap

-- 20260609065801  poll_votes_unique_constraint

-- 20260619211046  stryt_accept_proposal_and_tracking_rpcs

-- 20260619211149  stryt_restrict_accept_proposal_to_authenticated

-- 20260620232131  kyc_docs_columns

-- 20260620232721  alias_and_comment_phone_share

-- 20260708230119  push_on_notification_insert_vault

-- 20260708235012  business_remote_login_tables

-- 20260708235024  business_can_manage_helper

-- 20260708235101  business_remote_login_rpcs

-- 20260708235248  business_delegate_rls_policies

-- 20260708235407  business_login_pgcrypto_searchpath_fix

-- 20260708235502  business_login_attempt_ambiguity_fix

-- 20260709001422  business_access_approval_notifications

-- 20260709002643  business_login_id_policy_and_suggest

-- 20260709003726  business_access_pending_expiry_and_realtime

-- 20260709003745  business_access_cron_expiry

-- 20260709005335  business_access_30s_and_decide_guard

-- 20260709010418  business_owner_grant_by_identifier

-- 20260710064635  appointment_reschedule_notifications

-- 20260710070445  app_updates_bucket

-- 20260712165551  close_anon_default_privilege_gap

-- 20260713052901  live_location_sharing

-- 20260713055613  remove_sos

-- 20260714064406  client_error_sink

-- 20260715005519  show_name_publicly

-- 20260715221110  booking_and_deal_integrity

-- 20260715221123  drop_weak_proposal_counters_insert_policy

-- 20260715231342  business_login_rate_limit

-- 20260715234512  fix_business_login_rate_limit_transactionality

-- 20260716143758  booking_and_rpc_security

-- 20260716174044  queue_single_active_token

-- 20260716175946  agreement_cancel_and_expiry

-- 20260716195932  businesses_nearby_anon_grant

-- 20260717110255  security_advisor_hardening

-- 20260718065631  switch_pin

-- 20260718065651  walk_in_payment_claim

-- 20260718065900  fix_switch_pin_search_path

-- 20260718070055  rate_limit_switch_pin_change

-- 20260718123122  20260828_switch_pin

-- 20260718123140  20260829_walk_in_payment_claim

-- 20260718123157  20260830_fix_switch_pin_search_path

-- 20260718123213  20260831_rate_limit_switch_pin_change

-- 20260718231957  20260832_community_comment_gating

-- 20260719000831  20260833_business_location_review

-- 20260719002152  20260834_appointment_holds_and_deposit

-- 20260720100432  20260835_appointment_line_items_and_inventory

-- 20260720100532  20260836_request_flow_fixes

-- 20260720100603  20260837_community_post_authoring

-- 20260720100628  20260838_appointment_notification_fixes

-- 20260720100740  20260835b_drop_stale_appointment_create_overloads

-- 20260720195624  notification_metadata

-- 20260720195723  notification_trigger_search_path_hardening

-- 20260723204627  grant_execute_business_scope_helpers

-- 20260723221323  backfill_and_default_user_alias

-- 20260724042150  enforce_business_location_freeze

-- 20260724204816  delivery_agent_phase1_groundwork

-- 20260724212910  delivery_agent_phase2_my_deliveries

-- 20260724214039  delivery_agent_phase3_handoff_and_tracking

-- 20260727000118  entity_passwords

-- 20260727012648  delivery_phase4_a_schema

-- 20260727012742  delivery_phase4_b_batch_rpcs

-- 20260727012823  delivery_phase4_c_appointment_create_tracking

-- 20260727014456  home_delivery_toggle_and_eta

-- 20260727015435  business_active_deliveries_rpc

-- 20260727015744  customer_delivery_progress_only

-- 20260727020455  revoke_anon_on_delivery_rpcs

-- 20260727023259  slot_capacity_and_party_size

-- 20260727023318  booked_slots_with_usage

-- 20260727023908  appointment_create_party_size

-- 20260727024940  revoke_anon_resolve_slot_capacity

-- 20260727083249  entity_password_recovery_a_schema_helpers

-- 20260727084849  entity_password_recovery_b_rpcs

-- 20260727092003  fix_dup_notification_and_party_size_propagation

-- 20260727100208  reschedule_restore_guards_with_party_size

-- 20260727101232  walk_in_party_size

-- 20260727201514  20260858_appointment_create_accepting_guard

-- 20260728191904  20260859_notification_preferences

-- 20260728230009  business_special_hours

-- 20260728230342  rating_owner_reply

-- 20260729003136  delivery_agent_duty

-- 20260729003155  business_active_deliveries_agent_position

-- 20260729003215  confirm_handoff_rate_limit

-- 20260729182515  discovery_radius_removal

-- 20260801203450  delivery_cancellation

-- 20260801203922  delivery_solo_position

-- 20260801204038  delivery_scope_grantable

-- 20260801204811  delivery_batch_in_progress

-- 20260801205454  revoke_anon_on_batch_trigger_fn

-- 20260801215939  stop_seeding_contact_as_name

-- 20260801222158  entity_status_add_deleted

-- 20260801222236  delete_business

-- 20260801222555  delete_business_fix_live_statuses

-- 20260802153014  launch_security_hardening

-- 20260802234218  complete_appointment_on_delivery

-- 20260803130720  index_unindexed_foreign_keys

-- 20260803130747  drop_duplicate_indexes

-- 20260803130919  rls_initplan_wrap_auth_calls

-- 20260803131135  consolidate_multiple_permissive_policies

-- 20260803192757  revoke_anon_execute

-- 20260804084705  revoke_public_execute_definer_fns

-- 20260804201927  push_trigger_apikey_header

-- 20260910184238  out_of_range_appointment_requests

-- 20260911004544  20260957_queue_waiting_line

-- 20260912193124  20260958_capture_database_only_objects

-- 20260912215358  20260897_daily_limit_advisory_lock

-- 20260912215401  20260935_reschedule_preserve_payment_and_package

-- 20260912215403  20260947_appointment_notifications_v2

-- 20260912215406  20260948_delivery_notifications_v2

-- 20260912215408  20260949_community_notifications_v2

-- 20260912215410  20260950_bulk_deal_notifications_v2

-- 20260912215418  20260951_location_notifications_v2

-- 20260912215421  20260952_custom_payment_notifications_v2

-- 20260912215424  20260953_trust_safety_notifications_v2

-- 20260912215426  20260954_discovery_notifications_v2

-- 20260912215428  20260955_proposal_notifications_v2

-- 20260912215431  20260956_identity_system_notifications_v2

-- 20260912222837  20260959_group_buy_unlock_null_owner_guard

-- 20260912230006  20260960_queue_tokens_stage3_lockdown

-- 20260914200956  20260961_ci_readonly_role

-- 20260914203200  20260962_pin_function_search_paths

-- 20260914204000  20260963_revoke_anon_security_definers

-- 20260914205500  20260964_drop_obsolete_bulk_deal_token_redeem

-- 20260914212500  20260965_harden_secdef_authorization

-- 20260914213500  20260966_column_level_pii_lockdown

-- 20260914221353  20260967_hide_handoff_code_from_rpc_results

-- 20260915163206  20260968_users_sensitive_columns_lockdown

-- 20260915163208  20260969_agreements_no_direct_client_writes

-- 20260915163209  20260970_appointments_customer_updates_via_functions

-- 20260915163211  20260971_stories_ownership_and_visibility

-- 20260915163940  20260972_provider_leads_rpc_and_lead_sender_check

-- 20260918194927  20260973_messages_insert_policy_block_check

-- 20260918194930  20260974_fix_dead_column_references

-- 20260918194932  20260975_request_notifications_match_category_group

-- 20260918194935  20260976_proposal_counter_dead_column

-- 20260918194937  20260977_request_notifications_no_duplicates

-- 20260918194939  20260978_admin_actions_audit_log

-- 20260918194942  20260979_bulk_deal_close_deposit_column

-- 20260918194946  20260980_notifications_insert_authorized

-- 20260918194948  20260981_deletion_request_prev_visibility

-- 20260918194950  20260982_moderation_tells_the_author

-- 20260918194953  20260983_entity_password_lockout_per_attempter

-- 20260918194956  20260984_password_change_notice

-- 20260918194958  20260985_catalog_stock_delta

-- 20260918195000  20260986_search_nearby_and_category_counts

-- 20260918195003  20260987_live_share_ends_with_last_recipient

-- 20260918195005  20260988_emergency_contact_by_identifier

-- 20260918195007  20260989_rls_initplan_and_fk_indexes

-- 20260918195010  20260990_community_moderation

-- 20260918195012  20260991_moderation_text_everywhere

-- 20260920045700  20260992_tracking_tokens_not_world_readable

-- 20260920055035  20260993_customer_onboarding

-- 20260920072620  20260994_users_phone_column_lockdown

-- 20260920091820  20260995_drop_escrow_surface

-- 20260920091824  20260996_product_analytics

-- 20260920140415  20260997_onboarding_requires_phone

-- 20261018114121  20260998_phone_auth_bridge

-- 20261116122224  20261020_retention

-- 20261125095038  20261026_onboarding_legal_version_sync

-- 20261125114235  20261022_multi_persona_storefront

-- 20261125120427  20261025_teleportation_and_telemetry_hardening

-- 20261125130956  20261027_public_profile_privacy

-- 20261125131020  20261027_gate_pass_society_authorization

-- 20261125131028  20261027_boost_owner_authorization

-- 20261125131045  20261027_broadcast_offer_owner_check

-- 20261125131051  20261027_broadcast_listing_owner_check

-- 20261125131100  20261027_leaderboard_client_write_lock

-- 20261125132505  20261023_catalog_reservation_rpc_lock

-- 20261125132750  20261023_proposal_counter_insert_lock

-- 20261125132819  20261023_handoff_code_guard

-- 20261125132918  20261023_paid_pledge_guard

-- 20261125132923  20261023_password_lockout_cap

-- 20261125133414  20261021_delivery_live_tracking_enabled

-- 20261125133439  20261027_trusted_leaderboard_awards

-- 20261125135015  20261024_harden_geofence_discovery_invoker

-- 20261126124428  20261126_notification_realtime_scope_fixes

-- 20261126174853  push_scope_payload

-- 20261130230425  20261202_remove_medical_vertical

-- 20261203074837  20261203010000_restore_appointment_status_notifications

-- 20261203075516  20261203020000_fix_payment_rejected_notif_actor

-- 20261204080251  20261204010000_seller_enabled_features

-- 20261204080253  20261204013000_seller_feature_enforcement

-- 20261204080256  20261204011000_release_team_access

-- 20261204080259  20261204012000_release_notification_hats

-- 20261204080302  20261204014000_team_chat_notification_privacy

-- 20261204080303  20261204015000_require_delivery_duty_eligibility

-- 20261205161541  20261204020200_recent_notification_digest

-- 20261205161604  20261204020300_recent_notification_digest_push

-- 20261205162013  20261204032000_private_login_phone_and_whatsapp

-- 20261205162027  20261204032050_restore_safe_profile_column_reads

-- 20261205162037  20261204032300_require_single_lead_target

-- 20261205162059  20261204040000_listing_category_review

-- 20261205162107  20261204040100_cleanup_deleted_listing_category_requests

-- 20261205162113  20261205000100_immutable_lead_identities

-- 20261205162124  20261205000200_fix_rating_reply_notification_access

-- 20261206203458  20261206020000_clickwrap_and_legal_version_sync

-- 20261207180529  20261207010000_pg_setup_profile_and_trigger_fixes

-- 20261209180035  20261209010000_daily_customer_numbers

-- 20261209180051  20261209020000_my_engagement_summary

-- 20261210081059  20261210010000_pg_room_counts_without_stock_tracking

-- 20261210101110  20261210020000_account_suspension

-- 20261213192203  20261213010000_seller_plan_pilot

-- 20261213192219  20261214010000_seller_free_year

-- 20261213192235  20261214020000_seller_entitlements

-- 20261213192251  20261214030000_seller_plan_admin

-- 20261213192309  20261214040000_seller_workflows

-- 20261213192653  20261214050000_seller_subscription_notifications

-- 20261214214015  20261214100000_listing_idempotency_and_contact_guard

-- 20261214214018  20261214110000_discovery_reach_and_radius

-- 20261214214020  20261214120000_follow_request_notice_names

-- 20261214214023  20261214130000_close_unused_rpcs_and_map_table

-- 20261214214026  20261214140000_blocking_and_unsolicited_notices

-- 20261214214028  20261214150000_authorship_and_comment_rules

-- 20261214214031  20261214160000_client_write_guards

-- 20261214214033  20261214170000_abuse_limits

-- 20261214214036  20261214180000_verified_identifier_lookup

-- 20261214214038  20261214190000_queue_idle_close_needs_waiting

-- 20261214214041  20261214200000_release_issue_001_011_gaps

-- 20261215165700  20261215100000_service_walkin_payment_and_claim_idempotency

-- 20261215165702  20261215110000_search_radius_distance_order

-- 20261215165705  20261215120000_search_radius_boundary_precision

-- 20261215180440  20261215130000_privacy_verification_notes_and_retention_cleanup

-- 20261215180443  20261215140000_fix_location_freeze_caller_check


-- ════════════════════════════════════════════════════════════
-- Cron jobs (14)
-- ════════════════════════════════════════════════════════════

-- cron job close-expired-bulk-deals  schedule=*/10 * * * *  active=t
-- select public.close_expired_bulk_deals();

-- cron job close-expired-business-sessions  schedule=* * * * *  active=t
-- select public.close_expired_business_sessions()

-- cron job close-stale-queues  schedule=*/10 * * * *  active=t
-- select public.close_stale_queue_tokens();

-- cron job escalate-overdue-delivery-orders  schedule=*/5 * * * *  active=t
-- select public.escalate_overdue_delivery_orders();

-- cron job expire-stale-asap-orders  schedule=* * * * *  active=t
-- select public.expire_stale_asap_orders();

-- cron job expire-stale-rows  schedule=*/5 * * * *  active=t
-- select public.expire_stale_rows();

-- cron job notify-ended-polls  schedule=*/10 * * * *  active=t
-- select public.notify_ended_polls();

-- cron job nudge-pending-asap-orders  schedule=* * * * *  active=t
-- select public.nudge_pending_asap_orders();

-- cron job purge-expired-stories  schedule=17 3 * * *  active=t
-- select public.purge_expired_stories();

-- cron job purge-old-rows  schedule=17 3 * * *  active=t
-- select public.purge_old_rows();

-- cron job refresh-seller-snapshot  schedule=0 21 * * *  active=t
-- refresh materialized view concurrently analytics.seller_snapshot;

-- cron job seller-plan-reminders  schedule=*/10 * * * *  active=t
-- select stryt_plans.send_reminders()

-- cron job stryt-recent-digest-push  schedule=*/15 * * * *  active=t
-- select public.enqueue_recent_notification_digest_pushes()

-- cron job sweep-stale-appointments  schedule=*/15 * * * *  active=t
-- select public.sweep_stale_appointments();

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createClient } from "@supabase/supabase-js";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const envContent = fs.readFileSync(path.join(ROOT, ".env"), "utf8");
const envVars = {};
for (const line of envContent.split(/\r?\n/)) {
  const m = line.match(/^\s*([A-Za-z0-9_]+)\s*=\s*(.+)\s*$/);
  if (m) envVars[m[1]] = m[2].replace(/^["']|["']$/g, "").trim();
}

const sb = createClient(envVars.VITE_SUPABASE_URL || "", envVars.SUPABASE_SERVICE_ROLE_KEY || "");

const BUSINESS_ID = "b_banyan_roast_bake";
const PROVIDER_ID = "p_meera_yoga_coach";
const OLD_NAIL_BIZ_ID = "b_c2ed8ba6ed464b6cbac7ee6c5a4e0b29";

const ALL_DAY_HOURS = JSON.stringify({
  v: 2,
  mode: "weekly",
  slotDurationMin: 30,
  days: Object.fromEntries(
    ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => [
      d,
      { open: true, ranges: [{ from: "07:30", to: "22:30" }] },
    ])
  ),
});

const PROVIDER_HOURS = JSON.stringify({
  v: 2,
  mode: "weekly",
  slotDurationMin: 60,
  days: Object.fromEntries(
    ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => [
      d,
      { open: true, ranges: [{ from: "06:00", to: "20:30" }] },
    ])
  ),
});

async function cleanWhereIn(table, column, values) {
  if (!values || values.length === 0) return;
  const { error } = await sb.from(table).delete().in(column, values);
  if (error) throw new Error(`Cleanup failed on ${table}.${column}: ${error.message}`);
}

async function resolveUser(label, filterFn) {
  const { data, error } = await filterFn();
  if (error) throw new Error(`Failed looking up ${label}: ${error.message}`);
  if (!data) throw new Error(`Missing account for ${label}`);
  return data;
}

async function main() {
  const dryRun = process.argv.includes("--dry-run");

  const [uBiz, uProv, uRider, uTeam] = await Promise.all([
    resolveUser("9111111111", () =>
      sb.from("users").select("id,name,phone,email,roles").in("phone", ["+919111111111", "919111111111"]).maybeSingle()
    ),
    resolveUser("9222222222", () =>
      sb.from("users").select("id,name,phone,email,roles").in("phone", ["+919222222222", "919222222222"]).maybeSingle()
    ),
    resolveUser("9333333333", () =>
      sb.from("users").select("id,name,phone,email,roles").in("phone", ["+919333333333", "919333333333"]).maybeSingle()
    ),
    resolveUser("zetax.business@gmail.com", () =>
      sb.from("users").select("id,name,phone,email,roles").ilike("email", "zetax.business@gmail.com").maybeSingle()
    ),
  ]);

  console.log("Resolved accounts:", {
    owner_9111: uBiz.id,
    provider_9222: uProv.id,
    rider_9333: uRider.id,
    team_zetax: `${uTeam.id} (${uTeam.email})`,
  });

  if (dryRun) {
    console.log("--dry-run complete; nothing modified.");
    return;
  }

  // ── 1. Clean scoped stale entities for 9111 / 9222 / 9333 ───────────────────
  const targetUserIds = [uBiz.id, uProv.id, uRider.id];
  const { data: priorBiz } = await sb.from("businesses").select("id").in("owner_user_id", targetUserIds);
  const { data: priorProv } = await sb.from("providers").select("id").in("user_id", targetUserIds);
  const bizIdsToClean = Array.from(new Set([OLD_NAIL_BIZ_ID, BUSINESS_ID, ...(priorBiz ?? []).map((b) => b.id)]));
  const provIdsToClean = Array.from(new Set([PROVIDER_ID, ...(priorProv ?? []).map((p) => p.id)]));

  await cleanWhereIn("business_access_sessions", "business_id", bizIdsToClean);
  await cleanWhereIn("business_access_sessions", "grantee_user_id", targetUserIds);
  await cleanWhereIn("delivery_agent_duty", "user_id", [uRider.id, uTeam.id]);
  await cleanWhereIn("business_qna", "business_id", bizIdsToClean);
  await cleanWhereIn("business_portfolio_items", "business_id", bizIdsToClean);
  await cleanWhereIn("queue_settings", "business_id", bizIdsToClean);
  await cleanWhereIn("catalog_items", "business_id", bizIdsToClean);
  await cleanWhereIn("portfolio_items", "provider_id", provIdsToClean);
  await cleanWhereIn("catalog_items", "provider_id", provIdsToClean);
  await cleanWhereIn("vouches", "provider_id", provIdsToClean);
  await cleanWhereIn("endorsements", "provider_id", provIdsToClean);
  await cleanWhereIn("ratings", "ratee_id", [...bizIdsToClean, ...provIdsToClean]);
  await cleanWhereIn("stories", "owner_id", [...bizIdsToClean, ...provIdsToClean]);
  await cleanWhereIn("community_posts", "author_ref_id", [...bizIdsToClean, ...provIdsToClean]);
  await cleanWhereIn("providers", "id", provIdsToClean);
  await cleanWhereIn("businesses", "id", bizIdsToClean);

  // ── 2. Update the 3 test users (leave zetax.business@gmail.com user untouched) ──
  const userUpdates = [
    {
      id: uBiz.id,
      patch: {
        name: "Kabir Deshmukh",
        alias: "kabir_deshmukh",
        roles: ["customer", "business_owner"],
        area: "Fatima Nagar",
        city: "Pune",
        lat: 18.5062,
        lng: 73.9265,
        avatar: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=400&q=80",
        show_name_publicly: true,
        show_phone_publicly: true,
        show_city_publicly: true,
        customer_enabled: true,
      },
    },
    {
      id: uProv.id,
      patch: {
        name: "Meera Kulkarni",
        alias: "meera_kulkarni",
        email: "meera.mobility@gmail.com",
        roles: ["customer", "provider"],
        area: "Fatima Nagar",
        city: "Pune",
        lat: 18.5051,
        lng: 73.9248,
        avatar: "https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&w=400&q=80",
        show_name_publicly: true,
        show_phone_publicly: true,
        show_city_publicly: true,
        customer_enabled: true,
      },
    },
    {
      id: uRider.id,
      patch: {
        name: "Rohan Verma",
        alias: "rohan_verma",
        roles: ["customer"],
        area: "Suryalok Nagari",
        city: "Pune",
        lat: 18.5036,
        lng: 73.9234,
        avatar: "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=400&q=80",
        show_name_publicly: true,
        show_phone_publicly: true,
        show_city_publicly: true,
        customer_enabled: true,
      },
    },
  ];
  for (const u of userUpdates) {
    const { error } = await sb.from("users").update(u.patch).eq("id", u.id);
    if (error) throw new Error(`User update failed (${u.id}): ${error.message}`);
  }
  console.log("Updated 3 user profiles (Kabir, Meera, Rohan).");

  // ── 3. Insert fresh Business for 9111111111 (Kabir Deshmukh) ───────────────
  const { error: bizErr } = await sb.from("businesses").insert({
    id: BUSINESS_ID,
    owner_user_id: uBiz.id,
    name: "Banyan Roast & Bake",
    slug: "banyan-roast-bake",
    category_id: "c-food-cafe",
    category_name: "Café & Bakery",
    sub_category: "Artisan Bakery & Specialty Coffee",
    description:
      "Neighborhood micro-bakery & specialty coffee bar in Fatima Nagar. Freshly baked wild-yeast sourdough, flaky butter croissants, small-batch cold brews, and warm table seating with fast doorstep delivery across Hadapsar, Amanora, and Wanowrie.",
    address_line1: "Shop 4, Banyan Courtyard, Fatima Nagar",
    city: "Pune",
    pincode: "411013",
    lat: 18.5062,
    lng: 73.9265,
    phone: "+919111111111",
    email: "hello@banyanroast.in",
    show_phone_publicly: true,
    show_email_publicly: true,
    location_public: true,
    hours: ALL_DAY_HOURS,
    is_open_now: true,
    is_available_now: true,
    is_new: false,
    status: "ACTIVE",
    cover_image: "https://images.unsplash.com/photo-1554118811-1e0d58224f24?auto=format&fit=crop&w=1200&q=80",
    gallery: [
      "https://images.unsplash.com/photo-1554118811-1e0d58224f24?auto=format&fit=crop&w=1200&q=80",
      "https://images.unsplash.com/photo-1442512595331-e89e73853f31?auto=format&fit=crop&w=800&q=75",
      "https://images.unsplash.com/photo-1509042239860-f550ce710b93?auto=format&fit=crop&w=800&q=75",
      "https://images.unsplash.com/photo-1509440159596-0249088772ff?auto=format&fit=crop&w=800&q=75",
    ],
    rating_avg: 5,
    rating_count: 2,
    view_count: 214,
    is_featured: true,
    is_verified: true,
    verification_status: "APPROVED",
    verification_reason: "FSSAI registration and storefront location verified.",
    verification_reviewed_at: new Date().toISOString(),
    verification_reviewed_by: "system",
    tags: ["Fresh Sourdough", "Specialty Coffee", "100% Veg", "Eggless Cakes", "Free Wi-Fi"],
    price_for_two: 450,
    delivery_time: "20-30 mins",
    offer_text: "15% off morning pastry boxes & sourdough loaves before 11 AM",
    upi_id: "banyanroast@okicici",
    package_key: "dining",
    operating_model: "FOOD_DINING_TAKEAWAY",
    fulfillment_capabilities: { delivery: true, pickup: true, appointments: true, queue: true },
    bookings_enabled: true,
    delivery_enabled: true,
    delivery_radius_km: 8,
    delivery_fee: 20,
    free_delivery_above: 350,
    min_order_amount: 99,
    delivery_prep_min: 20,
    delivery_proof_allowed: true,
    default_slot_capacity: 4,
    broadcast_radius: 10,
    broadcast_radius_km: 10,
    owner_enabled: true,
    payment_timing: "AT_APPOINTMENT",
    deposit_percent: 0,
  });
  if (bizErr) throw new Error(`Business insert failed: ${bizErr.message}`);

  const bizCatalog = [
    {
      id: "ci_banyan_1",
      business_id: BUSINESS_ID,
      provider_id: null,
      name: "Country Seeded Sourdough Loaf (500g)",
      description: "24-hour cold-fermented sourdough crusted with toasted sesame, flax, and sunflower seeds.",
      price: 260,
      sale_price: 230,
      image: "https://images.unsplash.com/photo-1509440159596-0249088772ff?auto=format&fit=crop&w=600&q=75",
      stock_status: "IN_STOCK",
      is_food: true,
      is_veg: true,
      best_seller: true,
      inventory_type: "FINITE",
      quantity: 14,
      slot_capacity: 6,
      max_party_size: 1,
      sort_order: 0,
    },
    {
      id: "ci_banyan_2",
      business_id: BUSINESS_ID,
      provider_id: null,
      name: "Chikmagalur Estate Pour-Over & Cortado",
      description: "Single-origin medium roast pulled fresh with steamed microfoam or chilled over crystal ice.",
      price: 190,
      image: "https://images.unsplash.com/photo-1509042239860-f550ce710b93?auto=format&fit=crop&w=600&q=75",
      stock_status: "IN_STOCK",
      is_food: true,
      is_veg: true,
      best_seller: true,
      inventory_type: "INFINITE",
      slot_capacity: 8,
      max_party_size: 1,
      sort_order: 1,
    },
    {
      id: "ci_banyan_3",
      business_id: BUSINESS_ID,
      provider_id: null,
      name: "Belgian Dark Chocolate Truffle Cake (500g)",
      description: "Eggless 54% Belgian dark ganache sponge — ideal for birthdays and neighborhood celebrations.",
      price: 680,
      sale_price: 620,
      image: "https://images.unsplash.com/photo-1578985545062-69928b1d9587?auto=format&fit=crop&w=600&q=75",
      stock_status: "IN_STOCK",
      is_food: true,
      is_veg: true,
      best_seller: true,
      inventory_type: "FINITE",
      quantity: 6,
      slot_capacity: 4,
      max_party_size: 1,
      sort_order: 2,
    },
    {
      id: "ci_banyan_4",
      business_id: BUSINESS_ID,
      provider_id: null,
      name: "Classic Latte & Croissant Combo",
      description: "Double-shot latte paired with a warm laminated French butter croissant baked at dawn.",
      price: 290,
      image: "https://images.unsplash.com/photo-1572442388796-11668a67e53d?auto=format&fit=crop&w=600&q=75",
      stock_status: "IN_STOCK",
      is_food: true,
      is_veg: true,
      best_seller: false,
      inventory_type: "INFINITE",
      slot_capacity: 6,
      max_party_size: 1,
      sort_order: 3,
    },
    {
      id: "ci_banyan_5",
      business_id: BUSINESS_ID,
      provider_id: null,
      name: "Roasted Pesto & Paneer Panini",
      description: "Pressed artisan ciabatta filled with basil walnut pesto, grilled paneer, and sundried tomatoes.",
      price: 240,
      image: "https://images.unsplash.com/photo-1528735602780-2552fd46c7af?auto=format&fit=crop&w=600&q=75",
      stock_status: "IN_STOCK",
      is_food: true,
      is_veg: true,
      best_seller: false,
      inventory_type: "INFINITE",
      slot_capacity: 6,
      max_party_size: 1,
      sort_order: 4,
    },
    {
      id: "ci_banyan_6",
      business_id: BUSINESS_ID,
      provider_id: null,
      name: "Cold Brew Bottle (500ml Concentrate)",
      description: "18-hour steeped estate Arabica concentrate — makes 4–5 iced coffees at home.",
      price: 360,
      image: "https://images.unsplash.com/photo-1461023058943-07fcbe16d735?auto=format&fit=crop&w=600&q=75",
      stock_status: "LIMITED",
      is_food: true,
      is_veg: true,
      best_seller: false,
      inventory_type: "FINITE",
      quantity: 4,
      slot_capacity: 4,
      max_party_size: 1,
      sort_order: 5,
    },
  ];
  const { error: bcErr } = await sb.from("catalog_items").insert(bizCatalog);
  if (bcErr) throw new Error(`Business catalog failed: ${bcErr.message}`);

  const { error: bpErr } = await sb.from("business_portfolio_items").insert([
    {
      id: "bp_banyan_1",
      business_id: BUSINESS_ID,
      url: "https://images.unsplash.com/photo-1554118811-1e0d58224f24?auto=format&fit=crop&w=800&q=75",
      caption: "Sunlit indoor & courtyard coffee seating",
    },
    {
      id: "bp_banyan_2",
      business_id: BUSINESS_ID,
      url: "https://images.unsplash.com/photo-1442512595331-e89e73853f31?auto=format&fit=crop&w=800&q=75",
      caption: "Morning pour-over & espresso bar",
    },
    {
      id: "bp_banyan_3",
      business_id: BUSINESS_ID,
      url: "https://images.unsplash.com/photo-1509440159596-0249088772ff?auto=format&fit=crop&w=800&q=75",
      caption: "Fresh out-of-the-deck sourdough loaves at 8 AM",
    },
    {
      id: "bp_banyan_4",
      business_id: BUSINESS_ID,
      url: "https://images.unsplash.com/photo-1578985545062-69928b1d9587?auto=format&fit=crop&w=800&q=75",
      caption: "Custom eggless celebration cakes made to order",
    },
  ]);
  if (bpErr) throw new Error(`Business portfolio failed: ${bpErr.message}`);

  const { error: qErr } = await sb.from("queue_settings").insert({
    business_id: BUSINESS_ID,
    is_open: true,
    avg_service_min: 8,
    last_activity_at: new Date().toISOString(),
  });
  if (qErr) throw new Error(`Queue settings failed: ${qErr.message}`);

  const { error: qnaErr } = await sb.from("business_qna").insert([
    {
      id: "qna_banyan_1",
      business_id: BUSINESS_ID,
      asker_user_id: uProv.id,
      question: "Are all your cakes and pastries 100% eggless?",
      answer: "Yes! Every cake, pastry, and sourdough loaf baked here is 100% vegetarian and eggless.",
      answered_at: new Date(Date.now() - 86400_000).toISOString(),
      upvotes: 5,
    },
    {
      id: "qna_banyan_2",
      business_id: BUSINESS_ID,
      asker_user_id: uRider.id,
      question: "Do you deliver hot coffee in spill-proof packaging?",
      answer: "Yes, all hot & iced beverages go out in double-sealed spill-proof flasks within 20–30 minutes.",
      answered_at: new Date(Date.now() - 43200_000).toISOString(),
      upvotes: 3,
    },
  ]);
  if (qnaErr) throw new Error(`Business QnA failed: ${qnaErr.message}`);

  // ── 4. Insert fresh Provider for 9222222222 (Meera Kulkarni) ───────────────
  const { error: provErr } = await sb.from("providers").insert({
    id: PROVIDER_ID,
    user_id: uProv.id,
    display_name: "Meera Kulkarni — Yoga & Mobility Coach",
    category_id: "c-fit-trainer",
    category_name: "Personal Trainer",
    sub_category: "Vinyasa Yoga • Posture Rehab • Breathwork",
    bio: "RYT-500 certified yoga, functional mobility, and posture rehabilitation coach serving Amanora, Fatima Nagar, Hadapsar & Koregaon Park. Customized 1-on-1 home visits, desk-neck/back pain recovery programs, prenatal wellness flows, and small-group society morning batches.",
    avatar: "https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&w=400&q=80",
    lat: 18.5051,
    lng: 73.9248,
    service_radius_km: 12,
    starting_price: 600,
    availability_note: PROVIDER_HOURS,
    status: "ACTIVE",
    is_verified: true,
    verification_status: "APPROVED",
    verification_reason: "RYT-500 coaching certificate and government ID verified.",
    verification_reviewed_at: new Date().toISOString(),
    verification_reviewed_by: "system",
    rating_avg: 5,
    rating_count: 2,
    jobs_done: 94,
    response_time: "Within 10 mins",
    is_new: false,
    skills: [
      "Vinyasa Yoga",
      "Posture Rehab",
      "Breathwork & Pranayama",
      "Core Mobility",
      "Prenatal Wellness",
      "Guided Meditation",
    ],
    phone: "+919222222222",
    email: "meera.mobility@gmail.com",
    upi_id: "meera.mobility@okaxis",
    show_phone_publicly: true,
    show_email_publicly: true,
    location_public: true,
    payment_timing: "AT_APPOINTMENT",
    deposit_percent: 0,
    is_available_now: true,
    is_open_now: true,
    package_key: "fitness",
    bookings_enabled: true,
    owner_enabled: true,
    lead_credits: 40,
    view_count: 142,
  });
  if (provErr) throw new Error(`Provider insert failed: ${provErr.message}`);

  const provCatalog = [
    {
      id: "ci_meera_1",
      provider_id: PROVIDER_ID,
      business_id: null,
      name: "1-on-1 Mobility & Posture Assessment (60 min)",
      description: "Full spinal, hip, and shoulder mobility check plus a tailored home-visit stretching & yoga flow.",
      price: 600,
      image: "https://images.unsplash.com/photo-1518611012118-696072aa579a?auto=format&fit=crop&w=600&q=75",
      stock_status: "IN_STOCK",
      best_seller: true,
      sort_order: 0,
      is_food: false,
      inventory_type: "INFINITE",
      slot_capacity: 1,
      max_party_size: 1,
    },
    {
      id: "ci_meera_2",
      provider_id: PROVIDER_ID,
      business_id: null,
      name: "Desk-Worker Back & Neck Rehab Session",
      description: "Targeted myofascial release, thoracic mobility, and core stabilization for long work-from-home hours.",
      price: 850,
      image: "https://images.unsplash.com/photo-1571019613454-1cb2f99b2d8b?auto=format&fit=crop&w=600&q=75",
      stock_status: "IN_STOCK",
      best_seller: true,
      sort_order: 1,
      is_food: false,
      inventory_type: "INFINITE",
      slot_capacity: 1,
      max_party_size: 1,
    },
    {
      id: "ci_meera_3",
      provider_id: PROVIDER_ID,
      business_id: null,
      name: "Couple / Family Home Yoga Session",
      description: "Guided 60-minute energizing Vinyasa & pranayama session at your home for 2–4 family members.",
      price: 1200,
      image: "https://images.unsplash.com/photo-1540497077202-7c8a3999166f?auto=format&fit=crop&w=600&q=75",
      stock_status: "IN_STOCK",
      best_seller: false,
      sort_order: 2,
      is_food: false,
      inventory_type: "INFINITE",
      slot_capacity: 1,
      max_party_size: 4,
    },
    {
      id: "ci_meera_4",
      provider_id: PROVIDER_ID,
      business_id: null,
      name: "8-Session Monthly Transformation Pack",
      description: "Twice-weekly structured coaching with progressive flexibility tracking and daily breathwork plan.",
      price: 4400,
      sale_price: 3999,
      image: "https://images.unsplash.com/photo-1574680096145-d05b474e2155?auto=format&fit=crop&w=600&q=75",
      stock_status: "IN_STOCK",
      best_seller: true,
      sort_order: 3,
      is_food: false,
      inventory_type: "INFINITE",
      slot_capacity: 1,
      max_party_size: 1,
    },
    {
      id: "ci_meera_5",
      provider_id: PROVIDER_ID,
      business_id: null,
      name: "Evening Breathwork & Deep Rest Session (45 min)",
      description: "Guided pranayama, box breathing, and Yoga Nidra relaxation for better sleep quality.",
      price: 500,
      image: "https://images.unsplash.com/photo-1517836357463-d25dfeac3438?auto=format&fit=crop&w=600&q=75",
      stock_status: "IN_STOCK",
      best_seller: false,
      sort_order: 4,
      is_food: false,
      inventory_type: "INFINITE",
      slot_capacity: 2,
      max_party_size: 2,
    },
  ];
  const { error: pcErr } = await sb.from("catalog_items").insert(provCatalog);
  if (pcErr) throw new Error(`Provider catalog failed: ${pcErr.message}`);

  const { error: ppErr } = await sb.from("portfolio_items").insert([
    {
      id: "pp_meera_1",
      provider_id: PROVIDER_ID,
      url: "https://images.unsplash.com/photo-1518611012118-696072aa579a?auto=format&fit=crop&w=800&q=75",
      caption: "Morning functional flow & core mobility coaching",
      sort_order: 0,
    },
    {
      id: "pp_meera_2",
      provider_id: PROVIDER_ID,
      url: "https://images.unsplash.com/photo-1571019613454-1cb2f99b2d8b?auto=format&fit=crop&w=800&q=75",
      caption: "Guided posture correction & lower-back alignment",
      sort_order: 1,
    },
    {
      id: "pp_meera_3",
      provider_id: PROVIDER_ID,
      url: "https://images.unsplash.com/photo-1540497077202-7c8a3999166f?auto=format&fit=crop&w=800&q=75",
      caption: "1-on-1 strength & flexibility progression",
      sort_order: 2,
    },
    {
      id: "pp_meera_4",
      provider_id: PROVIDER_ID,
      url: "https://images.unsplash.com/photo-1574680096145-d05b474e2155?auto=format&fit=crop&w=800&q=75",
      caption: "Neighborhood garden sunrise group batch",
      sort_order: 3,
    },
  ]);
  if (ppErr) throw new Error(`Provider portfolio failed: ${ppErr.message}`);

  // ── 5. Reviews, Vouches & Endorsements ─────────────────────────────────────
  const { error: revErr } = await sb.from("ratings").insert([
    {
      id: "rv_banyan_1",
      rater_user_id: uProv.id,
      ratee_type: "BUSINESS",
      ratee_id: BUSINESS_ID,
      rating: 5,
      comment: "Their seeded sourdough and Estate Cortado are unmatched in Fatima Nagar. Always delivered warm in 20 minutes!",
      is_verified_booking: true,
      owner_reply: "Thank you Meera! Fresh loaves come out every morning at 8 AM.",
      owner_reply_at: new Date(Date.now() - 86400_000).toISOString(),
      created_at: new Date(Date.now() - 2 * 86400_000).toISOString(),
    },
    {
      id: "rv_banyan_2",
      rater_user_id: uRider.id,
      ratee_type: "BUSINESS",
      ratee_id: BUSINESS_ID,
      rating: 5,
      comment: "Ordered the Belgian chocolate cake and paninis for a family get-together. Super neat spill-proof packing!",
      is_verified_booking: true,
      owner_reply: "Glad everyone enjoyed it, Rohan!",
      owner_reply_at: new Date(Date.now() - 43200_000).toISOString(),
      created_at: new Date(Date.now() - 3 * 86400_000).toISOString(),
    },
    {
      id: "rv_meera_1",
      rater_user_id: uBiz.id,
      ratee_type: "PROVIDER",
      ratee_id: PROVIDER_ID,
      rating: 5,
      comment: "Three weeks of Meera's posture rehab sessions completely fixed my shoulder stiffness from standing at the café bar.",
      is_verified_booking: true,
      owner_reply: "So glad your shoulders feel much lighter now, Kabir! Keep up the daily 10-minute stretches.",
      owner_reply_at: new Date(Date.now() - 72000_000).toISOString(),
      created_at: new Date(Date.now() - 4 * 86400_000).toISOString(),
    },
    {
      id: "rv_meera_2",
      rater_user_id: uRider.id,
      ratee_type: "PROVIDER",
      ratee_id: PROVIDER_ID,
      rating: 5,
      comment: "Booked the family morning flow for my parents. Extremely patient, punctual, and adapts every pose gently.",
      is_verified_booking: true,
      owner_reply: "Thank you Rohan! It is always a joy coaching your family.",
      owner_reply_at: new Date(Date.now() - 36000_000).toISOString(),
      created_at: new Date(Date.now() - 5 * 86400_000).toISOString(),
    },
  ]);
  if (revErr) throw new Error(`Ratings insert failed: ${revErr.message}`);

  const { error: vErr } = await sb.from("vouches").insert([
    { from_user_id: uBiz.id, provider_id: PROVIDER_ID },
    { from_user_id: uRider.id, provider_id: PROVIDER_ID },
  ]);
  if (vErr) throw new Error(`Vouches insert failed: ${vErr.message}`);

  const { error: eErr } = await sb.from("endorsements").insert([
    { from_user_id: uBiz.id, provider_id: PROVIDER_ID, skill: "Posture Rehab" },
    { from_user_id: uBiz.id, provider_id: PROVIDER_ID, skill: "Core Mobility" },
    { from_user_id: uRider.id, provider_id: PROVIDER_ID, skill: "Vinyasa Yoga" },
    { from_user_id: uRider.id, provider_id: PROVIDER_ID, skill: "Breathwork & Pranayama" },
  ]);
  if (eErr) throw new Error(`Endorsements insert failed: ${eErr.message}`);

  // ── 6. Stories (lowercase owner_type for activeFor/highlightsFor) & Posts ──
  const expiresAt = new Date(Date.now() + 72 * 60 * 60 * 1000).toISOString();
  const { error: stErr } = await sb.from("stories").insert([
    {
      id: "st_banyan_1",
      owner_type: "business",
      owner_id: BUSINESS_ID,
      author_name: "Banyan Roast & Bake",
      author_avatar: "https://images.unsplash.com/photo-1554118811-1e0d58224f24?auto=format&fit=crop&w=1200&q=80",
      image_url: "https://images.unsplash.com/photo-1509440159596-0249088772ff?auto=format&fit=crop&w=800&q=75",
      caption: "Fresh Sourdough Batch Out Now — 15% off before 11 AM",
      cta: "None",
      expires_at: expiresAt,
      user_id: uBiz.id,
      lat: 18.5062,
      lng: 73.9265,
      visibility: "everyone",
      is_highlighted: true,
    },
    {
      id: "st_banyan_2",
      owner_type: "business",
      owner_id: BUSINESS_ID,
      author_name: "Banyan Roast & Bake",
      author_avatar: "https://images.unsplash.com/photo-1554118811-1e0d58224f24?auto=format&fit=crop&w=1200&q=80",
      image_url: "https://images.unsplash.com/photo-1509042239860-f550ce710b93?auto=format&fit=crop&w=800&q=75",
      caption: "Chikmagalur Cold Brew",
      cta: "None",
      expires_at: expiresAt,
      user_id: uBiz.id,
      lat: 18.5062,
      lng: 73.9265,
      visibility: "everyone",
      is_highlighted: true,
    },
    {
      id: "st_meera_1",
      owner_type: "provider",
      owner_id: PROVIDER_ID,
      author_name: "Meera Kulkarni",
      author_avatar: "https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&w=400&q=80",
      image_url: "https://images.unsplash.com/photo-1518611012118-696072aa579a?auto=format&fit=crop&w=800&q=75",
      caption: "Morning Slots Open",
      cta: "None",
      expires_at: expiresAt,
      user_id: uProv.id,
      lat: 18.5051,
      lng: 73.9248,
      visibility: "everyone",
      is_highlighted: true,
    },
    {
      id: "st_meera_2",
      owner_type: "provider",
      owner_id: PROVIDER_ID,
      author_name: "Meera Kulkarni",
      author_avatar: "https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&w=400&q=80",
      image_url: "https://images.unsplash.com/photo-1571019613454-1cb2f99b2d8b?auto=format&fit=crop&w=800&q=75",
      caption: "Back & Neck Rehab",
      cta: "None",
      expires_at: expiresAt,
      user_id: uProv.id,
      lat: 18.5051,
      lng: 73.9248,
      visibility: "everyone",
      is_highlighted: true,
    },
  ]);
  if (stErr) throw new Error(`Stories insert failed: ${stErr.message}`);

  const { error: postErr } = await sb.from("community_posts").insert([
    {
      id: "cm_banyan_launch",
      author_user_id: uBiz.id,
      author_name: "Banyan Roast & Bake",
      author_avatar: "https://images.unsplash.com/photo-1554118811-1e0d58224f24?auto=format&fit=crop&w=1200&q=80",
      author_type: "business",
      author_ref_id: BUSINESS_ID,
      type: "SHOUTOUT",
      title: "Fresh sourdough, eggless truffle cakes & 20-min coffee delivery in Fatima Nagar!",
      body: "Neighbors around Fatima Nagar, Suryalok Nagari & Amanora — we now deliver our morning bake boxes, cold brews, and pressed paninis within 8 km (free delivery above ₹350). Drop by our courtyard or order straight from our STRYT storefront!",
      area: "Fatima Nagar",
      image: "https://images.unsplash.com/photo-1554118811-1e0d58224f24?auto=format&fit=crop&w=1200&q=80",
      likes_count: 9,
      comments_count: 2,
      lat: 18.5062,
      lng: 73.9265,
    },
    {
      id: "cm_meera_open",
      author_user_id: uProv.id,
      author_name: "Meera Kulkarni",
      author_avatar: "https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&w=400&q=80",
      author_type: "provider",
      author_ref_id: PROVIDER_ID,
      type: "SHOUTOUT",
      title: "Morning 1-on-1 yoga & desk-posture rehab slots open this week",
      body: "Working long hours at a desk or looking to build steady morning mobility? I'm taking 1-on-1 home visits and family flows within 12 km of Amanora & Fatima Nagar. Message me directly or pick a slot on my profile!",
      area: "Fatima Nagar",
      image: "https://images.unsplash.com/photo-1518611012118-696072aa579a?auto=format&fit=crop&w=800&q=75",
      likes_count: 11,
      comments_count: 1,
      lat: 18.5051,
      lng: 73.9248,
    },
  ]);
  if (postErr) throw new Error(`Community posts insert failed: ${postErr.message}`);

  // ── 7. Team Access & Delivery Team (9333333333 + zetax.business@gmail.com) ─
  const nowIso = new Date().toISOString();
  const { error: basErr } = await sb.from("business_access_sessions").insert([
    {
      business_id: BUSINESS_ID,
      grantee_user_id: uRider.id,
      status: "ACTIVE",
      requested_at: nowIso,
      decided_at: nowIso,
      expires_at: null,
      access_level: "SCOPED",
      scopes: ["delivery"],
    },
    {
      business_id: BUSINESS_ID,
      grantee_user_id: uTeam.id,
      status: "ACTIVE",
      requested_at: nowIso,
      decided_at: nowIso,
      expires_at: null,
      access_level: "FULL",
      scopes: ["appointments", "queue", "catalog", "leads", "delivery", "money"],
    },
  ]);
  if (basErr) throw new Error(`Team access insert failed: ${basErr.message}`);

  const { error: dutyErr } = await sb.from("delivery_agent_duty").upsert([
    { user_id: uRider.id, on_duty: true, updated_at: nowIso },
    { user_id: uTeam.id, on_duty: true, updated_at: nowIso },
  ]);
  if (dutyErr) throw new Error(`Delivery duty upsert failed: ${dutyErr.message}`);

  console.log("✅ Fresh Business, Provider, and Delivery Team entries created!");
}

main().catch((err) => {
  console.error("❌ Failed:", err);
  process.exit(1);
});

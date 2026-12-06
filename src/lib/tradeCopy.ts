import type { I18nKey } from "./i18n/en";
import type { BusinessPackageKey } from "./businessPackages";

/**
 * Granular customer + owner trade identity derived cleanly from stable
 * category IDs / slugs on top of the 14 persistent `PACKAGE_KEYS`.
 */
export type TradeId =
  | "grocery"
  | "fashion"
  | "electronics"
  | "shop"
  | "dining"
  | "takeaway"
  | "salon"
  | "homeservice"
  | "learning"
  | "fitness"
  | "pro_consult"
  | "pro_services"
  | "events"
  | "stay"
  | "generic";

export type TradeCopySlot =
  | "catalogTitle"
  | "itemCountZero"
  | "itemCountOne"
  | "itemCountMany"
  | "addItem"
  | "newItemTitle"
  | "editItemTitle"
  | "emptyStateTitle"
  | "emptyStateDesc"
  | "storeRowHint"
  | "acceptingTitle"
  | "acceptingOn"
  | "acceptingOff"
  | "radiusTitle"
  | "radiusDesc"
  | "availabilityInfiniteHelp"
  | "availabilityFiniteHelp"
  | "paymentTimingAtOrderLabel"
  | "paymentTimingAtArrivalLabel"
  | "appointmentsTitle"
  | "walkInBtnLabel"
  | "hoursHint"
  | "hubMoneyHint"
  | "hubRequestsHint"
  | "notesLabel"
  | "notesPlaceholder";

const COMMERCE_SHARED = {
  acceptingTitle: "tc_accept_orders_title",
  acceptingOn: "tc_accept_orders_on",
  acceptingOff: "tc_accept_orders_off",
  radiusTitle: "tc_radius_commerce_title",
  radiusDesc: "tc_radius_commerce_desc",
  availabilityInfiniteHelp: "tc_avail_inf_commerce",
  availabilityFiniteHelp: "tc_avail_fin_commerce",
  paymentTimingAtOrderLabel: "tc_pay_at_order",
  paymentTimingAtArrivalLabel: "tc_pay_at_delivery",
  appointmentsTitle: "tc_appts_orders",
  walkInBtnLabel: "tc_walkin_order",
  hoursHint: "tc_hours_open_hint",
  hubMoneyHint: "tc_hub_money_orders_hint",
  hubRequestsHint: "tc_hub_req_orders_hint",
} as const satisfies Record<
  | "acceptingTitle"
  | "acceptingOn"
  | "acceptingOff"
  | "radiusTitle"
  | "radiusDesc"
  | "availabilityInfiniteHelp"
  | "availabilityFiniteHelp"
  | "paymentTimingAtOrderLabel"
  | "paymentTimingAtArrivalLabel"
  | "appointmentsTitle"
  | "walkInBtnLabel"
  | "hoursHint"
  | "hubMoneyHint"
  | "hubRequestsHint",
  I18nKey
>;

const SERVICE_SHARED = {
  acceptingTitle: "tc_accept_bookings_title",
  acceptingOn: "tc_accept_bookings_on",
  acceptingOff: "tc_accept_bookings_off",
  radiusTitle: "tc_radius_service_title",
  radiusDesc: "tc_radius_service_desc",
  availabilityInfiniteHelp: "tc_avail_inf_service",
  availabilityFiniteHelp: "tc_avail_fin_service",
  paymentTimingAtOrderLabel: "tc_pay_at_booking",
  paymentTimingAtArrivalLabel: "tc_pay_at_appt",
  appointmentsTitle: "tc_appts_appointments",
  walkInBtnLabel: "tc_walkin_booking",
  hoursHint: "tc_hours_booking_hint",
  hubMoneyHint: "tc_hub_money_bookings_hint",
  hubRequestsHint: "tc_hub_req_work_hint",
} as const satisfies Record<
  | "acceptingTitle"
  | "acceptingOn"
  | "acceptingOff"
  | "radiusTitle"
  | "radiusDesc"
  | "availabilityInfiniteHelp"
  | "availabilityFiniteHelp"
  | "paymentTimingAtOrderLabel"
  | "paymentTimingAtArrivalLabel"
  | "appointmentsTitle"
  | "walkInBtnLabel"
  | "hoursHint"
  | "hubMoneyHint"
  | "hubRequestsHint",
  I18nKey
>;

const SHOP_PRODUCT_CATALOG = {
  catalogTitle: "tc_shop_title",
  itemCountZero: "tc_shop_count_zero",
  itemCountOne: "tc_shop_count_one",
  itemCountMany: "tc_shop_count_many",
  addItem: "tc_shop_add",
  newItemTitle: "tc_shop_new",
  editItemTitle: "tc_shop_edit",
  emptyStateTitle: "tc_shop_empty_title",
  emptyStateDesc: "tc_shop_empty_desc",
  storeRowHint: "tc_shop_store_hint",
} as const;

const MENU_CATALOG = {
  catalogTitle: "tc_menu_title",
  itemCountZero: "tc_menu_count_zero",
  itemCountOne: "tc_menu_count_one",
  itemCountMany: "tc_menu_count_many",
  addItem: "tc_menu_add",
  newItemTitle: "tc_menu_new",
  editItemTitle: "tc_menu_edit",
  emptyStateTitle: "tc_menu_empty_title",
  emptyStateDesc: "tc_menu_empty_desc",
  storeRowHint: "tc_menu_store_hint",
} as const;

const CONSULT_CATALOG = {
  catalogTitle: "tc_consult_title",
  itemCountZero: "tc_consult_count_zero",
  itemCountOne: "tc_consult_count_one",
  itemCountMany: "tc_consult_count_many",
  addItem: "tc_consult_add",
  newItemTitle: "tc_consult_new",
  editItemTitle: "tc_consult_edit",
  emptyStateTitle: "tc_consult_empty_title",
  emptyStateDesc: "tc_consult_empty_desc",
  storeRowHint: "tc_consult_store_hint",
} as const;

const SERVICE_CATALOG = {
  catalogTitle: "tc_service_title",
  itemCountZero: "tc_service_count_zero",
  itemCountOne: "tc_service_count_one",
  itemCountMany: "tc_service_count_many",
  addItem: "tc_service_add",
  newItemTitle: "tc_service_new",
  editItemTitle: "tc_service_edit",
  emptyStateTitle: "tc_service_empty_title",
  emptyStateDesc: "tc_service_empty_desc",
  storeRowHint: "tc_service_store_hint",
} as const;

export const TRADE_COPY = {
  grocery: {
    ...COMMERCE_SHARED,
    ...SHOP_PRODUCT_CATALOG,
    emptyStateDesc: "tc_grocery_empty_desc",
    notesLabel: "tc_grocery_notes_label",
    notesPlaceholder: "tc_grocery_notes_ph",
  },
  fashion: {
    ...COMMERCE_SHARED,
    catalogTitle: "tc_fashion_title",
    itemCountZero: "tc_fashion_count_zero",
    itemCountOne: "tc_fashion_count_one",
    itemCountMany: "tc_fashion_count_many",
    addItem: "tc_fashion_add",
    newItemTitle: "tc_fashion_new",
    editItemTitle: "tc_fashion_edit",
    emptyStateTitle: "tc_fashion_empty_title",
    emptyStateDesc: "tc_fashion_empty_desc",
    storeRowHint: "tc_fashion_store_hint",
    notesLabel: "tc_fashion_notes_label",
    notesPlaceholder: "tc_fashion_notes_ph",
  },
  electronics: {
    ...COMMERCE_SHARED,
    ...SHOP_PRODUCT_CATALOG,
    notesLabel: "tc_elec_notes_label",
    notesPlaceholder: "tc_elec_notes_ph",
  },
  shop: {
    ...COMMERCE_SHARED,
    ...SHOP_PRODUCT_CATALOG,
    notesLabel: "tc_shop_notes_label",
    notesPlaceholder: "tc_shop_notes_ph",
  },
  dining: {
    ...COMMERCE_SHARED,
    ...MENU_CATALOG,
    acceptingTitle: "tc_accept_reservations_title",
    acceptingOn: "tc_accept_reservations_on",
    acceptingOff: "tc_accept_reservations_off",
    appointmentsTitle: "tc_appts_reservations",
    hoursHint: "tc_hours_booking_hint",
    notesLabel: "tc_dining_notes_label",
    notesPlaceholder: "tc_dining_notes_ph",
  },
  takeaway: {
    ...COMMERCE_SHARED,
    ...MENU_CATALOG,
    notesLabel: "tc_takeaway_notes_label",
    notesPlaceholder: "tc_takeaway_notes_ph",
  },
  salon: {
    ...SERVICE_SHARED,
    ...SERVICE_CATALOG,
    notesLabel: "tc_salon_notes_label",
    notesPlaceholder: "tc_salon_notes_ph",
  },
  homeservice: {
    ...SERVICE_SHARED,
    ...SERVICE_CATALOG,
    appointmentsTitle: "tc_appts_visits",
    notesLabel: "tc_home_notes_label",
    notesPlaceholder: "tc_home_notes_ph",
  },
  learning: {
    ...SERVICE_SHARED,
    catalogTitle: "tc_course_title",
    itemCountZero: "tc_course_count_zero",
    itemCountOne: "tc_course_count_one",
    itemCountMany: "tc_course_count_many",
    addItem: "tc_course_add",
    newItemTitle: "tc_course_new",
    editItemTitle: "tc_course_edit",
    emptyStateTitle: "tc_course_empty_title",
    emptyStateDesc: "tc_course_empty_desc",
    storeRowHint: "tc_course_store_hint",
    acceptingTitle: "tc_accept_classes_title",
    acceptingOn: "tc_accept_classes_on",
    acceptingOff: "tc_accept_classes_off",
    appointmentsTitle: "tc_appts_classes",
    notesLabel: "tc_course_notes_label",
    notesPlaceholder: "tc_course_notes_ph",
  },
  fitness: {
    ...SERVICE_SHARED,
    catalogTitle: "tc_program_title",
    itemCountZero: "tc_program_count_zero",
    itemCountOne: "tc_program_count_one",
    itemCountMany: "tc_program_count_many",
    addItem: "tc_program_add",
    newItemTitle: "tc_program_new",
    editItemTitle: "tc_program_edit",
    emptyStateTitle: "tc_program_empty_title",
    emptyStateDesc: "tc_program_empty_desc",
    storeRowHint: "tc_program_store_hint",
    acceptingTitle: "tc_accept_sessions_title",
    acceptingOn: "tc_accept_sessions_on",
    acceptingOff: "tc_accept_sessions_off",
    appointmentsTitle: "tc_appts_sessions",
    notesLabel: "tc_program_notes_label",
    notesPlaceholder: "tc_program_notes_ph",
  },
  pro_consult: {
    ...SERVICE_SHARED,
    ...CONSULT_CATALOG,
    acceptingTitle: "tc_accept_consults_title",
    acceptingOn: "tc_accept_consults_on",
    acceptingOff: "tc_accept_consults_off",
    appointmentsTitle: "tc_appts_consultations",
    notesLabel: "tc_pro_notes_label",
    notesPlaceholder: "tc_pro_notes_ph",
  },
  pro_services: {
    ...SERVICE_SHARED,
    ...SERVICE_CATALOG,
    notesLabel: "tc_pro_design_notes_label",
    notesPlaceholder: "tc_pro_design_notes_ph",
  },
  events: {
    ...SERVICE_SHARED,
    catalogTitle: "tc_pkg_title",
    itemCountZero: "tc_pkg_count_zero",
    itemCountOne: "tc_pkg_count_one",
    itemCountMany: "tc_pkg_count_many",
    addItem: "tc_pkg_add",
    newItemTitle: "tc_pkg_new",
    editItemTitle: "tc_pkg_edit",
    emptyStateTitle: "tc_pkg_empty_title",
    emptyStateDesc: "tc_pkg_empty_desc",
    storeRowHint: "tc_pkg_store_hint",
    appointmentsTitle: "tc_appts_events",
    notesLabel: "tc_events_notes_label",
    notesPlaceholder: "tc_events_notes_ph",
  },
  stay: {
    ...SERVICE_SHARED,
    catalogTitle: "tc_stay_title",
    itemCountZero: "tc_stay_count_zero",
    itemCountOne: "tc_stay_count_one",
    itemCountMany: "tc_stay_count_many",
    addItem: "tc_stay_add",
    newItemTitle: "tc_stay_new",
    editItemTitle: "tc_stay_edit",
    emptyStateTitle: "tc_stay_empty_title",
    emptyStateDesc: "tc_stay_empty_desc",
    storeRowHint: "tc_stay_store_hint",
    acceptingTitle: "tc_accept_visits_title",
    acceptingOn: "tc_accept_visits_on",
    acceptingOff: "tc_accept_visits_off",
    appointmentsTitle: "tc_appts_visits",
    notesLabel: "tc_stay_notes_label",
    notesPlaceholder: "tc_stay_notes_ph",
  },
  generic: {
    ...SERVICE_SHARED,
    catalogTitle: "tc_gen_title",
    itemCountZero: "tc_gen_count_zero",
    itemCountOne: "tc_gen_count_one",
    itemCountMany: "tc_gen_count_many",
    addItem: "tc_gen_add",
    newItemTitle: "tc_gen_new",
    editItemTitle: "tc_gen_edit",
    emptyStateTitle: "tc_gen_empty_title",
    emptyStateDesc: "tc_gen_empty_desc",
    storeRowHint: "tc_gen_store_hint",
    notesLabel: "tc_gen_notes_label",
    notesPlaceholder: "tc_gen_notes_ph",
  },
} satisfies Record<TradeId, Record<TradeCopySlot, I18nKey>>;

export const CATEGORY_ID_TO_PACKAGE: Record<string, BusinessPackageKey> = {
  "c-food": "dining",
  "c-food-rest": "dining",
  "c-food-cafe": "dining",
  "c-food-tiffin": "takeaway",
  "c-food-sweet": "takeaway",
  "c-food-juice": "takeaway",
  "c-food-ice": "takeaway",
  "c-beauty": "salon",
  "c-beauty-barber": "salon",
  "c-beauty-salon": "salon",
  "c-beauty-spa": "salon",
  "c-beauty-makeup": "salon",
  "c-beauty-nail": "salon",
  "c-retail": "shop",
  "c-retail-kirana": "shop",
  "c-retail-cloth": "shop",
  "c-retail-mobile": "shop",
  "c-retail-foot": "shop",
  "c-retail-books": "shop",
  "c-home": "homeservice",
  "c-home-plumb": "homeservice",
  "c-home-elec": "homeservice",
  "c-home-carp": "homeservice",
  "c-home-ac": "homeservice",
  "c-home-clean": "homeservice",
  "c-home-pest": "homeservice",
  "c-edu": "learning",
  "c-edu-tuition": "learning",
  "c-edu-music": "learning",
  "c-edu-dance": "learning",
  "c-edu-tutor": "learning",
  "c-fit": "fitness",
  "c-fit-gym": "fitness",
  "c-fit-yoga": "fitness",
  "c-fit-trainer": "fitness",
  "c-pro": "professional",
  "c-pro-photo": "events",
  "c-pro-law": "professional",
  "c-pro-ca": "professional",
  "c-pro-design": "professional",
  "c-events": "events",
  "c-events-plan": "events",
  "c-events-decor": "events",
  "c-events-cater": "events",
  "c-events-cook": "events",
  "c-events-mehndi": "events",
  "c-pets-shop": "shop",
  "c-pets-groom": "salon",
  "c-stay": "stay",
  "c-stay-boys": "stay",
  "c-stay-girls": "stay",
  "c-stay-coliving": "stay",
  "c-stay-hostel": "stay",
};

export const CATEGORY_SLUG_TO_PACKAGE: Record<string, BusinessPackageKey> = {
  "food-beverage": "dining",
  restaurant: "dining",
  "cafe-bakery": "dining",
  tiffin: "takeaway",
  "sweet-shop": "takeaway",
  "juice-bar": "takeaway",
  "ice-cream": "takeaway",
  beauty: "salon",
  barber: "salon",
  salon: "salon",
  spa: "salon",
  makeup: "salon",
  nails: "salon",
  retail: "shop",
  grocery: "shop",
  clothing: "shop",
  electronics: "shop",
  footwear: "shop",
  books: "shop",
  "home-repair": "homeservice",
  plumber: "homeservice",
  electrician: "homeservice",
  carpenter: "homeservice",
  "ac-repair": "homeservice",
  cleaning: "homeservice",
  "pest-control": "homeservice",
  education: "learning",
  tuition: "learning",
  music: "learning",
  dance: "learning",
  tutor: "learning",
  fitness: "fitness",
  gym: "fitness",
  yoga: "fitness",
  trainer: "fitness",
  professional: "professional",
  photographer: "events",
  lawyer: "professional",
  ca: "professional",
  "design-dev": "professional",
  events: "events",
  "event-planner": "events",
  decorator: "events",
  caterer: "events",
  chef: "events",
  mehndi: "events",
  "pet-shop": "shop",
  "pet-grooming": "salon",
  "pg-hostels": "stay",
  "boys-pg": "stay",
  "girls-pg": "stay",
  "coliving-shared": "stay",
  "student-hostel": "stay",
};

export const SHOP_ID_TO_SUBTRADE: Record<string, "grocery" | "fashion" | "electronics" | "shop"> = {
  "c-retail": "grocery",
  "c-retail-kirana": "grocery",
  "c-retail-cloth": "fashion",
  "c-retail-foot": "fashion",
  "c-retail-mobile": "electronics",
  "c-retail-books": "shop",
  "c-pets-shop": "shop",
};

export const SHOP_SLUG_TO_SUBTRADE: Record<string, "grocery" | "fashion" | "electronics" | "shop"> = {
  retail: "grocery",
  grocery: "grocery",
  clothing: "fashion",
  footwear: "fashion",
  electronics: "electronics",
  books: "shop",
  "pet-shop": "shop",
};

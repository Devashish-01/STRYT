// From the repository root:
// npm install --prefix node_modules/.cache/stryt-sql-check --no-save @electric-sql/pglite@0.6.1
// node scripts/db-tests/listing-category-review.mjs
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";

const requireFixture = createRequire(new URL("../../node_modules/.cache/stryt-sql-check/package.json", import.meta.url));
const { PGlite } = requireFixture("@electric-sql/pglite");
const db = new PGlite();
const row = async (sql, args = []) => (await db.query(sql, args)).rows[0];
const review = (id, approve) => db.query("select public.review_listing_category_change($1, $2)", [id, approve]);

try {
  await db.exec(`
    create role authenticated;
    create role anon;
    create schema auth;
    create function auth.uid() returns text language sql stable as $$select current_setting('test.uid', true)$$;
    create function public.is_admin() returns boolean language sql stable as $$select auth.uid() = 'moderator'$$;
    grant usage on schema auth to authenticated;
    create table categories(id text primary key, name text, kind text, status text);
    create table businesses(id text primary key, owner_user_id text, name text, category_id text, category_name text,
      deleted_at timestamptz, sub_category text, package_key text, bookings_enabled boolean,
      features_configured boolean, enabled_features text[], operating_model text, fulfillment_capabilities jsonb,
      delivery_enabled boolean, package_mismatch_dismissed_category text);
    create table providers(id text primary key, user_id text, display_name text, category_id text, category_name text,
      deleted_at timestamptz, sub_category text, package_key text, bookings_enabled boolean,
      features_configured boolean, enabled_features text[]);
    grant select, update on businesses, providers to authenticated;
    insert into categories values ('old-shop','Old shop','BUSINESS','ACTIVE'), ('new-shop','New shop','BUSINESS','ACTIVE'),
      ('new-both','Shared category','BOTH','ACTIVE'), ('old-skill','Old skill','SERVICE','ACTIVE'),
      ('new-skill','New skill','SERVICE','ACTIVE'), ('inactive','Inactive','BUSINESS','PENDING');
    insert into businesses values ('b','seller','Original name','old-shop','Old shop',null,'Old specialty','shop',
      true,true,array['catalog','bookings'],'RETAIL_COMMERCE','{"pickup":true}',false,'old-shop');
    insert into providers values ('p','provider-owner','Provider','old-skill','Old skill',null,'Old provider specialty',
      'homeservice',true,true,array['bookings']);
  `);
  const auditMigration = new URL("../../supabase/migrations/20260978_admin_actions_audit_log.sql", import.meta.url);
  const auditSql = await readFile(auditMigration, "utf8");
  await db.exec(auditSql.slice(0, auditSql.indexOf("create or replace function public.log_admin_action()")));
  const migration = new URL("../../supabase/migrations/20261204040000_listing_category_review.sql", import.meta.url);
  await db.exec(await readFile(migration, "utf8"));

  await db.exec("set role authenticated; set test.uid = 'seller'");
  await assert.rejects(db.exec("update businesses set category_id='inactive' where id='b'"), /Choose an available category/);
  await assert.rejects(db.exec("update businesses set category_id='new-skill' where id='b'"), /Choose an available category/);
  await db.exec(`
    update businesses set name='New display name', category_id='new-shop', category_name='Spoofed', sub_category='New specialty',
      package_key='restaurant', bookings_enabled=false, delivery_enabled=true,
      enabled_features=array['delivery'], operating_model='FOOD_DINING_TAKEAWAY',
      fulfillment_capabilities='{"pickup":false}'
    where id='b';
  `);
  const pending = await row("select * from listing_category_change_requests");
  assert.equal(pending.requested_category_name, "New shop");
  assert.equal(pending.status, "PENDING");
  const live = await row("select * from businesses where id='b'");
  assert.equal(live.category_id, "old-shop");
  assert.equal(live.category_name, "Old shop");
  assert.equal(live.name, "New display name");
  assert.equal(live.sub_category, "Old specialty");
  assert.equal(live.package_key, "shop");
  assert.equal(live.operating_model, "RETAIL_COMMERCE");
  assert.equal(live.delivery_enabled, false);
  assert.deepEqual(live.enabled_features, ["catalog","bookings"]);
  assert.deepEqual(live.fulfillment_capabilities, { pickup: true });
  await db.exec("update businesses set category_name='Another fabricated category' where id='b'");
  assert.equal((await row("select category_name from businesses where id='b'")).category_name, "Old shop");
  await db.exec("update businesses set category_id='new-shop' where id='b'");
  assert.equal((await row("select id from listing_category_change_requests where status='PENDING'")).id, pending.id);
  await assert.rejects(review(pending.id, true), /Only an administrator/);

  await db.exec("set test.uid = 'other'");
  assert.equal(await row("select id from listing_category_change_requests where status='PENDING'"), undefined);
  await assert.rejects(db.exec("update businesses set category_id='new-both' where id='b'"), /Only the listing owner/);
  await db.exec("set test.uid = 'seller'; update businesses set category_id='new-both' where id='b'");
  const changed = await row("select id from listing_category_change_requests where status='PENDING'");
  assert.notEqual(changed.id, pending.id);
  assert.equal((await row("select status from listing_category_change_requests where id=$1", [pending.id])).status, "SUPERSEDED");

  await db.exec("set test.uid = 'provider-owner'; update providers set category_id='new-skill', category_name='Fake' where id='p'");
  const providerRequest = await row("select * from listing_category_change_requests");
  assert.equal(providerRequest.requested_category_name, "New skill");
  assert.equal((await row("select category_id from providers where id='p'")).category_id, "old-skill");
  await assert.rejects(db.exec("update listing_category_change_requests set status='APPROVED'"), /permission denied/);

  await db.exec("set test.uid = 'moderator'");
  await assert.rejects(review(pending.id, true), /request has already changed/);
  await review(changed.id, true);
  const approved = await row("select * from businesses where id='b'");
  assert.equal(approved.category_id, "new-both");
  assert.equal(approved.category_name, "Shared category");
  assert.equal(approved.sub_category, "");
  assert.equal(approved.package_mismatch_dismissed_category, null);
  assert.equal(approved.package_key, "shop");
  assert.deepEqual(approved.enabled_features, ["catalog","bookings"]);
  assert.equal((await row("select status from listing_category_change_requests where id=$1", [changed.id])).status, "APPROVED");
  await review(providerRequest.id, false);
  assert.equal((await row("select category_id from providers where id='p'")).category_id, "old-skill");
  assert.equal((await row("select status from listing_category_change_requests where id=$1", [providerRequest.id])).status, "REJECTED");
  await db.exec("set test.uid = 'provider-owner'; update providers set category_id='new-skill' where id='p'");
  const resubmitted = await row("select id from listing_category_change_requests where status='PENDING'");
  assert.notEqual(resubmitted.id, providerRequest.id);
  assert.equal((await row("select status from listing_category_change_requests where id=$1", [providerRequest.id])).status, "REJECTED");
  assert.equal(await row("select admin_user_id from admin_actions"), undefined);
  await db.exec("set test.uid = 'moderator'");
  await review(resubmitted.id, true);
  assert.equal((await row("select category_id from providers where id='p'")).category_id, "new-skill");
  const audit = await row("select admin_user_id, details from admin_actions where target_id=$1 and target_type='listing_category_change_requests'", [providerRequest.id]);
  assert.equal(audit.admin_user_id, "moderator");
  assert.deepEqual(audit.details, { provider_id: "p", requested_category_id: "new-skill", changes: { status: { from: "PENDING", to: "REJECTED" } } });
  assert.equal((await row("select count(*)::int as count from admin_actions")).count, 3);

  await db.exec(`
    set test.uid = 'seller';
    update businesses set category_id='old-shop' where id='b';
    update businesses set deleted_at=now() where id='b';
    reset role;
  `);
  const cleanup = new URL("../../supabase/migrations/20261204040100_cleanup_deleted_listing_category_requests.sql", import.meta.url);
  await db.exec(await readFile(cleanup, "utf8"));
  assert.equal((await row("select count(*)::int as count from listing_category_change_requests where business_id='b' and status='PENDING'")).count, 0);
  assert.equal((await row("select status from listing_category_change_requests where id=$1", [changed.id])).status, "APPROVED");

  await db.exec(`
    set role authenticated;
    set test.uid = 'provider-owner';
    update providers set category_id='old-skill' where id='p';
    update providers set deleted_at=now() where id='p';
  `);
  assert.equal((await row("select status from listing_category_change_requests where provider_id='p' and requested_category_id='old-skill'")).status, "SUPERSEDED");
  assert.equal((await row("select status from listing_category_change_requests where id=$1", [resubmitted.id])).status, "APPROVED");
  console.log("Listing category review SQL checks passed.");
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  await db.close();
}

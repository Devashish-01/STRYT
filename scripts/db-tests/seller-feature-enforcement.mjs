// Uses the same local PostgreSQL fixture dependency as delivery-tracking-privacy.mjs.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";

const requireFixture = createRequire(new URL("../../node_modules/.cache/stryt-sql-check/package.json", import.meta.url));
const { PGlite } = requireFixture("@electric-sql/pglite");
const db = new PGlite();
const migration = (file) => readFile(new URL("../../supabase/migrations/" + file, import.meta.url), "utf8");
const value = async (sql) => (await db.query(sql)).rows[0]?.result;

function definition(sql, name, end) {
  const start = sql.indexOf("create or replace function public." + name + "(");
  const stop = sql.indexOf(end, start);
  assert.ok(start >= 0 && stop > start, name);
  return sql.slice(start, stop);
}

try {
  await db.exec(`
    create role anon;
    create role authenticated;
    create schema auth;
    create function auth.uid() returns text language sql stable as $$select null::text$$;
    create table categories(id text, package_key text);
    create table businesses(id text primary key, owner_user_id text, category_id text, package_key text,
      bookings_enabled boolean, delivery_enabled boolean not null default false, fulfillment_capabilities jsonb, upi_id text,
      upi_qr_path text, gallery text[]);
    create table providers(id text primary key, user_id text, bookings_enabled boolean, starting_price int, upi_id text);
    create table appointments(id text primary key, target_id text, target_type text, status text,
      payment_status text, fulfillment_type text, package_id text);
    create table appointment_items(appointment_id text, catalog_item_id text, quantity int);
    create table catalog_items(id text primary key, business_id text references businesses(id) on delete cascade,
      provider_id text references providers(id) on delete cascade, inventory_type text,
      quantity int, stock_status text, name text);
    create table queue_settings(business_id text);
    create table queue_tokens(business_id text, status text, payment_status text);
    create table bulk_deals(id text, business_id text, status text, closed_at timestamptz);
    create table bulk_deal_tokens(deal_id text, status text, valid_until timestamptz);
    create table bulk_deal_pledges(deal_id text, deposit_status text);
    create table business_access_sessions(business_id text, status text, expires_at timestamptz);
    create table business_login_credentials(business_id text, is_enabled boolean);
    create table business_qna(business_id text);
    create table leads(business_id text, provider_id text, kind text);
    create table custom_payments(target_type text, target_id text, status text);
    create table business_portfolio_items(business_id text);
    create table portfolio_items(provider_id text);
    create table community_posts(author_type text, author_ref_id text);
    create table stories(owner_type text, owner_id text);
    create table requests(id text primary key, status text);
    create table proposals(id text primary key, responder_type text, responder_entity_id text, responder_user_id text,
      request_id text, status text);
  `);

  const base = await migration("20261204010000_seller_enabled_features.sql");
  await db.exec(base);
  const reserve = await migration("20260835_appointment_line_items_and_inventory.sql");
  await db.exec(definition(reserve, "reserve_catalog_items", "revoke all on function public.reserve_catalog_items"));
  const finish = await migration("20261005_delivery_order_lifecycle.sql");
  await db.exec(definition(finish, "tg_restock_on_order_end", "-- ── 4."));

  await db.exec(`
    insert into businesses(id, owner_user_id, features_configured, enabled_features) values
      ('shop', 'owner', true, array['catalog','bookings','qna']),
      ('existing', 'owner', true, array['catalog']);
    insert into businesses(id, owner_user_id) values ('legacy', 'owner');
    insert into providers(id, user_id, features_configured, enabled_features) values
      ('provider', 'owner', true, array['catalog']);
    insert into catalog_items(id,business_id,inventory_type,quantity,stock_status)
      values ('existing-item','existing','FINITE',4,'IN_STOCK');
    insert into requests values ('ask','OPEN');
    insert into proposals values ('existing-quote','business','existing','owner','ask','SUBMITTED');
  `);

  await db.exec(await migration("20261204013000_seller_feature_enforcement.sql"));
  assert.deepEqual(await value("select enabled_features result from businesses where id='existing'"),
    ["catalog", "inventory", "leads"]);

  const quote = (id, kind, listing) => db.query(
    "insert into proposals values ($1,$2,$3,'owner','ask','SUBMITTED')", [id,kind,listing],
  );
  await assert.rejects(quote("disabled-business","business","shop"), /Turn on customer requests and quotes/);
  await assert.rejects(quote("disabled-provider","provider","provider"), /Turn on customer requests and quotes/);
  await quote("personal","user",null);
  await quote("legacy-quote","business","legacy");
  await db.exec("insert into leads values ('shop',null,'QUESTION'), ('legacy',null,'CALL'), (null,'provider','CALL')");
  assert.equal(await value("select count(*)::int result from leads"), 1);
  await db.exec("update providers set enabled_features=array['catalog','leads'] where id='provider'");
  await quote("provider-quote","provider","provider");
  await assert.rejects(db.exec("update providers set enabled_features=array['catalog'] where id='provider'"),
    /Resolve open quotes/);
  await db.exec("update proposals set status='WITHDRAWN' where id='provider-quote'; update providers set enabled_features=array['catalog'] where id='provider'");

  await assert.rejects(db.exec("insert into catalog_items(id,business_id,inventory_type) values ('blocked','shop','FINITE')"),
    /Turn on stock tracking/);
  await assert.rejects(db.exec("insert into catalog_items(id,provider_id,inventory_type) values ('blocked','provider','FINITE')"),
    /Turn on stock tracking/);
  await db.exec(`
    insert into catalog_items(id,business_id,inventory_type,quantity) values ('legacy-item','legacy','FINITE',5);
    update businesses set enabled_features=array['catalog','bookings','inventory'] where id='shop';
    insert into catalog_items values
      ('stock','shop',null,'FINITE',5,'IN_STOCK','Counted item'),
      ('service','shop',null,'INFINITE',null,'IN_STOCK','Service');
    insert into appointments values ('order','shop','BUSINESS','ACCEPTED','UNPAID','IN_STORE',null);
    insert into appointment_items values ('order','stock',2), ('order','service',1);
    select public.reserve_catalog_items('[{"catalog_item_id":"stock","quantity":2},{"catalog_item_id":"service","quantity":1}]');
  `);
  assert.equal(await value("select quantity result from catalog_items where id='stock'"), 3);
  await assert.rejects(db.exec("delete from catalog_items where id='stock'"), /Finish active orders/);
  await assert.rejects(db.exec("update catalog_items set inventory_type='INFINITE' where id='stock'"), /Finish active orders/);
  await assert.rejects(db.exec("update catalog_items set inventory_type='FINITE' where id='service'"), /Finish active orders/);
  await assert.rejects(db.exec("update businesses set enabled_features=array['catalog','bookings'] where id='shop'"),
    /Switch counted catalog items/);
  await db.exec("update appointments set status='CANCELLED' where id='order'");
  assert.equal(await value("select quantity result from catalog_items where id='stock'"), 5);
  assert.equal(await value("select quantity result from catalog_items where id='service'"), null);
  await db.exec("update catalog_items set inventory_type='INFINITE' where id='stock'; update businesses set enabled_features=array['catalog','bookings'] where id='shop'");
  await assert.rejects(db.exec("update catalog_items set inventory_type='FINITE' where id='stock'"), /Turn on stock tracking/);

  await db.exec("insert into appointments values ('cleanup-order','existing','BUSINESS','ACCEPTED','UNPAID','IN_STORE','cart')");
  await db.exec("insert into appointment_items values ('cleanup-order','existing-item',1); delete from businesses where id='existing'");
  assert.equal(await value("select count(*)::int result from catalog_items where id='existing-item'"), 0);
  console.log("Seller feature SQL checks passed.");
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  await db.close();
}

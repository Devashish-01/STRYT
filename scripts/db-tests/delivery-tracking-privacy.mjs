// From the repository root:
// npm install --prefix node_modules/.cache/stryt-sql-check --no-save @electric-sql/pglite@0.6.1
// node scripts/db-tests/delivery-tracking-privacy.mjs
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";

const requireFixture = createRequire(new URL("../../node_modules/.cache/stryt-sql-check/package.json", import.meta.url));
const { PGlite } = requireFixture("@electric-sql/pglite");
const db = new PGlite();
const rows = async (query, args = []) => (await db.query(query, args)).rows;
const migration = (file) => readFile(new URL("../../supabase/migrations/" + file, import.meta.url), "utf8");
const link = (token) => rows("select * from get_tracking($1)", [token]);
const progress = (id) => rows("select * from my_delivery_progress($1)", [id]);

try {
  // Deterministic distance isolates SQL privacy and ETA freshness from PostGIS geometry tests.
  await db.exec(`
    create role anon;
    create role authenticated;
    create schema auth;
    create function auth.uid() returns text language sql stable as $$select current_setting('fixture.uid',true)$$;
    create domain geography as point;
    create function st_makepoint(float8,float8) returns point language sql as $$select point($1,$2)$$;
    create function st_setsrid(point,int) returns point language sql as $$select $1$$;
    create function st_distance(geography,geography) returns float8 language sql as $$select 1700::float8$$;
    create function person_first_name(text) returns text language sql as $$select 'Rider'::text$$;
    create table users(id text, phone text, avatar text, name text);
    create table appointments(id text, customer_user_id text, target_id text, delivery_lat float8,
      delivery_lng float8, delivery_eta_text text, delivery_address_line text);
    create table businesses(id text, name text, phone text, address_line1 text, lat float8, lng float8);
    create table agreements(id text, responder_user_id text, provider_lat float8, provider_lng float8, live_status text);
    create table tracking_tokens(id text, appointment_id text, agreement_id text, expires_at timestamptz);
    create table delivery_batches(id text, lat float8, lng float8, heading float8, position_at timestamptz);
    create table appointment_deliveries(id text, appointment_id text, status text, live_status text, agent_user_id text,
      handoff_code text, handoff_verified boolean, batch_id text, stop_order int, cancel_reason text, cancel_note text,
      created_at timestamptz, picked_up_at timestamptz, lat float8, lng float8, heading float8, position_at timestamptz);

    insert into users values ('r','000','avatar','Rider');
    insert into businesses values ('shop','Store','1','store address',18,72);
    insert into appointments values ('solo','buyer','shop',18.3,72.3,'Soon','dest address'),
      ('group','buyer','shop',18.4,72.4,'Soon','dest2');
    insert into delivery_batches values ('batch',18.25,72.25,315,now());
    insert into appointment_deliveries(id,appointment_id,status,live_status,agent_user_id,lat,lng,heading,
      position_at,created_at,batch_id,stop_order) values
      ('d1','solo','EN_ROUTE','ON_THE_WAY','r',18.2,72.2,270,now(),now(),null,null),
      ('d2','group','EN_ROUTE','ON_THE_WAY','r',null,null,null,null,now(),'batch',2),
      ('d3','other','ASSIGNED','ASSIGNED','r',null,null,null,null,now(),'batch',1);
    insert into agreements values ('a','r',19,73,'LIVE');
    insert into tracking_tokens values ('link','solo',null,now()+interval '1 day'),
      ('link2','group',null,now()+interval '1 day'),('expired','solo',null,now()-interval '1 day'),
      ('agreement',null,'a',now()+interval '1 day');
  `);

  await db.exec(await migration("20261021_delivery_live_tracking_enabled.sql"));
  await db.exec("set role anon");
  assert.equal((await link("link"))[0].provider_lat, 18.2);
  await db.exec("reset role");
  const privacy = await migration("20261201100000_delivery_tracking_privacy.sql");
  await db.exec(privacy);
  await db.exec(privacy);
  await db.exec("set role anon");
  for (const [token, expectedEta] of [["link", 6], ["link2", 12]]) {
    const [result] = await link(token);
    for (const key of ["provider_lat", "provider_lng", "store_lat", "store_lng", "dest_lat", "dest_lng", "agent_heading"]) {
      assert.equal(result[key], null, key);
    }
    assert.equal(result.eta_minutes, expectedEta);
    assert.equal(result.is_delivery, true);
  }
  assert.equal((await link("expired")).length, 0);
  assert.equal((await link("agreement"))[0].provider_lat, 19);
  await assert.rejects(progress("solo"), /permission denied/);

  await db.exec("reset role; set role authenticated; set fixture.uid='buyer'");
  for (const [id, expectedEta] of [["solo", 6], ["group", 12]]) {
    const [result] = await progress(id);
    for (const key of ["agent_lat", "agent_lng", "agent_heading", "agent_position_at"]) {
      assert.equal(result[key], null, key);
    }
    assert.equal(result.eta_minutes, expectedEta);
    assert.equal(result.agent_name, "Rider");
  }
  await db.exec("set fixture.uid='other'");
  assert.equal((await progress("solo")).length, 0);
  await db.exec("reset role; update appointment_deliveries set position_at=now()-interval '10 minutes' where id='d1'; set role anon");
  assert.equal((await link("link"))[0].eta_minutes, null);
  console.log("Delivery tracking privacy SQL checks passed.");
} finally {
  await db.close();
}

// Run in an isolated Deno process with --allow-env and no network access.
import { strict as assert } from "node:assert";
let handler;
Deno.serve = (f) => {
  handler = f;
};
for (const k of ["SUPABASE_SERVICE_ROLE_KEY", "GEMINI_API_KEY"]) {
  Deno.env.set(k, "fake");
}
Deno.env.set("SUPABASE_SECRET_KEYS", "{}");
Deno.env.set("SUPABASE_URL", "http://localhost:54321");
let quota = true, valid = true, action = "search", calls = 0, meter = 0;
globalThis.fetch = async (url, init) => {
  const u = String(url);
  if (u.includes("/auth/v1/user")) {
    return valid
      ? Response.json({ id: "demo", role: "authenticated" })
      : Response.json({ message: "bad" }, { status: 401 });
  }
  if (u.includes("/rpc/ai_start")) {
    return Response.json(quota ? "ticket" : null);
  }
  if (u.includes("/rpc/ai_finish")) return Response.json(null);
  if (u.includes("/rpc/ai_meter")) {
    meter++;
    return Response.json(null);
  }
  if (!u.includes("generativelanguage.googleapis.com")) {
    throw Error("Unexpected request");
  }
  calls++;
  const body = JSON.parse(init.body);
  assert(!init.body.includes("demo"));
  assert(body.contents.length === 1);
  assert(body.systemInstruction.parts[0].text.includes("Product guide"));
  const question = JSON.parse(body.contents[0].parts[0].text);
  assert.equal(question.request, "cook");
  assert.equal(question.previousChat, "earlier");
  const text = JSON.stringify({
    answer: "OK",
    safety: "OK",
    photos: "",
    hours: "",
    city: "",
    address: "",
    price: "",
    pin: "",
    radius: "",
    suggestions: "",
    period: "",
    filter: "",
    action,
    category: "invented",
    items: "",
    name: "",
    description: "",
    query: "cook",
  });
  return Response.json({
    usageMetadata: { promptTokenCount: 20, totalTokenCount: 25 },
    candidates: [{ finishReason: "STOP", content: { parts: [{ text }] } }],
  });
};
await import("../functions/stryt-ai/index.ts");
async function request(props = {}, token = true) {
  const body = JSON.stringify({
    prompt: "cook",
    context: "earlier",
    lang: "en",
    mode: "customer",
    consent: true,
    categories: [],
    images: [],
    ...props,
  });
  return handler(
    new Request("http://localhost/", {
      method: "POST",
      body,
      headers: {
        "Content-Length": String(body.length),
        Authorization: token ? "Bearer fake" : "",
      },
    }),
  );
}
assert.equal((await request({}, false)).status, 401);
valid = false;
assert.equal((await request()).status, 401);
valid = true;
assert.equal((await request({ consent: false })).status, 400);
assert.equal((await request({ mode: "admin" })).status, 400);
assert.equal((await request({ context: "x".repeat(1801) })).status, 400);
assert.equal((await request({ context: {} })).status, 400);
assert.equal((await request({ images: ["bad"] })).status, 400);
quota = false;
assert.equal((await request()).status, 429);
quota = true;
assert.equal(calls, 0);
action = "delete";
assert.equal((await request()).status, 422);
action = "search";
const result = await request();
assert.equal(result.status, 200);
assert.equal((await result.json()).category, "");
assert.equal(meter, 2);
console.log("Mock HTTP checks passed");

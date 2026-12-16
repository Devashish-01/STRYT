import { describe, expect, it } from "vitest";
import { dropPreviousBackendSession } from "./supabaseClient";

function storageWith(entries: Record<string, string>) {
  const map = new Map(Object.entries(entries));
  return {
    map,
    getItem: (key: string) => map.get(key) ?? null,
    removeItem: (key: string) => void map.delete(key),
  };
}

const oldSession = { "sb-gnswxlfmcwyhmzlfipql-auth-token": "{}", naya_access: "a", naya_refresh: "r", theme: "dark" };

describe("dropPreviousBackendSession", () => {
  it("signs out a session left by the previous backend and keeps unrelated data", () => {
    const storage = storageWith(oldSession);
    dropPreviousBackendSession("https://api.stryt.in", storage);
    expect([...storage.map.keys()]).toEqual(["theme"]);
  });

  it("leaves a session created on the new backend alone", () => {
    const storage = storageWith({ "sb-api-auth-token": "{}", naya_access: "a", naya_refresh: "r" });
    dropPreviousBackendSession("https://api.stryt.in", storage);
    expect(storage.map.size).toBe(3);
  });

  it.each(["https://gnswxlfmcwyhmzlfipql.supabase.co", "https://laswruzdyqehziyupmdm.supabase.co", ""])("does nothing for %s", (url) => {
    const storage = storageWith(oldSession);
    dropPreviousBackendSession(url, storage);
    expect(storage.map.size).toBe(4);
  });
});

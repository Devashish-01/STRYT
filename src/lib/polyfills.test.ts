import { readFileSync } from "node:fs";
import { randomFillSync } from "node:crypto";
import { resolve } from "node:path";
import { createContext, runInContext } from "node:vm";
import { describe, expect, it } from "vitest";

const source = readFileSync(resolve(__dirname, "polyfills.js"), "utf8");

/** A fresh global like Android WebView 90: none of the Chrome 92/93 additions. */
function oldWebView() {
  const context = createContext({ crypto: { getRandomValues: (array: Uint8Array) => randomFillSync(array) } });
  runInContext(
    "delete Object.hasOwn; delete Array.prototype.at; delete String.prototype.at;" +
      "delete Object.getPrototypeOf(Int8Array.prototype).at;",
    context,
  );
  runInContext(source, context);
  return context;
}

describe("old WebView shims", () => {
  it("adds Object.hasOwn and .at where they are missing", () => {
    const run = (code: string) => runInContext(code, oldWebView());
    expect(run('Object.hasOwn({ a: 1 }, "a") && !Object.hasOwn({}, "toString")')).toBe(true);
    expect(run("[1, 2, 3].at(-1)")).toBe(3);
    expect(run("[1, 2, 3].at(3)")).toBeUndefined();
    expect(run('"abc".at(-2)')).toBe("b");
    expect(run("new Uint8Array([7, 8]).at(-1)")).toBe(8);
    expect(run("Object.keys([])")).toEqual([]);
  });

  it("adds a version 4 crypto.randomUUID", () => {
    const id = runInContext("crypto.randomUUID()", oldWebView()) as string;
    expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });
});

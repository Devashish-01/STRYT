import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, resolve, sep } from "node:path";

/**
 * Android's hardware Back closes the topmost element matching `.overlay, [data-back-close]`
 * (App.tsx backButton listener) by clicking it. A full-screen layer with neither — a modal that
 * closes on a backdrop tap — makes Back leave the page underneath instead, losing the user's place.
 *
 * Guard: any file drawing a full-screen fixed layer that closes on click must give it one of the two.
 */
const SRC = resolve(__dirname, "..");
// The admin panel is web-only and never runs in the Android shell.
const isSkipped = (file: string) => {
  const parts = relative(SRC, file).split(sep);
  return parts.includes("admin") || parts.includes("__tests__") || file.endsWith(".test.tsx");
};

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? files(p) : p.endsWith(".tsx") ? [p] : [];
  });
}

describe("Android Back closes every full-screen layer", () => {
  it("each fixed inset-0 layer that closes on click is reachable by Back", () => {
    const missing: string[] = [];
    for (const f of files(SRC)) {
      if (isSkipped(f)) continue;
      const src = readFileSync(f, "utf8");
      // Each fixed full-screen element: its opening tag, up to the first `>` that ends it.
      for (const m of src.matchAll(/<div\b[^>]*?position: "fixed", inset: 0[^>]*?>/gs)) {
        const tag = m[0];
        if (!/onClick=/.test(tag)) continue; // not dismissable by tapping it: nothing for Back to do
        if (/className="overlay|data-back-close/.test(tag)) continue;
        const line = src.slice(0, m.index).split("\n").length;
        missing.push(`${relative(SRC, f)}:${line}`);
      }
    }
    expect(missing, `add data-back-close="" (or className="overlay") to:\n${missing.join("\n")}`).toEqual([]);
  });
});

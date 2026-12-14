import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { transformSync } from "esbuild";

/**
 * Runs the upload cleanup of admin-delete-profile exactly as it ships (same approach as
 * verification-docs-cleanup.test.ts). The upload folders are shared by every listing an owner has, so deleting one
 * listing used to delete the photos and catalogue images of all the others.
 */
const FILE = "supabase/functions/admin-delete-profile/index.ts";
const START = "// >>> listing upload cleanup";
const END = "// <<< listing upload cleanup";

type Remove = (sb: unknown, ownerId: string, kinds: string[], removedRows: unknown, keptRows: unknown[] | null) => Promise<void>;

function load(): Remove {
  const src = readFileSync(FILE, "utf8").replace(/\r\n/g, "\n");
  const block = src.slice(src.indexOf(START), src.indexOf(END));
  const js = transformSync(block, { loader: "ts" }).code;
  return new Function(`${js}\nreturn removeListingUploads;`)() as Remove;
}

const url = (path: string) => `https://proj.supabase.co/storage/v1/object/public/uploads/${path}`;

function fakeStorage(files: Record<string, string[]>, listFails = false) {
  const removed: string[] = [];
  const bucket = {
    list: async (prefix: string) =>
      listFails ? { data: null, error: { message: "list failed" } } : { data: (files[prefix] ?? []).map((name) => ({ name })), error: null },
    remove: async (paths: string[]) => {
      removed.push(...paths);
      return { data: [], error: null };
    },
  };
  return { sb: { storage: { from: () => bucket } }, removed };
}

const remove = load();

describe("admin deletion of one listing's uploads", () => {
  it("clears the folders when the owner has no other listing", async () => {
    const { sb, removed } = fakeStorage({ "u1/business-photo": ["a.jpg"], "u1/catalog": ["b.jpg", "c.jpg"] });
    await remove(sb, "u1", ["business-photo", "catalog"], [], null);
    expect(removed).toEqual(["u1/business-photo/a.jpg", "u1/catalog/b.jpg", "u1/catalog/c.jpg"]);
  });

  it("removes only what the deleted listing alone links to when another listing exists", async () => {
    const { sb, removed } = fakeStorage({ "u1/catalog": ["mine.jpg", "shared.jpg", "other.jpg"] });
    const deleted = [[{ cover_image: url("u1/business-photo/my%20cover.jpg?t=1"), gallery: [url("u1/catalog/shared.jpg")] }],
      [{ image: url("u1/catalog/mine.jpg") }, { image: "https://images.unsplash.com/photo-1" }, { image: url("u2/catalog/x.jpg") }]];
    const kept = [[{ cover_image: url("u1/business-photo/other.jpg") }], [{ image: url("u1/catalog/shared.jpg") }, { image: url("u1/catalog/other.jpg") }]];
    await remove(sb, "u1", ["business-photo", "catalog"], deleted, kept);
    expect(removed.sort()).toEqual(["u1/business-photo/my cover.jpg", "u1/catalog/mine.jpg"]);
  });

  it("follows bare storage paths too", async () => {
    const { sb, removed } = fakeStorage({});
    await remove(sb, "u1", [], [{ upi_qr_path: "u1/upi/qr.png" }], []);
    expect(removed).toEqual(["u1/upi/qr.png"]);
  });

  it("removes nothing when a folder cannot be listed", async () => {
    const { sb, removed } = fakeStorage({}, true);
    await expect(remove(sb, "u1", ["catalog"], [], null)).rejects.toThrow("could not list");
    expect(removed).toEqual([]);
  });
});

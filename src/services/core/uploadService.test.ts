import { describe, expect, it, vi, beforeEach } from "vitest";

const storageUploadMock = vi.hoisted(() => vi.fn());
const getPublicUrlMock = vi.hoisted(() => vi.fn());

vi.mock("@/lib/supabaseClient", () => ({
  currentUserId: vi.fn(async () => "u_test_1"),
  getSupabase: vi.fn(() => ({
    storage: {
      from: vi.fn(() => ({
        upload: storageUploadMock,
        getPublicUrl: getPublicUrlMock,
      })),
    },
  })),
}));

import { isImageFile, uploadService } from "./uploadService";

describe("uploadService image guards & Android MIME normalization", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getPublicUrlMock.mockImplementation((path: string) => ({
      data: { publicUrl: `https://example.supabase.co/storage/v1/object/public/uploads/${path}` },
    }));
    storageUploadMock.mockResolvedValue({ data: { path: "u_test_1/business/photo.jpg" }, error: null });
  });

  it("identifies standard images and Android empty-MIME photos by extension", () => {
    expect(isImageFile(new File(["x"], "room.jpg", { type: "image/jpeg" }))).toBe(true);
    expect(isImageFile(new File(["x"], "room.jpg", { type: "image/jpg" }))).toBe(true);
    expect(isImageFile(new File(["x"], "IMG_20261207.jpg", { type: "" }))).toBe(true);
    expect(isImageFile(new File(["x"], "photo.heic", { type: "" }))).toBe(true);
    expect(isImageFile(new File(["x"], "photo.webp", { type: "application/octet-stream" }))).toBe(true);
    expect(isImageFile(new File(["x"], "lease.pdf", { type: "application/pdf" }))).toBe(false);
    expect(isImageFile(new File(["x"], "notes.txt", { type: "text/plain" }))).toBe(false);
    expect(isImageFile(null)).toBe(false);
  });

  it("infers MIME and uploads small Android empty-MIME JPEGs directly from arrayBuffer", async () => {
    const file = new File([new Uint8Array([0xff, 0xd8, 0xff, 0xe0])], "IMG_PG.jpg", { type: "" });
    const url = await uploadService.upload(file, "business");

    expect(url).toContain("/u_test_1/business/");
    expect(url).toMatch(/\.jpg$/);
    expect(storageUploadMock).toHaveBeenCalledTimes(1);
    const [, uploadedBlob, opts] = storageUploadMock.mock.calls[0];
    expect((uploadedBlob as File).type).toBe("image/jpeg");
    expect(opts.contentType).toBe("image/jpeg");
  });

  it("rejects oversized un-reencodable image payloads with IMAGE_UNREADABLE", async () => {
    // 9 MB PNG buffer; in Node SSR `Image` is undefined so decode fails -> rejects cleanly
    const big = new File([new Uint8Array(9 * 1024 * 1024)], "huge.png", { type: "image/png" });
    await expect(uploadService.upload(big, "business")).rejects.toMatchObject({ code: "IMAGE_UNREADABLE" });
  });
});

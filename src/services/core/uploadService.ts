import { getSupabase, currentUserId } from "@/lib/supabaseClient";
import { toApiError } from "@/lib/supabasePage";

// Supabase Storage bucket name. Create a PUBLIC bucket called "uploads"
// in the Supabase dashboard (Storage -> New bucket -> Public).
const BUCKET = "uploads";
const MAX_UPLOAD_BYTES = 8 * 1024 * 1024;
const IMAGE_EXT_RE = /\.(jpe?g|png|webp|heic|heif|avif|bmp)$/i;

export function isImageFile(file: File | null | undefined): file is File {
  if (!file) return false;
  return Boolean(file.type?.startsWith("image/") || IMAGE_EXT_RE.test(file.name || ""));
}

function inferImageMime(file: File): string {
  if (file.type && file.type.startsWith("image/")) {
    return file.type === "image/jpg" ? "image/jpeg" : file.type;
  }
  const ext = (file.name.split(".").pop() ?? "").toLowerCase();
  if (ext === "png") return "image/png";
  if (ext === "webp") return "image/webp";
  if (ext === "avif") return "image/avif";
  return "image/jpeg";
}

function randomPath(uid: string, kind: string, contentType: string, fileName?: string) {
  const rawExt = (contentType.split("/")[1] || fileName?.split(".").pop() || "jpg")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
  const ext = rawExt === "jpeg" || !rawExt ? "jpg" : rawExt;
  const rand = Math.random().toString(36).slice(2) + Date.now().toString(36);
  return `${uid}/${kind}/${rand}.${ext}`;
}

async function compressImage(file: File): Promise<{ file: File; decoded: boolean }> {
  const mime = inferImageMime(file);
  const normalizedInput = file.type === mime ? file : new File([file], file.name || "photo.jpg", { type: mime });
  const needsReencode =
    normalizedInput.size > 200 * 1024 ||
    !["image/jpeg", "image/png", "image/webp"].includes(mime);
  if (!isImageFile(normalizedInput)) {
    return { file: normalizedInput, decoded: true };
  }
  if (!needsReencode) {
    // Materialize small files into memory right away so Android WebView URI
    // permission revocation across activity switches cannot break later reads.
    try {
      const buf = await normalizedInput.arrayBuffer();
      return {
        file: new File([buf], normalizedInput.name || "photo.jpg", { type: mime }),
        decoded: true,
      };
    } catch {
      return { file: normalizedInput, decoded: false };
    }
  }

  if (typeof Image === "undefined" || typeof URL === "undefined" || typeof URL.createObjectURL !== "function") {
    return { file: normalizedInput, decoded: false };
  }

  return new Promise((resolve) => {
    const img = new Image();
    const objUrl = URL.createObjectURL(normalizedInput);
    img.src = objUrl;

    img.onload = () => {
      URL.revokeObjectURL(objUrl);
      const longestSide = Math.max(img.width, img.height);
      const scale = longestSide > 1200 ? 1200 / longestSide : 1;
      const width = Math.max(1, Math.round(img.width * scale));
      const height = Math.max(1, Math.round(img.height * scale));

      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;

      const ctx = canvas.getContext("2d");
      if (!ctx) {
        resolve({ file: normalizedInput, decoded: true });
        return;
      }

      ctx.drawImage(img, 0, 0, width, height);

      canvas.toBlob(
        (blob) => {
          if (!blob) {
            resolve({ file: normalizedInput, decoded: false });
            return;
          }
          const rawName = normalizedInput.name || "photo.jpg";
          const lastDot = rawName.lastIndexOf(".");
          const name = lastDot !== -1 ? `${rawName.slice(0, lastDot)}.jpg` : `${rawName}.jpg`;
          resolve({ file: new File([blob], name, { type: "image/jpeg" }), decoded: true });
        },
        "image/jpeg",
        0.82
      );
    };

    img.onerror = () => {
      URL.revokeObjectURL(objUrl);
      resolve({ file: normalizedInput, decoded: false });
    };
  });
}


// Private bucket for verification documents (government ID, business docs).
// NEVER public — no getPublicUrl, no anon/authenticated SELECT policy. Only
// the verification-review Edge Function (service_role) can read these back,
// via short-lived createSignedUrl(). See
// supabase/migrations/20260815_manual_verification.sql.
const PRIVATE_BUCKET = "verification-docs";

export const uploadService = {
  publicUrl(path: string | null | undefined): string | undefined {
    if (!path) return undefined;
    return getSupabase().storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
  },

  publicPath(url: string): string | null {
    const marker = `/storage/v1/object/public/${BUCKET}/`;
    const at = url.indexOf(marker);
    if (at === -1) return null;
    try { return decodeURIComponent(url.slice(at + marker.length).split("?")[0]); }
    catch { return null; }
  },

  // Upload the file to Supabase Storage and return the public URL.
  async upload(file: unknown, kind = "photo") {
    const uid = await currentUserId();
    if (!uid) throw toApiError({ code: "UNAUTHENTICATED", message: "Sign in to upload files" }, 401);

    let f = file as File;
    if (isImageFile(f)) {
      const compressed = await compressImage(f);
      f = compressed.file;
      if (!compressed.decoded && f.size > MAX_UPLOAD_BYTES) {
        throw toApiError({ code: "IMAGE_UNREADABLE", message: "That photo format couldn't be opened — try a JPG or PNG." }, 400);
      }
    }
    if (f.size > MAX_UPLOAD_BYTES) {
      throw toApiError({ code: "FILE_TOO_LARGE", message: "That photo is over 8 MB after compression — please pick a smaller image." }, 400);
    }
    const contentType = inferImageMime(f);
    const path = randomPath(uid, kind, contentType, f.name);
    const sb = getSupabase();
    // Plain insert, never upsert: every path is random, and an upsert needs SELECT/UPDATE rights on
    // storage.objects that the bucket policies (rightly) don't grant — it was refused with "new row violates
    // row-level security policy" on every upload. The old code then stored the image as a base64 data URL in the
    // database row instead, hiding the failure (E2E-015). A failed upload is now an error the screen shows.
    const { error } = await sb.storage.from(BUCKET).upload(path, f, { contentType, upsert: false });
    if (error) {
      throw toApiError({ code: "UPLOAD_FAILED", message: "Couldn't upload the photo. Check your connection and try again." }, 500);
    }
    const { data } = sb.storage.from(BUCKET).getPublicUrl(path);
    return data.publicUrl;
  },

  /**
   * Delete a previously uploaded public file, given the URL `upload()` returned.
   *
   * For rolling back orphans: onboarding uploads photos before it inserts the
   * row, so a failed insert used to leave them in the bucket with nothing
   * pointing at them and nothing that would ever collect them
   * (BUSINESS_ONBOARDING #21).
   *
   * Resolves `false` rather than throwing for anything it can't act on — a
   * data-URL left by the removed upload fallback (never in storage to begin with),
   * a URL from some other bucket, or a delete the caller isn't allowed to make.
   * Callers are cleaning up after an error they're already reporting; a failure
   * here must not replace that error with a less useful one.
   */
  async remove(publicUrl: string): Promise<boolean> {
    if (!publicUrl || publicUrl.startsWith("data:")) return false;
    // Public URLs look like …/storage/v1/object/public/<bucket>/<path>. Anything
    // that doesn't, we didn't write.
    const marker = `/storage/v1/object/public/${BUCKET}/`;
    const at = publicUrl.indexOf(marker);
    if (at === -1) return false;
    const path = decodeURIComponent(publicUrl.slice(at + marker.length).split("?")[0]);
    if (!path) return false;
    try {
      const { data, error } = await getSupabase().storage.from(BUCKET).remove([path]);
      // Storage answers "nothing you may delete" with success and an empty list, not an error - count what went.
      return !error && (data?.length ?? 0) > 0;
    } catch {
      return false;
    }
  },

  /**
   * Upload a verification document (ID / business proof) to the PRIVATE
   * bucket and return its storage path — not a URL. Only reviewers can ever
   * see the file, via a signed URL minted server-side. No data-URL fallback
   * here on purpose: a doc that didn't really land in private storage must
   * fail loudly, never silently degrade to something else.
   */
  async uploadPrivate(file: File, kind = "verification"): Promise<string> {
    const uid = await currentUserId();
    if (!uid) throw toApiError({ code: "UNAUTHENTICATED", message: "Sign in to upload files" }, 401);

    let f = file;
    if (isImageFile(f)) {
      const compressed = await compressImage(f);
      f = compressed.file;
      if (!compressed.decoded && f.size > MAX_UPLOAD_BYTES) {
        throw toApiError({ code: "IMAGE_UNREADABLE", message: "That photo format couldn't be opened — try a JPG or PNG." }, 400);
      }
    }
    // PDFs are not compressed, so they need the size check too (the bucket refuses files over 10 MB).
    if (f.size > MAX_UPLOAD_BYTES) {
      throw toApiError({ code: "FILE_TOO_LARGE", message: "That file is over 8 MB — please pick a smaller one." }, 400);
    }
    const contentType = f.type || (isImageFile(f) ? inferImageMime(f) : "application/pdf");
    const path = randomPath(uid, kind, contentType, f.name);
    const sb = getSupabase();
    // Plain insert (see upload()): verification-docs grants INSERT only, so an upsert was refused (E2E-015).
    const { error } = await sb.storage.from(PRIVATE_BUCKET).upload(path, f, { contentType, upsert: false });
    if (error) throw toApiError({ code: "UPLOAD_FAILED", message: error.message || "Couldn't upload document" }, 500);
    return path;
  },
};

const KNOWN_SUPABASE_HOSTS = new Set([
  "gnswxlfmcwyhmzlfipql.supabase.co",
  "laswruzdyqehziyupmdm.supabase.co",
  "api.stryt.in",
]);

/** True only when the URL points to STRYT's own public Supabase uploads bucket (prevents tracking pixels in chat). */
export function isTrustedStorageImageUrl(url?: string | null): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:") return false;
    const configured = import.meta.env.VITE_SUPABASE_URL;
    const configuredHost = configured ? new URL(configured).hostname : null;
    if (!KNOWN_SUPABASE_HOSTS.has(parsed.hostname) && parsed.hostname !== configuredHost) {
      return false;
    }
    if (parsed.pathname.includes("..")) return false;
    return parsed.pathname.startsWith(`/storage/v1/object/public/${BUCKET}/`);
  } catch {
    return false;
  }
}

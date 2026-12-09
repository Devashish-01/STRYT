import { currentUserId, getSupabase } from "@/core/supabaseClient";
import { toApiError } from "@/core/lib/apiError";

const BUCKET = "uploads";
const PRIVATE_BUCKET = "verification-docs";

export interface ReactNativeUploadFile {
  uri: string;
  type?: string;
  name?: string;
}

function randomPath(uid: string, kind: string, contentType: string): string {
  const ext = contentType.split("/")[1]?.replace("jpeg", "jpg") ?? "jpg";
  const rand = Math.random().toString(36).slice(2) + Date.now().toString(36);
  return `${uid}/${kind}/${rand}.${ext}`;
}

async function toUploadBody(
  input: ReactNativeUploadFile | ArrayBuffer | Uint8Array | Blob | string,
): Promise<{ body: ArrayBuffer | Blob | Uint8Array; contentType: string }> {
  if (typeof input === "string") {
    const res = await fetch(input);
    const body = await res.arrayBuffer();
    return { body, contentType: "image/jpeg" };
  }
  if (input && typeof input === "object" && "uri" in input) {
    const res = await fetch(input.uri);
    const body = await res.arrayBuffer();
    return { body, contentType: input.type || "image/jpeg" };
  }
  if (input instanceof ArrayBuffer || input instanceof Uint8Array) {
    return { body: input, contentType: "image/jpeg" };
  }
  const blob = input as Blob;
  return { body: blob, contentType: blob.type || "image/jpeg" };
}

export const uploadService = {
  publicUrl(path: string | null | undefined): string | undefined {
    if (!path) return undefined;
    return getSupabase().storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
  },

  publicPath(url: string): string | null {
    const marker = `/storage/v1/object/public/${BUCKET}/`;
    const at = url.indexOf(marker);
    if (at === -1) return null;
    try {
      return decodeURIComponent(url.slice(at + marker.length).split("?")[0]);
    } catch {
      return null;
    }
  },

  async upload(
    file: ReactNativeUploadFile | ArrayBuffer | Uint8Array | Blob | string,
    kind = "photo",
  ): Promise<string> {
    const uid = await currentUserId();
    if (!uid) {
      throw toApiError({ code: "UNAUTHENTICATED", message: "Sign in to upload files" }, 401);
    }
    const { body, contentType } = await toUploadBody(file);
    const path = randomPath(uid, kind, contentType);
    const sb = getSupabase();
    const { error } = await sb.storage.from(BUCKET).upload(path, body, {
      contentType,
      upsert: false,
    });
    if (error) {
      throw toApiError(
        { code: "UPLOAD_FAILED", message: "Couldn't upload the photo. Check your connection and try again." },
        500,
      );
    }
    const { data } = sb.storage.from(BUCKET).getPublicUrl(path);
    return data.publicUrl;
  },

  async remove(publicUrl: string): Promise<boolean> {
    if (!publicUrl || publicUrl.startsWith("data:")) return false;
    const marker = `/storage/v1/object/public/${BUCKET}/`;
    const at = publicUrl.indexOf(marker);
    if (at === -1) return false;
    const path = decodeURIComponent(publicUrl.slice(at + marker.length).split("?")[0]);
    if (!path) return false;
    try {
      const { data, error } = await getSupabase().storage.from(BUCKET).remove([path]);
      return !error && (data?.length ?? 0) > 0;
    } catch {
      return false;
    }
  },

  async uploadPrivate(
    file: ReactNativeUploadFile | ArrayBuffer | Uint8Array | Blob | string,
    kind = "verification",
  ): Promise<string> {
    const uid = await currentUserId();
    if (!uid) {
      throw toApiError({ code: "UNAUTHENTICATED", message: "Sign in to upload files" }, 401);
    }
    const { body, contentType } = await toUploadBody(file);
    const path = randomPath(uid, kind, contentType);
    const sb = getSupabase();
    const { error } = await sb.storage.from(PRIVATE_BUCKET).upload(path, body, {
      contentType,
      upsert: false,
    });
    if (error) {
      throw toApiError({ code: "UPLOAD_FAILED", message: error.message || "Couldn't upload document" }, 500);
    }
    return path;
  },
};


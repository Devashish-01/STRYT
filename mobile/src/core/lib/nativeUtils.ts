import * as Clipboard from "expo-clipboard";
import * as WebBrowser from "expo-web-browser";
import { Linking, Share } from "react-native";
import { scrubErrorReport, scrubValue } from "./scrubPii";

export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    await Clipboard.setStringAsync(text);
    return true;
  } catch {
    return false;
  }
}

export async function openExternalUrl(url: string): Promise<boolean> {
  if (!url) return false;
  try {
    if (url.startsWith("http://") || url.startsWith("https://")) {
      await WebBrowser.openBrowserAsync(url);
      return true;
    }
    const supported = await Linking.canOpenURL(url);
    if (!supported) return false;
    await Linking.openURL(url);
    return true;
  } catch {
    return false;
  }
}

export async function shareContent(opts: { title?: string; message: string; url?: string }): Promise<boolean> {
  try {
    await Share.share({
      title: opts.title,
      message: opts.url ? `${opts.message}\n${opts.url}` : opts.message,
      url: opts.url,
    });
    return true;
  } catch {
    return false;
  }
}

export function scrubEvent<T extends Record<string, unknown>>(event: T): T | null {
  try {
    const e = event as Record<string, unknown>;
    const scrubbed = scrubErrorReport({
      message: typeof e.message === "string" ? e.message : undefined,
      url: typeof e.request === "object" && e.request
        ? String((e.request as { url?: unknown }).url ?? "")
        : undefined,
    });
    const out: Record<string, unknown> = { ...e };
    if (scrubbed.message !== undefined) out.message = scrubbed.message;
    if (Array.isArray(e.breadcrumbs)) out.breadcrumbs = scrubValue(e.breadcrumbs);
    if (e.exception) out.exception = scrubValue(e.exception);
    if (e.request) out.request = scrubValue(e.request);
    if (e.extra) out.extra = scrubValue(e.extra);
    if (e.contexts) out.contexts = scrubValue(e.contexts);
    if (e.user && typeof e.user === "object") {
      const u = e.user as Record<string, unknown>;
      out.user = u.id ? { id: u.id } : undefined;
    }
    return out as T;
  } catch {
    return null;
  }
}


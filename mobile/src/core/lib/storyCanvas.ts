import { colors } from "@/theme/tokens";

export type StoryFitMode = "cover" | "contain";
export type StoryTextStyle = "snap" | "classic" | "pill";

export interface StoryFilterPreset {
  id: string;
  labelKey: string;
  overlayTint?: string;
}

export const STORY_FILTERS: readonly StoryFilterPreset[] = [
  { id: "original", labelKey: "storyc_filter_original" },
  { id: "warm", labelKey: "storyc_filter_warm", overlayTint: "rgba(255, 165, 90, 0.14)" },
  { id: "vivid", labelKey: "storyc_filter_vivid", overlayTint: "rgba(139, 71, 245, 0.08)" },
  { id: "cool", labelKey: "storyc_filter_cool", overlayTint: "rgba(59, 130, 246, 0.14)" },
  { id: "dusk", labelKey: "storyc_filter_dusk", overlayTint: "rgba(26, 21, 48, 0.22)" },
  { id: "mono", labelKey: "storyc_filter_mono", overlayTint: "rgba(100, 116, 139, 0.28)" },
] as const;

export interface StoryBackdropPreset {
  id: string;
  colors: [string, string];
}

export const STORY_BACKDROPS: readonly StoryBackdropPreset[] = [
  { id: "violet", colors: [colors.brand600, colors.brand900] },
  { id: "sunset", colors: ["#f97316", colors.pink600] },
  { id: "ocean", colors: [colors.blue600, colors.brand700] },
  { id: "emerald", colors: [colors.green600, colors.ink900] },
  { id: "midnight", colors: [colors.ink800, colors.ink900] },
] as const;

export interface StoryTextColorOption {
  id: string;
  hex: string;
  inkOnFill: "light" | "dark";
}

export const STORY_TEXT_COLORS: readonly StoryTextColorOption[] = [
  { id: "white", hex: "#ffffff", inkOnFill: "dark" },
  { id: "brand", hex: colors.brand500, inkOnFill: "light" },
  { id: "amber", hex: colors.accent400, inkOnFill: "dark" },
  { id: "red", hex: colors.red500, inkOnFill: "light" },
  { id: "green", hex: colors.green500, inkOnFill: "light" },
  { id: "blue", hex: colors.blue500, inkOnFill: "light" },
  { id: "black", hex: colors.ink900, inkOnFill: "light" },
] as const;

export const STORY_STICKER_EMOJIS = ["🔥", "✨", "❤️", "🎉", "🙌", "☕", "🌙", "🛍️", "⚡", "😍"] as const;

export interface StoryTextLayer {
  text: string;
  style: StoryTextStyle;
  colorId: string;
  yPct: number;
}

export interface StorySticker {
  id: string;
  kind: "emoji" | "location";
  label: string;
  xPct: number;
  yPct: number;
}

export function clampOverlayPct(v: number, min: number, max: number): number {
  if (!Number.isFinite(v)) return (min + max) / 2;
  return Math.min(max, Math.max(min, v));
}

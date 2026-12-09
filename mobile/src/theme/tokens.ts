/**
 * STRYT Design Tokens — ported 1:1 from `:root` in `src/index.css`.
 * Keep these palette, spacing, radius, and typography values aligned with
 * the web/Capacitor app so both clients share an identical visual identity.
 */

export const colors = {
  // Brand — Royal Purple Ramps
  brand50: "#f5f1ff",
  brand100: "#ede5ff",
  brand150: "#e4dcff",
  brand200: "#dcceff",
  brand300: "#c3a6ff",
  brand400: "#a575fb",
  brand500: "#8b47f5",
  brand600: "#7c2fe8",
  brand700: "#6b21cc",
  brand800: "#5b21b6",
  brand900: "#4c1d95",

  // Accent
  accent400: "#ffba2b",
  accent500: "#ff9500",
  accent600: "#e07800",
  storyRingAmber: "#ff8400",

  // Live / Social Pink
  pink50: "#fff1f9",
  pink100: "#ffe0f1",
  pink200: "#ffc0e3",
  pink300: "#ff97cf",
  pink400: "#ff79c2",
  pink500: "#ff5dba",
  pink600: "#e83ea0",
  pink700: "#c22a82",
  pink800: "#971f64",
  pink900: "#6b1546",

  // Semantic Status
  green50: "#f0fdf4",
  green100: "#dcfce7",
  green200: "#bbf7d0",
  green300: "#86efac",
  green400: "#4ade80",
  green500: "#16a34a",
  green600: "#15803d",
  green700: "#15803d",
  green800: "#166534",

  red50: "#fff5f5",
  red100: "#fee2e2",
  red200: "#fecaca",
  red400: "#f87171",
  red500: "#ef4444",
  red600: "#dc2626",
  red700: "#b91c1c",

  danger500: "#ef4444",
  danger700: "#b91c1c",
  success600: "#15803d",

  amber50: "#fffbeb",
  amber100: "#fef3c7",
  amber200: "#fde68a",
  amber300: "#fcd34d",
  amber500: "#f59e0b",
  amber600: "#d97706",
  amber700: "#b45309",
  amber800: "#92400e",
  amber900: "#78350f",

  blue50: "#eff6ff",
  blue100: "#dbeafe",
  blue200: "#bfdbfe",
  blue500: "#3b82f6",
  blue600: "#2563eb",
  blue700: "#1d4ed8",

  orange50: "#fff7ed",
  orange100: "#ffedd5",
  orange200: "#fed7aa",
  orange400: "#ff8a2b",
  orange500: "#f26a00",
  orange600: "#c25400",
  orange700: "#9a3412",

  // Delivery Hat Accent (Teal)
  delivery50: "#d5f2ee",
  delivery100: "#ccfbf1",
  delivery200: "#99f6e4",
  delivery300: "#5eead4",
  delivery500: "#14b8a6",
  delivery600: "#0d9488",
  delivery700: "#0f766e",
  delivery800: "#115e59",

  // Team Console Gradients
  consoleDelegateFrom: "#5b21b6",
  consoleDelegateTo: "#4c1d95",
  consoleTeamFrom: "#0f766e",
  consoleTeamTo: "#134e4a",

  // Neutrals — Deep Ink (purple-tinted)
  ink900: "#1a1530",
  ink800: "#2c2447",
  ink700: "#453a68",
  ink600: "#655583",
  ink500: "#8a78a3",
  ink400: "#b0a3c4",
  ink300: "#d0c5de",
  ink200: "#e8e1f0",
  ink100: "#f5f1fa",
  ink50: "#fbf9fd",
  white: "#ffffff",

  // Surface & Line
  bg: "#f6f6fa",
  bgMuted: "#f5f1fa",
  surface: "#ffffff",
  surfaceAlt: "#f8f7fb",
  surfaceMuted: "#f8f7fb",
  line: "#e2e1f0",
  lineSoft: "#ede9f6",
} as const;

export const spacing = {
  xxs: 4,
  xs: 8,
  sm: 12,
  md: 16,
  lg: 24,
  xl: 32,
  xxl: 40,
  xxxl: 48,
} as const;

export const radii = {
  sm: 10,
  md: 16,
  lg: 22,
  xl: 28,
  pill: 9999,
  full: 9999,
} as const;

export const typography = {
  h1: {
    fontSize: 22,
    fontWeight: "800" as const,
    lineHeight: 28,
    letterSpacing: -0.4,
    color: colors.ink900,
  },
  h2: {
    fontSize: 18,
    fontWeight: "700" as const,
    lineHeight: 23,
    letterSpacing: -0.2,
    color: colors.ink900,
  },
  h3: {
    fontSize: 15,
    fontWeight: "600" as const,
    lineHeight: 21,
    color: colors.ink800,
  },
  body: {
    fontSize: 14,
    fontWeight: "400" as const,
    lineHeight: 21,
    color: colors.ink700,
  },
  small: {
    fontSize: 13,
    fontWeight: "500" as const,
    lineHeight: 18,
    color: colors.ink600,
  },
  tiny: {
    fontSize: 12,
    fontWeight: "600" as const,
    lineHeight: 16,
    color: colors.ink500,
  },
} as const;

export const shadows = {
  sm: {
    shadowColor: "#162226",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 3,
    elevation: 1,
  },
  md: {
    shadowColor: "#1e2f34",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 16,
    elevation: 3,
  },
  brand: {
    shadowColor: colors.brand500,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.28,
    shadowRadius: 16,
    elevation: 5,
  },
} as const;

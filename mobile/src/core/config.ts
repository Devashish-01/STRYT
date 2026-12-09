/**
 * Central runtime configuration for the React Native app.
 * Mirrors `src/config.ts` using Expo public environment variables (`EXPO_PUBLIC_*`).
 */
export const config = {
  appName: "STRYT",
  apiUrl: process.env.EXPO_PUBLIC_API_URL ?? "https://stryt.in",
  appUrl: process.env.EXPO_PUBLIC_APP_URL ?? "https://stryt.in",
  mapboxToken: String(process.env.EXPO_PUBLIC_MAPBOX_TOKEN ?? "").trim(),
  bugReportExcelUrl: process.env.EXPO_PUBLIC_BUG_REPORT_EXCEL_URL ?? "",
  bugReportScriptUrl: process.env.EXPO_PUBLIC_BUG_REPORT_SCRIPT_URL ?? "",
  supabaseUrl: process.env.EXPO_PUBLIC_SUPABASE_URL ?? "",
  supabaseAnonKey:
    process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
    process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ??
    "",
  defaultLocation: {
    lat: Number(process.env.EXPO_PUBLIC_DEFAULT_LAT ?? 18.536),
    lng: Number(process.env.EXPO_PUBLIC_DEFAULT_LNG ?? 73.893),
  },
  defaultCountry: process.env.EXPO_PUBLIC_DEFAULT_COUNTRY ?? "IN",
  useMocks: process.env.EXPO_PUBLIC_USE_MOCKS === "true",
} as const;

export function functionUrl(name: string): string {
  return `${config.supabaseUrl}/functions/v1/${name}`;
}

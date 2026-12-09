import { useEffect, useMemo, useRef, useState } from "react";
import { colors } from "@/theme/tokens";
import {
  getActiveFestival,
  getDayPart,
  getSeason,
  type DayPart,
  type Season,
} from "./ambientContext";
import { useWeather, type Weather } from "./useWeather";

export type { DayPart, Season };
export type SeasonEffect = "rain" | "snow" | "petals" | "haze";

export interface MobileAmbientTheme {
  dayPart: DayPart;
  dayPartKey: DayPart;
  season: Season;
  seasonKey: Season;
  seasonEffect: SeasonEffect;
  festival: string | null;
  greeting: string;
  ambientSubtitle: string;
  accent: string;
  boostCategories: string[];
  banner: string | null;
  weather: Weather | null;
  headerStops: [string, string];
  bgStops: [string, string];
  lampGlow: number;
}

const FESTIVAL_CONFIG: Record<
  string,
  { boost: string[]; banner: string; accent: string; bgStops: [string, string] }
> = {
  diwali: {
    boost: ["electrician", "sweets", "cleaning", "lights", "rangoli"],
    banner: "🪔 Happy Diwali! Electricians, sweet shops & cleaning services nearby",
    accent: colors.pink500,
    bgStops: [colors.pink50, colors.white],
  },
  holi: {
    boost: ["sweets", "laundry", "food-beverage"],
    banner: "🎨 Happy Holi! Sweets & colour-clean laundry services nearby",
    accent: colors.pink500,
    bgStops: [colors.pink50, colors.white],
  },
  ganesh: {
    boost: ["decorator", "sweets", "flowers", "events"],
    banner: "🐘 Ganeshotsav! Decorators, modak & flowers nearby",
    accent: colors.pink500,
    bgStops: [colors.pink50, colors.white],
  },
  eid: {
    boost: ["sweets", "tailor", "food-beverage"],
    banner: "🌙 Eid Mubarak! Sweet shops & tailors are listed up top",
    accent: colors.pink500,
    bgStops: [colors.pink50, colors.white],
  },
  xmas: {
    boost: ["cake", "gifts", "decorator"],
    banner: "🎄 Merry Christmas! Bakeries, decorators & gift shops nearby",
    accent: colors.pink500,
    bgStops: [colors.pink50, colors.white],
  },
};

function getHeaderStops(dayPart: DayPart, weather: Weather | null): [string, string] {
  if (weather?.isRaining) return [colors.ink900, colors.brand900];
  switch (dayPart) {
    case "morning":
      return [colors.brand700, colors.brand900];
    case "afternoon":
      return [colors.brand600, colors.brand800];
    case "evening":
      return [colors.brand800, colors.ink900];
    default:
      return [colors.ink900, colors.brand900];
  }
}

const DAY_PART_CHECK_MS = 60_000;

/**
 * Full Living Street Light theme hook matching `src/features/ambient/useAmbientTheme.ts`.
 */
export function useAmbientTheme(
  lat?: number,
  lng?: number,
  _role: "customer" | "provider" | "business" = "customer",
): MobileAmbientTheme {
  const weather = useWeather(lat, lng);
  const [tick, setTick] = useState(0);
  const lastRef = useRef<DayPart>(getDayPart());

  useEffect(() => {
    const id = setInterval(() => {
      const next = getDayPart();
      if (next !== lastRef.current) {
        lastRef.current = next;
        setTick((t) => t + 1);
      }
    }, DAY_PART_CHECK_MS);
    return () => clearInterval(id);
  }, []);

  return useMemo(() => {
    const dayPart = getDayPart();
    const season = getSeason();
    const festival = getActiveFestival();

    const greeting =
      dayPart === "morning"
        ? "Good morning"
        : dayPart === "afternoon"
          ? "Good afternoon"
          : dayPart === "evening"
            ? "Good evening"
            : "Good night";

    let boost: string[] =
      dayPart === "morning"
        ? ["tiffin", "milk", "newspaper", "breakfast", "food-beverage"]
        : dayPart === "afternoon"
          ? ["food-beverage", "groceries", "home-repair"]
          : dayPart === "evening"
            ? ["food-beverage", "groceries", "available-now"]
            : ["groceries", "food-beverage", "home-repair"];

    let banner: string | null = null;
    let accent: string = colors.brand500;
    let bgStops: [string, string] = [colors.brand100, colors.white];

    if (season === "monsoon") {
      boost = ["plumber", "waterproofing", "umbrella-repair", ...boost];
      banner = "☁️ Monsoon season — waterproofing & plumbers listed up top";
      bgStops = [colors.ink50, colors.white];
    } else if (season === "winter") {
      boost = ["geyser-repair", "warm-food", "home-repair", ...boost];
      banner = "❄️ Winter season — geyser repair & warm food listed up top";
      accent = colors.brand700;
      bgStops = [colors.ink50, colors.white];
    } else if (season === "summer") {
      boost = ["ac-service", "cold-drinks", "electrician", ...boost];
      banner = "☀️ Summer season — AC service & cold drinks listed up top";
      accent = colors.accent500;
      bgStops = [colors.amber50, colors.white];
    }

    if (weather?.isRaining) {
      boost = ["umbrella-repair", "plumber", "waterproofing", "food-beverage", ...boost];
      banner = "🌧️ Raining nearby — umbrella repair & plumbers listed up top";
      accent = colors.brand500;
      bgStops = [colors.ink50, colors.white];
    } else if (weather?.isHot) {
      boost = ["ac-service", "cold-drinks", "electrician", ...boost];
      banner = `🔥 It's ${Math.round(weather.tempC)}°C — AC service & cold drinks nearby`;
      accent = colors.accent500;
      bgStops = [colors.amber50, colors.white];
    }

    if (festival) {
      const cfg = FESTIVAL_CONFIG[festival.themeKey];
      if (cfg) {
        boost = [...cfg.boost, ...boost];
        banner = cfg.banner;
        accent = cfg.accent;
        bgStops = cfg.bgStops;
      }
    }

    const seen = new Set<string>();
    const boostCategories = boost.filter((c) => (seen.has(c) ? false : (seen.add(c), true)));

    const lampGlow =
      dayPart === "night" ? 1.0 : dayPart === "evening" ? 0.72 : dayPart === "morning" ? 0.24 : 0.08;

    let seasonEffect: SeasonEffect =
      season === "winter" ? "snow" : season === "spring" ? "petals" : "haze";
    if (weather?.isRaining) seasonEffect = "rain";
    else if (weather && weather.code >= 71 && weather.code <= 86) seasonEffect = "snow";

    const isRaining = weather?.isRaining;
    const isHot = weather?.isHot;
    const isSnowing = weather ? weather.code >= 71 && weather.code <= 86 : false;
    const isCold = weather ? weather.tempC < 15 : false;

    let ambientSubtitle = "";
    if (isRaining) {
      ambientSubtitle =
        dayPart === "morning"
          ? "Damp morning showers"
          : dayPart === "afternoon"
            ? "Cooling afternoon rain"
            : dayPart === "evening"
              ? "Rainy twilight cozy vibes"
              : "Rain-swept quiet night";
    } else if (isHot) {
      ambientSubtitle =
        dayPart === "morning"
          ? "Warm & sunny morning start"
          : dayPart === "afternoon"
            ? "Intense midday heat, stay hydrated! 🥤"
            : dayPart === "evening"
              ? "Warm, balmy sunset breeze"
              : "Warm summer night";
    } else if (isSnowing) {
      ambientSubtitle =
        dayPart === "morning"
          ? "Frosty morning chill & snow"
          : dayPart === "afternoon"
            ? "Crisp snowy afternoon"
            : dayPart === "evening"
              ? "Chilly evening snow flurries"
              : "Freezing silent night";
    } else if (isCold) {
      ambientSubtitle =
        dayPart === "morning"
          ? "Brisk, chilly morning start"
          : dayPart === "afternoon"
            ? "Cool, crisp winter afternoon"
            : dayPart === "evening"
              ? "Cold winter twilight"
              : "Freezing quiet night";
    } else {
      ambientSubtitle =
        season === "monsoon"
          ? "Cloudy monsoon skies & cool breeze"
          : dayPart === "morning"
            ? "Golden rays & fresh morning air"
            : dayPart === "afternoon"
              ? "Bright skies & clear afternoon"
              : dayPart === "evening"
                ? "Sunset hues & evening winds"
                : "Starry skies & quiet streets";
    }

    return {
      dayPart,
      dayPartKey: dayPart,
      season,
      seasonKey: season,
      seasonEffect,
      festival: festival?.name ?? null,
      greeting,
      ambientSubtitle,
      accent,
      boostCategories,
      banner,
      weather,
      headerStops: getHeaderStops(dayPart, weather),
      bgStops,
      lampGlow,
    };
    // tick forces recompute at day-part transitions
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [weather, tick]);
}

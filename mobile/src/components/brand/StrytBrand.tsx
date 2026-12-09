import React, { useId, useMemo } from "react";
import { StyleSheet, TouchableOpacity, View, type StyleProp, type ViewStyle } from "react-native";
import Svg, {
  Circle,
  Defs,
  G,
  LinearGradient,
  Path,
  Polygon,
  Rect,
  Stop,
  Text as SvgText,
} from "react-native-svg";
import { colors } from "@/theme/tokens";

export type GradientStop = { offset: string; color: string; opacity?: number };

/**
 * Native gradient container backed by react-native-svg (zero extra native binaries).
 */
export function GradientBox({
  colors: stopColors,
  direction = "diagonal",
  style,
  children,
}: {
  colors: string[];
  direction?: "vertical" | "horizontal" | "diagonal" | "steep";
  style?: StyleProp<ViewStyle>;
  children?: React.ReactNode;
}) {
  const rawId = useId();
  const gradId = `grad-${rawId.replace(/[^a-zA-Z0-9]/g, "")}`;

  const coords =
    direction === "horizontal"
      ? { x1: "0%", y1: "0%", x2: "100%", y2: "0%" }
      : direction === "vertical"
        ? { x1: "0%", y1: "0%", x2: "0%", y2: "100%" }
        : direction === "steep"
          ? { x1: "15%", y1: "0%", x2: "85%", y2: "100%" }
          : { x1: "0%", y1: "0%", x2: "100%", y2: "100%" };

  const stops: GradientStop[] = useMemo(() => {
    if (stopColors.length <= 1) {
      const c = stopColors[0] ?? colors.brand600;
      return [
        { offset: "0%", color: c },
        { offset: "100%", color: c },
      ];
    }
    return stopColors.map((c, idx) => ({
      offset: `${Math.round((idx / (stopColors.length - 1)) * 100)}%`,
      color: c,
    }));
  }, [stopColors]);

  return (
    <View style={[styles.gradWrap, style]}>
      <Svg
        style={StyleSheet.absoluteFill}
        width="100%"
        height="100%"
        preserveAspectRatio="none"
        pointerEvents="none"
      >
        <Defs>
          <LinearGradient id={gradId} {...coords}>
            {stops.map((s, i) => (
              <Stop key={i} offset={s.offset} stopColor={s.color} stopOpacity={s.opacity ?? 1} />
            ))}
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill={`url(#${gradId})`} />
      </Svg>
      {children}
    </View>
  );
}

/**
 * STRYT app mark — rounded brand-purple tile with white pin and winding orange-dashed street.
 * Matches src/components/AppMark.tsx.
 */
export function AppMark({ size = 52, radius }: { size?: number; radius?: number }) {
  const rawId = useId();
  const gradId = `appmark-${rawId.replace(/[^a-zA-Z0-9]/g, "")}`;
  const r = radius ?? Math.round(size * 0.28);

  return (
    <View style={{ width: size, height: size, borderRadius: r, overflow: "hidden" }}>
      <Svg width={size} height={size} viewBox="0 0 64 64">
        <Defs>
          <LinearGradient id={gradId} x1="6" y1="4" x2="58" y2="60" gradientUnits="userSpaceOnUse">
            <Stop offset="0%" stopColor={colors.brand400} />
            <Stop offset="100%" stopColor={colors.brand700} />
          </LinearGradient>
        </Defs>
        <Rect width="64" height="64" rx="16" fill={`url(#${gradId})`} />
        <Path
          d="M32 13 C23 13 16 20 16 28.8 C16 39.5 32 52 32 52 C32 52 48 39.5 48 28.8 C48 20 41 13 32 13 Z"
          fill="#ffffff"
        />
        <Path
          d="M32 39 C25 34 39 24 32 19"
          stroke={colors.brand600}
          strokeWidth={5}
          fill="none"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <Path
          d="M32 39 C25 34 39 24 32 19"
          stroke={colors.accent500}
          strokeWidth={1.7}
          fill="none"
          strokeLinecap="round"
          strokeDasharray="0.5 3.6"
        />
      </Svg>
    </View>
  );
}

/**
 * STRYT horizontal street-lamp + amber-to-pink beam + bold wordmark lockup.
 * Matches src/components/BrandLockup.tsx.
 */
export function BrandLockup({
  size = 20,
  glow = 0.7,
  withTagline = false,
  color = "#ffffff",
  onPress,
}: {
  size?: number;
  glow?: number;
  withTagline?: boolean;
  color?: string;
  onPress?: () => void;
}) {
  const rawId = useId();
  const beamId = `beam-${rawId.replace(/[^a-zA-Z0-9]/g, "")}`;
  const vbW = 250;
  const vbTop = 30;
  const vbH = (withTagline ? 150 : 116) + vbTop;
  const height = (vbH * size) / 60;
  const width = (vbW / vbH) * height;
  const beamOpacity = Math.max(0.28, Math.min(0.95, glow));

  const svg = (
    <Svg width={width} height={height} viewBox={`0 ${-vbTop} ${vbW} ${vbH}`}>
      <Defs>
        <LinearGradient id={beamId} x1="0%" y1="0%" x2="0%" y2="100%">
          <Stop offset="0%" stopColor={colors.accent400} stopOpacity={beamOpacity} />
          <Stop offset="52%" stopColor={colors.accent500} stopOpacity={beamOpacity * 0.88} />
          <Stop offset="100%" stopColor={colors.pink500} stopOpacity={beamOpacity * 0.72} />
        </LinearGradient>
      </Defs>

      {/* Soft outer spill + crisp light cone behind "S" */}
      <Polygon
        points="48,8 84,8 118,110 20,110"
        fill={colors.accent400}
        opacity={beamOpacity * 0.22}
      />
      <Polygon points="50,8 82,8 110,110 30,110" fill={`url(#${beamId})`} />

      {/* STRYT wordmark */}
      <SvgText
        x="48"
        y="108"
        fill={color}
        fontSize="70"
        fontWeight="900"
        letterSpacing="-2"
      >
        STRYT
      </SvgText>

      {withTagline ? (
        <SvgText
          x="48"
          y="142"
          fill={color}
          fontSize="16.2"
          fontWeight="800"
          letterSpacing="1.1"
          opacity={0.94}
        >
          YOUR STREET. YOUR PEOPLE.
        </SvgText>
      ) : null}

      {/* Street lamp silhouette */}
      <G>
        <Polygon points="14,110 34,110 28,60 20,60" fill={colors.ink900} />
        <Path
          d="M24 60 L24 -8 C24 -26 66 -26 66 -12"
          fill="none"
          stroke={colors.ink900}
          strokeWidth={4.2}
          strokeLinecap="round"
        />
        <Circle
          cx="66"
          cy="11"
          r="17"
          fill={colors.accent400}
          opacity={beamOpacity * 0.36}
        />
        <Path d="M56 -6 L76 -6 L82 8 L50 8 Z" fill={colors.ink900} />
        <Path d="M59 -12 L73 -12 L76 -6 L56 -6 Z" fill={colors.ink900} />
        <Rect x="54" y="6.5" width="24" height="4.4" rx="2.2" fill="#fffbeb" />
      </G>
    </Svg>
  );

  if (onPress) {
    return (
      <TouchableOpacity activeOpacity={0.85} onPress={onPress}>
        {svg}
      </TouchableOpacity>
    );
  }
  return svg;
}

/**
 * Static dusk street silhouette with warm lit shop windows and glowing street lamps.
 * Matches src/components/StreetScene.tsx.
 */
export function StreetScene({
  height = 120,
  litCount,
  style,
}: {
  height?: number;
  litCount?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const { rects, windows } = useMemo(() => {
    const rOut: { x: number; w: number; h: number }[] = [];
    const wOut: { x: number; y: number; i: number }[] = [];
    const heights = [72, 52, 90, 60, 96, 46, 80, 56, 92, 64, 82, 50, 88, 58, 74, 66, 94, 54, 84, 62];
    let x = 0;
    heights.forEach((h, i) => {
      const w = 70 + ((i * 17) % 44);
      rOut.push({ x, w, h });
      const cols = Math.max(2, Math.round(w / 26));
      const rows = Math.max(2, Math.round(h / 30));
      for (let c = 0; c < cols; c++) {
        for (let r = 0; r < rows; r++) {
          if ((i * 7 + c * 3 + r * 5) % 4 !== 0) continue;
          wOut.push({
            x: x + 9 + c * ((w - 14) / cols),
            y: 120 - h + 13 + r * ((h - 18) / rows),
            i: wOut.length,
          });
        }
      }
      x += w + 5;
    });
    return { rects: rOut, windows: wOut };
  }, []);

  return (
    <View style={[styles.sceneWrap, { height }, style]} pointerEvents="none">
      <Svg width="100%" height={height} viewBox="0 0 1200 120" preserveAspectRatio="xMidYMax slice">
        <G fill="rgba(0,0,0,0.26)">
          {rects.map((b, i) => (
            <Rect key={i} x={b.x} y={120 - b.h} width={b.w} height={b.h} rx={2.5} />
          ))}
        </G>
        <G fill={colors.accent400}>
          {windows.map((w) => (
            <Rect key={w.i} x={w.x} y={w.y} width={4.5} height={6} rx={1} opacity={0.85} />
          ))}
        </G>
        {[130, 470, 780, 1080].map((lx, i) => {
          const lit = litCount === undefined || i < litCount;
          return (
            <G key={i} transform={`translate(${lx} 0)`}>
              <Circle
                cx={17}
                cy={47}
                r={19}
                fill={colors.accent400}
                opacity={lit ? 0.28 : 0}
              />
              <Path
                d="M0 120 L0 60 C0 50 10 46 19 51"
                fill="none"
                stroke="rgba(0,0,0,0.45)"
                strokeWidth={3}
                strokeLinecap="round"
              />
              <Path d="M12 47 L26 47 L21.5 56 L16.5 56 Z" fill="rgba(0,0,0,0.55)" />
              <Circle cx={19} cy={50} r={2.6} fill="#ffffff" opacity={lit ? 1 : 0.25} />
            </G>
          );
        })}
      </Svg>
    </View>
  );
}

/**
 * Living Street Light sky overlay for Home and console headers.
 */
export function AmbientSky({ glow = 0.65 }: { glow?: number }) {
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <View
        style={[
          StyleSheet.absoluteFill,
          { backgroundColor: colors.accent400, opacity: Math.max(0.03, glow * 0.08) },
        ]}
      />
      <StreetScene height={46} style={{ bottom: 0 }} />
    </View>
  );
}

export type IconBadgeVariant =
  | "amber"
  | "sunset"
  | "emerald"
  | "indigo"
  | "violet"
  | "rose"
  | "cyan";

const BADGE_GRADIENTS: Record<IconBadgeVariant, [string, string]> = {
  amber: ["#fbbf24", "#d97706"],
  sunset: ["#f43f5e", "#a855f7"],
  emerald: ["#34d399", "#059669"],
  indigo: ["#818cf8", "#3b82f6"],
  violet: ["#a78bfa", "#6d28d9"],
  rose: ["#fb7185", "#e11d48"],
  cyan: ["#22d3ee", "#0284c7"],
};

const BADGE_BOX = {
  sm: { box: 36, r: 11, icon: 18 },
  md: { box: 48, r: 15, icon: 24 },
  lg: { box: 56, r: 18, icon: 28 },
};

/**
 * Specular gradient icon badge matching src/components/ActionIconBadge.tsx.
 */
export function ActionIconBadge({
  icon: IconComponent,
  variant = "violet",
  size = "md",
}: {
  icon: React.ComponentType<any>;
  variant?: IconBadgeVariant;
  size?: "sm" | "md" | "lg";
}) {
  const dim = BADGE_BOX[size];
  return (
    <GradientBox
      colors={BADGE_GRADIENTS[variant]}
      style={[
        styles.iconBadge,
        { width: dim.box, height: dim.box, borderRadius: dim.r },
      ]}
    >
      <IconComponent size={dim.icon} color="#ffffff" weight="duotone" />
    </GradientBox>
  );
}

const styles = StyleSheet.create({
  gradWrap: {
    overflow: "hidden",
    position: "relative",
  },
  sceneWrap: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    overflow: "hidden",
  },
  iconBadge: {
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.42)",
  },
});

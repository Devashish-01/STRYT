import React, { type ReactNode } from "react";
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  type KeyboardTypeOptions,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useNavigation } from "@react-navigation/native";
import { ArrowLeft, WarningCircle, WifiSlash, Bell } from "phosphor-react-native";
import { colors, radii, shadows, spacing, typography } from "@/theme/tokens";
import { AmbientSky, GradientBox } from "@/components/brand/StrytBrand";
import { useApp } from "@/store";
import { useOnline } from "@/hooks/useOnline";

export function AppScreen({
  children,
  scroll = true,
  refreshing = false,
  onRefresh,
  style,
  contentStyle,
  edges = ["top"],
}: {
  children: ReactNode;
  scroll?: boolean;
  refreshing?: boolean;
  onRefresh?: () => void;
  style?: StyleProp<ViewStyle>;
  contentStyle?: StyleProp<ViewStyle>;
  edges?: ("top" | "bottom" | "left" | "right")[];
}) {
  return (
    <SafeAreaView style={[styles.safe, style]} edges={edges}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        {scroll ? (
          <ScrollView
            style={styles.flex}
            contentContainerStyle={[styles.scrollContent, contentStyle]}
            keyboardShouldPersistTaps="handled"
            refreshControl={
              onRefresh ? (
                <RefreshControl
                  refreshing={refreshing}
                  onRefresh={onRefresh}
                  tintColor={colors.brand500}
                  colors={[colors.brand500]}
                />
              ) : undefined
            }
          >
            {children}
          </ScrollView>
        ) : (
          <View style={[styles.flex, contentStyle]}>{children}</View>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

export function AppHeader({
  title,
  subtitle,
  showBack = true,
  onBack,
  right,
  variant = "light",
}: {
  title: string;
  subtitle?: string;
  showBack?: boolean;
  onBack?: () => void;
  right?: ReactNode;
  variant?: "light" | "brand" | "dark" | "delivery";
}) {
  const navigation = useNavigation<any>();
  const isDarkBg = variant !== "light";
  const fg = isDarkBg ? colors.white : colors.ink900;
  const subColor = isDarkBg ? "rgba(255,255,255,0.82)" : colors.ink500;

  const gradColors =
    variant === "brand"
      ? [colors.brand500, colors.brand700]
      : variant === "dark"
        ? [colors.consoleDelegateFrom, colors.ink900]
        : [colors.consoleTeamFrom, colors.consoleTeamTo];

  const inner = (
    <>
      {variant === "dark" ? <AmbientSky glow={0.75} /> : null}
      <View style={styles.headerLeft}>
        {showBack ? (
          <TouchableOpacity
            onPress={() => (onBack ? onBack() : navigation.canGoBack() && navigation.goBack())}
            style={[styles.iconBtn, isDarkBg && styles.iconBtnDark]}
            hitSlop={8}
          >
            <ArrowLeft size={20} color={fg} weight="bold" />
          </TouchableOpacity>
        ) : null}
        <View style={styles.headerTextWrap}>
          <Text style={[styles.headerTitle, { color: fg }]} numberOfLines={1}>
            {title}
          </Text>
          {subtitle ? (
            <Text style={[styles.headerSub, { color: subColor }]} numberOfLines={1}>
              {subtitle}
            </Text>
          ) : null}
        </View>
      </View>
      {right ? <View style={styles.headerRight}>{right}</View> : null}
    </>
  );

  if (isDarkBg) {
    return (
      <GradientBox colors={gradColors} style={[styles.header, { borderBottomWidth: 0 }]}>
        {inner}
      </GradientBox>
    );
  }

  return (
    <View
      style={[
        styles.header,
        { backgroundColor: colors.surface, borderBottomWidth: 1 },
      ]}
    >
      {inner}
    </View>
  );
}

export function Card({
  children,
  style,
  onPress,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  onPress?: () => void;
}) {
  if (onPress) {
    return (
      <TouchableOpacity activeOpacity={0.85} onPress={onPress} style={[styles.card, shadows.sm, style]}>
        {children}
      </TouchableOpacity>
    );
  }
  return <View style={[styles.card, shadows.sm, style]}>{children}</View>;
}

export function Button({
  label,
  title,
  onPress,
  variant = "primary",
  loading = false,
  disabled = false,
  size = "md",
  icon,
  style,
}: {
  label?: string;
  title?: string;
  onPress: () => void;
  variant?: "primary" | "secondary" | "ghost" | "danger" | "delivery";
  loading?: boolean;
  disabled?: boolean;
  size?: "sm" | "md";
  icon?: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const displayLabel = label ?? title ?? "";
  const bg =
    variant === "primary"
      ? colors.brand500
      : variant === "delivery"
        ? colors.delivery600
        : variant === "danger"
          ? colors.red600
          : variant === "secondary"
            ? colors.brand50
            : "transparent";
  const textColor =
    variant === "primary" || variant === "delivery" || variant === "danger"
      ? colors.white
      : variant === "secondary"
        ? colors.brand700
        : colors.ink700;
  const borderColor =
    variant === "secondary" ? colors.brand200 : variant === "ghost" ? colors.line : "transparent";

  return (
    <TouchableOpacity
      activeOpacity={0.85}
      disabled={disabled || loading}
      onPress={onPress}
      style={[
        styles.button,
        size === "sm" && styles.buttonSm,
        { backgroundColor: bg, borderColor, borderWidth: borderColor === "transparent" ? 0 : 1 },
        (disabled || loading) && styles.buttonDisabled,
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={textColor} />
      ) : (
        <View style={styles.buttonInner}>
          {icon}
          <Text style={[styles.buttonText, size === "sm" && styles.buttonTextSm, { color: textColor }]}>
            {displayLabel}
          </Text>
        </View>
      )}
    </TouchableOpacity>
  );
}

export function InputField({
  label,
  value,
  onChangeText,
  placeholder,
  multiline = false,
  numberOfLines,
  keyboardType,
  secureTextEntry,
  error,
  editable = true,
  maxLength,
  autoCapitalize = "sentences",
  style,
}: {
  label?: string;
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
  multiline?: boolean;
  numberOfLines?: number;
  keyboardType?: KeyboardTypeOptions;
  secureTextEntry?: boolean;
  error?: string | null;
  editable?: boolean;
  maxLength?: number;
  autoCapitalize?: "none" | "sentences" | "words" | "characters";
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={[styles.fieldWrap, style]}>
      {label ? <Text style={styles.fieldLabel}>{label}</Text> : null}
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.ink400}
        multiline={multiline}
        numberOfLines={numberOfLines}
        keyboardType={keyboardType}
        secureTextEntry={secureTextEntry}
        editable={editable}
        maxLength={maxLength}
        autoCapitalize={autoCapitalize}
        textAlignVertical={multiline ? "top" : "center"}
        style={[
          styles.input,
          multiline && styles.inputMultiline,
          !editable && styles.inputDisabled,
          Boolean(error) && styles.inputError,
        ]}
      />
      {error ? <Text style={styles.errorText}>{error}</Text> : null}
    </View>
  );
}

export function BadgePill({
  label,
  tone = "brand",
}: {
  label: string;
  tone?:
    | "brand"
    | "green"
    | "red"
    | "amber"
    | "blue"
    | "pink"
    | "delivery"
    | "neutral"
    | "success"
    | "warning"
    | "danger"
    | "info";
}) {
  const mappedTone =
    tone === "success"
      ? "green"
      : tone === "warning"
        ? "amber"
        : tone === "danger"
          ? "red"
          : tone === "info"
            ? "blue"
            : tone;
  const palette: Record<"brand" | "green" | "red" | "amber" | "blue" | "pink" | "delivery" | "neutral", { bg: string; fg: string }> = {
    brand: { bg: colors.brand50, fg: colors.brand700 },
    green: { bg: colors.green50, fg: colors.green700 },
    red: { bg: colors.red50, fg: colors.red700 },
    amber: { bg: colors.amber50, fg: colors.amber700 },
    blue: { bg: colors.blue50, fg: colors.blue700 },
    pink: { bg: colors.pink50, fg: colors.pink700 },
    delivery: { bg: colors.delivery50, fg: colors.delivery700 },
    neutral: { bg: colors.ink100, fg: colors.ink700 },
  };
  const { bg, fg } = palette[mappedTone];
  return (
    <View style={[styles.badgePill, { backgroundColor: bg }]}>
      <Text style={[styles.badgePillText, { color: fg }]} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

export function Avatar({
  uri,
  name,
  size = 44,
}: {
  uri?: string | null;
  name?: string | null;
  size?: number;
}) {
  const initials = (name ?? "S")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("") || "S";

  if (uri && (uri.startsWith("http://") || uri.startsWith("https://") || uri.startsWith("file://"))) {
    return (
      <Image
        source={{ uri }}
        style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: colors.ink100 }}
      />
    );
  }
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: colors.brand100,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <Text style={{ fontSize: Math.max(12, Math.round(size * 0.36)), fontWeight: "700", color: colors.brand700 }}>
        {initials}
      </Text>
    </View>
  );
}

export function ChipRow<T extends string>({
  items,
  selected,
  onSelect,
  options,
  value,
  onChange,
  style,
}: {
  items?: { key: T; label: string }[];
  selected?: T;
  onSelect?: (key: T) => void;
  options?: { value: T; label: string }[];
  value?: T;
  onChange?: (key: T) => void;
  style?: StyleProp<ViewStyle>;
}) {
  const list = items ?? (options ?? []).map((o) => ({ key: o.value, label: o.label }));
  const current = selected ?? value;
  const pick = onSelect ?? onChange;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={[styles.chipRow, style]}>
      {list.map((item) => {
        const active = item.key === current;
        return (
          <TouchableOpacity
            key={item.key}
            onPress={() => pick?.(item.key)}
            style={[styles.chip, active && styles.chipActive]}
          >
            <Text style={[styles.chipText, active && styles.chipTextActive]}>{item.label}</Text>
          </TouchableOpacity>
        );
      })}
    </ScrollView>
  );
}

export function SectionHeader({
  title,
  actionLabel,
  onAction,
  style,
}: {
  title: string;
  actionLabel?: string;
  onAction?: () => void;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={[styles.sectionHeader, style]}>
      <Text style={typography.h2}>{title}</Text>
      {actionLabel && onAction ? (
        <TouchableOpacity onPress={onAction} hitSlop={8}>
          <Text style={styles.sectionAction}>{actionLabel}</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

export function LoadingView({ label = "Loading…" }: { label?: string }) {
  return (
    <View style={styles.centerState}>
      <ActivityIndicator size="large" color={colors.brand500} />
      <Text style={styles.stateText}>{label}</Text>
    </View>
  );
}

export function ErrorView({
  message = "Couldn't load this right now.",
  onRetry,
}: {
  message?: string;
  onRetry?: () => void;
}) {
  return (
    <View style={styles.centerState}>
      <WarningCircle size={36} color={colors.red600} weight="duotone" />
      <Text style={styles.errorTitle}>{message}</Text>
      {onRetry ? <Button label="Try again" onPress={onRetry} variant="secondary" size="sm" /> : null}
    </View>
  );
}

export function EmptyState({
  title,
  subtitle,
  message,
  icon,
  actionLabel,
  onAction,
  action,
}: {
  title: string;
  subtitle?: string;
  message?: string;
  icon?: ReactNode;
  actionLabel?: string;
  onAction?: () => void;
  action?: ReactNode;
}) {
  const text = subtitle ?? message;
  return (
    <View style={styles.emptyCard}>
      {icon ? <View style={{ marginBottom: 4 }}>{icon}</View> : null}
      <Text style={typography.h3}>{title}</Text>
      {text ? <Text style={styles.emptySub}>{text}</Text> : null}
      {action ? <View style={{ marginTop: 6 }}>{action}</View> : null}
      {!action && actionLabel && onAction ? (
        <Button label={actionLabel} onPress={onAction} variant="secondary" size="sm" />
      ) : null}
    </View>
  );
}

export function ToastBanner() {
  const { toast } = useApp();
  if (!toast) return null;
  return (
    <View pointerEvents="none" style={styles.toastWrap}>
      <View style={styles.toastBox}>
        <Text style={styles.toastText}>{toast}</Text>
      </View>
    </View>
  );
}

export function OfflineBanner() {
  const online = useOnline();
  if (online) return null;
  return (
    <View style={styles.offlineBanner}>
      <WifiSlash size={15} color={colors.white} weight="bold" />
      <Text style={styles.offlineText}>You're offline — queued updates will sync automatically</Text>
    </View>
  );
}

export function LiveNotificationBanner({
  onOpen,
}: {
  onOpen: (deepLink: string, scope?: string, entityId?: string) => void;
}) {
  const { liveNotification, dismissLiveNotification } = useApp();
  if (!liveNotification) return null;
  return (
    <TouchableOpacity
      activeOpacity={0.92}
      onPress={() => {
        const link = liveNotification.deepLink;
        const scope = liveNotification.scope;
        const entityId = liveNotification.entityId;
        dismissLiveNotification();
        onOpen(link, scope, entityId);
      }}
      style={[styles.liveAlertBanner, shadows.md]}
    >
      <View style={styles.liveAlertIcon}>
        <Bell size={18} color={colors.brand600} weight="fill" />
      </View>
      <View style={styles.flex}>
        <Text style={styles.liveAlertTitle} numberOfLines={1}>
          {liveNotification.title}
        </Text>
        {liveNotification.body ? (
          <Text style={styles.liveAlertBody} numberOfLines={2}>
            {liveNotification.body}
          </Text>
        ) : null}
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  flex: { flex: 1 },
  scrollContent: { padding: spacing.md, gap: spacing.md, paddingBottom: 32 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderBottomColor: colors.line,
    gap: spacing.sm,
  },
  headerLeft: { flexDirection: "row", alignItems: "center", gap: spacing.sm, flex: 1 },
  headerTextWrap: { flex: 1 },
  headerTitle: { fontSize: 17, fontWeight: "700" },
  headerSub: { fontSize: 12, marginTop: 1 },
  headerRight: { flexDirection: "row", alignItems: "center", gap: spacing.xs },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: colors.ink100,
    alignItems: "center",
    justifyContent: "center",
  },
  iconBtnDark: { backgroundColor: "rgba(255,255,255,0.16)" },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 18,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.line,
    gap: spacing.xs,
  },
  button: {
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: spacing.md,
    alignItems: "center",
    justifyContent: "center",
    minHeight: 48,
  },
  buttonSm: { paddingVertical: 8, paddingHorizontal: spacing.sm, minHeight: 36, borderRadius: 11 },
  buttonDisabled: { opacity: 0.55 },
  buttonInner: { flexDirection: "row", alignItems: "center", gap: spacing.xs },
  buttonText: { fontSize: 15, fontWeight: "700" },
  buttonTextSm: { fontSize: 13 },
  fieldWrap: { gap: 6 },
  fieldLabel: { fontSize: 13, fontWeight: "600", color: colors.ink800 },
  input: {
    backgroundColor: colors.ink50,
    borderWidth: 1.5,
    borderColor: colors.ink200,
    borderRadius: 14,
    paddingHorizontal: spacing.sm,
    paddingVertical: 12,
    fontSize: 15,
    color: colors.ink900,
  },
  inputMultiline: { minHeight: 90, paddingTop: 10 },
  inputDisabled: { backgroundColor: colors.ink100, color: colors.ink500 },
  inputError: { borderColor: colors.red500 },
  errorText: { fontSize: 12, color: colors.red600 },
  badgePill: {
    alignSelf: "flex-start",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radii.pill,
  },
  badgePillText: { fontSize: 11, fontWeight: "700" },
  chipRow: { gap: spacing.xs, paddingVertical: 2 },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radii.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
  },
  chipActive: { backgroundColor: colors.brand500, borderColor: colors.brand500 },
  chipText: { fontSize: 13, fontWeight: "600", color: colors.ink700 },
  chipTextActive: { color: colors.white },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  sectionAction: { fontSize: 13, fontWeight: "700", color: colors.brand600 },
  centerState: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: spacing.xl,
    gap: spacing.sm,
  },
  stateText: { ...typography.small },
  errorTitle: { ...typography.body, textAlign: "center", color: colors.ink800 },
  emptyCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.line,
    padding: spacing.lg,
    alignItems: "center",
    gap: spacing.xs,
  },
  emptySub: { ...typography.small, textAlign: "center" },
  toastWrap: {
    position: "absolute",
    bottom: 84,
    left: spacing.md,
    right: spacing.md,
    alignItems: "center",
    zIndex: 999,
  },
  toastBox: {
    backgroundColor: colors.ink900,
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
    borderRadius: radii.pill,
  },
  toastText: { color: colors.white, fontSize: 13, fontWeight: "600" },
  offlineBanner: {
    backgroundColor: colors.ink800,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.xs,
  },
  offlineText: { color: colors.white, fontSize: 12, fontWeight: "600" },
  liveAlertBanner: {
    position: "absolute",
    top: 48,
    left: spacing.md,
    right: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.brand200,
    padding: spacing.sm,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    zIndex: 1000,
  },
  liveAlertIcon: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: colors.brand50,
    alignItems: "center",
    justifyContent: "center",
  },
  liveAlertTitle: { fontSize: 13, fontWeight: "700", color: colors.ink900 },
  liveAlertBody: { fontSize: 12, color: colors.ink600, marginTop: 1 },
});

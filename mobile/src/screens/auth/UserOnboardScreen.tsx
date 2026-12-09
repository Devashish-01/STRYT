import React, { useMemo, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import * as ImagePicker from "expo-image-picker";
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  Check,
  CheckSquare,
  Crosshair,
  Square,
} from "phosphor-react-native";
import { EVENTS, track } from "@/core/lib/analytics";
import { suggestAliases } from "@/core/lib/aliasSuggest";
import { errorCode, errorMessage } from "@/core/lib/errorMessage";
import { LANGUAGES_ENABLED } from "@/core/lib/features";
import { reverseGeocode } from "@/core/lib/geocode";
import { LANG_LABELS, useI18n, type Lang } from "@/core/lib/i18n";
import { filterMarketplaceCategories } from "@/core/lib/marketplaceScope";
import { normalizeAlias } from "@/core/lib/publicName";
import { nativeGeolocation } from "@/core/native/nativeGeolocation";
import { uploadService } from "@/core/services/core/uploadService";
import { onboardingService } from "@/core/services/core/onboardingService";
import { catalogService } from "@/core/services/marketplace/catalogService";
import { useQuery } from "@/hooks/useApi";
import { GradientBox, StreetScene } from "@/components/brand/StrytBrand";
import { Avatar } from "@/components/ui/AppPrimitives";
import { LocationPickerSheet } from "@/components/ui/LocationPickerSheet";
import { useFormDraft } from "@/hooks/useFormDraft";
import { useApp } from "@/store";
import { colors, shadows, spacing } from "@/theme/tokens";

export function UserOnboardScreen() {
  const { user, refreshUser, setArea, signOut, showToast } = useApp();
  const { lang, setLang } = useI18n();
  const [beat, setBeat] = useState(() => Math.min(Math.max(user.onboardingStep ?? 0, 0), 3));
  const [busy, setBusy] = useState(false);

  const [name, setName] = useState(user.name === "New user" ? "" : user.name);
  const [avatar, setAvatar] = useState(user.avatar || "");
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [ageConfirmed, setAgeConfirmed] = useState(Boolean(user.ageConfirmedAt));
  const [alias, setAlias] = useState(user.alias ?? "");
  const [areaName, setAreaName] = useState(user.area || "");
  const [lat, setLat] = useState(user.lat || 0);
  const [lng, setLng] = useState(user.lng || 0);
  const [detecting, setDetecting] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [selectedInterests, setSelectedInterests] = useState<string[]>(user.interestCategoryIds ?? []);

  const onboardDraft = useFormDraft({
    key: user.id ? `stryt_onboard:${user.id}` : null,
    snapshot: { name, alias, areaName, lat, lng, selectedInterests },
    onRestore: (saved) => {
      if (saved.name && !name) setName(saved.name);
      if (saved.alias && !alias) setAlias(saved.alias);
      if (saved.areaName && !areaName) setAreaName(saved.areaName);
      if (saved.lat && !lat) setLat(saved.lat);
      if (saved.lng && !lng) setLng(saved.lng);
      if (saved.selectedInterests?.length && selectedInterests.length === 0) {
        setSelectedInterests(saved.selectedInterests);
      }
    },
    isEmpty: (s) => !s.name && !s.alias && !s.areaName && s.selectedInterests.length === 0,
  });

  const { data: categoriesData } = useQuery(() => catalogService.getCategories(), [], "onboard:categories");
  const topCategories = useMemo(() => {
    const filtered = filterMarketplaceCategories(categoriesData ?? []);
    return filtered.filter((c) => !c.parentId).slice(0, 16);
  }, [categoriesData]);

  const aliasSuggestions = useMemo(() => {
    const list = suggestAliases(name || "neighbour", user.email);
    return list.length > 0 ? list : ["neighbour", "street_local"];
  }, [name, user.email]);

  const saveStep = async (fn: () => Promise<void>, nextBeat: number) => {
    if (busy) return;
    setBusy(true);
    try {
      await fn();
      setBeat(nextBeat);
    } catch (e) {
      showToast(errorCode(e) === "23505" ? "That @handle is already taken" : errorMessage(e, "Couldn't save progress"));
    } finally {
      setBusy(false);
    }
  };

  const pickAvatar = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      showToast("Photo library permission needed");
      return;
    }
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.75,
    });
    if (res.canceled || !res.assets[0]) return;
    const asset = res.assets[0];
    setUploadingPhoto(true);
    try {
      const url = await uploadService.upload(
        { uri: asset.uri, type: asset.mimeType || "image/jpeg", name: asset.fileName || "avatar.jpg" },
        "avatar",
      );
      setAvatar(url);
    } catch (e) {
      showToast(errorMessage(e, "Could not upload photo"));
    } finally {
      setUploadingPhoto(false);
    }
  };

  const detectLocation = () => {
    setDetecting(true);
    void nativeGeolocation.getCurrentPosition(
      async (pos) => {
        try {
          const resolved =
            (await reverseGeocode(pos.coords.latitude, pos.coords.longitude).catch(() => null)) ||
            "Your neighborhood";
          setLat(pos.coords.latitude);
          setLng(pos.coords.longitude);
          setAreaName(resolved);
          showToast(`Detected ${resolved}`);
        } finally {
          setDetecting(false);
        }
      },
      () => {
        setDetecting(false);
        showToast("Location access denied — enter your neighborhood below");
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  };

  const finish = async (interests: string[]) => {
    if (busy) return;
    setBusy(true);
    try {
      await onboardingService.save("finish", { interests });
      track(EVENTS.SIGNUP_COMPLETED, {
        interest_count: interests.length,
        has_location: Boolean(lat && lng),
      });
      onboardDraft.clear();
      await refreshUser({ throwOnError: true });
    } catch (e) {
      showToast(errorMessage(e, "Couldn't complete setup"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={styles.root}>
      {/* Dusk Purple Progress Skyline Band matching web StreetScene litCount progress */}
      <GradientBox
        colors={[colors.brand500, colors.brand700, colors.ink900]}
        direction="steep"
        style={styles.topBand}
      >
        <StreetScene height={88} litCount={beat + 1} />
        <SafeAreaView edges={["top"]} style={styles.topSafe}>
          <View style={styles.topBar}>
            {beat > 0 ? (
              <TouchableOpacity
                onPress={() => setBeat((b) => Math.max(0, b - 1))}
                style={styles.backBtn}
              >
                <ArrowLeft size={20} color="#ffffff" weight="bold" />
              </TouchableOpacity>
            ) : (
              <View style={{ width: 40 }} />
            )}

            <View style={styles.progressRow}>
              {[0, 1, 2, 3].map((i) => (
                <View key={i} style={[styles.progressBar, i <= beat && styles.progressBarOn]} />
              ))}
            </View>

            <TouchableOpacity onPress={() => void signOut()} hitSlop={8}>
              <Text style={styles.signOutText}>Sign out</Text>
            </TouchableOpacity>
          </View>
          <Text style={styles.stepLabel}>
            STEP {beat + 1} OF 4 · {["IDENTITY", "@HANDLE", "NEIGHBOURHOOD", "INTERESTS"][beat]}
          </Text>
        </SafeAreaView>
      </GradientBox>

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          style={styles.stage}
          contentContainerStyle={styles.stageBody}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {beat === 0 ? (
            <View style={styles.beat}>
              <Text style={styles.title}>Who are you on your street?</Text>
              <Text style={styles.sub}>
                Your real name helps shops & pros verify bookings. You can also add a photo.
              </Text>

              <TouchableOpacity onPress={pickAvatar} style={styles.photoRow} activeOpacity={0.85}>
                <View style={styles.avatarPick}>
                  <Avatar uri={avatar} name={name || "User"} size={64} />
                  <View style={styles.avatarBadge}>
                    {uploadingPhoto ? (
                      <ActivityIndicator size="small" color="#ffffff" />
                    ) : (
                      <Camera size={14} color="#ffffff" weight="bold" />
                    )}
                  </View>
                </View>
                <View style={styles.flex}>
                  <Text style={styles.photoStrong}>Add a profile photo</Text>
                  <Text style={styles.photoSub}>Optional — tap to upload from gallery</Text>
                </View>
              </TouchableOpacity>

              <View style={styles.field}>
                <Text style={styles.label}>Full name</Text>
                <TextInput
                  value={name}
                  onChangeText={setName}
                  placeholder="Your name"
                  placeholderTextColor={colors.ink400}
                  maxLength={40}
                  style={styles.input}
                />
              </View>

              <TouchableOpacity
                activeOpacity={0.85}
                onPress={() => setAgeConfirmed((v) => !v)}
                style={[styles.consentRow, ageConfirmed && styles.consentRowOn]}
              >
                {ageConfirmed ? (
                  <CheckSquare size={22} color={colors.brand600} weight="fill" />
                ) : (
                  <Square size={22} color={colors.ink400} />
                )}
                <Text style={styles.consentText}>I confirm I am at least 18 years old.</Text>
              </TouchableOpacity>

              {LANGUAGES_ENABLED ? (
                <View style={styles.langRow}>
                  {(Object.keys(LANG_LABELS) as Lang[]).map((code) => (
                    <TouchableOpacity
                      key={code}
                      onPress={() => setLang(code)}
                      style={[styles.langPill, lang === code && styles.langPillActive]}
                    >
                      <Text style={[styles.langPillText, lang === code && styles.langPillTextActive]}>
                        {LANG_LABELS[code]}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              ) : null}

              <GradientCta
                label="Continue"
                busy={busy || uploadingPhoto}
                disabled={!name.trim() || !ageConfirmed}
                onPress={() => {
                  if (!name.trim()) return showToast("Enter your name");
                  if (!ageConfirmed) return showToast("Please confirm you are 18+");
                  void saveStep(async () => {
                    await onboardingService.save("identity", {
                      name: name.trim(),
                      avatar: avatar || user.avatar || "",
                      phone: user.phone || "",
                      ageConfirmed: true,
                    });
                  }, 1);
                }}
              />
            </View>
          ) : null}

          {beat === 1 ? (
            <View style={styles.beat}>
              <Text style={styles.title}>Pick your @handle</Text>
              <Text style={styles.sub}>
                Neighbours see your @handle instead of your phone number across community & reviews.
              </Text>

              <View style={styles.field}>
                <Text style={styles.label}>Public handle</Text>
                <View style={styles.handleInputWrap}>
                  <Text style={styles.atSign}>@</Text>
                  <TextInput
                    value={alias}
                    onChangeText={setAlias}
                    placeholder="e.g. aarav_pune"
                    placeholderTextColor={colors.ink400}
                    autoCapitalize="none"
                    style={styles.handleInput}
                  />
                </View>
              </View>

              <View style={styles.suggestRow}>
                {aliasSuggestions.map((s) => (
                  <TouchableOpacity
                    key={s}
                    onPress={() => setAlias(s)}
                    style={styles.suggestChip}
                  >
                    <Text style={styles.suggestText}>@{s}</Text>
                  </TouchableOpacity>
                ))}
              </View>

              <GradientCta
                label="Save handle"
                busy={busy}
                disabled={normalizeAlias(alias).length < 3}
                onPress={() => {
                  const normalized = normalizeAlias(alias);
                  if (!normalized || normalized.length < 3) {
                    return showToast("Choose a handle with at least 3 characters");
                  }
                  void saveStep(async () => {
                    await onboardingService.save("handle", { alias: normalized });
                    setAlias(normalized);
                  }, 2);
                }}
              />
            </View>
          ) : null}

          {beat === 2 ? (
            <View style={styles.beat}>
              <Text style={styles.title}>Set your neighborhood</Text>
              <Text style={styles.sub}>
                Used to surface nearby shops, walk-in queues, and street requests.
              </Text>

              <TouchableOpacity
                activeOpacity={0.85}
                onPress={detectLocation}
                disabled={detecting}
                style={styles.gpsBtn}
              >
                {detecting ? (
                  <ActivityIndicator size="small" color={colors.brand700} />
                ) : (
                  <Crosshair size={19} color={colors.brand700} weight="bold" />
                )}
                <Text style={styles.gpsBtnText}>
                  {detecting ? "Detecting location…" : "Use my current GPS location"}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                activeOpacity={0.85}
                onPress={() => setPickerOpen(true)}
                style={[styles.gpsBtn, { backgroundColor: colors.surface, borderColor: colors.line }]}
              >
                <Text style={[styles.gpsBtnText, { color: colors.ink800 }]}>
                  Pin location on map
                </Text>
              </TouchableOpacity>

              {areaName.trim() ? (
                <View style={styles.foundCard}>
                  <View style={styles.foundTick}>
                    <Check size={18} color="#ffffff" weight="bold" />
                  </View>
                  <View style={styles.flex}>
                    <Text style={styles.foundArea}>{areaName}</Text>
                    <Text style={styles.foundSub}>Selected neighborhood</Text>
                  </View>
                </View>
              ) : null}

              <View style={styles.field}>
                <Text style={styles.label}>Or type neighborhood / area</Text>
                <TextInput
                  value={areaName}
                  onChangeText={setAreaName}
                  placeholder="e.g. Koregaon Park"
                  placeholderTextColor={colors.ink400}
                  style={styles.input}
                />
              </View>

              <GradientCta
                label="Save location"
                busy={busy}
                disabled={!areaName.trim()}
                onPress={() => {
                  if (!areaName.trim()) return showToast("Enter or detect your area");
                  const resolvedLat = lat || 18.5362;
                  const resolvedLng = lng || 73.894;
                  void saveStep(async () => {
                    await onboardingService.save("location", {
                      lat: resolvedLat,
                      lng: resolvedLng,
                      area: areaName.trim(),
                    });
                    setArea(areaName.trim());
                  }, 3);
                }}
              />

              <TouchableOpacity
                onPress={() =>
                  void saveStep(async () => {
                    await onboardingService.save("location", { skip: true });
                  }, 3)
                }
                style={styles.skipBtn}
              >
                <Text style={styles.skipText}>Skip for now</Text>
              </TouchableOpacity>
            </View>
          ) : null}

          {beat === 3 ? (
            <View style={styles.beat}>
              <Text style={styles.title}>What interests you?</Text>
              <Text style={styles.sub}>Pick a few categories so your Home feed starts smart.</Text>

              <View style={styles.chipWrap}>
                {topCategories.map((cat) => {
                  const on = selectedInterests.includes(cat.id);
                  return (
                    <TouchableOpacity
                      key={cat.id}
                      onPress={() =>
                        setSelectedInterests((prev) =>
                          on ? prev.filter((id) => id !== cat.id) : [...prev, cat.id],
                        )
                      }
                      style={[styles.interestPill, on && styles.interestPillOn]}
                    >
                      <Text style={styles.interestIcon}>{cat.icon || "🏷️"}</Text>
                      <Text style={[styles.interestLabel, on && styles.interestLabelOn]}>
                        {cat.name}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <GradientCta
                label={selectedInterests.length > 0 ? `Finish (${selectedInterests.length} picked)` : "Finish setup"}
                busy={busy}
                onPress={() => void finish(selectedInterests)}
              />
              <TouchableOpacity onPress={() => void finish([])} style={styles.skipBtn}>
                <Text style={styles.skipText}>Skip interests</Text>
              </TouchableOpacity>
            </View>
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>

      <LocationPickerSheet
        visible={pickerOpen}
        initialLat={lat || undefined}
        initialLng={lng || undefined}
        initialArea={areaName}
        onConfirm={(picked) => {
          setLat(picked.lat);
          setLng(picked.lng);
          setAreaName(picked.area);
        }}
        onClose={() => setPickerOpen(false)}
      />
    </View>
  );
}

function GradientCta({
  label,
  busy,
  disabled,
  onPress,
}: {
  label: string;
  busy?: boolean;
  disabled?: boolean;
  onPress: () => void;
}) {
  return (
    <TouchableOpacity
      activeOpacity={0.9}
      disabled={disabled || busy}
      onPress={onPress}
      style={[styles.ctaWrap, shadows.brand, (disabled || busy) && { opacity: 0.55 }]}
    >
      <GradientBox
        colors={[colors.brand500, colors.brand700]}
        direction="horizontal"
        style={styles.ctaGrad}
      >
        {busy ? (
          <ActivityIndicator size="small" color="#ffffff" />
        ) : (
          <>
            <Text style={styles.ctaText}>{label}</Text>
            <ArrowRight size={18} color="#ffffff" weight="bold" />
          </>
        )}
      </GradientBox>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.surface },
  flex: { flex: 1 },
  topBand: { paddingBottom: spacing.md, overflow: "hidden" },
  topSafe: { paddingHorizontal: spacing.md, paddingTop: 8, gap: 10, zIndex: 2 },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "rgba(255,255,255,0.16)",
    alignItems: "center",
    justifyContent: "center",
  },
  progressRow: { flex: 1, flexDirection: "row", gap: 6 },
  progressBar: {
    flex: 1,
    height: 5,
    borderRadius: 3,
    backgroundColor: "rgba(255,255,255,0.28)",
  },
  progressBarOn: { backgroundColor: colors.accent400 },
  signOutText: { color: "rgba(255,255,255,0.92)", fontSize: 13, fontWeight: "700" },
  stepLabel: {
    color: "rgba(255,255,255,0.85)",
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 1.1,
    textAlign: "center",
  },
  stage: {
    flex: 1,
    backgroundColor: colors.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    marginTop: -12,
  },
  stageBody: {
    padding: 22,
    paddingBottom: spacing.xxxl,
  },
  beat: { gap: 16 },
  title: {
    fontSize: 25,
    lineHeight: 30,
    fontWeight: "800",
    letterSpacing: -0.5,
    color: colors.ink900,
  },
  sub: { fontSize: 14.5, lineHeight: 21, color: colors.ink600 },
  photoRow: { flexDirection: "row", alignItems: "center", gap: 14 },
  avatarPick: { position: "relative" },
  avatarBadge: {
    position: "absolute",
    right: -2,
    bottom: -2,
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: colors.brand600,
    borderWidth: 2,
    borderColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  photoStrong: { fontSize: 15, fontWeight: "700", color: colors.ink900 },
  photoSub: { fontSize: 12.5, color: colors.ink500, marginTop: 2 },
  field: { gap: 6 },
  label: { fontSize: 13, fontWeight: "700", color: colors.ink800 },
  input: {
    height: 52,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: colors.ink200,
    backgroundColor: colors.ink50,
    paddingHorizontal: 14,
    fontSize: 16,
    color: colors.ink900,
  },
  handleInputWrap: {
    flexDirection: "row",
    alignItems: "center",
    height: 54,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: colors.ink200,
    backgroundColor: colors.ink50,
    paddingHorizontal: 14,
    gap: 6,
  },
  atSign: { fontSize: 18, fontWeight: "800", color: colors.brand600 },
  handleInput: { flex: 1, fontSize: 16, fontWeight: "700", color: colors.ink900 },
  suggestRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  suggestChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: colors.brand50,
    borderWidth: 1,
    borderColor: colors.brand150,
  },
  suggestText: { fontSize: 13, fontWeight: "700", color: colors.brand700 },
  consentRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 14,
    borderRadius: 14,
    backgroundColor: colors.ink50,
    borderWidth: 1.5,
    borderColor: colors.ink200,
  },
  consentRowOn: {
    backgroundColor: colors.brand50,
    borderColor: colors.brand500,
  },
  consentText: { flex: 1, fontSize: 14, fontWeight: "600", color: colors.ink800 },
  langRow: { flexDirection: "row", gap: 8 },
  langPill: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: "center",
    backgroundColor: colors.surface,
  },
  langPillActive: {
    backgroundColor: colors.brand50,
    borderColor: colors.brand500,
  },
  langPillText: { fontSize: 13, fontWeight: "600", color: colors.ink600 },
  langPillTextActive: { color: colors.brand700, fontWeight: "800" },
  gpsBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    height: 50,
    borderRadius: 14,
    backgroundColor: colors.brand50,
    borderWidth: 1,
    borderColor: colors.brand200,
  },
  gpsBtnText: { fontSize: 14.5, fontWeight: "700", color: colors.brand700 },
  foundCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    padding: 16,
    borderRadius: 18,
    backgroundColor: colors.brand50,
    borderWidth: 1,
    borderColor: colors.brand100,
  },
  foundTick: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.green500,
    alignItems: "center",
    justifyContent: "center",
  },
  foundArea: { fontSize: 16, fontWeight: "700", color: colors.ink900 },
  foundSub: { fontSize: 12.5, color: colors.ink600, marginTop: 2 },
  chipWrap: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  interestPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 999,
    borderWidth: 1.5,
    borderColor: colors.line,
    backgroundColor: colors.surface,
  },
  interestPillOn: {
    backgroundColor: colors.brand50,
    borderColor: colors.brand500,
  },
  interestIcon: { fontSize: 17 },
  interestLabel: { fontSize: 14, fontWeight: "600", color: colors.ink800 },
  interestLabelOn: { color: colors.brand800, fontWeight: "700" },
  ctaWrap: { borderRadius: 16, overflow: "hidden" },
  ctaGrad: {
    height: 52,
    borderRadius: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  ctaText: { color: "#ffffff", fontSize: 16, fontWeight: "800" },
  skipBtn: { height: 42, alignItems: "center", justifyContent: "center" },
  skipText: { fontSize: 14, fontWeight: "700", color: colors.ink500 },
});

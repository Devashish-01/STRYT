import React, { useCallback, useState } from "react";
import { Image, StyleSheet, Switch, Text, TouchableOpacity, View } from "react-native";
import * as ImagePicker from "expo-image-picker";
import { useFocusEffect } from "@react-navigation/native";
import {
  Buildings,
  CaretRight,
  Crosshair,
  Key,
  PlusCircle,
  Truck,
  Wrench,
} from "phosphor-react-native";
import { ActionIconBadge } from "@/components/brand/StrytBrand";
import {
  AppHeader,
  AppScreen,
  Avatar,
  BadgePill,
  Button,
  Card,
  ChipRow,
  ErrorView,
  InputField,
  LoadingView,
  SectionHeader,
} from "@/components/ui/AppPrimitives";
import { MapLibreView } from "@/components/ui/MapLibreView";
import { PACKAGE_KEYS, BUSINESS_PACKAGES } from "@/core/lib/businessPackages";
import { nativeGeolocation } from "@/core/native/nativeGeolocation";
import { uploadService } from "@/core/services/core/uploadService";
import { businessAccessService } from "@/core/services/marketplace/businessAccessService";
import { businessService } from "@/core/services/marketplace/businessService";
import { catalogService } from "@/core/services/marketplace/catalogService";
import { providerService } from "@/core/services/marketplace/providerService";
import type { Business, Category, Provider } from "@/core/types";
import { useApi } from "@/hooks/useApi";
import { useApp } from "@/store";
import { colors, radii, spacing, typography } from "@/theme/tokens";

/* ──────────────────────────────────────────────────────────────────────────
 * 1. ManageHubScreen
 * ────────────────────────────────────────────────────────────────────────── */

export function ManageHubScreen({ navigation }: { navigation: any }) {
  const { isAuthed, attemptSwitchContext } = useApp();

  const { data, loading, error, reload } = useApi(async () => {
    if (!isAuthed) return { businesses: [] as Business[], delegated: [], providers: [] as Provider[] };
    const [businesses, sessions, providers] = await Promise.all([
      businessService.mine(),
      businessAccessService.mySessions(),
      providerService.mine(),
    ]);
    return {
      businesses,
      delegated: sessions.filter((s) => s.status === "ACTIVE"),
      providers,
    };
  }, [isAuthed]);

  useFocusEffect(
    useCallback(() => {
      if (isAuthed) reload();
    }, [isAuthed, reload]),
  );

  const openBusiness = (b: { id: string; name: string }) => {
    const ok = attemptSwitchContext({ type: "business", id: b.id, name: b.name }, "BusinessHome");
    if (ok) navigation.navigate("BusinessHome", { businessId: b.id });
  };

  const openProvider = (p: Provider) => {
    const ok = attemptSwitchContext(
      { type: "provider", id: p.id, name: p.displayName },
      "ProviderHome",
    );
    if (ok) navigation.navigate("ProviderHome", { providerId: p.id });
  };

  return (
    <AppScreen refreshing={loading} onRefresh={reload} contentStyle={{ paddingBottom: spacing.xxxl }}>
      <AppHeader title="Manage on STRYT" subtitle="Switch or create a seller workspace" />

      <View style={styles.container}>
        {loading && !data ? <LoadingView label="Loading workspaces…" /> : null}
        {error ? <ErrorView message={error} onRetry={reload} /> : null}

        {data && data.businesses.length > 0 ? (
          <>
            <SectionHeader title="Your Businesses" />
            {data.businesses.map((b) => (
              <TouchableOpacity key={b.id} onPress={() => openBusiness(b)} activeOpacity={0.85}>
                <Card style={styles.rowCard}>
                  <View style={styles.rowStart}>
                    <Avatar name={b.name} uri={b.coverImage} size={46} />
                    <View style={styles.flex}>
                      <Text style={typography.h3}>{b.name}</Text>
                      <Text style={styles.subText}>
                        {b.categoryName || "Business"} · {b.status}
                      </Text>
                    </View>
                    <CaretRight size={18} color={colors.ink400} />
                  </View>
                </Card>
              </TouchableOpacity>
            ))}
          </>
        ) : null}

        {data && data.delegated.length > 0 ? (
          <>
            <SectionHeader title="Team / Staff Access" style={{ marginTop: spacing.md }} />
            {data.delegated.map((s) => (
              <TouchableOpacity
                key={s.id}
                onPress={() => openBusiness({ id: s.businessId, name: s.businessName || "Shop" })}
                activeOpacity={0.85}
              >
                <Card style={styles.rowCard}>
                  <View style={styles.rowStart}>
                    <View style={styles.iconBox}>
                      <Key size={20} color={colors.amber600} />
                    </View>
                    <View style={styles.flex}>
                      <Text style={typography.h3}>{s.businessName || "Team Business"}</Text>
                      <Text style={styles.subText}>Delegated scopes: {s.scopes.join(", ") || "All"}</Text>
                    </View>
                    <CaretRight size={18} color={colors.ink400} />
                  </View>
                </Card>
              </TouchableOpacity>
            ))}
          </>
        ) : null}

        {data && data.providers.length > 0 ? (
          <>
            <SectionHeader title="Your Service Profile" style={{ marginTop: spacing.md }} />
            {data.providers.map((p) => (
              <TouchableOpacity key={p.id} onPress={() => openProvider(p)} activeOpacity={0.85}>
                <Card style={styles.rowCard}>
                  <View style={styles.rowStart}>
                    <Avatar name={p.displayName} uri={p.avatar} size={46} />
                    <View style={styles.flex}>
                      <Text style={typography.h3}>{p.displayName}</Text>
                      <Text style={styles.subText}>
                        {p.categoryName || "Service Provider"} · ₹{p.startingPrice}
                      </Text>
                    </View>
                    <CaretRight size={18} color={colors.ink400} />
                  </View>
                </Card>
              </TouchableOpacity>
            ))}
          </>
        ) : null}

        <SectionHeader title="Launch or Join" style={{ marginTop: spacing.lg }} />
        <View style={{ gap: spacing.sm, marginTop: spacing.xs }}>
          {(data?.businesses.length ?? 0) < 5 ? (
            <Card style={styles.rowCard} onPress={() => navigation.navigate("BusinessOnboard")}>
              <View style={styles.rowStart}>
                <ActionIconBadge icon={PlusCircle} variant="violet" size="sm" />
                <View style={styles.flex}>
                  <Text style={typography.h3}>Open a Business Page</Text>
                  <Text style={styles.subText}>Catalog, bookings, queue & deliveries</Text>
                </View>
                <CaretRight size={18} color={colors.ink400} />
              </View>
            </Card>
          ) : (
            <Text style={styles.subText}>Maximum of 5 businesses reached on one account.</Text>
          )}

          {(data?.providers.length ?? 0) === 0 ? (
            <Card style={styles.rowCard} onPress={() => navigation.navigate("ProviderOnboard")}>
              <View style={styles.rowStart}>
                <ActionIconBadge icon={Wrench} variant="emerald" size="sm" />
                <View style={styles.flex}>
                  <Text style={typography.h3}>Create Service Provider Profile</Text>
                  <Text style={styles.subText}>Quote street requests & accept jobs</Text>
                </View>
                <CaretRight size={18} color={colors.ink400} />
              </View>
            </Card>
          ) : null}

          <Card style={styles.rowCard} onPress={() => navigation.navigate("BusinessLogin")}>
            <View style={styles.rowStart}>
              <ActionIconBadge icon={Buildings} variant="amber" size="sm" />
              <View style={styles.flex}>
                <Text style={typography.h3}>Staff Terminal Login</Text>
                <Text style={styles.subText}>Sign in with shop Login ID & password</Text>
              </View>
              <CaretRight size={18} color={colors.ink400} />
            </View>
          </Card>

          <Card
            style={styles.rowCard}
            onPress={() => {
              const ok = attemptSwitchContext(
                { type: "delivery", id: "rider", name: "Delivery Mode" },
                "DeliveryConsole",
              );
              if (ok) navigation.navigate("DeliveryConsole");
            }}
          >
            <View style={styles.rowStart}>
              <ActionIconBadge icon={Truck} variant="cyan" size="sm" />
              <View style={styles.flex}>
                <Text style={typography.h3}>Open Delivery Rider Console</Text>
                <Text style={styles.subText}>Go on duty, track runs & verify handoffs</Text>
              </View>
              <CaretRight size={18} color={colors.ink400} />
            </View>
          </Card>
        </View>
      </View>
    </AppScreen>
  );
}

/* ──────────────────────────────────────────────────────────────────────────
 * 2. BusinessOnboardScreen
 * ────────────────────────────────────────────────────────────────────────── */

export function BusinessOnboardScreen({ navigation }: { navigation: any }) {
  const { user, area, city, addRole, refreshUser, setContext, showToast } = useApp();
  const { data: categories } = useApi<Category[]>(() => catalogService.byKind("BUSINESS"), []);

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [name, setName] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [categoryName, setCategoryName] = useState("");
  const [subCategory, setSubCategory] = useState("");
  const [packageKey, setPackageKey] = useState<string>("generic");
  const [description, setDescription] = useState("");
  const [addressLine1, setAddressLine1] = useState(area || user.area || "");
  const [bizCity, setBizCity] = useState(city || user.city || "");
  const [pincode, setPincode] = useState("");
  const [phone, setPhone] = useState(user.phone || "");
  const [whatsapp, setWhatsapp] = useState(user.whatsapp || "");
  const [hours, setHours] = useState("9:00 AM - 9:00 PM");
  const [upiId, setUpiId] = useState("");
  const [bookingsEnabled, setBookingsEnabled] = useState(true);
  const [deliveryEnabled, setDeliveryEnabled] = useState(false);
  const [queueEnabled, setQueueEnabled] = useState(false);
  const [coverImage, setCoverImage] = useState("");
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(
    user.lat && user.lng ? { lat: user.lat, lng: user.lng } : null,
  );
  const [saving, setSaving] = useState(false);

  const pickGps = async () => {
    try {
      const pos = await nativeGeolocation.getCurrentCoords({ enableHighAccuracy: true });
      setCoords({ lat: pos.lat, lng: pos.lng });
      showToast("Shop coordinates updated from GPS");
    } catch (e: any) {
      showToast(e?.message || "Could not get GPS position");
    }
  };

  const pickCover = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return;
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.78 });
    if (res.canceled || !res.assets?.[0]?.uri) return;
    try {
      const url = await uploadService.upload(
        { uri: res.assets[0].uri, type: res.assets[0].mimeType || "image/jpeg", name: "cover.jpg" },
        "business-cover",
      );
      setCoverImage(url);
      showToast("Cover photo uploaded");
    } catch (e: any) {
      showToast(e?.message || "Upload failed");
    }
  };

  const submit = async () => {
    if (!name.trim() || !categoryId || !addressLine1.trim()) {
      showToast("Name, category, and street address are required");
      return;
    }
    setSaving(true);
    try {
      const created = await businessService.create({
        name: name.trim(),
        categoryId,
        categoryName,
        subCategory: subCategory.trim() || categoryName,
        packageKey,
        description: description.trim(),
        addressLine1: addressLine1.trim(),
        city: bizCity.trim(),
        pincode: pincode.trim(),
        phone: phone.trim(),
        whatsapp: whatsapp.trim() || undefined,
        hours: hours.trim(),
        upiId: upiId.trim() || undefined,
        coverImage: coverImage || undefined,
        lat: coords?.lat,
        lng: coords?.lng,
        bookingsEnabled,
        deliveryEnabled,
        fulfillmentCapabilities: {
          appointments: bookingsEnabled,
          delivery: deliveryEnabled,
          pickup: true,
          queue: queueEnabled,
        },
        isOpenNow: true,
      });

      if (queueEnabled) {
        await businessService.setQueueSettings(created.id, { isOpen: false, avgServiceMin: 8 }).catch(() => {});
      }
      await addRole("business_owner");
      await refreshUser();
      setContext({ type: "business", id: created.id, name: created.name });
      showToast("Business submitted for review! You can customize your catalog now.");
      navigation.replace("BusinessHome", { businessId: created.id });
    } catch (e: any) {
      showToast(e?.message || "Failed to create business");
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppScreen contentStyle={{ paddingBottom: spacing.xxxl }}>
      <AppHeader title="List Your Business" subtitle={`Step ${step} of 3`} />
      <View style={styles.container}>
        <ChipRow
          options={[
            { value: "1", label: "1. Identity" },
            { value: "2", label: "2. Location" },
            { value: "3", label: "3. Setup" },
          ]}
          value={String(step)}
          onChange={(v) => setStep(Number(v) as 1 | 2 | 3)}
          style={{ marginBottom: spacing.md }}
        />

        {step === 1 ? (
          <Card style={{ padding: spacing.lg, gap: spacing.md }}>
            <InputField label="Business / Store Name" value={name} onChangeText={setName} placeholder="e.g. Sharma Kirana" />
            <Text style={typography.h3}>Select Category</Text>
            <ChipRow
              options={(categories ?? []).map((c) => ({ value: c.id, label: `${c.icon || ""} ${c.name}` }))}
              value={categoryId}
              onChange={(cid) => {
                setCategoryId(cid);
                const found = (categories ?? []).find((c) => c.id === cid);
                if (found) setCategoryName(found.name);
              }}
            />
            <InputField
              label="Speciality / Sub-category"
              value={subCategory}
              onChangeText={setSubCategory}
              placeholder="e.g. Fresh groceries & dairy"
            />
            <Text style={typography.h3}>Experience Package</Text>
            <ChipRow
              options={PACKAGE_KEYS.map((k) => ({ value: k, label: BUSINESS_PACKAGES[k].label }))}
              value={packageKey}
              onChange={setPackageKey}
            />
            <InputField
              label="Short Description"
              value={description}
              onChangeText={setDescription}
              multiline
              numberOfLines={3}
              placeholder="What do neighbours come to you for?"
            />
            <Button title="Next: Address & Pin" onPress={() => setStep(2)} />
          </Card>
        ) : null}

        {step === 2 ? (
          <Card style={{ padding: spacing.lg, gap: spacing.md }}>
            <InputField label="Shop Address / Landmark" value={addressLine1} onChangeText={setAddressLine1} />
            <View style={styles.rowStart}>
              <View style={styles.flex}>
                <InputField label="City" value={bizCity} onChangeText={setBizCity} />
              </View>
              <View style={styles.flex}>
                <InputField label="Pincode" value={pincode} onChangeText={setPincode} keyboardType="number-pad" />
              </View>
            </View>
            <InputField label="Phone Number" value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
            <InputField label="WhatsApp (optional)" value={whatsapp} onChangeText={setWhatsapp} keyboardType="phone-pad" />

            <View style={styles.rowBetween}>
              <Text style={typography.h3}>Store Pin</Text>
              <Button
                title="Use Current GPS"
                size="sm"
                variant="secondary"
                icon={<Crosshair size={15} color={colors.brand600} />}
                onPress={pickGps}
              />
            </View>
            {coords ? (
              <View style={styles.mapBox}>
                <MapLibreView
                  centerLat={coords.lat}
                  centerLng={coords.lng}
                  zoom={15}
                  pins={[{ id: "shop", lat: coords.lat, lng: coords.lng, label: name || "Your Shop", kind: "business" }]}
                />
              </View>
            ) : null}

            <View style={styles.rowStart}>
              <Button title="Back" variant="secondary" onPress={() => setStep(1)} style={styles.flex} />
              <Button title="Next: Fulfillment" onPress={() => setStep(3)} style={styles.flex} />
            </View>
          </Card>
        ) : null}

        {step === 3 ? (
          <Card style={{ padding: spacing.lg, gap: spacing.md }}>
            <View style={styles.rowBetween}>
              <View style={styles.flex}>
                <Text style={typography.h3}>Bookings / Orders</Text>
                <Text style={styles.subText}>Allow scheduled appointments or pre-orders</Text>
              </View>
              <Switch value={bookingsEnabled} onValueChange={setBookingsEnabled} trackColor={{ true: colors.brand500 }} />
            </View>

            <View style={styles.rowBetween}>
              <View style={styles.flex}>
                <Text style={typography.h3}>Home Delivery</Text>
                <Text style={styles.subText}>Offer doorstep delivery by you or your team</Text>
              </View>
              <Switch value={deliveryEnabled} onValueChange={setDeliveryEnabled} trackColor={{ true: colors.brand500 }} />
            </View>

            <View style={styles.rowBetween}>
              <View style={styles.flex}>
                <Text style={typography.h3}>Live Walk-in Queue</Text>
                <Text style={styles.subText}>Digital waiting tokens with wait time estimates</Text>
              </View>
              <Switch value={queueEnabled} onValueChange={setQueueEnabled} trackColor={{ true: colors.brand500 }} />
            </View>

            <InputField label="Daily Hours" value={hours} onChangeText={setHours} />
            <InputField label="Merchant UPI ID (for direct pay)" value={upiId} onChangeText={setUpiId} autoCapitalize="none" />

            {coverImage ? (
              <Image source={{ uri: coverImage }} style={{ width: "100%", height: 140, borderRadius: radii.md }} />
            ) : null}
            <Button title={coverImage ? "Change Cover Photo" : "Upload Cover Photo"} variant="secondary" onPress={pickCover} />

            <View style={styles.rowStart}>
              <Button title="Back" variant="secondary" onPress={() => setStep(2)} style={styles.flex} />
              <Button title="Submit Listing" loading={saving} onPress={submit} style={styles.flex} />
            </View>
          </Card>
        ) : null}
      </View>
    </AppScreen>
  );
}

/* ──────────────────────────────────────────────────────────────────────────
 * 3. ProviderOnboardScreen
 * ────────────────────────────────────────────────────────────────────────── */

export function ProviderOnboardScreen({ navigation }: { navigation: any }) {
  const { user, addRole, refreshUser, setContext, showToast } = useApp();
  const { data: categories } = useApi<Category[]>(() => catalogService.byKind("SERVICE"), []);

  const [displayName, setDisplayName] = useState(user.name || "");
  const [categoryId, setCategoryId] = useState("");
  const [categoryName, setCategoryName] = useState("");
  const [bio, setBio] = useState("");
  const [startingPrice, setStartingPrice] = useState("299");
  const [radiusKm, setRadiusKm] = useState("10");
  const [skillsCsv, setSkillsCsv] = useState("");
  const [phone, setPhone] = useState(user.phone || "");
  const [upiId, setUpiId] = useState("");
  const [avatar, setAvatar] = useState(user.avatar || "");
  const [saving, setSaving] = useState(false);

  const pickAvatar = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return;
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], allowsEditing: true, aspect: [1, 1], quality: 0.78 });
    if (res.canceled || !res.assets?.[0]?.uri) return;
    try {
      const url = await uploadService.upload(
        { uri: res.assets[0].uri, type: res.assets[0].mimeType || "image/jpeg", name: "provider.jpg" },
        "provider-avatar",
      );
      setAvatar(url);
    } catch (e: any) {
      showToast(e?.message || "Upload failed");
    }
  };

  const submit = async () => {
    if (!displayName.trim() || !categoryId) {
      showToast("Display name and service category are required");
      return;
    }
    setSaving(true);
    try {
      const created = await providerService.create({
        displayName: displayName.trim(),
        categoryId,
        categoryName,
        bio: bio.trim(),
        startingPrice: Number(startingPrice) || 0,
        serviceRadiusKm: Number(radiusKm) || 5,
        skills: skillsCsv.split(",").map((s) => s.trim()).filter(Boolean),
        phone: phone.trim(),
        upiId: upiId.trim() || undefined,
        avatar: avatar || undefined,
        bookingsEnabled: true,
        isOpenNow: true,
      });
      await addRole("provider");
      await refreshUser();
      setContext({ type: "provider", id: created.id, name: created.displayName });
      showToast("Provider profile is live!");
      navigation.replace("ProviderHome", { providerId: created.id });
    } catch (e: any) {
      showToast(e?.message || "Could not create provider profile");
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppScreen contentStyle={{ paddingBottom: spacing.xxxl }}>
      <AppHeader title="Become a Service Provider" />
      <View style={styles.container}>
        <Card style={{ padding: spacing.lg, gap: spacing.md }}>
          <View style={{ alignItems: "center" }}>
            <Avatar name={displayName || "Pro"} uri={avatar} size={74} />
            <Button title="Upload Photo" size="sm" variant="secondary" onPress={pickAvatar} style={{ marginTop: spacing.xs }} />
          </View>

          <InputField label="Display Name" value={displayName} onChangeText={setDisplayName} />
          <Text style={typography.h3}>Service Category</Text>
          <ChipRow
            options={(categories ?? []).map((c) => ({ value: c.id, label: `${c.icon || ""} ${c.name}` }))}
            value={categoryId}
            onChange={(cid) => {
              setCategoryId(cid);
              const found = (categories ?? []).find((c) => c.id === cid);
              if (found) setCategoryName(found.name);
            }}
          />
          <InputField label="About & Experience" value={bio} onChangeText={setBio} multiline numberOfLines={3} />
          <View style={styles.rowStart}>
            <View style={styles.flex}>
              <InputField label="Starting Price (₹)" value={startingPrice} onChangeText={setStartingPrice} keyboardType="number-pad" />
            </View>
            <View style={styles.flex}>
              <InputField label="Travel Radius (km)" value={radiusKm} onChangeText={setRadiusKm} keyboardType="number-pad" />
            </View>
          </View>
          <InputField label="Skills (comma separated)" value={skillsCsv} onChangeText={setSkillsCsv} placeholder="Wiring, AC repair, Plumbing" />
          <InputField label="Contact Phone" value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
          <InputField label="UPI ID (optional)" value={upiId} onChangeText={setUpiId} autoCapitalize="none" />
          <Button title="Go Live as Provider" loading={saving} onPress={submit} />
        </Card>
      </View>
    </AppScreen>
  );
}

/* ──────────────────────────────────────────────────────────────────────────
 * 4. BusinessLoginScreen
 * ────────────────────────────────────────────────────────────────────────── */

export function BusinessLoginScreen({ navigation }: { navigation: any }) {
  const { setContext, showToast } = useApp();
  const [loginId, setLoginId] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (!loginId.trim() || !password.trim()) {
      showToast("Enter shop login ID and password");
      return;
    }
    setBusy(true);
    try {
      const res = await businessAccessService.login(loginId.trim(), password.trim());
      if (res.status === "PENDING") {
        showToast(`Request sent to ${res.businessName} owner for approval`);
        navigation.navigate("BusinessAccess");
      } else {
        setContext({ type: "business", id: res.businessId, name: res.businessName });
        showToast(`Signed in to ${res.businessName}`);
        navigation.replace("BusinessHome", { businessId: res.businessId });
      }
    } catch (e: any) {
      showToast(e?.message || "Invalid credentials");
    } finally {
      setBusy(false);
    }
  };

  return (
    <AppScreen>
      <AppHeader title="Shop Terminal Login" />
      <View style={styles.container}>
        <Card style={{ padding: spacing.lg, gap: spacing.md }}>
          <Text style={styles.subText}>
            Enter the shop login ID and password created by the business owner in Store Settings.
          </Text>
          <InputField label="Shop Login ID" value={loginId} onChangeText={setLoginId} autoCapitalize="none" />
          <InputField label="Password" value={password} onChangeText={setPassword} secureTextEntry />
          <Button title="Sign in to Shop Console" loading={busy} onPress={submit} />
        </Card>
      </View>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  container: { padding: spacing.lg },
  rowStart: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  rowBetween: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.sm },
  rowCard: { padding: spacing.md, marginBottom: spacing.sm },
  subText: { fontSize: 13, color: colors.ink500, marginTop: 2 },
  iconBox: { width: 42, height: 42, borderRadius: radii.md, backgroundColor: colors.brand50, alignItems: "center", justifyContent: "center" },
  mapBox: { height: 170, borderRadius: radii.md, overflow: "hidden", borderWidth: 1, borderColor: colors.line },
});

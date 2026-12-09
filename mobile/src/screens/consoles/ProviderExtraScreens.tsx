import React, { useEffect, useState } from "react";
import { Alert, Image, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import * as ImagePicker from "expo-image-picker";
import { useNavigation } from "@react-navigation/native";
import { Camera, MapPin, Plus, ShareNetwork, Trash } from "phosphor-react-native";
import {
  AppHeader,
  AppScreen,
  Avatar,
  BadgePill,
  Button,
  Card,
  EmptyState,
  InputField,
  LoadingView,
} from "@/components/ui/AppPrimitives";
import { CommunityPostCard } from "@/components/ui/ListingCards";
import { LocationPickerSheet } from "@/components/ui/LocationPickerSheet";
import { MiniMapCard } from "@/components/ui/MiniMapCard";
import { PhotoViewerModal } from "@/components/ui/PhotoViewerModal";
import { ShareCardModal } from "@/components/ui/ShareAndReportSheets";
import { communityService, providerService, uploadService } from "@/core/services";
import type { CatalogItem, Provider } from "@/core/types";
import { useApi } from "@/hooks/useApi";
import { useApp } from "@/store";
import { colors, radii, spacing, typography } from "@/theme/tokens";

function useProvId(route: any): string | null {
  const { activeContext, ownedProviderId } = useApp();
  return (
    route?.params?.providerId ??
    (activeContext.type === "provider" ? activeContext.id : null) ??
    ownedProviderId ??
    null
  );
}

/* 1. ProviderProfileHubScreen (/provider/:id/manage/profile) */
export function ProviderProfileHubScreen({ route }: { route: any }) {
  const navigation = useNavigation<any>();
  const providerId = useProvId(route);
  const [shareOpen, setShareOpen] = useState(false);

  const { data: prov, loading, reload } = useApi<Provider | undefined>(
    () => (providerId ? providerService.get(providerId) : Promise.resolve(undefined)),
    [providerId],
  );

  return (
    <AppScreen refreshing={loading} onRefresh={reload} contentStyle={{ paddingBottom: spacing.xxxl }}>
      <AppHeader
        title="Provider Profile"
        variant="dark"
        right={
          prov ? (
            <TouchableOpacity onPress={() => setShareOpen(true)} hitSlop={8}>
              <ShareNetwork size={20} color={colors.white} />
            </TouchableOpacity>
          ) : undefined
        }
      />
      <View style={styles.container}>
        {loading && !prov ? <LoadingView /> : null}
        {prov ? (
          <>
            <Card style={{ padding: spacing.lg, gap: spacing.sm }}>
              <View style={styles.rowGap}>
                <Avatar uri={prov.avatar} name={prov.displayName} size={64} />
                <View style={{ flex: 1 }}>
                  <Text style={typography.h2}>{prov.displayName}</Text>
                  <Text style={styles.subText}>{prov.categoryName}</Text>
                  <BadgePill label={`${prov.jobsDone} jobs done`} tone="green" />
                </View>
              </View>
              <Text style={typography.body}>{prov.bio || "Add your experience & specialty bio."}</Text>
              <View style={styles.rowGap}>
                <Button
                  title="Edit Profile"
                  size="sm"
                  onPress={() => navigation.navigate("ProviderProfileEditor", { providerId: prov.id })}
                  style={{ flex: 1 }}
                />
                <Button
                  title="Share QR"
                  size="sm"
                  variant="secondary"
                  onPress={() => setShareOpen(true)}
                  style={{ flex: 1 }}
                />
              </View>
            </Card>
            <MiniMapCard lat={prov.lat} lng={prov.lng} label={prov.displayName} kind="provider" radiusKm={prov.serviceRadiusKm} />
            <Button
              title="Open Public Provider Page"
              variant="secondary"
              onPress={() => navigation.navigate("ProviderDetail", { providerId: prov.id })}
            />
          </>
        ) : null}
      </View>

      {prov ? (
        <ShareCardModal
          visible={shareOpen}
          title={prov.displayName}
          subtitle={prov.categoryName}
          shareUrl={`https://stryt.in/provider/${prov.id}`}
          onClose={() => setShareOpen(false)}
        />
      ) : null}
    </AppScreen>
  );
}

/* 2. ProviderProfileEditorScreen (/provider/:id/manage/profile/edit) */
export function ProviderProfileEditorScreen({ route }: { route: any }) {
  const navigation = useNavigation<any>();
  const providerId = useProvId(route);
  const { showToast } = useApp();

  const { data: prov, loading } = useApi<Provider | undefined>(
    () => (providerId ? providerService.get(providerId) : Promise.resolve(undefined)),
    [providerId],
  );

  const [displayName, setDisplayName] = useState("");
  const [bio, setBio] = useState("");
  const [skillsText, setSkillsText] = useState("");
  const [phone, setPhone] = useState("");
  const [upiId, setUpiId] = useState("");
  const [startingPrice, setStartingPrice] = useState("299");
  const [lat, setLat] = useState(0);
  const [lng, setLng] = useState(0);
  const [avatar, setAvatar] = useState("");
  const [pickerOpen, setPickerOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (prov) {
      setDisplayName(prov.displayName || "");
      setBio(prov.bio || "");
      setSkillsText((prov.skills ?? []).join(", "));
      setPhone(prov.phone || "");
      setUpiId(prov.upiId || "");
      setStartingPrice(String(prov.startingPrice || 299));
      setLat(prov.lat || 0);
      setLng(prov.lng || 0);
      setAvatar(prov.avatar || "");
    }
  }, [prov]);

  const pickAvatar = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.8 });
    if (res.canceled || !res.assets[0]?.uri) return;
    try {
      const url = await uploadService.upload(res.assets[0].uri, "provider-avatar");
      setAvatar(url);
    } catch {
      showToast("Photo upload failed");
    }
  };

  const save = async () => {
    if (!providerId || !displayName.trim()) {
      showToast("Display name is required");
      return;
    }
    setSaving(true);
    try {
      const skills = skillsText
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      await providerService.update(providerId, {
        displayName: displayName.trim(),
        bio: bio.trim(),
        skills,
        phone: phone.trim(),
        upiId: upiId.trim() || undefined,
        startingPrice: Number(startingPrice) || 299,
        lat,
        lng,
        avatar,
      });
      showToast("Provider profile saved");
      navigation.goBack();
    } catch (e: any) {
      showToast(e?.message || "Could not save profile");
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppScreen contentStyle={{ paddingBottom: spacing.xxxl }}>
      <AppHeader title="Edit Provider Profile" variant="dark" />
      <View style={styles.container}>
        {loading && !prov ? <LoadingView /> : null}
        <Card style={{ padding: spacing.md, gap: spacing.sm }}>
          <View style={styles.rowGap}>
            <Avatar uri={avatar} name={displayName || "Pro"} size={56} />
            <Button title="Change Photo" size="sm" variant="secondary" icon={<Camera size={15} color={colors.brand700} />} onPress={() => void pickAvatar()} />
          </View>
          <InputField label="Display Name" value={displayName} onChangeText={setDisplayName} />
          <InputField label="Bio & Experience" value={bio} onChangeText={setBio} multiline numberOfLines={3} />
          <InputField label="Skills (comma separated)" value={skillsText} onChangeText={setSkillsText} placeholder="Wiring, Fan Repair, Inverter Setup" />
          <InputField label="Starting Rate (₹)" value={startingPrice} onChangeText={setStartingPrice} keyboardType="number-pad" />
          <InputField label="Phone" value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
          <InputField label="Direct UPI ID" value={upiId} onChangeText={setUpiId} placeholder="e.g. name@okaxis" autoCapitalize="none" />
          <TouchableOpacity onPress={() => setPickerOpen(true)} style={styles.pinBar}>
            <MapPin size={16} color={colors.brand600} weight="fill" />
            <Text style={styles.pinBarText}>Pin Base Area on Map</Text>
          </TouchableOpacity>
          <Button title="Save Profile" loading={saving} onPress={() => void save()} />
        </Card>
      </View>

      <LocationPickerSheet
        visible={pickerOpen}
        initialLat={lat || undefined}
        initialLng={lng || undefined}
        onConfirm={(loc) => {
          setLat(loc.lat);
          setLng(loc.lng);
        }}
        onClose={() => setPickerOpen(false)}
      />
    </AppScreen>
  );
}

/* 3. ProviderPortfolioScreen (/provider/:id/manage/portfolio) */
export function ProviderPortfolioScreen({ route }: { route: any }) {
  const providerId = useProvId(route);
  const { showToast } = useApp();
  const [caption, setCaption] = useState("");
  const [viewerIndex, setViewerIndex] = useState<number | null>(null);
  const [uploading, setUploading] = useState(false);

  const { data: prov, loading, reload } = useApi<Provider | undefined>(
    () => (providerId ? providerService.get(providerId) : Promise.resolve(undefined)),
    [providerId],
  );

  const items = prov?.portfolio ?? [];

  const addPhoto = async () => {
    if (!providerId) return;
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.85 });
    if (res.canceled || !res.assets[0]?.uri) return;
    setUploading(true);
    try {
      const url = await uploadService.upload(res.assets[0].uri, "portfolio");
      await providerService.addPortfolio(providerId, { url, caption: caption.trim() || "Completed job" });
      setCaption("");
      showToast("Added to portfolio");
      reload();
    } catch (e: any) {
      showToast(e?.message || "Failed to add photo");
    } finally {
      setUploading(false);
    }
  };

  const remove = (id: string) => {
    if (!providerId) return;
    Alert.alert("Remove portfolio photo?", "This removes it from your public Work tab.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Remove",
        style: "destructive",
        onPress: async () => {
          await providerService.deletePortfolio(providerId, id);
          showToast("Removed");
          reload();
        },
      },
    ]);
  };

  return (
    <AppScreen refreshing={loading} onRefresh={reload} contentStyle={{ paddingBottom: spacing.xxxl }}>
      <AppHeader title="Work Portfolio" variant="dark" />
      <View style={styles.container}>
        <Card style={{ padding: spacing.md, gap: spacing.sm, marginBottom: spacing.md }}>
          <InputField label="Caption for next photo" value={caption} onChangeText={setCaption} placeholder="e.g. Modular kitchen wiring" />
          <Button
            title="Add Work Photo"
            loading={uploading}
            icon={<Plus size={16} color={colors.white} />}
            onPress={() => void addPhoto()}
          />
        </Card>

        {!loading && items.length === 0 ? (
          <EmptyState title="No portfolio shots yet" message="Add completed work photos to stand out to customers." />
        ) : (
          <View style={styles.photoGrid}>
            {items.map((item, idx) => (
              <Card key={item.id} style={styles.photoCard}>
                <TouchableOpacity onPress={() => setViewerIndex(idx)}>
                  <Image source={{ uri: item.url }} style={styles.photoImg} />
                </TouchableOpacity>
                <View style={styles.rowBetween}>
                  <Text style={styles.photoCaption} numberOfLines={1}>
                    {item.caption || "Work photo"}
                  </Text>
                  <TouchableOpacity onPress={() => remove(item.id)} hitSlop={6}>
                    <Trash size={15} color={colors.red600} />
                  </TouchableOpacity>
                </View>
              </Card>
            ))}
          </View>
        )}
      </View>

      <PhotoViewerModal
        visible={viewerIndex !== null}
        photos={items.map((i) => ({ uri: i.url, caption: i.caption }))}
        initialIndex={viewerIndex ?? 0}
        onClose={() => setViewerIndex(null)}
      />
    </AppScreen>
  );
}

/* 4. ProviderInventoryScreen (/provider/:id/manage/inventory) */
export function ProviderInventoryScreen({ route }: { route: any }) {
  const providerId = useProvId(route);
  const { showToast } = useApp();

  const { data: prov, loading, reload } = useApi<Provider | undefined>(
    () => (providerId ? providerService.get(providerId) : Promise.resolve(undefined)),
    [providerId],
  );

  const toggleStatus = async (item: CatalogItem) => {
    if (!providerId) return;
    const next = item.stockStatus === "OUT_OF_STOCK" ? "IN_STOCK" : "OUT_OF_STOCK";
    await providerService.updateCatalogItem(providerId, item.id, { stockStatus: next });
    showToast(`${item.name} marked ${next.replace("_", " ")}`);
    reload();
  };

  return (
    <AppScreen refreshing={loading} onRefresh={reload} contentStyle={{ paddingBottom: spacing.xxxl }}>
      <AppHeader title="Service Availability & Stock" variant="dark" />
      <View style={styles.container}>
        {loading && !prov ? <LoadingView /> : null}
        {prov && prov.catalog.length === 0 ? (
          <EmptyState title="No services added yet" message="Add service packages in Services & Rates first." />
        ) : (
          (prov?.catalog ?? []).map((item) => (
            <Card key={item.id} style={styles.itemCard}>
              <View style={styles.rowBetween}>
                <View style={{ flex: 1 }}>
                  <Text style={typography.h3}>{item.name}</Text>
                  <Text style={styles.subText}>₹{item.salePrice ?? item.price}</Text>
                </View>
                <Button
                  title={item.stockStatus === "OUT_OF_STOCK" ? "Paused · Enable" : "Active · Pause"}
                  size="sm"
                  variant={item.stockStatus === "OUT_OF_STOCK" ? "secondary" : "primary"}
                  onPress={() => void toggleStatus(item)}
                />
              </View>
            </Card>
          ))
        )}
      </View>
    </AppScreen>
  );
}

/* 5. ProviderCommunityScreen (/provider/:id/manage/community) */
export function ProviderCommunityScreen({ route }: { route: any }) {
  const navigation = useNavigation<any>();
  const providerId = useProvId(route);

  const { data: posts, loading, reload } = useApi(
    () => (providerId ? communityService.byAuthorRef("provider", providerId) : Promise.resolve([])),
    [providerId],
  );

  return (
    <AppScreen refreshing={loading} onRefresh={reload} contentStyle={{ paddingBottom: spacing.xxxl }}>
      <AppHeader
        title="Provider Community Posts"
        variant="dark"
        right={<Button title="New Post" size="sm" onPress={() => navigation.navigate("CommunityCompose")} />}
      />
      <View style={styles.container}>
        {(posts?.length ?? 0) === 0 && !loading ? (
          <EmptyState
            title="No posts as this provider yet"
            actionLabel="Share Update"
            onAction={() => navigation.navigate("CommunityCompose")}
          />
        ) : (
          (posts ?? []).map((post) => (
            <CommunityPostCard
              key={post.id}
              post={post}
              onPress={() => navigation.navigate("CommunityPostDetail", { postId: post.id })}
            />
          ))
        )}
      </View>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  container: { padding: spacing.lg, gap: spacing.sm },
  rowGap: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  rowBetween: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.sm },
  subText: { fontSize: 12.5, color: colors.ink500, marginTop: 1 },
  pinBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    padding: spacing.sm,
    borderRadius: radii.sm,
    backgroundColor: colors.brand50,
    borderWidth: 1,
    borderColor: colors.brand200,
  },
  pinBarText: { flex: 1, fontSize: 12.5, fontWeight: "700", color: colors.brand700 },
  photoGrid: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  photoCard: { width: "48%", padding: spacing.xs, gap: 6 },
  photoImg: { width: "100%", height: 124, borderRadius: radii.sm, backgroundColor: colors.ink100 },
  photoCaption: { fontSize: 12, fontWeight: "600", color: colors.ink800, flex: 1 },
  itemCard: { padding: spacing.md, marginBottom: spacing.xs },
});


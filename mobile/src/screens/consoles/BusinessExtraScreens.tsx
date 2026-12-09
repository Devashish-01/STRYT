import React, { useEffect, useState } from "react";
import { Alert, Image, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import * as ImagePicker from "expo-image-picker";
import { useNavigation } from "@react-navigation/native";
import {
  BookOpen,
  Briefcase,
  Broadcast,
  Camera,
  CaretRight,
  Clock,
  CurrencyInr,
  Gear,
  Images,
  MapPin,
  Megaphone,
  Package,
  Plus,
  ShareNetwork,
  ShieldCheck,
  SignOut,
  SlidersHorizontal,
  Star,
  Storefront,
  Tag,
  Trash,
  Truck,
  Users,
} from "phosphor-react-native";
import {
  AppHeader,
  AppScreen,
  Avatar,
  BadgePill,
  Button,
  Card,
  EmptyState,
  ErrorView,
  InputField,
  LoadingView,
  SectionHeader,
} from "@/components/ui/AppPrimitives";
import { CommunityPostCard } from "@/components/ui/ListingCards";
import { LocationPickerSheet } from "@/components/ui/LocationPickerSheet";
import { MiniMapCard } from "@/components/ui/MiniMapCard";
import { RadiusSelector } from "@/components/ui/ModalsAndSheets";
import { PhotoViewerModal } from "@/components/ui/PhotoViewerModal";
import { ShareCardModal } from "@/components/ui/ShareAndReportSheets";
import { ConsoleBottomBar } from "@/components/ui/WebMatchedUI";
import { DELIVERY_AGENT_ENABLED } from "@/core/lib/features";
import {
  businessService,
  communityService,
  deliveryService,
  requestService,
  uploadService,
} from "@/core/services";
import type { Business, CatalogItem, PortfolioItem } from "@/core/types";
import { useApi } from "@/hooks/useApi";
import { useApp } from "@/store";
import { colors, radii, spacing, typography } from "@/theme/tokens";

function useBizId(route: any): string | null {
  const { activeContext, ownedBusinessIds } = useApp();
  return (
    route?.params?.businessId ??
    (activeContext.type === "business" ? activeContext.id : null) ??
    ownedBusinessIds[0] ??
    null
  );
}

function HubRow({
  icon,
  title,
  sub,
  onPress,
  danger = false,
}: {
  icon: React.ReactNode;
  title: string;
  sub?: string;
  onPress: () => void;
  danger?: boolean;
}) {
  return (
    <TouchableOpacity activeOpacity={0.82} onPress={onPress} style={styles.hubRow}>
      <View style={[styles.hubIcon, danger && { backgroundColor: colors.red50 }]}>{icon}</View>
      <View style={{ flex: 1 }}>
        <Text style={[styles.hubTitle, danger && { color: colors.red600 }]}>{title}</Text>
        {sub ? <Text style={styles.subText}>{sub}</Text> : null}
      </View>
      <CaretRight size={16} color={colors.ink400} />
    </TouchableOpacity>
  );
}

/* 1. BusinessHubScreen (/business/:id/manage/business) */
export function BusinessHubScreen({ route }: { route: any }) {
  const navigation = useNavigation<any>();
  const businessId = useBizId(route);
  const { setContext, ownedBusinessIds } = useApp();
  const isOwner = Boolean(businessId && ownedBusinessIds.includes(businessId));

  const { data: biz, loading, reload } = useApi<Business | undefined>(
    () => (businessId ? businessService.get(businessId) : Promise.resolve(undefined)),
    [businessId],
  );

  return (
    <View style={styles.flex}>
      <AppScreen refreshing={loading} onRefresh={reload} contentStyle={{ paddingBottom: 100 }}>
        <AppHeader title={biz?.name || "Business Hub"} subtitle="Workspace directory" variant="dark" />
        <View style={styles.container}>
          <SectionHeader title="Store & Showcase" />
          <Card style={styles.groupCard}>
            <HubRow
              icon={<Storefront size={18} color={colors.brand600} />}
              title="Storefront Profile & Preview"
              sub="Public card, QR share & bio editor"
              onPress={() => navigation.navigate("BusinessProfileHub", { businessId })}
            />
            <HubRow
              icon={<Package size={18} color={colors.brand600} />}
              title="Store Hub (Catalog, Hours, Inventory)"
              sub="Manage items, pricing, stock & timings"
              onPress={() => navigation.navigate("BusinessStoreHub", { businessId })}
            />
            <HubRow
              icon={<Images size={18} color={colors.pink600} />}
              title="Portfolio Gallery"
              sub="Completed projects & showcase photos"
              onPress={() => navigation.navigate("BusinessPortfolio", { businessId })}
            />
            <HubRow
              icon={<Megaphone size={18} color={colors.orange500} />}
              title="Business Community Posts"
              sub="Updates posted under shop name"
              onPress={() => navigation.navigate("BusinessCommunity", { businessId })}
            />
          </Card>

          <SectionHeader title="Reach, Money & Team" style={{ marginTop: spacing.md }} />
          <Card style={styles.groupCard}>
            <HubRow
              icon={<Broadcast size={18} color={colors.blue600} />}
              title="Broadcast Radius"
              sub={biz?.broadcastRadius ? `Currently ${biz.broadcastRadius} km reach` : "Control neighborhood discovery"}
              onPress={() => navigation.navigate("BroadcastRadius", { businessId })}
            />
            <HubRow
              icon={<Briefcase size={18} color={colors.brand600} />}
              title="Nearby Customer Requests"
              sub="Quote local customer asks"
              onPress={() => navigation.navigate("BusinessRequests", { businessId })}
            />
            {isOwner ? (
              <HubRow
                icon={<CurrencyInr size={18} color={colors.green600} />}
                title="Payments & UPI Ledger"
                onPress={() => navigation.navigate("BusinessPayments", { businessId })}
              />
            ) : null}
            {DELIVERY_AGENT_ENABLED ? (
              <HubRow
                icon={<Truck size={18} color={colors.delivery600} />}
                title="My Assigned Deliveries"
                onPress={() => navigation.navigate("TeamMyDeliveries", { businessId })}
              />
            ) : null}
            <HubRow
              icon={<Users size={18} color={colors.ink700} />}
              title="Delegated Access & Staff"
              onPress={() => navigation.navigate("BusinessAccess", { businessId })}
            />
          </Card>

          <SectionHeader title="Settings & Help" style={{ marginTop: spacing.md }} />
          <Card style={styles.groupCard}>
            {isOwner ? (
              <>
                <HubRow
                  icon={<SlidersHorizontal size={18} color={colors.ink700} />}
                  title="Features & Modules"
                  onPress={() => navigation.navigate("BusinessFeatures", { businessId })}
                />
                <HubRow
                  icon={<ShieldCheck size={18} color={colors.green600} />}
                  title="Verification Center (KYC)"
                  onPress={() => navigation.navigate("VerificationCenter", { businessId })}
                />
                <HubRow
                  icon={<Gear size={18} color={colors.ink700} />}
                  title="Business Settings"
                  onPress={() => navigation.navigate("BusinessSettings", { businessId })}
                />
              </>
            ) : null}
            <HubRow
              icon={<BookOpen size={18} color={colors.brand600} />}
              title="Business Handbook (Offline Guides)"
              onPress={() => navigation.navigate("GuideIndex", { role: "business" })}
            />
            <HubRow
              icon={<SignOut size={18} color={colors.red600} />}
              title="Exit to Personal Mode"
              danger
              onPress={() => {
                setContext({ type: "customer", id: null, name: "Personal" });
                navigation.reset({ index: 0, routes: [{ name: "CustomerTabs" }] });
              }}
            />
          </Card>
        </View>
      </AppScreen>
      <ConsoleBottomBar
        active="home"
        onPressDashboard={() => navigation.navigate("ManageDashboard", { businessId })}
        onPressHome={() => navigation.navigate("BusinessHome", { businessId })}
        onPressPersonal={() => {
          setContext({ type: "customer", id: null, name: "Personal" });
          navigation.navigate("CustomerTabs");
        }}
      />
    </View>
  );
}

/* 2. BusinessStoreHubScreen (/business/:id/manage/store) */
export function BusinessStoreHubScreen({ route }: { route: any }) {
  const navigation = useNavigation<any>();
  const businessId = useBizId(route);

  return (
    <AppScreen contentStyle={{ paddingBottom: spacing.xxxl }}>
      <AppHeader title="Store & Inventory" subtitle="Manage everything customers buy & book" variant="dark" />
      <View style={styles.container}>
        <Card style={styles.groupCard}>
          <HubRow
            icon={<Package size={18} color={colors.brand600} />}
            title="Catalog Items & Pricing"
            sub="Add products, services, sale prices"
            onPress={() => navigation.navigate("CatalogManager", { businessId })}
          />
          <HubRow
            icon={<Tag size={18} color={colors.red600} />}
            title="Low Stock & Inventory Alerts"
            sub="Restock finite items quickly"
            onPress={() => navigation.navigate("InventoryAlerts", { businessId })}
          />
          <HubRow
            icon={<Clock size={18} color={colors.brand600} />}
            title="Working Hours & Slot Lengths"
            sub="Weekly schedule & 24×7 mode"
            onPress={() => navigation.navigate("HoursEditor", { businessId })}
          />
          <HubRow
            icon={<Images size={18} color={colors.pink600} />}
            title="Work Portfolio Gallery"
            sub="Add showcase photos"
            onPress={() => navigation.navigate("BusinessPortfolio", { businessId })}
          />
          <HubRow
            icon={<Tag size={18} color={colors.pink600} />}
            title="Bulk & Group Campaigns"
            onPress={() => navigation.navigate("BulkDealsManager", { businessId })}
          />
          <HubRow
            icon={<Star size={18} color={colors.amber500} />}
            title="Reviews & Replies"
            onPress={() => navigation.navigate("ReviewsManager", { businessId })}
          />
        </Card>
      </View>
    </AppScreen>
  );
}

/* 3. BusinessProfileHubScreen (/business/:id/manage/profile) */
export function BusinessProfileHubScreen({ route }: { route: any }) {
  const navigation = useNavigation<any>();
  const businessId = useBizId(route);
  const [shareOpen, setShareOpen] = useState(false);

  const { data: biz, loading, reload } = useApi<Business | undefined>(
    () => (businessId ? businessService.get(businessId) : Promise.resolve(undefined)),
    [businessId],
  );

  return (
    <AppScreen refreshing={loading} onRefresh={reload} contentStyle={{ paddingBottom: spacing.xxxl }}>
      <AppHeader
        title="Shop Profile"
        variant="dark"
        right={
          biz ? (
            <TouchableOpacity onPress={() => setShareOpen(true)} hitSlop={8}>
              <ShareNetwork size={20} color={colors.white} />
            </TouchableOpacity>
          ) : undefined
        }
      />
      <View style={styles.container}>
        {loading && !biz ? <LoadingView /> : null}
        {biz ? (
          <>
            <Card style={{ padding: spacing.lg, gap: spacing.sm }}>
              <View style={styles.rowGap}>
                <Avatar uri={biz.coverImage} name={biz.name} size={64} />
                <View style={{ flex: 1 }}>
                  <Text style={typography.h2}>{biz.name}</Text>
                  <Text style={styles.subText}>{biz.categoryName}</Text>
                  <BadgePill label={biz.status} tone={biz.status === "ACTIVE" ? "green" : "amber"} />
                </View>
              </View>
              <Text style={typography.body}>{biz.description || "Add a shop description so neighbors know what you do."}</Text>
              <View style={styles.rowGap}>
                <Button
                  title="Edit Profile & Location"
                  size="sm"
                  onPress={() => navigation.navigate("BusinessProfileEditor", { businessId: biz.id })}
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

            <MiniMapCard
              lat={biz.lat}
              lng={biz.lng}
              label={biz.name}
              address={[biz.addressLine1, biz.city].filter(Boolean).join(", ")}
              radiusKm={biz.broadcastRadius}
            />

            <Button
              title="Open Live Public Storefront"
              variant="secondary"
              onPress={() => navigation.navigate("BusinessDetail", { businessId: biz.id })}
            />
          </>
        ) : null}
      </View>

      {biz ? (
        <ShareCardModal
          visible={shareOpen}
          title={biz.name}
          subtitle={biz.categoryName}
          shareUrl={`https://stryt.in/business/${biz.id}`}
          onClose={() => setShareOpen(false)}
        />
      ) : null}
    </AppScreen>
  );
}

/* 4. BusinessProfileEditorScreen (/business/:id/manage/profile/edit) */
export function BusinessProfileEditorScreen({ route }: { route: any }) {
  const navigation = useNavigation<any>();
  const businessId = useBizId(route);
  const { showToast } = useApp();

  const { data: biz, loading } = useApi<Business | undefined>(
    () => (businessId ? businessService.get(businessId) : Promise.resolve(undefined)),
    [businessId],
  );

  const [name, setName] = useState("");
  const [desc, setDesc] = useState("");
  const [phone, setPhone] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [upiId, setUpiId] = useState("");
  const [address, setAddress] = useState("");
  const [city, setCity] = useState("");
  const [lat, setLat] = useState(0);
  const [lng, setLng] = useState(0);
  const [coverImage, setCoverImage] = useState("");
  const [pickerOpen, setPickerOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (biz) {
      setName(biz.name || "");
      setDesc(biz.description || "");
      setPhone(biz.phone || "");
      setWhatsapp(biz.whatsapp || "");
      setUpiId(biz.upiId || "");
      setAddress(biz.addressLine1 || "");
      setCity(biz.city || "");
      setLat(biz.lat || 0);
      setLng(biz.lng || 0);
      setCoverImage(biz.coverImage || "");
    }
  }, [biz]);

  const pickCover = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.8 });
    if (res.canceled || !res.assets[0]?.uri) return;
    try {
      const url = await uploadService.upload(res.assets[0].uri, "business-cover");
      setCoverImage(url);
    } catch {
      showToast("Cover upload failed");
    }
  };

  const save = async () => {
    if (!businessId || !name.trim()) {
      showToast("Shop name is required");
      return;
    }
    setSaving(true);
    try {
      await businessService.update(businessId, {
        name: name.trim(),
        description: desc.trim(),
        phone: phone.trim(),
        whatsapp: whatsapp.trim() || undefined,
        upiId: upiId.trim() || undefined,
        addressLine1: address.trim(),
        city: city.trim(),
        lat,
        lng,
        coverImage,
      });
      showToast("Shop profile saved");
      navigation.goBack();
    } catch (e: any) {
      showToast(e?.message || "Could not save profile");
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppScreen contentStyle={{ paddingBottom: spacing.xxxl }}>
      <AppHeader title="Edit Shop Profile" variant="dark" />
      <View style={styles.container}>
        {loading && !biz ? <LoadingView /> : null}
        <Card style={{ padding: spacing.md, gap: spacing.sm }}>
          <View style={styles.rowGap}>
            <Avatar uri={coverImage} name={name || "Shop"} size={56} />
            <Button title="Change Cover Photo" size="sm" variant="secondary" icon={<Camera size={15} color={colors.brand700} />} onPress={() => void pickCover()} />
          </View>
          <InputField label="Shop Name" value={name} onChangeText={setName} />
          <InputField label="About & Offerings" value={desc} onChangeText={setDesc} multiline numberOfLines={3} />
          <InputField label="Phone" value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
          <InputField label="WhatsApp (optional)" value={whatsapp} onChangeText={setWhatsapp} keyboardType="phone-pad" />
          <InputField label="Direct UPI ID" value={upiId} onChangeText={setUpiId} placeholder="e.g. shop@okicici" autoCapitalize="none" />
          <TouchableOpacity onPress={() => setPickerOpen(true)} style={styles.pinBar}>
            <MapPin size={16} color={colors.brand600} weight="fill" />
            <Text style={styles.pinBarText} numberOfLines={1}>
              {address || "Tap to pin shop location on map"}
            </Text>
          </TouchableOpacity>
          <InputField label="Street Address" value={address} onChangeText={setAddress} />
          <InputField label="City" value={city} onChangeText={setCity} />
          <Button title="Save Changes" loading={saving} onPress={() => void save()} />
        </Card>
      </View>

      <LocationPickerSheet
        visible={pickerOpen}
        initialLat={lat || undefined}
        initialLng={lng || undefined}
        initialAddress={address}
        onConfirm={(loc) => {
          setLat(loc.lat);
          setLng(loc.lng);
          setAddress(loc.address);
          setCity(loc.area);
        }}
        onClose={() => setPickerOpen(false)}
      />
    </AppScreen>
  );
}

/* 5. BusinessPortfolioScreen (/business/:id/manage/portfolio) */
export function BusinessPortfolioScreen({ route }: { route: any }) {
  const businessId = useBizId(route);
  const { showToast } = useApp();
  const [caption, setCaption] = useState("");
  const [viewerIndex, setViewerIndex] = useState<number | null>(null);
  const [uploading, setUploading] = useState(false);

  const { data: items, loading, reload } = useApi<PortfolioItem[]>(
    () => (businessId ? businessService.portfolioItems(businessId) : Promise.resolve([])),
    [businessId],
  );

  const addPhoto = async () => {
    if (!businessId) return;
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.85 });
    if (res.canceled || !res.assets[0]?.uri) return;
    setUploading(true);
    try {
      const url = await uploadService.upload(res.assets[0].uri, "portfolio");
      await businessService.addPortfolio(businessId, { url, caption: caption.trim() || "Work sample" });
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
    if (!businessId) return;
    Alert.alert("Remove portfolio photo?", "This removes it from your public Work tab.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Remove",
        style: "destructive",
        onPress: async () => {
          await businessService.deletePortfolio(businessId, id);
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
          <InputField label="Caption for next photo" value={caption} onChangeText={setCaption} placeholder="e.g. Custom bridal cake delivery" />
          <Button
            title="Add Portfolio Photo"
            loading={uploading}
            icon={<Plus size={16} color={colors.white} />}
            onPress={() => void addPhoto()}
          />
        </Card>

        {!loading && (items?.length ?? 0) === 0 ? (
          <EmptyState title="No portfolio shots yet" message="Add completed work photos to build buyer trust." />
        ) : (
          <View style={styles.photoGrid}>
            {(items ?? []).map((item, idx) => (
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
        photos={(items ?? []).map((i) => ({ uri: i.url, caption: i.caption }))}
        initialIndex={viewerIndex ?? 0}
        onClose={() => setViewerIndex(null)}
      />
    </AppScreen>
  );
}

/* 6. BroadcastRadiusScreen (/business/:id/manage/radius) */
export function BroadcastRadiusScreen({ route }: { route: any }) {
  const navigation = useNavigation<any>();
  const businessId = useBizId(route);
  const { showToast } = useApp();
  const [radiusKm, setRadiusKm] = useState(5);
  const [saving, setSaving] = useState(false);

  const { data: biz, loading, reload } = useApi<Business | undefined>(
    () => (businessId ? businessService.get(businessId) : Promise.resolve(undefined)),
    [businessId],
  );

  useEffect(() => {
    if (biz?.broadcastRadius) setRadiusKm(biz.broadcastRadius);
  }, [biz?.broadcastRadius]);

  const save = async () => {
    if (!businessId) return;
    setSaving(true);
    try {
      await businessService.update(businessId, { broadcastRadius: radiusKm });
      showToast(`Broadcast radius updated to ${radiusKm} km`);
      navigation.goBack();
    } catch (e: any) {
      showToast(e?.message || "Failed to save radius");
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppScreen refreshing={loading} onRefresh={reload} contentStyle={{ paddingBottom: spacing.xxxl }}>
      <AppHeader title="Broadcast Radius" subtitle="How far around your shop you appear" variant="dark" />
      <View style={styles.container}>
        {biz ? (
          <View style={{ gap: spacing.md }}>
            <MiniMapCard
              lat={biz.lat}
              lng={biz.lng}
              label={`${biz.name} (${radiusKm} km reach)`}
              radiusKm={radiusKm}
              height={230}
            />
            <Card style={{ padding: spacing.md, gap: spacing.md }}>
              <RadiusSelector value={radiusKm} onChange={setRadiusKm} />
              <Button title={`Save ${radiusKm} km Reach`} loading={saving} onPress={() => void save()} />
            </Card>
          </View>
        ) : null}
      </View>
    </AppScreen>
  );
}

/* 7. BusinessRequestsScreen (/business/:id/manage/requests) */
export function BusinessRequestsScreen({ route }: { route: any }) {
  const navigation = useNavigation<any>();
  const businessId = useBizId(route);

  const { data, loading, error, reload } = useApi(async () => {
    if (!businessId) return null;
    const biz = await businessService.get(businessId);
    const reqs = await requestService.feed({
      lat: biz?.lat || undefined,
      lng: biz?.lng || undefined,
      radiusKm: biz?.broadcastRadius || 5,
    });
    return { biz, requests: reqs.data };
  }, [businessId]);

  return (
    <AppScreen refreshing={loading} onRefresh={reload} contentStyle={{ paddingBottom: spacing.xxxl }}>
      <AppHeader title="Nearby Customer Asks" subtitle="Send quotes directly as your shop" variant="dark" />
      <View style={styles.container}>
        {loading && !data ? <LoadingView label="Searching nearby requests…" /> : null}
        {error ? <ErrorView message={error} onRetry={reload} /> : null}
        {!loading && (data?.requests.length ?? 0) === 0 ? (
          <EmptyState title="No open asks in your radius right now" message="Widen your broadcast radius to see more requests." />
        ) : (
          (data?.requests ?? []).map((req) => (
            <Card key={req.id} style={styles.itemCard} onPress={() => navigation.navigate("SubmitProposal", { requestId: req.id })}>
              <View style={styles.rowBetween}>
                <BadgePill label={req.categoryName || "Request"} tone="brand" />
                <Text style={styles.subText}>{req.distanceKm ? `${req.distanceKm.toFixed(1)} km` : req.area}</Text>
              </View>
              <Text style={[typography.h3, { marginTop: 4 }]}>{req.title}</Text>
              <Text style={styles.subText} numberOfLines={2}>
                {req.description}
              </Text>
              <Button
                title="Quote / Propose"
                size="sm"
                variant="secondary"
                style={{ marginTop: spacing.xs }}
                onPress={() => navigation.navigate("SubmitProposal", { requestId: req.id })}
              />
            </Card>
          ))
        )}
      </View>
    </AppScreen>
  );
}

/* 8. TeamMyDeliveriesScreen (/business/:id/manage/my-deliveries) */
export function TeamMyDeliveriesScreen({ route }: { route: any }) {
  const businessId = useBizId(route);
  const { showToast } = useApp();
  const { data: deliveries, loading, reload } = useApi(
    () => deliveryService.myDeliveries(),
    [businessId],
  );

  const scoped = (deliveries ?? []).filter((d) => !businessId || d.businessId === businessId);

  return (
    <AppScreen refreshing={loading} onRefresh={reload} contentStyle={{ paddingBottom: spacing.xxxl }}>
      <AppHeader title="My Team Deliveries" variant="delivery" />
      <View style={styles.container}>
        {scoped.length === 0 && !loading ? (
          <EmptyState title="No deliveries assigned to you for this shop" />
        ) : (
          scoped.map((d) => (
            <Card key={d.id} style={styles.itemCard}>
              <View style={styles.rowBetween}>
                <Text style={typography.h3}>{d.customerName}</Text>
                <BadgePill label={d.status} tone="brand" />
              </View>
              <Text style={styles.subText}>{d.deliveryAddressLine || d.customerArea}</Text>
              {d.status === "ASSIGNED" ? (
                <Button
                  title="Start Delivery Run"
                  size="sm"
                  style={{ marginTop: spacing.xs }}
                  onPress={async () => {
                    await deliveryService.updateStatus(d.id, "ON_THE_WAY");
                    showToast("Marked En Route");
                    reload();
                  }}
                />
              ) : null}
            </Card>
          ))
        )}
      </View>
    </AppScreen>
  );
}

/* 9. BusinessCommunityScreen (/business/:id/manage/community) */
export function BusinessCommunityScreen({ route }: { route: any }) {
  const navigation = useNavigation<any>();
  const businessId = useBizId(route);

  const { data: posts, loading, reload } = useApi(
    () => (businessId ? communityService.byAuthorRef("business", businessId) : Promise.resolve([])),
    [businessId],
  );

  return (
    <AppScreen refreshing={loading} onRefresh={reload} contentStyle={{ paddingBottom: spacing.xxxl }}>
      <AppHeader
        title="Shop Community Posts"
        variant="dark"
        right={<Button title="New Post" size="sm" onPress={() => navigation.navigate("CommunityCompose")} />}
      />
      <View style={styles.container}>
        {(posts?.length ?? 0) === 0 && !loading ? (
          <EmptyState
            title="No posts as this business yet"
            actionLabel="Share Shop Update"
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

export function unusedCatalogHelperCheck(item: CatalogItem) {
  return item.stockStatus;
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  container: { padding: spacing.lg, gap: spacing.sm },
  groupCard: { paddingHorizontal: spacing.md },
  hubRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.lineSoft,
  },
  hubIcon: {
    width: 36,
    height: 36,
    borderRadius: radii.md,
    backgroundColor: colors.brand50,
    alignItems: "center",
    justifyContent: "center",
  },
  hubTitle: { fontSize: 14.5, fontWeight: "700", color: colors.ink900 },
  subText: { fontSize: 12.5, color: colors.ink500, marginTop: 1 },
  rowGap: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  rowBetween: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.sm },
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


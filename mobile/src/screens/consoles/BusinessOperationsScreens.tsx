import React, { useCallback, useState } from "react";
import { Alert, Image, StyleSheet, Switch, Text, TouchableOpacity, View } from "react-native";
import * as ImagePicker from "expo-image-picker";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import {
  CalendarCheck,
  ChatCircleText,
  Clock,
  CurrencyInr,
  Gear,
  HouseLine,
  Megaphone,
  Package,
  Plus,
  Queue,
  SlidersHorizontal,
  Star,
  Storefront,
  Tag,
  Trash,
  Truck,
  Users,
  WarningCircle,
} from "phosphor-react-native";
import {
  AppHeader,
  AppScreen,
  BadgePill,
  Button,
  Card,
  ChipRow,
  EmptyState,
  ErrorView,
  InputField,
  LoadingView,
  SectionHeader,
} from "@/components/ui/AppPrimitives";
import { DeliveryLiveMapCard } from "@/components/ui/MiniMapCard";
import { AccountStatusBanner } from "@/components/ui/AccountStatusBanner";
import { BottomSheetModal } from "@/components/ui/ModalsAndSheets";
import { QuickDialSheet } from "@/components/ui/QuickDialSheet";
import { WeeklyHoursEditor } from "@/components/ui/WeeklyHoursEditor";
import { ConsoleActionTile, ConsoleBottomBar } from "@/components/ui/WebMatchedUI";
import { buildDialItems } from "@/core/lib/businessDial";
import { BUSINESS_PACKAGES, resolvePackage } from "@/core/lib/businessPackages";
import { DELIVERY_AGENT_ENABLED } from "@/core/lib/features";
import { hasSellerFeature } from "@/core/lib/sellerFeatures";
import { uploadService } from "@/core/services/core/uploadService";
import { appointmentService } from "@/core/services/engagement/appointmentService";
import { deliveryService } from "@/core/services/engagement/deliveryService";
import { slotBlockService } from "@/core/services/engagement/slotBlockService";
import { businessService } from "@/core/services/marketplace/businessService";
import { catalogService } from "@/core/services/marketplace/catalogService";
import type { AppointmentRecord, BlockedSlot, Business, CatalogItem } from "@/core/types";
import { navigateFromDeepLink } from "@/navigation/deepLinkRouter";
import { useApi } from "@/hooks/useApi";
import { useApp } from "@/store";
import { colors, radii, spacing, typography } from "@/theme/tokens";

function useResolvedBusinessId(route: any): string | null {
  const { activeContext, ownedBusinessIds } = useApp();
  return (
    route?.params?.businessId ??
    (activeContext.type === "business" ? activeContext.id : null) ??
    ownedBusinessIds[0] ??
    null
  );
}

/* ──────────────────────────────────────────────────────────────────────────
 * 1. BusinessHomeScreen
 * ────────────────────────────────────────────────────────────────────────── */

export function BusinessHomeScreen({ route, navigation }: { route: any; navigation: any }) {
  const businessId = useResolvedBusinessId(route);
  const { setContext, showToast, ownedBusinessIds } = useApp();
  const [quickDialOpen, setQuickDialOpen] = useState(false);

  const { data, loading, error, reload } = useApi(async () => {
    if (!businessId) return null;
    const [biz, analytics, queueState, appts, leads] = await Promise.all([
      businessService.get(businessId),
      businessService.analytics(businessId).catch(() => null),
      businessService.queueOwnerState(businessId).catch(() => null),
      appointmentService.listForTarget(businessId).catch(() => []),
      businessService.leads(businessId).catch(() => []),
    ]);
    return { biz, analytics, queueState, appts, leads };
  }, [businessId]);

  useFocusEffect(
    useCallback(() => {
      if (businessId) reload();
    }, [businessId, reload]),
  );

  if (!businessId) {
    return (
      <AppScreen>
        <AppHeader title="Business Console" />
        <EmptyState
          title="No business selected"
          message="Select or create a business first."
          action={<Button title="Open Business Hub" onPress={() => navigation.navigate("ManageHub")} />}
        />
      </AppScreen>
    );
  }

  const biz = data?.biz;
  const pkg = biz ? BUSINESS_PACKAGES[resolvePackage(biz)] : null;
  const pendingAppts = (data?.appts ?? []).filter((a) => a.status === "PENDING").length;
  const waitingQueue = data?.queueState?.waiting.length ?? 0;
  const openLeads = (data?.leads ?? []).filter((l) => !l.handled).length;

  const toggleOpenNow = async (open: boolean) => {
    if (!biz) return;
    try {
      await businessService.update(biz.id, { isOpenNow: open });
      showToast(open ? "Store marked OPEN" : "Store marked CLOSED");
      reload();
    } catch (e: any) {
      showToast(e?.message || "Failed to update store status");
    }
  };

  const tiles: {
    title: string;
    sub: string;
    tint: string;
    badge?: string;
    screen: string;
    icon: React.ReactNode;
    show?: boolean;
  }[] = [
    {
      title: pkg?.catalogNoun || "Catalog & Stock",
      sub: "Items, prices & stock alerts",
      tint: colors.brand50,
      badge: `${biz?.catalog?.length ?? 0}`,
      screen: "CatalogManager",
      icon: <Package size={20} color={colors.brand600} weight="duotone" />,
    },
    {
      title: "Bookings & Orders",
      sub: "Accept, slot & track work",
      tint: colors.blue50,
      badge: pendingAppts > 0 ? `${pendingAppts}` : undefined,
      screen: "BusinessAppointments",
      icon: <CalendarCheck size={20} color={colors.blue600} weight="duotone" />,
      show: hasSellerFeature(biz, "bookings", biz?.bookingsEnabled ?? true),
    },
    {
      title: "Live Walk-in Queue",
      sub: "Call next & manage line",
      tint: colors.pink50,
      badge: waitingQueue > 0 ? `${waitingQueue}` : undefined,
      screen: "QueueManager",
      icon: <Queue size={20} color={colors.pink600} weight="duotone" />,
      show: hasSellerFeature(
        biz,
        "queue",
        Boolean(
          data?.queueState?.hasEverUsedQueue ||
            biz?.fulfillmentCapabilities?.queue ||
            pkg?.console?.actions?.some((s) => s.id === "queue"),
        ),
      ),
    },
    {
      title: "Deliveries & Cash",
      sub: "Assign riders & settle cash",
      tint: colors.delivery50,
      screen: "BusinessDeliveries",
      icon: <Truck size={20} color={colors.delivery600} weight="duotone" />,
      show: hasSellerFeature(biz, "delivery", Boolean(biz?.deliveryEnabled)),
    },
    {
      title: "Payments & UPI",
      sub: "Confirm customer claims",
      tint: colors.green50,
      screen: "BusinessPayments",
      icon: <CurrencyInr size={20} color={colors.green600} weight="duotone" />,
    },
    {
      title: "Leads & Inbox",
      sub: "Local requests & reachouts",
      tint: colors.orange50,
      badge: openLeads > 0 ? `${openLeads}` : undefined,
      screen: "LeadsInbox",
      icon: <ChatCircleText size={20} color={colors.orange500} weight="duotone" />,
    },
    {
      title: "Bulk Deals",
      sub: "Tiered group campaigns",
      tint: colors.pink50,
      screen: "BulkDealsManager",
      icon: <Tag size={20} color={colors.pink600} weight="duotone" />,
      show: hasSellerFeature(biz, "bulk_deals", true),
    },
    {
      title: "PG Residents & Rent",
      sub: "Rooms, dues & tickets",
      tint: colors.blue50,
      screen: "PgResidentsManager",
      icon: <HouseLine size={20} color={colors.blue600} weight="duotone" />,
      show: hasSellerFeature(biz, "residents", biz?.packageKey === "stay"),
    },
    {
      title: "Public Q&A",
      sub: "Answer shopper questions",
      tint: colors.amber50,
      screen: "QnaManager",
      icon: <WarningCircle size={20} color={colors.amber600} weight="duotone" />,
    },
    {
      title: "Reviews & Replies",
      sub: "Ratings & owner replies",
      tint: colors.amber50,
      badge: biz ? `${biz.ratingAvg.toFixed(1)}★` : undefined,
      screen: "ReviewsManager",
      icon: <Star size={20} color={colors.amber500} weight="fill" />,
    },
    {
      title: "Low Stock Alerts",
      sub: "Out-of-stock replenishment",
      tint: colors.red50,
      screen: "InventoryAlerts",
      icon: <WarningCircle size={20} color={colors.red600} weight="duotone" />,
    },
    {
      title: "Hours & Closures",
      sub: "Weekly schedule & holidays",
      tint: colors.brand50,
      screen: "HoursEditor",
      icon: <Clock size={20} color={colors.brand600} weight="duotone" />,
    },
    {
      title: "Features & Modules",
      sub: "Toggle storefront tools",
      tint: colors.ink100,
      screen: "BusinessFeatures",
      icon: <SlidersHorizontal size={20} color={colors.ink700} weight="duotone" />,
    },
    {
      title: "Verification",
      sub: "KYC & verified shop badge",
      tint: colors.green50,
      badge: biz?.verificationStatus === "APPROVED" ? "Verified" : biz?.verificationStatus,
      screen: "VerificationCenter",
      icon: <Users size={20} color={colors.green600} weight="duotone" />,
    },
    {
      title: "Settings & Team",
      sub: "Storefront, UPI & staff access",
      tint: colors.ink100,
      screen: "BusinessSettings",
      icon: <Gear size={20} color={colors.ink700} weight="duotone" />,
    },
    {
      title: "Business Hub",
      sub: "Profile, radius, team & guides",
      tint: colors.brand50,
      screen: "BusinessHub",
      icon: <Storefront size={20} color={colors.brand600} weight="duotone" />,
    },
    {
      title: "Store & Portfolio",
      sub: "Gallery & storefront editor",
      tint: colors.pink50,
      screen: "BusinessStoreHub",
      icon: <Package size={20} color={colors.pink600} weight="duotone" />,
    },
    {
      title: "Nearby Requests",
      sub: "Send quotes in your radius",
      tint: colors.blue50,
      screen: "BusinessRequests",
      icon: <Megaphone size={20} color={colors.blue600} weight="duotone" />,
    },
  ];

  const visibleTiles = tiles.filter((t) => t.show !== false);
  const dialItems = biz
    ? buildDialItems({
        businessId: biz.id,
        base: `/business/${biz.id}/manage`,
        isOwner: ownedBusinessIds.includes(biz.id),
        hasScope: () => true,
        bookingsOn: hasSellerFeature(biz, "bookings", biz.bookingsEnabled ?? true),
        queueUsed: Boolean(data?.queueState?.hasEverUsedQueue || biz.fulfillmentCapabilities?.queue),
        queueWaiting: waitingQueue,
        deliveryOn: hasSellerFeature(biz, "delivery", Boolean(biz.deliveryEnabled)),
        deliveryEnabled: DELIVERY_AGENT_ENABLED,
        hasActiveDeliveries: false,
        storeLabel: pkg?.catalogNoun || "Catalog",
        residentsOn: hasSellerFeature(biz, "residents", biz.packageKey === "stay"),
        consoleOrder: pkg?.console?.actions?.map((a) => a.id) ?? ["bookings", "catalog", "payments"],
      })
    : [];

  return (
    <View style={styles.flex}>
      <AppScreen refreshing={loading} onRefresh={reload} contentStyle={{ paddingBottom: spacing.xxxl }}>
        <AppHeader
          title={biz?.name || "Business Console"}
          variant="dark"
          subtitle={biz ? `${biz.categoryName} · ${biz.status}` : undefined}
          right={
            <TouchableOpacity
              onPress={() => {
                setContext({ type: "customer", id: null, name: "Personal" });
                navigation.navigate("CustomerTabs");
              }}
            >
              <Text style={{ color: "#fff", fontWeight: "700", fontSize: 13 }}>Personal</Text>
            </TouchableOpacity>
          }
        />

        <View style={styles.container}>
          {loading && !biz ? <LoadingView label="Loading console…" /> : null}
          {error ? <ErrorView message={error} onRetry={reload} /> : null}

          {biz ? (
            <>
              <AccountStatusBanner
                entityType="BUSINESS"
                entityId={biz.id}
                status={biz.status}
                rejectionReason={biz.rejectionReason}
                onUpdated={reload}
              />
              <Card style={{ padding: spacing.lg, marginBottom: spacing.md }}>
                <View style={styles.rowBetween}>
                  <View style={styles.flex}>
                    <Text style={typography.h2}>{biz.isOpenNow ? "Accepting Customers" : "Currently Closed"}</Text>
                    <Text style={styles.subText}>Toggle public open status on STRYT</Text>
                  </View>
                  <Switch value={biz.isOpenNow} onValueChange={toggleOpenNow} trackColor={{ true: colors.green500 }} />
                </View>

                <View style={[styles.kpiGrid, { marginTop: spacing.md }]}>
                  <View style={styles.kpiCell}>
                    <Text style={typography.h2}>{data?.analytics?.views ?? biz.viewCount ?? 0}</Text>
                    <Text style={styles.subText}>Views</Text>
                  </View>
                  <View style={styles.kpiCell}>
                    <Text style={typography.h2}>{pendingAppts}</Text>
                    <Text style={styles.subText}>Pending Orders</Text>
                  </View>
                  <View style={styles.kpiCell}>
                    <Text style={typography.h2}>{waitingQueue}</Text>
                    <Text style={styles.subText}>In Queue</Text>
                  </View>
                </View>
              </Card>

              <View style={{ flexDirection: "row", gap: spacing.sm, marginBottom: spacing.lg }}>
                <Button
                  title="View Public Page"
                  size="sm"
                  variant="secondary"
                  style={styles.flex}
                  onPress={() => navigation.navigate("BusinessDetail", { businessId: biz.id })}
                />
                <Button
                  title="Shop Inbox"
                  size="sm"
                  variant="secondary"
                  icon={<Megaphone size={14} color={colors.brand600} />}
                  style={styles.flex}
                  onPress={() => navigation.navigate("ConversationList", { scope: "BUSINESS", entityId: biz.id })}
                />
              </View>

              <SectionHeader title="Console Tools" />
              <View style={[styles.tileGrid, { marginTop: spacing.xs }]}>
                {visibleTiles.map((t) => (
                  <ConsoleActionTile
                    key={t.screen}
                    icon={t.icon}
                    label={t.title}
                    sub={t.sub}
                    tint={t.tint}
                    badge={t.badge}
                    onPress={() => navigation.navigate(t.screen, { businessId: biz.id })}
                  />
                ))}
              </View>
            </>
          ) : null}
        </View>
      </AppScreen>

      {biz ? (
        <ConsoleBottomBar
          active="home"
          onPressDashboard={() => navigation.navigate("ManageDashboard", { businessId: biz.id })}
          onPressHome={() => setQuickDialOpen(true)}
          onPressPersonal={() => {
            setContext({ type: "customer", id: null, name: "Personal" });
            navigation.navigate("CustomerTabs");
          }}
        />
      ) : null}

      <QuickDialSheet
        visible={quickDialOpen}
        items={dialItems}
        onSelect={(item) => {
          navigateFromDeepLink(navigation, item.to);
        }}
        onClose={() => setQuickDialOpen(false)}
      />
    </View>
  );
}

/* ──────────────────────────────────────────────────────────────────────────
 * 2. ManageDashboardScreen
 * ────────────────────────────────────────────────────────────────────────── */

export function ManageDashboardScreen({ route }: { route: any }) {
  const navigation = useNavigation<any>();
  const { setContext } = useApp();
  const businessId = useResolvedBusinessId(route);
  const [checklistHidden, setChecklistHidden] = useState(false);
  const { data, loading, error, reload } = useApi(async () => {
    if (!businessId) return null;
    const [biz, analytics] = await Promise.all([
      businessService.get(businessId),
      businessService.analytics(businessId),
    ]);
    return { biz, analytics };
  }, [businessId]);

  const seriesMax = (arr: number[]) => Math.max(1, ...arr);
  const setupSteps = data?.biz
    ? [
        { label: "Upload shop cover photo", done: Boolean(data.biz.coverImage), screen: "BusinessProfileEditor" },
        { label: "Add catalog or service items", done: (data.biz.catalog?.length ?? 0) > 0, screen: "CatalogManager" },
        { label: "Configure Direct UPI ID", done: Boolean(data.biz.upiId), screen: "BusinessProfileEditor" },
        { label: "Submit verification (KYC)", done: data.biz.verificationStatus === "APPROVED", screen: "VerificationCenter" },
      ]
    : [];
  const remainingSteps = setupSteps.filter((s) => !s.done);

  return (
    <View style={styles.flex}>
      <AppScreen refreshing={loading} onRefresh={reload} contentStyle={{ paddingBottom: spacing.xxxl }}>
        <AppHeader title="Business Analytics" variant="dark" />
        <View style={styles.container}>
          {loading && !data ? <LoadingView label="Loading analytics…" /> : null}
          {error ? <ErrorView message={error} onRetry={reload} /> : null}
          {data ? (
            <>
              {data.biz ? (
                <AccountStatusBanner
                  entityType="BUSINESS"
                  entityId={data.biz.id}
                  status={data.biz.status}
                  rejectionReason={data.biz.rejectionReason}
                  onUpdated={reload}
                />
              ) : null}
              {!checklistHidden && remainingSteps.length > 0 ? (
                <Card style={{ padding: spacing.md, marginBottom: spacing.md, backgroundColor: colors.brand50, borderColor: colors.brand200 }}>
                  <View style={styles.rowBetween}>
                    <Text style={typography.h3}>Setup Checklist ({setupSteps.length - remainingSteps.length}/{setupSteps.length})</Text>
                    <TouchableOpacity onPress={() => setChecklistHidden(true)}>
                      <Text style={{ fontSize: 12, fontWeight: "700", color: colors.brand700 }}>Dismiss</Text>
                    </TouchableOpacity>
                  </View>
                  <View style={{ gap: 6, marginTop: spacing.xs }}>
                    {remainingSteps.map((s) => (
                      <TouchableOpacity
                        key={s.label}
                        onPress={() => navigation.navigate(s.screen, { businessId })}
                        style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingVertical: 4 }}
                      >
                        <Text style={typography.small}>• {s.label}</Text>
                        <Text style={{ fontSize: 12, fontWeight: "700", color: colors.brand600 }}>Fix ›</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </Card>
              ) : null}
              <Card style={{ padding: spacing.lg, marginBottom: spacing.md }}>
                <Text style={typography.h2}>{data.biz?.name}</Text>
                <View style={[styles.kpiGrid, { marginTop: spacing.md }]}>
                  <View style={styles.kpiCell}>
                    <Text style={typography.h1}>{data.analytics.views}</Text>
                    <Text style={styles.subText}>Profile Views</Text>
                  </View>
                  <View style={styles.kpiCell}>
                    <Text style={typography.h1}>{data.analytics.calls}</Text>
                    <Text style={styles.subText}>Calls</Text>
                  </View>
                  <View style={styles.kpiCell}>
                    <Text style={typography.h1}>{data.analytics.directions}</Text>
                    <Text style={styles.subText}>Directions</Text>
                  </View>
                  <View style={styles.kpiCell}>
                    <Text style={typography.h1}>{data.analytics.reviews}</Text>
                    <Text style={styles.subText}>Reviews</Text>
                  </View>
                </View>
              </Card>

              <Card style={{ padding: spacing.lg }}>
                <Text style={typography.h3}>7-Day Views Trend</Text>
                <View style={styles.barChartRow}>
                  {data.analytics.viewsSeries.map((val, idx) => (
                    <View key={idx} style={styles.barCol}>
                      <View
                        style={[
                          styles.barFill,
                          { height: Math.max(6, Math.round((val / seriesMax(data.analytics.viewsSeries)) * 70)) },
                        ]}
                      />
                      <Text style={styles.barLabel}>{val}</Text>
                    </View>
                  ))}
                </View>
              </Card>
            </>
          ) : null}
        </View>
      </AppScreen>
      <ConsoleBottomBar
        active="dashboard"
        onPressDashboard={() => {}}
        onPressHome={() => navigation.navigate("BusinessHome", { businessId })}
        onPressPersonal={() => {
          setContext({ type: "customer", id: null, name: "Personal" });
          navigation.navigate("CustomerTabs");
        }}
      />
    </View>
  );
}

/* ──────────────────────────────────────────────────────────────────────────
 * 3. CatalogManagerScreen
 * ────────────────────────────────────────────────────────────────────────── */

export function CatalogManagerScreen({ route }: { route: any }) {
  const businessId = useResolvedBusinessId(route);
  const { showToast } = useApp();
  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<CatalogItem | null>(null);
  const [name, setName] = useState("");
  const [desc, setDesc] = useState("");
  const [price, setPrice] = useState("");
  const [image, setImage] = useState("");
  const [stockCount, setStockCount] = useState("");
  const [finite, setFinite] = useState(false);
  const [saving, setSaving] = useState(false);

  const { data: biz, loading, error, reload } = useApi<Business | undefined>(
    () => (businessId ? businessService.get(businessId) : Promise.resolve(undefined)),
    [businessId],
  );

  const openEditor = (item?: CatalogItem) => {
    setEditingItem(item ?? null);
    setName(item?.name ?? "");
    setDesc(item?.description ?? "");
    setPrice(item ? String(item.price) : "");
    setImage(item?.image ?? "");
    setFinite(item?.inventoryType === "FINITE");
    setStockCount(item?.quantity != null ? String(item.quantity) : "10");
    setModalOpen(true);
  };

  const pickPhoto = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return;
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.78 });
    if (res.canceled || !res.assets?.[0]?.uri) return;
    try {
      const url = await uploadService.upload(
        { uri: res.assets[0].uri, type: res.assets[0].mimeType || "image/jpeg", name: "item.jpg" },
        "catalog",
      );
      setImage(url);
    } catch (e: any) {
      showToast(e?.message || "Photo upload failed");
    }
  };

  const saveItem = async () => {
    if (!businessId || !name.trim()) {
      showToast("Item name is required");
      return;
    }
    setSaving(true);
    try {
      const payload: Partial<CatalogItem> = {
        name: name.trim(),
        description: desc.trim(),
        price: Number(price) || 0,
        image: image || undefined,
        inventoryType: finite ? "FINITE" : "INFINITE",
        quantity: finite ? Number(stockCount) || 0 : null,
        stockStatus: finite && Number(stockCount) <= 0 ? "OUT_OF_STOCK" : "IN_STOCK",
      };
      if (editingItem) {
        await businessService.updateCatalogItem(businessId, editingItem.id, payload);
        showToast("Item updated");
      } else {
        await businessService.addCatalogItem(businessId, payload);
        showToast("Item added");
      }
      setModalOpen(false);
      reload();
    } catch (e: any) {
      showToast(e?.message || "Failed to save item");
    } finally {
      setSaving(false);
    }
  };

  const deleteItem = (item: CatalogItem) => {
    if (!businessId) return;
    Alert.alert("Delete item?", `Remove ${item.name} from your catalog?`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: async () => {
          await businessService.deleteCatalogItem(businessId, item.id);
          showToast("Removed");
          reload();
        },
      },
    ]);
  };

  return (
    <AppScreen refreshing={loading} onRefresh={reload} contentStyle={{ paddingBottom: spacing.xxxl }}>
      <AppHeader
        title="Catalog & Stock"
        variant="dark"
        right={
          <TouchableOpacity onPress={() => openEditor()} hitSlop={8}>
            <Plus size={22} color="#fff" weight="bold" />
          </TouchableOpacity>
        }
      />

      <View style={styles.container}>
        <Button title="Add Product / Service" onPress={() => openEditor()} style={{ marginBottom: spacing.md }} />
        {loading && !biz ? <LoadingView label="Loading catalog…" /> : null}
        {error ? <ErrorView message={error} onRetry={reload} /> : null}

        {(biz?.catalog ?? []).length === 0 && !loading ? (
          <EmptyState
            icon={<Package size={30} color={colors.ink400} />}
            title="Catalog is empty"
            message="Add items, dishes, rooms, or services customers can view and order."
          />
        ) : null}

        {(biz?.catalog ?? []).map((item) => (
          <Card key={item.id} style={styles.itemCard}>
            <View style={styles.rowStart}>
              {item.image ? <Image source={{ uri: item.image }} style={styles.thumb} /> : null}
              <View style={styles.flex}>
                <Text style={typography.h3}>{item.name}</Text>
                <Text style={styles.subText}>₹{item.price} · {item.stockStatus}</Text>
                {item.inventoryType === "FINITE" ? (
                  <Text style={styles.subText}>Stock remaining: {item.quantity ?? 0}</Text>
                ) : null}
              </View>
            </View>
            <View style={[styles.rowStart, { marginTop: spacing.sm }]}>
              {item.inventoryType === "FINITE" ? (
                <>
                  <Button
                    title="-1"
                    size="sm"
                    variant="secondary"
                    onPress={async () => {
                      await catalogService.adjustQuantity(item.id, -1);
                      reload();
                    }}
                  />
                  <Button
                    title="+1"
                    size="sm"
                    variant="secondary"
                    onPress={async () => {
                      await catalogService.adjustQuantity(item.id, 1);
                      reload();
                    }}
                  />
                </>
              ) : null}
              <Button title="Edit" size="sm" variant="secondary" onPress={() => openEditor(item)} />
              <Button title="Delete" size="sm" variant="ghost" onPress={() => deleteItem(item)} />
            </View>
          </Card>
        ))}
      </View>

      <BottomSheetModal
        visible={modalOpen}
        title={editingItem ? "Edit Item" : "New Catalog Item"}
        onClose={() => setModalOpen(false)}
      >
        <View style={{ gap: spacing.md }}>
          <InputField label="Name" value={name} onChangeText={setName} />
          <InputField label="Description" value={desc} onChangeText={setDesc} multiline />
          <InputField label="Price (₹)" value={price} onChangeText={setPrice} keyboardType="number-pad" />
          <View style={styles.rowBetween}>
            <Text style={typography.h3}>Track finite inventory count</Text>
            <Switch value={finite} onValueChange={setFinite} trackColor={{ true: colors.brand500 }} />
          </View>
          {finite ? (
            <InputField label="Available Quantity" value={stockCount} onChangeText={setStockCount} keyboardType="number-pad" />
          ) : null}
          <Button title={image ? "Change Image" : "Upload Photo"} variant="secondary" onPress={pickPhoto} />
          <Button title="Save Item" loading={saving} onPress={saveItem} />
        </View>
      </BottomSheetModal>
    </AppScreen>
  );
}

/* ──────────────────────────────────────────────────────────────────────────
 * 4. InventoryAlertsScreen
 * ────────────────────────────────────────────────────────────────────────── */

export function InventoryAlertsScreen({ route }: { route: any }) {
  const businessId = useResolvedBusinessId(route);
  const { showToast } = useApp();
  const { data: biz, loading, error, reload } = useApi<Business | undefined>(
    () => (businessId ? businessService.get(businessId) : Promise.resolve(undefined)),
    [businessId],
  );

  const tracked = (biz?.catalog ?? []).filter(
    (c) => c.inventoryType === "FINITE" || c.stockStatus !== "IN_STOCK",
  );

  return (
    <AppScreen refreshing={loading} onRefresh={reload} contentStyle={{ paddingBottom: spacing.xxxl }}>
      <AppHeader title="Stock & Inventory Alerts" variant="dark" />
      <View style={styles.container}>
        {loading && !biz ? <LoadingView label="Checking stock levels…" /> : null}
        {error ? <ErrorView message={error} onRetry={reload} /> : null}
        {tracked.length === 0 && !loading ? (
          <EmptyState
            icon={<Package size={30} color={colors.green500} />}
            title="All stocked up"
            message="Enable finite stock tracking on catalog items to monitor low quantities here."
          />
        ) : (
          tracked.map((item) => (
            <Card key={item.id} style={styles.itemCard}>
              <View style={styles.rowBetween}>
                <View style={styles.flex}>
                  <Text style={typography.h3}>{item.name}</Text>
                  <Text style={styles.subText}>
                    Qty: {item.quantity ?? "—"} · Status: {item.stockStatus}
                  </Text>
                </View>
                <BadgePill
                  label={(item.quantity ?? 0) <= 3 || item.stockStatus === "OUT_OF_STOCK" ? "LOW / OUT" : "OK"}
                  tone={(item.quantity ?? 0) <= 3 || item.stockStatus === "OUT_OF_STOCK" ? "warning" : "success"}
                />
              </View>
              {item.inventoryType === "FINITE" ? (
                <View style={[styles.rowStart, { marginTop: spacing.sm }]}>
                  <Button
                    title="+5 Restock"
                    size="sm"
                    variant="secondary"
                    onPress={async () => {
                      await catalogService.adjustQuantity(item.id, 5);
                      showToast("Added 5 units");
                      reload();
                    }}
                  />
                  <Button
                    title="+10 Restock"
                    size="sm"
                    variant="secondary"
                    onPress={async () => {
                      await catalogService.adjustQuantity(item.id, 10);
                      showToast("Added 10 units");
                      reload();
                    }}
                  />
                </View>
              ) : null}
            </Card>
          ))
        )}
      </View>
    </AppScreen>
  );
}

/* ──────────────────────────────────────────────────────────────────────────
 * 5. HoursEditorScreen
 * ────────────────────────────────────────────────────────────────────────── */

export function HoursEditorScreen({ route, navigation }: { route: any; navigation: any }) {
  const businessId = useResolvedBusinessId(route);
  const { showToast } = useApp();
  const { data: biz, loading, reload } = useApi<Business | undefined>(
    () => (businessId ? businessService.get(businessId) : Promise.resolve(undefined)),
    [businessId],
  );
  const [hours, setHours] = useState("9:00 AM - 9:00 PM");
  const [isOpen, setIsOpen] = useState(true);
  const [saving, setSaving] = useState(false);

  React.useEffect(() => {
    if (biz) {
      setHours(biz.hours || "9:00 AM - 9:00 PM");
      setIsOpen(biz.isOpenNow);
    }
  }, [biz]);

  const save = async (nextHours?: string) => {
    if (!businessId) return;
    setSaving(true);
    try {
      await businessService.update(businessId, { hours: (nextHours ?? hours).trim(), isOpenNow: isOpen });
      showToast("Weekly hours & status saved");
      navigation.goBack();
    } catch (e: any) {
      showToast(e?.message || "Failed to save hours");
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppScreen refreshing={loading} onRefresh={reload} contentStyle={{ paddingBottom: spacing.xxxl }}>
      <AppHeader title="Hours & Slot Schedule" variant="dark" />
      <View style={styles.container}>
        <Card style={{ padding: spacing.lg, gap: spacing.md }}>
          <View style={styles.rowBetween}>
            <Text style={typography.h3}>Currently Open Now</Text>
            <Switch value={isOpen} onValueChange={setIsOpen} trackColor={{ true: colors.green500 }} />
          </View>
          <WeeklyHoursEditor
            key={biz?.id || "init"}
            value={biz?.hours || hours}
            onChange={setHours}
            saving={saving}
            onSave={(serialized) => save(serialized)}
          />
        </Card>
      </View>
    </AppScreen>
  );
}

/* ──────────────────────────────────────────────────────────────────────────
 * 6. QueueManagerScreen
 * ────────────────────────────────────────────────────────────────────────── */

export function QueueManagerScreen({ route }: { route: any }) {
  const businessId = useResolvedBusinessId(route);
  const { showToast } = useApp();
  const [walkInName, setWalkInName] = useState("");
  const [walkInParty, setWalkInParty] = useState("1 person");
  const [avgMin, setAvgMin] = useState("8");

  const { data: qState, loading, error, reload } = useApi(
    () => (businessId ? businessService.queueOwnerState(businessId) : Promise.resolve(null)),
    [businessId],
  );

  React.useEffect(() => {
    if (qState) setAvgMin(String(qState.avgServiceMin || 8));
  }, [qState]);

  const runQ = async (fn: () => Promise<any>, okMsg: string) => {
    try {
      await fn();
      showToast(okMsg);
      reload();
    } catch (e: any) {
      showToast(e?.message || "Queue action failed");
    }
  };

  return (
    <AppScreen refreshing={loading} onRefresh={reload} contentStyle={{ paddingBottom: spacing.xxxl }}>
      <AppHeader title="Live Queue Manager" variant="dark" />
      <View style={styles.container}>
        {loading && !qState ? <LoadingView label="Loading queue…" /> : null}
        {error ? <ErrorView message={error} onRetry={reload} /> : null}

        {businessId && qState ? (
          <>
            <Card style={{ padding: spacing.lg, gap: spacing.md, marginBottom: spacing.md }}>
              <View style={styles.rowBetween}>
                <Text style={typography.h3}>Queue Open for Joining</Text>
                <Switch
                  value={qState.isOpen}
                  onValueChange={(v) =>
                    runQ(
                      () => businessService.setQueueSettings(businessId, { isOpen: v, avgServiceMin: Number(avgMin) || 8 }),
                      v ? "Queue opened" : "Queue paused",
                    )
                  }
                  trackColor={{ true: colors.green500 }}
                />
              </View>
              <View style={styles.rowStart}>
                <View style={styles.flex}>
                  <InputField label="Avg minutes per customer" value={avgMin} onChangeText={setAvgMin} keyboardType="number-pad" />
                </View>
                <Button
                  title="Update"
                  size="sm"
                  variant="secondary"
                  style={{ marginTop: 20 }}
                  onPress={() =>
                    runQ(
                      () => businessService.setQueueSettings(businessId, { avgServiceMin: Number(avgMin) || 8 }),
                      "Updated estimate",
                    )
                  }
                />
              </View>

              <Button
                title={`Call Next (${qState.waiting.length} waiting)`}
                disabled={qState.waiting.length === 0}
                onPress={() => runQ(() => businessService.callNextToken(businessId), "Called next token!")}
              />
            </Card>

            <Card style={{ padding: spacing.md, gap: spacing.sm, marginBottom: spacing.lg }}>
              <Text style={typography.h3}>Add Walk-in Customer</Text>
              <InputField placeholder="Customer name" value={walkInName} onChangeText={setWalkInName} />
              <InputField placeholder="Party size (e.g. 2 people)" value={walkInParty} onChangeText={setWalkInParty} />
              <Button
                title="Add to Queue"
                size="sm"
                variant="secondary"
                onPress={() => {
                  if (!walkInName.trim()) return;
                  runQ(async () => {
                    await businessService.createWalkInQueueToken(businessId, walkInName.trim(), walkInParty.trim() || "1 person");
                    setWalkInName("");
                  }, "Added walk-in token");
                }}
              />
            </Card>

            <SectionHeader title={`Called Now (${qState.called.length})`} />
            {qState.called.map((t) => (
              <Card key={t.id} style={styles.itemCard}>
                <View style={styles.rowBetween}>
                  <View>
                    <Text style={typography.h3}>{t.name}</Text>
                    <Text style={styles.subText}>{t.partySize}</Text>
                  </View>
                  <BadgePill label="CALLED" tone="success" />
                </View>
                <View style={[styles.rowStart, { marginTop: spacing.sm, flexWrap: "wrap" }]}>
                  {!t.arrivedAt ? (
                    <Button title="Arrived" size="sm" variant="secondary" onPress={() => runQ(() => businessService.markArrived(t.id), "Marked arrived")} />
                  ) : null}
                  <Button title="Mark Served" size="sm" onPress={() => runQ(() => businessService.serveToken(t.id), "Token served")} />
                  {t.paymentStatus === "PENDING_CONFIRM" ? (
                    <Button title="Confirm Pay" size="sm" variant="secondary" onPress={() => runQ(() => businessService.confirmQueuePayment(t.id), "Payment confirmed")} />
                  ) : null}
                  <Button title="No-Show" size="sm" variant="ghost" onPress={() => runQ(() => businessService.removeNoShowToken(t.id), "Removed no-show")} />
                </View>
              </Card>
            ))}

            <SectionHeader title={`Waiting (${qState.waiting.length})`} style={{ marginTop: spacing.md }} />
            {qState.waiting.map((t, i) => (
              <Card key={t.id} style={styles.itemCard}>
                <View style={styles.rowBetween}>
                  <View>
                    <Text style={typography.h3}>#{i + 1} · {t.name}</Text>
                    <Text style={styles.subText}>{t.partySize}</Text>
                  </View>
                  <Button title="Call Now" size="sm" variant="secondary" onPress={() => runQ(() => businessService.callSpecificToken(t.id), `Called ${t.name}`)} />
                </View>
              </Card>
            ))}
          </>
        ) : null}
      </View>
    </AppScreen>
  );
}

/* ──────────────────────────────────────────────────────────────────────────
 * 7. BusinessAppointmentsScreen
 * ────────────────────────────────────────────────────────────────────────── */

export function BusinessAppointmentsScreen({ route }: { route: any }) {
  const businessId = useResolvedBusinessId(route);
  const { showToast } = useApp();
  const [tab, setTab] = useState<"PENDING" | "ACTIVE" | "PAST">("PENDING");
  const [selectedDay, setSelectedDay] = useState<string>("ALL");
  const [walkInOpen, setWalkInOpen] = useState(false);
  const [walkName, setWalkName] = useState("");
  const [walkPhone, setWalkPhone] = useState("");
  const [walkServiceName, setWalkServiceName] = useState("");
  const [walkPrice, setWalkPrice] = useState("");
  const [blockOpen, setBlockOpen] = useState(false);
  const [blockTime, setBlockTime] = useState("");
  const [blockReason, setBlockReason] = useState("");

  const { data: bundle, loading, error, reload } = useApi(async () => {
    if (!businessId) return { biz: undefined, appts: [] as AppointmentRecord[], blocks: [] as BlockedSlot[] };
    const [biz, appts, blocks] = await Promise.all([
      businessService.get(businessId).catch(() => undefined),
      appointmentService.listForTarget(businessId),
      slotBlockService.list(businessId).catch(() => []),
    ]);
    return { biz, appts, blocks };
  }, [businessId]);

  const appts = bundle?.appts;
  const blocks = bundle?.blocks ?? [];

  const runAppt = async (fn: () => Promise<any>, okMsg: string) => {
    try {
      await fn();
      showToast(okMsg);
      reload();
    } catch (e: any) {
      showToast(e?.message || "Update failed");
    }
  };

  const todayIso = new Date().toISOString().slice(0, 10);
  const tomorrowIso = new Date(Date.now() + 86400_000).toISOString().slice(0, 10);

  const list = (appts ?? []).filter((a) => {
    const tabOk =
      tab === "PENDING"
        ? a.status === "PENDING"
        : tab === "ACTIVE"
          ? a.status === "ACCEPTED"
          : a.status === "COMPLETED" || a.status === "CANCELLED" || a.status === "REJECTED" || a.status === "NO_SHOW";
    if (!tabOk) return false;
    if (selectedDay === "TODAY") return a.scheduledForISO.startsWith(todayIso) || a.dateLabel === "Today";
    if (selectedDay === "TOMORROW") return a.scheduledForISO.startsWith(tomorrowIso) || a.dateLabel === "Tomorrow";
    return true;
  });

  const handleAddWalkIn = async () => {
    if (!businessId || !walkName.trim()) {
      showToast("Enter customer name");
      return;
    }
    await runAppt(
      () =>
        appointmentService.createWalkIn({
          targetId: businessId,
          targetType: "BUSINESS",
          targetName: bundle?.biz?.name || "Business",
          customerName: walkName.trim(),
          customerPhone: walkPhone.trim() || undefined,
          scheduledForISO: new Date().toISOString(),
          dateLabel: "Today",
          timeLabel: "Walk-in",
          packageName: walkServiceName.trim() || "Walk-in counter visit",
          packagePrice: Number(walkPrice) || undefined,
        }),
      "Walk-in booking recorded",
    );
    setWalkName("");
    setWalkPhone("");
    setWalkServiceName("");
    setWalkPrice("");
    setWalkInOpen(false);
  };

  const handleBlockSlot = async () => {
    if (!businessId) return;
    await runAppt(
      () => slotBlockService.blockDate(businessId, "BUSINESS", todayIso, blockTime.trim() || null, blockReason.trim() || "Owner block"),
      blockTime.trim() ? `Blocked ${blockTime.trim()} today` : "Blocked remaining slots today",
    );
    setBlockTime("");
    setBlockReason("");
    setBlockOpen(false);
  };

  return (
    <AppScreen refreshing={loading} onRefresh={reload} contentStyle={{ paddingBottom: spacing.xxxl }}>
      <AppHeader
        title="Bookings & Orders"
        variant="dark"
        right={
          <Button title="+ Walk-in" size="sm" onPress={() => setWalkInOpen(true)} />
        }
      />
      <View style={styles.container}>
        <ChipRow
          options={[
            { value: "PENDING", label: "Pending" },
            { value: "ACTIVE", label: "Active" },
            { value: "PAST", label: "Past" },
          ]}
          value={tab}
          onChange={setTab}
          style={{ marginBottom: spacing.xs }}
        />

        <View style={[styles.rowBetween, { marginBottom: spacing.md }]}>
          <ChipRow
            options={[
              { value: "ALL", label: "All dates" },
              { value: "TODAY", label: "Today" },
              { value: "TOMORROW", label: "Tomorrow" },
            ]}
            value={selectedDay}
            onChange={setSelectedDay}
          />
          <Button title={`Blocks (${blocks.length})`} size="sm" variant="secondary" onPress={() => setBlockOpen(true)} />
        </View>

        {loading && !appts ? <LoadingView label="Loading orders…" /> : null}
        {error ? <ErrorView message={error} onRetry={reload} /> : null}

        {list.length === 0 && !loading ? (
          <EmptyState icon={<CalendarCheck size={30} color={colors.ink400} />} title={`No ${tab.toLowerCase()} bookings`} />
        ) : null}

        {list.map((a) => (
          <Card key={a.id} style={styles.itemCard}>
            <View style={styles.rowBetween}>
              <Text style={typography.h3}>{a.customerName || a.customerAlias || "Customer"}</Text>
              <BadgePill label={a.status} tone={a.status === "ACCEPTED" ? "success" : a.status === "PENDING" ? "warning" : "neutral"} />
            </View>
            <Text style={styles.subText}>
              {a.dateLabel} at {a.timeLabel} · {a.fulfillmentType || "IN_STORE"}
            </Text>
            {a.packageName ? <Text style={styles.subText}>{a.packageName} · ₹{a.packagePrice ?? a.paymentAmount ?? 0}</Text> : null}
            {a.deliveryAddressLine ? <Text style={styles.subText}>Delivery: {a.deliveryAddressLine}</Text> : null}

            <View style={[styles.rowStart, { marginTop: spacing.sm, flexWrap: "wrap" }]}>
              {a.status === "PENDING" ? (
                <>
                  <Button
                    title="Accept"
                    size="sm"
                    onPress={() =>
                      runAppt(
                        () =>
                          a.fulfillmentType === "DELIVERY"
                            ? appointmentService.acceptWithEta(a.id, "30-45 min")
                            : appointmentService.updateStatus(a.id, "ACCEPTED"),
                        "Booking accepted",
                      )
                    }
                  />
                  <Button title="Decline" size="sm" variant="secondary" onPress={() => runAppt(() => appointmentService.updateStatus(a.id, "REJECTED"), "Declined")} />
                </>
              ) : null}

              {a.status === "ACCEPTED" ? (
                <>
                  {a.fulfillmentType === "DELIVERY" && !a.readyAt ? (
                    <Button title="Mark Packed" size="sm" variant="secondary" onPress={() => runAppt(() => deliveryService.markOrderReady(a.id), "Order marked ready for rider")} />
                  ) : null}
                  <Button title="Complete" size="sm" onPress={() => runAppt(() => appointmentService.updateStatus(a.id, "COMPLETED"), "Marked completed")} />
                </>
              ) : null}

              {a.paymentStatus === "PENDING_CONFIRM" ? (
                <>
                  <Button title="Confirm Paid" size="sm" variant="secondary" onPress={() => runAppt(() => appointmentService.confirmPayment(a.id), "Payment confirmed")} />
                  <Button title="Reject Pay" size="sm" variant="ghost" onPress={() => runAppt(() => appointmentService.rejectPaymentClaim(a.id), "Claim rejected")} />
                </>
              ) : null}
            </View>
          </Card>
        ))}
      </View>

      <BottomSheetModal visible={walkInOpen} title="Record Walk-in Booking" onClose={() => setWalkInOpen(false)}>
        <View style={{ gap: spacing.sm }}>
          <InputField label="Customer Name" value={walkName} onChangeText={setWalkName} />
          <InputField label="Phone (optional)" value={walkPhone} onChangeText={setWalkPhone} keyboardType="phone-pad" />
          <InputField label="Service / Package" value={walkServiceName} onChangeText={setWalkServiceName} placeholder="e.g. Haircut" />
          <InputField label="Amount (₹, optional)" value={walkPrice} onChangeText={setWalkPrice} keyboardType="number-pad" />
          <Button title="Save Walk-in" onPress={() => void handleAddWalkIn()} />
        </View>
      </BottomSheetModal>

      <BottomSheetModal visible={blockOpen} title="Blocked Slots" subtitle="Prevent customer bookings during breaks or closures" onClose={() => setBlockOpen(false)}>
        <View style={{ gap: spacing.sm }}>
          <InputField label="Time label (leave empty for whole day)" value={blockTime} onChangeText={setBlockTime} placeholder="e.g. 02:00 PM" />
          <InputField label="Reason (optional)" value={blockReason} onChangeText={setBlockReason} placeholder="Lunch break / Maintenance" />
          <Button title="Block Slot Today" onPress={() => void handleBlockSlot()} />
          {blocks.map((b) => (
            <View key={b.id} style={[styles.rowBetween, { paddingVertical: 6 }]}>
              <Text style={styles.subText}>
                {b.date || "Recurring"} · {b.timeLabel || "Whole day"} ({b.reason || "Blocked"})
              </Text>
              <Button
                title="Unblock"
                size="sm"
                variant="ghost"
                icon={<Trash size={14} color={colors.red600} />}
                onPress={() => runAppt(() => slotBlockService.unblock(b.id, businessId!), "Block removed")}
              />
            </View>
          ))}
        </View>
      </BottomSheetModal>
    </AppScreen>
  );
}

/* ──────────────────────────────────────────────────────────────────────────
 * 8. BusinessDeliveriesScreen
 * ────────────────────────────────────────────────────────────────────────── */

export function BusinessDeliveriesScreen({ route }: { route: any }) {
  const businessId = useResolvedBusinessId(route);
  const { showToast } = useApp();

  const { data, loading, error, reload } = useApi(async () => {
    if (!businessId) return null;
    const [biz, awaiting, deliveries, team, cash] = await Promise.all([
      businessService.get(businessId).catch(() => null),
      deliveryService.awaitingDriver(businessId),
      deliveryService.businessDeliveries(businessId),
      deliveryService.deliveryTeam(businessId),
      deliveryService.cashToSettle(businessId),
    ]);
    return { biz, awaiting, deliveries, team, cash };
  }, [businessId]);

  const assignRider = async (appointmentId: string, agentUserId: string) => {
    try {
      await deliveryService.assignDelivery(appointmentId, agentUserId);
      showToast("Rider assigned");
      reload();
    } catch (e: any) {
      showToast(e?.message || "Assignment failed");
    }
  };

  return (
    <AppScreen refreshing={loading} onRefresh={reload} contentStyle={{ paddingBottom: spacing.xxxl }}>
      <AppHeader title="Deliveries & Dispatch" variant="dark" />
      <View style={styles.container}>
        {loading && !data ? <LoadingView label="Loading dispatch queue…" /> : null}
        {error ? <ErrorView message={error} onRetry={reload} /> : null}

        {businessId && data ? (
          <>
            {data.cash.length > 0 ? (
              <>
                <SectionHeader title="Rider Cash to Settle" />
                {data.cash.map((c) => (
                  <Card key={c.agentUserId} style={styles.itemCard}>
                    <View style={styles.rowBetween}>
                      <View>
                        <Text style={typography.h3}>{c.agentName}</Text>
                        <Text style={styles.subText}>{c.orders} order(s) · ₹{c.amount} collected</Text>
                      </View>
                      <Button
                        title="Mark Settled"
                        size="sm"
                        onPress={async () => {
                          await deliveryService.settleCash(businessId, c.agentUserId);
                          showToast(`Settled ₹${c.amount}`);
                          reload();
                        }}
                      />
                    </View>
                  </Card>
                ))}
              </>
            ) : null}

            <SectionHeader title={`Awaiting Rider (${data.awaiting.length})`} style={{ marginTop: spacing.md }} />
            {data.awaiting.length === 0 ? (
              <Card style={styles.itemCard}>
                <Text style={styles.subText}>No packed/accepted deliveries waiting for a rider.</Text>
              </Card>
            ) : (
              data.awaiting.map((order) => (
                <Card key={order.appointmentId} style={styles.itemCard}>
                  <Text style={typography.h3}>{order.customerName}</Text>
                  <Text style={styles.subText}>{order.deliveryAddressLine || "Address pending"}</Text>
                  {!order.readyAt ? (
                    <Button
                      title="Mark Packed Ready"
                      size="sm"
                      variant="secondary"
                      style={{ marginTop: spacing.xs }}
                      onPress={async () => {
                        await deliveryService.markOrderReady(order.appointmentId);
                        showToast("Marked ready");
                        reload();
                      }}
                    />
                  ) : (
                    <View style={[styles.rowStart, { marginTop: spacing.sm, flexWrap: "wrap" }]}>
                      {data.team.map((member) => (
                        <Button
                          key={member.userId}
                          title={`Assign: ${member.name}${member.onDuty ? " (On Duty)" : ""}`}
                          size="sm"
                          variant="secondary"
                          onPress={() => assignRider(order.appointmentId, member.userId)}
                        />
                      ))}
                    </View>
                  )}
                </Card>
              ))
            )}

            <SectionHeader title={`Active & Recent Deliveries (${data.deliveries.length})`} style={{ marginTop: spacing.lg }} />
            {(() => {
              const tracked = data.deliveries.find((d) => d.agentLat || d.deliveryLat);
              if (!tracked) return null;
              return (
                <View style={{ marginBottom: spacing.sm }}>
                  <DeliveryLiveMapCard
                    riderLat={tracked.agentLat}
                    riderLng={tracked.agentLng}
                    riderHeading={tracked.agentHeading}
                    pickupLat={data.biz?.lat}
                    pickupLng={data.biz?.lng}
                    pickupLabel={data.biz?.name || "Shop"}
                    dropoffLat={tracked.deliveryLat}
                    dropoffLng={tracked.deliveryLng}
                    dropoffLabel={tracked.customerName}
                    height={190}
                  />
                </View>
              );
            })()}
            {data.deliveries.map((del) => (
              <Card key={del.id} style={styles.itemCard}>
                <View style={styles.rowBetween}>
                  <Text style={typography.h3}>{del.customerName}</Text>
                  <BadgePill label={del.status} tone={del.status === "DELIVERED" ? "success" : "brand"} />
                </View>
                <Text style={styles.subText}>Rider: {del.agentName} · {del.deliveryAddressLine}</Text>
              </Card>
            ))}
          </>
        ) : null}
      </View>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  container: { padding: spacing.lg },
  rowStart: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  rowBetween: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.sm },
  subText: { fontSize: 13, color: colors.ink500, marginTop: 2 },
  kpiGrid: { flexDirection: "row", justifyContent: "space-between", gap: spacing.sm },
  kpiCell: { flex: 1, backgroundColor: colors.surfaceAlt, padding: spacing.sm, borderRadius: radii.md, alignItems: "center" },
  tileGrid: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  tileWrap: { width: "48%" },
  tileCard: { padding: spacing.md, minHeight: 88, justifyContent: "space-between" },
  barChartRow: { flexDirection: "row", alignItems: "flex-end", justifyContent: "space-around", height: 96, marginTop: spacing.md },
  barCol: { alignItems: "center", gap: 4 },
  barFill: { width: 18, backgroundColor: colors.brand500, borderRadius: radii.sm },
  barLabel: { fontSize: 11, color: colors.ink500 },
  itemCard: { padding: spacing.md, marginBottom: spacing.sm },
  thumb: { width: 52, height: 52, borderRadius: radii.md },
});

import React, { useCallback, useEffect, useState } from "react";
import { Alert, StyleSheet, Switch, Text, TouchableOpacity, View } from "react-native";
import * as ImagePicker from "expo-image-picker";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import {
  Briefcase,
  CalendarCheck,
  ChartBar,
  ChatCircleText,
  CheckCircle,
  Clock,
  CurrencyInr,
  Gear,
  MagnifyingGlass,
  SlidersHorizontal,
  Star,
  Wrench,
} from "phosphor-react-native";
import {
  AppHeader,
  AppScreen,
  Avatar,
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
import { BottomSheetModal } from "@/components/ui/ModalsAndSheets";
import { AccountStatusBanner } from "@/components/ui/AccountStatusBanner";
import { WeeklyHoursEditor } from "@/components/ui/WeeklyHoursEditor";
import { ConsoleActionTile, ConsoleBottomBar } from "@/components/ui/WebMatchedUI";
import { SELLER_FEATURES, sellerFeatureOptions, toggleSellerFeature, type SellerFeature } from "@/core/lib/sellerFeatures";
import { appointmentService } from "@/core/services/engagement/appointmentService";
import { requestService } from "@/core/services/engagement/requestService";
import { slotBlockService } from "@/core/services/engagement/slotBlockService";
import { customPaymentService } from "@/core/services/marketplace/customPaymentService";
import { providerService } from "@/core/services/marketplace/providerService";
import type { AppointmentRecord, BlockedSlot, CatalogItem, Provider, RequestPost } from "@/core/types";
import { useApi } from "@/hooks/useApi";
import { useApp } from "@/store";
import { colors, radii, spacing, typography } from "@/theme/tokens";

function useResolvedProviderId(route: any): string | null {
  const { activeContext, ownedProviderId } = useApp();
  return (
    route?.params?.providerId ??
    (activeContext.type === "provider" ? activeContext.id : null) ??
    ownedProviderId ??
    null
  );
}

/* ──────────────────────────────────────────────────────────────────────────
 * 1. ProviderHomeScreen
 * ────────────────────────────────────────────────────────────────────────── */

export function ProviderHomeScreen({ route, navigation }: { route: any; navigation: any }) {
  const providerId = useResolvedProviderId(route);
  const { setContext, showToast } = useApp();
  const [quickDialOpen, setQuickDialOpen] = useState(false);

  const { data, loading, error, reload } = useApi(async () => {
    if (!providerId) return null;
    const [prov, analytics, appts, leads] = await Promise.all([
      providerService.get(providerId),
      providerService.analytics(providerId).catch(() => null),
      appointmentService.listForTarget(providerId).catch(() => []),
      providerService.leads(providerId).catch(() => []),
    ]);
    return { prov, analytics, appts, leads };
  }, [providerId]);

  useFocusEffect(
    useCallback(() => {
      if (providerId) reload();
    }, [providerId, reload]),
  );

  if (!providerId) {
    return (
      <AppScreen>
        <AppHeader title="Provider Console" />
        <EmptyState
          title="No provider profile"
          message="Create a service provider profile to respond to requests and manage bookings."
          action={<Button title="Create Profile" onPress={() => navigation.navigate("ProviderOnboard")} />}
        />
      </AppScreen>
    );
  }

  const prov = data?.prov;
  const pendingJobs = (data?.appts ?? []).filter((a) => a.status === "PENDING").length;
  const openLeads = (data?.leads ?? []).filter((l) => !l.handled).length;

  const toggleAvailableNow = async (on: boolean) => {
    if (!prov) return;
    try {
      await providerService.setAvailability(prov.id, on, on ? 4 : undefined);
      if (on) await providerService.update(prov.id, { availabilityNote: "Available for urgent jobs" });
      showToast(on ? "Marked Available Now (4 hrs)" : "Turned off Available Now");
      reload();
    } catch (e: any) {
      showToast(e?.message || "Failed to update availability");
    }
  };

  const tiles = [
    { title: "Jobs & Bookings", sub: "Accept & track visits", tint: colors.blue50, badge: pendingJobs > 0 ? `${pendingJobs}` : undefined, screen: "ProviderJobs", icon: <CalendarCheck size={20} color={colors.blue600} weight="duotone" /> },
    { title: "Leads & Inbox", sub: "Customer calls & messages", tint: colors.orange50, badge: openLeads > 0 ? `${openLeads}` : undefined, screen: "ProviderLeadsInbox", icon: <ChatCircleText size={20} color={colors.orange500} weight="duotone" /> },
    { title: "Find Nearby Work", sub: "Quote local asks", tint: colors.pink50, screen: "ProviderFindWork", icon: <MagnifyingGlass size={20} color={colors.pink600} weight="duotone" /> },
    { title: "Services & Rates", sub: "Edit rate card", tint: colors.brand50, badge: `${prov?.catalog?.length ?? 0}`, screen: "ProviderCatalog", icon: <Wrench size={20} color={colors.brand600} weight="duotone" /> },
    { title: "Money & Ledger", sub: "Claims & earnings", tint: colors.green50, badge: data?.analytics ? `₹${data.analytics.earnings}` : undefined, screen: "ProviderMoney", icon: <CurrencyInr size={20} color={colors.green600} weight="duotone" /> },
    { title: "Reviews & Replies", sub: "Ratings & public replies", tint: colors.amber50, badge: prov ? `${prov.ratingAvg.toFixed(1)}★` : undefined, screen: "ProviderReviews", icon: <Star size={20} color={colors.amber500} weight="fill" /> },
    { title: "Availability", sub: "Working schedule", tint: colors.amber50, screen: "ProviderAvailability", icon: <Clock size={20} color={colors.amber600} weight="duotone" /> },
    { title: "Enabled Features", sub: "Manage modules", tint: colors.ink100, screen: "ProviderFeatures", icon: <SlidersHorizontal size={20} color={colors.ink700} weight="duotone" /> },
    { title: "ID Verification", sub: "KYC trust badge", tint: colors.green50, badge: prov?.verificationStatus, screen: "ProviderVerification", icon: <CheckCircle size={20} color={colors.green600} weight="duotone" /> },
    { title: "Settings", sub: "Profile & UPI details", tint: colors.ink100, screen: "ProviderSettings", icon: <Gear size={20} color={colors.ink700} weight="duotone" /> },
    { title: "Public Profile & QR", sub: "Preview, edit & showcase", tint: colors.brand50, screen: "ProviderProfileHub", icon: <Briefcase size={20} color={colors.brand600} weight="duotone" /> },
    { title: "Work Portfolio", sub: "Photos of past jobs", tint: colors.pink50, screen: "ProviderPortfolio", icon: <Star size={20} color={colors.pink600} weight="duotone" /> },
    { title: "Service Stock Status", sub: "Pause or enable packages", tint: colors.blue50, screen: "ProviderInventory", icon: <SlidersHorizontal size={20} color={colors.blue600} weight="duotone" /> },
    { title: "Provider Community", sub: "Share updates & stories", tint: colors.amber50, screen: "ProviderCommunity", icon: <Briefcase size={20} color={colors.amber600} weight="duotone" /> },
  ];

  return (
    <View style={styles.flex}>
      <AppScreen refreshing={loading} onRefresh={reload} contentStyle={{ paddingBottom: spacing.xxxl }}>
        <AppHeader
          title={prov?.displayName || "Provider Console"}
          variant="dark"
          subtitle={prov ? `${prov.categoryName} · ₹${prov.startingPrice}+` : undefined}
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
          {loading && !prov ? <LoadingView label="Loading console…" /> : null}
          {error ? <ErrorView message={error} onRetry={reload} /> : null}

          {prov ? (
            <>
              <AccountStatusBanner
                entityType="PROVIDER"
                entityId={prov.id}
                status={prov.status}
                onUpdated={reload}
              />
              <Card style={{ padding: spacing.lg, marginBottom: spacing.md }}>
                <View style={styles.rowStart}>
                  <Avatar name={prov.displayName} uri={prov.avatar} size={52} />
                  <View style={styles.flex}>
                    <Text style={typography.h2}>{prov.displayName}</Text>
                    <Text style={styles.subText}>
                      {prov.ratingAvg.toFixed(1)} ★ ({prov.ratingCount}) · {prov.jobsDone} jobs
                    </Text>
                  </View>
                </View>

                <View style={[styles.rowBetween, { marginTop: spacing.md, paddingTop: spacing.md, borderTopWidth: 1, borderTopColor: colors.lineSoft }]}>
                  <View style={styles.flex}>
                    <Text style={typography.h3}>Available Right Now</Text>
                    <Text style={styles.subText}>Boost visibility for urgent nearby tasks</Text>
                  </View>
                  <Switch value={Boolean(prov.isAvailableNow)} onValueChange={toggleAvailableNow} trackColor={{ true: colors.green500 }} />
                </View>
              </Card>

              <View style={styles.tileGrid}>
                {tiles.map((t) => (
                  <ConsoleActionTile
                    key={t.screen}
                    icon={t.icon}
                    label={t.title}
                    sub={t.sub}
                    tint={t.tint}
                    badge={t.badge}
                    onPress={() => navigation.navigate(t.screen, { providerId: prov.id })}
                  />
                ))}
              </View>
            </>
          ) : null}
        </View>
      </AppScreen>

      {prov ? (
        <ConsoleBottomBar
          active="home"
          onPressDashboard={() => navigation.navigate("ProviderDashboard", { providerId: prov.id })}
          onPressHome={() => setQuickDialOpen(true)}
          onPressPersonal={() => {
            setContext({ type: "customer", id: null, name: "Personal" });
            navigation.navigate("CustomerTabs");
          }}
        />
      ) : null}

      <BottomSheetModal
        visible={quickDialOpen}
        title="Provider Quick Tools"
        onClose={() => setQuickDialOpen(false)}
      >
        <View style={styles.tileGrid}>
          {tiles.map((t) => (
            <ConsoleActionTile
              key={`dial-${t.screen}`}
              icon={t.icon}
              label={t.title}
              tint={t.tint}
              badge={t.badge}
              onPress={() => {
                setQuickDialOpen(false);
                if (prov) navigation.navigate(t.screen, { providerId: prov.id });
              }}
            />
          ))}
        </View>
      </BottomSheetModal>
    </View>
  );
}

/* ──────────────────────────────────────────────────────────────────────────
 * 2. ProviderDashboardScreen
 * ────────────────────────────────────────────────────────────────────────── */

export function ProviderDashboardScreen({ route }: { route: any }) {
  const navigation = useNavigation<any>();
  const { setContext } = useApp();
  const providerId = useResolvedProviderId(route);
  const { data, loading, error, reload } = useApi(
    async () => {
      if (!providerId) return null;
      const [analytics, prov] = await Promise.all([
        providerService.analytics(providerId),
        providerService.get(providerId).catch(() => null),
      ]);
      return { ...analytics, prov };
    },
    [providerId],
  );

  return (
    <View style={styles.flex}>
      <AppScreen refreshing={loading} onRefresh={reload} contentStyle={{ paddingBottom: spacing.xxxl }}>
        <AppHeader title="Provider Performance" variant="dark" />
        <View style={styles.container}>
          {loading && !data ? <LoadingView label="Loading analytics…" /> : null}
          {error ? <ErrorView message={error} onRetry={reload} /> : null}
          {data?.prov ? (
            <AccountStatusBanner
              entityType="PROVIDER"
              entityId={data.prov.id}
              status={data.prov.status}
              onUpdated={reload}
            />
          ) : null}
          {data ? (
            <Card style={{ padding: spacing.lg }}>
              <View style={styles.kpiRow}>
                <View style={styles.kpiBox}>
                  <Text style={typography.h1}>{data.views}</Text>
                  <Text style={styles.subText}>Views</Text>
                </View>
                <View style={styles.kpiBox}>
                  <Text style={typography.h1}>{data.leads}</Text>
                  <Text style={styles.subText}>Leads</Text>
                </View>
                <View style={styles.kpiBox}>
                  <Text style={typography.h1}>{data.jobsDone}</Text>
                  <Text style={styles.subText}>Jobs Done</Text>
                </View>
              </View>
              <View style={[styles.kpiRow, { marginTop: spacing.sm }]}>
                <View style={styles.kpiBox}>
                  <Text style={typography.h2}>{data.proposalsSent}</Text>
                  <Text style={styles.subText}>Quotes Sent</Text>
                </View>
                <View style={styles.kpiBox}>
                  <Text style={typography.h2}>{data.accepted}</Text>
                  <Text style={styles.subText}>Accepted</Text>
                </View>
                <View style={styles.kpiBox}>
                  <Text style={typography.h2}>₹{data.earnings}</Text>
                  <Text style={styles.subText}>Recorded Earnings</Text>
                </View>
              </View>
            </Card>
          ) : null}
        </View>
      </AppScreen>
      <ConsoleBottomBar
        active="dashboard"
        onPressDashboard={() => {}}
        onPressHome={() => navigation.navigate("ProviderHome", { providerId })}
        onPressPersonal={() => {
          setContext({ type: "customer", id: null, name: "Personal" });
          navigation.navigate("CustomerTabs");
        }}
      />
    </View>
  );
}

/* ──────────────────────────────────────────────────────────────────────────
 * 3. ProviderAvailabilityScreen
 * ────────────────────────────────────────────────────────────────────────── */

export function ProviderAvailabilityScreen({ route, navigation }: { route: any; navigation: any }) {
  const providerId = useResolvedProviderId(route);
  const { showToast } = useApp();
  const { data: bundle, loading, reload } = useApi<{ prov: Provider | undefined; blocks: BlockedSlot[] }>(async () => {
    if (!providerId) return { prov: undefined, blocks: [] };
    const [prov, blocks] = await Promise.all([
      providerService.get(providerId),
      slotBlockService.list(providerId).catch(() => []),
    ]);
    return { prov, blocks };
  }, [providerId]);
  const prov = bundle?.prov;
  const blocks = bundle?.blocks ?? [];

  const [availableNow, setAvailableNow] = useState(false);
  const [hours, setHours] = useState("4");
  const [note, setNote] = useState("");
  const [isOpen, setIsOpen] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (prov) {
      setAvailableNow(Boolean(prov.isAvailableNow));
      setNote(prov.availabilityNote || "9:00 AM - 7:00 PM");
      setIsOpen(prov.isOpenNow ?? true);
    }
  }, [prov]);

  const save = async (nextSchedule?: string) => {
    if (!providerId) return;
    setSaving(true);
    try {
      await providerService.setAvailability(providerId, availableNow, Number(hours) || 4);
      await providerService.update(providerId, { isOpenNow: isOpen, availabilityNote: (nextSchedule ?? note).trim() });
      showToast("Availability & weekly schedule updated");
      navigation.goBack();
    } catch (e: any) {
      showToast(e?.message || "Failed to update availability");
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppScreen refreshing={loading} onRefresh={reload} contentStyle={{ paddingBottom: spacing.xxxl }}>
      <AppHeader title="Availability & Schedule" variant="dark" />
      <View style={styles.container}>
        <Card style={{ padding: spacing.lg, gap: spacing.md }}>
          <View style={styles.rowBetween}>
            <Text style={typography.h3}>Accepting New Bookings</Text>
            <Switch value={isOpen} onValueChange={setIsOpen} trackColor={{ true: colors.brand500 }} />
          </View>
          <View style={styles.rowBetween}>
            <Text style={typography.h3}>Available Right Now</Text>
            <Switch value={availableNow} onValueChange={setAvailableNow} trackColor={{ true: colors.green500 }} />
          </View>
          {availableNow ? (
            <InputField label="Available for next (hours)" value={hours} onChangeText={setHours} keyboardType="number-pad" />
          ) : null}
          <WeeklyHoursEditor
            key={prov?.id || "prov-hours"}
            value={prov?.availabilityNote || note}
            onChange={setNote}
            saving={saving}
            onSave={(serialized) => save(serialized)}
          />
          <Button
            title="Block All Slots Today"
            size="sm"
            variant="secondary"
            onPress={async () => {
              if (!providerId) return;
              const todayIso = new Date().toISOString().slice(0, 10);
              await slotBlockService.blockDate(providerId, "PROVIDER", todayIso, null, "Provider day off");
              showToast("Blocked today");
              reload();
            }}
          />
          {blocks.map((b) => (
            <View key={b.id} style={styles.rowBetween}>
              <Text style={styles.subText}>
                {b.date || "Weekly"} · {b.timeLabel || "Whole day"}
              </Text>
              <Button
                title="Unblock"
                size="sm"
                variant="ghost"
                onPress={async () => {
                  if (!providerId) return;
                  await slotBlockService.unblock(b.id, providerId);
                  reload();
                }}
              />
            </View>
          ))}
        </Card>
      </View>
    </AppScreen>
  );
}

/* ──────────────────────────────────────────────────────────────────────────
 * 4. ProviderCatalogScreen
 * ────────────────────────────────────────────────────────────────────────── */

export function ProviderCatalogScreen({ route }: { route: any }) {
  const providerId = useResolvedProviderId(route);
  const { showToast } = useApp();
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<CatalogItem | null>(null);
  const [name, setName] = useState("");
  const [desc, setDesc] = useState("");
  const [price, setPrice] = useState("");

  const { data: prov, loading, error, reload } = useApi<Provider | undefined>(
    () => (providerId ? providerService.get(providerId) : Promise.resolve(undefined)),
    [providerId],
  );

  const openEditor = (item?: CatalogItem) => {
    setEditing(item ?? null);
    setName(item?.name ?? "");
    setDesc(item?.description ?? "");
    setPrice(item ? String(item.price) : "");
    setModalOpen(true);
  };

  const save = async () => {
    if (!providerId || !name.trim()) return;
    try {
      if (editing) {
        await providerService.updateCatalogItem(providerId, editing.id, {
          name: name.trim(),
          description: desc.trim(),
          price: Number(price) || 0,
        });
      } else {
        await providerService.addCatalogItem(providerId, {
          name: name.trim(),
          description: desc.trim(),
          price: Number(price) || 0,
        });
      }
      setModalOpen(false);
      showToast("Service saved");
      reload();
    } catch (e: any) {
      showToast(e?.message || "Failed to save service");
    }
  };

  return (
    <AppScreen refreshing={loading} onRefresh={reload} contentStyle={{ paddingBottom: spacing.xxxl }}>
      <AppHeader title="Services & Rate Card" variant="dark" />
      <View style={styles.container}>
        <Button title="Add Service Rate" onPress={() => openEditor()} style={{ marginBottom: spacing.md }} />
        {loading && !prov ? <LoadingView label="Loading rate card…" /> : null}
        {error ? <ErrorView message={error} onRetry={reload} /> : null}
        {(prov?.catalog ?? []).map((item) => (
          <Card key={item.id} style={styles.itemCard}>
            <View style={styles.rowBetween}>
              <View style={styles.flex}>
                <Text style={typography.h3}>{item.name}</Text>
                <Text style={styles.subText}>₹{item.price} · {item.description}</Text>
              </View>
            </View>
            <View style={[styles.rowStart, { marginTop: spacing.sm }]}>
              <Button title="Edit" size="sm" variant="secondary" onPress={() => openEditor(item)} />
              <Button
                title="Remove"
                size="sm"
                variant="ghost"
                onPress={async () => {
                  if (!providerId) return;
                  await providerService.deleteCatalogItem(providerId, item.id);
                  reload();
                }}
              />
            </View>
          </Card>
        ))}
      </View>

      <BottomSheetModal visible={modalOpen} title={editing ? "Edit Service" : "Add Service"} onClose={() => setModalOpen(false)}>
        <View style={{ gap: spacing.md }}>
          <InputField label="Service Name" value={name} onChangeText={setName} placeholder="e.g. AC Gas Refill" />
          <InputField label="Description" value={desc} onChangeText={setDesc} multiline />
          <InputField label="Price (₹)" value={price} onChangeText={setPrice} keyboardType="number-pad" />
          <Button title="Save" onPress={save} />
        </View>
      </BottomSheetModal>
    </AppScreen>
  );
}

/* ──────────────────────────────────────────────────────────────────────────
 * 5. ProviderJobsScreen
 * ────────────────────────────────────────────────────────────────────────── */

export function ProviderJobsScreen({ route }: { route: any }) {
  const providerId = useResolvedProviderId(route);
  const { showToast } = useApp();
  const { data: appts, loading, error, reload } = useApi<AppointmentRecord[]>(
    () => (providerId ? appointmentService.listForTarget(providerId) : Promise.resolve([])),
    [providerId],
  );

  const act = async (fn: () => Promise<any>, ok: string) => {
    try {
      await fn();
      showToast(ok);
      reload();
    } catch (e: any) {
      showToast(e?.message || "Action failed");
    }
  };

  return (
    <AppScreen refreshing={loading} onRefresh={reload} contentStyle={{ paddingBottom: spacing.xxxl }}>
      <AppHeader title="Bookings & Jobs" variant="dark" />
      <View style={styles.container}>
        {loading && !appts ? <LoadingView label="Loading jobs…" /> : null}
        {error ? <ErrorView message={error} onRetry={reload} /> : null}
        {(appts ?? []).length === 0 && !loading ? (
          <EmptyState icon={<Briefcase size={30} color={colors.ink400} />} title="No bookings yet" />
        ) : null}
        {(appts ?? []).map((a) => (
          <Card key={a.id} style={styles.itemCard}>
            <View style={styles.rowBetween}>
              <Text style={typography.h3}>{a.customerName || a.customerAlias || "Customer"}</Text>
              <BadgePill label={a.status} tone={a.status === "ACCEPTED" ? "success" : "warning"} />
            </View>
            <Text style={styles.subText}>{a.dateLabel} · {a.timeLabel} · {a.packageName || "Consultation"}</Text>
            <View style={[styles.rowStart, { marginTop: spacing.sm, flexWrap: "wrap" }]}>
              {a.status === "PENDING" ? (
                <>
                  <Button title="Accept" size="sm" onPress={() => act(() => appointmentService.updateStatus(a.id, "ACCEPTED"), "Accepted")} />
                  <Button title="Decline" size="sm" variant="secondary" onPress={() => act(() => appointmentService.updateStatus(a.id, "REJECTED"), "Declined")} />
                </>
              ) : null}
              {a.status === "ACCEPTED" ? (
                <Button title="Complete" size="sm" onPress={() => act(() => appointmentService.updateStatus(a.id, "COMPLETED"), "Marked Completed")} />
              ) : null}
              {a.paymentStatus === "PENDING_CONFIRM" ? (
                <Button title="Confirm Pay" size="sm" variant="secondary" onPress={() => act(() => appointmentService.confirmPayment(a.id), "Payment Confirmed")} />
              ) : null}
            </View>
          </Card>
        ))}
      </View>
    </AppScreen>
  );
}

/* ──────────────────────────────────────────────────────────────────────────
 * 6. ProviderFindWorkScreen
 * ────────────────────────────────────────────────────────────────────────── */

export function ProviderFindWorkScreen({ navigation }: { navigation: any }) {
  const { user, guestLocation } = useApp();
  const lat = user.lat || guestLocation?.lat || 0;
  const lng = user.lng || guestLocation?.lng || 0;

  const { data: requests, loading, error, reload } = useApi<RequestPost[]>(
    () => requestService.feed({ lat, lng, radiusKm: 15 }).then((r) => r.data),
    [lat, lng],
  );

  return (
    <AppScreen refreshing={loading} onRefresh={reload} contentStyle={{ paddingBottom: spacing.xxxl }}>
      <AppHeader title="Nearby Customer Requests" variant="dark" />
      <View style={styles.container}>
        {loading && !requests ? <LoadingView label="Finding open street requests…" /> : null}
        {error ? <ErrorView message={error} onRetry={reload} /> : null}
        {(requests ?? []).length === 0 && !loading ? (
          <EmptyState icon={<MagnifyingGlass size={30} color={colors.ink400} />} title="No open requests right now" />
        ) : null}
        {(requests ?? []).map((r) => (
          <Card key={r.id} style={styles.itemCard}>
            <View style={styles.rowBetween}>
              <Text style={typography.h3}>{r.title}</Text>
              <BadgePill label={`${r.distanceKm} km`} tone="brand" />
            </View>
            <Text style={styles.subText} numberOfLines={2}>{r.description}</Text>
            <View style={[styles.rowBetween, { marginTop: spacing.sm }]}>
              <Text style={styles.subText}>
                {r.budgetMax ? `Budget up to ₹${r.budgetMax}` : "Open quote"} · {r.postedAt}
              </Text>
              <Button
                title="Send Quote"
                size="sm"
                onPress={() => navigation.navigate("SubmitProposal", { requestId: r.id })}
              />
            </View>
          </Card>
        ))}
      </View>
    </AppScreen>
  );
}

/* ──────────────────────────────────────────────────────────────────────────
 * 7. ProviderMoneyScreen
 * ────────────────────────────────────────────────────────────────────────── */

export function ProviderMoneyScreen({ route }: { route: any }) {
  const providerId = useResolvedProviderId(route);
  const { showToast } = useApp();
  const { data, loading, error, reload } = useApi(async () => {
    if (!providerId) return null;
    const [ledger, custom] = await Promise.all([
      providerService.earningsLedger(providerId),
      customPaymentService.listForTarget("PROVIDER", providerId),
    ]);
    return { ledger, custom };
  }, [providerId]);

  const pendingCustom = (data?.custom ?? []).filter((c) => c.status === "PENDING_CONFIRM");

  return (
    <AppScreen refreshing={loading} onRefresh={reload} contentStyle={{ paddingBottom: spacing.xxxl }}>
      <AppHeader title="Money & Earnings Ledger" variant="dark" />
      <View style={styles.container}>
        {loading && !data ? <LoadingView label="Loading ledger…" /> : null}
        {error ? <ErrorView message={error} onRetry={reload} /> : null}

        {pendingCustom.length > 0 ? (
          <>
            <SectionHeader title="Claims to Confirm" />
            {pendingCustom.map((c) => (
              <Card key={c.id} style={styles.itemCard}>
                <Text style={typography.h3}>₹{c.amount} · {c.payerName || "Customer"}</Text>
                <Text style={styles.subText}>{c.method} {c.reference ? `(${c.reference})` : ""}</Text>
                <View style={[styles.rowStart, { marginTop: spacing.xs }]}>
                  <Button
                    title="Confirm"
                    size="sm"
                    onPress={async () => {
                      await customPaymentService.confirm(c.id);
                      showToast("Payment confirmed");
                      reload();
                    }}
                  />
                  <Button
                    title="Reject"
                    size="sm"
                    variant="secondary"
                    onPress={async () => {
                      await customPaymentService.reject(c.id);
                      reload();
                    }}
                  />
                </View>
              </Card>
            ))}
          </>
        ) : null}

        <SectionHeader title="Recent Earnings" style={{ marginTop: spacing.md }} />
        {(data?.ledger ?? []).length === 0 ? (
          <EmptyState icon={<CurrencyInr size={30} color={colors.ink400} />} title="No recorded earnings yet" />
        ) : (
          data?.ledger.map((e) => (
            <Card key={e.id} style={styles.itemCard}>
              <View style={styles.rowBetween}>
                <Text style={typography.h3}>{e.note || "Job Payment"}</Text>
                <Text style={[typography.h3, { color: colors.green500 }]}>+₹{e.amount}</Text>
              </View>
              <Text style={styles.subText}>{e.mode} · {e.date}</Text>
            </Card>
          ))
        )}
      </View>
    </AppScreen>
  );
}

/* ──────────────────────────────────────────────────────────────────────────
 * 8. ProviderFeaturesScreen
 * ────────────────────────────────────────────────────────────────────────── */

export function ProviderFeaturesScreen({ route }: { route: any }) {
  const providerId = useResolvedProviderId(route);
  const { showToast } = useApp();
  const { data: prov, loading, reload } = useApi<Provider | undefined>(
    () => (providerId ? providerService.get(providerId) : Promise.resolve(undefined)),
    [providerId],
  );
  const opts = sellerFeatureOptions("provider");
  const current: SellerFeature[] = prov?.featuresConfigured ? (prov.enabledFeatures ?? []) : opts;

  return (
    <AppScreen refreshing={loading} onRefresh={reload}>
      <AppHeader title="Provider Features" variant="dark" />
      <View style={styles.container}>
        <Card style={{ padding: spacing.md }}>
          {opts.map((f) => (
            <View key={f} style={styles.featureRow}>
              <Text style={[typography.h3, styles.flex]}>{SELLER_FEATURES[f]}</Text>
              <Switch
                value={current.includes(f)}
                trackColor={{ true: colors.brand500 }}
                onValueChange={async () => {
                  if (!providerId) return;
                  const next = toggleSellerFeature(current, f);
                  await providerService.update(providerId, { featuresConfigured: true, enabledFeatures: next });
                  showToast("Features saved");
                  reload();
                }}
              />
            </View>
          ))}
        </Card>
      </View>
    </AppScreen>
  );
}

/* ──────────────────────────────────────────────────────────────────────────
 * 9. ProviderVerificationScreen
 * ────────────────────────────────────────────────────────────────────────── */

export function ProviderVerificationScreen({ route }: { route: any }) {
  const providerId = useResolvedProviderId(route);
  const { showToast } = useApp();
  const [docs, setDocs] = useState<{ uri: string; type?: string; name?: string }[]>([]);
  const [busy, setBusy] = useState(false);
  const { data: prov, loading, reload } = useApi<Provider | undefined>(
    () => (providerId ? providerService.get(providerId) : Promise.resolve(undefined)),
    [providerId],
  );

  const pickDoc = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return;
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.85 });
    if (res.canceled || !res.assets?.[0]?.uri) return;
    const a = res.assets[0];
    setDocs((prev) => [...prev, { uri: a.uri, type: a.mimeType || "image/jpeg", name: a.fileName || "id.jpg" }]);
  };

  return (
    <AppScreen refreshing={loading} onRefresh={reload}>
      <AppHeader title="Provider ID Verification" variant="dark" />
      <View style={styles.container}>
        <Card style={{ padding: spacing.lg, gap: spacing.md }}>
          <View style={styles.rowBetween}>
            <Text style={typography.h3}>Status</Text>
            <BadgePill
              label={prov?.verificationStatus || "NONE"}
              tone={prov?.verificationStatus === "APPROVED" ? "success" : "warning"}
            />
          </View>
          {prov?.verificationReason ? <Text style={{ color: colors.red500 }}>{prov.verificationReason}</Text> : null}
          <Button title={`Select ID Document (${docs.length})`} variant="secondary" onPress={pickDoc} />
          <Button
            title="Submit Verification"
            loading={busy}
            disabled={docs.length === 0 || !providerId}
            onPress={async () => {
              if (!providerId) return;
              setBusy(true);
              try {
                await providerService.submitVerification(providerId, docs);
                setDocs([]);
                showToast("Submitted for review");
                reload();
              } catch (e: any) {
                showToast(e?.message || "Submission failed");
              } finally {
                setBusy(false);
              }
            }}
          />
        </Card>
      </View>
    </AppScreen>
  );
}

/* ──────────────────────────────────────────────────────────────────────────
 * 10. ProviderSettingsScreen
 * ────────────────────────────────────────────────────────────────────────── */

export function ProviderSettingsScreen({ route, navigation }: { route: any; navigation: any }) {
  const providerId = useResolvedProviderId(route);
  const { showToast } = useApp();
  const { data: prov, loading, reload } = useApi<Provider | undefined>(
    () => (providerId ? providerService.get(providerId) : Promise.resolve(undefined)),
    [providerId],
  );
  const [name, setName] = useState("");
  const [bio, setBio] = useState("");
  const [price, setPrice] = useState("");
  const [upiId, setUpiId] = useState("");

  useEffect(() => {
    if (prov) {
      setName(prov.displayName);
      setBio(prov.bio || "");
      setPrice(String(prov.startingPrice ?? 0));
      setUpiId(prov.upiId || "");
    }
  }, [prov]);

  return (
    <AppScreen refreshing={loading} onRefresh={reload}>
      <AppHeader title="Provider Profile Settings" variant="dark" />
      <View style={styles.container}>
        <Card style={{ padding: spacing.lg, gap: spacing.md }}>
          <InputField label="Display Name" value={name} onChangeText={setName} />
          <InputField label="Bio" value={bio} onChangeText={setBio} multiline />
          <InputField label="Starting Rate (₹)" value={price} onChangeText={setPrice} keyboardType="number-pad" />
          <InputField label="UPI ID" value={upiId} onChangeText={setUpiId} autoCapitalize="none" />
          <Button
            title="Save Changes"
            onPress={async () => {
              if (!providerId) return;
              await providerService.update(providerId, {
                displayName: name.trim(),
                bio: bio.trim(),
                startingPrice: Number(price) || 0,
                upiId: upiId.trim() || undefined,
              });
              showToast("Saved provider settings");
              reload();
            }}
          />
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
  subText: { fontSize: 13, color: colors.ink500, marginTop: 2 },
  tileGrid: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  tileWrap: { width: "48%" },
  tileCard: { padding: spacing.md, minHeight: 84, justifyContent: "space-between" },
  kpiRow: { flexDirection: "row", gap: spacing.sm },
  kpiBox: { flex: 1, backgroundColor: colors.surfaceAlt, padding: spacing.sm, borderRadius: radii.md, alignItems: "center" },
  itemCard: { padding: spacing.md, marginBottom: spacing.sm },
  featureRow: { flexDirection: "row", alignItems: "center", paddingVertical: spacing.sm, borderBottomWidth: 1, borderBottomColor: colors.lineSoft },
});

import React, { useState } from "react";
import { Alert, Linking, StyleSheet, Switch, Text, View } from "react-native";
import { useNavigation } from "@react-navigation/native";
import * as ImagePicker from "expo-image-picker";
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
import { BottomSheetModal } from "@/components/ui/ModalsAndSheets";
import { SELLER_FEATURES, sellerFeatureOptions, toggleSellerFeature, type SellerFeature } from "@/core/lib/sellerFeatures";
import { uploadService } from "@/core/services/core/uploadService";
import { appointmentService } from "@/core/services/engagement/appointmentService";
import { communityService } from "@/core/services/engagement/communityService";
import { bulkService } from "@/core/services/marketplace/bulkService";
import { businessAccessService } from "@/core/services/marketplace/businessAccessService";
import { businessService } from "@/core/services/marketplace/businessService";
import { customPaymentService } from "@/core/services/marketplace/customPaymentService";
import { pgService } from "@/core/services/marketplace/pgService";
import { providerService } from "@/core/services/marketplace/providerService";
import type { BulkDeal, Business, PgResidentStatus, PgTicketStatus, QnaItem, Review } from "@/core/types";
import { useApi } from "@/hooks/useApi";
import { useApp } from "@/store";
import { colors, spacing, typography } from "@/theme/tokens";

function useResolvedBusinessId(route: any): string | null {
  const { activeContext, ownedBusinessIds } = useApp();
  return (
    route?.params?.businessId ??
    (activeContext.type === "business" ? activeContext.id : null) ??
    ownedBusinessIds[0] ??
    null
  );
}

function useEntityConsoleTarget(route: any): { isProvider: boolean; entityId: string | null } {
  const { activeContext, ownedBusinessIds, ownedProviderId } = useApp();
  const explicitType = route?.params?.entityType as "BUSINESS" | "PROVIDER" | undefined;
  const isProvider =
    explicitType === "PROVIDER" ||
    (!explicitType && Boolean(route?.params?.providerId)) ||
    (!explicitType && !route?.params?.businessId && activeContext.type === "provider");
  const entityId: string | null = isProvider
    ? (route?.params?.providerId ??
        (activeContext.type === "provider" ? activeContext.id : null) ??
        ownedProviderId ??
        null)
    : (route?.params?.businessId ??
        (activeContext.type === "business" ? activeContext.id : null) ??
        ownedBusinessIds[0] ??
        null);
  return { isProvider, entityId };
}

/* ──────────────────────────────────────────────────────────────────────────
 * 9. BusinessPaymentsScreen
 * ────────────────────────────────────────────────────────────────────────── */

export function BusinessPaymentsScreen({ route }: { route: any }) {
  const businessId = useResolvedBusinessId(route);
  const { showToast } = useApp();
  const { data, loading, error, reload } = useApi(async () => {
    if (!businessId) return null;
    const [custom, appts, queue] = await Promise.all([
      customPaymentService.listForTarget("BUSINESS", businessId),
      appointmentService.listForTarget(businessId),
      businessService.queueOwnerState(businessId).catch(() => null),
    ]);
    return { custom, appts, queue };
  }, [businessId]);

  const pendingAppts = (data?.appts ?? []).filter((a) => a.paymentStatus === "PENDING_CONFIRM");
  const pendingQueue = [...(data?.queue?.called ?? []), ...(data?.queue?.served ?? [])].filter(
    (t) => t.paymentStatus === "PENDING_CONFIRM",
  );
  const pendingCustom = (data?.custom ?? []).filter((c) => c.status === "PENDING_CONFIRM");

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
      <AppHeader title="Payments & Verifications" variant="dark" />
      <View style={styles.container}>
        {loading && !data ? <LoadingView label="Loading payment claims…" /> : null}
        {error ? <ErrorView message={error} onRetry={reload} /> : null}

        {pendingAppts.length === 0 && pendingQueue.length === 0 && pendingCustom.length === 0 && !loading ? (
          <EmptyState
            title="No pending payment claims"
            message="When a customer submits a UPI or Cash claim for bookings, queues, or direct pay, confirm or reject it here."
          />
        ) : null}

        {pendingCustom.map((c) => (
          <Card key={c.id} style={styles.itemCard}>
            <Text style={typography.h3}>Direct Pay · ₹{c.amount} ({c.method})</Text>
            <Text style={styles.subText}>{c.payerName || "Customer"} {c.reference ? `· Ref: ${c.reference}` : ""}</Text>
            <View style={[styles.rowStart, { marginTop: spacing.sm }]}>
              <Button title="Confirm" size="sm" onPress={() => act(() => customPaymentService.confirm(c.id), "Confirmed")} />
              <Button title="Reject" size="sm" variant="secondary" onPress={() => act(() => customPaymentService.reject(c.id), "Rejected")} />
            </View>
          </Card>
        ))}

        {pendingAppts.map((a) => (
          <Card key={a.id} style={styles.itemCard}>
            <Text style={typography.h3}>Order Pay · ₹{a.paymentAmount ?? a.packagePrice ?? 0}</Text>
            <Text style={styles.subText}>{a.customerName} · {a.paymentReference || a.paymentMethod || "Claim"}</Text>
            <View style={[styles.rowStart, { marginTop: spacing.sm }]}>
              <Button title="Confirm" size="sm" onPress={() => act(() => appointmentService.confirmPayment(a.id), "Payment confirmed")} />
              <Button title="Reject" size="sm" variant="secondary" onPress={() => act(() => appointmentService.rejectPaymentClaim(a.id), "Claim rejected")} />
            </View>
          </Card>
        ))}

        {pendingQueue.map((q) => (
          <Card key={q.id} style={styles.itemCard}>
            <Text style={typography.h3}>Queue Pay · ₹{q.paymentAmount ?? 0}</Text>
            <Text style={styles.subText}>{q.name} · {q.paymentMethod} {q.paymentReference ? `(${q.paymentReference})` : ""}</Text>
            <View style={[styles.rowStart, { marginTop: spacing.sm }]}>
              <Button title="Confirm" size="sm" onPress={() => act(() => businessService.confirmQueuePayment(q.id), "Confirmed")} />
              <Button title="Reject" size="sm" variant="secondary" onPress={() => act(() => businessService.rejectQueuePaymentClaim(q.id), "Rejected")} />
            </View>
          </Card>
        ))}
      </View>
    </AppScreen>
  );
}

/* ──────────────────────────────────────────────────────────────────────────
 * 10. QnaManagerScreen
 * ────────────────────────────────────────────────────────────────────────── */

export function QnaManagerScreen({ route }: { route: any }) {
  const businessId = useResolvedBusinessId(route);
  const { showToast } = useApp();
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const { data: items, loading, error, reload } = useApi<QnaItem[]>(
    () => (businessId ? businessService.qna(businessId) : Promise.resolve([])),
    [businessId],
  );

  return (
    <AppScreen refreshing={loading} onRefresh={reload} contentStyle={{ paddingBottom: spacing.xxxl }}>
      <AppHeader title="Customer Q&A" variant="dark" />
      <View style={styles.container}>
        {loading && !items ? <LoadingView label="Loading questions…" /> : null}
        {error ? <ErrorView message={error} onRetry={reload} /> : null}
        {(items ?? []).length === 0 && !loading ? (
          <EmptyState title="No questions yet" message="Questions asked on your public storefront show up here." />
        ) : null}
        {(items ?? []).map((q) => (
          <Card key={q.id} style={styles.itemCard}>
            <Text style={typography.h3}>{q.question}</Text>
            <Text style={styles.subText}>Asked by {q.askerName} · {q.askedAt}</Text>
            {q.answer ? (
              <Text style={{ marginTop: spacing.sm, color: colors.brand700, fontWeight: "600" }}>
                Your reply: {q.answer}
              </Text>
            ) : (
              <View style={{ marginTop: spacing.sm, gap: spacing.xs }}>
                <InputField
                  placeholder="Type your answer…"
                  value={answers[q.id] ?? ""}
                  onChangeText={(txt) => setAnswers((p) => ({ ...p, [q.id]: txt }))}
                />
                <Button
                  title="Post Answer"
                  size="sm"
                  onPress={async () => {
                    const ans = (answers[q.id] ?? "").trim();
                    if (!ans) return;
                    await businessService.answerQuestion(q.id, ans);
                    showToast("Answer published");
                    reload();
                  }}
                />
              </View>
            )}
          </Card>
        ))}
      </View>
    </AppScreen>
  );
}

/* ──────────────────────────────────────────────────────────────────────────
 * 11. ReviewsManagerScreen (shared Business & Provider consoles)
 * ────────────────────────────────────────────────────────────────────────── */

export function ReviewsManagerScreen({ route }: { route: any }) {
  const { isProvider, entityId } = useEntityConsoleTarget(route);
  const { showToast } = useApp();
  const [starFilter, setStarFilter] = useState<string>("ALL");
  const [replies, setReplies] = useState<Record<string, string>>({});
  const { data: reviews, loading, error, reload } = useApi<Review[]>(
    () =>
      entityId
        ? isProvider
          ? providerService.reviews(entityId)
          : businessService.reviews(entityId)
        : Promise.resolve([]),
    [entityId, isProvider],
  );

  const list = reviews ?? [];
  const filtered = starFilter === "ALL" ? list : list.filter((r) => String(r.rating) === starFilter);
  const avg = list.length ? (list.reduce((s, r) => s + r.rating, 0) / list.length).toFixed(1) : "—";

  return (
    <AppScreen refreshing={loading} onRefresh={reload} contentStyle={{ paddingBottom: spacing.xxxl }}>
      <AppHeader
        title="Customer Reviews"
        subtitle={`${avg}★ · ${list.length} ${list.length === 1 ? "review" : "reviews"}`}
        variant="dark"
      />
      <View style={styles.container}>
        <ChipRow
          selected={starFilter}
          onSelect={setStarFilter}
          items={[
            { key: "ALL", label: "All" },
            { key: "5", label: "5 ★" },
            { key: "4", label: "4 ★" },
            { key: "3", label: "3 ★" },
            { key: "2", label: "2 ★" },
            { key: "1", label: "1 ★" },
          ]}
        />
        {loading && !reviews ? <LoadingView label="Loading reviews…" /> : null}
        {error ? <ErrorView message={error} onRetry={reload} /> : null}
        {filtered.length === 0 && !loading ? (
          <EmptyState title="No reviews yet" message="Ratings and reviews from customers appear here." />
        ) : null}
        {filtered.map((r) => (
          <Card key={r.id} style={styles.itemCard}>
            <View style={styles.rowBetween}>
              <Text style={typography.h3}>{r.raterName}</Text>
              <BadgePill label={`${r.rating} ★`} tone="brand" />
            </View>
            <Text style={{ marginTop: 4, color: colors.ink700 }}>{r.comment}</Text>
            {r.ownerReply ? (
              <Text style={{ marginTop: spacing.xs, color: colors.brand700, fontWeight: "600" }}>
                Replied: {r.ownerReply}
              </Text>
            ) : (
              <View style={{ marginTop: spacing.sm, gap: spacing.xs }}>
                <InputField
                  placeholder="Write a public reply…"
                  value={replies[r.id] ?? ""}
                  onChangeText={(txt) => setReplies((p) => ({ ...p, [r.id]: txt }))}
                />
                <Button
                  title="Reply"
                  size="sm"
                  onPress={async () => {
                    const txt = (replies[r.id] ?? "").trim();
                    if (!txt) return;
                    if (isProvider) {
                      await providerService.replyToReview(r.id, txt);
                    } else {
                      await businessService.replyToReview(r.id, txt);
                    }
                    showToast("Reply posted");
                    reload();
                  }}
                />
              </View>
            )}
          </Card>
        ))}
      </View>
    </AppScreen>
  );
}

/* ──────────────────────────────────────────────────────────────────────────
 * 12. LeadsInboxScreen (shared Business & Provider consoles)
 * ────────────────────────────────────────────────────────────────────────── */

interface UnifiedLead {
  id: string;
  fromUserId?: string;
  kind: string;
  name: string;
  avatar: string;
  phone?: string;
  text: string;
  time: string;
  handled: boolean;
}

export function LeadsInboxScreen({ route }: { route: any }) {
  const navigation = useNavigation<any>();
  const { isProvider, entityId } = useEntityConsoleTarget(route);
  const { showToast } = useApp();
  const { data: leads, loading, error, reload } = useApi<UnifiedLead[]>(async () => {
    if (!entityId) return [];
    const rows: any[] = isProvider
      ? await providerService.leads(entityId)
      : await businessService.leads(entityId);
    return rows.map((r) => ({
      id: r.id,
      fromUserId: r.fromUserId ?? undefined,
      kind: r.kind,
      name: r.name,
      avatar: r.avatar,
      phone: r.phone ?? undefined,
      text: r.text,
      time: r.time,
      handled: Boolean(r.handled),
    }));
  }, [entityId, isProvider]);

  const openLeadAction = (l: UnifiedLead) => {
    if (!entityId) return;
    if (l.kind === "QUESTION" && !isProvider) {
      navigation.navigate("QnaManager", { businessId: entityId });
    } else if (l.kind === "MESSAGE") {
      navigation.navigate("ConversationList", {
        scope: isProvider ? "PROVIDER" : "BUSINESS",
        entityId,
      });
    } else if (l.kind === "CALL" && l.phone) {
      Linking.openURL(`tel:${l.phone}`).catch(() => {});
    } else if (l.fromUserId) {
      navigation.navigate("PublicProfile", { userId: l.fromUserId });
    }
  };

  return (
    <AppScreen refreshing={loading} onRefresh={reload} contentStyle={{ paddingBottom: spacing.xxxl }}>
      <AppHeader title="Customer Reachouts" variant="dark" />
      <View style={styles.container}>
        {loading && !leads ? <LoadingView label="Loading leads…" /> : null}
        {error ? <ErrorView message={error} onRetry={reload} /> : null}
        {(leads ?? []).length === 0 && !loading ? (
          <EmptyState title="No reachouts yet" message="Calls, direction taps, story replies, and offer saves appear here." />
        ) : null}
        {(leads ?? []).map((l) => (
          <Card key={l.id} style={styles.itemCard} onPress={() => openLeadAction(l)}>
            <View style={styles.rowBetween}>
              <Text style={typography.h3}>{l.name}</Text>
              <BadgePill label={l.handled ? "Handled" : l.kind} tone={l.handled ? "success" : "brand"} />
            </View>
            <Text style={styles.subText}>{l.text} · {l.time}</Text>
            <View style={[styles.rowStart, { marginTop: spacing.sm, flexWrap: "wrap" }]}>
              <Button
                title={l.handled ? "Mark Unhandled" : "Mark Handled"}
                size="sm"
                variant="secondary"
                onPress={async () => {
                  if (isProvider) {
                    await providerService.markLeadHandled(l.id, !l.handled);
                  } else {
                    await businessService.markLeadHandled(l.id, !l.handled);
                  }
                  showToast(l.handled ? "Reopened" : "Marked handled");
                  reload();
                }}
              />
              {l.phone && l.kind === "CALL" ? (
                <Button
                  title="Call Back"
                  size="sm"
                  variant="ghost"
                  onPress={() => Linking.openURL(`tel:${l.phone}`).catch(() => {})}
                />
              ) : null}
            </View>
          </Card>
        ))}
      </View>
    </AppScreen>
  );
}

/* ──────────────────────────────────────────────────────────────────────────
 * 13. BulkDealsManagerScreen
 * ────────────────────────────────────────────────────────────────────────── */

export function BulkDealsManagerScreen({ route, navigation }: { route: any; navigation: any }) {
  const businessId = useResolvedBusinessId(route);
  const { showToast } = useApp();
  const [modalOpen, setModalOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [desc, setDesc] = useState("");
  const [regularPrice, setRegularPrice] = useState("");
  const [bulkPrice, setBulkPrice] = useState("");
  const [moq, setMoq] = useState("10");
  const [tier2Moq, setTier2Moq] = useState("");
  const [tier2Price, setTier2Price] = useState("");
  const [closesInDays, setClosesInDays] = useState("7");
  const [coverImage, setCoverImage] = useState("");

  const { data, loading, error, reload } = useApi(async () => {
    if (!businessId) return null;
    const [deals, pendingDeposits] = await Promise.all([
      bulkService.dealsForBusiness(businessId),
      bulkService.pendingDepositsForBusiness(businessId),
    ]);
    return { deals, pendingDeposits };
  }, [businessId]);

  const pickDealCover = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.8 });
    if (res.canceled || !res.assets[0]?.uri) return;
    try {
      setCoverImage(await uploadService.upload(res.assets[0].uri, "bulk-cover"));
    } catch {
      showToast("Cover upload failed");
    }
  };

  const createDeal = async () => {
    if (!businessId || !title.trim()) return;
    try {
      const tiers = [{ minQty: Number(moq) || 5, unitPrice: Number(bulkPrice) || Number(regularPrice) || 80 }];
      if (Number(tier2Moq) > (Number(moq) || 5) && Number(tier2Price) > 0) {
        tiers.push({ minQty: Number(tier2Moq), unitPrice: Number(tier2Price) });
      }
      const days = Math.max(1, Number(closesInDays) || 7);
      const closesAtISO = new Date(Date.now() + days * 86400_000).toISOString();
      await bulkService.createDeal(businessId, {
        title: title.trim(),
        description: desc.trim(),
        image: coverImage || undefined,
        regularPrice: Number(regularPrice) || 100,
        moq: Number(moq) || 5,
        tiers,
        closesAtISO,
      });
      setModalOpen(false);
      setTitle("");
      setDesc("");
      setTier2Moq("");
      setTier2Price("");
      setCoverImage("");
      showToast("Bulk deal launched!");
      reload();
    } catch (e: any) {
      showToast(e?.message || "Failed to launch bulk deal");
    }
  };

  return (
    <AppScreen refreshing={loading} onRefresh={reload} contentStyle={{ paddingBottom: spacing.xxxl }}>
      <AppHeader title="Bulk Deals Manager" variant="dark" />
      <View style={styles.container}>
        <Button title="Launch Bulk Campaign" onPress={() => setModalOpen(true)} style={{ marginBottom: spacing.md }} />
        {loading && !data ? <LoadingView label="Loading campaigns…" /> : null}
        {error ? <ErrorView message={error} onRetry={reload} /> : null}

        {(data?.pendingDeposits.length ?? 0) > 0 ? (
          <>
            <SectionHeader title="Deposits Awaiting Confirmation" />
            {data?.pendingDeposits.map((p) => (
              <Card key={`${p.dealId}-${p.userId}`} style={styles.itemCard}>
                <Text style={typography.h3}>{p.dealTitle} · ₹{p.depositAmount ?? 0}</Text>
                <Text style={styles.subText}>{p.pledgerName || "Buyer"} · {p.quantity} units</Text>
                <View style={[styles.rowStart, { marginTop: spacing.sm }]}>
                  <Button
                    title="Confirm"
                    size="sm"
                    onPress={async () => {
                      await bulkService.confirmDeposit(p.dealId, p.userId);
                      showToast("Deposit confirmed");
                      reload();
                    }}
                  />
                  <Button
                    title="Reject"
                    size="sm"
                    variant="secondary"
                    onPress={async () => {
                      await bulkService.rejectDeposit(p.dealId, p.userId);
                      showToast("Rejected");
                      reload();
                    }}
                  />
                </View>
              </Card>
            ))}
          </>
        ) : null}

        <SectionHeader title="Your Campaigns" style={{ marginTop: spacing.md }} />
        {(data?.deals ?? []).map((d: BulkDeal) => (
          <Card key={d.id} style={styles.itemCard}>
            <View style={styles.rowBetween}>
              <Text style={typography.h3}>{d.title}</Text>
              <BadgePill label={d.closedAtISO ? d.closeOutcome || "CLOSED" : "ACTIVE"} tone="brand" />
            </View>
            <Text style={styles.subText}>
              Pledged: {d.pledgedQuantity ?? 0} / MOQ {d.moq} · ₹{d.tiers[0]?.unitPrice ?? d.regularPrice}
            </Text>
            <View style={[styles.rowStart, { marginTop: spacing.sm }]}>
              <Button title="View" size="sm" variant="secondary" onPress={() => navigation.navigate("BulkDealDetail", { dealId: d.id })} />
              {!d.closedAtISO ? (
                <Button
                  title="Close & Fulfill"
                  size="sm"
                  onPress={async () => {
                    await bulkService.closeDeal(d.id, "FULFILLED");
                    showToast("Campaign closed as Fulfilled");
                    reload();
                  }}
                />
              ) : null}
            </View>
          </Card>
        ))}
      </View>

      <BottomSheetModal visible={modalOpen} title="New Bulk Campaign" onClose={() => setModalOpen(false)}>
        <View style={{ gap: spacing.md }}>
          <InputField label="Deal Title" value={title} onChangeText={setTitle} />
          <InputField label="Description" value={desc} onChangeText={setDesc} multiline />
          <InputField label="Regular Unit Price (₹)" value={regularPrice} onChangeText={setRegularPrice} keyboardType="number-pad" />
          <InputField label="Tier 1 Bulk Price (₹)" value={bulkPrice} onChangeText={setBulkPrice} keyboardType="number-pad" />
          <InputField label="Minimum Order Qty (MOQ)" value={moq} onChangeText={setMoq} keyboardType="number-pad" />
          <InputField label="Tier 2 Min Qty (optional)" value={tier2Moq} onChangeText={setTier2Moq} keyboardType="number-pad" />
          <InputField label="Tier 2 Price (₹, optional)" value={tier2Price} onChangeText={setTier2Price} keyboardType="number-pad" />
          <InputField label="Campaign Duration (days)" value={closesInDays} onChangeText={setClosesInDays} keyboardType="number-pad" />
          <Button title={coverImage ? "Cover Image Uploaded" : "Add Cover Photo (optional)"} size="sm" variant="secondary" onPress={() => void pickDealCover()} />
          <Button title="Publish Bulk Deal" onPress={createDeal} />
        </View>
      </BottomSheetModal>
    </AppScreen>
  );
}

/* ──────────────────────────────────────────────────────────────────────────
 * 14. PgResidentsManagerScreen
 * ────────────────────────────────────────────────────────────────────────── */

export function PgResidentsManagerScreen({ route }: { route: any }) {
  const businessId = useResolvedBusinessId(route);
  const { showToast } = useApp();
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [resName, setResName] = useState("");
  const [resPhone, setResPhone] = useState("");
  const [roomLabel, setRoomLabel] = useState("");
  const [bedLabel, setBedLabel] = useState("");
  const [monthlyRent, setMonthlyRent] = useState("8000");
  const [dueDay, setDueDay] = useState("5");
  const [depositAmount, setDepositAmount] = useState("8000");
  const [noticeOpen, setNoticeOpen] = useState(false);
  const [noticeTitle, setNoticeTitle] = useState("");
  const [noticeBody, setNoticeBody] = useState("");

  const { data, loading, error, reload } = useApi(async () => {
    if (!businessId) return null;
    const [residents, dues, tickets] = await Promise.all([
      pgService.listResidents(businessId),
      pgService.listRentDues(businessId),
      pgService.listTickets(businessId),
    ]);
    return { residents, dues, tickets };
  }, [businessId]);

  const addOrEditResident = async () => {
    if (!businessId || !resName.trim() || !resPhone.trim() || !roomLabel.trim()) return;
    try {
      await pgService.upsertResident({
        businessId,
        residentId: editingId,
        residentName: resName.trim(),
        residentPhone: resPhone.trim(),
        roomLabel: roomLabel.trim(),
        bedLabel: bedLabel.trim() || undefined,
        monthlyRent: Number(monthlyRent) || 5000,
        depositAmount: Number(depositAmount) || 0,
        dueDay: Math.min(28, Math.max(1, Number(dueDay) || 5)),
      });
      setModalOpen(false);
      setEditingId(undefined);
      setResName("");
      setResPhone("");
      setRoomLabel("");
      setBedLabel("");
      showToast(editingId ? "Resident updated" : "Resident added");
      reload();
    } catch (e: any) {
      showToast(e?.message || "Failed to save resident");
    }
  };

  const postWardenNotice = async () => {
    if (!businessId || !noticeTitle.trim()) return;
    try {
      await communityService.create({
        type: "ALERT",
        title: noticeTitle.trim(),
        body: noticeBody.trim() || "Warden announcement for hostel residents.",
        area: "PG / Hostel Notice",
        authorType: "business",
        authorRefId: businessId,
        severity: "INFO",
      });
      setNoticeOpen(false);
      setNoticeTitle("");
      setNoticeBody("");
      showToast("Warden notice published");
    } catch (e: any) {
      showToast(e?.message || "Failed to post notice");
    }
  };

  const monthKey = new Date().toISOString().slice(0, 7);

  return (
    <AppScreen refreshing={loading} onRefresh={reload} contentStyle={{ paddingBottom: spacing.xxxl }}>
      <AppHeader title="PG Residents & Rent" variant="dark" />
      <View style={styles.container}>
        <View style={[styles.rowStart, { marginBottom: spacing.md, flexWrap: "wrap" }]}>
          <Button
            title="Add Resident"
            size="sm"
            onPress={() => {
              setEditingId(undefined);
              setResName("");
              setResPhone("");
              setRoomLabel("");
              setBedLabel("");
              setModalOpen(true);
            }}
            style={styles.flex}
          />
          {businessId ? (
            <Button
              title={`Generate ${monthKey} Rent`}
              size="sm"
              variant="secondary"
              style={styles.flex}
              onPress={async () => {
                const res = await pgService.generateMonthlyRent(businessId, monthKey);
                showToast(`Generated ${res.generatedCount} rent ledger entries`);
                reload();
              }}
            />
          ) : null}
          <Button title="Warden Notice" size="sm" variant="secondary" onPress={() => setNoticeOpen(true)} />
        </View>

        {loading && !data ? <LoadingView label="Loading PG records…" /> : null}
        {error ? <ErrorView message={error} onRetry={reload} /> : null}

        <SectionHeader title={`Residents (${data?.residents.length ?? 0})`} />
        {(data?.residents ?? []).map((r) => (
          <Card key={r.id} style={styles.itemCard}>
            <View style={styles.rowBetween}>
              <Text style={typography.h3}>
                {r.residentName} · Room {r.roomLabel}{r.bedLabel ? ` (${r.bedLabel})` : ""}
              </Text>
              <BadgePill label={r.status} tone={r.status === "ACTIVE" ? "success" : "warning"} />
            </View>
            <Text style={styles.subText}>
              ₹{r.monthlyRent}/mo (Due day {r.dueDay}) · Deposit ₹{r.depositAmount ?? 0} · Invite: {r.inviteCode || r.linkStatus}
            </Text>
            <View style={[styles.rowStart, { marginTop: spacing.xs }]}>
              <Button
                title="Edit"
                size="sm"
                variant="secondary"
                onPress={() => {
                  setEditingId(r.id);
                  setResName(r.residentName);
                  setResPhone(r.residentPhone);
                  setRoomLabel(r.roomLabel);
                  setBedLabel(r.bedLabel || "");
                  setMonthlyRent(String(r.monthlyRent));
                  setDueDay(String(r.dueDay || 5));
                  setDepositAmount(String(r.depositAmount ?? 0));
                  setModalOpen(true);
                }}
              />
              {r.status !== "MOVED_OUT" ? (
                <Button
                  title="Mark Notice / Move Out"
                  size="sm"
                  variant="secondary"
                  onPress={async () => {
                    const next: PgResidentStatus = r.status === "ACTIVE" ? "NOTICE" : "MOVED_OUT";
                    await pgService.updateResidentStatus(r.id, next);
                    showToast(`Resident marked ${next}`);
                    reload();
                  }}
                />
              ) : null}
            </View>
          </Card>
        ))}

        <SectionHeader title="Pending Rent Claims" style={{ marginTop: spacing.md }} />
        {(data?.dues ?? [])
          .filter((d) => d.status === "PENDING_CONFIRM" || d.status === "UNPAID")
          .map((d) => (
            <Card key={d.id} style={styles.itemCard}>
              <Text style={typography.h3}>{d.residentName} · ₹{d.amount} ({d.billingMonth})</Text>
              <Text style={styles.subText}>{d.status} · Room {d.roomLabel}</Text>
              <View style={[styles.rowStart, { marginTop: spacing.xs }]}>
                <Button
                  title="Mark Cash Paid"
                  size="sm"
                  onPress={async () => {
                    await pgService.decideRentPayment(d.id, d.status === "PENDING_CONFIRM" ? "CONFIRM" : "MARK_CASH_PAID");
                    showToast("Rent marked paid");
                    reload();
                  }}
                />
                {d.status === "PENDING_CONFIRM" ? (
                  <Button
                    title="Reject Claim"
                    size="sm"
                    variant="secondary"
                    onPress={async () => {
                      await pgService.decideRentPayment(d.id, "REJECT", "Not received");
                      reload();
                    }}
                  />
                ) : null}
              </View>
            </Card>
          ))}

        {(data?.tickets.length ?? 0) > 0 ? (
          <>
            <SectionHeader title="Maintenance Tickets" style={{ marginTop: spacing.md }} />
            {data?.tickets.map((t) => (
              <Card key={t.id} style={styles.itemCard}>
                <View style={styles.rowBetween}>
                  <Text style={typography.h3}>{t.title}</Text>
                  <BadgePill label={t.status} tone={t.status === "RESOLVED" ? "success" : "warning"} />
                </View>
                <Text style={styles.subText}>{t.residentName} · Room {t.roomLabel}</Text>
                {t.status !== "RESOLVED" ? (
                  <Button
                    title={t.status === "OPEN" ? "Start Work" : "Mark Resolved"}
                    size="sm"
                    variant="secondary"
                    style={{ marginTop: spacing.xs }}
                    onPress={async () => {
                      const next: PgTicketStatus = t.status === "OPEN" ? "IN_PROGRESS" : "RESOLVED";
                      await pgService.updateTicketStatus(t.id, next);
                      reload();
                    }}
                  />
                ) : null}
              </Card>
            ))}
          </>
        ) : null}
      </View>

      <BottomSheetModal visible={modalOpen} title={editingId ? "Edit PG Resident" : "Add PG Resident"} onClose={() => setModalOpen(false)}>
        <View style={{ gap: spacing.md }}>
          <InputField label="Resident Name" value={resName} onChangeText={setResName} />
          <InputField label="Phone" value={resPhone} onChangeText={setResPhone} keyboardType="phone-pad" />
          <InputField label="Room Label" value={roomLabel} onChangeText={setRoomLabel} placeholder="e.g. 204" />
          <InputField label="Bed Label (optional)" value={bedLabel} onChangeText={setBedLabel} placeholder="e.g. Bed A" />
          <InputField label="Monthly Rent (₹)" value={monthlyRent} onChangeText={setMonthlyRent} keyboardType="number-pad" />
          <InputField label="Monthly Due Day (1–28)" value={dueDay} onChangeText={setDueDay} keyboardType="number-pad" />
          <InputField label="Security Deposit (₹)" value={depositAmount} onChangeText={setDepositAmount} keyboardType="number-pad" />
          <Button title={editingId ? "Update Resident" : "Save Resident"} onPress={addOrEditResident} />
        </View>
      </BottomSheetModal>

      <BottomSheetModal visible={noticeOpen} title="Post Warden Notice" subtitle="Broadcast an update for hostel residents" onClose={() => setNoticeOpen(false)}>
        <View style={{ gap: spacing.md }}>
          <InputField label="Notice Headline" value={noticeTitle} onChangeText={setNoticeTitle} placeholder="e.g. Water tank cleaning on Sunday 9–11 AM" />
          <InputField label="Details" value={noticeBody} onChangeText={setNoticeBody} multiline numberOfLines={3} />
          <Button title="Publish Notice" onPress={() => void postWardenNotice()} />
        </View>
      </BottomSheetModal>
    </AppScreen>
  );
}

/* ──────────────────────────────────────────────────────────────────────────
 * 15. BusinessFeaturesScreen
 * ────────────────────────────────────────────────────────────────────────── */

export function BusinessFeaturesScreen({ route }: { route: any }) {
  const businessId = useResolvedBusinessId(route);
  const { showToast } = useApp();
  const { data: biz, loading, reload } = useApi<Business | undefined>(
    () => (businessId ? businessService.get(businessId) : Promise.resolve(undefined)),
    [businessId],
  );

  const opts = sellerFeatureOptions("business");
  const current: SellerFeature[] = biz?.featuresConfigured
    ? (biz.enabledFeatures ?? [])
    : opts;

  const flip = async (feat: SellerFeature) => {
    if (!businessId) return;
    const next = toggleSellerFeature(current, feat);
    try {
      await businessService.update(businessId, {
        featuresConfigured: true,
        enabledFeatures: next,
      });
      showToast("Feature list updated");
      reload();
    } catch (e: any) {
      showToast(e?.message || "Failed to update feature");
    }
  };

  return (
    <AppScreen refreshing={loading} onRefresh={reload} contentStyle={{ paddingBottom: spacing.xxxl }}>
      <AppHeader title="Business Features" variant="dark" />
      <View style={styles.container}>
        <Card style={{ padding: spacing.md }}>
          {opts.map((f) => (
            <View key={f} style={styles.featureRow}>
              <Text style={[typography.h3, styles.flex]}>{SELLER_FEATURES[f]}</Text>
              <Switch
                value={current.includes(f)}
                onValueChange={() => flip(f)}
                trackColor={{ true: colors.brand500 }}
              />
            </View>
          ))}
        </Card>
      </View>
    </AppScreen>
  );
}

/* ──────────────────────────────────────────────────────────────────────────
 * 16. VerificationCenterScreen
 * ────────────────────────────────────────────────────────────────────────── */

export function VerificationCenterScreen({ route }: { route: any }) {
  const businessId = useResolvedBusinessId(route);
  const { showToast } = useApp();
  const [docs, setDocs] = useState<{ uri: string; type?: string; name?: string }[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const { data: biz, loading, reload } = useApi<Business | undefined>(
    () => (businessId ? businessService.get(businessId) : Promise.resolve(undefined)),
    [businessId],
  );

  const pickDoc = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return;
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.85 });
    if (res.canceled || !res.assets?.[0]?.uri) return;
    const a = res.assets[0];
    setDocs((prev) => [...prev, { uri: a.uri, type: a.mimeType || "image/jpeg", name: a.fileName || "doc.jpg" }]);
  };

  const submit = async () => {
    if (!businessId || docs.length === 0) return;
    setSubmitting(true);
    try {
      await businessService.submitVerification(businessId, docs);
      setDocs([]);
      showToast("Documents submitted for review");
      reload();
    } catch (e: any) {
      showToast(e?.message || "Verification upload failed");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppScreen refreshing={loading} onRefresh={reload}>
      <AppHeader title="Business Verification" variant="dark" />
      <View style={styles.container}>
        <Card style={{ padding: spacing.lg, gap: spacing.md }}>
          <View style={styles.rowBetween}>
            <Text style={typography.h3}>Current Status</Text>
            <BadgePill
              label={biz?.verificationStatus || "NONE"}
              tone={biz?.verificationStatus === "APPROVED" ? "success" : "warning"}
            />
          </View>
          {biz?.verificationReason ? (
            <Text style={{ color: colors.red500, fontSize: 13 }}>Note: {biz.verificationReason}</Text>
          ) : null}
          <Text style={styles.subText}>
            Upload clear photos of shop license / GST / owner ID. Documents are stored privately for reviewer check only.
          </Text>
          <Button title={`Pick Document Photo (${docs.length} queued)`} variant="secondary" onPress={pickDoc} />
          <Button title="Submit for Review" loading={submitting} disabled={docs.length === 0} onPress={submit} />
        </Card>
      </View>
    </AppScreen>
  );
}

/* ──────────────────────────────────────────────────────────────────────────
 * 17. BusinessSettingsScreen
 * ────────────────────────────────────────────────────────────────────────── */

export function BusinessSettingsScreen({ route, navigation }: { route: any; navigation: any }) {
  const businessId = useResolvedBusinessId(route);
  const { showToast } = useApp();
  const { data: biz, loading, reload } = useApi<Business | undefined>(
    () => (businessId ? businessService.get(businessId) : Promise.resolve(undefined)),
    [businessId],
  );

  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [upiId, setUpiId] = useState("");
  const [deliveryEnabled, setDeliveryEnabled] = useState(false);
  const [deliveryFee, setDeliveryFee] = useState("0");
  const [teamIdentifier, setTeamIdentifier] = useState("");

  React.useEffect(() => {
    if (biz) {
      setName(biz.name);
      setPhone(biz.phone || "");
      setUpiId(biz.upiId || "");
      setDeliveryEnabled(Boolean(biz.deliveryEnabled));
      setDeliveryFee(String(biz.deliveryFee ?? 0));
    }
  }, [biz]);

  const save = async () => {
    if (!businessId) return;
    try {
      await businessService.update(businessId, {
        name: name.trim(),
        phone: phone.trim(),
        upiId: upiId.trim() || undefined,
        deliveryEnabled,
        deliveryFee: Number(deliveryFee) || 0,
      });
      showToast("Business settings updated");
      reload();
    } catch (e: any) {
      showToast(e?.message || "Save failed");
    }
  };

  const inviteTeam = async () => {
    if (!businessId || !teamIdentifier.trim()) return;
    try {
      await businessAccessService.grantTeamMember(businessId, teamIdentifier.trim(), [
        "appointments",
        "queue",
        "catalog",
        "leads",
        "delivery",
      ]);
      setTeamIdentifier("");
      showToast("Staff access granted!");
    } catch (e: any) {
      showToast(e?.message || "Could not grant team access");
    }
  };

  return (
    <AppScreen refreshing={loading} onRefresh={reload} contentStyle={{ paddingBottom: spacing.xxxl }}>
      <AppHeader title="Store Settings & Team" variant="dark" />
      <View style={styles.container}>
        <Card style={{ padding: spacing.lg, gap: spacing.md, marginBottom: spacing.md }}>
          <InputField label="Store Name" value={name} onChangeText={setName} />
          <InputField label="Phone" value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
          <InputField label="UPI ID" value={upiId} onChangeText={setUpiId} autoCapitalize="none" />
          <View style={styles.rowBetween}>
            <Text style={typography.h3}>Enable Home Delivery</Text>
            <Switch value={deliveryEnabled} onValueChange={setDeliveryEnabled} trackColor={{ true: colors.brand500 }} />
          </View>
          {deliveryEnabled ? (
            <InputField label="Flat Delivery Fee (₹)" value={deliveryFee} onChangeText={setDeliveryFee} keyboardType="number-pad" />
          ) : null}
          <Button title="Save Store Settings" onPress={save} />
        </Card>

        <Card style={{ padding: spacing.lg, gap: spacing.sm, marginBottom: spacing.md }}>
          <Text style={typography.h3}>Invite Staff / Rider Team Member</Text>
          <InputField
            placeholder="Phone number, email, or @username"
            value={teamIdentifier}
            onChangeText={setTeamIdentifier}
            autoCapitalize="none"
          />
          <Button title="Grant Team Access" variant="secondary" onPress={inviteTeam} />
        </Card>

        {businessId ? (
          <Button
            title="Delete Business Listing"
            variant="danger"
            onPress={() => {
              Alert.alert("Delete business?", "This removes your listing.", [
                { text: "Cancel", style: "cancel" },
                {
                  text: "Delete",
                  style: "destructive",
                  onPress: async () => {
                    await businessService.delete(businessId);
                    showToast("Business deleted");
                    navigation.navigate("CustomerTabs");
                  },
                },
              ]);
            }}
          />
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
  itemCard: { padding: spacing.md, marginBottom: spacing.sm },
  featureRow: { flexDirection: "row", alignItems: "center", paddingVertical: spacing.sm, borderBottomWidth: 1, borderBottomColor: colors.lineSoft },
});

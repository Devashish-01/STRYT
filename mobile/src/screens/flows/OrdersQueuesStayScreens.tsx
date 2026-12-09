import React, { useState } from "react";
import { Alert, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { errorMessage } from "@/core/lib/errorMessage";
import { appointmentService, businessService, pgService } from "@/core/services";
import type { PaymentMethod, PgTicketCategory } from "@/core/types";
import { GradientBox } from "@/components/brand/StrytBrand";
import { DeliveryTrackCard } from "@/components/ui/WebMatchedUI";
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
} from "@/components/ui/AppPrimitives";
import { BottomSheetModal, PaymentMethodPanel } from "@/components/ui/ModalsAndSheets";
import { usePullToRefresh } from "@/hooks/usePullToRefresh";
import { useQuery, useQueryWithRealtime } from "@/hooks/useApi";
import { useApp } from "@/store";
import { colors, spacing, typography } from "@/theme/tokens";

export function MyAppointmentsScreen() {
  const { user, showToast } = useApp();
  const [payingApptId, setPayingApptId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const { data: appts, loading, error, refetch } = useQueryWithRealtime(
    () => (user.id ? appointmentService.listForCustomer(user.id) : Promise.resolve([])),
    "appointments",
    [user.id],
    user.id ? `customer_id=eq.${user.id}` : undefined,
  );
  const { refreshing, onRefresh } = usePullToRefresh(refetch);

  const activePaying = (appts ?? []).find((a) => a.id === payingApptId);

  const submitClaim = async (method: PaymentMethod, reference?: string) => {
    if (!activePaying) return;
    setBusy(true);
    try {
      await appointmentService.claimPayment(
        activePaying.id,
        method,
        activePaying.packagePrice ?? 0,
        reference ?? null,
      );
      setPayingApptId(null);
      refetch();
      showToast("Payment claim submitted");
    } catch (e) {
      showToast(errorMessage(e, "Payment claim failed"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AppScreen refreshing={refreshing} onRefresh={onRefresh}>
      <AppHeader title="My Orders & Bookings" />
      <View style={styles.body}>
        {loading && !(appts?.length) ? (
          <LoadingView />
        ) : error ? (
          <ErrorView onRetry={refetch} />
        ) : (appts ?? []).length === 0 ? (
          <EmptyState title="No bookings or orders yet" />
        ) : (
          (appts ?? []).map((a) => {
            const isDelivery = Boolean(
              a.fulfillmentType === "DELIVERY" || a.deliveryEtaText,
            );
            const stepIndex =
              a.status === "COMPLETED"
                ? 4
                : a.status === "ACCEPTED"
                  ? a.deliveryEtaText
                    ? 2
                    : 1
                  : 0;
            return (
              <Card key={a.id}>
                {isDelivery && a.status !== "CANCELLED" && a.status !== "REJECTED" ? (
                  <DeliveryTrackCard
                    shopName={a.targetName}
                    status={a.status}
                    etaText={a.deliveryEtaText ?? undefined}
                    stepIndex={stepIndex}
                  />
                ) : (
                  <View style={styles.rowBetween}>
                    <View style={styles.flex}>
                      <Text style={typography.h3}>{a.targetName}</Text>
                      <Text style={styles.smallMeta}>
                        {a.dateLabel} • {a.timeLabel}
                      </Text>
                    </View>
                    <BadgePill
                      label={a.status}
                      tone={
                        a.status === "ACCEPTED" || a.status === "COMPLETED"
                          ? "green"
                          : a.status === "PENDING"
                            ? "amber"
                            : "neutral"
                      }
                    />
                  </View>
                )}
                {a.packageName ? (
                  <Text style={typography.body}>
                    {a.packageName} {a.packagePrice ? `• ₹${a.packagePrice}` : ""}
                  </Text>
                ) : null}
                <View style={styles.rowGap}>
                  {a.paymentStatus !== "PAID" &&
                  (a.packagePrice ?? 0) > 0 &&
                  a.status !== "CANCELLED" &&
                  a.status !== "REJECTED" ? (
                    <Button
                      label="Pay"
                      size="sm"
                      style={styles.flex}
                      onPress={() => setPayingApptId(a.id)}
                    />
                  ) : null}
                  {a.status === "PENDING" || a.status === "ACCEPTED" ? (
                    <Button
                      label="Cancel"
                      size="sm"
                      variant="ghost"
                      onPress={async () => {
                        await appointmentService.updateStatus(a.id, "CANCELLED");
                        refetch();
                        showToast("Booking cancelled");
                      }}
                    />
                  ) : null}
                </View>
              </Card>
            );
          })
        )}
      </View>

      <BottomSheetModal
        visible={Boolean(activePaying)}
        title={`Pay ${activePaying?.targetName ?? ""}`}
        onClose={() => setPayingApptId(null)}
      >
        {activePaying ? (
          <PaymentMethodPanel
            amount={activePaying.packagePrice ?? 0}
            payeeName={activePaying.targetName}
            note={activePaying.packageName}
            submitting={busy}
            onSubmitClaim={submitClaim}
          />
        ) : null}
      </BottomSheetModal>
    </AppScreen>
  );
}

export function MyQueuesScreen() {
  const { user, showToast } = useApp();
  const [qTab, setQTab] = useState<"ACTIVE" | "HISTORY">("ACTIVE");
  const { data: queues, loading, error, refetch } = useQueryWithRealtime(
    () => (user.id ? businessService.myQueues() : Promise.resolve([])),
    "queue_tokens",
    [user.id],
    user.id ? `customer_user_id=eq.${user.id}` : undefined,
  );
  const { refreshing, onRefresh } = usePullToRefresh(refetch);

  const activeList = (queues ?? []).filter(
    (q) =>
      q.status === "WAITING" ||
      q.status === "CALLED" ||
      (q.status === "SERVED" && (q.paymentStatus ?? "UNPAID") !== "PAID"),
  );
  const historyList = (queues ?? []).filter((q) => !activeList.includes(q));
  const shown = qTab === "ACTIVE" ? activeList : historyList;

  return (
    <AppScreen refreshing={refreshing} onRefresh={onRefresh}>
      <AppHeader title="My Live Queues" />
      <View style={styles.qTabs}>
        {(["ACTIVE", "HISTORY"] as const).map((tKey) => {
          const active = qTab === tKey;
          const count = tKey === "ACTIVE" ? activeList.length : historyList.length;
          return (
            <TouchableOpacity
              key={tKey}
              onPress={() => setQTab(tKey)}
              style={[styles.qTabCell, active && styles.qTabCellOn]}
            >
              <Text style={[styles.qTabLabel, active && styles.qTabLabelOn]}>
                {tKey === "ACTIVE" ? "Active" : "History"} ({count})
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <View style={styles.body}>
        {loading && !(queues?.length) ? (
          <LoadingView />
        ) : error ? (
          <ErrorView onRetry={refetch} />
        ) : shown.length === 0 ? (
          <EmptyState
            title={qTab === "ACTIVE" ? "Not in any live queue" : "No past queues yet"}
          />
        ) : (
          shown.map((q) => {
            const called = q.status === "CALLED";
            return (
              <Card
                key={q.tokenId}
                style={called ? styles.queueCalledCard : undefined}
              >
                <View style={styles.queueRow}>
                  <GradientBox
                    colors={called ? [colors.green500, colors.green600] : [colors.brand500, colors.pink500]}
                    style={styles.tokenCircle}
                  >
                    <Text style={styles.tokenNum}>#{q.position}</Text>
                  </GradientBox>
                  <View style={styles.flex}>
                    <View style={styles.rowBetween}>
                      <Text style={typography.h3} numberOfLines={1}>
                        {q.businessName}
                      </Text>
                      <BadgePill
                        label={called ? "YOUR TURN" : q.status}
                        tone={called ? "green" : "pink"}
                      />
                    </View>
                    <Text style={typography.small}>
                      {called
                        ? "Head inside now — your token is called"
                        : `${q.peopleAhead} ahead • ~${q.estWaitMin ?? 0} min wait`}
                    </Text>
                  </View>
                </View>

                {q.status === "WAITING" || q.status === "CALLED" ? (
                  <Button
                    label="Leave queue"
                    size="sm"
                    variant="ghost"
                    onPress={() =>
                      Alert.alert(
                        "Leave queue?",
                        `Give up your spot #${q.position} at ${q.businessName}?`,
                        [
                          { text: "Stay", style: "cancel" },
                          {
                            text: "Leave",
                            style: "destructive",
                            onPress: async () => {
                              await businessService.leaveQueueToken(q.tokenId);
                              refetch();
                              showToast("Left queue");
                            },
                          },
                        ],
                      )
                    }
                  />
                ) : null}
              </Card>
            );
          })
        )}
      </View>
    </AppScreen>
  );
}

export function MyStayScreen() {
  const { user, showToast } = useApp();
  const [inviteCode, setInviteCode] = useState("");
  const [payingDueId, setPayingDueId] = useState<string | null>(null);
  const [ticketCat, setTicketCat] = useState<PgTicketCategory>("MAINTENANCE");
  const [ticketTitle, setTicketTitle] = useState("");
  const [ticketDesc, setTicketDesc] = useState("");
  const [busy, setBusy] = useState(false);

  const { data: stays, loading, refetch: refetchStays } = useQuery(
    () => (user.id ? pgService.myStays() : Promise.resolve([])),
    [user.id],
  );
  const { data: invites, refetch: refetchInvites } = useQuery(
    () => (user.id ? pgService.myPendingInvites() : Promise.resolve([])),
    [user.id],
  );

  const primaryStay = stays?.[0];
  const { data: dues, refetch: refetchDues } = useQuery(
    () => (primaryStay ? pgService.myDues(primaryStay.residentId) : Promise.resolve([])),
    [primaryStay?.residentId],
  );
  const { data: tickets, refetch: refetchTickets } = useQuery(
    () => (primaryStay ? pgService.myTickets(primaryStay.residentId) : Promise.resolve([])),
    [primaryStay?.residentId],
  );

  const payingDue = (dues ?? []).find((d) => d.id === payingDueId);

  const claimCode = async () => {
    if (!inviteCode.trim()) return;
    setBusy(true);
    try {
      await pgService.acceptInvite({ inviteCode: inviteCode.trim().toUpperCase() });
      setInviteCode("");
      await Promise.all([refetchStays(), refetchInvites()]);
      showToast("Stay linked!");
    } catch (e) {
      showToast(errorMessage(e, "Invalid invite code"));
    } finally {
      setBusy(false);
    }
  };

  const raiseTicket = async () => {
    if (!primaryStay || !ticketTitle.trim()) return;
    setBusy(true);
    try {
      await pgService.createTicket(primaryStay.residentId, ticketCat, ticketTitle.trim(), ticketDesc.trim());
      setTicketTitle("");
      setTicketDesc("");
      refetchTickets();
      showToast("Ticket submitted to warden");
    } catch (e) {
      showToast(errorMessage(e, "Couldn't raise ticket"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AppScreen>
      <AppHeader title="My PG / Hostel Stay" />
      <ScrollView contentContainerStyle={styles.body}>
        {loading ? <LoadingView /> : null}

        {(invites ?? []).map((inv) => (
          <Card key={inv.residentId}>
            <BadgePill label="Pending Stay Invite" tone="pink" />
            <Text style={typography.h2}>{inv.businessName}</Text>
            <Text style={typography.small}>
              Room {inv.roomLabel} {inv.bedLabel ? `• Bed ${inv.bedLabel}` : ""} • ₹{inv.monthlyRent}/mo
            </Text>
            <View style={styles.rowGap}>
              <Button
                label="Accept stay"
                size="sm"
                style={styles.flex}
                onPress={async () => {
                  await pgService.acceptInvite({ residentId: inv.residentId });
                  await Promise.all([refetchStays(), refetchInvites()]);
                  showToast("Welcome to your PG!");
                }}
              />
              <Button
                label="Decline"
                size="sm"
                variant="ghost"
                onPress={async () => {
                  await pgService.declineInvite(inv.residentId);
                  refetchInvites();
                }}
              />
            </View>
          </Card>
        ))}

        {primaryStay ? (
          <>
            <GradientBox colors={[colors.brand500, colors.brand800]} style={styles.stayHero}>
              <BadgePill label={primaryStay.status} tone="green" />
              <Text style={styles.stayHeroName}>{primaryStay.businessName}</Text>
              <Text style={styles.stayHeroMeta}>
                Room {primaryStay.roomLabel}
                {primaryStay.bedLabel ? ` • Bed ${primaryStay.bedLabel}` : ""} • ₹{primaryStay.monthlyRent}/month
              </Text>
            </GradientBox>

            <Text style={typography.h2}>Rent & Dues</Text>
            {(dues ?? []).length === 0 ? (
              <EmptyState title="No rent dues posted yet" />
            ) : (
              (dues ?? []).map((due) => (
                <Card key={due.id}>
                  <View style={styles.rowBetween}>
                    <View>
                      <Text style={typography.h3}>{due.title}</Text>
                      <Text style={typography.small}>
                        ₹{due.amount} • Due {due.dueDate}
                      </Text>
                    </View>
                    <BadgePill
                      label={due.status}
                      tone={due.status === "PAID" ? "green" : due.status === "PENDING_CONFIRM" ? "blue" : "amber"}
                    />
                  </View>
                  {due.status === "UNPAID" || due.status === "WAIVED" ? (
                    due.status === "UNPAID" ? (
                      <Button label="Pay rent" size="sm" onPress={() => setPayingDueId(due.id)} />
                    ) : null
                  ) : null}
                </Card>
              ))
            )}

            <Text style={typography.h2}>Support & Maintenance Tickets</Text>
            <Card>
              <ChipRow<PgTicketCategory>
                selected={ticketCat}
                onSelect={setTicketCat}
                items={[
                  { key: "MAINTENANCE", label: "Maintenance" },
                  { key: "CLEANING", label: "Cleaning" },
                  { key: "WIFI", label: "Wi-Fi" },
                  { key: "FOOD", label: "Food" },
                  { key: "OTHER", label: "Other" },
                ]}
              />
              <InputField label="Issue" value={ticketTitle} onChangeText={setTicketTitle} placeholder="e.g. Geyser not heating" />
              <InputField label="Notes" value={ticketDesc} onChangeText={setTicketDesc} multiline />
              <Button label="Raise ticket" size="sm" onPress={() => void raiseTicket()} loading={busy} />
            </Card>

            {(tickets ?? []).map((t) => (
              <Card key={t.id}>
                <View style={styles.rowBetween}>
                  <Text style={typography.h3}>{t.title}</Text>
                  <BadgePill label={t.status} tone={t.status === "RESOLVED" ? "green" : "amber"} />
                </View>
                {t.resolutionNote ? <Text style={typography.small}>Note: {t.resolutionNote}</Text> : null}
              </Card>
            ))}
          </>
        ) : (
          <Card>
            <Text style={typography.h3}>Join with PG Invite Code</Text>
            <InputField
              value={inviteCode}
              onChangeText={setInviteCode}
              placeholder="6-character code from your PG owner"
              autoCapitalize="characters"
            />
            <Button label="Claim stay" onPress={() => void claimCode()} loading={busy} />
          </Card>
        )}
      </ScrollView>

      <BottomSheetModal
        visible={Boolean(payingDue)}
        title={payingDue?.title ?? "Pay Rent"}
        onClose={() => setPayingDueId(null)}
      >
        {payingDue && primaryStay ? (
          <PaymentMethodPanel
            amount={payingDue.amount}
            upiId={primaryStay.businessUpiId}
            payeeName={primaryStay.businessName}
            note={payingDue.title}
            submitting={busy}
            onSubmitClaim={async (method, ref) => {
              setBusy(true);
              try {
                await pgService.claimRentPayment(payingDue.id, method, ref ?? null);
                setPayingDueId(null);
                refetchDues();
                showToast("Rent claim submitted");
              } catch (e) {
                showToast(errorMessage(e, "Rent claim failed"));
              } finally {
                setBusy(false);
              }
            }}
          />
        ) : null}
      </BottomSheetModal>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  body: { padding: spacing.md, gap: spacing.sm },
  rowGap: { flexDirection: "row", alignItems: "center", gap: spacing.xs },
  rowBetween: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.sm },
  smallMeta: { ...typography.small },
  qTabs: {
    flexDirection: "row",
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  qTabCell: {
    flex: 1,
    paddingVertical: 12,
    alignItems: "center",
    borderBottomWidth: 2,
    borderBottomColor: "transparent",
  },
  qTabCellOn: { borderBottomColor: colors.brand600 },
  qTabLabel: { fontSize: 13.5, fontWeight: "600", color: colors.ink500 },
  qTabLabelOn: { color: colors.brand700, fontWeight: "800" },
  queueRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  queueCalledCard: { borderColor: colors.green400, backgroundColor: colors.green50 },
  tokenCircle: {
    width: 54,
    height: 54,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  tokenNum: { color: "#ffffff", fontSize: 17, fontWeight: "900" },
  stayHero: {
    borderRadius: 20,
    padding: spacing.lg,
    gap: 6,
  },
  stayHeroName: { fontSize: 22, fontWeight: "800", color: "#ffffff" },
  stayHeroMeta: { fontSize: 14, fontWeight: "600", color: "rgba(255,255,255,0.88)" },
});

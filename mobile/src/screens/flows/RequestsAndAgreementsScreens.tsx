import React, { useMemo, useState } from "react";
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useNavigation, useRoute } from "@react-navigation/native";
import { Star } from "phosphor-react-native";
import { errorMessage } from "@/core/lib/errorMessage";
import { filterMarketplaceCategories } from "@/core/lib/marketplaceScope";
import { shareContent } from "@/core/lib/nativeUtils";
import { trackingUrl } from "@/core/lib/trackingLink";
import { catalogService, requestService } from "@/core/services";
import type { PaymentMethod } from "@/core/types";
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
import { useQuery, useQueryWithRealtime } from "@/hooks/useApi";
import { useApp } from "@/store";
import { colors, radii, spacing, typography } from "@/theme/tokens";

export function AskComposeScreen() {
  const navigation = useNavigation<any>();
  const { user, showToast } = useApp();

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [categoryId, setCategoryId] = useState<string>("");
  const [budgetMax, setBudgetMax] = useState("");
  const [isUrgent, setIsUrgent] = useState(false);
  const [busy, setBusy] = useState(false);

  const { data: cats } = useQuery(() => catalogService.getCategories(), [], "ask:categories");
  const topCats = useMemo(
    () => filterMarketplaceCategories(cats ?? []).filter((c) => !c.parentId).slice(0, 12),
    [cats],
  );

  const submit = async () => {
    if (!title.trim()) {
      showToast("Describe what you need");
      return;
    }
    setBusy(true);
    try {
      const cat = topCats.find((c) => c.id === categoryId) ?? topCats[0];
      const created = await requestService.create({
        title: title.trim(),
        description: description.trim(),
        categoryId: cat?.id ?? null,
        categoryName: cat?.name ?? "General",
        area: user.area || "Neighborhood",
        lat: user.lat || undefined,
        lng: user.lng || undefined,
        radiusKm: user.notificationRadiusKm || 5,
        budgetMax: budgetMax ? Number(budgetMax) : undefined,
        isUrgent,
      });
      showToast("Posted to nearby pros & shops");
      navigation.replace("RequestDetail", { requestId: created.id });
    } catch (e) {
      showToast(errorMessage(e, "Couldn't post request"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AppScreen>
      <AppHeader title="Ask Your Street" subtitle="Get competitive quotes nearby" />
      <ScrollView contentContainerStyle={styles.body}>
        <Card>
          <InputField
            label="What do you need?"
            value={title}
            onChangeText={setTitle}
            placeholder="e.g. Need electrician for MCB trip today"
          />
          <InputField
            label="Details"
            value={description}
            onChangeText={setDescription}
            placeholder="Timing, flat/floor, specific requirements…"
            multiline
          />
          <InputField
            label="Estimated budget (₹, optional)"
            value={budgetMax}
            onChangeText={setBudgetMax}
            keyboardType="number-pad"
            placeholder="e.g. 500"
          />
          <Text style={typography.h3}>Category</Text>
          <ChipRow<string>
            selected={categoryId || topCats[0]?.id || ""}
            onSelect={setCategoryId}
            items={topCats.map((c) => ({ key: c.id, label: `${c.icon} ${c.name}` }))}
          />
          <TouchableOpacity
            onPress={() => setIsUrgent((u) => !u)}
            style={[styles.toggleRow, isUrgent && styles.toggleRowOn]}
          >
            <Text style={typography.h3}>Mark as Urgent</Text>
            <BadgePill label={isUrgent ? "URGENT" : "Normal"} tone={isUrgent ? "red" : "neutral"} />
          </TouchableOpacity>
          <Button label="Broadcast request" onPress={() => void submit()} loading={busy} />
        </Card>
      </ScrollView>
    </AppScreen>
  );
}

export function RequestDetailScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const requestId: string = route.params?.requestId ?? "";
  const { user, ownedBusinessIds, ownedProviderId, showToast } = useApp();

  const [counterTargetId, setCounterTargetId] = useState<string | null>(null);
  const [counterAmount, setCounterAmount] = useState("");
  const [counterNote, setCounterNote] = useState("");
  const [busy, setBusy] = useState(false);

  const { data: req, loading, error, refetch } = useQueryWithRealtime(
    () => requestService.get(requestId, user.lat || 0, user.lng || 0),
    "proposals",
    [requestId, user.lat, user.lng],
    `request_id=eq.${requestId}`,
  );

  if (loading && !req) return <LoadingView />;
  if (error || !req) return <ErrorView message="Request not found." onRetry={refetch} />;

  const isRequester = req.requesterUserId === user.id;
  const isSeller = ownedBusinessIds.length > 0 || Boolean(ownedProviderId);

  const accept = async (proposalId: string) => {
    setBusy(true);
    try {
      const agr = await requestService.acceptProposal(proposalId);
      showToast("Proposal accepted — confirm agreement");
      if (agr?.agreementId) navigation.navigate("Agreement", { agreementId: agr.agreementId });
      else refetch();
    } catch (e) {
      showToast(errorMessage(e, "Couldn't accept proposal"));
    } finally {
      setBusy(false);
    }
  };

  const sendCounter = async () => {
    if (!counterTargetId || !counterAmount) return;
    setBusy(true);
    try {
      await requestService.submitCounter(counterTargetId, Number(counterAmount), counterNote.trim());
      setCounterTargetId(null);
      setCounterAmount("");
      setCounterNote("");
      refetch();
      showToast("Counter-offer sent");
    } catch (e) {
      showToast(errorMessage(e, "Couldn't send counter-offer"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AppScreen>
      <AppHeader title={req.title} subtitle={`${req.categoryName} • ${req.area}`} />
      <ScrollView contentContainerStyle={styles.body}>
        <Card>
          <View style={styles.rowBetween}>
            <BadgePill label={req.status} tone={req.status === "OPEN" ? "green" : "brand"} />
            {req.budgetMax ? <BadgePill label={`Budget ₹${req.budgetMax}`} tone="amber" /> : null}
          </View>
          <Text style={typography.h1}>{req.title}</Text>
          <Text style={typography.body}>{req.description}</Text>
          <Text style={typography.small}>
            By {req.requesterName} • {req.postedAt}
          </Text>
          {!isRequester && isSeller && req.status === "OPEN" ? (
            <Button
              label="Submit quote / proposal"
              onPress={() => navigation.navigate("SubmitProposal", { requestId: req.id })}
            />
          ) : null}
        </Card>

        <Text style={typography.h2}>Proposals ({req.proposals.length})</Text>
        {req.proposals.length === 0 ? (
          <EmptyState title="No quotes yet" subtitle="Nearby sellers & pros are notified." />
        ) : (
          req.proposals.map((p) => (
            <Card key={p.id}>
              <View style={styles.rowBetween}>
                <View style={styles.flex}>
                  <Text style={typography.h3}>{p.responderName}</Text>
                  <Text style={typography.small}>
                    ETA: {p.eta} • {p.postedAt}
                  </Text>
                </View>
                <BadgePill label={`₹${p.price}`} tone="brand" />
              </View>
              <Text style={typography.body}>{p.message}</Text>
              {isRequester && p.status === "SUBMITTED" ? (
                <View style={styles.rowGap}>
                  <Button
                    label="Accept"
                    size="sm"
                    style={styles.flex}
                    loading={busy}
                    onPress={() => void accept(p.id)}
                  />
                  <Button
                    label="Counter"
                    size="sm"
                    variant="secondary"
                    style={styles.flex}
                    onPress={() => {
                      setCounterTargetId(p.id);
                      setCounterAmount(String(p.price));
                    }}
                  />
                </View>
              ) : (
                <BadgePill label={p.status} tone="neutral" />
              )}
            </Card>
          ))
        )}
      </ScrollView>

      <BottomSheetModal
        visible={Boolean(counterTargetId)}
        title="Send Counter-Offer"
        onClose={() => setCounterTargetId(null)}
      >
        <InputField
          label="Offer price (₹)"
          value={counterAmount}
          onChangeText={setCounterAmount}
          keyboardType="number-pad"
        />
        <InputField
          label="Message (optional)"
          value={counterNote}
          onChangeText={setCounterNote}
          placeholder="Explain your offer"
        />
        <Button label="Send counter" loading={busy} onPress={() => void sendCounter()} />
      </BottomSheetModal>
    </AppScreen>
  );
}

export function SubmitProposalScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const requestId: string = route.params?.requestId ?? "";
  const { showToast } = useApp();

  const [price, setPrice] = useState("");
  const [eta, setEta] = useState("Today, within 2 hours");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    const num = Number(price);
    if (!Number.isFinite(num) || num <= 0) {
      showToast("Enter a valid quote amount");
      return;
    }
    setBusy(true);
    try {
      await requestService.submitProposal(requestId, {
        price: num,
        eta: eta.trim() || "Flexible",
        message: message.trim(),
      });
      showToast("Proposal submitted");
      navigation.goBack();
    } catch (e) {
      showToast(errorMessage(e, "Couldn't submit proposal"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AppScreen>
      <AppHeader title="Submit Quote" />
      <View style={styles.body}>
        <Card>
          <InputField label="Quote amount (₹)" value={price} onChangeText={setPrice} keyboardType="number-pad" />
          <InputField label="Estimated arrival / completion" value={eta} onChangeText={setEta} />
          <InputField label="Message to customer" value={message} onChangeText={setMessage} multiline />
          <Button label="Send proposal" onPress={() => void submit()} loading={busy} />
        </Card>
      </View>
    </AppScreen>
  );
}

export function AgreementsScreen() {
  const navigation = useNavigation<any>();
  const { data, loading, error, refetch } = useQuery(() => requestService.agreements(), []);

  return (
    <AppScreen>
      <AppHeader title="Agreements" />
      <View style={styles.body}>
        {loading ? (
          <LoadingView />
        ) : error ? (
          <ErrorView onRetry={refetch} />
        ) : (data ?? []).length === 0 ? (
          <EmptyState title="No agreements yet" />
        ) : (
          (data ?? []).map((a) => (
            <Card key={a.id} onPress={() => navigation.navigate("Agreement", { agreementId: a.id })}>
              <View style={styles.rowBetween}>
                <Text style={typography.h3} numberOfLines={1}>
                  {a.requestTitle}
                </Text>
                <BadgePill label={a.status} tone={a.status === "COMPLETED" ? "green" : "brand"} />
              </View>
              <Text style={typography.small}>
                With {a.responderName} • ₹{a.agreedPrice}
              </Text>
            </Card>
          ))
        )}
      </View>
    </AppScreen>
  );
}

export function AgreementScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const agreementId: string = route.params?.agreementId ?? "";
  const { user, showToast } = useApp();
  const [busy, setBusy] = useState(false);

  const { data: agr, loading, error, refetch } = useQueryWithRealtime(
    () => requestService.getAgreement(agreementId),
    "agreements",
    [agreementId],
    `id=eq.${agreementId}`,
  );

  if (loading && !agr) return <LoadingView />;
  if (error || !agr) return <ErrorView message="Agreement not found." onRetry={refetch} />;

  const isRequester = agr.requesterUserId === user.id;
  const isResponder = agr.responderUserId === user.id;

  const act = async (fn: () => Promise<unknown>, okMsg: string) => {
    setBusy(true);
    try {
      await fn();
      refetch();
      showToast(okMsg);
    } catch (e) {
      showToast(errorMessage(e, "Action failed"));
    } finally {
      setBusy(false);
    }
  };

  const claimPay = (method: PaymentMethod, ref?: string) =>
    void act(
      () => requestService.claimAgreementPayment(agr.id, method, agr.agreedPrice, ref ?? null),
      "Payment claim sent",
    );

  return (
    <AppScreen>
      <AppHeader title="Agreement" subtitle={agr.status} />
      <ScrollView contentContainerStyle={styles.body}>
        <Card>
          <View style={styles.stepStrip}>
            {(["PENDING", "ACTIVE", "IN_PROGRESS", "COMPLETED"] as const).map((st, idx) => {
              const stepOrder = ["PENDING", "ACTIVE", "IN_PROGRESS", "AWAITING_CONFIRMATION", "COMPLETED"];
              const curIdx = stepOrder.indexOf(agr.status);
              const reached = curIdx >= idx;
              return (
                <View key={st} style={styles.stepCell}>
                  <View style={[styles.stepDot, reached && styles.stepDotOn]} />
                  <Text style={[styles.stepText, reached && styles.stepTextOn]}>
                    {st === "PENDING" ? "Agreed" : st === "ACTIVE" ? "Active" : st === "IN_PROGRESS" ? "Working" : "Done"}
                  </Text>
                </View>
              );
            })}
          </View>
        </Card>

        <Card>
          <View style={styles.rowBetween}>
            <BadgePill label={agr.status} tone="brand" />
            <Text style={styles.priceBig}>₹{agr.agreedPrice}</Text>
          </View>
          <Text style={typography.h2}>{agr.requestTitle}</Text>
          <Text style={typography.small}>
            Customer: {agr.requesterName} • Seller: {agr.responderName}
          </Text>
          {agr.terms ? <Text style={typography.body}>{agr.terms}</Text> : null}

          {agr.status === "PENDING" ? (
            <Button
              label="Confirm agreement"
              loading={busy}
              onPress={() => void act(() => requestService.confirmAgreement(agr.id), "Confirmed")}
            />
          ) : null}

          {isResponder && agr.status === "ACTIVE" ? (
            <Button
              label="Start work"
              loading={busy}
              onPress={() => void act(() => requestService.startWork(agr.id), "Work started")}
            />
          ) : null}

          {isResponder && agr.status === "IN_PROGRESS" ? (
            <Button
              label="Mark ready for review"
              loading={busy}
              onPress={() => void act(() => requestService.submitForReview(agr.id), "Submitted for review")}
            />
          ) : null}

          {isRequester && (agr.status === "REVIEW" || agr.status === "IN_PROGRESS") ? (
            <Button
              label="Complete agreement"
              loading={busy}
              onPress={() => void act(() => requestService.completeAgreement(agr.id), "Completed")}
            />
          ) : null}

          {isResponder && agr.paymentStatus === "PENDING_CONFIRM" ? (
            <View style={styles.rowGap}>
              <Button
                label="Confirm payment received"
                size="sm"
                style={styles.flex}
                loading={busy}
                onPress={() => void act(() => requestService.confirmAgreementPayment(agr.id), "Payment confirmed")}
              />
              <Button
                label="Reject"
                size="sm"
                variant="danger"
                loading={busy}
                onPress={() => void act(() => requestService.rejectAgreementPaymentClaim(agr.id), "Claim rejected")}
              />
            </View>
          ) : null}

          {agr.trackingToken ? (
            <Button
              label="Share live tracking link"
              size="sm"
              variant="secondary"
              onPress={() =>
                void shareContent({
                  title: "STRYT Live Tracking",
                  message: `Track "${agr.requestTitle}" live:`,
                  url: trackingUrl(agr.trackingToken!),
                })
              }
            />
          ) : null}

          {agr.status === "COMPLETED" && isRequester ? (
            <Button
              label="Rate experience"
              variant="secondary"
              onPress={() =>
                navigation.navigate("Rate", {
                  agreementId: agr.id,
                  targetId: agr.responderEntityId || agr.responderUserId,
                  targetType: agr.responderType === "business" ? "BUSINESS" : "PROVIDER",
                  targetName: agr.responderName,
                })
              }
            />
          ) : null}
        </Card>

        {isRequester && agr.paymentStatus !== "PAID" && agr.status !== "CANCELLED" ? (
          <Card>
            <Text style={typography.h3}>Direct Payment ({agr.paymentStatus ?? "UNPAID"})</Text>
            <PaymentMethodPanel
              amount={agr.agreedPrice}
              payeeName={agr.responderName}
              note={agr.requestTitle}
              submitting={busy}
              onSubmitClaim={claimPay}
            />
          </Card>
        ) : null}
      </ScrollView>
    </AppScreen>
  );
}

export function RateScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const { targetId, targetType = "PROVIDER", targetName = "Seller", agreementId } = route.params ?? {};
  const { showToast } = useApp();

  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setBusy(true);
    try {
      await requestService.rate({ type: targetType, id: targetId }, rating, comment.trim(), undefined, agreementId);
      showToast("Thanks for rating!");
      navigation.goBack();
    } catch (e) {
      showToast(errorMessage(e, "Couldn't submit rating"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AppScreen>
      <AppHeader title={`Rate ${targetName}`} />
      <View style={styles.body}>
        <Card>
          <View style={styles.starRow}>
            {[1, 2, 3, 4, 5].map((s) => (
              <TouchableOpacity key={s} onPress={() => setRating(s)}>
                <Star size={28} color={s <= rating ? colors.accent500 : colors.ink300} weight="fill" />
              </TouchableOpacity>
            ))}
          </View>
          <InputField label="Review" value={comment} onChangeText={setComment} multiline placeholder="How was the work?" />
          <Button label="Submit rating" loading={busy} onPress={() => void submit()} />
        </Card>
      </View>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  body: { padding: spacing.md, gap: spacing.sm },
  rowGap: { flexDirection: "row", alignItems: "center", gap: spacing.xs },
  rowBetween: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.sm },
  toggleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: spacing.sm,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.line,
  },
  toggleRowOn: { borderColor: colors.red500, backgroundColor: colors.red50 },
  priceBig: { fontSize: 18, fontWeight: "800", color: colors.brand700 },
  starRow: { flexDirection: "row", gap: spacing.sm, paddingVertical: spacing.xs },
  stepStrip: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 4 },
  stepCell: { flex: 1, alignItems: "center", gap: 4 },
  stepDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.ink200 },
  stepDotOn: { backgroundColor: colors.brand600 },
  stepText: { fontSize: 11, fontWeight: "600", color: colors.ink400 },
  stepTextOn: { color: colors.brand700, fontWeight: "800" },
});

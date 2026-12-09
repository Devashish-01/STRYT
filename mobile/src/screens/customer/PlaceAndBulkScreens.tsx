import React, { useState } from "react";
import { Image, ScrollView, StyleSheet, Text, View } from "react-native";
import { useRoute } from "@react-navigation/native";
import QRCode from "react-native-qrcode-svg";
import { errorMessage } from "@/core/lib/errorMessage";
import { bulkService, discoveryService } from "@/core/services";
import { calcBulkTotal, FULFILLMENT_LABELS, type PaymentMethod } from "@/core/types";
import {
  AppHeader,
  AppScreen,
  BadgePill,
  Button,
  Card,
  ErrorView,
  InputField,
  LoadingView,
} from "@/components/ui/AppPrimitives";
import { MapLibreView } from "@/components/ui/MapLibreView";
import { PaymentMethodPanel } from "@/components/ui/ModalsAndSheets";
import { useQuery } from "@/hooks/useApi";
import { useRequireAuth } from "@/hooks/useRequireAuth";
import { useApp } from "@/store";
import { colors, radii, spacing, typography } from "@/theme/tokens";

export function PlaceDetailScreen() {
  const route = useRoute<any>();
  const placeId: string = route.params?.placeId ?? "";
  const { data: place, loading, error, refetch } = useQuery(
    () => discoveryService.getPlace(placeId),
    [placeId],
  );

  if (loading && !place) return <LoadingView />;
  if (error || !place) return <ErrorView message="Place not found." onRetry={refetch} />;

  return (
    <AppScreen>
      <AppHeader title={place.name} subtitle={place.category.replace("_", " ")} />
      <ScrollView contentContainerStyle={styles.body}>
        {place.coverImage ? <Image source={{ uri: place.coverImage }} style={styles.cover} /> : null}
        <Card>
          <Text style={typography.h1}>{place.name}</Text>
          <View style={styles.badges}>
            {place.difficulty ? <BadgePill label={place.difficulty} tone="amber" /> : null}
            {place.entryFee ? <BadgePill label={`Entry: ${place.entryFee}`} tone="green" /> : null}
          </View>
          {place.description ? <Text style={typography.body}>{place.description}</Text> : null}
          {place.bestTimeToVisit ? <Text style={typography.small}>Best time: {place.bestTimeToVisit}</Text> : null}
          {place.openingHours ? <Text style={typography.small}>Hours: {place.openingHours}</Text> : null}
          {place.howToReach ? <Text style={typography.small}>How to reach: {place.howToReach}</Text> : null}
          {place.safetyTips ? <Text style={styles.safetyTip}>Safety: {place.safetyTips}</Text> : null}
        </Card>
        {place.lat && place.lng ? (
          <View style={styles.mapBox}>
            <MapLibreView
              centerLat={place.lat}
              centerLng={place.lng}
              pins={[{ id: place.id, lat: place.lat, lng: place.lng, label: place.name, kind: "business" }]}
            />
          </View>
        ) : null}
      </ScrollView>
    </AppScreen>
  );
}

export function BulkDealDetailScreen() {
  const route = useRoute<any>();
  const dealId: string = route.params?.dealId ?? "";
  const { showToast } = useApp();
  const requireAuth = useRequireAuth();

  const [qty, setQty] = useState("1");
  const [busy, setBusy] = useState(false);

  const { data: deal, loading, error, refetch } = useQuery(
    () => bulkService.getDeal(dealId),
    [dealId],
  );
  const { data: myTokens, refetch: refetchTokens } = useQuery(
    () => bulkService.myTokens(),
    [],
    "bulk:my-tokens",
  );

  if (loading && !deal) return <LoadingView />;
  if (error || !deal) return <ErrorView message="Bulk deal not found." onRetry={refetch} />;

  const qtyNum = Math.max(1, parseInt(qty, 10) || 1);
  const quote = calcBulkTotal(deal, qtyNum);
  const myToken = (myTokens ?? []).find((t) => t.dealId === deal.id);

  const joinDeal = requireAuth(async () => {
    setBusy(true);
    try {
      await bulkService.pledgeJoin(deal.id, qtyNum);
      await refetch();
      showToast("Pledge recorded");
    } catch (e) {
      showToast(errorMessage(e, "Couldn't join bulk deal"));
    } finally {
      setBusy(false);
    }
  }, "Sign in to pledge on this bulk deal");

  const claimDeposit = async (method: PaymentMethod, reference?: string) => {
    setBusy(true);
    try {
      await bulkService.claimDeposit(deal.id, method, reference);
      await refetch();
      await refetchTokens();
      showToast("Deposit claim submitted");
    } catch (e) {
      showToast(errorMessage(e, "Deposit claim failed"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AppScreen>
      <AppHeader title={deal.title} subtitle={deal.businessName ?? "Bulk Deal"} />
      <ScrollView contentContainerStyle={styles.body}>
        <Card>
          <View style={styles.badges}>
            <BadgePill label={`MOQ ${deal.moq}`} tone="brand" />
            <BadgePill label={`${deal.pledgedQuantity ?? 0} pledged`} tone="pink" />
            {deal.fulfillmentType ? (
              <BadgePill label={FULFILLMENT_LABELS[deal.fulfillmentType]} tone="neutral" />
            ) : null}
          </View>
          <Text style={typography.h1}>{deal.title}</Text>
          {deal.description ? <Text style={typography.body}>{deal.description}</Text> : null}
          <Text style={styles.priceLine}>
            ₹{quote.unitPrice}/unit (regular ₹{deal.regularPrice}) • Save ₹{quote.saved}
          </Text>
          <View style={styles.moqTrack}>
            <View
              style={[
                styles.moqFill,
                {
                  width: `${Math.min(100, Math.round(((deal.pledgedQuantity ?? 0) / Math.max(1, deal.moq)) * 100))}%`,
                },
              ]}
            />
          </View>
          <Text style={typography.small}>
            {deal.pledgedQuantity ?? 0} of {deal.moq} minimum units pledged
          </Text>
        </Card>

        {!deal.myPledgeQuantity ? (
          <Card>
            <InputField label="Quantity" value={qty} onChangeText={setQty} keyboardType="number-pad" />
            <Button label={`Join pledge (₹${quote.total})`} onPress={joinDeal} loading={busy} />
          </Card>
        ) : (
          <Card>
            <BadgePill
              label={`Your pledge: ${deal.myPledgeQuantity} units • ${deal.myDepositStatus ?? "UNPAID"}`}
              tone={deal.myDepositStatus === "PAID" ? "green" : "amber"}
            />
            {deal.depositAmount && deal.myDepositStatus !== "PAID" ? (
              <PaymentMethodPanel
                amount={deal.depositAmount}
                upiId={deal.businessUpiId}
                payeeName={deal.businessName ?? "Business"}
                submitting={busy}
                onSubmitClaim={claimDeposit}
              />
            ) : null}
          </Card>
        )}

        {myToken ? (
          <Card style={styles.tokenCard}>
            <Text style={typography.h3}>Claim Pass ({myToken.status})</Text>
            <QRCode value={myToken.tokenCode} size={140} />
            <Text style={styles.tokenCode}>{myToken.tokenCode}</Text>
            {myToken.pickupPin ? <Text style={typography.small}>Pickup PIN: {myToken.pickupPin}</Text> : null}
          </Card>
        ) : null}
      </ScrollView>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  body: { padding: spacing.md, gap: spacing.md },
  cover: { width: "100%", height: 190, borderRadius: radii.lg, backgroundColor: colors.ink100 },
  badges: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  safetyTip: { ...typography.small, color: colors.red700, fontWeight: "600" },
  mapBox: { height: 220 },
  priceLine: { fontSize: 15, fontWeight: "700", color: colors.brand700 },
  moqTrack: {
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.ink100,
    overflow: "hidden",
    marginTop: 4,
  },
  moqFill: {
    height: "100%",
    backgroundColor: colors.pink500,
    borderRadius: 4,
  },
  tokenCard: { alignItems: "center", gap: spacing.sm },
  tokenCode: { fontSize: 16, fontWeight: "800", letterSpacing: 1.2, color: colors.ink900 },
});

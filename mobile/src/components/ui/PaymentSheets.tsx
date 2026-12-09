import React, { useMemo, useState } from "react";
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { CurrencyInr, Minus, Plus, Storefront } from "phosphor-react-native";
import { BadgePill, Button, InputField } from "@/components/ui/AppPrimitives";
import { BottomSheetModal, PaymentMethodPanel } from "@/components/ui/ModalsAndSheets";
import { appointmentService } from "@/core/services/engagement/appointmentService";
import { businessService } from "@/core/services/marketplace/businessService";
import { customPaymentService } from "@/core/services/marketplace/customPaymentService";
import type { CatalogItem, PaymentMethod } from "@/core/types";
import { useApp } from "@/store";
import { colors, radii, spacing, typography } from "@/theme/tokens";

export function QueuePaymentSheet({
  visible,
  tokenId,
  tokenNumber,
  payeeName,
  upiId,
  defaultAmount = 0,
  onPaid,
  onClose,
}: {
  visible: boolean;
  tokenId: string;
  tokenNumber?: number | string;
  payeeName: string;
  upiId?: string | null;
  defaultAmount?: number;
  onPaid?: () => void;
  onClose: () => void;
}) {
  const { showToast } = useApp();
  const [amountStr, setAmountStr] = useState(defaultAmount > 0 ? String(defaultAmount) : "");
  const [submitting, setSubmitting] = useState(false);

  const amount = Math.max(0, Number(amountStr) || 0);

  const handleSubmitClaim = async (method: PaymentMethod, reference?: string) => {
    if (amount <= 0) {
      showToast("Enter the bill amount first.");
      return;
    }
    setSubmitting(true);
    try {
      await businessService.claimQueuePayment(tokenId, method, amount, reference ?? null);
      showToast(`Payment claim recorded for ${payeeName}`);
      onPaid?.();
      onClose();
    } catch (e) {
      showToast(e instanceof Error ? e.message : "Could not record queue payment");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <BottomSheetModal
      visible={visible}
      title={tokenNumber ? `Pay for Queue #${tokenNumber}` : `Pay ${payeeName}`}
      subtitle="Recorded directly against your queue visit"
      onClose={onClose}
    >
      <View style={styles.gapSm}>
        <InputField
          label="Bill amount (₹)"
          value={amountStr}
          onChangeText={setAmountStr}
          keyboardType="numeric"
          placeholder="e.g. 250"
        />
        {amount > 0 ? (
          <PaymentMethodPanel
            amount={amount}
            upiId={upiId}
            payeeName={payeeName}
            note={tokenNumber ? `Queue Token #${tokenNumber}` : "Queue Visit"}
            submitting={submitting}
            onSubmitClaim={handleSubmitClaim}
          />
        ) : (
          <Text style={typography.small}>Enter the amount to view UPI QR, UPI app launch, or Cash claim.</Text>
        )}
      </View>
    </BottomSheetModal>
  );
}

export function WalkInPaySheet({
  visible,
  targetId,
  payeeName,
  upiId,
  catalog,
  onPaid,
  onClose,
}: {
  visible: boolean;
  targetId: string;
  payeeName: string;
  upiId?: string | null;
  catalog: CatalogItem[];
  onPaid?: () => void;
  onClose: () => void;
}) {
  const { showToast } = useApp();
  const [qtys, setQtys] = useState<Record<string, number>>({});
  const [customAmt, setCustomAmt] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const activeItems = useMemo(
    () =>
      catalog
        .filter((it) => (qtys[it.id] ?? 0) > 0)
        .map((it) => ({
          catalogItemId: it.id,
          name: it.name,
          price: it.salePrice ?? it.price,
          quantity: qtys[it.id] ?? 0,
        })),
    [catalog, qtys],
  );

  const catalogTotal = useMemo(
    () => activeItems.reduce((sum, it) => sum + it.price * it.quantity, 0),
    [activeItems],
  );
  const amount = catalogTotal > 0 ? catalogTotal : Math.max(0, Number(customAmt) || 0);

  const stepItem = (id: string, delta: number) => {
    setQtys((prev) => {
      const next = Math.max(0, (prev[id] ?? 0) + delta);
      if (next === 0) {
        const copy = { ...prev };
        delete copy[id];
        return copy;
      }
      return { ...prev, [id]: next };
    });
  };

  const handleSubmitClaim = async (method: PaymentMethod, reference?: string) => {
    if (amount <= 0) {
      showToast("Select items or enter walk-in amount.");
      return;
    }
    setSubmitting(true);
    try {
      const summary =
        activeItems.length > 0
          ? activeItems.map((i) => `${i.quantity}× ${i.name}`).join(", ")
          : `Walk-in purchase at ${payeeName}`;
      await appointmentService.createWalkInPayment({
        targetId,
        packageName: summary,
        packagePrice: amount,
        method,
        reference: reference ?? null,
        items: activeItems.length > 0 ? activeItems : undefined,
      });
      showToast(`Walk-in payment claimed with ${payeeName}`);
      setQtys({});
      setCustomAmt("");
      onPaid?.();
      onClose();
    } catch (e) {
      showToast(e instanceof Error ? e.message : "Could not record walk-in payment");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <BottomSheetModal
      visible={visible}
      title={`Walk-in Pay · ${payeeName}`}
      subtitle="At the shop counter? Pick items or pay your total directly."
      onClose={onClose}
    >
      <View style={styles.gapSm}>
        {catalog.length > 0 ? (
          <ScrollView style={{ maxHeight: 200 }} nestedScrollEnabled>
            {catalog
              .filter((c) => c.stockStatus !== "OUT_OF_STOCK")
              .map((item) => {
                const count = qtys[item.id] ?? 0;
                const unitPrice = item.salePrice ?? item.price;
                return (
                  <View key={item.id} style={styles.itemRow}>
                    <Storefront size={16} color={colors.brand600} />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.itemName} numberOfLines={1}>
                        {item.name}
                      </Text>
                      <Text style={typography.small}>₹{unitPrice.toLocaleString("en-IN")}</Text>
                    </View>
                    <View style={styles.stepper}>
                      <TouchableOpacity onPress={() => stepItem(item.id, -1)} style={styles.stepBtn}>
                        <Minus size={14} color={colors.ink700} weight="bold" />
                      </TouchableOpacity>
                      <Text style={styles.stepVal}>{count}</Text>
                      <TouchableOpacity onPress={() => stepItem(item.id, 1)} style={styles.stepBtn}>
                        <Plus size={14} color={colors.brand700} weight="bold" />
                      </TouchableOpacity>
                    </View>
                  </View>
                );
              })}
          </ScrollView>
        ) : null}

        {catalogTotal === 0 ? (
          <InputField
            label="Or enter counter total (₹)"
            value={customAmt}
            onChangeText={setCustomAmt}
            keyboardType="numeric"
            placeholder="e.g. 420"
          />
        ) : (
          <BadgePill label={`Selected total: ₹${catalogTotal.toLocaleString("en-IN")}`} tone="brand" />
        )}

        {amount > 0 ? (
          <PaymentMethodPanel
            amount={amount}
            upiId={upiId}
            payeeName={payeeName}
            note={`Walk-in at ${payeeName}`}
            submitting={submitting}
            onSubmitClaim={handleSubmitClaim}
          />
        ) : null}
      </View>
    </BottomSheetModal>
  );
}

export function CustomPaySheet({
  visible,
  targetType,
  targetId,
  payeeName,
  upiId,
  onPaid,
  onClose,
}: {
  visible: boolean;
  targetType: "BUSINESS" | "PROVIDER";
  targetId: string;
  payeeName: string;
  upiId?: string | null;
  onPaid?: () => void;
  onClose: () => void;
}) {
  const { showToast } = useApp();
  const [amountStr, setAmountStr] = useState("");
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const amount = Math.max(0, Number(amountStr) || 0);

  const handleSubmitClaim = async (method: PaymentMethod, reference?: string) => {
    if (amount <= 0) {
      showToast("Enter a valid payment amount.");
      return;
    }
    setSubmitting(true);
    try {
      await customPaymentService.create(
        targetType,
        targetId,
        amount,
        method,
        note.trim() || undefined,
        reference ?? null,
      );
      showToast(`Payment sent to ${payeeName} for confirmation`);
      setAmountStr("");
      setNote("");
      onPaid?.();
      onClose();
    } catch (e) {
      showToast(e instanceof Error ? e.message : "Could not record custom payment");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <BottomSheetModal
      visible={visible}
      title={`Pay ${payeeName}`}
      subtitle="Freeform direct payment via UPI or Cash"
      onClose={onClose}
    >
      <View style={styles.gapSm}>
        <View style={styles.presetRow}>
          {[100, 250, 500, 1000].map((val) => (
            <TouchableOpacity key={val} onPress={() => setAmountStr(String(val))} style={styles.presetChip}>
              <CurrencyInr size={12} color={colors.brand700} weight="bold" />
              <Text style={styles.presetText}>{val}</Text>
            </TouchableOpacity>
          ))}
        </View>
        <InputField
          label="Amount (₹)"
          value={amountStr}
          onChangeText={setAmountStr}
          keyboardType="numeric"
          placeholder="Enter amount"
        />
        <InputField
          label="Note (optional)"
          value={note}
          onChangeText={setNote}
          placeholder="What is this payment for?"
        />
        {amount > 0 ? (
          <PaymentMethodPanel
            amount={amount}
            upiId={upiId}
            payeeName={payeeName}
            note={note.trim() || `Pay ${payeeName}`}
            submitting={submitting}
            onSubmitClaim={handleSubmitClaim}
          />
        ) : (
          <Button label="Enter amount above to continue" variant="secondary" disabled onPress={() => {}} />
        )}
      </View>
    </BottomSheetModal>
  );
}

const styles = StyleSheet.create({
  gapSm: { gap: spacing.sm },
  itemRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingVertical: spacing.xs + 2,
    borderBottomWidth: 1,
    borderBottomColor: colors.lineSoft,
  },
  itemName: { fontSize: 13.5, fontWeight: "700", color: colors.ink900 },
  stepper: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: colors.ink50,
    borderRadius: radii.pill,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderWidth: 1,
    borderColor: colors.line,
  },
  stepBtn: { padding: 4 },
  stepVal: { fontSize: 13, fontWeight: "800", color: colors.ink900, minWidth: 16, textAlign: "center" },
  presetRow: { flexDirection: "row", gap: spacing.xs },
  presetChip: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 2,
    paddingVertical: 8,
    borderRadius: radii.pill,
    backgroundColor: colors.brand50,
    borderWidth: 1,
    borderColor: colors.brand200,
  },
  presetText: { fontSize: 13, fontWeight: "700", color: colors.brand700 },
});

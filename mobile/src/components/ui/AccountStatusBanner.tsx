import React, { useState } from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Clock, Warning, X } from "phosphor-react-native";
import { errorMessage } from "@/core/lib/errorMessage";
import { appealService, type AppealEntityType } from "@/core/services/core/appealService";
import { businessService } from "@/core/services/marketplace/businessService";
import { Button, Card, InputField } from "@/components/ui/AppPrimitives";
import { useQuery } from "@/hooks/useApi";
import { useApp } from "@/store";
import { colors, radii, spacing, typography } from "@/theme/tokens";

export interface AccountStatusBannerProps {
  entityType: AppealEntityType;
  entityId: string;
  status?: string;
  rejectionReason?: string | null;
  onUpdated?: () => void;
}

/**
 * Shown on business/provider console home and analytics dashboards when the listing
 * is PENDING (businesses only), REJECTED (businesses only -> fix & resubmit), or
 * SUSPENDED (submit/track appeal via `appealService`). Matches web `AccountStatusBanner`.
 */
export function AccountStatusBanner({
  entityType,
  entityId,
  status,
  rejectionReason,
  onUpdated,
}: AccountStatusBannerProps) {
  const { showToast } = useApp();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [resubmitting, setResubmitting] = useState(false);

  const { data: appeals, refetch } = useQuery(
    () => (status === "SUSPENDED" ? appealService.mine(entityType, entityId) : Promise.resolve([])),
    [entityType, entityId, status],
    status === "SUSPENDED" ? `appeals:mine:${entityType}:${entityId}` : undefined,
  );
  const pending = (appeals ?? []).find((a) => a.status === "PENDING");

  const showRejected = status === "REJECTED" && entityType === "BUSINESS";
  const showPending = status === "PENDING" && entityType === "BUSINESS";
  if (status !== "SUSPENDED" && !showRejected && !showPending) return null;

  const submitAppeal = async () => {
    if (!reason.trim()) return;
    setSubmitting(true);
    try {
      await appealService.submit(entityType, entityId, reason.trim());
      showToast("Review request sent to STRYT admin");
      setOpen(false);
      setReason("");
      refetch();
      onUpdated?.();
    } catch (e) {
      showToast(errorMessage(e, "Couldn't send review request. Try again."));
    } finally {
      setSubmitting(false);
    }
  };

  const resubmitListing = async () => {
    setResubmitting(true);
    try {
      await businessService.submitForReview(entityId);
      showToast("Sent back for review");
      onUpdated?.();
    } catch (e) {
      showToast(errorMessage(e, "Couldn't resubmit. Try again."));
    } finally {
      setResubmitting(false);
    }
  };

  if (showPending) {
    return (
      <Card style={styles.pendingCard}>
        <View style={styles.rowStart}>
          <Clock size={20} color={colors.amber600} weight="fill" />
          <View style={styles.flex}>
            <Text style={[typography.h3, { color: colors.amber700 }]}>Under review</Text>
            <Text style={styles.bodyText}>
              Your listing is with our team — usually about 24 hours. It won't show up in search or
              on the map until it's approved, but you can finish setting it up here in the meantime.
            </Text>
          </View>
        </View>
      </Card>
    );
  }

  if (showRejected) {
    return (
      <Card style={styles.dangerCard}>
        <View style={styles.rowStart}>
          <Warning size={20} color={colors.red600} weight="fill" />
          <View style={styles.flex}>
            <Text style={[typography.h3, { color: colors.red600 }]}>This listing needs changes</Text>
            <Text style={styles.bodyText}>
              {rejectionReason ||
                "STRYT admin didn't approve this listing. Update it and send it back for review."}
            </Text>
          </View>
        </View>
        <Button
          title={resubmitting ? "Sending…" : "Fix & resubmit"}
          size="sm"
          loading={resubmitting}
          onPress={() => void resubmitListing()}
          style={{ marginTop: spacing.sm }}
        />
      </Card>
    );
  }

  return (
    <Card style={styles.dangerCard}>
      <View style={styles.rowStart}>
        <Warning size={20} color={colors.red600} weight="fill" />
        <View style={styles.flex}>
          <Text style={[typography.h3, { color: colors.red600 }]}>This account is suspended</Text>
          <Text style={styles.bodyText}>
            You're hidden from search and the map. If you think this is a mistake, you can ask
            STRYT admin to take another look.
          </Text>
        </View>
      </View>

      {pending ? (
        <Text style={styles.pendingAppealText}>Review request sent — awaiting admin response.</Text>
      ) : open ? (
        <View style={{ marginTop: spacing.sm, gap: spacing.xs }}>
          <InputField
            placeholder="Tell admin why this suspension should be reviewed…"
            value={reason}
            onChangeText={setReason}
            multiline
          />
          <View style={styles.rowGap}>
            <Button
              title={submitting ? "Sending…" : "Send review request"}
              size="sm"
              loading={submitting}
              disabled={!reason.trim()}
              onPress={() => void submitAppeal()}
              style={styles.flex}
            />
            <TouchableOpacity onPress={() => setOpen(false)} style={styles.closeBtn}>
              <X size={16} color={colors.ink600} />
            </TouchableOpacity>
          </View>
        </View>
      ) : (
        <Button
          title="Raise a review request"
          size="sm"
          variant="secondary"
          onPress={() => setOpen(true)}
          style={{ marginTop: spacing.sm }}
        />
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  pendingCard: {
    marginBottom: spacing.md,
    padding: spacing.md,
    backgroundColor: colors.amber50,
    borderColor: colors.amber100,
  },
  dangerCard: {
    marginBottom: spacing.md,
    padding: spacing.md,
    backgroundColor: colors.red50,
    borderColor: colors.red100,
  },
  rowStart: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: spacing.sm,
  },
  rowGap: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  flex: {
    flex: 1,
  },
  bodyText: {
    fontSize: 12.5,
    color: colors.ink600,
    lineHeight: 18,
    marginTop: 2,
  },
  pendingAppealText: {
    marginTop: spacing.sm,
    fontSize: 12.5,
    fontWeight: "700",
    color: colors.red600,
  },
  closeBtn: {
    padding: 8,
    borderRadius: radii.sm,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
  },
});

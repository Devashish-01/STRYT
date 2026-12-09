import React, { useState } from "react";
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ArrowRight, SignOut, Warning } from "phosphor-react-native";
import { ACCOUNT_DELETION_GRACE_DAYS } from "@/core/lib/accountDeletion";
import { errorMessage } from "@/core/lib/errorMessage";
import { profileControlService } from "@/core/services/core/profileControlService";
import { GradientBox } from "@/components/brand/StrytBrand";
import { useApp } from "@/store";
import { colors, shadows, spacing } from "@/theme/tokens";

export function DeletionPendingScreen() {
  const { user, refreshUser, signOut, showToast } = useApp();
  const [busy, setBusy] = useState(false);

  const daysRemaining = (() => {
    if (!user.deletionScheduledAt) return ACCOUNT_DELETION_GRACE_DAYS;
    const msLeft = new Date(user.deletionScheduledAt).getTime() - Date.now();
    return Math.max(0, Math.ceil(msLeft / (1000 * 60 * 60 * 24)));
  })();

  const dateLabel = user.deletionScheduledAt
    ? new Date(user.deletionScheduledAt).toLocaleDateString(undefined, {
        year: "numeric",
        month: "short",
        day: "numeric",
      })
    : `${ACCOUNT_DELETION_GRACE_DAYS} days`;

  const cancel = async () => {
    setBusy(true);
    try {
      await profileControlService.cancelDeletion();
      await refreshUser({ throwOnError: true });
      showToast("Welcome back — account deletion cancelled.");
    } catch (e) {
      showToast(errorMessage(e, "Couldn't cancel deletion request"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <GradientBox colors={["#180c02", "#1e1104", "#100600"]} style={styles.root}>
      <SafeAreaView style={styles.safe} edges={["top", "bottom"]}>
        <View style={styles.center}>
          <GradientBox
            colors={[colors.amber500, colors.amber700]}
            style={[styles.warnTile, shadows.md]}
          >
            <Warning size={36} color="#ffffff" weight="bold" />
          </GradientBox>

          <Text style={styles.title}>Account pending deletion</Text>
          <Text style={styles.sub}>
            Your STRYT profile is scheduled for permanent purge on {dateLabel} ({daysRemaining} day{daysRemaining === 1 ? "" : "s"} remaining).
          </Text>

          <View style={styles.card}>
            <Text style={styles.cardBody}>
              Everything stays paused until the grace window ends. Restore anytime to return right back to your street.
            </Text>

            <TouchableOpacity
              activeOpacity={0.9}
              disabled={busy}
              onPress={cancel}
              style={styles.restoreBtnWrap}
            >
              <GradientBox
                colors={[colors.amber500, colors.amber600]}
                direction="horizontal"
                style={styles.restoreBtn}
              >
                {busy ? (
                  <ActivityIndicator size="small" color="#ffffff" />
                ) : (
                  <>
                    <Text style={styles.restoreText}>Cancel deletion & restore</Text>
                    <ArrowRight size={18} color="#ffffff" weight="bold" />
                  </>
                )}
              </GradientBox>
            </TouchableOpacity>

            <TouchableOpacity onPress={() => void signOut()} style={styles.signOutRow}>
              <SignOut size={16} color="rgba(255,255,255,0.75)" />
              <Text style={styles.signOutText}>Sign out</Text>
            </TouchableOpacity>
          </View>
        </View>
      </SafeAreaView>
    </GradientBox>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  safe: { flex: 1 },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: spacing.lg,
    gap: spacing.md,
  },
  warnTile: {
    width: 72,
    height: 72,
    borderRadius: 24,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: spacing.xs,
  },
  title: {
    fontSize: 25,
    fontWeight: "800",
    color: "#ffffff",
    textAlign: "center",
  },
  sub: {
    fontSize: 14.5,
    lineHeight: 21,
    color: "rgba(255,255,255,0.78)",
    textAlign: "center",
  },
  card: {
    width: "100%",
    backgroundColor: "rgba(255,255,255,0.08)",
    borderRadius: 22,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.16)",
    padding: spacing.lg,
    gap: spacing.md,
    marginTop: spacing.xs,
  },
  cardBody: {
    fontSize: 13.5,
    lineHeight: 20,
    color: "rgba(255,255,255,0.85)",
    textAlign: "center",
  },
  restoreBtnWrap: { borderRadius: 16, overflow: "hidden" },
  restoreBtn: {
    height: 52,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  restoreText: { color: "#ffffff", fontSize: 15.5, fontWeight: "800" },
  signOutRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 8,
  },
  signOutText: { color: "rgba(255,255,255,0.78)", fontSize: 14, fontWeight: "600" },
});

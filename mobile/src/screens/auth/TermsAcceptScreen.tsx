import React, { useState } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useNavigation } from "@react-navigation/native";
import { ArrowRight, CaretRight, CheckSquare, Square } from "phosphor-react-native";
import { errorMessage } from "@/core/lib/errorMessage";
import { LEGAL_VERSION } from "@/core/lib/legal";
import { userService } from "@/core/services/core/userService";
import { AppMark, GradientBox } from "@/components/brand/StrytBrand";
import { useApp } from "@/store";
import { colors, shadows, spacing } from "@/theme/tokens";

export function TermsAcceptScreen() {
  const navigation = useNavigation<any>();
  const { user, refreshUser, signOut, showToast } = useApp();
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState(false);

  const isUpdate = Boolean(user.onboardingCompletedAt && user.termsAcceptedVersion);

  const accept = async () => {
    if (!checked || busy) {
      if (!checked) showToast("Please accept the Terms & Privacy Policy");
      return;
    }
    setBusy(true);
    try {
      await userService.acceptTerms(LEGAL_VERSION);
      await refreshUser({ throwOnError: true });
    } catch (e) {
      showToast(errorMessage(e, "Couldn't save your acceptance. Try again."));
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={styles.root} edges={["top", "bottom"]}>
      <ScrollView contentContainerStyle={styles.main} showsVerticalScrollIndicator={false}>
        <AppMark size={56} radius={16} />
        <Text style={styles.title}>
          {isUpdate ? "Updated Terms & Privacy" : "Before you explore your street"}
        </Text>
        <Text style={styles.sub}>
          {isUpdate
            ? `We've updated our policies (v${LEGAL_VERSION}). Please review and agree to continue using STRYT.`
            : `Please review STRYT's Terms & Privacy Policy (v${LEGAL_VERSION}) before creating or accessing your account.`}
        </Text>

        <View style={styles.docList}>
          <TouchableOpacity
            activeOpacity={0.8}
            onPress={() => navigation.navigate("LegalDoc", { slug: "terms-and-conditions" })}
            style={styles.docRow}
          >
            <Text style={styles.docLabel}>Terms & Conditions</Text>
            <Text style={styles.docCta}>Read</Text>
            <CaretRight size={18} color={colors.ink400} />
          </TouchableOpacity>
          <TouchableOpacity
            activeOpacity={0.8}
            onPress={() => navigation.navigate("LegalDoc", { slug: "privacy-policy" })}
            style={[styles.docRow, styles.docRowBorder]}
          >
            <Text style={styles.docLabel}>Privacy Policy</Text>
            <Text style={styles.docCta}>Read</Text>
            <CaretRight size={18} color={colors.ink400} />
          </TouchableOpacity>
        </View>

        <TouchableOpacity
          activeOpacity={0.85}
          onPress={() => setChecked((c) => !c)}
          style={[styles.consentBox, checked && styles.consentBoxChecked]}
        >
          {checked ? (
            <CheckSquare size={22} color={colors.brand600} weight="fill" />
          ) : (
            <Square size={22} color={colors.ink400} />
          )}
          <Text style={styles.consentText}>
            I confirm I am at least 18 years old and agree to STRYT's Terms & Conditions and Privacy Policy.
          </Text>
        </TouchableOpacity>
      </ScrollView>

      <View style={styles.footer}>
        <TouchableOpacity
          activeOpacity={0.9}
          disabled={!checked || busy}
          onPress={accept}
          style={[styles.ctaWrap, shadows.brand, (!checked || busy) && { opacity: 0.5 }]}
        >
          <GradientBox
            colors={[colors.brand500, colors.brand700]}
            direction="horizontal"
            style={styles.ctaGrad}
          >
            {busy ? (
              <ActivityIndicator size="small" color="#ffffff" />
            ) : (
              <>
                <Text style={styles.ctaText}>Agree & continue</Text>
                <ArrowRight size={18} color="#ffffff" weight="bold" />
              </>
            )}
          </GradientBox>
        </TouchableOpacity>

        <TouchableOpacity onPress={() => void signOut()} style={styles.signOutBtn}>
          <Text style={styles.signOutText}>Sign out</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.surface,
  },
  main: {
    paddingHorizontal: 24,
    paddingTop: 28,
    paddingBottom: 16,
  },
  title: {
    fontSize: 27,
    lineHeight: 32,
    fontWeight: "800",
    letterSpacing: -0.6,
    color: colors.ink900,
    marginTop: 20,
    marginBottom: 8,
  },
  sub: {
    fontSize: 15,
    lineHeight: 22,
    color: colors.ink600,
    marginBottom: 24,
  },
  docList: {
    borderWidth: 1,
    borderColor: colors.ink200,
    borderRadius: 16,
    overflow: "hidden",
    marginBottom: 20,
  },
  docRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    minHeight: 60,
    paddingHorizontal: 16,
    backgroundColor: colors.surface,
  },
  docRowBorder: {
    borderTopWidth: 1,
    borderTopColor: colors.ink200,
  },
  docLabel: {
    flex: 1,
    fontSize: 16,
    fontWeight: "700",
    color: colors.ink900,
  },
  docCta: {
    fontSize: 13.5,
    fontWeight: "700",
    color: colors.brand700,
  },
  consentBox: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 14,
    padding: 16,
    borderRadius: 16,
    backgroundColor: colors.ink50,
    borderWidth: 1.5,
    borderColor: colors.ink200,
  },
  consentBoxChecked: {
    backgroundColor: colors.brand50,
    borderColor: colors.brand500,
  },
  consentText: {
    flex: 1,
    fontSize: 14.5,
    lineHeight: 21,
    color: colors.ink800,
    fontWeight: "500",
  },
  footer: {
    paddingHorizontal: 24,
    paddingTop: spacing.sm,
    paddingBottom: 18,
    gap: 10,
  },
  ctaWrap: {
    borderRadius: 16,
    overflow: "hidden",
  },
  ctaGrad: {
    height: 54,
    borderRadius: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  ctaText: {
    color: "#ffffff",
    fontSize: 16,
    fontWeight: "800",
  },
  signOutBtn: {
    height: 46,
    alignItems: "center",
    justifyContent: "center",
  },
  signOutText: {
    fontSize: 14.5,
    fontWeight: "700",
    color: colors.ink600,
  },
});

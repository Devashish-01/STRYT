import React, { useState } from "react";
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useNavigation } from "@react-navigation/native";
import { ArrowRight, Compass, GoogleLogo } from "phosphor-react-native";
import { errorMessage } from "@/core/lib/errorMessage";
import { authService } from "@/core/services/core/authService";
import { BrandLockup, GradientBox, StreetScene } from "@/components/brand/StrytBrand";
import { useApp } from "@/store";
import { colors, shadows, spacing } from "@/theme/tokens";

export function SplashLandingScreen({ onEnterGuest }: { onEnterGuest?: () => void }) {
  const navigation = useNavigation<any>();
  const { signIn, showToast } = useApp();
  const [googleBusy, setGoogleBusy] = useState(false);

  const handleGoogleSignIn = async () => {
    setGoogleBusy(true);
    try {
      await authService.signInWithGoogle();
      signIn();
    } catch (e) {
      showToast(errorMessage(e, "Google sign-in couldn't complete."));
    } finally {
      setGoogleBusy(false);
    }
  };

  return (
    <GradientBox
      colors={[colors.brand500, colors.brand700, colors.ink800]}
      direction="steep"
      style={styles.root}
    >
      <SafeAreaView style={styles.safeTop} edges={["top"]}>
        <View style={styles.hero}>
          <StreetScene height={128} />
          <View style={styles.lockupWrap}>
            <BrandLockup size={34} glow={0.85} withTagline color="#ffffff" />
          </View>
        </View>
      </SafeAreaView>

      <SafeAreaView style={styles.sheetOuter} edges={["bottom"]}>
        <ScrollView
          bounces={false}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.sheetCard}
        >
          <View style={styles.handle} />
          <Text style={styles.title}>Your neighbourhood, live</Text>
          <Text style={styles.subtitle}>
            Discover shops, trusted local pros, and street requests right around you.
          </Text>

          <TouchableOpacity
            activeOpacity={0.9}
            onPress={() => navigation.navigate("PhoneEntry")}
            style={[styles.ctaWrap, shadows.brand]}
          >
            <GradientBox
              colors={[colors.brand500, colors.brand700]}
              direction="horizontal"
              style={styles.ctaGrad}
            >
              <Text style={styles.ctaText}>Continue with Phone</Text>
              <ArrowRight size={18} color="#ffffff" weight="bold" />
            </GradientBox>
          </TouchableOpacity>

          <View style={styles.orRow}>
            <View style={styles.orLine} />
            <Text style={styles.orText}>OR</Text>
            <View style={styles.orLine} />
          </View>

          <TouchableOpacity
            activeOpacity={0.85}
            disabled={googleBusy}
            onPress={handleGoogleSignIn}
            style={styles.googleBtn}
          >
            <GoogleLogo size={20} color={colors.brand700} weight="bold" />
            <Text style={styles.googleBtnText}>
              {googleBusy ? "Connecting Google…" : "Continue with Google"}
            </Text>
          </TouchableOpacity>

          {onEnterGuest ? (
            <TouchableOpacity
              activeOpacity={0.85}
              onPress={onEnterGuest}
              style={styles.guestBtn}
            >
              <Compass size={18} color={colors.brand700} weight="bold" />
              <Text style={styles.guestBtnText}>Browse nearby without signing in</Text>
            </TouchableOpacity>
          ) : null}

          <View style={styles.legalRow}>
            <Text style={styles.legalText}>By continuing, you agree to STRYT's </Text>
            <TouchableOpacity onPress={() => navigation.navigate("LegalDoc", { slug: "terms-and-conditions" })}>
              <Text style={styles.legalLink}>Terms</Text>
            </TouchableOpacity>
            <Text style={styles.legalText}> and </Text>
            <TouchableOpacity onPress={() => navigation.navigate("LegalDoc", { slug: "privacy-policy" })}>
              <Text style={styles.legalLink}>Privacy Policy</Text>
            </TouchableOpacity>
            <Text style={styles.legalText}>.</Text>
          </View>
        </ScrollView>
      </SafeAreaView>
    </GradientBox>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    justifyContent: "space-between",
  },
  safeTop: {
    flex: 1,
  },
  hero: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xl,
  },
  lockupWrap: {
    zIndex: 2,
    marginBottom: spacing.md,
  },
  sheetOuter: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    shadowColor: "#1a1530",
    shadowOffset: { width: 0, height: -10 },
    shadowOpacity: 0.28,
    shadowRadius: 24,
    elevation: 18,
  },
  sheetCard: {
    paddingTop: 10,
    paddingHorizontal: 22,
    paddingBottom: 22,
    gap: 12,
  },
  handle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.ink200,
    alignSelf: "center",
    marginBottom: 8,
  },
  title: {
    fontSize: 24,
    lineHeight: 28,
    fontWeight: "800",
    letterSpacing: -0.5,
    color: colors.ink900,
  },
  subtitle: {
    fontSize: 14,
    lineHeight: 20,
    color: colors.ink500,
    marginBottom: 4,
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
    paddingHorizontal: 18,
  },
  ctaText: {
    color: "#ffffff",
    fontSize: 16,
    fontWeight: "800",
  },
  orRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginVertical: 2,
  },
  orLine: {
    flex: 1,
    height: 1,
    backgroundColor: colors.ink200,
  },
  orText: {
    fontSize: 11,
    fontWeight: "700",
    color: colors.ink400,
    letterSpacing: 0.6,
  },
  googleBtn: {
    height: 52,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: colors.ink200,
    backgroundColor: colors.surface,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
  },
  googleBtnText: {
    fontSize: 15,
    fontWeight: "700",
    color: colors.ink900,
  },
  guestBtn: {
    height: 46,
    borderRadius: 14,
    backgroundColor: colors.brand50,
    borderWidth: 1,
    borderColor: colors.brand150,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  guestBtnText: {
    fontSize: 14,
    fontWeight: "700",
    color: colors.brand700,
  },
  legalRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    marginTop: 4,
  },
  legalText: { fontSize: 12, color: colors.ink500 },
  legalLink: { fontSize: 12, fontWeight: "700", color: colors.brand700 },
});

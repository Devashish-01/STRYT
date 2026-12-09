import React, { useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useNavigation } from "@react-navigation/native";
import { ArrowLeft, ArrowRight, GoogleLogo, ShieldCheck } from "phosphor-react-native";
import { otpErrorText } from "@/core/lib/authErrors";
import { errorMessage } from "@/core/lib/errorMessage";
import { useI18n } from "@/core/lib/i18n";
import { isValidPhone, normalizePhone } from "@/core/lib/phone";
import { hasFirebaseNativeConfig } from "@/core/native/nativeAuth";
import { authService } from "@/core/services/core/authService";
import { BrandLockup, GradientBox, StreetScene } from "@/components/brand/StrytBrand";
import { BadgePill, Button, InputField } from "@/components/ui/AppPrimitives";
import { useApp } from "@/store";
import { colors, radii, shadows, spacing } from "@/theme/tokens";

export function PhoneEntryScreen({ onEnterGuest }: { onEnterGuest?: () => void }) {
  const navigation = useNavigation<any>();
  const { signIn, showToast } = useApp();
  const { t, tf } = useI18n();

  const [phone, setPhone] = useState("");
  const [focused, setFocused] = useState(false);
  const [sending, setSending] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [showStaffLogin, setShowStaffLogin] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [emailBusy, setEmailBusy] = useState(false);

  const firebaseReady = hasFirebaseNativeConfig();
  const cleanDigits = phone.replace(/\D/g, "");
  const phoneValid = isValidPhone(normalizePhone(cleanDigits));

  const handleSendOtp = async () => {
    const normalized = normalizePhone(cleanDigits);
    if (!isValidPhone(normalized)) {
      showToast("Enter a valid 10-digit mobile number");
      return;
    }
    setSending(true);
    try {
      const res = await authService.sendOtp(normalized);
      if (res.autoVerified) {
        await authService.verifyOtp(normalized, null);
        signIn();
        return;
      }
      navigation.navigate("OtpVerify", { phone: normalized });
    } catch (e) {
      showToast(otpErrorText(e, t, tf));
    } finally {
      setSending(false);
    }
  };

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

  const handleEmailSignIn = async () => {
    if (!email.trim() || !password) {
      showToast("Enter email and password");
      return;
    }
    setEmailBusy(true);
    try {
      await authService.signInWithPassword(email.trim(), password);
      signIn();
    } catch (e) {
      showToast(errorMessage(e, "Invalid credentials"));
    } finally {
      setEmailBusy(false);
    }
  };

  return (
    <GradientBox
      colors={[colors.brand500, colors.brand700, colors.ink800]}
      direction="steep"
      style={styles.root}
    >
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <SafeAreaView style={styles.heroWrap} edges={["top"]}>
          {navigation.canGoBack() ? (
            <TouchableOpacity
              onPress={() => navigation.goBack()}
              style={styles.backBtn}
              accessibilityLabel="Back"
            >
              <ArrowLeft size={20} color="#ffffff" weight="bold" />
            </TouchableOpacity>
          ) : null}

          <View style={styles.heroInner}>
            <StreetScene height={116} />
            <View style={styles.lockupCenter}>
              <BrandLockup size={32} glow={0.85} color="#ffffff" />
            </View>
          </View>
        </SafeAreaView>

        <SafeAreaView style={styles.sheetOuter} edges={["bottom"]}>
          <ScrollView
            bounces={false}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.sheetCard}
          >
            <View style={styles.handle} />
            <Text style={styles.title}>Welcome back</Text>
            <Text style={styles.subtitle}>
              Enter your mobile number to continue with STRYT.
            </Text>

            <View style={[styles.phoneBox, focused && styles.phoneBoxFocused]}>
              <View style={styles.phoneCc}>
                <Text style={styles.phoneCcText}>+91</Text>
              </View>
              <TextInput
                value={cleanDigits}
                onChangeText={(raw) => {
                  let d = raw.replace(/\D/g, "");
                  if (d.length === 12 && d.startsWith("91")) d = d.slice(2);
                  setPhone(d.slice(0, 10));
                }}
                onFocus={() => setFocused(true)}
                onBlur={() => setFocused(false)}
                placeholder="10-digit mobile number"
                placeholderTextColor={colors.ink400}
                keyboardType="phone-pad"
                maxLength={12}
                style={styles.phoneInput}
              />
            </View>

            <TouchableOpacity
              activeOpacity={0.9}
              disabled={!phoneValid || sending}
              onPress={handleSendOtp}
              style={[
                styles.ctaWrap,
                shadows.brand,
                (!phoneValid || sending) && { opacity: 0.55 },
              ]}
            >
              <GradientBox
                colors={[colors.brand500, colors.brand700]}
                direction="horizontal"
                style={styles.ctaGrad}
              >
                {sending ? (
                  <ActivityIndicator size="small" color="#ffffff" />
                ) : (
                  <>
                    <Text style={styles.ctaText}>Continue</Text>
                    <ArrowRight size={18} color="#ffffff" weight="bold" />
                  </>
                )}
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

            {!firebaseReady ? (
              <View style={styles.noticeBox}>
                <BadgePill label="Manual Test Note" tone="amber" />
                <Text style={styles.noticeText}>
                  Use Tester / Staff Email Sign-In or Guest Mode if OTP signing key is not configured on this debug build.
                </Text>
              </View>
            ) : null}

            <View style={styles.staffBox}>
              <TouchableOpacity
                onPress={() => setShowStaffLogin((v) => !v)}
                style={styles.collapseHeader}
              >
                <View style={styles.rowGap}>
                  <ShieldCheck size={18} color={colors.brand600} weight="duotone" />
                  <Text style={styles.collapseTitle}>Tester / Staff Email Sign-In</Text>
                </View>
                <Text style={styles.toggleText}>{showStaffLogin ? "Hide" : "Open"}</Text>
              </TouchableOpacity>
              {showStaffLogin ? (
                <View style={styles.staffForm}>
                  <InputField
                    label="Email"
                    value={email}
                    onChangeText={setEmail}
                    placeholder="name@example.com"
                    keyboardType="email-address"
                    autoCapitalize="none"
                  />
                  <InputField
                    label="Password"
                    value={password}
                    onChangeText={setPassword}
                    placeholder="Password"
                    secureTextEntry
                  />
                  <Button label="Sign in with email" onPress={handleEmailSignIn} loading={emailBusy} />
                </View>
              ) : null}
            </View>

            {onEnterGuest ? (
              <TouchableOpacity onPress={onEnterGuest} style={styles.guestLink}>
                <Text style={styles.guestLinkText}>Browse nearby without signing in</Text>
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
      </KeyboardAvoidingView>
    </GradientBox>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1, justifyContent: "space-between" },
  heroWrap: { minHeight: 205, flex: 1, justifyContent: "space-between" },
  backBtn: {
    marginLeft: spacing.md,
    marginTop: spacing.xs,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "rgba(255,255,255,0.16)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.24)",
    alignItems: "center",
    justifyContent: "center",
    zIndex: 4,
  },
  heroInner: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingBottom: spacing.md,
  },
  lockupCenter: { zIndex: 2 },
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
    paddingHorizontal: 20,
    paddingBottom: 22,
    gap: 11,
  },
  handle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.ink200,
    alignSelf: "center",
    marginBottom: 6,
  },
  title: {
    fontSize: 23,
    lineHeight: 27,
    fontWeight: "800",
    letterSpacing: -0.5,
    color: colors.ink900,
  },
  subtitle: {
    fontSize: 13.5,
    lineHeight: 19,
    color: colors.ink500,
    marginBottom: 2,
  },
  phoneBox: {
    flexDirection: "row",
    alignItems: "stretch",
    height: 56,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: colors.ink200,
    backgroundColor: colors.surface,
    overflow: "hidden",
  },
  phoneBoxFocused: {
    borderColor: colors.brand500,
  },
  phoneCc: {
    paddingHorizontal: 15,
    justifyContent: "center",
    backgroundColor: colors.ink50,
    borderRightWidth: 1.5,
    borderRightColor: colors.ink200,
  },
  phoneCcText: {
    fontSize: 16,
    fontWeight: "800",
    color: colors.ink700,
  },
  phoneInput: {
    flex: 1,
    paddingHorizontal: 14,
    fontSize: 17,
    fontWeight: "700",
    color: colors.ink900,
    letterSpacing: 0.4,
  },
  ctaWrap: {
    borderRadius: 16,
    overflow: "hidden",
  },
  ctaGrad: {
    height: 52,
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
  orRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  orLine: { flex: 1, height: 1, backgroundColor: colors.ink200 },
  orText: { fontSize: 11, fontWeight: "700", color: colors.ink400 },
  googleBtn: {
    height: 50,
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
  noticeBox: {
    backgroundColor: colors.amber50,
    borderRadius: radii.sm,
    padding: spacing.sm,
    gap: 4,
    borderWidth: 1,
    borderColor: colors.amber200,
  },
  noticeText: { fontSize: 12, color: colors.amber900, lineHeight: 16 },
  staffBox: {
    backgroundColor: colors.ink50,
    borderRadius: 14,
    padding: spacing.sm,
    borderWidth: 1,
    borderColor: colors.line,
  },
  collapseHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  rowGap: { flexDirection: "row", alignItems: "center", gap: spacing.xs },
  collapseTitle: { fontSize: 13.5, fontWeight: "700", color: colors.ink800 },
  toggleText: { fontSize: 13, fontWeight: "700", color: colors.brand600 },
  staffForm: { gap: spacing.sm, marginTop: spacing.sm },
  guestLink: { alignItems: "center", paddingVertical: 6 },
  guestLinkText: { fontSize: 13.5, fontWeight: "700", color: colors.brand700 },
  legalRow: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center" },
  legalText: { fontSize: 12, color: colors.ink500 },
  legalLink: { fontSize: 12, fontWeight: "700", color: colors.brand700 },
});

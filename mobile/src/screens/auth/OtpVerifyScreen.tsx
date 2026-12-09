import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useNavigation, useRoute } from "@react-navigation/native";
import { ArrowLeft } from "phosphor-react-native";
import { otpErrorText } from "@/core/lib/authErrors";
import { useI18n } from "@/core/lib/i18n";
import { cooldownRemaining } from "@/core/lib/otpThrottle";
import { onNativeAutoVerified } from "@/core/native/nativeAuth";
import { authService } from "@/core/services/core/authService";
import { AppMark, GradientBox, StreetScene } from "@/components/brand/StrytBrand";
import { useApp } from "@/store";
import { colors, shadows, spacing } from "@/theme/tokens";

export function OtpVerifyScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const phone: string = route.params?.phone ?? "";
  const { signIn, showToast } = useApp();
  const { t, tf } = useI18n();

  const [code, setCode] = useState("");
  const [focused, setFocused] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [cooldown, setCooldown] = useState(() => (phone ? cooldownRemaining(phone) : 30));

  useEffect(() => {
    const id = setInterval(() => {
      setCooldown(phone ? cooldownRemaining(phone) : 0);
    }, 1000);
    return () => clearInterval(id);
  }, [phone]);

  useEffect(() => {
    return onNativeAutoVerified(async () => {
      try {
        setVerifying(true);
        await authService.verifyOtp(phone, null);
        signIn();
      } catch (e) {
        showToast(otpErrorText(e, t, tf));
      } finally {
        setVerifying(false);
      }
    });
  }, [phone, signIn, showToast, t, tf]);

  const submitCode = async () => {
    if (code.trim().length < 6) {
      showToast("Enter the 6-digit verification code");
      return;
    }
    setVerifying(true);
    try {
      await authService.verifyOtp(phone, code.trim());
      signIn();
    } catch (e) {
      showToast(otpErrorText(e, t, tf));
    } finally {
      setVerifying(false);
    }
  };

  const resend = async () => {
    try {
      const res = await authService.sendOtp(phone, { resend: true });
      if (res.autoVerified) {
        await authService.verifyOtp(phone, null);
        signIn();
      } else {
        setCooldown(cooldownRemaining(phone));
        showToast("OTP resent");
      }
    } catch (e) {
      showToast(otpErrorText(e, t, tf));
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
          <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
            <ArrowLeft size={20} color="#ffffff" weight="bold" />
          </TouchableOpacity>
          <View style={styles.heroCenter}>
            <StreetScene height={100} />
            <View style={{ zIndex: 2, alignItems: "center", gap: 10 }}>
              <AppMark size={54} />
              <Text style={styles.heroTag}>VERIFY YOUR NUMBER</Text>
            </View>
          </View>
        </SafeAreaView>

        <SafeAreaView style={styles.sheetOuter} edges={["bottom"]}>
          <View style={styles.sheetCard}>
            <View style={styles.handle} />
            <Text style={styles.title}>Check your messages</Text>
            <Text style={styles.subtitle}>
              Enter the 6-digit code sent via SMS to {phone}.
            </Text>

            <TextInput
              value={code}
              onChangeText={(v) => setCode(v.replace(/\D/g, "").slice(0, 6))}
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
              keyboardType="number-pad"
              maxLength={6}
              placeholder="••••••"
              placeholderTextColor={colors.ink300}
              style={[styles.otpInput, focused && styles.otpInputFocused]}
            />

            <TouchableOpacity
              activeOpacity={0.9}
              disabled={code.length < 6 || verifying}
              onPress={submitCode}
              style={[styles.ctaWrap, shadows.brand, code.length < 6 && { opacity: 0.55 }]}
            >
              <GradientBox
                colors={[colors.brand500, colors.brand700]}
                direction="horizontal"
                style={styles.ctaGrad}
              >
                {verifying ? (
                  <ActivityIndicator size="small" color="#ffffff" />
                ) : (
                  <Text style={styles.ctaText}>Verify & continue</Text>
                )}
              </GradientBox>
            </TouchableOpacity>

            <TouchableOpacity disabled={cooldown > 0} onPress={resend} style={styles.resendWrap}>
              <Text style={[styles.resendText, cooldown > 0 && { color: colors.ink400 }]}>
                {cooldown > 0 ? `Resend available in ${cooldown}s` : "Resend OTP"}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity onPress={() => navigation.goBack()} style={styles.changeWrap}>
              <Text style={styles.changeText}>Change phone number</Text>
            </TouchableOpacity>
          </View>
        </SafeAreaView>
      </KeyboardAvoidingView>
    </GradientBox>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1, justifyContent: "space-between" },
  heroWrap: { flex: 1, justifyContent: "space-between" },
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
  heroCenter: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  heroTag: {
    color: "#ffffff",
    fontSize: 12,
    fontWeight: "800",
    letterSpacing: 1.4,
    opacity: 0.9,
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
    paddingBottom: 24,
    gap: 14,
  },
  handle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.ink200,
    alignSelf: "center",
    marginBottom: 4,
  },
  title: {
    fontSize: 23,
    fontWeight: "800",
    color: colors.ink900,
    letterSpacing: -0.4,
  },
  subtitle: {
    fontSize: 14,
    color: colors.ink500,
  },
  otpInput: {
    height: 58,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: colors.ink200,
    backgroundColor: colors.ink50,
    fontSize: 24,
    fontWeight: "800",
    letterSpacing: 14,
    textAlign: "center",
    color: colors.ink900,
  },
  otpInputFocused: {
    borderColor: colors.brand500,
    backgroundColor: colors.surface,
  },
  ctaWrap: { borderRadius: 16, overflow: "hidden" },
  ctaGrad: {
    height: 54,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  ctaText: { color: "#ffffff", fontSize: 16, fontWeight: "800" },
  resendWrap: { alignItems: "center", paddingVertical: 6 },
  resendText: { fontSize: 14, fontWeight: "700", color: colors.brand700 },
  changeWrap: { alignItems: "center", paddingVertical: 4 },
  changeText: { fontSize: 13.5, fontWeight: "600", color: colors.ink500 },
});

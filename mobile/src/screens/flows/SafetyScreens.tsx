import React, { useCallback, useState } from "react";
import { Alert, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { MapPin, ShieldCheck, Trash, UserPlus, UsersThree } from "phosphor-react-native";
import {
  AppHeader,
  AppScreen,
  Avatar,
  BadgePill,
  Button,
  Card,
  EmptyState,
  ErrorView,
  InputField,
  LoadingView,
  SectionHeader,
} from "@/components/ui/AppPrimitives";
import { MapLibreView } from "@/components/ui/MapLibreView";
import { BackgroundLocationDisclosureModal } from "@/components/ui/ModalsAndSheets";
import {
  backgroundLocation,
  LIVE_SHARE_NOTICE,
} from "@/core/native/backgroundLocation";
import { nativeGeolocation } from "@/core/native/nativeGeolocation";
import {
  emergencyService,
  type ContactUser,
} from "@/core/services/engagement/emergencyService";
import { useApi } from "@/hooks/useApi";
import { useApp } from "@/store";
import { colors, radii, spacing, typography } from "@/theme/tokens";

export function SafetyHubScreen({ navigation }: { navigation: any }) {
  const { showToast } = useApp();
  const [disclosureOpen, setDisclosureOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);

  const {
    data: safetyState,
    loading,
    error,
    reload,
  } = useApi(async () => {
    const [contacts, activeShare] = await Promise.all([
      emergencyService.listContacts(),
      emergencyService.myActiveShare(),
    ]);
    const unexpired =
      activeShare && new Date(activeShare.expiresAt).getTime() > Date.now()
        ? activeShare
        : null;
    const recipients = unexpired ? await emergencyService.myShareRecipients() : [];
    return { contacts, activeShare: unexpired, recipients };
  }, []);

  useFocusEffect(
    useCallback(() => {
      reload();
      nativeGeolocation
        .getCurrentCoords()
        .then((pos) => setCoords({ lat: pos.lat, lng: pos.lng }))
        .catch(() => {});
    }, [reload]),
  );

  const confirmAndStartLiveShare = async () => {
    setDisclosureOpen(false);
    setBusy(true);
    try {
      const pos = await nativeGeolocation.getCurrentCoords({ enableHighAccuracy: true });
      setCoords({ lat: pos.lat, lng: pos.lng });

      const shareId = await emergencyService.startShare(pos.lat, pos.lng);
      if (!shareId) throw new Error("Could not start live share session");

      const mode = await backgroundLocation.start(
        (fix) => {
          void emergencyService.updateShare(fix.lat, fix.lng, fix.accuracy, fix.heading).catch(() => {});
        },
        LIVE_SHARE_NOTICE,
        "live-share",
      );
      if (mode !== "background") {
        showToast("Live share started (foreground updates only — grant Always Allow for background tracking)");
      } else {
        showToast("Live location sharing active with emergency contacts");
      }
      await reload();
    } catch (e: any) {
      showToast(e?.message || "Failed to start live location share");
    } finally {
      setBusy(false);
    }
  };

  const stopLiveShare = async () => {
    const shareId = safetyState?.activeShare?.id;
    if (!shareId) return;
    setBusy(true);
    try {
      await backgroundLocation.stop("live-share");
      await emergencyService.stopShare(shareId);
      showToast("Live location share ended");
      await reload();
    } catch (e: any) {
      showToast(e?.message || "Could not stop live share");
    } finally {
      setBusy(false);
    }
  };

  const revokeRecipient = async (recipientUserId: string, name: string) => {
    Alert.alert("Stop sharing with contact?", `Remove ${name} from this active live location session?`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Revoke",
        style: "destructive",
        onPress: async () => {
          try {
            await emergencyService.revokeShareRecipient(recipientUserId);
            showToast(`Removed ${name} from live share`);
            await reload();
          } catch (e: any) {
            showToast(e?.message || "Could not revoke recipient");
          }
        },
      },
    ]);
  };

  return (
    <AppScreen refreshing={loading} onRefresh={reload} contentStyle={{ paddingBottom: spacing.xxxl }}>
      <AppHeader title="Safety & Live Share" />

      <View style={styles.container}>
        {loading && !safetyState ? <LoadingView label="Checking safety status…" /> : null}
        {error ? <ErrorView message={error} onRetry={reload} /> : null}

        <Card style={styles.heroCard}>
          <View style={styles.rowBetween}>
            <View style={styles.rowStart}>
              <ShieldCheck size={24} color={safetyState?.activeShare ? colors.green500 : colors.brand600} weight="fill" />
              <View>
                <Text style={typography.h2}>
                  {safetyState?.activeShare ? "Live Location Active" : "Share Live Location"}
                </Text>
                <Text style={styles.subText}>
                  {safetyState?.activeShare
                    ? `Expires ${new Date(safetyState.activeShare.expiresAt).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}`
                    : `${safetyState?.contacts.length ?? 0} trusted contacts ready`}
                </Text>
              </View>
            </View>
            <BadgePill
              label={safetyState?.activeShare ? "ACTIVE" : "OFF"}
              tone={safetyState?.activeShare ? "success" : "neutral"}
            />
          </View>

          <Text style={styles.noticeText}>{LIVE_SHARE_NOTICE.message}</Text>

          {coords ? (
            <View style={styles.mapWrap}>
              <MapLibreView
                centerLat={coords.lat}
                centerLng={coords.lng}
                zoom={14}
                pins={[
                  {
                    id: "me",
                    lat: coords.lat,
                    lng: coords.lng,
                    label: "Your Location",
                    kind: "user",
                  },
                ]}
              />
            </View>
          ) : null}

          {safetyState?.activeShare ? (
            <Button
              title="Stop Live Sharing"
              variant="danger"
              loading={busy}
              onPress={stopLiveShare}
              style={{ marginTop: spacing.md }}
            />
          ) : (
            <Button
              title="Start Live Location Share"
              loading={busy}
              disabled={(safetyState?.contacts.length ?? 0) === 0}
              onPress={() => setDisclosureOpen(true)}
              style={{ marginTop: spacing.md }}
            />
          )}

          {(safetyState?.contacts.length ?? 0) === 0 ? (
            <Text style={styles.warnText}>
              Add at least one emergency contact below before starting a live share.
            </Text>
          ) : null}
        </Card>

        {safetyState?.activeShare && safetyState.recipients.length > 0 ? (
          <View style={{ marginTop: spacing.lg }}>
            <SectionHeader title="Currently viewing your location" />
            {safetyState.recipients.map((r) => (
              <Card key={r.userId} style={styles.contactCard}>
                <View style={styles.rowStart}>
                  <Avatar name={r.name} uri={r.avatar} size={40} />
                  <Text style={[typography.h3, styles.flex]}>{r.name}</Text>
                  <Button
                    title="Revoke"
                    size="sm"
                    variant="secondary"
                    onPress={() => revokeRecipient(r.userId, r.name)}
                  />
                </View>
              </Card>
            ))}
          </View>
        ) : null}

        <View style={{ marginTop: spacing.lg }}>
          <SectionHeader
            title={`Trusted Emergency Contacts (${safetyState?.contacts.length ?? 0}/10)`}
            actionLabel="Manage"
            onAction={() => navigation.navigate("EmergencyContacts")}
          />

          {(safetyState?.contacts ?? []).length === 0 ? (
            <EmptyState
              icon={<UsersThree size={28} color={colors.ink400} />}
              title="No emergency contacts"
              message="Trusted people on STRYT receive your live map card via chat whenever you share."
              action={
                <Button
                  title="Add Emergency Contacts"
                  onPress={() => navigation.navigate("EmergencyContacts")}
                />
              }
            />
          ) : (
            safetyState?.contacts.map((c) => (
              <Card key={c.id} style={styles.contactCard}>
                <View style={styles.rowStart}>
                  <Avatar name={c.name} uri={c.avatar} size={40} />
                  <View style={styles.flex}>
                    <Text style={typography.h3}>{c.name}</Text>
                    <Text style={styles.subText}>Receives live share map card in STRYT chat</Text>
                  </View>
                </View>
              </Card>
            ))
          )}
        </View>
      </View>

      <BackgroundLocationDisclosureModal
        visible={disclosureOpen}
        purpose="live-share"
        onDecline={() => setDisclosureOpen(false)}
        onAccept={confirmAndStartLiveShare}
      />
    </AppScreen>
  );
}

export function EmergencyContactsScreen() {
  const { showToast } = useApp();
  const [identifier, setIdentifier] = useState("");
  const [addingByIdentifier, setAddingByIdentifier] = useState(false);

  const { data, loading, error, reload } = useApi(async () => {
    const [contacts, candidates] = await Promise.all([
      emergencyService.listContacts(),
      emergencyService.candidateContacts(),
    ]);
    return { contacts, candidates };
  }, []);

  const addByIdentifier = async () => {
    const val = identifier.trim();
    if (!val) {
      showToast("Enter a mobile number, email, or STRYT username");
      return;
    }
    setAddingByIdentifier(true);
    try {
      const added = await emergencyService.addByIdentifier(val);
      setIdentifier("");
      showToast(`Added ${added.name} as an emergency contact`);
      await reload();
    } catch (e: any) {
      showToast(e?.message || "Could not add contact");
    } finally {
      setAddingByIdentifier(false);
    }
  };

  const addCandidate = async (candidate: ContactUser) => {
    try {
      await emergencyService.addContact(candidate.id);
      showToast(`Added ${candidate.name}`);
      await reload();
    } catch (e: any) {
      showToast(e?.message || "Could not add contact");
    }
  };

  const removeContact = (contact: ContactUser) => {
    Alert.alert("Remove contact?", `Remove ${contact.name} from emergency contacts?`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Remove",
        style: "destructive",
        onPress: async () => {
          try {
            await emergencyService.removeContact(contact.id);
            showToast("Contact removed");
            await reload();
          } catch (e: any) {
            showToast(e?.message || "Could not remove contact");
          }
        },
      },
    ]);
  };

  return (
    <AppScreen refreshing={loading} onRefresh={reload} contentStyle={{ paddingBottom: spacing.xxxl }}>
      <AppHeader title="Emergency Contacts" subtitle="Up to 10 trusted STRYT users" />

      <View style={styles.container}>
        <Card style={{ padding: spacing.md, marginBottom: spacing.lg }}>
          <Text style={typography.h3}>Add someone you trust</Text>
          <Text style={[styles.subText, { marginBottom: spacing.sm }]}>
            Enter their exact phone number, email, or username on STRYT.
          </Text>
          <InputField
            placeholder="+91..., email, or @username"
            value={identifier}
            onChangeText={setIdentifier}
            autoCapitalize="none"
          />
          <Button
            title="Add by Identifier"
            loading={addingByIdentifier}
            onPress={addByIdentifier}
            style={{ marginTop: spacing.sm }}
          />
        </Card>

        {loading && !data ? <LoadingView label="Loading contacts…" /> : null}
        {error ? <ErrorView message={error} onRetry={reload} /> : null}

        <SectionHeader title={`Saved Contacts (${data?.contacts.length ?? 0}/10)`} />
        {(data?.contacts ?? []).length === 0 ? (
          <EmptyState
            icon={<MapPin size={28} color={colors.ink400} />}
            title="No saved emergency contacts"
            message="Add trusted neighbours or family above."
          />
        ) : (
          data?.contacts.map((c) => (
            <Card key={c.id} style={styles.contactCard}>
              <View style={styles.rowStart}>
                <Avatar name={c.name} uri={c.avatar} size={42} />
                <Text style={[typography.h3, styles.flex]}>{c.name}</Text>
                <TouchableOpacity onPress={() => removeContact(c)} hitSlop={8}>
                  <Trash size={18} color={colors.red500} />
                </TouchableOpacity>
              </View>
            </Card>
          ))
        )}

        {(data?.candidates ?? []).length > 0 ? (
          <View style={{ marginTop: spacing.lg }}>
            <SectionHeader title="Quick add from your chats" />
            {data?.candidates.map((cand) => (
              <Card key={cand.id} style={styles.contactCard}>
                <View style={styles.rowStart}>
                  <Avatar name={cand.name} uri={cand.avatar} size={40} />
                  <Text style={[typography.h3, styles.flex]}>{cand.name}</Text>
                  <Button
                    title="Add"
                    size="sm"
                    variant="secondary"
                    icon={<UserPlus size={14} color={colors.ink800} />}
                    onPress={() => addCandidate(cand)}
                  />
                </View>
              </Card>
            ))}
          </View>
        ) : null}
      </View>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  container: { padding: spacing.lg },
  heroCard: { padding: spacing.lg },
  rowStart: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  rowBetween: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.sm },
  subText: { fontSize: 13, color: colors.ink500, marginTop: 2 },
  noticeText: { fontSize: 13, color: colors.ink600, lineHeight: 19, marginTop: spacing.sm },
  warnText: { fontSize: 12, color: colors.amber600, marginTop: spacing.xs },
  mapWrap: { height: 180, borderRadius: radii.md, overflow: "hidden", marginTop: spacing.md, borderWidth: 1, borderColor: colors.line },
  contactCard: { padding: spacing.md, marginBottom: spacing.sm },
});

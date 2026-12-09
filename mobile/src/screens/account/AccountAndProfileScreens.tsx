import React, { useCallback, useEffect, useState } from "react";
import {
  Alert,
  Share,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import * as ImagePicker from "expo-image-picker";
import { useFocusEffect } from "@react-navigation/native";
import {
  Bell,
  BookmarkSimple,
  Buildings,
  CalendarCheck,
  CaretRight,
  Compass,
  DownloadSimple,
  Gear,
  Globe,
  Handshake,
  HouseLine,
  IdentificationBadge,
  Key,
  Lifebuoy,
  Lock,
  MapPin,
  Medal,
  PencilSimple,
  Plus,
  Queue,
  Receipt,
  ShareNetwork,
  ShieldCheck,
  SignOut,
  Truck,
  UserCircle,
  Users,
  Wallet,
  Wrench,
} from "phosphor-react-native";
import { GradientBox } from "@/components/brand/StrytBrand";
import {
  AppHeader,
  AppScreen,
  Avatar,
  BadgePill,
  Button,
  Card,
  ChipRow,
  EmptyState,
  ErrorView,
  InputField,
  LoadingView,
  SectionHeader,
} from "@/components/ui/AppPrimitives";
import { RadiusSelector, StartupLocationSheet } from "@/components/ui/ModalsAndSheets";
import { ACCOUNT_DELETION_GRACE_DAYS } from "@/core/lib/accountDeletion";
import { recoveryQuestionLabel } from "@/core/lib/entityPasswordRecovery";
import { LANGUAGES_ENABLED } from "@/core/lib/features";
import { LANG_LABELS, useI18n, type Lang } from "@/core/lib/i18n";
import { registerPush } from "@/core/native/pushNotifications";
import {
  BUSINESS_RECOVERY_QUESTION_IDS,
  PROVIDER_RECOVERY_QUESTION_IDS,
  entityPasswordService,
  type EntityPasswordKind,
  type EntityRecoveryQuestionId,
} from "@/core/services/core/entityPasswordService";
import { profileControlService } from "@/core/services/core/profileControlService";
import { supportService, type ReporterRole } from "@/core/services/core/supportService";
import { uploadService } from "@/core/services/core/uploadService";
import { userService } from "@/core/services/core/userService";
import { deliveryService } from "@/core/services/engagement/deliveryService";
import { socialService } from "@/core/services/engagement/socialService";
import { walletService } from "@/core/services/engagement/walletService";
import {
  businessAccessService,
  type AccessSession,
} from "@/core/services/marketplace/businessAccessService";
import { businessService } from "@/core/services/marketplace/businessService";
import { providerService } from "@/core/services/marketplace/providerService";
import { useApi } from "@/hooks/useApi";
import { useApp } from "@/store";
import { colors, radii, spacing, typography } from "@/theme/tokens";

function MenuRow({
  icon,
  title,
  subtitle,
  badge,
  onPress,
  danger,
}: {
  icon: React.ReactNode;
  title: string;
  subtitle?: string;
  badge?: string;
  onPress: () => void;
  danger?: boolean;
}) {
  return (
    <TouchableOpacity activeOpacity={0.8} onPress={onPress} style={styles.menuRow}>
      <View style={[styles.menuIconBox, danger && { backgroundColor: "#fee2e2" }]}>{icon}</View>
      <View style={styles.flex}>
        <Text style={[typography.h3, danger && { color: colors.red500 }]}>{title}</Text>
        {subtitle ? (
          <Text style={styles.subText} numberOfLines={1}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {badge ? <BadgePill label={badge} tone="brand" /> : null}
      <CaretRight size={16} color={colors.ink400} />
    </TouchableOpacity>
  );
}

/* ──────────────────────────────────────────────────────────────────────────
 * 1. ProfileScreen
 * ────────────────────────────────────────────────────────────────────────── */

export function ProfileScreen({ navigation }: { navigation: any }) {
  const {
    user,
    isAuthed,
    activeContext,
    attemptSwitchContext,
    ownedBusinessIds,
    delegatedBusinessIds,
    ownedProviderId,
    area,
    city,
    notifUnread,
    signOut,
    showToast,
  } = useApp();

  const { data: hatMeta, reload: reloadHats } = useApi(async () => {
    if (!isAuthed) return { businesses: [], provider: null, deliveryCount: 0 };
    const [myBiz, delSessions, myProv, delCount] = await Promise.all([
      businessService.mine().catch(() => []),
      businessAccessService.mySessions().catch(() => []),
      providerService.mine().catch(() => []),
      deliveryService.countMyActiveDeliveries().catch(() => 0),
    ]);
    const approvedDelegated = delSessions
      .filter((s) => s.status === "ACTIVE")
      .map((s) => ({ id: s.businessId, name: s.businessName || "Team Shop" }));
    return {
      businesses: myBiz,
      delegated: approvedDelegated,
      provider: myProv[0] ?? null,
      deliveryCount: delCount,
    };
  }, [isAuthed, ownedBusinessIds.join(","), delegatedBusinessIds.join(","), ownedProviderId]);

  useFocusEffect(
    useCallback(() => {
      if (isAuthed) reloadHats();
    }, [isAuthed, reloadHats]),
  );

  const switchHat = (ctx: Parameters<typeof attemptSwitchContext>[0], destScreen: string, params?: any) => {
    const allowedImmediate = attemptSwitchContext(ctx, destScreen);
    if (allowedImmediate) {
      navigation.navigate(destScreen, params);
    }
  };

  if (!isAuthed) {
    return (
      <AppScreen>
        <AppHeader title="Profile" showBack={false} />
        <View style={styles.container}>
          <Card style={{ padding: spacing.lg, alignItems: "center" }}>
            <Avatar name="Guest" size={64} />
            <Text style={[typography.h2, { marginTop: spacing.md }]}>Browsing as Guest</Text>
            <Text style={[styles.subText, { textAlign: "center", marginTop: spacing.xs }]}>
              Sign in with your phone number to book appointments, join queues, message shops, or run your business.
            </Text>
            <Button
              title="Sign in / Join STRYT"
              onPress={() => navigation.navigate("PhoneEntry")}
              style={{ marginTop: spacing.lg, alignSelf: "stretch" }}
            />
          </Card>

          <Card style={{ marginTop: spacing.md, paddingHorizontal: spacing.md }}>
            <MenuRow
              icon={<Lifebuoy size={18} color={colors.brand600} />}
              title="Help & Support"
              onPress={() => navigation.navigate("Support")}
            />
            <MenuRow
              icon={<ShieldCheck size={18} color={colors.ink700} />}
              title="Terms & Privacy Policy"
              onPress={() => navigation.navigate("LegalDoc", { slug: "terms-and-conditions" })}
            />
          </Card>
        </View>
      </AppScreen>
    );
  }

  const handleSignOut = () => {
    Alert.alert("Sign out?", "Are you sure you want to sign out of STRYT?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Sign out",
        style: "destructive",
        onPress: async () => {
          const ok = await signOut();
          if (ok) showToast("Signed out");
        },
      },
    ]);
  };

  return (
    <AppScreen contentStyle={{ paddingBottom: spacing.xxxl }}>
      <AppHeader
        title={user.alias ? `@${user.alias}` : "Profile"}
        showBack={false}
        right={
          <TouchableOpacity onPress={() => navigation.navigate("AccountSettings")} hitSlop={8}>
            <Gear size={22} color={colors.ink700} weight="bold" />
          </TouchableOpacity>
        }
      />

      <View style={styles.igHead}>
        <View style={styles.igRow}>
          <TouchableOpacity
            activeOpacity={0.85}
            onPress={() => navigation.navigate("StoryCompose")}
            style={styles.igAvatarWrap}
          >
            <GradientBox colors={[colors.storyRingAmber, colors.pink500]} style={styles.igStoryRing}>
              <View style={styles.igStoryInner}>
                <Avatar name={user.name || user.alias || "User"} uri={user.avatar} size={74} />
              </View>
            </GradientBox>
            <View style={styles.igAvatarPlus}>
              <Plus size={12} color="#ffffff" weight="bold" />
            </View>
          </TouchableOpacity>

          <View style={styles.igStats}>
            <View style={styles.statCell}>
              <Text style={styles.igStatNum}>
                {user.ratingCount > 0 ? `${user.ratingAvg.toFixed(1)}★` : "New"}
              </Text>
              <Text style={styles.statLabel}>Rating</Text>
            </View>
            <TouchableOpacity style={styles.statCell} onPress={() => navigation.navigate("Followers")}>
              <Text style={styles.igStatNum}>Network</Text>
              <Text style={styles.statLabel}>Followers</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.statCell} onPress={() => navigation.navigate("Achievements")}>
              <Text style={styles.igStatNum}>Badges</Text>
              <Text style={styles.statLabel}>Earned</Text>
            </TouchableOpacity>
          </View>
        </View>

        <View style={styles.igBio}>
          <Text style={typography.h2} numberOfLines={1}>
            {user.name || "STRYT Neighbour"}
          </Text>
          {user.alias ? <Text style={styles.aliasText}>@{user.alias}</Text> : null}
          <Text style={styles.subText} numberOfLines={1}>
            {[area || user.area, city || user.city].filter(Boolean).join(", ") || "Location not set"}
          </Text>
        </View>

        <View style={styles.igActions}>
          <TouchableOpacity
            onPress={() => navigation.navigate("ProfileEdit")}
            style={styles.igBtnSecondary}
          >
            <PencilSimple size={15} color={colors.brand700} weight="bold" />
            <Text style={styles.igBtnText}>Edit profile</Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() =>
              void Share.share({
                message: `Connect with ${user.name || "me"} on STRYT: https://stryt.in`,
              })
            }
            style={styles.igBtnSecondary}
          >
            <ShareNetwork size={15} color={colors.brand700} weight="bold" />
            <Text style={styles.igBtnText}>Share profile</Text>
          </TouchableOpacity>
        </View>
      </View>

      <View style={styles.container}>
        <SectionHeader title="Switch Workspace" />
        <Card style={{ paddingHorizontal: spacing.md }}>
          <MenuRow
            icon={<UserCircle size={19} color={colors.brand600} />}
            title="Personal Mode"
            subtitle={activeContext.type === "customer" ? "Currently active" : "Browse, book & ask your street"}
            badge={activeContext.type === "customer" ? "ACTIVE" : undefined}
            onPress={() =>
              switchHat({ type: "customer", id: null, name: user.name || "Personal" }, "CustomerTabs")
            }
          />

          {(hatMeta?.businesses ?? []).map((biz) => (
            <MenuRow
              key={biz.id}
              icon={<Buildings size={19} color={colors.brand600} />}
              title={biz.name}
              subtitle="Business Owner Console"
              badge={activeContext.type === "business" && activeContext.id === biz.id ? "ACTIVE" : undefined}
              onPress={() =>
                switchHat({ type: "business", id: biz.id, name: biz.name }, "BusinessHome", {
                  businessId: biz.id,
                })
              }
            />
          ))}

          {(hatMeta?.delegated ?? []).map((del) => (
            <MenuRow
              key={`del-${del.id}`}
              icon={<Key size={19} color={colors.amber600} />}
              title={del.name}
              subtitle="Staff / Team Access"
              badge={activeContext.type === "business" && activeContext.id === del.id ? "ACTIVE" : "TEAM"}
              onPress={() =>
                switchHat({ type: "business", id: del.id, name: del.name }, "BusinessHome", {
                  businessId: del.id,
                })
              }
            />
          ))}

          {hatMeta?.provider ? (
            <MenuRow
              icon={<Wrench size={19} color={colors.brand600} />}
              title={hatMeta.provider.displayName}
              subtitle="Service Provider Console"
              badge={
                activeContext.type === "provider" && activeContext.id === hatMeta.provider.id
                  ? "ACTIVE"
                  : undefined
              }
              onPress={() =>
                switchHat(
                  {
                    type: "provider",
                    id: hatMeta.provider!.id,
                    name: hatMeta.provider!.displayName,
                  },
                  "ProviderHome",
                  { providerId: hatMeta.provider!.id },
                )
              }
            />
          ) : null}

          <MenuRow
            icon={<Truck size={19} color={colors.green500} />}
            title="Delivery Rider Console"
            subtitle={
              hatMeta?.deliveryCount
                ? `${hatMeta.deliveryCount} active stop(s)`
                : "Accept runs, verify OTP & settle cash"
            }
            badge={hatMeta?.deliveryCount ? `${hatMeta.deliveryCount}` : undefined}
            onPress={() =>
              switchHat({ type: "delivery", id: "rider", name: "Delivery Mode" }, "DeliveryConsole")
            }
          />

          <MenuRow
            icon={<Buildings size={19} color={colors.ink700} />}
            title="Start or Join a Listing"
            subtitle="Open a shop, join as a service pro, or terminal login"
            onPress={() => navigation.navigate("ManageHub")}
          />
        </Card>

        <SectionHeader title="My Activity" style={{ marginTop: spacing.lg }} />
        <Card style={{ paddingHorizontal: spacing.md }}>
          <MenuRow
            icon={<CalendarCheck size={19} color={colors.brand600} />}
            title="My Bookings & Orders"
            onPress={() => navigation.navigate("MyAppointments")}
          />
          <MenuRow
            icon={<Queue size={19} color={colors.brand600} />}
            title="My Live Queues"
            onPress={() => navigation.navigate("MyQueues")}
          />
          <MenuRow
            icon={<HouseLine size={19} color={colors.brand600} />}
            title="My PG / Hostel Stay"
            onPress={() => navigation.navigate("MyStay")}
          />
          <MenuRow
            icon={<Handshake size={19} color={colors.brand600} />}
            title="Agreements & Proposals"
            onPress={() => navigation.navigate("Agreements")}
          />
          <MenuRow
            icon={<Wallet size={19} color={colors.brand600} />}
            title="Loyalty Cards, Coupons & Ledger"
            onPress={() => navigation.navigate("MyActivity")}
          />
          <MenuRow
            icon={<BookmarkSimple size={19} color={colors.brand600} />}
            title="Saved & Custom Lists"
            onPress={() => navigation.navigate("Lists")}
          />
        </Card>

        <SectionHeader title="Safety, Access & Settings" style={{ marginTop: spacing.lg }} />
        <Card style={{ paddingHorizontal: spacing.md }}>
          <MenuRow
            icon={<Bell size={19} color={colors.brand600} />}
            title="Notifications"
            badge={notifUnread > 0 ? `${notifUnread}` : undefined}
            onPress={() => navigation.navigate("Notifications")}
          />
          <MenuRow
            icon={<ShieldCheck size={19} color={colors.green500} />}
            title="Safety & Live Location Share"
            subtitle="Manage emergency contacts & live sharing"
            onPress={() => navigation.navigate("SafetyHub")}
          />
          <MenuRow
            icon={<Handshake size={19} color={colors.brand600} />}
            title="My Community Activity"
            subtitle="Posts, polls & saved updates"
            onPress={() => navigation.navigate("CommunityActivity")}
          />
          <MenuRow
            icon={<Users size={19} color={colors.ink700} />}
            title="Business Team Access"
            subtitle="Staff invites & terminal login"
            onPress={() => navigation.navigate("BusinessAccess")}
          />
          <MenuRow
            icon={<Gear size={19} color={colors.ink700} />}
            title="Settings & Privacy"
            onPress={() => navigation.navigate("AccountSettings")}
          />
          <MenuRow
            icon={<Lifebuoy size={19} color={colors.ink700} />}
            title="Help, Support & Bug Report"
            onPress={() => navigation.navigate("Support")}
          />
          <MenuRow
            icon={<SignOut size={19} color={colors.red500} />}
            title="Sign Out"
            danger
            onPress={handleSignOut}
          />
        </Card>
      </View>
    </AppScreen>
  );
}

/* ──────────────────────────────────────────────────────────────────────────
 * 2. ProfileEditScreen
 * ────────────────────────────────────────────────────────────────────────── */

export function ProfileEditScreen({ navigation }: { navigation: any }) {
  const { user, refreshUser, showToast } = useApp();
  const [name, setName] = useState(user.name || "");
  const [alias, setAlias] = useState(user.alias || "");
  const [whatsapp, setWhatsapp] = useState(user.whatsapp || "");
  const [email, setEmail] = useState(user.email || "");
  const [area, setArea] = useState(user.area || "");
  const [city, setCity] = useState(user.city || "");
  const [avatar, setAvatar] = useState(user.avatar || "");
  const [aliasStatus, setAliasStatus] = useState<"idle" | "checking" | "available" | "taken">("idle");
  const [saving, setSaving] = useState(false);

  const checkAlias = async (candidate: string) => {
    const clean = candidate.trim().replace(/^@/, "");
    setAlias(clean);
    if (!clean || clean === (user.alias ?? "")) {
      setAliasStatus("idle");
      return;
    }
    setAliasStatus("checking");
    try {
      const map = await userService.aliasesAvailable([clean]);
      setAliasStatus(map[clean] ? "available" : "taken");
    } catch {
      setAliasStatus("idle");
    }
  };

  const pickAvatar = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      showToast("Gallery permission needed");
      return;
    }
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.78,
    });
    if (res.canceled || !res.assets?.[0]?.uri) return;
    const asset = res.assets[0];
    try {
      const uploaded = await uploadService.upload(
        { uri: asset.uri, type: asset.mimeType || "image/jpeg", name: "avatar.jpg" },
        "avatar",
      );
      setAvatar(uploaded);
      showToast("Photo uploaded — tap Save to keep");
    } catch (e: any) {
      showToast(e?.message || "Failed to upload avatar");
    }
  };

  const save = async () => {
    if (!name.trim()) {
      showToast("Name is required");
      return;
    }
    if (aliasStatus === "taken") {
      showToast("That public handle is already taken");
      return;
    }
    setSaving(true);
    try {
      await userService.update({
        name: name.trim(),
        alias: alias.trim() || undefined,
        whatsapp: whatsapp.trim() || null,
        email: email.trim() || undefined,
        area: area.trim(),
        city: city.trim(),
        avatar,
      });
      await refreshUser({ throwOnError: true });
      showToast("Profile updated");
      navigation.goBack();
    } catch (e: any) {
      showToast(e?.message || "Could not update profile");
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppScreen contentStyle={{ paddingBottom: spacing.xxxl }}>
      <AppHeader title="Edit Profile" />
      <View style={styles.container}>
        <View style={{ alignItems: "center", marginBottom: spacing.lg }}>
          <Avatar name={name || "User"} uri={avatar} size={84} />
          <Button title="Change Photo" size="sm" variant="secondary" onPress={pickAvatar} style={{ marginTop: spacing.sm }} />
        </View>

        <Card style={{ padding: spacing.lg, gap: spacing.md }}>
          <InputField label="Full Name (private to bookings)" value={name} onChangeText={setName} />
          <View>
            <InputField
              label="Public Username / Handle"
              value={alias}
              onChangeText={checkAlias}
              autoCapitalize="none"
              placeholder="e.g. aarav_k"
            />
            {aliasStatus === "checking" ? <Text style={styles.subText}>Checking availability…</Text> : null}
            {aliasStatus === "available" ? <Text style={{ color: colors.green500, fontSize: 12 }}>Available</Text> : null}
            {aliasStatus === "taken" ? <Text style={{ color: colors.red500, fontSize: 12 }}>Already taken</Text> : null}
          </View>
          <InputField label="WhatsApp Number (optional)" value={whatsapp} onChangeText={setWhatsapp} keyboardType="phone-pad" />
          <InputField label="Email (optional)" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" />
          <InputField label="Neighbourhood / Area" value={area} onChangeText={setArea} />
          <InputField label="City" value={city} onChangeText={setCity} />
          <Button title="Save Changes" loading={saving} onPress={save} />
        </Card>
      </View>
    </AppScreen>
  );
}

/* ──────────────────────────────────────────────────────────────────────────
 * 3. AccountSettingsScreen
 * ────────────────────────────────────────────────────────────────────────── */

export function AccountSettingsScreen({ navigation }: { navigation: any }) {
  const { user, dataSaver, setDataSaver, ownedBusinessIds, ownedProviderId, showToast } = useApp();
  const { lang } = useI18n();
  const [searchQuery, setSearchQuery] = useState("");

  const hasHats = ownedBusinessIds.length > 0 || Boolean(ownedProviderId);
  const needle = searchQuery.trim().toLowerCase();

  type SettingEntry = {
    icon: React.ReactNode;
    title: string;
    subtitle?: string;
    badge?: string;
    keywords?: string;
    danger?: boolean;
    onPress: () => void;
  };

  const groups: { title: string; rows: SettingEntry[] }[] = [
    {
      title: "Account",
      rows: [
        {
          icon: <UserCircle size={19} color={colors.brand600} />,
          title: "Public profile",
          subtitle: "How neighbours see you",
          onPress: () => navigation.navigate("PublicProfile", { userId: user.id }),
        },
        {
          icon: <PencilSimple size={19} color={colors.brand600} />,
          title: "Edit profile",
          subtitle: "Name, @handle, photo, area",
          onPress: () => navigation.navigate("ProfileEdit"),
        },
        {
          icon: <Key size={19} color={colors.orange500} />,
          title: "Team & access",
          subtitle: "Shop staff invites & terminal login",
          keywords: "business delegate staff",
          onPress: () => navigation.navigate("BusinessAccess"),
        },
      ],
    },
    {
      title: "Preferences",
      rows: [
        {
          icon: <Bell size={19} color={colors.accent600} />,
          title: "Notifications",
          subtitle: "Discovery alerts, quiet hours & push permissions",
          keywords: "alerts push sound quiet",
          onPress: () => navigation.navigate("SettingsDetail", { section: "notifications" }),
        },
        {
          icon: <IdentificationBadge size={19} color={colors.green600} />,
          title: "Privacy & visibility",
          subtitle: "What neighbours can see on your profile",
          keywords: "public private hide name phone",
          onPress: () => navigation.navigate("SettingsDetail", { section: "privacy" }),
        },
        {
          icon: <Compass size={19} color={colors.brand600} />,
          title: "Discovery radius",
          subtitle: `Currently ${user.notificationRadiusKm || 5} km`,
          keywords: "feeds map distance km",
          onPress: () => navigation.navigate("SettingsDetail", { section: "discovery" }),
        },
        {
          icon: <Users size={19} color={colors.pink600} />,
          title: "Muted stories",
          subtitle: "Manage people and shops whose stories are muted",
          keywords: "mute stories unmute",
          onPress: () => navigation.navigate("SettingsDetail", { section: "muted" }),
        },
        ...(LANGUAGES_ENABLED
          ? [
              {
                icon: <Globe size={19} color={colors.blue600} />,
                title: "Language",
                subtitle: LANG_LABELS[lang] || "English",
                keywords: "english hindi marathi",
                onPress: () => navigation.navigate("SettingsDetail", { section: "language" }),
              },
            ]
          : []),
      ],
    },
    {
      title: "Safety",
      rows: [
        {
          icon: <ShieldCheck size={19} color={colors.green600} />,
          title: "My People & live share",
          subtitle: "Emergency contacts & live GPS sharing",
          keywords: "emergency contacts safety",
          onPress: () => navigation.navigate("SafetyHub"),
        },
        {
          icon: <MapPin size={19} color={colors.pink600} />,
          title: "Location settings",
          subtitle: user.area || "Set home neighbourhood",
          keywords: "area gps neighbourhood",
          onPress: () => navigation.navigate("SettingsDetail", { section: "location" }),
        },
      ],
    },
    ...(hasHats
      ? [
          {
            title: "Security",
            rows: [
              {
                icon: <Lock size={19} color={colors.ink700} />,
                title: "Console password & recovery",
                subtitle: "Protect your shop or provider console",
                keywords: "pin recovery backup question",
                onPress: () => navigation.navigate("SettingsDetail", { section: "security" }),
              },
            ],
          },
        ]
      : []),
    {
      title: "Support & Data",
      rows: [
        {
          icon: <Lifebuoy size={19} color={colors.blue600} />,
          title: "STRYT Handbook & Guides",
          subtitle: "Offline walkthroughs for Customers, Shops & Pros",
          keywords: "handbook guides help how to",
          onPress: () => navigation.navigate("GuideIndex"),
        },
        {
          icon: <Lifebuoy size={19} color={colors.blue600} />,
          title: "Help, support & bug report",
          subtitle: "Guides, contact support, report a bug",
          onPress: () => navigation.navigate("Support"),
        },
        {
          icon: <ShieldCheck size={19} color={colors.ink600} />,
          title: "Legal library & policies",
          subtitle: "Full Terms, Privacy, Grievance & Marketplace terms offline",
          keywords: "terms privacy legal refund policy",
          onPress: () => navigation.navigate("LegalIndex"),
        },
        {
          icon: <DownloadSimple size={19} color={colors.ink700} />,
          title: "Data export, pause & deletion",
          subtitle: "Export JSON copy, pause profile, or delete account",
          danger: true,
          keywords: "export gdpr delete close account",
          onPress: () => navigation.navigate("SettingsDetail", { section: "data" }),
        },
      ],
    },
  ];

  const visibleGroups = needle
    ? groups
        .map((g) => ({
          ...g,
          rows: g.rows.filter((r) =>
            `${r.title} ${r.subtitle ?? ""} ${r.keywords ?? ""} ${g.title}`
              .toLowerCase()
              .includes(needle),
          ),
        }))
        .filter((g) => g.rows.length > 0)
    : groups;

  return (
    <AppScreen contentStyle={{ paddingBottom: spacing.xxxl }}>
      <AppHeader title="Settings" />
      <View style={styles.container}>
        <InputField
          value={searchQuery}
          onChangeText={setSearchQuery}
          placeholder="Search settings (e.g. privacy, language, pin)…"
        />

        <Card style={{ padding: spacing.md, marginTop: spacing.md }}>
          <View style={styles.rowBetween}>
            <View style={styles.flex}>
              <Text style={typography.h3}>Data Saver Mode</Text>
              <Text style={styles.subText}>Reduce auto-loaded images on mobile data</Text>
            </View>
            <Switch value={dataSaver} onValueChange={setDataSaver} trackColor={{ true: colors.brand500 }} />
          </View>
        </Card>

        {visibleGroups.map((g) => (
          <View key={g.title} style={{ marginTop: spacing.lg }}>
            <SectionHeader title={g.title} />
            <Card style={{ paddingHorizontal: spacing.md, marginTop: spacing.xs }}>
              {g.rows.map((r) => (
                <MenuRow
                  key={r.title}
                  icon={r.icon}
                  title={r.title}
                  subtitle={r.subtitle}
                  badge={r.badge}
                  danger={r.danger}
                  onPress={r.onPress}
                />
              ))}
            </Card>
          </View>
        ))}

        <Button
          title="Re-sync Push Notifications"
          variant="secondary"
          onPress={async () => {
            await registerPush(user.id, { requestPermission: true });
            showToast("Push registration synced");
          }}
          style={{ marginTop: spacing.lg }}
        />
      </View>
    </AppScreen>
  );
}

/* ──────────────────────────────────────────────────────────────────────────
 * 4. SettingsDetailScreen (sectioned sub-settings)
 * ────────────────────────────────────────────────────────────────────────── */

function ToggleRow({
  label,
  hint,
  value,
  onValueChange,
}: {
  label: string;
  hint?: string;
  value: boolean;
  onValueChange: (v: boolean) => void;
}) {
  return (
    <View style={[styles.rowBetween, { paddingVertical: spacing.sm, borderBottomWidth: 1, borderBottomColor: colors.lineSoft }]}>
      <View style={[styles.flex, { paddingRight: spacing.md }]}>
        <Text style={typography.h3}>{label}</Text>
        {hint ? <Text style={styles.subText}>{hint}</Text> : null}
      </View>
      <Switch value={value} onValueChange={onValueChange} trackColor={{ true: colors.brand500 }} />
    </View>
  );
}

export function SettingsDetailScreen({ route, navigation }: { route: any; navigation: any }) {
  const section: string = route.params?.section || "notifications";
  const {
    user,
    refreshUser,
    refreshEntityPasswordStatus,
    businessPasswordIsSet,
    providerPasswordIsSet,
    showToast,
  } = useApp();
  const { lang, setLang } = useI18n();

  const [locSheetOpen, setLocSheetOpen] = useState(false);
  const [secKind, setSecKind] = useState<EntityPasswordKind>("business");
  const [currentPwd, setCurrentPwd] = useState("");
  const [newPwd, setNewPwd] = useState("");
  const [recoveryQ, setRecoveryQ] = useState<EntityRecoveryQuestionId>("first_shop");
  const [recoveryCustomQ, setRecoveryCustomQ] = useState("");
  const [recoveryAns, setRecoveryAns] = useState("");
  const [recoverOpen, setRecoverOpen] = useState(false);
  const [recoverPrompt, setRecoverPrompt] = useState<string | null>(null);
  const [recoverAnsInput, setRecoverAnsInput] = useState("");
  const [recoverNewPwd, setRecoverNewPwd] = useState("");
  const [deleteReason, setDeleteReason] = useState("");
  const [busy, setBusy] = useState(false);

  const isPwdSet = secKind === "business" ? businessPasswordIsSet : providerPasswordIsSet;
  const qList = secKind === "business" ? BUSINESS_RECOVERY_QUESTION_IDS : PROVIDER_RECOVERY_QUESTION_IDS;

  useEffect(() => {
    if (section !== "security" || !isPwdSet) {
      setRecoverPrompt(null);
      return;
    }
    entityPasswordService
      .getRecoveryQuestion(secKind)
      .then((q) => {
        setRecoverPrompt(q ? recoveryQuestionLabel(q.questionId, q.questionText) : null);
      })
      .catch(() => setRecoverPrompt(null));
  }, [section, secKind, isPwdSet]);

  const resetViaSecurityQuestion = async () => {
    if (!recoverAnsInput.trim() || recoverNewPwd.trim().length < 4) {
      showToast("Answer the question and enter a 4+ char new password");
      return;
    }
    setBusy(true);
    try {
      await entityPasswordService.resetViaRecovery(secKind, recoverAnsInput.trim(), recoverNewPwd.trim());
      await refreshEntityPasswordStatus();
      setRecoverAnsInput("");
      setRecoverNewPwd("");
      setRecoverOpen(false);
      showToast("Console password reset via recovery question");
    } catch (e: any) {
      showToast(e?.message || "Incorrect recovery answer");
    } finally {
      setBusy(false);
    }
  };

  const patchUser = async (patch: Record<string, unknown>, toastMsg = "Saved") => {
    try {
      await userService.update(patch);
      await refreshUser();
      showToast(toastMsg);
    } catch (e: any) {
      showToast(e?.message || "Failed to save preference");
    }
  };

  const titleMap: Record<string, string> = {
    notifications: "Notification Preferences",
    privacy: "Public Privacy Controls",
    discovery: "Discovery Radius",
    security: "Console Password & Recovery",
    location: "Location Settings",
    muted: "Muted Stories",
    data: "Account Data & Deletion",
    language: "App Language",
  };
  const { data: mutedKeys, loading: mutedLoading, reload: reloadMuted } = useApi(
    () => (section === "muted" ? socialService.myStoryMutes() : Promise.resolve(new Set<string>())),
    [section],
  );

  const saveConsolePassword = async () => {
    if (newPwd.trim().length < 4) {
      showToast("Password must be at least 4 characters");
      return;
    }
    setBusy(true);
    try {
      if (!isPwdSet && recoveryAns.trim()) {
        await entityPasswordService.setupWithRecovery(
          secKind,
          newPwd.trim(),
          recoveryQ,
          recoveryAns.trim(),
          recoveryQ === "custom" ? recoveryCustomQ.trim() : undefined,
        );
      } else {
        await entityPasswordService.set(secKind, newPwd.trim(), isPwdSet ? currentPwd.trim() : undefined);
      }
      await refreshEntityPasswordStatus();
      setCurrentPwd("");
      setNewPwd("");
      setRecoveryAns("");
      showToast("Console password updated");
    } catch (e: any) {
      showToast(e?.message || "Could not update password");
    } finally {
      setBusy(false);
    }
  };

  const removeConsolePassword = async () => {
    if (!currentPwd.trim()) {
      showToast("Enter current password to remove lock");
      return;
    }
    setBusy(true);
    try {
      await entityPasswordService.clear(secKind, currentPwd.trim());
      await refreshEntityPasswordStatus();
      setCurrentPwd("");
      showToast("Console password removed");
    } catch (e: any) {
      showToast(e?.message || "Could not remove password");
    } finally {
      setBusy(false);
    }
  };

  const handleExportData = async () => {
    setBusy(true);
    try {
      const bundle = await profileControlService.exportBundle();
      await Share.share({
        title: "STRYT Account Data Export",
        message: JSON.stringify(bundle, null, 2),
      });
    } catch (e: any) {
      showToast(e?.message || "Could not export data");
    } finally {
      setBusy(false);
    }
  };

  const handleScheduleDeletion = () => {
    Alert.alert(
      "Schedule account deletion?",
      `Your profile is hidden right away and permanently erased after ${ACCOUNT_DELETION_GRACE_DAYS} days unless you cancel on next login.`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Schedule Deletion",
          style: "destructive",
          onPress: async () => {
            setBusy(true);
            try {
              await profileControlService.requestDeletion(
                "CUSTOMER",
                null,
                deleteReason.trim() || "Requested from mobile settings",
              );
              await refreshUser();
              showToast("Account deletion scheduled");
            } catch (e: any) {
              showToast(e?.message || "Could not schedule deletion");
            } finally {
              setBusy(false);
            }
          },
        },
      ],
    );
  };

  return (
    <AppScreen contentStyle={{ paddingBottom: spacing.xxxl }}>
      <AppHeader title={titleMap[section] || "Settings"} />
      <View style={styles.container}>
        {section === "notifications" ? (
          <Card style={{ padding: spacing.md }}>
            <ToggleRow
              label="Nearby Shops & Providers"
              hint="Alerts when new businesses open nearby"
              value={user.notifNewBusiness ?? true}
              onValueChange={(v) => patchUser({ notifNewBusiness: v })}
            />
            <ToggleRow
              label="Street & Safety Alerts"
              hint="Neighbourhood alerts (water cuts, road closures, emergencies)"
              value={user.notifNearbyAlerts ?? true}
              onValueChange={(v) => patchUser({ notifNearbyAlerts: v })}
            />
            <ToggleRow
              label="Nearby Ask Requests"
              hint="Requests posted near your area"
              value={user.notifNearbyRequests ?? true}
              onValueChange={(v) => patchUser({ notifNearbyRequests: v })}
            />
            <ToggleRow
              label="Offers & Bulk Deals"
              hint="Promotions and neighbourhood group deals"
              value={user.notifOffers ?? true}
              onValueChange={(v) => patchUser({ notifOffers: v })}
            />
            <ToggleRow
              label="Silent Push Delivery"
              hint="Deliver alerts quietly without sound"
              value={user.notifSilent ?? false}
              onValueChange={(v) => patchUser({ notifSilent: v })}
            />
            <ToggleRow
              label="Quiet Hours (10 PM – 7 AM)"
              hint="Suppress notification chimes overnight"
              value={user.notifQuietHours ?? false}
              onValueChange={(v) => patchUser({ notifQuietHours: v })}
            />
          </Card>
        ) : null}

        {section === "privacy" ? (
          <Card style={{ padding: spacing.md }}>
            <ToggleRow
              label="Show Real Name Publicly"
              hint="Otherwise strangers see your @handle"
              value={user.showNamePublicly ?? false}
              onValueChange={(v) => patchUser({ showNamePublicly: v })}
            />
            <ToggleRow
              label="Show Community Posts on Profile"
              value={user.showPostsPublicly ?? true}
              onValueChange={(v) => patchUser({ showPostsPublicly: v })}
            />
            <ToggleRow
              label="Show Street Requests on Profile"
              value={user.showAsksPublicly ?? true}
              onValueChange={(v) => patchUser({ showAsksPublicly: v })}
            />
            <ToggleRow
              label="Show Badges & Achievements"
              value={user.showBadgesPublicly ?? true}
              onValueChange={(v) => patchUser({ showBadgesPublicly: v })}
            />
            <ToggleRow
              label="Show Phone on Public Profile"
              value={user.showPhonePublicly ?? false}
              onValueChange={(v) => patchUser({ showPhonePublicly: v })}
            />
            <ToggleRow
              label="Show WhatsApp on Public Profile"
              value={user.showWhatsappPublicly ?? false}
              onValueChange={(v) => patchUser({ showWhatsappPublicly: v })}
            />
            <ToggleRow
              label="Show City on Profile"
              value={user.showCityPublicly ?? true}
              onValueChange={(v) => patchUser({ showCityPublicly: v })}
            />
            <ToggleRow
              label="Share General Location Publicly"
              value={user.locationPublic ?? false}
              onValueChange={(v) => patchUser({ locationPublic: v })}
            />
          </Card>
        ) : null}

        {section === "discovery" ? (
          <Card style={{ padding: spacing.lg }}>
            <RadiusSelector
              value={user.notificationRadiusKm || 5}
              onChange={(km) => patchUser({ notificationRadiusKm: km }, `Radius set to ${km} km`)}
            />
          </Card>
        ) : null}

        {section === "security" ? (
          <Card style={{ padding: spacing.lg, gap: spacing.md }}>
            <ChipRow
              options={[
                { value: "business" as EntityPasswordKind, label: "Business Console Lock" },
                { value: "provider" as EntityPasswordKind, label: "Provider Console Lock" },
              ]}
              value={secKind}
              onChange={(v) => {
                setSecKind(v);
                setRecoveryQ(v === "business" ? "first_shop" : "first_service");
              }}
            />
            <BadgePill
              label={isPwdSet ? "Password Lock Enabled" : "No Lock Set"}
              tone={isPwdSet ? "success" : "neutral"}
            />
            {isPwdSet ? (
              <InputField
                label="Current Console Password"
                value={currentPwd}
                onChangeText={setCurrentPwd}
                secureTextEntry
              />
            ) : null}
            <InputField
              label={isPwdSet ? "New Console Password" : "Set Console Password"}
              value={newPwd}
              onChangeText={setNewPwd}
              secureTextEntry
            />
            {!isPwdSet ? (
              <>
                <Text style={typography.h3}>Backup Recovery Question</Text>
                <ChipRow
                  options={qList.map((id) => ({ value: id, label: id.replace("_", " ") }))}
                  value={recoveryQ}
                  onChange={setRecoveryQ}
                />
                {recoveryQ === "custom" ? (
                  <InputField
                    label="Custom Question"
                    value={recoveryCustomQ}
                    onChangeText={setRecoveryCustomQ}
                  />
                ) : null}
                <InputField
                  label="Recovery Answer"
                  value={recoveryAns}
                  onChangeText={setRecoveryAns}
                  placeholder="Used if you forget your lock password"
                />
              </>
            ) : null}
            <Button title={isPwdSet ? "Update Password" : "Save Password Lock"} loading={busy} onPress={saveConsolePassword} />
            {isPwdSet ? (
              <Button title="Remove Password Lock" variant="danger" loading={busy} onPress={removeConsolePassword} />
            ) : null}

            {isPwdSet && recoverPrompt ? (
              <View style={{ marginTop: spacing.xs, gap: spacing.sm, borderTopWidth: 1, borderTopColor: colors.lineSoft, paddingTop: spacing.md }}>
                <TouchableOpacity onPress={() => setRecoverOpen((v) => !v)}>
                  <Text style={{ color: colors.brand600, fontWeight: "700", fontSize: 13 }}>
                    {recoverOpen ? "Hide password recovery" : "Forgot console password? Recover via question"}
                  </Text>
                </TouchableOpacity>
                {recoverOpen ? (
                  <>
                    <Text style={typography.h3}>{recoverPrompt}</Text>
                    <InputField
                      label="Your Backup Answer"
                      value={recoverAnsInput}
                      onChangeText={setRecoverAnsInput}
                      placeholder="Enter saved answer"
                    />
                    <InputField
                      label="New Console Password"
                      value={recoverNewPwd}
                      onChangeText={setRecoverNewPwd}
                      secureTextEntry
                    />
                    <Button title="Reset Password" loading={busy} onPress={resetViaSecurityQuestion} />
                  </>
                ) : null}
              </View>
            ) : null}
          </Card>
        ) : null}

        {section === "location" ? (
          <Card style={{ padding: spacing.lg, gap: spacing.md }}>
            <Text style={typography.h3}>Current Saved Area</Text>
            <Text style={styles.subText}>
              {[user.area, user.city].filter(Boolean).join(", ") || "Not set yet"}
            </Text>
            <Button title="Update Location" onPress={() => setLocSheetOpen(true)} />
            <Button
              title="Open Safety & Live Share"
              variant="secondary"
              onPress={() => navigation.navigate("SafetyHub")}
            />
            <StartupLocationSheet visible={locSheetOpen} onClose={() => setLocSheetOpen(false)} />
          </Card>
        ) : null}

        {section === "language" ? (
          <Card style={{ padding: spacing.md, gap: spacing.sm }}>
            {(["en", "hi", "mr"] as Lang[]).map((code) => (
              <TouchableOpacity
                key={code}
                onPress={() => {
                  setLang(code);
                  patchUser({ language: code }, `Language changed to ${LANG_LABELS[code]}`);
                }}
                style={[styles.langOption, lang === code && styles.langOptionActive]}
              >
                <Text style={typography.h3}>{LANG_LABELS[code]}</Text>
                {lang === code ? <BadgePill label="Selected" tone="brand" /> : null}
              </TouchableOpacity>
            ))}
          </Card>
        ) : null}

        {section === "muted" ? (
          <Card style={{ padding: spacing.lg, gap: spacing.sm }}>
            <Text style={typography.h3}>Muted story authors</Text>
            <Text style={styles.subText}>
              Stories from muted neighbours, shops, or providers stay hidden from your Home rail.
            </Text>
            {mutedLoading ? <LoadingView label="Loading muted stories…" /> : null}
            {!mutedLoading && (mutedKeys?.size ?? 0) === 0 ? (
              <EmptyState title="No muted stories" message="Anyone you mute while watching a story will appear here." />
            ) : null}
            {[...(mutedKeys ?? [])].map((entry) => {
              const [kind, id] = entry.split(":");
              const ownerType = kind === "business" || kind === "provider" ? kind : "user";
              return (
                <View key={entry} style={[styles.rowBetween, { paddingVertical: spacing.xs }]}>
                  <View style={styles.flex}>
                    <Text style={typography.h3}>{ownerType.toUpperCase()} · {id.slice(0, 8)}…</Text>
                  </View>
                  <Button
                    title="Unmute"
                    size="sm"
                    variant="secondary"
                    onPress={async () => {
                      await socialService.unmuteStoryAuthor(ownerType, id);
                      showToast("Story author unmuted");
                      await reloadMuted();
                    }}
                  />
                </View>
              );
            })}
          </Card>
        ) : null}

        {section === "data" ? (
          <View style={{ gap: spacing.md }}>
            <Card style={{ padding: spacing.lg, gap: spacing.sm }}>
              <Text style={typography.h3}>Personal Profile Visibility</Text>
              <ToggleRow
                label="Keep Customer Profile Active"
                hint="Turn off to pause discovery and chat as customer"
                value={user.customerEnabled ?? true}
                onValueChange={async (enabled) => {
                  await profileControlService.setEnabled("CUSTOMER", null, enabled);
                  await refreshUser();
                  showToast(enabled ? "Profile enabled" : "Profile paused");
                }}
              />
            </Card>

            <Card style={{ padding: spacing.lg, gap: spacing.sm }}>
              <Text style={typography.h3}>Export Your Data</Text>
              <Text style={styles.subText}>
                Download a JSON copy of your profile, posts, bookings, and requests.
              </Text>
              <Button title="Export Data Bundle" variant="secondary" loading={busy} onPress={handleExportData} />
            </Card>

            <Card style={{ padding: spacing.lg, gap: spacing.sm, borderColor: "#fecaca" }}>
              <Text style={[typography.h3, { color: colors.red500 }]}>Delete Account</Text>
              <Text style={styles.subText}>
                Hides your account immediately and purges all data permanently after {ACCOUNT_DELETION_GRACE_DAYS} days.
              </Text>
              <InputField
                label="Optional Reason"
                value={deleteReason}
                onChangeText={setDeleteReason}
                placeholder="Tell us why you're leaving"
              />
              <Button
                title="Schedule Account Deletion"
                variant="danger"
                loading={busy}
                onPress={handleScheduleDeletion}
              />
            </Card>
          </View>
        ) : null}
      </View>
    </AppScreen>
  );
}

/* ──────────────────────────────────────────────────────────────────────────
 * 5. BusinessAccessScreen
 * ────────────────────────────────────────────────────────────────────────── */

export function BusinessAccessScreen({ navigation }: { navigation: any }) {
  const { attemptSwitchContext, showToast } = useApp();
  const { data: sessions, loading, error, reload } = useApi<AccessSession[]>(
    () => businessAccessService.mySessions(),
    [],
  );

  const handleDecision = async (sessionId: string, approve: boolean) => {
    try {
      await businessAccessService.decide(sessionId, approve);
      showToast(approve ? "Access approved — team workspace ready" : "Invite declined");
      await reload();
    } catch (e: any) {
      showToast(e?.message || "Action failed");
    }
  };

  return (
    <AppScreen refreshing={loading} onRefresh={reload} contentStyle={{ paddingBottom: spacing.xxxl }}>
      <AppHeader title="Business Team Access" />
      <View style={styles.container}>
        <Card style={{ padding: spacing.md, marginBottom: spacing.lg }}>
          <Text style={typography.h3}>Staff Terminal Login</Text>
          <Text style={[styles.subText, { marginBottom: spacing.sm }]}>
            Have a shop login ID & password from a store owner? Sign in directly here.
          </Text>
          <Button title="Open Terminal Login" variant="secondary" onPress={() => navigation.navigate("BusinessLogin")} />
        </Card>

        {loading && !sessions ? <LoadingView label="Loading team access…" /> : null}
        {error ? <ErrorView message={error} onRetry={reload} /> : null}

        {!loading && !error && (sessions ?? []).length === 0 ? (
          <EmptyState
            icon={<Users size={30} color={colors.ink400} />}
            title="No delegated shop access"
            message="When a business owner grants you staff access to help manage bookings or queues, it appears here."
          />
        ) : null}

        {(sessions ?? []).map((s) => (
          <Card key={s.id} style={{ padding: spacing.md, marginBottom: spacing.sm }}>
            <View style={styles.rowBetween}>
              <View style={styles.flex}>
                <Text style={typography.h3}>{s.businessName || "Shop Access"}</Text>
                <Text style={styles.subText}>
                  Permissions: {s.scopes.join(", ") || "All"}
                </Text>
              </View>
              <BadgePill
                label={s.status}
                tone={s.status === "ACTIVE" ? "success" : s.status === "PENDING" ? "warning" : "neutral"}
              />
            </View>

            {s.status === "PENDING" ? (
              <View style={[styles.rowStart, { marginTop: spacing.md }]}>
                <Button title="Approve" size="sm" onPress={() => handleDecision(s.id, true)} style={styles.flex} />
                <Button title="Decline" size="sm" variant="secondary" onPress={() => handleDecision(s.id, false)} style={styles.flex} />
              </View>
            ) : null}

            {s.status === "ACTIVE" ? (
              <Button
                title="Open Shop Console"
                size="sm"
                variant="secondary"
                style={{ marginTop: spacing.md }}
                onPress={() => {
                  const immediate = attemptSwitchContext(
                    { type: "business", id: s.businessId, name: s.businessName || "Shop" },
                    "BusinessHome",
                  );
                  if (immediate) navigation.navigate("BusinessHome", { businessId: s.businessId });
                }}
              />
            ) : null}
          </Card>
        ))}
      </View>
    </AppScreen>
  );
}

/* ──────────────────────────────────────────────────────────────────────────
 * 6. SupportScreen
 * ────────────────────────────────────────────────────────────────────────── */

export function SupportScreen() {
  const { user, activeContext, showToast } = useApp();
  const [mode, setMode] = useState<"ticket" | "bug">("ticket");
  const [category, setCategory] = useState("Account & Login");
  const [email, setEmail] = useState(user.email || "");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const submit = async () => {
    setSubmitting(true);
    try {
      if (mode === "ticket") {
        if (!subject.trim() || !message.trim()) {
          showToast("Enter subject and details");
          return;
        }
        await supportService.submitTicket({
          category,
          email: email.trim(),
          subject: subject.trim(),
          message: message.trim(),
        });
        showToast("Support ticket submitted");
      } else {
        if (!message.trim()) {
          showToast("Describe what happened");
          return;
        }
        const reporterRole: ReporterRole =
          activeContext.type === "business"
            ? "BUSINESS"
            : activeContext.type === "provider"
              ? "PROVIDER"
              : "CUSTOMER";
        await supportService.submitBugReport({ description: message.trim(), reporterRole });
        showToast("Bug report sent — thank you");
      }
      setSubject("");
      setMessage("");
    } catch (e: any) {
      showToast(e?.message || "Failed to send report");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppScreen contentStyle={{ paddingBottom: spacing.xxxl }}>
      <AppHeader title="Help & Support" />
      <View style={styles.container}>
        <ChipRow
          options={[
            { value: "ticket", label: "Contact Support" },
            { value: "bug", label: "Report a Bug" },
          ]}
          value={mode}
          onChange={setMode}
          style={{ marginBottom: spacing.md }}
        />

        <Card style={{ padding: spacing.lg, gap: spacing.md }}>
          {mode === "ticket" ? (
            <>
              <ChipRow
                options={[
                  { value: "Account & Login", label: "Account" },
                  { value: "Orders & Payments", label: "Orders" },
                  { value: "Safety & Trust", label: "Safety" },
                  { value: "Business Console", label: "Business" },
                ]}
                value={category}
                onChange={setCategory}
              />
              <InputField label="Reply Email" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" />
              <InputField label="Subject" value={subject} onChangeText={setSubject} placeholder="Brief summary" />
            </>
          ) : null}

          <InputField
            label={mode === "ticket" ? "How can we help?" : "Describe the bug & steps to reproduce"}
            value={message}
            onChangeText={setMessage}
            multiline
            numberOfLines={4}
            style={{ minHeight: 100 }}
          />
          <Button
            title={mode === "ticket" ? "Submit Ticket" : "Send Bug Report"}
            loading={submitting}
            onPress={submit}
          />
        </Card>
      </View>
    </AppScreen>
  );
}

/* ──────────────────────────────────────────────────────────────────────────
 * 7. MyActivityScreen (Wallet, Loyalty Cards, Saved Coupons & Ledger)
 * ────────────────────────────────────────────────────────────────────────── */

export function MyActivityScreen({ navigation }: { navigation: any }) {
  const [tab, setTab] = useState<"ledger" | "loyalty" | "coupons">("ledger");

  const { data, loading, error, reload } = useApi(async () => {
    const [wallet, txns] = await Promise.all([walletService.get(), walletService.transactions()]);
    return { wallet, txns };
  }, []);

  return (
    <AppScreen refreshing={loading} onRefresh={reload} contentStyle={{ paddingBottom: spacing.xxxl }}>
      <AppHeader title="Activity & Wallet" />
      <View style={styles.container}>
        <ChipRow
          options={[
            { value: "ledger", label: `Payments (${data?.txns.length ?? 0})` },
            { value: "loyalty", label: `Loyalty (${data?.wallet.loyaltyCards.length ?? 0})` },
            { value: "coupons", label: `Coupons (${data?.wallet.coupons.length ?? 0})` },
          ]}
          value={tab}
          onChange={setTab}
          style={{ marginBottom: spacing.md }}
        />

        {loading && !data ? <LoadingView label="Loading activity…" /> : null}
        {error ? <ErrorView message={error} onRetry={reload} /> : null}

        {tab === "ledger" && data ? (
          data.txns.length === 0 ? (
            <EmptyState
              icon={<Receipt size={30} color={colors.ink400} />}
              title="No transactions yet"
              message="Completed bookings, queues, and agreements with payments show up here."
            />
          ) : (
            data.txns.map((tx) => (
              <Card key={tx.id} style={{ padding: spacing.md, marginBottom: spacing.sm }}>
                <View style={styles.rowBetween}>
                  <View style={styles.flex}>
                    <Text style={typography.h3}>{tx.withName}</Text>
                    <Text style={styles.subText}>
                      {tx.source} · {tx.mode} · {tx.date}
                    </Text>
                  </View>
                  <Text
                    style={[
                      typography.h3,
                      { color: tx.direction === "IN" ? colors.green500 : colors.ink900 },
                    ]}
                  >
                    {tx.direction === "IN" ? "+" : "-"}₹{tx.amount}
                  </Text>
                </View>
              </Card>
            ))
          )
        ) : null}

        {tab === "loyalty" && data ? (
          data.wallet.loyaltyCards.length === 0 ? (
            <EmptyState
              icon={<Medal size={30} color={colors.ink400} />}
              title="No loyalty cards yet"
              message="Visit participating local businesses to collect stamps."
            />
          ) : (
            data.wallet.loyaltyCards.map((card) => (
              <TouchableOpacity
                key={card.id}
                onPress={() => navigation.navigate("BusinessDetail", { businessId: card.businessId })}
              >
                <Card style={{ padding: spacing.md, marginBottom: spacing.sm }}>
                  <View style={styles.rowBetween}>
                    <View style={styles.flex}>
                      <Text style={typography.h3}>{card.businessName}</Text>
                      <Text style={styles.subText}>Reward: {card.reward}</Text>
                    </View>
                    <BadgePill label={`${card.stamps}/${card.target} stamps`} tone="brand" />
                  </View>
                </Card>
              </TouchableOpacity>
            ))
          )
        ) : null}

        {tab === "coupons" && data ? (
          data.wallet.coupons.length === 0 ? (
            <EmptyState
              icon={<Wallet size={30} color={colors.ink400} />}
              title="No saved coupons"
              message="Save local offers from shops to keep codes handy here."
            />
          ) : (
            data.wallet.coupons.map((cp) => (
              <Card key={cp.id} style={{ padding: spacing.md, marginBottom: spacing.sm }}>
                <View style={styles.rowBetween}>
                  <View style={styles.flex}>
                    <Text style={typography.h3}>{cp.title}</Text>
                    <Text style={styles.subText}>
                      {cp.businessName} · Valid till {cp.validUntil}
                    </Text>
                  </View>
                  {cp.code ? <BadgePill label={cp.code} tone="success" /> : null}
                </View>
              </Card>
            ))
          )
        ) : null}
      </View>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  container: { padding: spacing.lg },
  igHead: {
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.md,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
    gap: 12,
  },
  igRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 16,
  },
  igAvatarWrap: { position: "relative" },
  igStoryRing: {
    width: 84,
    height: 84,
    borderRadius: 42,
    padding: 3,
    alignItems: "center",
    justifyContent: "center",
  },
  igStoryInner: {
    width: 78,
    height: 78,
    borderRadius: 39,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  igAvatarPlus: {
    position: "absolute",
    right: 0,
    bottom: 0,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: colors.brand600,
    borderWidth: 2,
    borderColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  igStats: {
    flex: 1,
    flexDirection: "row",
    justifyContent: "space-around",
  },
  igStatNum: { fontSize: 16, fontWeight: "800", color: colors.ink900 },
  igBio: { gap: 2 },
  igActions: { flexDirection: "row", gap: 8 },
  igBtnSecondary: {
    flex: 1,
    height: 38,
    borderRadius: 11,
    backgroundColor: colors.brand50,
    borderWidth: 1,
    borderColor: colors.brand150,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  igBtnText: { fontSize: 13, fontWeight: "700", color: colors.brand700 },
  rowStart: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  rowBetween: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.sm },
  subText: { fontSize: 13, color: colors.ink500, marginTop: 2 },
  aliasText: { fontSize: 13, color: colors.brand600, fontWeight: "700" },
  profileCard: { padding: spacing.lg },
  editPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: colors.brand50,
    paddingHorizontal: spacing.sm,
    paddingVertical: 6,
    borderRadius: radii.full,
  },
  editPillText: { fontSize: 12, fontWeight: "700", color: colors.brand600 },
  statRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: spacing.lg,
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.lineSoft,
  },
  statCell: { flex: 1, alignItems: "center" },
  statDivider: { width: 1, height: 28, backgroundColor: colors.lineSoft },
  statLabel: { fontSize: 12, color: colors.ink500, marginTop: 2 },
  menuRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.lineSoft,
  },
  menuIconBox: {
    width: 36,
    height: 36,
    borderRadius: radii.md,
    backgroundColor: colors.brand50,
    alignItems: "center",
    justifyContent: "center",
  },
  langOption: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: spacing.md,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.line,
  },
  langOptionActive: { borderColor: colors.brand500, backgroundColor: colors.brand50 },
});

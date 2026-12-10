import { useCallback, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Capacitor } from "@capacitor/core";
import {
  ArrowLeftRight,
  Award,
  Bell,
  Bookmark,
  BookOpen,
  Briefcase,
  Calendar,
  ChevronRight,
  Clock,
  Download,
  FileText,
  Handshake,
  HelpCircle,
  Home,
  Image,
  Key,
  ListChecks,
  Lock,
  LogOut,
  MapPin,
  Search,
  Settings,
  Shield,
  Store,
  UserCircle,
  Users,
  X,
} from "@/components/Icons";
import { SafeImg } from "@/components/common";
import AccessibleSheet from "@/components/ui/AccessibleSheet";
import { useApp } from "@/store";
import { useI18n } from "@/lib/i18n";
import { displayName } from "@/lib/publicName";
import { APK_DOWNLOAD_URL, APK_FILENAME } from "@/lib/apkDownload";
import { useEngagementSummary } from "@/hooks/useEngagementSummary";
import { showOptIn } from "@/lib/optInSurfaces";
import {
  filterProfileMenuGroups,
  type ProfileMenuGroup,
  type ProfileMenuRow,
} from "@/lib/profileGrid";

interface MenuRowWithIcon extends ProfileMenuRow {
  iconNode?: React.ReactNode;
}

export default function ProfileMenuSheet({
  isOpen,
  onClose,
  onOpenSwitcher,
  bookmarksCount,
  listsCount,
  badgesSummary,
}: {
  isOpen: boolean;
  onClose: () => void;
  onOpenSwitcher: () => void;
  bookmarksCount: number;
  listsCount: number;
  badgesSummary?: string;
}) {
  const nav = useNavigate();
  const { t } = useI18n();
  const { user, ownedBusinessIds, ownedProviderId, manageableBusinessIds, signOut } = useApp();
  const [query, setQuery] = useState("");
  const [signingOut, setSigningOut] = useState(false);
  const { summary: engagement } = useEngagementSummary(user.id);

  const hasSellerProfile =
    ownedBusinessIds.length > 0 || Boolean(ownedProviderId) || manageableBusinessIds.length > 0;
  const isAdmin =
    (user.roles as string[]).includes("admin") ||
    (user.roles as string[]).includes("super_admin");

  const go = useCallback((path: string) => {
    onClose();
    nav(path);
  }, [nav, onClose]);

  const groups: ProfileMenuGroup<MenuRowWithIcon>[] = useMemo(() => [
    {
      id: "activity",
      title: t("prof_ig_sec_activity"),
      rows: [
        {
          id: "saved",
          iconNode: <Bookmark size={18} />,
          label: t("prof_ig_see_all_saved"),
          value: bookmarksCount > 0 ? String(bookmarksCount) : undefined,
          keywords: "saved bookmarks following shops providers",
          onClick: () => go("/bookmarks"),
        },
        {
          id: "lists",
          iconNode: <ListChecks size={18} />,
          label: t("prof_ig_create_list"),
          value: listsCount > 0 ? String(listsCount) : undefined,
          keywords: "lists collections",
          onClick: () => go("/lists"),
        },
        {
          id: "my-activity",
          iconNode: <Image size={18} />,
          label: t("prof_ig_manage_activity"),
          keywords: "stories posts archive",
          onClick: () => go("/my-activity"),
        },
        {
          id: "appointments",
          iconNode: <Calendar size={18} />,
          label: t("appointments"),
          keywords: "bookings appointments orders",
          onClick: () => go("/appointments"),
        },
        {
          id: "agreements",
          iconNode: <Handshake size={18} />,
          label: t("prof_ig_act_deals"),
          keywords: "deals agreements orders receipts",
          searchOnly: !showOptIn("agreements", engagement),
          onClick: () => go("/agreements"),
        },
        {
          id: "queues",
          iconNode: <Clock size={18} />,
          label: t("prof_ig_act_queues"),
          keywords: "queues tokens wait",
          searchOnly: !showOptIn("queues", engagement),
          onClick: () => go("/queues"),
        },
        {
          id: "my-stay",
          iconNode: <Home size={18} />,
          label: t("stay_menu_entry"),
          hint: t("stay_menu_hint"),
          keywords: "pg hostel stay rent join code resident",
          searchOnly: !showOptIn("stay", engagement),
          onClick: () => go("/my-stay"),
        },
        {
          id: "badges",
          iconNode: <Award size={18} />,
          label: t("badges"),
          value: badgesSummary,
          keywords: "achievements awards badges",
          onClick: () => go("/achievements"),
        },
      ],
    },
    {
      id: "selling",
      title: t("prof_ig_sec_selling"),
      rows: [
        ...(hasSellerProfile
          ? [
              {
                id: "manage-seller",
                iconNode: <Store size={18} color="var(--brand-600)" />,
                label: t("prof_manage_business"),
                keywords: "business provider console dashboard",
                onClick: () => go("/manage"),
              },
              {
                id: "team-access",
                iconNode: <Users size={18} />,
                label: t("prof_ig_row_team_access"),
                hint: t("prof_ig_row_team_access_hint"),
                keywords: "staff team permissions",
                onClick: () => go("/account/business-access"),
              },
            ]
          : [
              {
                id: "create-biz",
                iconNode: <Store size={18} color="var(--brand-600)" />,
                label: t("prof_start_selling"),
                hint: t("prof_start_selling_hint"),
                keywords: "create business shop onboard",
                onClick: () => go("/onboard/business"),
              },
              {
                id: "become-prov",
                iconNode: <Briefcase size={18} color="var(--green-600)" />,
                label: t("prof_ig_become_provider"),
                keywords: "provider service offer",
                onClick: () => go("/onboard/provider"),
              },
              // Staff who were given a shop login but have no access yet: their only way in.
              {
                id: "shop-login",
                iconNode: <Key size={18} />,
                label: t("bacc_have_shop_login"),
                hint: t("bacc_have_shop_login_hint"),
                keywords: "staff team shop login employee work",
                onClick: () => go("/business-login"),
              },
            ]),
      ],
    },
    {
      id: "settings",
      title: t("prof_ig_sec_settings"),
      rows: [
        {
          id: "account-center",
          iconNode: <Settings size={18} color="var(--brand-600)" />,
          label: t("prof_ig_row_account_center"),
          hint: t("prof_ig_row_account_center_hint"),
          keywords: "account settings language preferences",
          onClick: () => go("/account"),
        },
        {
          id: "privacy",
          iconNode: <Lock size={18} />,
          label: t("prof_ig_row_privacy"),
          keywords: "privacy public name hide",
          onClick: () => go("/settings/privacy"),
        },
        {
          id: "notifications",
          iconNode: <Bell size={18} />,
          label: t("prof_ig_row_notifications"),
          keywords: "notifications alerts push",
          onClick: () => go("/settings/notifications"),
        },
        {
          id: "location",
          iconNode: <MapPin size={18} />,
          label: t("prof_ig_row_location"),
          keywords: "location gps radius",
          onClick: () => go("/settings/location"),
        },
        {
          id: "safety",
          iconNode: <Shield size={18} color="var(--green-600)" />,
          label: t("prof_ig_row_safety"),
          keywords: "safety emergency contacts my people",
          onClick: () => go("/safety"),
        },
        ...(hasSellerProfile
          ? [
              {
                id: "security",
                iconNode: <Key size={18} />,
                label: t("prof_ig_row_security"),
                keywords: "password pin recovery security",
                onClick: () => go("/settings/security"),
              },
            ]
          : []),
      ],
    },
    {
      id: "support",
      title: t("prof_ig_sec_support"),
      rows: [
        {
          id: "help",
          iconNode: <HelpCircle size={18} />,
          label: t("prof_ig_row_help"),
          keywords: "help support contact bug",
          onClick: () => go("/support?tab=contact"),
        },
        {
          id: "guide",
          iconNode: <BookOpen size={18} />,
          label: t("prof_ig_row_guide"),
          keywords: "guide faq docs",
          onClick: () => go("/guide"),
        },
        {
          id: "legal",
          iconNode: <FileText size={18} />,
          label: t("prof_ig_row_legal"),
          keywords: "legal terms privacy policy guidelines",
          onClick: () => go("/legal"),
        },
        {
          id: "your-data",
          iconNode: <Download size={18} />,
          label: t("prof_ig_row_your_data"),
          hint: t("prof_ig_row_your_data_hint"),
          keywords: "data export download delete account close",
          onClick: () => go("/settings/data"),
        },
        ...(!Capacitor.isNativePlatform()
          ? [
              {
                id: "download-apk",
                iconNode: <Download size={18} color="var(--green-600)" />,
                label: t("prof_ig_row_download_apk"),
                keywords: "android apk download install",
                onClick: () => {
                  onClose();
                  const link = document.createElement("a");
                  link.href = APK_DOWNLOAD_URL;
                  link.download = APK_FILENAME;
                  document.body.appendChild(link);
                  link.click();
                  document.body.removeChild(link);
                },
              },
            ]
          : []),
        ...(isAdmin
          ? [
              {
                id: "admin",
                iconNode: <UserCircle size={18} />,
                label: t("prof_ig_row_admin"),
                keywords: "admin moderation",
                onClick: () => go("/admin"),
              },
            ]
          : []),
        {
          id: "logout",
          iconNode: <LogOut size={18} color="var(--red-600)" />,
          label: t("prof_ig_row_logout"),
          tone: "danger" as const,
          keywords: "logout sign out exit",
          onClick: async () => {
            if (signingOut) return;
            setSigningOut(true);
            try {
              if (await signOut()) {
                onClose();
                nav("/", { replace: true });
              }
            } finally {
              setSigningOut(false);
            }
          },
        },
      ],
    },
  ], [t, bookmarksCount, listsCount, badgesSummary, engagement, hasSellerProfile, isAdmin, signOut, signingOut, nav, go, onClose]);

  const filteredGroups = useMemo(() => filterProfileMenuGroups(groups, query), [groups, query]);

  return (
    <AccessibleSheet isOpen={isOpen} onClose={onClose} title={t("prof_ig_menu_title")}>
      <div className="col gap-14" style={{ paddingBottom: 10 }}>
        {/* Identity & quick switch bar */}
        <div className="pf-menu-identity">
          <SafeImg
            src={user.avatar}
            alt=""
            variant="avatar"
            style={{ width: 40, height: 40, borderRadius: "50%", objectFit: "cover", flexShrink: 0 }}
          />
          <div className="grow" style={{ minWidth: 0 }}>
            <div className="semi small ellipsis" style={{ color: "var(--ink-900)" }}>
              {user.alias ? `@${user.alias}` : displayName(user.name)}
            </div>
            <div className="tiny muted ellipsis">{displayName(user.name)}</div>
          </div>
          <button
            type="button"
            className="btn btn-sm btn-outline"
            style={{ flexShrink: 0 }}
            onClick={() => {
              onClose();
              onOpenSwitcher();
            }}
          >
            <ArrowLeftRight size={13} />
            <span>{t("prof_ig_menu_switch")}</span>
          </button>
        </div>

        {/* Search box */}
        <div className="search-field row gap-8 center-v" style={{ height: 40 }}>
          <Search size={16} color="var(--ink-400)" style={{ flexShrink: 0 }} />
          <input
            type="search"
            className="search-field-input grow"
            placeholder={t("prof_ig_menu_search")}
            aria-label={t("prof_ig_menu_search")}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          {query && (
            <button
              type="button"
              className="icon-btn"
              style={{ width: 28, height: 28 }}
              aria-label={t("prof_ig_clear_search")}
              onClick={() => setQuery("")}
            >
              <X size={14} />
            </button>
          )}
        </div>

        {filteredGroups.length === 0 ? (
          <div className="tiny muted" style={{ textAlign: "center", padding: "24px 0" }}>
            {t("prof_ig_menu_empty").replace("{q}", query)}
          </div>
        ) : (
          filteredGroups.map((group) => (
            <div key={group.id} className="col gap-6">
              <div className="profile-eyebrow" style={{ marginBottom: 2 }}>{group.title}</div>
              <div className="pf-menu-list">
                {group.rows.map((row) => (
                  <button
                    key={row.id}
                    type="button"
                    className={`pf-menu-row ${row.tone === "danger" ? "pf-menu-row--danger" : ""}`}
                    onClick={row.onClick}
                    disabled={row.id === "logout" && signingOut}
                  >
                    <span className="pf-menu-icon">{row.iconNode}</span>
                    <span className="col grow" style={{ minWidth: 0, textAlign: "left" }}>
                      <span className="semi small ellipsis">{row.label}</span>
                      {row.hint && <span className="tiny muted ellipsis">{row.hint}</span>}
                    </span>
                    {row.value && (
                      <span className="tiny muted semi" style={{ flexShrink: 0 }}>{row.value}</span>
                    )}
                    <ChevronRight size={16} color="var(--ink-300)" style={{ flexShrink: 0 }} />
                  </button>
                ))}
              </div>
            </div>
          ))
        )}
      </div>
    </AccessibleSheet>
  );
}

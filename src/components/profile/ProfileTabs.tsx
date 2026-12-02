import { Award, Bookmark, CalendarCheck, LayoutGrid } from "@/components/Icons";
import type { ProfileTabKey } from "@/lib/profileGrid";
import { useI18n } from "@/lib/i18n";
import { haptics } from "@/lib/haptics";

export interface ProfileTabItem<T extends string = string> {
  key: T;
  label: string;
  icon: React.ReactNode;
  count?: number | null;
}

export default function ProfileTabs<T extends string = ProfileTabKey>({
  activeTab,
  onChange,
  tabs: customTabs,
  isDesktop = false,
  scrollable = false,
  panelPrefix = "pf",
  ariaLabel,
}: {
  activeTab: T;
  onChange: (tab: T) => void;
  tabs?: ProfileTabItem<T>[];
  isDesktop?: boolean;
  scrollable?: boolean;
  panelPrefix?: string;
  ariaLabel?: string;
}) {
  const { t } = useI18n();

  const defaultTabs: ProfileTabItem<ProfileTabKey>[] = [
    { key: "posts", label: t("prof_ig_posts"), icon: <LayoutGrid size={17} /> },
    { key: "activity", label: t("prof_ig_activity_tab"), icon: <CalendarCheck size={17} /> },
    { key: "saved", label: t("prof_ig_saved_tab"), icon: <Bookmark size={17} /> },
    { key: "badges", label: t("prof_ig_badges_tab"), icon: <Award size={17} /> },
  ];

  const tabs = (customTabs ?? defaultTabs) as ProfileTabItem<T>[];

  function handleKeyDown(e: React.KeyboardEvent, idx: number) {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    e.preventDefault();
    const nextIdx = e.key === "ArrowRight" ? (idx + 1) % tabs.length : (idx - 1 + tabs.length) % tabs.length;
    onChange(tabs[nextIdx].key);
  }

  return (
    <div
      className={[
        "pf-tabs",
        isDesktop ? "pf-tabs--desktop" : "",
        scrollable ? "pf-tabs--scroll" : "",
      ].filter(Boolean).join(" ")}
      role="tablist"
      aria-label={ariaLabel ?? t("profile")}
    >
      {tabs.map((tab, idx) => {
        const selected = activeTab === tab.key;
        return (
          <button
            key={tab.key}
            id={`${panelPrefix}-tab-${tab.key}`}
            type="button"
            role="tab"
            aria-selected={selected}
            aria-controls={`${panelPrefix}-panel-${tab.key}`}
            tabIndex={selected ? 0 : -1}
            className={`pf-tab ${selected ? "active" : ""}`}
            onKeyDown={(e) => handleKeyDown(e, idx)}
            onClick={(e) => {
              haptics.selection();
              onChange(tab.key);
              if (scrollable) {
                e.currentTarget.scrollIntoView({ behavior: "smooth", inline: "nearest", block: "nearest" });
              }
            }}
          >
            {tab.icon}
            <span className="pf-tab-label">
              {tab.label}
              {tab.count != null && tab.count > 0 ? ` (${tab.count})` : ""}
            </span>
          </button>
        );
      })}
    </div>
  );
}

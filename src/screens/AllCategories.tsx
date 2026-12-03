import { useState, useMemo, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, Search, X } from "@/components/Icons";
import { catalogService, userService } from "@/services";
import { useQuery } from "@/hooks/useApi";
import { ErrorView } from "@/components/states";
import { EmptyState } from "@/components/common";
import type { Category } from "@/types";
import { useApp } from "@/store";
import RadiusDropdown from "@/components/RadiusDropdown";
import { useI18n } from "@/lib/i18n";
import { haptics } from "@/lib/haptics";
import { clampRadiusForViewer } from "@/lib/guestMode";
import { useRequireAuth } from "@/hooks/useRequireAuth";


function getAllIds(cat: Category): string[] {
  return [cat.id, ...(cat.children ?? []).flatMap(getAllIds)];
}

export default function AllCategories() {
  const nav = useNavigate();
  const { user, isGuest } = useApp();
  const requireAuth = useRequireAuth();
  const { t } = useI18n();
  const [q, setQ] = useState("");

  const [radius, setRadius] = useState(() => {
    const saved = localStorage.getItem("settings_radius");
    const initial = saved ? parseFloat(saved) : (user.notificationRadiusKm || 5);
    return clampRadiusForViewer(initial) ?? initial;
  });

  // Browse radius only. This used to also write notificationRadiusKm to the
  // profile, so widening the view to find a specialist silently widened which
  // alerts you receive — a settings decision made as a side effect of
  // browsing. localStorage keeps the choice for the next visit; the
  // notification radius stays where the user actually set it, in Settings.
  useEffect(() => {
    if (!isGuest) {
      localStorage.setItem("settings_radius", String(radius));
    }
  }, [radius, isGuest]);

  const effectiveRadius = clampRadiusForViewer(radius) ?? radius;

  const { data: categories, loading, error, refetch } = useQuery(() => catalogService.getCategories(), [], "categories");
  const { data: counts, loading: countsLoading, error: countsError, refetch: refetchCounts } = useQuery(() => {
    return catalogService.getCategoryCounts(user.lat || undefined, user.lng || undefined, effectiveRadius);
  }, [user.lat, user.lng, effectiveRadius], `category-counts:${(user.lat ?? 0).toFixed(2)}:${(user.lng ?? 0).toFixed(2)}:${effectiveRadius}`);

  const sorted = useMemo(() => {
    const all = categories ?? [];
    return [...all].sort((a, b) =>
      a.slug === "other" ? 1 : b.slug === "other" ? -1 : 0
    );
  }, [categories]);

  const filtered = useMemo(() => {
    if (!q.trim()) return sorted;
    const lq = q.toLowerCase();
    return sorted.filter(
      (c) =>
        c.name.toLowerCase().includes(lq) ||
        (c.children ?? []).some((ch) => ch.name.toLowerCase().includes(lq))
    );
  }, [sorted, q]);

  function countFor(cat: Category) {
    const ids = getAllIds(cat);
    const biz = ids.reduce((s, id) => s + (counts?.bizCounts[id] ?? 0), 0);
    const prov = ids.reduce((s, id) => s + (counts?.provCounts[id] ?? 0), 0);
    return { biz, prov };
  }

  return (
    <div className="screen">
      <header className="appbar">
        <button className="icon-btn" onClick={() => nav(-1)} aria-label={t("back_word")}>
          <ArrowLeft size={20} />
        </button>
        <div className="col grow" style={{ gap: 1 }}>
          <span className="bold" style={{ fontSize: 18 }}>{t("allcat_title")}</span>
          <span className="tiny muted">{t("allcat_subtitle")}</span>
        </div>
      </header>

      {/* Search */}
      <div className="page-pad row gap-8 center-v" style={{ paddingBottom: 0 }}>
        <div
          className="row gap-8 grow center-v"
          style={{ background: "var(--ink-50)", border: "1.5px solid var(--ink-200)", borderRadius: 12, padding: "0 12px", minWidth: 0 }}
        >
          <Search size={16} color="var(--ink-400)" style={{ flexShrink: 0 }} />
          <input
            className="input"
            style={{ border: "none", background: "transparent", padding: "11px 0" }}
            placeholder={t("allcat_search")}
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          {q && (
            <button
              type="button"
              onClick={() => setQ("")}
              aria-label={t("search_clear_aria")}
              style={{ color: "var(--ink-400)", padding: 2, background: "none", border: 0, cursor: "pointer", display: "inline-flex", alignItems: "center", justifyContent: "center" }}
            >
              <X size={16} />
            </button>
          )}
        </div>
        <RadiusDropdown
          value={effectiveRadius}
          onChange={setRadius}
          accentColor="var(--brand-600)"
          label={t("allcat_radius")}
          isGuest={isGuest}
          onSignIn={requireAuth(() => undefined, "Sign in to search further away")}
        />
      </div>

      {countsError && (
        <div className="page-pad row between center-v" style={{ paddingBottom: 0, paddingTop: 6 }}>
          <span className="tiny" style={{ color: "var(--red-600)" }}>
            Category counts unavailable
          </span>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            style={{ minHeight: 32, padding: "2px 8px", fontSize: 11 }}
            onClick={() => refetchCounts()}
          >
            {t("retry")}
          </button>
        </div>
      )}

      <div className="screen-scroll">
        {loading ? (
          <div
            className="page-pad"
            style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: "var(--space-sm)", paddingTop: 16 }}
          >
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} style={{ height: 120, borderRadius: 18, background: "var(--ink-100)" }} className="skel" />
            ))}
          </div>
        ) : error ? (
          <ErrorView error={error} onRetry={refetch} />
        ) : filtered.length === 0 ? (
          <EmptyState emoji="🔍" title={t("allcat_no_results")} text={t("allcat_try_different")} />
        ) : (
          <div
            className="page-pad"
            style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: "var(--space-sm)", paddingTop: 16, paddingBottom: 32 }}
          >
            {filtered.map((c) => {
              const { biz, prov } = countFor(c);
              const total = biz + prov;
              const isOther = c.slug === "other";
              const subNames = (c.children ?? []).slice(0, 3).map((ch) => ch.name.split(" ")[0]);

              return (
                <button
                  key={c.id}
                  className="card-interactive"
                  onClick={() => { haptics.selection(); nav(`/category/${c.id}`); }}
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "flex-start",
                    gap: 10,
                    padding: 14,
                    borderRadius: 18,
                    background: `${c.color}12`,
                    border: `1.5px solid ${c.color}30`,
                    textAlign: "left",
                    cursor: "pointer",
                  }}
                >
                  {/* Icon */}
                  <span
                    style={{
                      width: 52, height: 52, borderRadius: "var(--radius)",
                      background: `${c.color}22`,
                      display: "flex", alignItems: "center", justifyContent: "center",
                      fontSize: 28, flexShrink: 0,
                    }}
                  >
                    {c.icon}
                  </span>

                  <div style={{ width: "100%" }}>
                    <div style={{ fontWeight: 700, fontSize: 14, color: "var(--ink-900)", lineHeight: 1.2 }}>
                      {c.name}
                    </div>

                    {/* Count row */}
                    {countsLoading ? (
                      <div className="skel" style={{ height: 16, width: 60, borderRadius: 20, marginTop: 6 }} />
                    ) : countsError ? (
                      <div style={{ fontSize: 11, color: "var(--ink-500)", marginTop: 5, fontStyle: "italic" }}>
                        Count unavailable
                      </div>
                    ) : total > 0 ? (
                      <div style={{ display: "flex", flexWrap: "wrap", gap: 5, marginTop: 6 }}>
                        {biz > 0 && (
                          <span style={{
                            fontSize: 10, fontWeight: 700, padding: "2px 7px",
                            borderRadius: 20, background: `${c.color}22`, color: c.color,
                          }}>
                            🏪 {biz}
                          </span>
                        )}
                        {prov > 0 && (
                          <span style={{
                            fontSize: 10, fontWeight: 700, padding: "2px 7px",
                            borderRadius: 20, background: `${c.color}22`, color: c.color,
                          }}>
                            👤 {prov}
                          </span>
                        )}
                      </div>
                    ) : (
                      <div style={{ fontSize: 12, color: "var(--ink-600)", marginTop: 5, lineHeight: 1.4 }}>
                        {isOther
                          ? t("allcat_other_desc")
                          : subNames.length > 0
                            ? subNames.join(" · ")
                            : t("allcat_be_first")}
                      </div>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

import { hasSellerFeature, type SellerFeature } from "@/lib/sellerFeatures";
import { useRef, useState } from "react";
import { useParams } from "react-router-dom";
import { AppBar, VegDot, EmptyState, SafeImg } from "@/components/common";
import { inr } from "@/lib/format";
import { Plus, Pencil, Trash2, Camera, Star, Tag } from "@/components/Icons";
import { businessService, providerService, uploadService, bustBusinessGetCache, bustProviderGetCache } from "@/services";
import { serviceFor, type Kind } from "./catalogKind";

// Re-exported so the catalog screens keep one import for the kind they run as.
export type { Kind };
import { useQuery, useQueryWithRealtime, invalidateQueryCache } from "@/hooks/useApi";
import { pgService } from "@/services/marketplace/pgService";
import { ListSkeleton, ErrorView } from "@/components/states";
import { useApp } from "@/store";
import type { CatalogItem } from "@/types";
import {
  resolvePackage,
  resolveTradeCopy,
  BUSINESS_PACKAGES,
  type BusinessPackage,
  type BusinessPackageKey,
  type PackageMismatchInfo,
} from "@/lib/businessPackages";
import { PackageMismatchBanner } from "@/components/business/PackageMismatchBanner";
import { PackageSwitchConfirmSheet } from "@/components/business/PackageSwitchConfirmSheet";
import ManageNav from "@/screens/business/manage/ManageNav";
import ProviderManageNav from "@/screens/provider/manage/ProviderManageNav";
import { useI18n } from "@/lib/i18n";
import { errorMessage } from "@/lib/errorMessage";
import { AccessibleSheet } from "@/components/ui/AccessibleSheet";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { SelectableChip } from "@/components/ui/SelectableChip";


export function CatalogManager({ kind }: { kind: Kind }) {
  const { id = "" } = useParams();
  const { showToast } = useApp();
  const { t, tf } = useI18n();
  const service = serviceFor(kind);
  // Realtime on the catalog rows: two people (or two devices) editing the same shop used to see each other's
  // changes only after a manual refresh (CAT-7).
  const { data: entity, loading, refetch } = useQueryWithRealtime<{
    id?: string;
    enabledFeatures?: SellerFeature[] | null;
    featuresConfigured?: boolean;
    catalog: CatalogItem[];
    defaultSlotCapacity?: number;
    categoryId?: string;
    categorySlug?: string | null;
    categoryName?: string;
    subCategory?: string;
    packageKey?: string | null;
    packageMismatchDismissedCategory?: string | null;
  } | undefined>(
    () => (kind === "business" ? businessService.get(id) : providerService.get(id)),
    kind === "business" ? "catalog_items" : "catalog_items",
    [id],
    kind === "business" ? `business_id=eq.${id}` : `provider_id=eq.${id}`,
    kind === "business" ? `business:${id}` : `provider:${id}`,
  );

  const isStay = kind === "business" && entity ? resolvePackage(entity) === "stay" : false;
  const { data: pgResidents = [] } = useQuery(
    () => (isStay ? pgService.listResidents(id) : Promise.resolve([])),
    [id, isStay],
  );

  const [editing, setEditing] = useState<CatalogItem | null>(null);
  const [creating, setCreating] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<CatalogItem | null>(null);
  const [pendingMismatch, setPendingMismatch] = useState<PackageMismatchInfo | null>(null);

  const kindTitle = kind === "provider" ? t("tc_service_title") : t("cat_loading_title");

  if (!id) {
    return (
      <div className="screen">
        <AppBar title={kindTitle} />
        <ErrorView error={{ code: "BAD_REQUEST", message: "Missing target ID parameter." } as any} />
      </div>
    );
  }

  if (loading) return <div className="screen"><AppBar title={kindTitle} /><ListSkeleton count={3} /></div>;
  if (!entity) return null;
  const catalog: CatalogItem[] = entity.catalog ?? [];
  const inventoryOn = hasSellerFeature(entity, "inventory");
  const trackCapacity = inventoryOn || isStay;
  const bizTheme = BUSINESS_PACKAGES[resolvePackage(entity)];
  const tradeCopy = resolveTradeCopy(entity);
  const occupiedByTier = new Map<string, number>();
  if (isStay) {
    for (const r of pgResidents) {
      if ((r.status === "ACTIVE" || r.status === "NOTICE") && r.catalogItemId) {
        occupiedByTier.set(r.catalogItemId, (occupiedByTier.get(r.catalogItemId) ?? 0) + 1);
      }
    }
  }
  const countSubtitle =
    catalog.length === 0
      ? t(tradeCopy.itemCountZero)
      : catalog.length === 1
      ? t(tradeCopy.itemCountOne)
      : tf(tradeCopy.itemCountMany, { count: catalog.length });

  async function remove(item: CatalogItem) {
    try {
      await service.deleteCatalogItem(id, item.id);
      showToast(t("cat_item_removed"));
      if (kind === "business") {
        bustBusinessGetCache(id);
        invalidateQueryCache(`business:${id}`);
      } else {
        bustProviderGetCache(id);
        invalidateQueryCache(`provider:${id}`);
      }
      refetch();
    } catch (e) {
      showToast(errorMessage(e, "Couldn't remove — try again"));
    }
  }

  async function toggleStock(item: CatalogItem) {
    const next = item.stockStatus === "OUT_OF_STOCK" ? "IN_STOCK" : "OUT_OF_STOCK";
    try {
      await service.updateCatalogItem(id, item.id, { stockStatus: next });
      showToast(next === "OUT_OF_STOCK" ? "Marked as unavailable" : "Marked as available");
      if (kind === "business") {
        bustBusinessGetCache(id);
        invalidateQueryCache(`business:${id}`);
      } else {
        bustProviderGetCache(id);
        invalidateQueryCache(`provider:${id}`);
      }
      refetch();
    } catch (e) {
      showToast(errorMessage(e, "Couldn't update — try again"));
    }
  }

  return (
    <div className="screen with-nav">
      <AppBar
        title={t(tradeCopy.catalogTitle)}
        subtitle={countSubtitle}
        right={catalog.length > 0 ? <button className="icon-btn" onClick={() => setCreating(true)} aria-label={t(tradeCopy.addItem)}><Plus size={20} /></button> : undefined}
      />
      <div className="screen-scroll page-pad col gap-12" style={{ paddingBottom: 30 }}>
        {kind === "business" && (
          <PackageMismatchBanner
            business={{ ...entity, id }}
            onReviewSwitch={(m) => setPendingMismatch(m)}
            onDismissed={() => refetch()}
          />
        )}
        {catalog.length === 0 && (
          <EmptyState
            emoji="🏷️"
            title={t(tradeCopy.emptyStateTitle)}
            text={t(tradeCopy.emptyStateDesc)}
            action={<button className="btn btn-primary btn-sm" onClick={() => setCreating(true)}>{t(tradeCopy.addItem)}</button>}
          />
        )}
        {catalog.map((item) => (
          <div key={item.id} className="card row gap-12" style={{ padding: 12 }}>
            {item.image
              ? <SafeImg src={item.image} alt={item.name} className="thumb" style={{ width: 64, height: 64, borderRadius: 12, objectFit: "cover", flexShrink: 0 }} />
              : <div style={{ width: 64, height: 64, borderRadius: 12, background: "var(--ink-100)", flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center" }}><Tag size={24} color="var(--ink-400)" /></div>
            }
            <div className="grow" style={{ minWidth: 0 }}>
              <div className="row gap-6">
                {item.isFood && item.isVeg != null && <VegDot veg={item.isVeg} />}
                <span className="semi small ellipsis">{item.name}</span>
                {item.bestSeller && <Star size={13} fill="var(--amber-500)" strokeWidth={0} />}
              </div>
              {item.description && <div className="tiny muted ellipsis" style={{ marginTop: 1 }}>{item.description}</div>}
              <div className="row gap-6" style={{ marginTop: 4 }}>
                <span className="bold small">{inr(item.salePrice ?? item.price)}</span>
                {item.salePrice && <span className="tiny muted" style={{ textDecoration: "line-through" }}>{inr(item.price)}</span>}
              </div>
              {trackCapacity && (item.inventoryType === "FINITE" ? (
                isStay ? (
                  (() => {
                    const total = item.quantity ?? 0;
                    const occ = occupiedByTier.get(item.id) ?? 0;
                    const free = Math.max(0, total - occ);
                    return (
                      <button
                        className="tiny semi"
                        style={{ color: free > 0 ? "var(--green-500)" : "var(--red-600)", marginTop: 4 }}
                        onClick={() => setEditing(item)}
                      >
                        ● {tf("pg_tier_beds_occupied", { occupied: occ })} · {tf("pg_tier_beds_left", { left: free })}
                      </button>
                    );
                  })()
                ) : (
                  <button
                    className="tiny semi"
                    style={{ color: (item.quantity ?? 0) > 0 ? "var(--green-500)" : "var(--red-600)", marginTop: 4 }}
                    onClick={() => setEditing(item)}
                  >
                    {(item.quantity ?? 0) > 0 ? `● ${item.quantity} in stock` : "○ Sold out — tap to restock"}
                  </button>
                )
              ) : (
                <button
                  className="tiny semi"
                  style={{ color: item.stockStatus === "OUT_OF_STOCK" ? "var(--red-600)" : "var(--green-500)", marginTop: 4 }}
                  onClick={() => toggleStock(item)}
                >
                  {item.stockStatus === "OUT_OF_STOCK" ? "○ Unavailable — tap to mark available" : "● Available"}
                </button>
              ))}
            </div>
            <div className="col gap-8">
              <button className="icon-btn" style={{ width: 34, height: 34 }} onClick={() => setEditing(item)}><Pencil size={15} /></button>
              <button className="icon-btn" style={{ width: 34, height: 34, color: "var(--red-600)" }} onClick={() => setConfirmDelete(item)} title={t("cat_delete_item")}><Trash2 size={15} /></button>
            </div>
          </div>
        ))}
      </div>

      {(creating || editing) && (
        <ItemEditor
          inventoryOn={trackCapacity}
          kind={kind}
          targetId={id}
          item={editing}
          businessDefaultCapacity={kind === "business" ? entity.defaultSlotCapacity : undefined}
          bizTheme={bizTheme}
          tradeCopy={tradeCopy}
          onClose={() => { setCreating(false); setEditing(null); }}
          onSaved={() => {
            if (kind === "business") {
              bustBusinessGetCache(id);
              invalidateQueryCache(`business:${id}`);
            } else {
              bustProviderGetCache(id);
              invalidateQueryCache(`provider:${id}`);
            }
            setCreating(false);
            setEditing(null);
            refetch();
          }}
        />
      )}

      {kind === "business" && pendingMismatch && (
        <PackageSwitchConfirmSheet
          isOpen={true}
          businessId={id}
          currentKey={pendingMismatch.current as BusinessPackageKey}
          targetKey={pendingMismatch.suggested as BusinessPackageKey}
          reason={`Aligned to category (${entity.subCategory || entity.categoryName || ""}) from catalog`}
          onClose={() => setPendingMismatch(null)}
          onSwitched={() => {
            setPendingMismatch(null);
            refetch();
          }}
        />
      )}

      <ConfirmDialog
        isOpen={!!confirmDelete}
        onClose={() => setConfirmDelete(null)}
        onConfirm={() => {
          if (confirmDelete) {
            const it = confirmDelete;
            setConfirmDelete(null);
            remove(it);
          }
        }}
        title={`Delete ${confirmDelete?.name}?`}
        description={`This item will be permanently removed from your ${bizTheme.catalogNoun.toLowerCase()} list.`}
        confirmLabel="Yes, delete item"
        cancelLabel={t("cancel")}
        destructive
      />
      {kind === "business" ? <ManageNav bizId={id} /> : <ProviderManageNav pid={id} />}
    </div>
  );
}

export function ItemEditor({
  kind, targetId, item, businessDefaultCapacity, bizTheme, tradeCopy, inventoryOn = true, onClose, onSaved,
}: {
  kind: Kind;
  targetId: string;
  item: CatalogItem | null;
  inventoryOn?: boolean;
  /** The business's fallback bookings-per-slot, shown in the placeholder so
   *  "blank" has a concrete meaning instead of a generic "business default".
   *  Undefined for providers — see the gating note below. */
  businessDefaultCapacity?: number;
  bizTheme: BusinessPackage;
  tradeCopy?: ReturnType<typeof resolveTradeCopy>;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { showToast } = useApp();
  const { t } = useI18n();
  const activeTradeCopy = tradeCopy ?? resolveTradeCopy({ packageKey: bizTheme.key });
  const service = serviceFor(kind);
  const fileRef = useRef<HTMLInputElement>(null);
  const [name, setName] = useState(item?.name ?? "");
  const [desc, setDesc] = useState(item?.description ?? "");
  const [price, setPrice] = useState(item?.price?.toString() ?? "");
  const [sale, setSale] = useState(item?.salePrice?.toString() ?? "");
  const [image, setImage] = useState(item?.image ?? "");
  const [best, setBest] = useState(item?.bestSeller ?? false);
  // New items default isFood from the package's foodToggleMode ("auto-food"
  // packages like dining/takeaway -> true, everything else -> false); an
  // existing item's own saved value always wins.
  const isStay = bizTheme.key === "stay";
  const [isFood, setIsFood] = useState(item?.isFood ?? bizTheme.foodToggleMode === "auto-food");
  const [isVeg, setIsVeg] = useState(item?.isVeg ?? true);
  const [invType, setInvType] = useState<"INFINITE" | "FINITE">(item?.inventoryType ?? (isStay ? "FINITE" : "INFINITE"));
  const [qty, setQty] = useState(item?.quantity != null ? String(item.quantity) : "");
  // Slot capacity: how many bookings this service can take at the SAME time.
  // Blank = inherit the business default. Distinct from `quantity`, which is
  // stock across all time rather than concurrency.
  const [slotCap, setSlotCap] = useState(item?.slotCapacity != null ? String(item.slotCapacity) : "");
  const [maxParty, setMaxParty] = useState(String(item?.maxPartySize ?? 1));
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);

  const saleTooHigh = sale.trim() !== "" && price.trim() !== "" && Number(sale) >= Number(price);
  const canSave = name.trim().length > 1 && !!price && (invType !== "FINITE" || qty !== "") && !saleTooHigh;

    async function pickImage(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const url = await uploadService.upload(file, "catalog");
      setImage(url);
    } catch {
      showToast(t("cat_upload_failed"));
    } finally {
      setUploading(false);
      if (e.target) e.target.value = "";
    }
  }

  async function save() {
    setSaving(true);
    try {
      const finiteQty = invType === "FINITE" ? Math.max(0, Number(qty) || 0) : null;
      const payload: any = {
        name,
        description: desc,
        price: Number(price),
        salePrice: sale.trim() ? Number(sale) : null,
        image: image ? image : null,
        bestSeller: best,
        isFood,
        isVeg: isFood ? isVeg : null,
        inventoryType: invType,
        quantity: finiteQty,
        // Capacity is a business-only concept — providers are solo operators
        // with no concurrency to configure, and resolve_slot_capacity ignores
        // these columns for provider targets anyway. Omitting them for a
        // provider keeps the UI honest about what it actually controls.
        ...(kind === "business" ? {
          slotCapacity: slotCap.trim() ? Math.max(1, Number(slotCap) || 1) : null,
          // Party size can never exceed the slot's own capacity, so clamp
          // rather than let the server reject a combination the owner just
          // typed. When slotCap is left blank the item inherits the
          // business's default capacity — clamp against THAT, not against
          // maxParty itself (which was a no-op that let an owner save e.g.
          // "20 spots" on an item effectively capped at 1).
          maxPartySize: Math.max(
            1,
            Math.min(Number(maxParty) || 1, Math.max(1, Number(slotCap.trim() ? slotCap : businessDefaultCapacity) || 1)),
          ),
        } : {}),
        // Finite items track availability by count: restocking above zero makes
        // it available again, dropping to zero hides it. Infinite items keep
        // whatever manual availability the row already had.
        ...(invType === "FINITE" ? { stockStatus: (finiteQty ?? 0) > 0 ? "IN_STOCK" : "OUT_OF_STOCK" } : {}),
      };
      if (item) await service.updateCatalogItem(targetId, item.id, payload);
      else await service.addCatalogItem(targetId, payload);
      showToast(item ? "Item updated" : "Item added");
      onSaved();
    } catch {
      showToast(t("cat_save_failed"));
    } finally {
      setSaving(false);
    }
  }

  return (
    <AccessibleSheet
      isOpen={true}
      onClose={onClose}
      title={item ? t(activeTradeCopy.editItemTitle) : t(activeTradeCopy.newItemTitle)}
      variant="bottom-sheet"
    >
      {/* Photo picker */}
      <div style={{ position: "relative", marginBottom: 14 }}>
        <label style={{ display: "block", width: "100%", height: 120, borderRadius: 14, border: "2px dashed var(--line)", overflow: "hidden", cursor: "pointer", background: "var(--ink-50)" }}>
          {image
            ? <SafeImg src={image} alt={name || "Item photo"} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
            : <span style={{ height: "100%", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 6, color: "var(--ink-400)" }}>
                <Camera size={26} /><span className="tiny">{uploading ? "Uploading…" : "Add photo (optional)"}</span>
              </span>
          }
          <input ref={fileRef} type="file" accept="image/*" style={{ display: "none" }} onChange={pickImage} disabled={uploading} />
        </label>
        {image && (
          <button
            type="button"
            className="btn btn-ghost btn-xs"
            aria-label="Remove photo"
            style={{ position: "absolute", top: 8, right: 8, background: "rgba(0,0,0,0.6)", color: "var(--white)", borderRadius: 6 }}
            onClick={(e) => { e.stopPropagation(); setImage(""); }}
          >
            Remove photo
          </button>
        )}
      </div>

      <div className="col gap-12">
        <div className="field">
          <label htmlFor="catalogmanager-name">{t("cat_name")}</label>
          <input id="catalogmanager-name" className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder={bizTheme.itemNamePlaceholder} />
        </div>
        <div className="field">
          <label htmlFor="catalogmanager-description">{t("cat_description")}</label>
          <input id="catalogmanager-description" className="input" value={desc} onChange={(e) => setDesc(e.target.value)} placeholder={t("cat_desc_placeholder")} />
        </div>
        <div className="row gap-10">
          <div className="field grow">
            <label htmlFor="catalogmanager-price">{t("cat_price")}</label>
            <input id="catalogmanager-price" className="input" inputMode="numeric" value={price} onChange={(e) => setPrice(e.target.value.replace(/\D/g, ""))} />
          </div>
          <div className="field grow">
            <label htmlFor="catalogmanager-sale-price">{t("cat_sale_price")}</label>
            <input id="catalogmanager-sale-price" className="input" inputMode="numeric" value={sale} onChange={(e) => setSale(e.target.value.replace(/\D/g, ""))} placeholder={t("cat_optional_placeholder")} />
          </div>
        </div>
        {saleTooHigh && <div className="tiny" style={{ color: "var(--red-600)" }}>{t("cat_sale_too_high")}</div>}

        {inventoryOn && (
        <div className="field">
          <label id="catalogmanager-availability-label">{t("cat_availability")}</label>
          <div className="row gap-8" role="radiogroup" aria-labelledby="catalogmanager-availability-label">
            <SelectableChip
              role="radio"
              selected={invType === "INFINITE"}
              onClick={() => setInvType("INFINITE")}
              style={{ flex: 1, justifyContent: "center" }}
            >
              {t("cat_always_available")}
            </SelectableChip>
            <SelectableChip
              role="radio"
              selected={invType === "FINITE"}
              onClick={() => setInvType("FINITE")}
              style={{ flex: 1, justifyContent: "center" }}
            >
              {t("cat_limited_stock")}
            </SelectableChip>
          </div>
          <p className="tiny muted" style={{ marginTop: 6, lineHeight: 1.4 }}>
            {invType === "FINITE"
              ? t(activeTradeCopy.availabilityFiniteHelp)
              : t(activeTradeCopy.availabilityInfiniteHelp)}
          </p>
        </div>
        )}

        {inventoryOn && invType === "FINITE" && (
          <div className="field">
            <label htmlFor="catalogmanager-quantity-in-stock">{isStay ? t("cat_stay_qty_label") : t("cat_quantity")}</label>
            <input
              id="catalogmanager-quantity-in-stock"
              className="input"
              inputMode="numeric"
              value={qty}
              onChange={(e) => setQty(e.target.value.replace(/\D/g, ""))}
              placeholder={isStay ? t("cat_stay_qty_ph") : t("cat_qty_placeholder")}
            />
          </div>
        )}

        {/* Concurrency — how many of THIS service can run at the same time.
            Separate from stock: 3 chairs is a capacity of 3 forever, not 3
            units that sell out. Blank inherits the business default.
            Business-only: providers are solo operators with no concurrency
            to configure, and the server ignores these fields for them. */}
        {kind === "business" && bizTheme.showSlotCapacitySection && (
          <div className="field">
            <label htmlFor="catalogmanager-slot-capacity">{bizTheme.slotCapacityLabel}</label>
            <div className="row gap-10">
              <input id="catalogmanager-slot-capacity"
                className="input grow"
                inputMode="numeric"
                value={slotCap}
                onChange={(e) => setSlotCap(e.target.value.replace(/\D/g, "").slice(0, 3))}
                placeholder={`Business default${businessDefaultCapacity ? ` (${businessDefaultCapacity})` : ""}`}
              />
              <input
                id="catalogmanager-max-party"
                className="input grow"
                inputMode="numeric"
                value={maxParty}
                aria-label={t("cat_spots_placeholder")}
                onChange={(e) => setMaxParty(e.target.value.replace(/\D/g, "").slice(0, 3))}
                placeholder={t("cat_spots_placeholder")}
              />
            </div>
            <p className="tiny muted" style={{ marginTop: 6, lineHeight: 1.4 }}>
              Left: how many customers you can serve at one time slot (e.g. 3 chairs → 3).
              {" "}
              {slotCap.trim()
                ? "This overrides your business default for this service only."
                : businessDefaultCapacity
                  ? `Blank = uses your business default of ${businessDefaultCapacity}.`
                  : "Blank = uses your business default (set in Business → Settings)."}
              {" "}Right: how many spots one customer may take in a single booking.
            </p>
          </div>
        )}

        {/* "auto-nonfood" packages skip this entirely (a consultation is
            never a food item) and "auto-food" packages skip it too
            (already defaulted to food above) — only "manual" packages
            (most categories) show the toggle. */}
        {bizTheme.foodToggleMode === "manual" && (
          <div className="field">
            <label id="catalogmanager-food-label">{t("cat_is_food")}</label>
            <div className="row gap-8" role="radiogroup" aria-labelledby="catalogmanager-food-label">
              <SelectableChip
                role="radio"
                selected={isFood}
                onClick={() => setIsFood(true)}
                style={{ flex: 1, justifyContent: "center" }}
              >
                {t("cat_food_item")}
              </SelectableChip>
              <SelectableChip
                role="radio"
                selected={!isFood}
                onClick={() => setIsFood(false)}
                style={{ flex: 1, justifyContent: "center" }}
              >
                {t("cat_not_food")}
              </SelectableChip>
            </div>
          </div>
        )}

        {isFood && (
          <div className="field">
            <label id="catalogmanager-veg-label">{t("cat_veg_nonveg")}</label>
            <div className="row gap-8" role="radiogroup" aria-labelledby="catalogmanager-veg-label">
              <SelectableChip
                role="radio"
                selected={isVeg}
                onClick={() => setIsVeg(true)}
                style={{ flex: 1, justifyContent: "center" }}
              >
                <VegDot veg /> Veg
              </SelectableChip>
              <SelectableChip
                role="radio"
                selected={!isVeg}
                onClick={() => setIsVeg(false)}
                style={{ flex: 1, justifyContent: "center" }}
              >
                <VegDot veg={false} /> Non-veg
              </SelectableChip>
            </div>
          </div>
        )}

        <SelectableChip
          role="checkbox"
          selected={best}
          onClick={() => setBest((v) => !v)}
          style={{ justifyContent: "center" }}
        >
          ⭐ Mark as featured
        </SelectableChip>
      </div>

      <button className="btn btn-primary btn-block" style={{ marginTop: 16 }} disabled={!canSave || saving || uploading} onClick={save}>
        {saving ? t("saving_ellipsis") : item ? t("save_changes") : t(activeTradeCopy.addItem)}
      </button>
    </AccessibleSheet>
  );
}

export default function BusinessCatalogManager() {
  return <CatalogManager kind="business" />;
}

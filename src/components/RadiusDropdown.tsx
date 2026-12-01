import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronDown, MapPin } from "@/components/Icons";
import RadiusSelector from "@/components/RadiusSelector";
import { haptics } from "@/lib/haptics";
import { clampRadiusForViewer, isGuestMode } from "@/lib/guestMode";

/**
 * Compact radius pill whose popover portals to `document.body` so horizontal
 * chip scrollers (`overflow-x: auto`) never clip it and left/right edge
 * triggers stay clamped inside the viewport.
 */
export default function RadiusDropdown({
  value,
  onChange,
  accentColor = "var(--brand-600)",
  label,
  align = "left",
  maxKm,
  isGuest,
  onSignIn,
}: {
  value: number;
  onChange: (v: number) => void;
  accentColor?: string;
  label: string;
  align?: "left" | "right";
  maxKm?: number;
  isGuest?: boolean;
  onSignIn?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number; width: number } | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  const effectiveGuest = isGuest ?? isGuestMode();
  const displayValue = clampRadiusForViewer(value) ?? value;

  const updatePos = useCallback(() => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const width = Math.min(296, Math.max(220, window.innerWidth - 24));
    const preferredLeft = align === "right" ? rect.right - width : rect.left;
    const left = Math.max(12, Math.min(preferredLeft, window.innerWidth - width - 12));
    const estimatedHeight = 220;
    const spaceBelow = window.innerHeight - rect.bottom - 12;
    const top =
      spaceBelow >= estimatedHeight || rect.top < estimatedHeight
        ? rect.bottom + 8
        : Math.max(12, rect.top - estimatedHeight - 8);
    setPos({ top, left, width });
  }, [align]);

  useLayoutEffect(() => {
    if (!open) {
      setPos(null);
      return;
    }
    updatePos();
  }, [open, updatePos]);

  useEffect(() => {
    if (!open) return;
    function onPointerDown(e: PointerEvent) {
      const target = e.target as Node;
      if (triggerRef.current?.contains(target) || popoverRef.current?.contains(target)) return;
      setOpen(false);
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    window.addEventListener("resize", updatePos);
    window.addEventListener("scroll", updatePos, true);
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("resize", updatePos);
      window.removeEventListener("scroll", updatePos, true);
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open, updatePos]);

  const valueLabel = displayValue >= 5000 ? "World" : displayValue === 0.5 ? "500m" : `${displayValue} km`;

  return (
    <div style={{ position: "relative", display: "inline-block" }}>
      <button
        ref={triggerRef}
        type="button"
        className={`chip ${open ? "active" : ""}`}
        style={{ gap: 6 }}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => {
          haptics.selection();
          setOpen((v) => !v);
        }}
      >
        <MapPin size={13} />
        <span>{valueLabel}</span>
        <ChevronDown
          size={13}
          style={{ transform: open ? "rotate(180deg)" : "none", transition: "transform 0.15s ease" }}
        />
      </button>
      {open && pos && createPortal(
        <div
          ref={popoverRef}
          role="dialog"
          aria-label={label}
          style={{
            position: "fixed",
            top: pos.top,
            left: pos.left,
            width: pos.width,
            zIndex: 1200,
          }}
        >
          <RadiusSelector
            value={displayValue}
            onChange={(v) => {
              onChange(v);
              setOpen(false);
            }}
            accentColor={accentColor}
            label={label}
            maxKm={maxKm}
            isGuest={effectiveGuest}
            onSignIn={onSignIn ? () => { setOpen(false); onSignIn(); } : undefined}
          />
        </div>,
        document.body
      )}
    </div>
  );
}

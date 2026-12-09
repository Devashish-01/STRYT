import { useRef, useState, type ComponentRef } from "react";
import type { TextInput } from "react-native";
import { RADIUS_OPTIONS } from "@/core/utils/constants";

export function roundToHalf(v: number): number {
  const r = Math.round(v * 2) / 2;
  return Math.max(0.5, r);
}

export function useRadiusPresets(value: number, onChange: (km: number) => void, maxKm?: number) {
  const [showCustom, setShowCustom] = useState(false);
  const [customVal, setCustomVal] = useState("");
  const customInputRef = useRef<ComponentRef<typeof TextInput>>(null);

  const presets = maxKm ? RADIUS_OPTIONS.filter((o) => o.km <= maxKm) : RADIUS_OPTIONS;
  const presetKms = new Set<number>(presets.map((o) => o.km));
  const isCustomActive = !presetKms.has(value);
  const clampKm = (km: number) => (maxKm ? Math.min(maxKm, km) : km);

  function selectPreset(km: number) {
    onChange(clampKm(km));
    setShowCustom(false);
  }

  function openCustom() {
    setCustomVal(isCustomActive ? String(value) : "");
    setShowCustom(true);
    setTimeout(() => customInputRef.current?.focus(), 60);
  }

  function applyCustom() {
    const n = parseFloat(customVal);
    if (!isNaN(n) && n > 0) onChange(clampKm(roundToHalf(n)));
    setShowCustom(false);
  }

  function cancelCustom() {
    setShowCustom(false);
  }

  const parsedCustom = parseFloat(customVal);
  const snapPreview =
    customVal && !isNaN(parsedCustom) && parsedCustom > 0 ? clampKm(roundToHalf(parsedCustom)) : null;

  return {
    presets,
    showCustom,
    customVal,
    setCustomVal,
    customInputRef,
    isCustomActive,
    isActive: (km: number) => value === km,
    selectPreset,
    openCustom,
    applyCustom,
    cancelCustom,
    snapPreview,
  };
}

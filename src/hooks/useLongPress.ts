import { useCallback, useEffect, useRef, useState } from "react";

const DRAG_THRESHOLD_PX = 10;

/**
 * 450ms hold (touch or mouse) or right-click triggers onLongPress; a normal
 * tap/click should still fire its own handler — wrap it with wrapTap() so
 * the click that follows a long-press release doesn't also fire as a tap.
 * Exposes `isPressing` for hold-progress rings and cancels cleanly on drag or unmount.
 */
export function useLongPress(onLongPress: () => void, delay = 450) {
  const pressTimer = useRef<number | undefined>(undefined);
  const wasLongPress = useRef(false);
  const startPos = useRef<{ x: number; y: number } | null>(null);
  const [isPressing, setIsPressing] = useState(false);

  const clearTimer = useCallback(() => {
    if (pressTimer.current !== undefined) {
      window.clearTimeout(pressTimer.current);
      pressTimer.current = undefined;
    }
    startPos.current = null;
    setIsPressing(false);
  }, []);

  useEffect(() => clearTimer, [clearTimer]);

  function startAt(x?: number, y?: number) {
    if (pressTimer.current !== undefined) {
      window.clearTimeout(pressTimer.current);
    }
    wasLongPress.current = false;
    startPos.current = typeof x === "number" && typeof y === "number" ? { x, y } : null;
    setIsPressing(true);
    pressTimer.current = window.setTimeout(() => {
      pressTimer.current = undefined;
      startPos.current = null;
      wasLongPress.current = true;
      setIsPressing(false);
      onLongPress();
    }, delay);
  }

  function onTouchStart(e: React.TouchEvent) {
    const touch = e.touches[0];
    startAt(touch?.clientX, touch?.clientY);
  }

  function onTouchMove(e: React.TouchEvent) {
    const touch = e.touches[0];
    if (!startPos.current || !touch) return;
    if (
      Math.hypot(touch.clientX - startPos.current.x, touch.clientY - startPos.current.y) >
      DRAG_THRESHOLD_PX
    ) {
      clearTimer();
    }
  }

  function onMouseDown(e: React.MouseEvent) {
    if (e.button !== 0) return;
    startAt(e.clientX, e.clientY);
  }

  function onMouseMove(e: React.MouseEvent) {
    if (!startPos.current) return;
    if (
      Math.hypot(e.clientX - startPos.current.x, e.clientY - startPos.current.y) >
      DRAG_THRESHOLD_PX
    ) {
      clearTimer();
    }
  }

  function wrapTap<T extends (...args: any[]) => void>(onTap: T) {
    return (...args: Parameters<T>) => {
      if (wasLongPress.current) {
        wasLongPress.current = false;
        return;
      }
      onTap(...args);
    };
  }

  function onContextMenu(e: React.MouseEvent) {
    e.preventDefault();
    clearTimer();
    onLongPress();
  }

  return {
    isPressing,
    handlers: {
      onTouchStart,
      onTouchMove,
      onTouchEnd: clearTimer,
      onTouchCancel: clearTimer,
      onMouseDown,
      onMouseMove,
      onMouseUp: clearTimer,
      onMouseLeave: clearTimer,
      onContextMenu,
    },
    wrapTap,
  };
}

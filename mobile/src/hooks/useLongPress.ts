import { useCallback, useRef, useState } from "react";

/**
 * 450ms hold helper matching `src/hooks/useLongPress.ts` for native Touchable/Pressable controls.
 */
export function useLongPress(onLongPress: () => void, delay = 450) {
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const wasLongPress = useRef(false);
  const [isPressing, setIsPressing] = useState(false);

  const clear = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setIsPressing(false);
  }, []);

  const onPressIn = useCallback(() => {
    clear();
    wasLongPress.current = false;
    setIsPressing(true);
    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      wasLongPress.current = true;
      setIsPressing(false);
      onLongPress();
    }, delay);
  }, [clear, delay, onLongPress]);

  const onPressOut = useCallback(() => {
    clear();
  }, [clear]);

  const wrapTap = useCallback(
    <T extends (...args: any[]) => void>(onTap: T) =>
      (...args: Parameters<T>) => {
        if (wasLongPress.current) {
          wasLongPress.current = false;
          return;
        }
        onTap(...args);
      },
    [],
  );

  return { isPressing, onPressIn, onPressOut, wrapTap };
}


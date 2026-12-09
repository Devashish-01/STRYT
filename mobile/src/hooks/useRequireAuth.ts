import { useCallback } from "react";
import { useNavigation } from "@react-navigation/native";
import { useApp } from "@/store";

export function useRequireAuth() {
  const { isGuest, showToast } = useApp();
  const navigation = useNavigation<any>();

  return useCallback(
    <A extends unknown[]>(fn: (...args: A) => void | Promise<void>, message?: string) =>
      (...args: A) => {
        if (!isGuest) return fn(...args);
        if (message) showToast(message);
        navigation.navigate("PhoneEntry");
      },
    [isGuest, navigation, showToast],
  );
}

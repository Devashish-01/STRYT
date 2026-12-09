import { useCallback } from "react";
import { useNavigation } from "@react-navigation/native";
import { errorMessage } from "@/core/lib/errorMessage";
import { chatService } from "@/core/services";
import type { ChatSubject } from "@/core/types";
import { useApp } from "@/store";

export function useMessageUser() {
  const navigation = useNavigation<any>();
  const { showToast } = useApp();
  return useCallback(
    async (userId: string, subject?: ChatSubject, opts?: { fromSeller?: boolean }) => {
      try {
        const conv = await chatService.getOrCreate(userId, subject, opts);
        navigation.navigate("ChatThread", { conversationId: conv.id });
      } catch (e) {
        showToast(errorMessage(e, "Couldn't open chat. Try again."));
      }
    },
    [navigation, showToast],
  );
}

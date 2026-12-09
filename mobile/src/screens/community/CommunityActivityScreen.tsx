import React, { useState } from "react";
import { StyleSheet, View } from "react-native";
import { useNavigation } from "@react-navigation/native";
import {
  AppHeader,
  AppScreen,
  ChipRow,
  EmptyState,
  ErrorView,
  LoadingView,
} from "@/components/ui/AppPrimitives";
import { CommunityPostCard } from "@/components/ui/ListingCards";
import { communityService } from "@/core/services";
import { usePullToRefresh } from "@/hooks/usePullToRefresh";
import { useQuery } from "@/hooks/useApi";
import { useApp } from "@/store";
import { spacing } from "@/theme/tokens";

type ActivityTab = "mine" | "saved";

export function CommunityActivityScreen() {
  const navigation = useNavigation<any>();
  const { user } = useApp();
  const [tab, setTab] = useState<ActivityTab>("mine");

  const { data: myPosts, loading: lMine, error: eMine, refetch: rMine } = useQuery(
    () => (user.id ? communityService.byAuthor(user.id) : Promise.resolve([])),
    [user.id],
    user.id ? `community:mine:${user.id}` : undefined,
  );

  const { data: savedPosts, loading: lSaved, error: eSaved, refetch: rSaved } = useQuery(
    () => (user.id ? communityService.savedPosts() : Promise.resolve([])),
    [user.id],
    user.id ? `community:saved:${user.id}` : undefined,
  );

  const { refreshing, onRefresh } = usePullToRefresh(async () => {
    await Promise.allSettled([rMine(), rSaved()]);
  });

  const activeList = tab === "mine" ? myPosts ?? [] : savedPosts ?? [];
  const loading = tab === "mine" ? lMine : lSaved;
  const error = tab === "mine" ? eMine : eSaved;

  return (
    <AppScreen refreshing={refreshing} onRefresh={onRefresh}>
      <AppHeader title="My Community Activity" subtitle="Posts & saved neighborhood updates" />
      <View style={styles.body}>
        <ChipRow<ActivityTab>
          selected={tab}
          onSelect={setTab}
          items={[
            { key: "mine", label: `My Posts (${myPosts?.length ?? 0})` },
            { key: "saved", label: `Saved (${savedPosts?.length ?? 0})` },
          ]}
        />

        {loading && activeList.length === 0 ? (
          <LoadingView label="Loading activity…" />
        ) : error ? (
          <ErrorView onRetry={tab === "mine" ? rMine : rSaved} />
        ) : activeList.length === 0 ? (
          <EmptyState
            title={tab === "mine" ? "You haven't posted yet" : "No saved community posts"}
            actionLabel={tab === "mine" ? "Create Post" : "Browse Community"}
            onAction={() => navigation.navigate(tab === "mine" ? "CommunityCompose" : "CommunityHub")}
          />
        ) : (
          activeList.map((post) => (
            <CommunityPostCard
              key={post.id}
              post={post}
              onPress={() => navigation.navigate("CommunityPostDetail", { postId: post.id })}
            />
          ))
        )}
      </View>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  body: { padding: spacing.md, gap: spacing.sm },
});


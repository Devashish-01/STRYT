import React, { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { useNavigation } from "@react-navigation/native";
import { errorMessage } from "@/core/lib/errorMessage";
import { businessService, communityService, providerService, socialService } from "@/core/services";
import {
  AppHeader,
  AppScreen,
  Avatar,
  BadgePill,
  Button,
  Card,
  EmptyState,
  InputField,
  LoadingView,
} from "@/components/ui/AppPrimitives";
import { BusinessCard, CommunityPostCard, ProviderCard } from "@/components/ui/ListingCards";
import { useQuery } from "@/hooks/useApi";
import { useResolvedFollows } from "@/hooks/useResolvedFollows";
import { useApp } from "@/store";
import { spacing, typography } from "@/theme/tokens";

export function BookmarksScreen() {
  const navigation = useNavigation<any>();
  const { user, bookmarks } = useApp();
  const bizIds = bookmarks.filter((b) => b.type === "BUSINESS").map((b) => b.id);
  const provIds = bookmarks.filter((b) => b.type === "PROVIDER").map((b) => b.id);

  const { data: businesses, loading: l1 } = useQuery(
    () => (bizIds.length > 0 ? businessService.byIds(bizIds) : Promise.resolve([])),
    [bizIds.join(",")],
  );
  const { data: providers, loading: l2 } = useQuery(
    () => (provIds.length > 0 ? providerService.byIds(provIds) : Promise.resolve([])),
    [provIds.join(",")],
  );
  const { data: posts, loading: l3 } = useQuery(
    () => (user.id ? communityService.savedPosts() : Promise.resolve([])),
    [user.id],
  );

  const loading = l1 || l2 || l3;

  return (
    <AppScreen>
      <AppHeader title="Saved & Bookmarks" />
      <View style={styles.body}>
        {loading ? <LoadingView /> : null}
        {(businesses ?? []).map((b) => (
          <BusinessCard
            key={b.id}
            business={b}
            onPress={() => navigation.navigate("BusinessDetail", { businessId: b.id })}
          />
        ))}
        {(providers ?? []).map((p) => (
          <ProviderCard
            key={p.id}
            provider={p}
            onPress={() => navigation.navigate("ProviderDetail", { providerId: p.id })}
          />
        ))}
        {(posts ?? []).map((post) => (
          <CommunityPostCard
            key={post.id}
            post={post}
            onPress={() => navigation.navigate("CommunityPostDetail", { postId: post.id })}
          />
        ))}
        {!loading &&
        (businesses?.length ?? 0) === 0 &&
        (providers?.length ?? 0) === 0 &&
        (posts?.length ?? 0) === 0 ? (
          <EmptyState title="Nothing saved yet" subtitle="Tap the bookmark icon on any shop, pro, or post." />
        ) : null}
      </View>
    </AppScreen>
  );
}

export function FollowersScreen() {
  const navigation = useNavigation<any>();
  const { user, follows } = useApp();
  const { followBusinesses, followProviders, followUsers, bizLoading, provLoading, usersLoading } =
    useResolvedFollows({ userId: user.id, follows });

  const { data: followers, refetch } = useQuery(
    () => (user.id ? socialService.followers(user.id) : Promise.resolve([])),
    [user.id],
  );
  const { data: incomingReqs, refetch: refetchReqs } = useQuery(
    () => (user.id ? socialService.incomingFollowRequests(user.id) : Promise.resolve([])),
    [user.id],
  );

  return (
    <AppScreen>
      <AppHeader title="Following & Followers" />
      <View style={styles.body}>
        {(incomingReqs ?? []).length > 0 ? (
          <View style={styles.section}>
            <Text style={typography.h3}>Follow requests</Text>
            {(incomingReqs ?? []).map((req) => (
              <Card key={req.id}>
                <View style={styles.rowBetween}>
                  <View style={styles.rowGap}>
                    <Avatar uri={req.avatar} name={req.name} size={36} />
                    <Text style={typography.h3}>{req.name}</Text>
                  </View>
                  <View style={styles.rowGap}>
                    <Button
                      label="Accept"
                      size="sm"
                      onPress={async () => {
                        await socialService.respondToFollowRequest(req.id, true);
                        refetchReqs();
                        refetch();
                      }}
                    />
                    <Button
                      label="Decline"
                      size="sm"
                      variant="ghost"
                      onPress={async () => {
                        await socialService.respondToFollowRequest(req.id, false);
                        refetchReqs();
                      }}
                    />
                  </View>
                </View>
              </Card>
            ))}
          </View>
        ) : null}

        {bizLoading || provLoading || usersLoading ? <LoadingView /> : null}

        <Text style={typography.h3}>Following ({followBusinesses.length + followProviders.length + followUsers.length})</Text>
        {followBusinesses.map((b) => (
          <BusinessCard
            key={b.id}
            business={b}
            onPress={() => navigation.navigate("BusinessDetail", { businessId: b.id })}
          />
        ))}
        {followProviders.map((p) => (
          <ProviderCard
            key={p.id}
            provider={p}
            onPress={() => navigation.navigate("ProviderDetail", { providerId: p.id })}
          />
        ))}
        {followUsers.map((u) => (
          <Card key={u.id} onPress={() => navigation.navigate("PublicProfile", { userId: u.id })}>
            <View style={styles.rowGap}>
              <Avatar uri={u.avatar} name={u.name} size={38} />
              <Text style={typography.h3}>{u.name}</Text>
            </View>
          </Card>
        ))}

        <Text style={typography.h3}>Followers ({followers?.length ?? 0})</Text>
        {(followers ?? []).map((f) => (
          <Card key={f.id} onPress={() => navigation.navigate("PublicProfile", { userId: f.id })}>
            <View style={styles.rowGap}>
              <Avatar uri={f.avatar} name={f.name} size={38} />
              <Text style={typography.h3}>{f.name}</Text>
            </View>
          </Card>
        ))}
      </View>
    </AppScreen>
  );
}

export function ListsScreen() {
  const { lists, createList, deleteList, showToast } = useApp();
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);

  const create = async () => {
    if (!name.trim()) return;
    setBusy(true);
    try {
      await createList(name.trim(), "📌");
      setName("");
    } catch (e) {
      showToast(errorMessage(e, "Couldn't create list"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AppScreen>
      <AppHeader title="My Lists" />
      <View style={styles.body}>
        <Card>
          <InputField label="Create a custom list" value={name} onChangeText={setName} placeholder="e.g. Weekend cafés" />
          <Button label="Create list" size="sm" onPress={create} loading={busy} />
        </Card>
        {lists.length === 0 ? (
          <EmptyState title="No lists yet" />
        ) : (
          lists.map((l) => (
            <Card key={l.id}>
              <View style={styles.rowBetween}>
                <View>
                  <Text style={typography.h3}>
                    {l.emoji} {l.name}
                  </Text>
                  <Text style={typography.small}>{l.items.length} items</Text>
                </View>
                <Button label="Delete" size="sm" variant="ghost" onPress={() => void deleteList(l.id)} />
              </View>
            </Card>
          ))
        )}
      </View>
    </AppScreen>
  );
}

export function AchievementsScreen() {
  const { user } = useApp();
  const { data, loading } = useQuery(
    () => (user.id ? socialService.achievements() : Promise.resolve([])),
    [user.id],
  );

  return (
    <AppScreen>
      <AppHeader title="Badges & Achievements" />
      <View style={styles.body}>
        {loading ? (
          <LoadingView />
        ) : (data ?? []).length === 0 ? (
          <EmptyState title="Keep helping your street to unlock badges" />
        ) : (
          (data ?? []).map((a) => (
            <Card key={a.id}>
              <View style={styles.rowBetween}>
                <View style={styles.rowGap}>
                  <Text style={styles.emoji}>{a.emoji}</Text>
                  <View>
                    <Text style={typography.h3}>{a.title}</Text>
                    <Text style={typography.small}>{a.desc}</Text>
                  </View>
                </View>
                <BadgePill label={a.unlocked ? "Earned" : "Locked"} tone={a.unlocked ? "green" : "neutral"} />
              </View>
            </Card>
          ))
        )}
      </View>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  body: { padding: spacing.md, gap: spacing.sm },
  section: { gap: spacing.xs },
  rowGap: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  rowBetween: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.sm },
  emoji: { fontSize: 28 },
});

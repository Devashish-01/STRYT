import React from "react";
import { StyleSheet, View } from "react-native";
import { useNavigation, useRoute } from "@react-navigation/native";
import { ALL_GUIDE_DOCS } from "@/core/generated/guideDocs";
import { AppHeader, AppScreen, BadgePill, Button, Card } from "@/components/ui/AppPrimitives";
import { MarkdownView } from "@/components/ui/MarkdownView";
import { spacing } from "@/theme/tokens";

export function GuideDocScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const slug: string = route.params?.slug ?? ALL_GUIDE_DOCS[0]?.slug ?? "";
  const doc = ALL_GUIDE_DOCS.find((d) => d.slug === slug) ?? ALL_GUIDE_DOCS[0];

  if (!doc) {
    return (
      <AppScreen>
        <AppHeader title="Handbook" />
      </AppScreen>
    );
  }

  return (
    <AppScreen contentStyle={{ paddingBottom: spacing.xxxl }}>
      <AppHeader
        title={doc.title}
        subtitle={`${doc.role.charAt(0).toUpperCase() + doc.role.slice(1)} Guide`}
      />
      <View style={styles.body}>
        <Card style={styles.card}>
          <View style={styles.metaRow}>
            <BadgePill
              label={`${doc.role.toUpperCase()} GUIDE`}
              tone={doc.role === "business" ? "brand" : doc.role === "provider" ? "amber" : "green"}
            />
          </View>
          <MarkdownView content={doc.content} />
        </Card>
        <Button
          label="Browse all guides"
          variant="secondary"
          onPress={() => navigation.navigate("GuideIndex", { role: doc.role })}
        />
      </View>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  body: { padding: spacing.md, gap: spacing.md },
  card: { padding: spacing.md, gap: spacing.sm },
  metaRow: { flexDirection: "row" },
});


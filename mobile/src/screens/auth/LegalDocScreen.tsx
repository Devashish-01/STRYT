import React from "react";
import { StyleSheet, View } from "react-native";
import { useNavigation, useRoute } from "@react-navigation/native";
import { ALL_LEGAL_DOCS } from "@/core/generated/legalDocs";
import { LEGAL_VERSION } from "@/core/lib/legal";
import { openExternalUrl } from "@/core/lib/nativeUtils";
import { AppHeader, AppScreen, Button, Card } from "@/components/ui/AppPrimitives";
import { MarkdownView } from "@/components/ui/MarkdownView";
import { spacing } from "@/theme/tokens";

export function LegalDocScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const slug: string = route.params?.slug ?? "terms-and-conditions";
  const doc = ALL_LEGAL_DOCS.find((d) => d.slug === slug) ?? ALL_LEGAL_DOCS[0];

  return (
    <AppScreen contentStyle={{ paddingBottom: spacing.xxxl }}>
      <AppHeader title={doc.title} subtitle={`Version ${LEGAL_VERSION} · Full text`} />
      <View style={styles.body}>
        <Card style={styles.card}>
          <MarkdownView content={doc.content} />
        </Card>
        <View style={styles.actions}>
          <Button
            label="All legal documents"
            variant="secondary"
            onPress={() => navigation.navigate("LegalIndex")}
            style={{ flex: 1 }}
          />
          <Button
            label="Open on web"
            variant="ghost"
            onPress={() => void openExternalUrl(`https://stryt.in/legal/${doc.slug}`)}
            style={{ flex: 1 }}
          />
        </View>
      </View>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  body: { padding: spacing.md, gap: spacing.md },
  card: { padding: spacing.md },
  actions: { flexDirection: "row", gap: spacing.sm },
});

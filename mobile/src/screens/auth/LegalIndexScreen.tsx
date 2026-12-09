import React from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useNavigation } from "@react-navigation/native";
import { CaretRight, FileText, Scales } from "phosphor-react-native";
import { AppHeader, AppScreen, BadgePill, Card } from "@/components/ui/AppPrimitives";
import { ALL_LEGAL_DOCS } from "@/core/generated/legalDocs";
import { LEGAL_VERSION } from "@/core/lib/legal";
import { colors, spacing, typography } from "@/theme/tokens";

export function LegalIndexScreen() {
  const navigation = useNavigation<any>();

  return (
    <AppScreen contentStyle={{ paddingBottom: spacing.xxxl }}>
      <AppHeader title="Legal & Policies" subtitle={`Version ${LEGAL_VERSION} · Offline available`} />
      <View style={styles.container}>
        <Card style={styles.heroCard}>
          <View style={styles.heroRow}>
            <Scales size={24} color={colors.brand600} weight="duotone" />
            <View style={{ flex: 1 }}>
              <Text style={typography.h2}>STRYT Legal Library</Text>
              <Text style={typography.small}>
                All {ALL_LEGAL_DOCS.length} agreements, privacy disclosures, and grievance rules are bundled inside the app.
              </Text>
            </View>
            <BadgePill label={`v${LEGAL_VERSION}`} tone="brand" />
          </View>
        </Card>

        {ALL_LEGAL_DOCS.map((doc) => (
          <TouchableOpacity
            key={doc.slug}
            activeOpacity={0.82}
            onPress={() => navigation.navigate("LegalDoc", { slug: doc.slug })}
          >
            <Card style={styles.rowCard}>
              <FileText size={18} color={colors.brand600} weight="duotone" />
              <Text style={styles.docTitle}>{doc.title}</Text>
              <CaretRight size={16} color={colors.ink400} />
            </Card>
          </TouchableOpacity>
        ))}
      </View>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  container: { padding: spacing.md, gap: spacing.sm },
  heroCard: { padding: spacing.md, backgroundColor: colors.brand50, borderColor: colors.brand150 },
  heroRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  rowCard: { flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingVertical: spacing.md },
  docTitle: { flex: 1, fontSize: 14.5, fontWeight: "700", color: colors.ink900 },
});


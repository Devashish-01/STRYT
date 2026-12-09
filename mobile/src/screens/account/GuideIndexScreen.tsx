import React, { useMemo, useState } from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useNavigation, useRoute } from "@react-navigation/native";
import { BookOpen, CaretRight, MagnifyingGlass } from "phosphor-react-native";
import { AppHeader, AppScreen, BadgePill, Card, ChipRow, InputField } from "@/components/ui/AppPrimitives";
import { ALL_GUIDE_DOCS, type GuideRole } from "@/core/generated/guideDocs";
import { colors, spacing, typography } from "@/theme/tokens";

const ROLE_OPTIONS: { value: "all" | GuideRole; label: string }[] = [
  { value: "all", label: "All guides" },
  { value: "customer", label: "Customer" },
  { value: "business", label: "Business" },
  { value: "provider", label: "Provider" },
];

export function GuideIndexScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const initialRole = (route.params?.role as "all" | GuideRole | undefined) ?? "all";
  const [role, setRole] = useState<"all" | GuideRole>(initialRole);
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return ALL_GUIDE_DOCS.filter((doc) => {
      if (role !== "all" && doc.role !== role) return false;
      if (!q) return true;
      return doc.title.toLowerCase().includes(q) || doc.content.toLowerCase().includes(q);
    });
  }, [role, query]);

  return (
    <AppScreen contentStyle={{ paddingBottom: spacing.xxxl }}>
      <AppHeader title="STRYT Handbook" subtitle="Step-by-step guides (works offline)" />
      <View style={styles.container}>
        <InputField
          value={query}
          onChangeText={setQuery}
          placeholder="Search handbook topics…"
        />
        <ChipRow options={ROLE_OPTIONS} value={role} onChange={setRole} />

        {filtered.length === 0 ? (
          <Card style={styles.emptyCard}>
            <MagnifyingGlass size={26} color={colors.ink400} />
            <Text style={typography.body}>No guide matched "{query.trim()}".</Text>
          </Card>
        ) : (
          filtered.map((doc) => (
            <TouchableOpacity
              key={doc.slug}
              activeOpacity={0.82}
              onPress={() => navigation.navigate("GuideDoc", { slug: doc.slug })}
            >
              <Card style={styles.rowCard}>
                <View style={styles.iconPill}>
                  <BookOpen size={18} color={colors.brand600} weight="duotone" />
                </View>
                <View style={{ flex: 1, gap: 3 }}>
                  <Text style={styles.docTitle}>{doc.title}</Text>
                  <BadgePill
                    label={doc.role === "business" ? "Business" : doc.role === "provider" ? "Provider" : "Customer"}
                    tone={doc.role === "business" ? "brand" : doc.role === "provider" ? "amber" : "green"}
                  />
                </View>
                <CaretRight size={16} color={colors.ink400} />
              </Card>
            </TouchableOpacity>
          ))
        )}
      </View>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  container: { padding: spacing.md, gap: spacing.sm },
  rowCard: { flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingVertical: spacing.md },
  iconPill: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.brand50,
    alignItems: "center",
    justifyContent: "center",
  },
  docTitle: { fontSize: 14.5, fontWeight: "700", color: colors.ink900 },
  emptyCard: { padding: spacing.lg, alignItems: "center", gap: spacing.xs },
});


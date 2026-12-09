import React from "react";
import { Linking, StyleSheet, Text, View } from "react-native";
import { colors, spacing } from "@/theme/tokens";

interface InlineSeg {
  text: string;
  bold?: boolean;
  italic?: boolean;
  code?: boolean;
  url?: string;
}

function parseInlineSegments(input: string): InlineSeg[] {
  const out: InlineSeg[] = [];
  const regex = /(\[([^\]]+)\]\(([^)]+)\)|\*\*([^*]+)\*\*|\*([^*]+)\*|`([^`]+)`)/g;
  let lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(input)) !== null) {
    if (m.index > lastIndex) {
      out.push({ text: input.slice(lastIndex, m.index) });
    }
    if (m[2] && m[3]) {
      out.push({ text: m[2], url: m[3] });
    } else if (m[4]) {
      out.push({ text: m[4], bold: true });
    } else if (m[5]) {
      out.push({ text: m[5], italic: true });
    } else if (m[6]) {
      out.push({ text: m[6], code: true });
    }
    lastIndex = regex.lastIndex;
  }
  if (lastIndex < input.length) {
    out.push({ text: input.slice(lastIndex) });
  }
  return out;
}

function RichLine({ text, baseStyle }: { text: string; baseStyle?: object }) {
  const segs = parseInlineSegments(text);
  return (
    <Text style={[styles.paragraph, baseStyle]}>
      {segs.map((s, idx) => {
        if (s.url) {
          return (
            <Text
              key={idx}
              style={styles.link}
              onPress={() => {
                if (/^https?:\/\//i.test(s.url!)) {
                  void Linking.openURL(s.url!);
                }
              }}
            >
              {s.text}
            </Text>
          );
        }
        if (s.code) {
          return (
            <Text key={idx} style={styles.inlineCode}>
              {s.text}
            </Text>
          );
        }
        return (
          <Text
            key={idx}
            style={[s.bold && styles.bold, s.italic && styles.italic]}
          >
            {s.text}
          </Text>
        );
      })}
    </Text>
  );
}

/** Lightweight native Markdown viewer for bundled `legal/*.md` and `guide/*.md` documents. */
export function MarkdownView({ content }: { content: string }) {
  const lines = content.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n").split("\n");
  const blocks: React.ReactNode[] = [];
  let paraBuf: string[] = [];

  const flushParagraph = (keyPrefix: string) => {
    if (paraBuf.length === 0) return;
    blocks.push(<RichLine key={keyPrefix} text={paraBuf.join(" ")} />);
    paraBuf = [];
  };

  lines.forEach((rawLine, index) => {
    const line = rawLine.trim();
    if (!line) {
      flushParagraph(`p-${index}`);
      return;
    }
    if (/^-{3,}$/.test(line)) {
      flushParagraph(`p-${index}`);
      blocks.push(<View key={`hr-${index}`} style={styles.hr} />);
      return;
    }
    if (line.startsWith("### ")) {
      flushParagraph(`p-${index}`);
      blocks.push(
        <Text key={`h3-${index}`} style={styles.h3}>
          {line.slice(4).trim()}
        </Text>,
      );
      return;
    }
    if (line.startsWith("## ")) {
      flushParagraph(`p-${index}`);
      blocks.push(
        <Text key={`h2-${index}`} style={styles.h2}>
          {line.slice(3).trim()}
        </Text>,
      );
      return;
    }
    if (line.startsWith("# ")) {
      flushParagraph(`p-${index}`);
      blocks.push(
        <Text key={`h1-${index}`} style={styles.h1}>
          {line.slice(2).trim()}
        </Text>,
      );
      return;
    }
    const bulletMatch = /^[-*]\s+(.*)$/.exec(line);
    if (bulletMatch) {
      flushParagraph(`p-${index}`);
      blocks.push(
        <View key={`li-${index}`} style={styles.listRow}>
          <Text style={styles.bullet}>•</Text>
          <View style={styles.listTextWrap}>
            <RichLine text={bulletMatch[1]} />
          </View>
        </View>,
      );
      return;
    }
    const numMatch = /^(\d+\.)\s+(.*)$/.exec(line);
    if (numMatch) {
      flushParagraph(`p-${index}`);
      blocks.push(
        <View key={`ol-${index}`} style={styles.listRow}>
          <Text style={styles.numMarker}>{numMatch[1]}</Text>
          <View style={styles.listTextWrap}>
            <RichLine text={numMatch[2]} />
          </View>
        </View>,
      );
      return;
    }
    if (line.startsWith("> ")) {
      flushParagraph(`p-${index}`);
      blocks.push(
        <View key={`bq-${index}`} style={styles.blockquote}>
          <RichLine text={line.slice(2)} />
        </View>,
      );
      return;
    }
    paraBuf.push(line);
  });

  flushParagraph("p-end");

  return <View style={styles.root}>{blocks}</View>;
}

const styles = StyleSheet.create({
  root: { gap: spacing.xs },
  h1: {
    fontSize: 20,
    fontWeight: "800",
    color: colors.ink900,
    marginTop: spacing.xs,
    marginBottom: 4,
    lineHeight: 26,
  },
  h2: {
    fontSize: 16.5,
    fontWeight: "800",
    color: colors.brand700,
    marginTop: spacing.md,
    marginBottom: 2,
    lineHeight: 22,
  },
  h3: {
    fontSize: 14.5,
    fontWeight: "700",
    color: colors.ink800,
    marginTop: spacing.sm,
    lineHeight: 20,
  },
  paragraph: {
    fontSize: 13.5,
    color: colors.ink700,
    lineHeight: 20,
  },
  bold: { fontWeight: "700", color: colors.ink900 },
  italic: { fontStyle: "italic", color: colors.ink600 },
  inlineCode: {
    fontFamily: "monospace",
    fontSize: 12.5,
    backgroundColor: colors.ink100,
    color: colors.brand700,
    paddingHorizontal: 4,
    borderRadius: 6,
  },
  link: { color: colors.brand600, fontWeight: "700", textDecorationLine: "underline" },
  listRow: { flexDirection: "row", alignItems: "flex-start", gap: spacing.xs, paddingLeft: 4 },
  bullet: { fontSize: 15, color: colors.brand600, fontWeight: "800", lineHeight: 20 },
  numMarker: { fontSize: 13, color: colors.brand600, fontWeight: "700", lineHeight: 20, minWidth: 20 },
  listTextWrap: { flex: 1 },
  blockquote: {
    borderLeftWidth: 3,
    borderLeftColor: colors.brand400,
    backgroundColor: colors.brand50,
    padding: spacing.sm,
    borderRadius: 6,
  },
  hr: { height: 1, backgroundColor: colors.line, marginVertical: spacing.sm },
});

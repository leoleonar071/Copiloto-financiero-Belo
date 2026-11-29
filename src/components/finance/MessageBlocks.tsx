import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { AppText } from "../ui/AppText";
import { useThemeTokens } from "@/src/theme/ThemeProvider";
import { radii, spacing } from "@/src/theme/tokens";
import type { ContentBlock, QuickReply } from "@/src/demo/types";

/**
 * Shared conversational rendering used by the general agent and the goal chat
 * so both channels present the same bubbles, inline formatting and dynamic
 * quick replies. Never renders raw JSON or arbitrary markup.
 */

export function renderInlineMarkdown(text: string): React.ReactNode {
  const withBullets = text.replace(/^[-*]\s+/gm, "• ");
  const parts = withBullets.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, i) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return (
        <Text key={i} style={{ fontWeight: "700" }}>
          {part.slice(2, -2)}
        </Text>
      );
    }
    return part.replace(/\*\*/g, "").replace(/[`#_]/g, "");
  });
}

export function AgentBubble({ text }: { text: string }) {
  const { colors } = useThemeTokens();
  return (
    <View
      style={[
        styles.bubble,
        { backgroundColor: colors.surface, borderColor: colors.cardBorder },
      ]}
    >
      <AppText role="kvLabel" style={styles.bubbleText}>
        {renderInlineMarkdown(text)}
      </AppText>
    </View>
  );
}

export function QuickReplies({
  options,
  onSelect,
}: {
  options: QuickReply[];
  onSelect: (value: string) => void;
}) {
  const { colors } = useThemeTokens();
  return (
    <View style={styles.quickReplies}>
      {options.map((o) => (
        <Pressable
          key={o.id}
          onPress={() => onSelect(o.value)}
          style={[
            styles.chip,
            { borderColor: colors.primaryFg, backgroundColor: colors.surface },
          ]}
        >
          <AppText role="kvLabel" tone="accentInk">
            {o.label}
          </AppText>
        </Pressable>
      ))}
    </View>
  );
}

export function renderAgentBlocks(
  blocks: ContentBlock[] | undefined,
  onQuickReply: (value: string) => void
): React.ReactNode {
  if (!blocks || blocks.length === 0) return null;
  return blocks.map((block, i) => {
    if (block.type === "text") {
      return <AgentBubble key={i} text={block.content} />;
    }
    if (block.type === "quick_replies") {
      return (
        <View key={i} style={styles.blockWrap}>
          {block.question ? <AgentBubble text={block.question} /> : null}
          <QuickReplies options={block.options} onSelect={onQuickReply} />
        </View>
      );
    }
    return null;
  });
}

const styles = StyleSheet.create({
  bubble: {
    borderRadius: radii.card,
    borderWidth: 1,
    paddingHorizontal: spacing.s3,
    paddingVertical: 10,
    maxWidth: "85%",
    alignSelf: "flex-start",
  },
  bubbleText: {
    lineHeight: 21,
  },
  blockWrap: {
    width: "100%",
    gap: spacing.s2,
  },
  quickReplies: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.s2,
  },
  chip: {
    borderRadius: radii.cta,
    borderWidth: 1,
    paddingHorizontal: spacing.s3,
    paddingVertical: 8,
  },
});

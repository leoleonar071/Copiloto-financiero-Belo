import React from "react";
import { StyleSheet, View } from "react-native";
import { useThemeTokens } from "@/src/theme/ThemeProvider";
import { radii, spacing } from "@/src/theme/tokens";
import { ActionButton } from "./ActionButton";
import { AppIconName } from "./AppIcon";
import { AppText } from "./AppText";
import { IconCircle, IconCircleTone } from "./IconCircle";

export type ViewStateKind =
  | "loading"
  | "empty"
  | "error"
  | "stale"
  | "unimplemented";

interface StateViewProps {
  kind: ViewStateKind;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}

const STATE_ICON: Record<
  ViewStateKind,
  { icon: AppIconName; tone: IconCircleTone }
> = {
  loading: { icon: "clock", tone: "neutral" },
  empty: { icon: "info", tone: "neutral" },
  error: { icon: "shieldAlert", tone: "risk" },
  stale: { icon: "clock", tone: "warning" },
  unimplemented: { icon: "info", tone: "neutral" },
};

/**
 * Shared state surface for loading, empty, error, stale, and milestone placeholders.
 */
export function StateView({
  kind,
  title,
  description,
  actionLabel,
  onAction,
}: StateViewProps) {
  const { colors, elevation, mode } = useThemeTokens();
  const visual = STATE_ICON[kind];

  return (
    <View
      accessibilityLiveRegion="polite"
      style={[
        styles.card,
        {
          backgroundColor: colors.surface,
          borderColor: colors.cardBorder,
        },
        mode === "light" ? elevation.cardShadow : undefined,
      ]}
    >
      <IconCircle icon={visual.icon} tone={visual.tone} />
      <View style={styles.textBlock}>
        <AppText role="rowTitle">{title}</AppText>
        <AppText role="rowMetadata" tone="muted">
          {description}
        </AppText>
      </View>
      {actionLabel && onAction ? (
        <View style={styles.actionRow}>
          <ActionButton
            label={actionLabel}
            onPress={onAction}
            variant="compact"
          />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: radii.card,
    borderWidth: 1,
    padding: spacing.s4,
    gap: spacing.s3,
  },
  textBlock: {
    gap: spacing.s1,
  },
  actionRow: {
    alignItems: "flex-start",
    paddingTop: spacing.s1,
  },
});

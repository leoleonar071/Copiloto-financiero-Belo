import React from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { formatMoney } from "@/src/demo/format";
import type { GoalCategory } from "@/src/demo/types";
import { useThemeTokens } from "@/src/theme/ThemeProvider";
import { metrics, radii, spacing } from "@/src/theme/tokens";
import type { AppIconName } from "../ui/AppIcon";
import { AppText } from "../ui/AppText";
import { IconCircle } from "../ui/IconCircle";

interface GoalCardProps {
  title: string;
  category?: GoalCategory;
  reservedCents: number;
  targetCents: number;
  percentLabel: string;
  exactRatio: number;
  footerLeft?: string;
  footerRight?: string;
  onPress?: () => void;
  testID?: string;
}

function resolveGoalIcon(title: string, category?: GoalCategory): AppIconName {
  if (category === "travel") return "flag";
  if (category === "emergency") return "shieldCheck";
  if (category === "savings") return "goals";
  const lower = title.toLowerCase();
  if (lower.includes("viaje") || lower.includes("vuelo")) return "flag";
  if (lower.includes("emergencia") || lower.includes("reserva")) return "shieldCheck";
  if (lower.includes("auto") || lower.includes("vehículo")) return "car";
  if (lower.includes("curso") || lower.includes("estudio")) return "bookOpen";
  if (
    lower.includes("laptop") ||
    lower.includes("notebook") ||
    lower.includes("mac") ||
    lower.includes("pc")
  ) {
    return "laptop";
  }
  return category === "purchase" ? "shoppingBag" : "goals";
}

/**
 * Editorial V6 GoalCard with exact progress ratio bar and rounded percentage label.
 */
export function GoalCard({
  title,
  category,
  reservedCents,
  targetCents,
  percentLabel,
  exactRatio,
  footerLeft,
  footerRight,
  onPress,
  testID,
}: GoalCardProps) {
  const { colors, elevation, mode } = useThemeTokens();
  const clampedPercent = Math.max(0, Math.min(100, exactRatio * 100));
  const goalIcon = resolveGoalIcon(title, category);

  const cardContent = (
    <>
      <View style={styles.row}>
        <IconCircle icon={goalIcon} tone="positive" />
        <View style={styles.textCol}>
          <AppText role="rowTitle" numberOfLines={2}>
            {title}
          </AppText>
          <AppText role="rowMetadata" tone="muted" numeric numberOfLines={1}>
            {`${formatMoney(reservedCents)} / ${formatMoney(targetCents)}`}
          </AppText>
        </View>
        <AppText role="rowAmount" numeric style={styles.pct}>
          {percentLabel}
        </AppText>
      </View>

      <View
        accessibilityRole="progressbar"
        accessibilityLabel={`Progreso de ${title}`}
        accessibilityValue={{
          min: 0,
          max: 100,
          now: Math.round(clampedPercent),
        }}
        style={[styles.track, { backgroundColor: colors.track }]}
      >
        <View
          style={[
            styles.fill,
            {
              width: `${clampedPercent}%`,
              backgroundColor: colors.iconPositiveFg,
            },
          ]}
        />
      </View>

      {footerLeft || footerRight ? (
        <View style={styles.footerRow}>
          <AppText role="rowMetadata" tone="muted">
            {footerLeft ?? ""}
          </AppText>
          <AppText role="stateLabel" tone="positive">
            {footerRight ?? ""}
          </AppText>
        </View>
      ) : null}
    </>
  );

  if (onPress) {
    return (
      <Pressable
        testID={testID}
        onPress={onPress}
        accessibilityRole="button"
        style={({ pressed }) => [
          styles.card,
          {
            backgroundColor: colors.surface,
            borderColor: colors.cardBorder,
          },
          mode === "light" ? elevation.cardShadow : undefined,
          pressed ? { opacity: 0.9 } : undefined,
        ]}
      >
        {cardContent}
      </Pressable>
    );
  }

  return (
    <View
      testID={testID}
      style={[
        styles.card,
        {
          backgroundColor: colors.surface,
          borderColor: colors.cardBorder,
        },
        mode === "light" ? elevation.cardShadow : undefined,
      ]}
    >
      {cardContent}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: radii.card,
    borderWidth: 1,
    padding: spacing.s4,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: metrics.rowMinHeight,
    gap: spacing.s3,
  },
  textCol: {
    flex: 1,
    minWidth: 0,
    gap: spacing.s1,
  },
  pct: {
    flexShrink: 0,
  },
  track: {
    height: metrics.progressBarHeight,
    borderRadius: 999,
    overflow: "hidden",
    marginTop: 12,
  },
  fill: {
    height: "100%",
    borderRadius: 999,
  },
  footerRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: spacing.s3,
    gap: spacing.s2,
  },
});

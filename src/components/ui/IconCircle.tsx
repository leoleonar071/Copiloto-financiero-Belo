import React from "react";
import { StyleSheet, View } from "react-native";
import { useThemeTokens } from "@/src/theme/ThemeProvider";
import { metrics } from "@/src/theme/tokens";
import { AppIcon, AppIconName } from "./AppIcon";

export type IconCircleTone = "neutral" | "positive" | "warning" | "risk";

interface IconCircleProps {
  icon: AppIconName;
  /** Kept for semantic API compatibility; renders monochrome neutral container per Linear/Mercury editorial style */
  tone?: IconCircleTone;
  accessibilityLabel?: string;
}

/**
 * Monochrome 36x36 dp circular icon container (#222228 Dark / #F2F2F7 Light)
 * with 18x18 dp SVG (1.75 stroke) in #E4E4E7 Dark / #18181B Light.
 */
export function IconCircle({
  icon,
  tone = "neutral",
  accessibilityLabel,
}: IconCircleProps) {
  const { colors } = useThemeTokens();

  const bg =
    tone === "positive"
      ? colors.iconPositiveBg
      : tone === "warning"
        ? colors.iconWarningBg
        : tone === "risk"
          ? colors.iconRiskBg
          : colors.iconNeutralBg;

  const fg =
    tone === "positive"
      ? colors.iconPositiveFg
      : tone === "warning"
        ? colors.iconWarningFg
        : tone === "risk"
          ? colors.iconRiskFg
          : colors.iconNeutralFg;

  return (
    <View
      style={[styles.circle, { backgroundColor: bg }]}
      accessibilityLabel={accessibilityLabel}
      accessible={Boolean(accessibilityLabel)}
    >
      <AppIcon name={icon} size={metrics.iconSvgSize} color={fg} />
    </View>
  );
}

const styles = StyleSheet.create({
  circle: {
    width: metrics.iconCircleSize,
    height: metrics.iconCircleSize,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
});

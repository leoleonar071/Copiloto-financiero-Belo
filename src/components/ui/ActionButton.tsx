import React from "react";
import {
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
  ViewStyle,
} from "react-native";
import { useThemeTokens } from "@/src/theme/ThemeProvider";
import { metrics, radii } from "@/src/theme/tokens";
import { AppText } from "./AppText";

export type ActionButtonVariant =
  | "compact"
  | "confirm"
  | "secondary"
  | "ghost"
  | "link";

interface ActionButtonProps {
  label: string;
  onPress: () => void;
  variant?: ActionButtonVariant;
  disabled?: boolean;
  recommended?: boolean;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  style?: ViewStyle;
  testID?: string;
}

export function ActionButton({
  label,
  onPress,
  variant = "compact",
  disabled = false,
  recommended = false,
  accessibilityLabel,
  accessibilityHint,
  style,
  testID,
}: ActionButtonProps) {
  const { colors } = useThemeTokens();
  const { width } = useWindowDimensions();
  const isNarrow = width <= 355;

  if (variant === "link") {
    return (
      <Pressable
        testID={testID}
        onPress={disabled ? undefined : onPress}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel ?? label}
        accessibilityHint={accessibilityHint}
        accessibilityState={{ disabled }}
        hitSlop={{ top: 10, bottom: 10, left: 8, right: 8 }}
        style={({ pressed }) => [
          styles.linkWrap,
          pressed && !disabled && { opacity: 0.72 },
          style,
        ]}
      >
        <AppText role="ghostLink" tone="sectionCanvas" numberOfLines={1}>
          {label}
        </AppText>
      </Pressable>
    );
  }

  if (variant === "compact") {
    return (
      <Pressable
        testID={testID}
        onPress={disabled ? undefined : onPress}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel ?? label}
        accessibilityHint={accessibilityHint}
        accessibilityState={{ disabled }}
        hitSlop={{ top: 6, bottom: 6, left: 4, right: 4 }}
        style={({ pressed }) => [
          styles.compactPill,
          {
            paddingHorizontal: isNarrow ? 10 : 14,
            backgroundColor: disabled
              ? colors.disabledBg
              : colors.buttonSecondaryBg,
            borderColor: colors.buttonBorder,
          },
          pressed && !disabled && { opacity: 0.8 },
          style,
        ]}
      >
        <AppText
          role="compactButton"
          tone={disabled ? "muted" : "default"}
          numberOfLines={1}
        >
          {label}
        </AppText>
      </Pressable>
    );
  }

  if (variant === "ghost") {
    return (
      <Pressable
        testID={testID}
        onPress={disabled ? undefined : onPress}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel ?? label}
        accessibilityHint={accessibilityHint}
        accessibilityState={{ disabled }}
        style={({ pressed }) => [
          styles.ghostButton,
          pressed && !disabled && { opacity: 0.72 },
          style,
        ]}
      >
        <AppText
          role="ghostLink"
          tone={recommended ? "default" : "muted"}
          numberOfLines={1}
        >
          {label}
        </AppText>
      </Pressable>
    );
  }

  const isConfirm = variant === "confirm";
  const backgroundColor = disabled
    ? colors.disabledBg
    : isConfirm
      ? colors.primaryBg
      : colors.buttonSecondaryBg;
  const borderColor = disabled
    ? colors.line
    : isConfirm
      ? colors.primaryBg
      : colors.buttonBorder;

  return (
    <Pressable
      testID={testID}
      onPress={disabled ? undefined : onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled }}
      style={({ pressed }) => [
        styles.sheetButton,
        { backgroundColor, borderColor },
        pressed && !disabled && { opacity: 0.88 },
        style,
      ]}
    >
      <View style={styles.centerContent}>
        <AppText
          role="modalConfirm"
          tone={disabled ? "muted" : isConfirm ? "accentInk" : "default"}
          numberOfLines={1}
        >
          {label}
        </AppText>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  compactPill: {
    height: metrics.pillHeight,
    minHeight: metrics.pillHeight,
    borderRadius: radii.pill,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  sheetButton: {
    width: "100%",
    minHeight: metrics.ctaHeight,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: radii.cta,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  ghostButton: {
    width: "100%",
    minHeight: metrics.minTouchTarget,
    paddingHorizontal: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  linkWrap: {
    minHeight: metrics.minTouchTarget,
    justifyContent: "center",
    paddingHorizontal: 2,
  },
  centerContent: {
    alignItems: "center",
    justifyContent: "center",
  },
});

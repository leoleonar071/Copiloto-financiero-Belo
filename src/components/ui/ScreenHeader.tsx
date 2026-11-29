import React from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { useThemeTokens } from "@/src/theme/ThemeProvider";
import { metrics, radii, spacing } from "@/src/theme/tokens";
import { AppIcon } from "./AppIcon";
import { AppText } from "./AppText";

interface ScreenHeaderProps {
  title: string;
  isDemo?: boolean;
  liveHealth?: "ready" | "loading" | "error" | "stale";
  onPressLive?: () => void;
  onPressBack?: () => void;
  onPressDemo?: () => void;
  onPressNotifications?: () => void;
  onPressSettings?: () => void;
  hasUnreadNotifications?: boolean;
  extraRight?: React.ReactNode;
}

/**
 * Clean Editorial V6 Header supporting root tabs, notifications, settings, and back stack.
 */
export function ScreenHeader({
  title,
  isDemo = true,
  liveHealth = "ready",
  onPressLive,
  onPressBack,
  onPressDemo,
  onPressNotifications,
  onPressSettings,
  hasUnreadNotifications = false,
  extraRight,
}: ScreenHeaderProps) {
  const { colors } = useThemeTokens();
  const liveDotColor =
    liveHealth === "error"
      ? colors.iconRiskFg
      : liveHealth === "stale" || liveHealth === "loading"
        ? colors.iconWarningFg
        : colors.iconPositiveFg;
  const liveBadgeLabel =
    liveHealth === "error"
      ? "SIN CONEXIÓN"
      : liveHealth === "loading"
        ? "SINCRONIZANDO"
        : "BELO LIVE";

  return (
    <View style={styles.header}>
      <View style={styles.leftGroup}>
        {onPressBack ? (
          <Pressable
            onPress={onPressBack}
            accessibilityRole="button"
            accessibilityLabel="Volver"
            style={({ pressed }) => [
              styles.backButton,
              pressed && { opacity: 0.72 },
            ]}
          >
            <AppIcon name="arrowLeft" size={20} color={colors.text} />
          </Pressable>
        ) : null}

        <AppText
          role="screenTitle"
          accessibilityRole="header"
          numberOfLines={1}
          style={styles.title}
        >
          {title}
        </AppText>
      </View>

      <View style={styles.tools}>
        {isDemo ? (
          onPressDemo ? (
            <Pressable
              onPress={onPressDemo}
              accessibilityRole="button"
              accessibilityLabel="Controles de demostración y tema"
              hitSlop={{ top: 10, bottom: 10, left: 8, right: 6 }}
              style={({ pressed }) => [
                styles.demoChip,
                { borderColor: colors.line },
                pressed && { opacity: 0.72 },
              ]}
            >
              <AppText role="demoBadge" tone="muted">
                DEMO
              </AppText>
            </Pressable>
          ) : (
            <View style={[styles.demoChip, { borderColor: colors.line }]}>
              <AppText role="demoBadge" tone="muted">
                DEMO
              </AppText>
            </View>
          )
        ) : onPressLive ? (
          <Pressable
            onPress={onPressLive}
            accessibilityRole="button"
            accessibilityLabel={`Estado ${liveBadgeLabel}, tocar para sincronizar`}
            hitSlop={{ top: 10, bottom: 10, left: 8, right: 6 }}
            style={({ pressed }) => [
              styles.liveChip,
              { borderColor: colors.line },
              pressed && { opacity: 0.72 },
            ]}
          >
            <View style={[styles.liveDot, { backgroundColor: liveDotColor }]} />
            <AppText role="demoBadge" tone="muted">
              {liveBadgeLabel}
            </AppText>
          </Pressable>
        ) : (
          <View style={[styles.liveChip, { borderColor: colors.line }]}>
            <View style={[styles.liveDot, { backgroundColor: liveDotColor }]} />
            <AppText role="demoBadge" tone="muted">
              {liveBadgeLabel}
            </AppText>
          </View>
        )}

        {extraRight}

        {onPressNotifications ? (
          <Pressable
            onPress={onPressNotifications}
            accessibilityRole="button"
            accessibilityLabel={
              hasUnreadNotifications
                ? "Notificaciones, hay novedades por revisar"
                : "Notificaciones"
            }
            style={({ pressed }) => [
              styles.iconButton,
              !onPressSettings && { marginRight: -8 },
              pressed && { opacity: 0.72 },
            ]}
          >
            <AppIcon name="bell" size={20} color={colors.meta} />
            {hasUnreadNotifications ? (
              <View
                style={[styles.dot, { backgroundColor: colors.iconWarningFg }]}
              />
            ) : null}
          </Pressable>
        ) : null}

        {onPressSettings ? (
          <Pressable
            onPress={onPressSettings}
            accessibilityRole="button"
            accessibilityLabel="Ajustes y cuenta"
            style={({ pressed }) => [
              styles.iconButton,
              styles.lastIconButton,
              pressed && { opacity: 0.72 },
            ]}
          >
            <AppIcon name="settings" size={19} color={colors.meta} />
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    minHeight: metrics.minTouchTarget,
    marginBottom: spacing.s5,
    gap: spacing.s2,
  },
  leftGroup: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
    minWidth: 0,
    gap: 4,
  },
  backButton: {
    width: metrics.minTouchTarget,
    height: metrics.minTouchTarget,
    alignItems: "center",
    justifyContent: "center",
    marginLeft: -12,
  },
  title: {
    flexShrink: 1,
  },
  tools: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
  },
  demoChip: {
    borderWidth: 1,
    borderRadius: radii.demoBadge,
    paddingHorizontal: 7,
    paddingVertical: 3,
    marginRight: 2,
  },
  liveChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    borderWidth: 1,
    borderRadius: radii.demoBadge,
    paddingHorizontal: 7,
    paddingVertical: 3,
    marginRight: 2,
  },
  liveDot: {
    width: 5,
    height: 5,
    borderRadius: 999,
  },
  iconButton: {
    width: metrics.minTouchTarget,
    height: metrics.minTouchTarget,
    alignItems: "center",
    justifyContent: "center",
  },
  lastIconButton: {
    marginRight: -10,
  },
  dot: {
    position: "absolute",
    top: 10,
    right: 10,
    width: 6,
    height: 6,
    borderRadius: 999,
  },
});

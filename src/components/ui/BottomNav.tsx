import React from "react";
import { Pressable, StyleSheet, View } from "react-native";
import type { BottomTabBarProps } from "expo-router/js-tabs";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useThemeTokens } from "@/src/theme/ThemeProvider";
import { metrics } from "@/src/theme/tokens";
import { AppIcon, AppIconName } from "./AppIcon";
import { AppText } from "./AppText";

const TAB_CONFIG: Record<string, { label: string; icon: AppIconName }> = {
  index: { label: "Inicio", icon: "layoutGrid" },
  movimientos: { label: "Movimientos", icon: "movements" },
  metas: { label: "Metas", icon: "flag" },
  agente: { label: "Agente", icon: "waypoints" },
};

/**
 * Fintech Minimalist Bottom Tab Bar:
 * - Stroke-only icons (LayoutGrid, ArrowLeftRight, Flag, Waypoints)
 * - Short 10px labels so every destination is immediately clear
 * - Inactive: strokeWidth 1.6, #71717A
 * - Active: strokeWidth 2.0, #FAFAFA (Dark) / #111113 (Light)
 */
export function BottomNav({ state, emitter, navigateToTab }: BottomTabBarProps) {
  const { colors } = useThemeTokens();
  const insets = useSafeAreaInsets();

  return (
    <View
      accessibilityRole="tablist"
      style={[
        styles.bar,
        {
          backgroundColor: colors.navBg,
          borderTopColor: colors.navBorder,
          paddingBottom: Math.max(insets.bottom, 8),
        },
      ]}
    >
      <View style={styles.inner}>
        {state.routes.map((route, index) => {
          const config = TAB_CONFIG[route.name];
          if (!config) return null;

          const focused = state.index === index;
          const color = focused ? colors.navActive : colors.navInactive;

          const onPress = () => {
            const event = emitter.emit({
              type: "tabPress",
              target: route.key,
              canPreventDefault: true,
            });
            if (!focused && !event.defaultPrevented) {
              navigateToTab(route.key);
            }
          };

          return (
            <Pressable
              key={route.key}
              onPress={onPress}
              accessibilityRole="tab"
              accessibilityState={{ selected: focused }}
              accessibilityLabel={config.label}
              style={({ pressed }) => [
                styles.item,
                pressed && { opacity: 0.72 },
              ]}
            >
              <AppIcon
                name={config.icon}
                size={21}
                color={color}
                strokeWidth={focused ? 2.0 : 1.6}
                filled={false}
              />
              <AppText
                role={focused ? "bottomNavActive" : "bottomNav"}
                tone={focused ? "navActive" : "navInactive"}
                numberOfLines={1}
              >
                {config.label}
              </AppText>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    borderTopWidth: 1,
    paddingTop: 6,
    paddingHorizontal: 8,
  },
  inner: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    width: "100%",
    maxWidth: 680,
    alignSelf: "center",
  },
  item: {
    flex: 1,
    minWidth: metrics.navTouchTarget,
    minHeight: metrics.navTouchTarget,
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
  },
});

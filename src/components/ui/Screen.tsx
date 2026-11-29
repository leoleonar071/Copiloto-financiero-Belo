import React from "react";
import {
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import { StatusBar } from "expo-status-bar";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTheme } from "@/src/theme/ThemeProvider";
import { metrics, spacing } from "@/src/theme/tokens";

interface ScreenProps {
  children: React.ReactNode;
  header?: React.ReactNode;
  hasBottomNav?: boolean;
  scrollable?: boolean;
}

/**
 * Base Screen container handling safe area, responsive horizontal padding,
 * StatusBar polarity, and bottom scroll padding without double-counting insets.
 */
export function Screen({
  children,
  header,
  hasBottomNav = true,
  scrollable = true,
}: ScreenProps) {
  const { tokens, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();

  const horizontalPadding =
    width <= 340 ? 13 : width < 390 ? spacing.s4 : spacing.s5;
  const topPadding = Math.max(insets.top, spacing.s3);
  const bottomPadding = hasBottomNav
    ? Math.max(metrics.bottomScrollPadding, 80 + insets.bottom)
    : Math.max(spacing.s6, insets.bottom + spacing.s4);

  return (
    <View style={[styles.root, { backgroundColor: tokens.colors.canvas }]}>
      <StatusBar style={isDark ? "light" : "dark"} />
      <View style={styles.constrained}>
        {scrollable ? (
          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={[
              styles.scrollContent,
              {
                paddingTop: topPadding,
                paddingHorizontal: horizontalPadding,
                paddingBottom: bottomPadding,
              },
            ]}
          >
            {header}
            {children}
          </ScrollView>
        ) : (
          <View
            style={[
              styles.staticContent,
              {
                paddingTop: topPadding,
                paddingHorizontal: horizontalPadding,
                paddingBottom: bottomPadding,
              },
            ]}
          >
            {header}
            {children}
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  constrained: {
    flex: 1,
    width: "100%",
    maxWidth: 680,
    alignSelf: "center",
  },
  scrollContent: {
    flexGrow: 1,
  },
  staticContent: {
    flex: 1,
  },
});

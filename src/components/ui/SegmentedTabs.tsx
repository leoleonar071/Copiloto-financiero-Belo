import React from "react";
import {
  Platform,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import { useThemeTokens } from "@/src/theme/ThemeProvider";
import { metrics, radii } from "@/src/theme/tokens";
import { AppText } from "./AppText";

export interface SegmentOption<T extends string> {
  value: T;
  label: string;
}

interface SegmentedTabsProps<T extends string> {
  options: SegmentOption<T>[];
  value: T;
  onChange: (next: T) => void;
  accessibilityLabel?: string;
}

/**
 * Contextual segmented control:
 * - Min height 48dp, padding 3, gap 2, outer radius 14, active radius 11.
 * - Adapts font to 11dp on narrow 320px viewports to prevent truncation.
 * - Supports ArrowLeft/ArrowRight/Home/End keyboard navigation on web.
 */
export function SegmentedTabs<T extends string>({
  options,
  value,
  onChange,
  accessibilityLabel = "Secciones",
}: SegmentedTabsProps<T>) {
  const { colors, elevation, mode } = useThemeTokens();
  const { width } = useWindowDimensions();
  const isNarrow = width <= 355;

  const handleKeyDown = (index: number, e: { nativeEvent?: { key?: string } }) => {
    if (Platform.OS !== "web") return;
    const key = e.nativeEvent?.key;
    if (!key) return;

    if (key === "ArrowRight") {
      const next = options[(index + 1) % options.length];
      onChange(next.value);
    } else if (key === "ArrowLeft") {
      const prev = options[(index - 1 + options.length) % options.length];
      onChange(prev.value);
    } else if (key === "Home") {
      onChange(options[0].value);
    } else if (key === "End") {
      onChange(options[options.length - 1].value);
    }
  };

  return (
    <View
      accessibilityRole="tablist"
      accessibilityLabel={accessibilityLabel}
      style={[
        styles.container,
        {
          backgroundColor: colors.segmentBg,
          borderColor: colors.segmentBorder,
        },
      ]}
    >
      {options.map((opt, index) => {
        const selected = opt.value === value;
        return (
          <Pressable
            key={opt.value}
            onPress={() => onChange(opt.value)}
            onKeyDown={(e) => handleKeyDown(index, e)}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            accessibilityLabel={opt.label}
            style={[
              styles.cell,
              selected && {
                backgroundColor: colors.segmentActive,
              },
              selected && mode === "light" ? elevation.cardShadow : undefined,
            ]}
          >
            <AppText
              role="contextTab"
              tone={selected ? "default" : "muted"}
              numberOfLines={1}
              style={isNarrow ? { fontSize: 11 } : undefined}
            >
              {opt.label}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: "row",
    minHeight: 48,
    padding: 3,
    gap: 2,
    borderRadius: radii.segment,
    borderWidth: 1,
  },
  cell: {
    flex: 1,
    minHeight: metrics.minTouchTarget,
    borderRadius: radii.segmentActive,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 4,
  },
});

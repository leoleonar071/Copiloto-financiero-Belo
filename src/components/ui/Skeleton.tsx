import React, { useEffect, useState } from "react";
import { AccessibilityInfo, StyleSheet, View } from "react-native";
import { useThemeTokens } from "@/src/theme/ThemeProvider";
import { radii, spacing } from "@/src/theme/tokens";

function SkeletonBar({
  width,
  height,
  borderRadius = 8,
}: {
  width: number | `${number}%`;
  height: number;
  borderRadius?: number;
}) {
  const { colors } = useThemeTokens();
  return (
    <View
      style={{
        width,
        height,
        borderRadius,
        backgroundColor: colors.track,
      }}
    />
  );
}

/**
 * Geometric Skeleton preserving exact Inicio dimensions without fake numbers.
 * Respects reduced-motion accessibility setting.
 */
export function HomeSkeleton() {
  const { colors } = useThemeTokens();
  const [reduceMotion, setReduceMotion] = useState(true);

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled()
      .then(setReduceMotion)
      .catch(() => setReduceMotion(true));
  }, []);

  return (
    <View
      accessibilityLabel="Cargando información financiera"
      accessibilityState={{ busy: true }}
      style={{ opacity: reduceMotion ? 1 : 0.88 }}
    >
      {/* Hero placeholder */}
      <View style={styles.hero}>
        <SkeletonBar width={140} height={14} />
        <SkeletonBar width={120} height={38} borderRadius={10} />
      </View>

      {/* Two PriorityCards */}
      <View style={styles.priorityFeed}>
        {[0, 1].map((idx) => (
          <View
            key={idx}
            style={[
              styles.card,
              {
                backgroundColor: colors.surface,
                borderColor: colors.cardBorder,
              },
            ]}
          >
            <View style={styles.row}>
              <SkeletonBar width={36} height={36} borderRadius={999} />
              <View style={styles.textCol}>
                <SkeletonBar width="65%" height={15} />
                <SkeletonBar width="45%" height={12} />
              </View>
              <SkeletonBar width={78} height={32} borderRadius={999} />
            </View>
          </View>
        ))}
      </View>

      {/* GoalCard */}
      <View style={styles.section}>
        <SkeletonBar width={70} height={13} />
        <View
          style={[
            styles.card,
            {
              backgroundColor: colors.surface,
              borderColor: colors.cardBorder,
              marginTop: spacing.s3,
              gap: spacing.s3,
            },
          ]}
        >
          <View style={styles.row}>
            <SkeletonBar width={36} height={36} borderRadius={999} />
            <View style={styles.textCol}>
              <SkeletonBar width="55%" height={15} />
              <SkeletonBar width="45%" height={12} />
            </View>
            <SkeletonBar width={36} height={15} />
          </View>
          <SkeletonBar width="100%" height={6} borderRadius={999} />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: {
    gap: spacing.s2,
    marginBottom: spacing.s8,
  },
  priorityFeed: {
    gap: spacing.s3,
    marginBottom: spacing.s8,
  },
  section: {
    marginBottom: spacing.s8,
  },
  card: {
    borderRadius: radii.card,
    borderWidth: 1,
    padding: spacing.s4,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.s3,
    minHeight: 52,
  },
  textCol: {
    flex: 1,
    gap: spacing.s2,
  },
});

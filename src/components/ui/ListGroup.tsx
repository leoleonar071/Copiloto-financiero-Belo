import React from "react";
import { Pressable, StyleSheet, View, ViewStyle } from "react-native";
import {
  MerchantBrand,
  resolveCategoryIcon,
  resolveMerchantBrand,
} from "@/src/demo/merchants";
import { useThemeTokens } from "@/src/theme/ThemeProvider";
import { metrics, radii, spacing } from "@/src/theme/tokens";
import { AppIcon, AppIconName } from "./AppIcon";
import { AppText, SemanticTone } from "./AppText";
import { IconCircle, IconCircleTone } from "./IconCircle";
import { MerchantBadge } from "./MerchantBadge";

interface ListGroupProps {
  children: React.ReactNode;
  style?: ViewStyle;
}

/**
 * Single elevated container for grouped rows.
 * No internal dividers or nested bordered cards.
 */
export function ListGroup({ children, style }: ListGroupProps) {
  const { colors, elevation, mode } = useThemeTokens();

  return (
    <View
      style={[
        styles.group,
        {
          backgroundColor: colors.surface,
          borderColor: colors.cardBorder,
        },
        mode === "light" ? elevation.cardShadow : undefined,
        style,
      ]}
    >
      {children}
    </View>
  );
}

export interface ListRowProps {
  icon?: AppIconName;
  iconTone?: IconCircleTone;
  /** Optional official brand badge for recognized merchants/subscriptions */
  merchant?: MerchantBrand;
  title: string;
  subtitle?: string;
  rightTop?: string;
  rightBottom?: string;
  rightBottomTone?: SemanticTone;
  onPress?: () => void;
  /** Shows a subtle chevron when onPress is provided so interactive rows are unmistakable */
  showChevron?: boolean;
  accessibilityLabel?: string;
  testID?: string;
}

/**
 * V6 ListRow: [IconCircle 36] [Title + Meta flex:1 minWidth:0] [Right values] [Optional ›]
 */
export function ListRow({
  icon,
  iconTone = "neutral",
  merchant,
  title,
  subtitle,
  rightTop,
  rightBottom,
  rightBottomTone = "muted",
  onPress,
  showChevron = true,
  accessibilityLabel,
  testID,
}: ListRowProps) {
  const { colors } = useThemeTokens();
  const hasInteractiveAffordance = Boolean(onPress && showChevron);
  const resolvedMerchant = merchant ?? resolveMerchantBrand(title);
  const resolvedIcon =
    icon ??
    resolveCategoryIcon(title) ??
    resolveCategoryIcon(subtitle) ??
    "receipt";

  const content = (
    <View style={styles.row}>
      {resolvedMerchant ? (
        <MerchantBadge brand={resolvedMerchant} />
      ) : (
        <IconCircle icon={resolvedIcon} tone={iconTone} />
      )}

      <View style={styles.center}>
        <AppText role="rowTitle" numberOfLines={2}>
          {title}
        </AppText>
        {subtitle ? (
          <AppText role="rowMetadata" tone="muted" numberOfLines={2}>
            {subtitle}
          </AppText>
        ) : null}
      </View>

      {rightTop || rightBottom || hasInteractiveAffordance ? (
        <View style={styles.rightCluster}>
          {rightTop || rightBottom ? (
            <View style={styles.right}>
              {rightTop ? (
                <AppText role="rowAmount" numeric numberOfLines={1}>
                  {rightTop}
                </AppText>
              ) : null}
              {rightBottom ? (
                <AppText
                  role="stateLabel"
                  tone={rightBottomTone}
                  numberOfLines={1}
                >
                  {rightBottom}
                </AppText>
              ) : null}
            </View>
          ) : null}

          {hasInteractiveAffordance ? (
            <View style={styles.chevron}>
              <AppIcon
                name="chevronRight"
                size={14}
                color={colors.meta}
                strokeWidth={1.75}
              />
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );

  if (onPress) {
    return (
      <Pressable
        testID={testID}
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={
          accessibilityLabel ??
          [title, subtitle, rightTop, rightBottom].filter(Boolean).join(", ")
        }
        style={({ pressed }) => [pressed && { opacity: 0.78 }]}
      >
        {content}
      </Pressable>
    );
  }

  return (
    <View
      testID={testID}
      accessible
      accessibilityLabel={
        accessibilityLabel ??
        [title, subtitle, rightTop, rightBottom].filter(Boolean).join(", ")
      }
    >
      {content}
    </View>
  );
}

const styles = StyleSheet.create({
  group: {
    borderRadius: radii.card,
    borderWidth: 1,
    padding: spacing.s4,
    gap: spacing.s5,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: metrics.rowMinHeight,
    gap: spacing.s3,
  },
  center: {
    flex: 1,
    minWidth: 0,
    gap: spacing.s1,
  },
  rightCluster: {
    flexDirection: "row",
    alignItems: "center",
    flexShrink: 0,
    gap: 6,
  },
  right: {
    alignItems: "flex-end",
    justifyContent: "center",
    flexShrink: 0,
    gap: spacing.s1,
  },
  chevron: {
    opacity: 0.7,
    alignItems: "center",
    justifyContent: "center",
  },
});

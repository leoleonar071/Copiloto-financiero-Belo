import React, { useEffect } from "react";
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useThemeTokens } from "@/src/theme/ThemeProvider";
import { metrics, radii, spacing } from "@/src/theme/tokens";
import { AppIcon } from "./AppIcon";
import { AppText } from "./AppText";

interface DecisionSheetProps {
  visible: boolean;
  onClose: () => void;
  kicker?: string;
  title: string;
  subtitle?: string;
  compactHeader?: boolean;
  children: React.ReactNode;
  footer?: React.ReactNode;
  maxHeightRatio?: number;
  testID?: string;
}

/**
 * Editorial V6 Decision / Breakdown Sheet.
 * - Scrim 40%, raised surface, 22dp top radius, 32x4 handle, 44x44 close button.
 * - Closing via backdrop or close icon NEVER confirms or executes financial actions.
 * - Supports vertical scroll when text scales (e.g., 200% font size).
 */
export function DecisionSheet({
  visible,
  onClose,
  kicker,
  title,
  subtitle,
  compactHeader = false,
  children,
  footer,
  maxHeightRatio = 0.78,
  testID,
}: DecisionSheetProps) {
  const { colors } = useThemeTokens();
  const insets = useSafeAreaInsets();
  const { height: windowHeight, width: windowWidth } = useWindowDimensions();

  useEffect(() => {
    if (!visible || Platform.OS !== "web") return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [visible, onClose]);

  const horizontalPadding =
    windowWidth <= 340 ? 13 : windowWidth < 390 ? spacing.s4 : spacing.s5;
  const maxSheetHeight = Math.round(windowHeight * maxHeightRatio);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={styles.modalRoot}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Cerrar hoja"
          onPress={onClose}
          style={[styles.scrim, { backgroundColor: colors.scrim }]}
        />

        <View
          testID={testID}
          accessibilityViewIsModal
          style={[
            styles.sheet,
            {
              maxHeight: maxSheetHeight,
              backgroundColor: colors.raised,
              borderTopColor: colors.sheetBorder,
              paddingHorizontal: horizontalPadding,
              paddingBottom: Math.max(insets.bottom, spacing.s6),
            },
          ]}
        >
          <View style={styles.handleWrap}>
            <View
              style={[
                styles.handle,
                { backgroundColor: colors.meta, opacity: 0.55 },
              ]}
            />
          </View>

          <View style={styles.headerRow}>
            <View style={styles.kickerWrap}>
              {compactHeader ? (
                <AppText
                  role="rowTitle"
                  accessibilityRole="header"
                  style={styles.compactTitle}
                  numberOfLines={1}
                >
                  {title}
                </AppText>
              ) : kicker ? (
                <AppText role="demoBadge" tone="muted" numberOfLines={1}>
                  {kicker.toUpperCase()}
                </AppText>
              ) : null}
            </View>
            <Pressable
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel={`Cerrar ${title}`}
              hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }}
              style={({ pressed }) => [
                styles.closeButton,
                pressed && { opacity: 0.7 },
              ]}
            >
              <AppIcon name="close" size={18} color={colors.meta} />
            </Pressable>
          </View>

          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.scrollContent}
            bounces={false}
          >
            {!compactHeader ? (
              <View style={styles.titleBlock}>
                <AppText role="sheetTitle" accessibilityRole="header">
                  {title}
                </AppText>
                {subtitle ? (
                  <AppText role="rowMetadata" tone="muted">
                    {subtitle}
                  </AppText>
                ) : null}
              </View>
            ) : null}

            {children}
          </ScrollView>

          {footer ? <View style={styles.footer}>{footer}</View> : null}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  modalRoot: {
    flex: 1,
    justifyContent: "flex-end",
  },
  scrim: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  sheet: {
    width: "100%",
    maxWidth: 640,
    alignSelf: "center",
    borderTopLeftRadius: radii.sheet,
    borderTopRightRadius: radii.sheet,
    borderTopWidth: 1,
    paddingTop: 10,
  },
  handleWrap: {
    alignItems: "center",
    marginBottom: 4,
  },
  handle: {
    width: metrics.sheetHandleWidth,
    height: metrics.sheetHandleHeight,
    borderRadius: 999,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    minHeight: 36,
  },
  kickerWrap: {
    flex: 1,
    minWidth: 0,
  },
  compactTitle: {
    fontSize: 18,
    lineHeight: 24,
    fontWeight: "600",
  },
  closeButton: {
    width: metrics.minTouchTarget,
    height: metrics.minTouchTarget,
    alignItems: "center",
    justifyContent: "center",
    marginRight: -10,
  },
  scrollContent: {
    paddingBottom: spacing.s2,
  },
  titleBlock: {
    gap: spacing.s1,
    marginBottom: spacing.s2,
  },
  footer: {
    paddingTop: spacing.s4,
    gap: spacing.s1,
  },
});

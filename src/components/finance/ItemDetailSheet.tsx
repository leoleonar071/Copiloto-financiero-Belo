import React from "react";
import { StyleSheet, View } from "react-native";
import { spacing } from "@/src/theme/tokens";
import { ActionButton } from "../ui/ActionButton";
import { AppText, SemanticTone } from "../ui/AppText";
import { DecisionSheet } from "../ui/DecisionSheet";

export interface DetailSheetItem {
  kicker: string;
  title: string;
  subtitle?: string;
  amountLabel?: string;
  statusLabel?: string;
  statusTone?: SemanticTone;
  note: string;
  details: { label: string; value: string }[];
  actionLabel?: string;
  onAction?: () => void;
  secondaryActionLabel?: string;
  onSecondaryAction?: () => void;
}

interface ItemDetailSheetProps {
  item: DetailSheetItem | null;
  onClose: () => void;
}

/**
 * Reusable editorial detail sheet for informational rows (transactions,
 * essential commitments, protected reserve, Goal Hunter status, discarded offers).
 */
export function ItemDetailSheet({ item, onClose }: ItemDetailSheetProps) {
  if (!item) return null;

  return (
    <DecisionSheet
      visible
      onClose={onClose}
      kicker={item.kicker}
      title={item.title}
      subtitle={item.subtitle}
      maxHeightRatio={0.75}
      footer={
        <View style={styles.footerStack}>
          {item.actionLabel && item.onAction ? (
            <ActionButton
              label={item.actionLabel}
              variant="confirm"
              onPress={() => {
                const fn = item.onAction;
                onClose();
                fn?.();
              }}
            />
          ) : null}
          {item.secondaryActionLabel && item.onSecondaryAction ? (
            <ActionButton
              label={item.secondaryActionLabel}
              variant="secondary"
              onPress={() => {
                const fn = item.onSecondaryAction;
                onClose();
                fn?.();
              }}
            />
          ) : null}
          <ActionButton
            label="Cerrar"
            variant={
              item.actionLabel || item.secondaryActionLabel
                ? "ghost"
                : "confirm"
            }
            onPress={onClose}
          />
        </View>
      }
    >
      <View style={styles.body}>
        {item.amountLabel || item.statusLabel ? (
          <View style={styles.summaryRow}>
            {item.amountLabel ? (
              <AppText role="sheetTitle" numeric>
                {item.amountLabel}
              </AppText>
            ) : null}
            {item.statusLabel ? (
              <AppText role="stateLabel" tone={item.statusTone ?? "muted"}>
                {item.statusLabel}
              </AppText>
            ) : null}
          </View>
        ) : null}

        <AppText role="kvLabel" tone="muted" style={styles.note}>
          {item.note}
        </AppText>

        {item.details.length > 0 ? (
          <View style={styles.kvList}>
            {item.details.map((row) => (
              <View key={row.label} style={styles.kvRow}>
                <AppText role="kvLabel" tone="section" style={styles.kvLabel}>
                  {row.label}
                </AppText>
                <AppText role="kvAmount" numeric style={styles.kvValue}>
                  {row.value}
                </AppText>
              </View>
            ))}
          </View>
        ) : null}
      </View>
    </DecisionSheet>
  );
}

const styles = StyleSheet.create({
  body: {
    gap: spacing.s3,
  },
  summaryRow: {
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "space-between",
    gap: spacing.s3,
  },
  note: {
    lineHeight: 20,
  },
  kvList: {
    gap: spacing.s2,
    paddingTop: spacing.s1,
  },
  kvRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: spacing.s3,
  },
  kvLabel: {
    flex: 1,
  },
  kvValue: {
    flexShrink: 1,
    textAlign: "right",
  },
  footerStack: {
    gap: spacing.s2,
  },
});

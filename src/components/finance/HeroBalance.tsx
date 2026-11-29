import React from "react";
import { StyleSheet, View } from "react-native";
import { formatMoney } from "@/src/demo/format";
import type { LiquiditySegments } from "@/src/demo/selectors";
import { useThemeTokens } from "@/src/theme/ThemeProvider";
import { metrics, spacing } from "@/src/theme/tokens";
import { ActionButton } from "../ui/ActionButton";
import { AppText, MoneyText } from "../ui/AppText";

interface HeroBalanceProps {
  label: string;
  amountCents: number;
  actionLabel?: string;
  onPressAction?: () => void;
  /** Optional reconciled liquidity composition bar (Libre / Compromisos / Reserva) */
  segments?: LiquiditySegments;
  /** Neutral context line shown under Hero (e.g. Yield rate or Compromisos breakdown) */
  contextNote?: string;
  /** Warning note shown only when data is stale/outdated */
  staleNote?: string;
}

/**
 * Editorial V6 Hero Balance block directly on canvas (no card box around it).
 */
export function HeroBalance({
  label,
  amountCents,
  actionLabel,
  onPressAction,
  segments,
  contextNote,
  staleNote,
}: HeroBalanceProps) {
  const { colors } = useThemeTokens();
  const hasLockedSegments =
    Boolean(segments) &&
    ((segments?.commitmentsCents ?? 0) > 0 || (segments?.reserveCents ?? 0) > 0);

  return (
    <View style={styles.container}>
      <View style={styles.headingRow}>
        <AppText role="rowMetadata" tone="muted" style={styles.label}>
          {label}
        </AppText>
        {actionLabel && onPressAction ? (
          <ActionButton
            label={actionLabel}
            onPress={onPressAction}
            variant="link"
            accessibilityLabel={actionLabel.replace("›", "").trim()}
            testID="hero-breakdown-link"
          />
        ) : null}
      </View>

      <MoneyText
        cents={amountCents}
        role="hero"
        accessibilityLabel={`${label}: ${formatMoney(amountCents)}`}
      />

      {segments && segments.totalCents > 0 ? (
        <View style={styles.compositionWrap}>
          <View
            accessible
            accessibilityLabel={
              hasLockedSegments
                ? `Composición de liquidez: libre ${formatMoney(segments.availableCents)}, compromisos ${formatMoney(segments.commitmentsCents)}, reserva ${formatMoney(segments.reserveCents)}`
                : `Liquidez 100% libre: ${formatMoney(segments.availableCents)}`
            }
            style={[styles.barTrack, { backgroundColor: colors.track }]}
          >
            {segments.availableRatio > 0 ? (
              <View
                style={[
                  styles.barSegment,
                  {
                    flex: segments.availableRatio,
                    backgroundColor: colors.iconPositiveFg,
                  },
                ]}
              />
            ) : null}
            {segments.commitmentsRatio > 0 ? (
              <View
                style={[
                  styles.barSegment,
                  {
                    flex: segments.commitmentsRatio,
                    backgroundColor: colors.iconWarningFg,
                  },
                ]}
              />
            ) : null}
            {segments.reserveRatio > 0 ? (
              <View
                style={[
                  styles.barSegment,
                  {
                    flex: segments.reserveRatio,
                    backgroundColor: colors.meta,
                  },
                ]}
              />
            ) : null}
          </View>

          {hasLockedSegments ? (
            <View style={styles.legendRow}>
              <View style={styles.legendItem}>
                <View
                  style={[
                    styles.legendDot,
                    { backgroundColor: colors.iconPositiveFg },
                  ]}
                />
                <AppText role="rowMetadata" tone="muted" numeric>
                  {`Libre ${formatMoney(segments.availableCents)}`}
                </AppText>
              </View>
              {segments.commitmentsCents > 0 ? (
                <View style={styles.legendItem}>
                  <View
                    style={[
                      styles.legendDot,
                      { backgroundColor: colors.iconWarningFg },
                    ]}
                  />
                  <AppText role="rowMetadata" tone="muted" numeric>
                    {`Compromisos ${formatMoney(segments.commitmentsCents)}`}
                  </AppText>
                </View>
              ) : null}
              {segments.reserveCents > 0 ? (
                <View style={styles.legendItem}>
                  <View
                    style={[styles.legendDot, { backgroundColor: colors.meta }]}
                  />
                  <AppText role="rowMetadata" tone="muted" numeric>
                    {`Reserva ${formatMoney(segments.reserveCents)}`}
                  </AppText>
                </View>
              ) : null}
            </View>
          ) : null}
        </View>
      ) : null}

      {contextNote ? (
        <AppText role="rowMetadata" tone="muted" style={styles.note}>
          {contextNote}
        </AppText>
      ) : null}

      {staleNote ? (
        <AppText role="rowMetadata" tone="warning" style={styles.note}>
          {staleNote}
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginBottom: spacing.s6,
  },
  headingRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    minHeight: 28,
    gap: spacing.s2,
  },
  label: {
    flexShrink: 1,
  },
  compositionWrap: {
    marginTop: spacing.s3,
    gap: spacing.s2,
  },
  barTrack: {
    height: metrics.progressBarHeight,
    borderRadius: 999,
    overflow: "hidden",
    flexDirection: "row",
    gap: 2,
  },
  barSegment: {
    height: "100%",
    borderRadius: 999,
  },
  legendRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: spacing.s3,
  },
  legendItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  legendDot: {
    width: 6,
    height: 6,
    borderRadius: 999,
  },
  note: {
    marginTop: spacing.s2,
  },
});

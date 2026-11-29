import React from "react";
import { StyleSheet, View } from "react-native";
import { formatMoney } from "@/src/demo/format";
import type { GoalDraftProposal } from "@/src/demo/types";
import { useThemeTokens } from "@/src/theme/ThemeProvider";
import { radii, spacing } from "@/src/theme/tokens";
import { ActionButton } from "../ui/ActionButton";
import { AppText } from "../ui/AppText";
import { IconCircle } from "../ui/IconCircle";

const CATEGORY_LABEL: Record<GoalDraftProposal["category"], string> = {
  purchase: "Compra de producto",
  travel: "Viaje",
  emergency: "Fondo de emergencia",
  savings: "Ahorro planificado",
};

interface GoalDraftCardProps {
  draft: GoalDraftProposal;
  applied?: boolean;
  previousTargetCents?: number;
  previousDeadlineMonths?: number;
  onConfirm: () => void;
  onEdit?: () => void;
  onOpenGoal?: () => void;
  onViewGoalsTab?: () => void;
}

/**
 * Structured Generative UI card for confirming a new goal draft or an update/archive
 * proposed by the conversational agent before writing to persistent state.
 */
export function GoalDraftCard({
  draft,
  applied = false,
  previousTargetCents,
  previousDeadlineMonths,
  onConfirm,
  onEdit,
  onOpenGoal,
  onViewGoalsTab,
}: GoalDraftCardProps) {
  const { colors, elevation, mode } = useThemeTokens();
  const isArchive = draft.mode === "archive";
  const isUpdate = draft.mode === "update";

  const monthlyCents = Math.ceil(
    draft.targetCents / Math.max(1, draft.deadlineMonths)
  );

  const headerTitle = applied
    ? isArchive
      ? `Meta archivada · ${draft.title}`
      : isUpdate
        ? `Cambio aplicado · ${draft.title}`
        : `Meta creada · ${draft.title}`
    : isArchive
      ? `Confirmar archivo · ${draft.title}`
      : isUpdate
        ? `Cambio propuesto · ${draft.title}`
        : `Borrador de meta · ${draft.title}`;

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: colors.surface,
          borderColor: colors.cardBorder,
        },
        mode === "light" ? elevation.cardShadow : undefined,
      ]}
    >
      <View style={styles.header}>
        <IconCircle
          icon={applied ? "check" : isArchive ? "clock" : "goals"}
          tone={applied ? "positive" : isArchive ? "warning" : "positive"}
        />
        <View style={styles.headerText}>
          <AppText role="rowTitle">{headerTitle}</AppText>
          <AppText role="rowMetadata" tone="muted">
            {CATEGORY_LABEL[draft.category]}
          </AppText>
        </View>
      </View>

      {!isArchive ? (
        <View style={styles.kvBlock}>
          <View style={styles.kvRow}>
            <AppText role="rowMetadata" tone="muted">
              Importe objetivo
            </AppText>
            <AppText role="stateLabel" numeric>
              {isUpdate &&
              previousTargetCents !== undefined &&
              previousTargetCents !== draft.targetCents
                ? `${formatMoney(previousTargetCents)} → ${formatMoney(draft.targetCents)}`
                : formatMoney(draft.targetCents)}
            </AppText>
          </View>

          <View style={styles.kvRow}>
            <AppText role="rowMetadata" tone="muted">
              Plazo estimado
            </AppText>
            <AppText role="stateLabel" numeric>
              {isUpdate &&
              previousDeadlineMonths !== undefined &&
              previousDeadlineMonths !== draft.deadlineMonths
                ? `${previousDeadlineMonths} → ${draft.deadlineMonths} meses`
                : `${draft.deadlineMonths} ${draft.deadlineMonths === 1 ? "mes" : "meses"} (${formatMoney(monthlyCents)}/mes)`}
            </AppText>
          </View>

          {draft.specsSummary ? (
            <View style={styles.kvRow}>
              <AppText role="rowMetadata" tone="muted">
                {draft.category === "travel" ? "Destino / plan" : "Criterios"}
              </AppText>
              <AppText
                role="rowMetadata"
                style={styles.specsValue}
                numberOfLines={2}
              >
                {draft.brand
                  ? `${draft.brand} · ${draft.specsSummary}`
                  : draft.specsSummary}
              </AppText>
            </View>
          ) : null}
        </View>
      ) : null}

      {draft.summaryNote ? (
        <AppText role="rowMetadata" tone="muted">
          {draft.summaryNote}
        </AppText>
      ) : null}

      <View style={styles.actionsRow}>
        {applied ? (
          <>
            {!isArchive && onOpenGoal ? (
              <ActionButton
                label="Abrir espacio de meta ›"
                variant="compact"
                onPress={onOpenGoal}
              />
            ) : null}
            {onViewGoalsTab ? (
              <ActionButton
                label="Ver en Metas ›"
                variant="link"
                onPress={onViewGoalsTab}
              />
            ) : null}
          </>
        ) : (
          <>
            <ActionButton
              label={
                isArchive
                  ? "Confirmar archivo"
                  : isUpdate
                    ? "Aplicar cambio"
                    : "Confirmar y crear meta"
              }
              variant="compact"
              onPress={onConfirm}
            />
            {!isArchive && onEdit ? (
              <ActionButton
                label="Editar detalles"
                variant="link"
                onPress={onEdit}
              />
            ) : null}
          </>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    width: "100%",
    borderRadius: radii.card,
    borderWidth: 1,
    padding: spacing.s4,
    gap: spacing.s3,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.s3,
  },
  headerText: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  kvBlock: {
    gap: spacing.s2,
  },
  kvRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: spacing.s3,
  },
  specsValue: {
    flex: 1,
    textAlign: "right",
  },
  actionsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: spacing.s3,
    paddingTop: 2,
  },
});

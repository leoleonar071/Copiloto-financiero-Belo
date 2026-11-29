import React, { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { useRouter } from "expo-router";
import { ContributionSheet } from "@/src/components/finance/ContributionSheet";
import { ActionButton } from "@/src/components/ui/ActionButton";
import { AppIcon } from "@/src/components/ui/AppIcon";
import { AppText, MoneyText } from "@/src/components/ui/AppText";
import { DecisionSheet } from "@/src/components/ui/DecisionSheet";
import { ListGroup, ListRow } from "@/src/components/ui/ListGroup";
import { Screen } from "@/src/components/ui/Screen";
import { ScreenHeader } from "@/src/components/ui/ScreenHeader";
import { SegmentedTabs } from "@/src/components/ui/SegmentedTabs";
import { useDemo } from "@/src/demo/DemoContext";
import { formatMoney } from "@/src/demo/format";
import { getAvailableCents } from "@/src/demo/selectors";
import { RecurringClassification } from "@/src/demo/types";
import { useThemeTokens } from "@/src/theme/ThemeProvider";
import { radii, spacing } from "@/src/theme/tokens";
import { goBackOrFallback } from "@/src/utils/navigation";

const CLASSIFICATION_LABELS: Record<RecurringClassification, string> = {
  essential: "Esencial",
  flexible: "Flexible",
  undecided: "Por decidir",
};

const DETECTED_HISTORY = [
  { id: "h-nov", date: "2 nov", amountCents: 1500 },
  { id: "h-oct", date: "2 oct", amountCents: 1500 },
  { id: "h-sep", date: "2 sep", amountCents: 1500 },
];

export default function SuscripcionDetalleScreen() {
  const router = useRouter();
  const { colors, elevation, mode } = useThemeTokens();
  const { state, dispatch } = useDemo();

  const [contributionOpen, setContributionOpen] = useState(false);
  const [categorySheetOpen, setCategorySheetOpen] = useState(false);
  const [cancelSheetOpen, setCancelSheetOpen] = useState(false);

  const recurring = state.commitments.find((c) => c.kind === "flexible");
  const isCancelled = recurring?.status === "cancelled";
  const monthlyCents = recurring?.amountCents ?? 1500;
  const annualCents = monthlyCents * 12;
  const availableCents = getAvailableCents(state);
  const projectedFreeCents = availableCents + monthlyCents;
  const baseRatio =
    projectedFreeCents > 0 ? (availableCents / projectedFreeCents) * 100 : 70;
  const extraRatio = Math.max(0, 100 - baseRatio);

  const classOptions: { value: RecurringClassification; label: string }[] = [
    { value: "essential", label: "Esencial" },
    { value: "flexible", label: "Flexible" },
    { value: "undecided", label: "Por decidir" },
  ];

  const handleConfirmExternalCancel = () => {
    dispatch({ type: "CONFIRM_EXTERNAL_CANCELLATION" });
    setCancelSheetOpen(false);
  };

  return (
    <Screen
      hasBottomNav={false}
      header={
        <ScreenHeader
          title={recurring?.title ?? "Netflix"}
          isDemo
          onPressBack={() =>
            goBackOrFallback(router, "/(tabs)/movimientos?tab=revision")
          }
        />
      }
    >
      {/* Bloque A: Identidad + Perspectiva anual */}
      <View style={styles.heroWrap}>
        <Pressable
          onPress={() => setCategorySheetOpen(true)}
          accessibilityRole="button"
          accessibilityLabel="Editar clasificación del gasto"
          hitSlop={{ top: 8, bottom: 8, left: 4, right: 8 }}
          style={({ pressed }) => [
            styles.categoryLink,
            pressed && { opacity: 0.72 },
          ]}
        >
          <AppText role="rowMetadata" tone="muted">
            {`Suscripción · ${CLASSIFICATION_LABELS[state.recurringClassification]} · Editar ›`}
          </AppText>
        </Pressable>

        <MoneyText
          cents={isCancelled ? 0 : monthlyCents}
          formatOptions={{ suffix: isCancelled ? "" : "/mes" }}
          role="hero"
        />

        {isCancelled ? (
          <AppText role="stateLabel" tone="positive">
            Baja externa confirmada en demo · Compromiso futuro liberado
          </AppText>
        ) : (
          <AppText role="rowMetadata" tone="muted" numeric>
            {`${formatMoney(annualCents)}/año · Próximo cobro estimado en 5 días`}
          </AppText>
        )}
      </View>

      {/* Bloque B: Ecuación visual de impacto en saldo libre y meta */}
      <View style={styles.section}>
        <View
          style={[
            styles.impactCard,
            {
              backgroundColor: colors.surface,
              borderColor: colors.cardBorder,
            },
            mode === "light" ? elevation.cardShadow : undefined,
          ]}
        >
          <View style={styles.impactHeader}>
            <AppText
              role="rowMetadata"
              tone="muted"
              numberOfLines={1}
              style={styles.goalLabel}
            >
              {`Meta: ${state.goal.title}`}
            </AppText>
            <View
              style={[
                styles.deltaBadge,
                { backgroundColor: colors.iconPositiveBg },
              ]}
            >
              <AppText role="stateLabel" tone="positive" numeric>
                {isCancelled
                  ? "Liberado"
                  : `+${formatMoney(monthlyCents)}/mes`}
              </AppText>
            </View>
          </View>

          <View style={styles.equationWrap}>
            {!isCancelled ? (
              <View style={styles.equationRow}>
                <AppText
                  role="sheetTitle"
                  tone="muted"
                  numeric
                  style={styles.equationBase}
                >
                  {formatMoney(availableCents)}
                </AppText>
                <AppText role="sheetTitle" tone="muted" style={styles.arrow}>
                  →
                </AppText>
                <AppText
                  role="sheetTitle"
                  numeric
                  style={styles.equationProjected}
                >
                  {formatMoney(projectedFreeCents)}
                </AppText>
              </View>
            ) : (
              <AppText role="sheetTitle" numeric style={styles.equationProjected}>
                {formatMoney(availableCents)}
              </AppText>
            )}
            <AppText role="rowMetadata" tone="muted">
              {isCancelled ? "Saldo libre actualizado" : "Saldo libre"}
            </AppText>
          </View>

          {!isCancelled ? (
            <View style={[styles.barTrack, { backgroundColor: colors.track }]}>
              <View
                style={[
                  styles.barBase,
                  {
                    width: `${baseRatio}%`,
                    backgroundColor: colors.meta,
                  },
                ]}
              />
              <View
                style={[
                  styles.barExtra,
                  {
                    width: `${extraRatio}%`,
                    backgroundColor: colors.iconPositiveFg,
                  },
                ]}
              />
            </View>
          ) : (
            <View style={styles.releasedAction}>
              <ActionButton
                label="Revisar aporte a meta"
                variant="confirm"
                onPress={() => setContributionOpen(true)}
              />
            </View>
          )}
        </View>
      </View>

      {/* Bloque C: 2 Tarjetas de Acción Rápida minimalistas y alineadas al tema */}
      {!isCancelled ? (
        <View style={styles.section}>
          <View style={styles.quickGrid}>
            <Pressable
              testID="quick-action-cancel"
              onPress={() => setCancelSheetOpen(true)}
              accessibilityRole="button"
              accessibilityLabel="Dar de baja"
              style={({ pressed }) => [
                styles.quickCard,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.cardBorder,
                },
                mode === "light" ? elevation.cardShadow : undefined,
                pressed && { opacity: 0.85 },
              ]}
            >
              <AppIcon
                name="circleX"
                size={20}
                color={colors.text}
                strokeWidth={1.75}
              />
              <AppText role="stateLabel" style={styles.quickLabel}>
                Dar de baja
              </AppText>
            </Pressable>

            <Pressable
              testID="quick-action-alternatives"
              onPress={() =>
                router.push({
                  pathname: "/comparacion/[id]",
                  params: { id: "H-03" },
                })
              }
              accessibilityRole="button"
              accessibilityLabel="Alternativas"
              style={({ pressed }) => [
                styles.quickCard,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.cardBorder,
                },
                mode === "light" ? elevation.cardShadow : undefined,
                pressed && { opacity: 0.85 },
              ]}
            >
              <AppIcon
                name="arrowLeftRight"
                size={20}
                color={colors.text}
                strokeWidth={1.75}
              />
              <AppText role="stateLabel" style={styles.quickLabel}>
                Alternativas
              </AppText>
            </Pressable>
          </View>
        </View>
      ) : null}

      {/* Bloque D: Historial detectado */}
      <View style={styles.lastSection}>
        <View style={styles.sectionHead}>
          <AppText role="sectionLabel" tone="sectionCanvas">
            Historial detectado
          </AppText>
        </View>
        <ListGroup>
          {DETECTED_HISTORY.map((item) => (
            <ListRow
              key={item.id}
              icon="repeat"
              merchant={recurring?.merchant ?? "netflix"}
              title={recurring?.title ?? "Netflix"}
              subtitle={`${item.date} · Tarjeta •4821`}
              rightTop={formatMoney(item.amountCents)}
              rightBottom="Contabilizado"
              rightBottomTone="muted"
            />
          ))}
        </ListGroup>
      </View>

      {/* Sheet secundaria: editar clasificación */}
      <DecisionSheet
        visible={categorySheetOpen}
        onClose={() => setCategorySheetOpen(false)}
        kicker="CLASIFICACIÓN"
        title="Tipo de gasto"
        subtitle="Ajusta cómo CardOps prioriza esta suscripción en tu plan"
        footer={
          <ActionButton
            label="Listo"
            variant="secondary"
            onPress={() => setCategorySheetOpen(false)}
          />
        }
      >
        <View style={styles.sheetSegment}>
          <SegmentedTabs
            options={classOptions}
            value={state.recurringClassification}
            onChange={(c) =>
              dispatch({
                type: "SET_RECURRING_CLASSIFICATION",
                classification: c,
              })
            }
            accessibilityLabel="Clasificación de gasto recurrente"
          />
        </View>
      </DecisionSheet>

      {/* Sheet secundaria: confirmar baja externa en comercio */}
      <DecisionSheet
        visible={cancelSheetOpen}
        onClose={() => setCancelSheetOpen(false)}
        kicker="BAJA EN COMERCIO · DEMO"
        title="Confirmar cancelación"
        subtitle="CardOps no cancela contratos directamente"
        footer={
          <View style={styles.footerStack}>
            <ActionButton
              label="Confirmar baja en demo"
              variant="confirm"
              onPress={handleConfirmExternalCancel}
            />
            <ActionButton
              label="Aún no"
              variant="ghost"
              onPress={() => setCancelSheetOpen(false)}
            />
          </View>
        }
      >
        <AppText role="kvLabel">
          {`Si el comercio confirmó que no renovará y no queda deuda pendiente, tu saldo libre subirá de ${formatMoney(availableCents)} → ${formatMoney(projectedFreeCents)}.`}
        </AppText>
      </DecisionSheet>

      <ContributionSheet
        visible={contributionOpen}
        onClose={() => setContributionOpen(false)}
        state={state}
        dispatch={dispatch}
        onOpenGoal={() => router.replace("/(tabs)/metas")}
        onOpenHistory={() => router.push("/historial")}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  heroWrap: {
    gap: spacing.s1,
    marginBottom: spacing.s5,
  },
  categoryLink: {
    alignSelf: "flex-start",
    paddingVertical: 2,
  },
  section: {
    marginBottom: spacing.s5,
  },
  lastSection: {
    marginBottom: 0,
  },
  sectionHead: {
    marginBottom: spacing.s3,
  },
  impactCard: {
    borderRadius: radii.card,
    borderWidth: 1,
    padding: spacing.s4,
    gap: spacing.s3,
  },
  impactHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.s2,
  },
  goalLabel: {
    flex: 1,
  },
  deltaBadge: {
    paddingHorizontal: spacing.s2,
    paddingVertical: 4,
    borderRadius: radii.pill,
  },
  equationWrap: {
    gap: 2,
  },
  equationRow: {
    flexDirection: "row",
    alignItems: "baseline",
    gap: spacing.s2,
  },
  equationBase: {
    fontSize: 22,
    lineHeight: 28,
  },
  arrow: {
    fontSize: 18,
    lineHeight: 24,
  },
  equationProjected: {
    fontSize: 26,
    lineHeight: 32,
  },
  barTrack: {
    height: 6,
    borderRadius: 999,
    flexDirection: "row",
    overflow: "hidden",
  },
  barBase: {
    height: "100%",
    opacity: 0.45,
  },
  barExtra: {
    height: "100%",
  },
  quickGrid: {
    flexDirection: "row",
    gap: spacing.s3,
  },
  quickCard: {
    flex: 1,
    borderRadius: radii.card,
    borderWidth: 1,
    paddingVertical: 14,
    paddingHorizontal: spacing.s3,
    alignItems: "center",
    justifyContent: "center",
  },
  quickLabel: {
    marginTop: 6,
    textAlign: "center",
  },
  releasedAction: {
    marginTop: spacing.s1,
  },
  sheetSegment: {
    marginTop: spacing.s3,
  },
  footerStack: {
    gap: spacing.s1,
  },
});

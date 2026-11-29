import React, { useState } from "react";
import { Linking, StyleSheet, View } from "react-native";
import { useRouter } from "expo-router";
import { formatMoney } from "@/src/demo/format";
import {
  getAvailableCents,
  getCommittedAndProtectedCents,
  getEssentialCommitmentsCents,
  getFlexibleCommitmentsCents,
  getGoalProgressPercentLabel,
  getOfferGapCents,
  getPendingIncomeCents,
  getPrimaryCompatibleOffer,
  getReserveCents,
  hasLateIncome,
} from "@/src/demo/selectors";
import { DemoAction } from "@/src/demo/reducer";
import { DemoState, ScenarioId } from "@/src/demo/types";
import { useTheme, useThemeTokens } from "@/src/theme/ThemeProvider";
import { spacing, ThemeMode } from "@/src/theme/tokens";
import { ActionButton } from "../ui/ActionButton";
import { AppIcon } from "../ui/AppIcon";
import { AppText, MoneyText } from "../ui/AppText";
import { DecisionSheet } from "../ui/DecisionSheet";
import { SegmentedTabs } from "../ui/SegmentedTabs";

export type HomeSheetKind =
  | null
  | "breakdown"
  | "plan"
  | "offer"
  | "goal"
  | "recurring"
  | "duplicate"
  | "notifications"
  | "demoControls";

function KeyValueRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.kvRow}>
      <AppText role="kvLabel" tone="section" style={styles.kvLabel}>
        {label}
      </AppText>
      <AppText role="kvAmount" numeric style={styles.kvValue}>
        {value}
      </AppText>
    </View>
  );
}

interface HomeSheetsProps {
  activeSheet: HomeSheetKind;
  onClose: () => void;
  state: DemoState;
  dispatch: React.Dispatch<DemoAction>;
}

/**
 * Contextual Decision & Breakdown Sheets reachable from Inicio and throughout the app.
 */
export function HomeSheets({
  activeSheet,
  onClose,
  state,
  dispatch,
}: HomeSheetsProps) {
  const router = useRouter();
  const { colors } = useThemeTokens();
  const { mode, setMode } = useTheme();
  const [showOfferConditions, setShowOfferConditions] = useState(false);
  const [includeFreeBalanceInOffer, setIncludeFreeBalanceInOffer] =
    useState(true);

  const availableCents = getAvailableCents(state);
  const essentialCents = getEssentialCommitmentsCents(state);
  const flexibleCents = getFlexibleCommitmentsCents(state);
  const reserveCents = getReserveCents(state);
  const committedCents = getCommittedAndProtectedCents(state);
  const pendingIncomeCents = getPendingIncomeCents(state);
  const offer = getPrimaryCompatibleOffer(state);
  const offerGapCents = offer
    ? getOfferGapCents(state, offer, includeFreeBalanceInOffer)
    : null;
  const modeTag = state.dataSourceMode === "belo_live" ? "BELO LIVE" : "DEMO";

  const handleClose = () => {
    setShowOfferConditions(false);
    onClose();
  };

  if (activeSheet === "breakdown") {
    return (
      <DecisionSheet
        visible
        onClose={handleClose}
        kicker={`DESGLOSE · ${modeTag}`}
        title="Disponible para gastar"
        subtitle={state.lastUpdatedLabel}
        maxHeightRatio={0.84}
        footer={
          <View style={styles.footerStack}>
            <ActionButton
              label="Ver compromisos"
              onPress={() => {
                handleClose();
                router.push("/(tabs)/movimientos?tab=compromisos");
              }}
              variant="secondary"
            />
            <ActionButton
              label="Cerrar"
              onPress={handleClose}
              variant="ghost"
              recommended
            />
          </View>
        }
      >
        <MoneyText
          cents={availableCents}
          role="hero"
          style={styles.sheetHero}
        />

        {state.currencyBalances.length > 0 ? (
          <View style={styles.kvList}>
            <AppText role="sectionLabel" tone="section">
              Saldos por moneda
            </AppText>
            {state.currencyBalances.map((bal) => (
              <KeyValueRow
                key={bal.currency}
                label={`${bal.currency}${bal.yieldRatePercent > 0 ? ` (${bal.yieldRatePercent.toString().replace(".", ",")}% anual)` : ""}`}
                value={`${bal.displayAmountLabel} · ${formatMoney(bal.usdEquivalentCents)}`}
              />
            ))}
          </View>
        ) : null}

        <View style={styles.kvList}>
          <AppText role="sectionLabel" tone="section">
            Cálculo de liquidez libre
          </AppText>
          <KeyValueRow
            label="Saldo operativo elegible"
            value={formatMoney(state.operatingBalanceCents)}
          />
          {essentialCents > 0 ? (
            <KeyValueRow
              label="Obligaciones esenciales"
              value={formatMoney(essentialCents, { signedNegative: true })}
            />
          ) : null}
          {flexibleCents > 0 ? (
            <KeyValueRow
              label="Próximas renovaciones"
              value={formatMoney(flexibleCents, { signedNegative: true })}
            />
          ) : null}
          <KeyValueRow
            label="Reserva mínima protegida"
            value={
              reserveCents > 0
                ? formatMoney(reserveCents, { signedNegative: true })
                : formatMoney(0)
            }
          />
          {committedCents > 0 ? (
            <KeyValueRow
              label="Total comprometido y protegido"
              value={formatMoney(committedCents)}
            />
          ) : null}
          {state.goals.length > 0 && state.goal.reservedCents > 0 ? (
            <KeyValueRow
              label="Fondos en alcancía / metas (separado)"
              value={formatMoney(state.goal.reservedCents)}
            />
          ) : null}
        </View>

        {pendingIncomeCents > 0 ? (
          <AppText role="rowMetadata" tone="muted" style={styles.metaNote}>
            {`Cobro esperado: ${formatMoney(pendingIncomeCents)} · Aún no acreditado en el saldo libre`}
          </AppText>
        ) : null}
      </DecisionSheet>
    );
  }

  if (activeSheet === "offer" && offer) {
    const gapAmount = offerGapCents ?? 0;
    const isInsufficient = gapAmount > 0;
    const canLowerTarget =
      offer.totalCents !== null && offer.totalCents < state.goal.targetCents;

    return (
      <DecisionSheet
        visible
        onClose={handleClose}
        kicker={`ALTERNATIVA · ${modeTag}`}
        title={offer.title}
        subtitle={`${offer.specsLabel} · ${offer.merchantLabel}`}
        footer={
          <View style={styles.footerStack}>
            {canLowerTarget && offer.totalCents !== null ? (
              <ActionButton
                label={`Actualizar mi meta a ${formatMoney(offer.totalCents)}`}
                onPress={() => {
                  dispatch({
                    type: "UPDATE_GOAL_INTENT",
                    patch: { targetCents: offer.totalCents! },
                  });
                  handleClose();
                }}
                variant="confirm"
              />
            ) : null}
            {offer.sourceUrl ? (
              <ActionButton
                label="Ver publicación en tienda ↗"
                onPress={() => {
                  void Linking.openURL(offer.sourceUrl!);
                }}
                variant={canLowerTarget ? "secondary" : "confirm"}
              />
            ) : null}
            <ActionButton
              label="Cerrar"
              onPress={handleClose}
              variant="secondary"
            />
            <ActionButton
              label={
                showOfferConditions ? "Ocultar condiciones" : "Ver condiciones"
              }
              onPress={() => setShowOfferConditions((prev) => !prev)}
              variant="ghost"
            />
          </View>
        }
      >
        {offer.totalCents !== null ? (
          <MoneyText
            cents={offer.totalCents}
            role="hero"
            style={styles.sheetHero}
          />
        ) : null}

        {isInsufficient ? (
          <View style={styles.statusRow}>
            <AppIcon name="info" size={16} color={colors.textWarning} />
            <AppText role="stateLabel" tone="warning">
              {`Faltan ${formatMoney(gapAmount)} para comprarla.`}
            </AppText>
          </View>
        ) : (
          <View style={styles.statusRow}>
            <AppIcon name="check" size={16} color={colors.textPositive} />
            <AppText role="stateLabel" tone="positive">
              Financiable en demo (sin checkout automático).
            </AppText>
          </View>
        )}

        <View style={styles.qaSection}>
          <SegmentedTabs
            options={[
              { value: "withFree", label: "Fondo + libre" },
              { value: "onlyGoal", label: "Solo fondo meta" },
            ]}
            value={includeFreeBalanceInOffer ? "withFree" : "onlyGoal"}
            onChange={(val) => setIncludeFreeBalanceInOffer(val === "withFree")}
            accessibilityLabel="Modo de cálculo de financiación"
          />
        </View>

        <View style={styles.kvList}>
          {offer.priceNativeLabel ? (
            <KeyValueRow
              label="Precio listado en tienda"
              value={offer.priceNativeLabel}
            />
          ) : null}
          <KeyValueRow
            label="Comercio / fuente"
            value={`${offer.merchantLabel} · ${offer.foundAtLabel}`}
          />
          <KeyValueRow
            label="Fondo de meta"
            value={formatMoney(state.goal.reservedCents)}
          />
          {includeFreeBalanceInOffer ? (
            <KeyValueRow
              label="Saldo libre (a autorizar)"
              value={formatMoney(availableCents)}
            />
          ) : null}
          <KeyValueRow
            label="Brecha de financiación"
            value={formatMoney(gapAmount)}
          />
        </View>

        {showOfferConditions ? (
          <AppText role="rowMetadata" tone="muted" style={styles.metaNote}>
            {offer.conditionNote}
          </AppText>
        ) : null}
      </DecisionSheet>
    );
  }

  if (activeSheet === "plan") {
    const late = hasLateIncome(state);
    return (
      <DecisionSheet
        visible
        onClose={handleClose}
        kicker="REVISIÓN DE PLAN · DEMO"
        title="Tu plan adaptado"
        subtitle={`Cliente A · ${formatMoney(pendingIncomeCents)} ${late ? "retrasados" : "previstos"}`}
        footer={
          <View style={styles.footerStack}>
            <ActionButton
              label="Revisar gastos"
              onPress={() => {
                handleClose();
                router.push("/(tabs)/movimientos?tab=revision");
              }}
              variant="secondary"
            />
            <ActionButton
              label="Entendido"
              onPress={handleClose}
              variant="ghost"
              recommended
            />
          </View>
        }
      >
        <MoneyText
          cents={availableCents}
          role="hero"
          style={styles.sheetHero}
        />

        <View style={styles.statusRow}>
          <AppIcon name="clock" size={16} color={colors.textWarning} />
          <AppText role="stateLabel" tone="warning" style={{ flex: 1 }}>
            {late
              ? "Cobro retrasado: esenciales y reserva siguen cubiertos."
              : "Cobro previsto aún no sumado al saldo disponible."}
          </AppText>
        </View>

        <View style={styles.kvList}>
          <KeyValueRow
            label="Saldo operativo acreditado"
            value={formatMoney(state.operatingBalanceCents)}
          />
          <KeyValueRow
            label="Obligaciones y reserva protegida"
            value={formatMoney(committedCents)}
          />
          <KeyValueRow
            label="Disponible para gastar"
            value={formatMoney(availableCents)}
          />
        </View>
      </DecisionSheet>
    );
  }

  if (activeSheet === "goal") {
    return (
      <DecisionSheet
        visible
        onClose={handleClose}
        kicker="TU META · DEMO"
        title={state.goal.title}
        subtitle={`${state.goal.brand} · ${state.goal.specsSummary}`}
        footer={
          <View style={styles.footerStack}>
            <ActionButton
              label="Ir a Metas"
              onPress={() => {
                handleClose();
                router.push("/(tabs)/metas");
              }}
              variant="secondary"
            />
            <ActionButton
              label="Cerrar"
              onPress={handleClose}
              variant="ghost"
              recommended
            />
          </View>
        }
      >
        <MoneyText
          cents={state.goal.reservedCents}
          role="hero"
          style={styles.sheetHero}
        />

        <View style={styles.statusRow}>
          <AppIcon name="check" size={16} color={colors.textPositive} />
          <AppText role="stateLabel" tone="positive">
            {`Seguimiento ${state.goal.searchState === "paused" ? "pausado" : "activo"} · Progreso ${getGoalProgressPercentLabel(state)}`}
          </AppText>
        </View>

        <View style={styles.kvList}>
          <KeyValueRow
            label="Precio objetivo"
            value={formatMoney(state.goal.targetCents)}
          />
          <KeyValueRow
            label="Presupuesto máximo"
            value={formatMoney(state.goal.ceilingCents)}
          />
          <KeyValueRow
            label="Plazo estimado"
            value={`${state.goal.deadlineMonths} meses`}
          />
        </View>
      </DecisionSheet>
    );
  }

  if (activeSheet === "recurring") {
    return (
      <DecisionSheet
        visible
        onClose={handleClose}
        kicker="RECURRENTE · DEMO"
        title="Pago recurrente"
        subtitle="Entretenimiento · Suscripción flexible"
        footer={
          <View style={styles.footerStack}>
            <ActionButton
              label="Revisar detalle"
              onPress={() => {
                handleClose();
                router.push({
                  pathname: "/suscripcion/[id]",
                  params: { id: "com-entertainment" },
                });
              }}
              variant="secondary"
            />
            <ActionButton
              label="Cerrar"
              onPress={handleClose}
              variant="ghost"
            />
          </View>
        }
      >
        <MoneyText
          cents={flexibleCents}
          formatOptions={{ suffix: "/mes" }}
          role="hero"
          style={styles.sheetHero}
        />
        <AppText role="rowMetadata" tone="muted" style={styles.metaNote}>
          {state.recurringExternalConfirmed
            ? "Cancelación confirmada en demo. El compromiso futuro de US$\u00A015 quedó liberado."
            : "Próxima renovación prevista en el escenario demo. Puedes revisar alternativas o confirmar una cancelación externa."}
        </AppText>
      </DecisionSheet>
    );
  }

  if (activeSheet === "duplicate") {
    return (
      <DecisionSheet
        visible
        onClose={handleClose}
        kicker="POR REVISAR · DEMO"
        title="Posible duplicado"
        subtitle="Mismo comercio · Requiere confirmación"
        footer={
          <View style={styles.footerStack}>
            <ActionButton
              label="Comparar cargos"
              onPress={() => {
                handleClose();
                router.push({
                  pathname: "/anomalia/[id]",
                  params: { id: "anom-dup-30" },
                });
              }}
              variant="secondary"
            />
            <ActionButton
              label="Cerrar"
              onPress={handleClose}
              variant="ghost"
            />
          </View>
        }
      >
        <MoneyText cents={3000} role="hero" style={styles.sheetHero} />
        <AppText role="rowMetadata" tone="muted" style={styles.metaNote}>
          Dos movimientos similares de US$\u00A030 requieren revisión. No se ha
          confirmado fraude ni se ha descontado el importe dos veces del saldo.
        </AppText>
      </DecisionSheet>
    );
  }

  if (activeSheet === "notifications") {
    return (
      <DecisionSheet
        visible
        onClose={handleClose}
        kicker="ALERTAS · DEMO"
        title="Notificaciones"
        subtitle="Novedades del escenario activo"
        footer={
          <View style={styles.footerStack}>
            <ActionButton
              label="Abrir bandeja"
              onPress={() => {
                handleClose();
                router.push("/notificaciones");
              }}
              variant="secondary"
            />
            <ActionButton
              label="Cerrar"
              onPress={handleClose}
              variant="ghost"
              recommended
            />
          </View>
        }
      >
        <View style={styles.kvList}>
          {state.notifications.slice(0, 3).map((n) => (
            <KeyValueRow
              key={n.id}
              label={n.title}
              value={n.read ? "Leída" : "Nueva"}
            />
          ))}
        </View>
      </DecisionSheet>
    );
  }

  if (activeSheet === "demoControls") {
    const themeOptions: { value: ThemeMode; label: string }[] = [
      { value: "dark", label: "Oscuro" },
      { value: "light", label: "Claro" },
      { value: "system", label: "Sistema" },
    ];
    const scenarioOptions: ScenarioId[] = ["A", "B", "C", "D", "E"];

    return (
      <DecisionSheet
        visible
        onClose={handleClose}
        kicker="MODO DEMO · QA"
        title="Controles de escenario"
        subtitle="Solo para revisión visual y validación determinista"
        maxHeightRatio={0.86}
        footer={
          <ActionButton
            label="Cerrar"
            onPress={handleClose}
            variant="secondary"
          />
        }
      >
        <View style={styles.qaSection}>
          <AppText role="sectionLabel" tone="section">
            Tema editorial V6
          </AppText>
          <SegmentedTabs
            options={themeOptions}
            value={mode}
            onChange={(next) => setMode(next)}
            accessibilityLabel="Seleccionar tema"
          />
        </View>

        <View style={styles.qaSection}>
          <AppText role="sectionLabel" tone="section">
            {`Escenario activo: ${state.scenario}`}
          </AppText>
          <View style={styles.scenarioRow}>
            {scenarioOptions.map((sc) => (
              <ActionButton
                key={sc}
                label={sc}
                variant="compact"
                onPress={() =>
                  dispatch({ type: "SELECT_SCENARIO", scenario: sc })
                }
              />
            ))}
          </View>
        </View>

        <View style={styles.qaSection}>
          <AppText role="sectionLabel" tone="section">
            Accesos rápidos y estados
          </AppText>
          <View style={styles.scenarioRow}>
            <ActionButton
              label="Bienvenida"
              variant="compact"
              onPress={() => {
                handleClose();
                router.push("/bienvenida");
              }}
            />
            <ActionButton
              label="Preferencias"
              variant="compact"
              onPress={() => {
                handleClose();
                router.push("/preferencias");
              }}
            />
            <ActionButton
              label="Historial"
              variant="compact"
              onPress={() => {
                handleClose();
                router.push("/historial");
              }}
            />
            <ActionButton
              label="Comparar plan"
              variant="compact"
              onPress={() => {
                handleClose();
                router.push({
                  pathname: "/comparacion/[id]",
                  params: { id: state.planComparisonVariant },
                });
              }}
            />
            <ActionButton
              label="Simular carga"
              variant="compact"
              onPress={() =>
                dispatch({
                  type: "SET_DATA_HEALTH",
                  health: state.dataHealth === "loading" ? "ready" : "loading",
                })
              }
            />
            <ActionButton
              label="Simular error"
              variant="compact"
              onPress={() =>
                dispatch({
                  type: "SET_DATA_HEALTH",
                  health: state.dataHealth === "error" ? "ready" : "error",
                })
              }
            />
            <ActionButton
              label="Resetear"
              variant="compact"
              onPress={() => dispatch({ type: "RESET_DEMO", scenario: "B" })}
            />
          </View>
        </View>
      </DecisionSheet>
    );
  }

  return null;
}

const styles = StyleSheet.create({
  sheetHero: {
    marginTop: spacing.s3,
    marginBottom: spacing.s2,
  },
  statusRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginBottom: spacing.s3,
  },
  kvList: {
    gap: spacing.s3,
    marginTop: spacing.s2,
    marginBottom: spacing.s2,
  },
  kvRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    minHeight: 28,
    gap: spacing.s3,
  },
  kvLabel: {
    flex: 1,
    minWidth: 0,
  },
  kvValue: {
    flexShrink: 0,
    textAlign: "right",
  },
  metaNote: {
    marginTop: spacing.s2,
  },
  footerStack: {
    gap: spacing.s1,
  },
  qaSection: {
    gap: spacing.s2,
    marginTop: spacing.s3,
  },
  scenarioRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.s2,
  },
});

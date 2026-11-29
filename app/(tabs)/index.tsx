import React, { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { useRouter } from "expo-router";
import { ContributionSheet } from "@/src/components/finance/ContributionSheet";
import { GoalCard } from "@/src/components/finance/GoalCard";
import { HeroBalance } from "@/src/components/finance/HeroBalance";
import {
  HomeSheetKind,
  HomeSheets,
} from "@/src/components/finance/HomeSheets";
import {
  DetailSheetItem,
  ItemDetailSheet,
} from "@/src/components/finance/ItemDetailSheet";
import {
  QuickOperationKind,
  QuickOperationSheet,
} from "@/src/components/finance/QuickOperationSheet";
import { ActionButton } from "@/src/components/ui/ActionButton";
import { AppIcon, AppIconName } from "@/src/components/ui/AppIcon";
import { AppText } from "@/src/components/ui/AppText";
import { ListGroup, ListRow } from "@/src/components/ui/ListGroup";
import { Screen } from "@/src/components/ui/Screen";
import { ScreenHeader } from "@/src/components/ui/ScreenHeader";
import { HomeSkeleton } from "@/src/components/ui/Skeleton";
import { StateView } from "@/src/components/ui/StateView";
import { useDemo } from "@/src/demo/DemoContext";
import {
  computeGoalExactRatio,
  formatGoalPercent,
  formatMoney,
} from "@/src/demo/format";
import {
  getActiveGoals,
  getAvailableCents,
  getLiquiditySegments,
  getSmartPriorities,
  getUnreadNotificationsCount,
  getYieldSummaryLabel,
  SmartPriorityItem,
} from "@/src/demo/selectors";
import { beloClient } from "@/src/services/beloClient";
import { useThemeTokens } from "@/src/theme/ThemeProvider";
import { metrics, radii, spacing } from "@/src/theme/tokens";

const QUICK_ACTIONS: {
  kind: Exclude<QuickOperationKind, null>;
  label: string;
  icon: AppIconName;
}[] = [
  { kind: "transfer", label: "Enviar", icon: "send" },
  { kind: "swap", label: "Convertir", icon: "arrowLeftRight" },
  { kind: "pix_payout", label: "Pagar Pix", icon: "zap" },
];

/**
 * Screen 01 — Inicio (Financial Command Center, Editorial V6).
 * Hierarchy: Header -> Financial Hero + Liquidity Bar -> Quick Actions -> Para ti, hoy -> Resumen de metas.
 */
export default function InicioScreen() {
  const router = useRouter();
  const { colors, elevation, mode } = useThemeTokens();
  const { state, dispatch, refreshLiveContext } = useDemo();
  const [activeSheet, setActiveSheet] = useState<HomeSheetKind>(null);
  const [quickOp, setQuickOp] = useState<QuickOperationKind>(null);
  const [contributionOpen, setContributionOpen] = useState(false);
  const [reconciliationDetail, setReconciliationDetail] =
    useState<DetailSheetItem | null>(null);

  const isDemo = state.dataSourceMode === "demo";
  const availableCents = getAvailableCents(state);
  const liquiditySegments = getLiquiditySegments(state);
  const priorities = getSmartPriorities(state);
  const activeGoals = getActiveGoals(state).slice(0, 3);
  const unreadCount = getUnreadNotificationsCount(state);
  const rawYieldSummary = getYieldSummaryLabel(state);
  const yieldNote =
    rawYieldSummary !== "Sin rendimientos activos" ? rawYieldSummary : undefined;

  const handlePriorityPress = (item: SmartPriorityItem) => {
    switch (item.target.kind) {
      case "proposal":
        setContributionOpen(true);
        break;
      case "plan":
        setActiveSheet("plan");
        break;
      case "anomaly":
        router.push({
          pathname: "/anomalia/[id]",
          params: { id: item.target.anomalyId },
        });
        break;
      case "recurring":
        router.push({
          pathname: "/suscripcion/[id]",
          params: { id: item.target.commitmentId },
        });
        break;
      case "reconciliation": {
        const sug = item.target.suggestion;
        const isCom = sug.kind === "commitment_paid";
        setReconciliationDetail({
          kicker: "CONCILIACIÓN INTELIGENTE · BELO LIVE",
          title: isCom
            ? `¿Pagaste «${sug.targetTitle}»?`
            : `¿Se acreditó «${sug.targetTitle}»?`,
          subtitle: `Movimiento detectado: ${sug.transactionTitle} (${sug.transactionDateLabel})`,
          amountLabel: formatMoney(sug.transactionAmountCents),
          statusLabel: "Coincidencia detectada",
          statusTone: "positive",
          note: `${sug.reason} Al confirmarlo, se actualizará tu liquidez real y el cálculo mensual de tus metas.`,
          details: [
            {
              label: isCom ? "Compromiso registrado" : "Cobro registrado",
              value: `${sug.targetTitle} (${formatMoney(sug.targetAmountCents)})`,
            },
            {
              label: "Movimiento en Belo",
              value: `${sug.transactionTitle} (${formatMoney(sug.transactionAmountCents)})`,
            },
          ],
          actionLabel: isCom
            ? "Sí, marcar compromiso como pagado"
            : "Sí, marcar cobro como acreditado",
          onAction: () => {
            if (isCom) {
              const found = state.commitments.find(
                (c) => c.id === sug.targetId
              );
              dispatch({
                type: "UPDATE_COMMITMENT_STATUS",
                id: sug.targetId,
                status: "paid",
              });
              if (!isDemo && found) {
                void beloClient
                  .saveObligation({
                    kind: "commitment",
                    action: "mark_paid",
                    commitment: found,
                  })
                  .catch(() => {});
              }
            } else {
              const found = state.incomes.find((i) => i.id === sug.targetId);
              dispatch({
                type: "UPDATE_INCOME_STATUS",
                id: sug.targetId,
                status: "credited",
              });
              if (!isDemo && found) {
                void beloClient
                  .saveObligation({
                    kind: "income",
                    action: "mark_credited",
                    income: found,
                  })
                  .catch(() => {});
              }
            }
          },
          secondaryActionLabel: "No es este movimiento",
          onSecondaryAction: () => {
            dispatch({ type: "DISMISS_RECONCILIATION", matchId: sug.id });
            if (!isDemo) {
              void beloClient
                .saveObligation({ dismissMatchId: sug.id })
                .catch(() => {});
            }
          },
        });
        break;
      }
      case "offer":
        setActiveSheet("offer");
        break;
    }
  };

  return (
    <Screen
      header={
        <ScreenHeader
          title="CardOps."
          isDemo={isDemo}
          liveHealth={state.dataHealth}
          onPressDemo={() => setActiveSheet("demoControls")}
          onPressLive={() => {
            void refreshLiveContext();
          }}
          onPressNotifications={() => router.push("/notificaciones")}
          onPressSettings={() => router.push("/preferencias")}
          hasUnreadNotifications={unreadCount > 0}
        />
      }
    >
      {state.dataHealth === "loading" ? (
        <HomeSkeleton />
      ) : (
        <>
          {state.dataHealth === "error" ? (
            <View style={styles.section}>
              <StateView
                kind="error"
                title={
                  !isDemo ? "No pudimos consultar Belo" : "Sin conexión en demo"
                }
                description={state.lastUpdatedLabel}
                actionLabel="Reintentar"
                onAction={() => {
                  if (!isDemo) {
                    void refreshLiveContext();
                  } else {
                    dispatch({ type: "SET_DATA_HEALTH", health: "ready" });
                  }
                }}
              />
            </View>
          ) : null}

          <HeroBalance
            label={
              state.dataHealth === "stale"
                ? "Saldo libre estimado"
                : "Disponible para gastar"
            }
            amountCents={availableCents}
            actionLabel="Ver desglose ›"
            onPressAction={() => setActiveSheet("breakdown")}
            segments={liquiditySegments}
            contextNote={yieldNote}
            staleNote={
              state.dataHealth === "stale" ? state.lastUpdatedLabel : undefined
            }
          />

          <View style={styles.quickActionsRow}>
            {QUICK_ACTIONS.map((act) => (
              <Pressable
                key={act.kind}
                testID={`quick-action-${act.kind}`}
                onPress={() => setQuickOp(act.kind)}
                accessibilityRole="button"
                accessibilityLabel={act.label}
                style={({ pressed }) => [
                  styles.quickActionBtn,
                  {
                    backgroundColor: colors.surface,
                    borderColor: colors.cardBorder,
                  },
                  mode === "light" ? elevation.cardShadow : undefined,
                  pressed && { opacity: 0.82 },
                ]}
              >
                <View
                  style={[
                    styles.quickIconWrap,
                    { backgroundColor: colors.iconNeutralBg },
                  ]}
                >
                  <AppIcon
                    name={act.icon}
                    size={18}
                    color={colors.iconNeutralFg}
                  />
                </View>
                <AppText role="compactButton" numberOfLines={1}>
                  {act.label}
                </AppText>
              </Pressable>
            ))}
          </View>

          <View
            style={
              activeGoals.length > 0 ? styles.section : styles.lastSection
            }
          >
            <View style={styles.sectionHead}>
              <AppText role="sectionLabel" tone="sectionCanvas">
                Para ti, hoy
              </AppText>
            </View>

            {priorities.length > 0 ? (
              <ListGroup>
                {priorities.map((item) => (
                  <ListRow
                    key={item.id}
                    testID={item.testID}
                    icon={item.icon}
                    iconTone={item.iconTone}
                    merchant={item.merchant}
                    title={item.title}
                    subtitle={item.subtitle}
                    rightBottom={item.actionLabel}
                    rightBottomTone={item.actionTone}
                    onPress={() => handlePriorityPress(item)}
                  />
                ))}
              </ListGroup>
            ) : state.dataHealth === "ready" ? (
              <ListGroup>
                <ListRow
                  icon="check"
                  iconTone="positive"
                  title="Todo al día"
                  subtitle="No tienes asuntos pendientes ni alertas por revisar."
                  showChevron={false}
                />
              </ListGroup>
            ) : null}
          </View>

          {activeGoals.length > 0 ? (
            <View style={styles.lastSection}>
              <View style={styles.sectionHead}>
                <AppText role="sectionLabel" tone="sectionCanvas">
                  {activeGoals.length === 1 ? "Tu meta" : "Tus metas"}
                </AppText>
                <ActionButton
                  label="Ver metas ›"
                  variant="link"
                  onPress={() => router.push("/(tabs)/metas")}
                  testID="goal-detail-link"
                />
              </View>

              <View style={styles.goalsStack}>
                {activeGoals.map((g, idx) => (
                  <GoalCard
                    key={g.id}
                    testID={idx === 0 ? "home-goal-card" : `home-goal-${g.id}`}
                    title={g.title}
                    category={g.category}
                    reservedCents={g.reservedCents}
                    targetCents={g.targetCents}
                    percentLabel={formatGoalPercent(
                      g.reservedCents,
                      g.targetCents
                    )}
                    exactRatio={computeGoalExactRatio(
                      g.reservedCents,
                      g.targetCents
                    )}
                    onPress={() => {
                      dispatch({ type: "SELECT_ACTIVE_GOAL", goalId: g.id });
                      router.push("/intencion");
                    }}
                  />
                ))}
              </View>
            </View>
          ) : null}
        </>
      )}

      <HomeSheets
        activeSheet={activeSheet}
        onClose={() => setActiveSheet(null)}
        state={state}
        dispatch={dispatch}
      />

      <QuickOperationSheet
        kind={quickOp}
        onClose={() => setQuickOp(null)}
        state={state}
        dispatch={dispatch}
        onProposalReady={() => setContributionOpen(true)}
        onAskAgent={(prompt) =>
          router.push({
            pathname: "/(tabs)/agente",
            params: { prompt },
          })
        }
      />

      <ContributionSheet
        visible={contributionOpen}
        onClose={() => setContributionOpen(false)}
        state={state}
        dispatch={dispatch}
        onOpenGoal={() => router.push("/(tabs)/metas")}
        onOpenHistory={() => router.push("/(tabs)/movimientos")}
      />

      <ItemDetailSheet
        item={reconciliationDetail}
        onClose={() => setReconciliationDetail(null)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  quickActionsRow: {
    flexDirection: "row",
    gap: spacing.s3,
    marginBottom: spacing.s8,
  },
  quickActionBtn: {
    flex: 1,
    minHeight: 74,
    borderRadius: radii.card,
    borderWidth: 1,
    paddingVertical: spacing.s3,
    paddingHorizontal: spacing.s2,
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.s2,
  },
  quickIconWrap: {
    width: metrics.iconCircleSize,
    height: metrics.iconCircleSize,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
  },
  section: {
    marginBottom: spacing.s8,
  },
  lastSection: {
    marginBottom: 0,
  },
  sectionHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    minHeight: 28,
    marginBottom: spacing.s3,
  },
  goalsStack: {
    gap: spacing.s3,
  },
});

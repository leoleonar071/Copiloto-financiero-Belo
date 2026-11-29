import React, { useState } from "react";
import { StyleSheet, View } from "react-native";
import { useRouter } from "expo-router";
import { ContributionSheet } from "@/src/components/finance/ContributionSheet";
import { GoalCard } from "@/src/components/finance/GoalCard";
import { GuidedGoalSheet } from "@/src/components/finance/GuidedGoalSheet";
import {
  HomeSheetKind,
  HomeSheets,
} from "@/src/components/finance/HomeSheets";
import {
  DetailSheetItem,
  ItemDetailSheet,
} from "@/src/components/finance/ItemDetailSheet";
import { ActionButton } from "@/src/components/ui/ActionButton";
import { AppText } from "@/src/components/ui/AppText";
import { ListGroup, ListRow } from "@/src/components/ui/ListGroup";
import { Screen } from "@/src/components/ui/Screen";
import { ScreenHeader } from "@/src/components/ui/ScreenHeader";
import { StateView } from "@/src/components/ui/StateView";
import { useDemo } from "@/src/demo/DemoContext";
import {
  computeGoalExactRatio,
  formatGoalPercent,
  formatMoney,
} from "@/src/demo/format";
import { buildGoalFromDraft } from "@/src/demo/reducer";
import {
  getActiveGoals,
  getArchivedGoals,
  getUnreadNotificationsCount,
} from "@/src/demo/selectors";
import type { GoalDraftProposal } from "@/src/demo/types";
import { beloClient } from "@/src/services/beloClient";
import { spacing } from "@/src/theme/tokens";

/**
 * Screen 03 — Metas (Agentic Goal Workspaces).
 * - Uses GuidedGoalSheet (Antigravity Plan-Mode UX): 1 conversational input bar ->
 *   3 calibrated options (1 Recommended + 2 alternatives + Custom) -> Curated GoalDraftCard.
 * - Syncs confirmed goals to Durable Object SQLite in Belo Live.
 */
export default function MetasScreen() {
  const router = useRouter();
  const { state, dispatch, refreshLiveContext } = useDemo();

  const [activeSheet, setActiveSheet] = useState<HomeSheetKind>(null);
  const [contributionOpen, setContributionOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [showArchived, setShowArchived] = useState(false);
  const [archivedDetail, setArchivedDetail] = useState<DetailSheetItem | null>(
    null
  );

  const isDemo = state.dataSourceMode === "demo";
  const activeGoals = getActiveGoals(state);
  const archivedGoals = getArchivedGoals(state);
  const unreadCount = getUnreadNotificationsCount(state);

  const handleOpenGoal = (goalId: string) => {
    dispatch({ type: "SELECT_ACTIVE_GOAL", goalId });
    router.push("/intencion");
  };

  const handleConfirmGuidedDraft = async (draft: GoalDraftProposal) => {
    const goalId = draft.goalId ?? `goal-${Date.now()}`;
    const enrichedDraft: GoalDraftProposal = {
      ...draft,
      mode: "create",
      goalId,
    };

    const newGoal = buildGoalFromDraft(
      enrichedDraft,
      undefined,
      state.dataSourceMode
    );

    dispatch({
      type: "APPLY_GOAL_DRAFT",
      draft: enrichedDraft,
    });

    setCreateOpen(false);

    if (!isDemo) {
      try {
        const saved = await beloClient.saveGoal({
          action: "upsert",
          goal: newGoal,
        });
        dispatch({
          type: "SYNC_SAVED_GOALS",
          goals: saved.goals,
          activeGoal: saved.goal,
        });
      } catch {
        // Local goal preserved if offline
      }
    }
  };

  return (
    <Screen
      header={
        <ScreenHeader
          title={
            activeGoals.length > 0 ? `Metas (${activeGoals.length})` : "Metas"
          }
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
      <View style={styles.section}>
        <View style={styles.sectionHead}>
          <AppText role="sectionLabel" tone="sectionCanvas">
            {activeGoals.length <= 1 ? "Mi objetivo" : "Mis objetivos"}
          </AppText>
          <ActionButton
            label="+ Nueva"
            variant="compact"
            onPress={() => setCreateOpen(true)}
          />
        </View>

        {activeGoals.length === 0 ? (
          <StateView
            kind="empty"
            title="¿Qué quieres conseguir?"
            description="Cuéntale tu idea en una frase al asistente: evaluará tu saldo libre, compromisos y opciones realistas antes de crearla."
            actionLabel="Planificar una meta"
            onAction={() => setCreateOpen(true)}
          />
        ) : (
          <View style={styles.goalsStack}>
            {activeGoals.map((g) => {
              const isPaused = g.searchState === "paused";
              const remaining = Math.max(0, g.targetCents - g.reservedCents);
              return (
                <GoalCard
                  key={g.id}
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
                  footerLeft={`Plazo: ${g.deadlineMonths} ${g.deadlineMonths === 1 ? "mes" : "meses"} · Faltan ${formatMoney(remaining)}`}
                  footerRight={isPaused ? "Pausada" : "Abrir espacio ›"}
                  onPress={() => handleOpenGoal(g.id)}
                />
              );
            })}
          </View>
        )}

        {archivedGoals.length > 0 ? (
          <View style={styles.archivedWrap}>
            <ActionButton
              label={
                showArchived
                  ? "Ocultar archivadas"
                  : `Metas archivadas (${archivedGoals.length})`
              }
              variant="link"
              onPress={() => setShowArchived((prev) => !prev)}
            />
            {showArchived ? (
              <View style={styles.archivedList}>
                <ListGroup>
                  {archivedGoals.map((ag) => (
                    <ListRow
                      key={ag.id}
                      icon="goals"
                      iconTone="neutral"
                      title={ag.title}
                      subtitle={`Objetivo ${formatMoney(ag.targetCents)} · Archivada`}
                      rightBottom="Opciones ›"
                      rightBottomTone="muted"
                      onPress={() =>
                        setArchivedDetail({
                          kicker: `META ARCHIVADA · ${isDemo ? "DEMO" : "BELO LIVE"}`,
                          title: ag.title,
                          subtitle: ag.specsSummary,
                          amountLabel: formatMoney(ag.targetCents),
                          statusLabel: "Archivada",
                          statusTone: "muted",
                          note: "Puedes reactivar esta meta para retomar su seguimiento o eliminarla definitivamente.",
                          details: [
                            { label: "Objetivo", value: formatMoney(ag.targetCents) },
                            { label: "Plazo", value: `${ag.deadlineMonths} meses` },
                          ],
                          actionLabel: "Reactivar meta",
                          onAction: () => {
                            const reactivated = {
                              ...ag,
                              searchState: "active" as const,
                              nextSearchLabel: "Planificación activa",
                            };
                            dispatch({
                              type: "APPLY_GOAL_DRAFT",
                              draft: {
                                id: `reactivate-${ag.id}`,
                                mode: "update",
                                goalId: ag.id,
                                title: ag.title,
                                category: ag.category ?? "purchase",
                                targetCents: ag.targetCents,
                                ceilingCents: ag.ceilingCents,
                                deadlineMonths: ag.deadlineMonths,
                                brand: ag.brand,
                                brandStrict: ag.brandStrict,
                                specsSummary: ag.specsSummary,
                                market: ag.market,
                              },
                            });
                            if (!isDemo) {
                              void beloClient
                                .saveGoal({ action: "upsert", goal: reactivated })
                                .catch(() => {});
                            }
                          },
                          secondaryActionLabel: "Eliminar definitivamente",
                          onSecondaryAction: () => {
                            dispatch({ type: "DELETE_GOAL", goalId: ag.id });
                            if (!isDemo) {
                              void beloClient
                                .saveGoal({ action: "delete", goal: ag })
                                .catch(() => {});
                            }
                          },
                        })
                      }
                    />
                  ))}
                </ListGroup>
              </View>
            ) : null}
          </View>
        ) : null}
      </View>

      <View style={isDemo ? styles.section : styles.lastSection}>
        <View style={styles.sectionHead}>
          <AppText role="sectionLabel" tone="sectionCanvas">
            Alcancías Belo (solo lectura)
          </AppText>
        </View>
        <ListGroup>
          {state.vaults.length > 0 ? (
            state.vaults.map((vault) => (
              <ListRow
                key={vault.id}
                icon="lock"
                iconTone="positive"
                title={vault.name}
                subtitle={`${vault.currency}${vault.yieldRatePercent > 0 ? ` · ${vault.yieldRatePercent}% anual` : ""} · Custodia en Belo`}
                rightTop={formatMoney(vault.balanceCents)}
                rightBottom="Solo lectura"
                rightBottomTone="muted"
                showChevron={false}
              />
            ))
          ) : (
            <ListRow
              icon="lock"
              iconTone="neutral"
              title="Sin alcancías creadas en Belo"
              subtitle="Las alcancías que crees en tu app de Belo se reflejarán aquí en modo lectura."
              rightBottom="Solo lectura"
              rightBottomTone="muted"
              showChevron={false}
            />
          )}
        </ListGroup>
      </View>

      {isDemo ? (
        <View style={styles.lastSection}>
          <View style={styles.sectionHead}>
            <AppText role="sectionLabel" tone="sectionCanvas">
              Optimización recurrente
            </AppText>
          </View>
          <ListGroup>
            <ListRow
              icon="repeat"
              iconTone="neutral"
              title="Alternativas en suscripciones"
              subtitle="Comparar planes anuales o escalonados (Savings Scout)"
              onPress={() =>
                router.push({
                  pathname: "/comparacion/[id]",
                  params: { id: state.planComparisonVariant },
                })
              }
            />
          </ListGroup>
        </View>
      ) : null}

      <GuidedGoalSheet
        visible={createOpen}
        onClose={() => setCreateOpen(false)}
        state={state}
        onConfirmDraft={handleConfirmGuidedDraft}
      />

      <HomeSheets
        activeSheet={activeSheet}
        onClose={() => setActiveSheet(null)}
        state={state}
        dispatch={dispatch}
      />

      <ContributionSheet
        visible={contributionOpen}
        onClose={() => setContributionOpen(false)}
        state={state}
        dispatch={dispatch}
        onOpenGoal={() => {}}
        onOpenHistory={() => router.push("/(tabs)/movimientos")}
      />

      <ItemDetailSheet
        item={archivedDetail}
        onClose={() => setArchivedDetail(null)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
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
  archivedWrap: {
    marginTop: spacing.s3,
    alignItems: "flex-start",
  },
  archivedList: {
    width: "100%",
    marginTop: spacing.s2,
  },
});

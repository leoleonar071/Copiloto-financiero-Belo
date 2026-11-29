import React, { useEffect, useRef, useState } from "react";
import {
  KeyboardAvoidingView,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  type ScrollViewInstance,
  StyleSheet,
  TextInput,
  View,
} from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { AgentComposer } from "@/src/components/finance/AgentComposer";
import { ContributionSheet } from "@/src/components/finance/ContributionSheet";
import { GoalCard } from "@/src/components/finance/GoalCard";
import { GoalDraftCard } from "@/src/components/finance/GoalDraftCard";
import {
  AgentBubble,
  renderAgentBlocks,
} from "@/src/components/finance/MessageBlocks";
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
import { DecisionSheet } from "@/src/components/ui/DecisionSheet";
import { IconCircle } from "@/src/components/ui/IconCircle";
import { ListGroup, ListRow } from "@/src/components/ui/ListGroup";
import { ScreenHeader } from "@/src/components/ui/ScreenHeader";
import { SegmentedTabs } from "@/src/components/ui/SegmentedTabs";
import { useDemo } from "@/src/demo/DemoContext";
import {
  computeGoalExactRatio,
  formatGoalPercent,
  formatMoney,
} from "@/src/demo/format";
import { resolveMerchantBrand } from "@/src/demo/merchants";
import { buildGoalFromDraft } from "@/src/demo/reducer";
import {
  getAvailableCents,
  getDiscardedOffers,
  getEssentialCommitmentsCents,
  getOfferGapCents,
  getPrimaryCompatibleOffer,
} from "@/src/demo/selectors";
import type { GoalCategory, GoalDraftProposal } from "@/src/demo/types";
import { beloClient } from "@/src/services/beloClient";
import { useTheme, useThemeTokens } from "@/src/theme/ThemeProvider";
import { metrics, radii, spacing } from "@/src/theme/tokens";
import { TYPOGRAPHY } from "@/src/theme/typography";
import { goBackOrFallback } from "@/src/utils/navigation";

/**
 * Secondary Screen — Detalle inteligente de meta (Smart Goal Workspace).
 * - Uses isolated, persistent per-goal conversation threads (`state.goalThreads[goal.id]`).
 * - Sends structured `contextScope: { kind: "goal", goalId }` to backend orchestrator.
 * - Renders inline confirmation cards (`GoalDraftCard`, `proposal_preview`, `offer_preview`)
 *   and displays live web offers with store provenance and external links.
 */
export default function IntencionScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { isDark } = useTheme();
  const { colors, elevation, mode } = useThemeTokens();
  const { state, dispatch } = useDemo();
  const scrollRef = useRef<ScrollViewInstance>(null);
  const stateRef = useRef(state);
  stateRef.current = state;

  const goal = state.goal;
  const category: GoalCategory = goal.category ?? "purchase";
  const isDemo = state.dataSourceMode === "demo";
  const isLive = !isDemo;
  const modeTag = isLive ? "BELO LIVE" : "DEMO";
  const isPaused = goal.searchState === "paused";

  const goalMessages = state.goalThreads[goal.id] ?? [];

  const [editSheetOpen, setEditSheetOpen] = useState(false);
  const [activeSheet, setActiveSheet] = useState<HomeSheetKind>(null);
  const [quickOp, setQuickOp] = useState<QuickOperationKind>(null);
  const [contributionOpen, setContributionOpen] = useState(false);
  const [detailItem, setDetailItem] = useState<DetailSheetItem | null>(null);
  const [showDiscarded, setShowDiscarded] = useState(false);
  const [isHunting, setIsHunting] = useState(false);

  const [composerText, setComposerText] = useState("");
  const [isAskingGoalAgent, setIsAskingGoalAgent] = useState(false);

  // Editable form state inside Options/Edit Sheet
  const [titleInput, setTitleInput] = useState(goal.title);
  const [brandInput, setBrandInput] = useState(goal.brand);
  const [specsInput, setSpecsInput] = useState(goal.specsSummary);
  const [brandStrict, setBrandStrict] = useState(goal.brandStrict);
  const [targetUsd, setTargetUsd] = useState(
    String(Math.round(goal.targetCents / 100))
  );
  const [ceilingUsd, setCeilingUsd] = useState(
    String(Math.round(goal.ceilingCents / 100))
  );
  const [deadlineMonths, setDeadlineMonths] = useState(
    String(goal.deadlineMonths)
  );

  useEffect(() => {
    setTitleInput(goal.title);
    setBrandInput(goal.brand);
    setSpecsInput(goal.specsSummary);
    setBrandStrict(goal.brandStrict);
    setTargetUsd(String(Math.round(goal.targetCents / 100)));
    setCeilingUsd(String(Math.round(goal.ceilingCents / 100)));
    setDeadlineMonths(String(goal.deadlineMonths));
    // Intentionally resets editable fields only when switching active goal ID.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [goal.id]);

  const availableCents = getAvailableCents(state);
  const essentialCents = getEssentialCommitmentsCents(state);
  const remainingCents = Math.max(0, goal.targetCents - goal.reservedCents);
  const monthlyPaceCents = Math.ceil(
    remainingCents / Math.max(1, goal.deadlineMonths)
  );

  const compatibleOffer =
    category === "purchase" ? getPrimaryCompatibleOffer(state) : undefined;
  const compatibleOffersList =
    category === "purchase"
      ? state.offers.filter((o) => o.validity === "compatible").slice(0, 3)
      : [];
  const discardedOffers =
    category === "purchase" ? getDiscardedOffers(state) : [];

  const handleSearchAlternatives = async () => {
    if (!isLive) {
      dispatch({
        type: "RUN_GOAL_SEARCH",
        mode: state.searchStatus === "found" ? "no_changes" : "found",
      });
      return;
    }
    setIsHunting(true);
    try {
      const res = await beloClient.huntGoalOffers({
        goal,
        query: goal.title,
        state,
      });
      dispatch({ type: "APPLY_GOAL_HUNT_RESULT", payload: res });
    } catch {
      // Preserve existing state if offline
    } finally {
      setIsHunting(false);
    }
  };

  const handleSaveGoalEdits = async () => {
    const parsedTarget = Math.max(1, Number(targetUsd) || 850);
    const parsedCeiling = Math.max(
      parsedTarget,
      Number(ceilingUsd) || Math.round(parsedTarget * 1.15)
    );
    const parsedDeadline = Math.max(1, Math.round(Number(deadlineMonths) || 3));

    const updatedGoal = {
      ...goal,
      title: titleInput.trim() || goal.title,
      brand: brandInput.trim(),
      specsSummary: specsInput.trim() || goal.specsSummary,
      brandStrict,
      targetCents: Math.round(parsedTarget * 100),
      ceilingCents: Math.round(parsedCeiling * 100),
      deadlineMonths: parsedDeadline,
      searchState: "active" as const,
    };

    dispatch({
      type: "UPDATE_GOAL_INTENT",
      patch: {
        title: updatedGoal.title,
        brand: updatedGoal.brand,
        specsSummary: updatedGoal.specsSummary,
        brandStrict: updatedGoal.brandStrict,
        targetCents: updatedGoal.targetCents,
        ceilingCents: updatedGoal.ceilingCents,
        deadlineMonths: updatedGoal.deadlineMonths,
      },
    });
    setEditSheetOpen(false);

    if (isLive) {
      try {
        await beloClient.saveGoal({ action: "upsert", goal: updatedGoal });
        if (category === "purchase") {
          const res = await beloClient.huntGoalOffers({
            goal: updatedGoal,
            query: updatedGoal.title,
            state: { ...state, goal: updatedGoal },
          });
          dispatch({ type: "APPLY_GOAL_HUNT_RESULT", payload: res });
        }
      } catch {
        // Local edit preserved
      }
    }
  };

  const handleConfirmGoalDraftInWorkspace = async (
    draft: GoalDraftProposal,
    messageId: string
  ) => {
    const builtGoal = buildGoalFromDraft(draft, goal, state.dataSourceMode);
    dispatch({
      type: "APPLY_GOAL_DRAFT",
      draft: { ...draft, goalId: goal.id },
      messageId,
      goalThreadId: goal.id,
    });

    if (isLive) {
      try {
        const saved = await beloClient.saveGoal({
          action: draft.mode === "archive" ? "archive" : "upsert",
          goal: builtGoal,
        });
        dispatch({
          type: "SYNC_SAVED_GOALS",
          goals: saved.goals,
          activeGoal: saved.goal,
        });
      } catch {
        // Local update preserved
      }
    }

    if (draft.mode === "archive") {
      router.replace("/(tabs)/metas");
    }
  };

  const askGoalAgent = async (rawPrompt?: string) => {
    const userQuestion = (rawPrompt ?? composerText).trim();
    if (!userQuestion || isAskingGoalAgent) return;
    if (!rawPrompt) setComposerText("");

    if (isDemo) {
      dispatch({
        type: "SEND_GOAL_DEMO_MESSAGE",
        goalId: goal.id,
        text: userQuestion,
      });
      setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 80);
      return;
    }

    setIsAskingGoalAgent(true);
    dispatch({
      type: "APPEND_GOAL_USER_MESSAGE",
      goalId: goal.id,
      text: userQuestion,
    });
    setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 80);

    try {
      const res = await beloClient.sendAgentChat({
        message: userQuestion,
        state: stateRef.current,
        contextScope: { kind: "goal", goalId: goal.id },
      });
      dispatch({
        type: "RECEIVE_GOAL_AGENT_REPLY",
        goalId: goal.id,
        response: res,
      });
    } catch (err) {
      dispatch({
        type: "RECEIVE_GOAL_AGENT_REPLY",
        goalId: goal.id,
        response: {
          ok: true,
          replyText:
            err instanceof Error
              ? err.message
              : "No pude consultar al agente en este momento.",
        },
      });
    } finally {
      setIsAskingGoalAgent(false);
      setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 100);
    }
  };

  const hasPendingProposal = Boolean(
    state.activeProposal &&
      (state.activeProposal.status === "pendingApproval" ||
        state.activeProposal.status === "awaiting_2fa")
  );

  const protagonistCta = hasPendingProposal
    ? {
        label:
          state.activeProposal?.status === "awaiting_2fa"
            ? "Confirmar aprobación 2FA"
            : "Revisar operación preparada",
        onPress: () => setContributionOpen(true),
      }
    : category === "purchase" && !compatibleOffer
      ? {
          label: isHunting
            ? "Buscando ofertas reales en la web…"
            : "Buscar ofertas reales",
          onPress: () => {
            void handleSearchAlternatives();
          },
        }
      : availableCents > 0
        ? {
            label: "Proteger ahorro con Swap",
            onPress: () => setQuickOp("swap"),
          }
        : {
            label: "Crear plan de ahorro mensual",
            onPress: () => {
              void askGoalAgent(
                "Ármame un plan de ahorro realista según mi liquidez libre actual."
              );
            },
          };

  const smartActions: {
    icon: AppIconName;
    title: string;
    subtitle: string;
    onPress: () => void;
  }[] =
    category === "purchase"
      ? [
          {
            icon: "tag",
            title: isHunting
              ? "Consultando precios actuales…"
              : "Buscar ofertas en vivo",
            subtitle: `${goal.specsSummary} · Tope ${formatMoney(goal.ceilingCents)}`,
            onPress: () => {
              void handleSearchAlternatives();
            },
          },
          {
            icon: "trendingUp",
            title: "Optimizar ritmo de ahorro",
            subtitle: `Meta actual: ${formatMoney(monthlyPaceCents)}/mes durante ${goal.deadlineMonths} meses`,
            onPress: () => {
              void askGoalAgent(
                "¿Cómo puedo optimizar el ahorro mensual o el plazo para esta compra?"
              );
            },
          },
          {
            icon: "arrowLeftRight",
            title: "Evaluar conversión a USDT",
            subtitle:
              availableCents > 0
                ? `Tienes ${formatMoney(availableCents)} libres para resguardar`
                : "Simular cuánto resguardar cuando ingrese liquidez",
            onPress: () => {
              if (availableCents > 0) {
                setQuickOp("swap");
              } else {
                void askGoalAgent(
                  "Hoy tengo poco saldo libre. ¿Cómo me recomiendas organizar esta meta sin comprometer mi liquidez?"
                );
              }
            },
          },
        ]
      : category === "travel"
        ? [
            {
              icon: "flag",
              title: "Estimar presupuesto del viaje",
              subtitle: "Desglosar alojamiento, traslados y gastos diarios",
              onPress: () => {
                void askGoalAgent(
                  "Ayúdame a desglosar el presupuesto de este viaje por categorías y moneda del destino."
                );
              },
            },
            {
              icon: "clock",
              title: "Proponer posponer 1 mes",
              subtitle: `Bajaría tu esfuerzo a ${formatMoney(Math.ceil(remainingCents / (goal.deadlineMonths + 1)))}/mes`,
              onPress: () => {
                void askGoalAgent(
                  `Quiero posponer esta meta a ${goal.deadlineMonths + 1} meses.`
                );
              },
            },
            {
              icon: "zap",
              title: "Evaluar medio de pago (USDT / Pix)",
              subtitle: "Revisar rieles disponibles en Belo para tu destino",
              onPress: () => {
                void askGoalAgent(
                  "¿Qué riel de pago en Belo (Pix o USDT) me conviene preparar para este viaje?"
                );
              },
            },
          ]
        : category === "emergency"
          ? [
              {
                icon: "shieldCheck",
                title: "Calcular fondo recomendado",
                subtitle:
                  essentialCents > 0
                    ? `Referencia de 3 meses esenciales: ${formatMoney(essentialCents * 3)}`
                    : "Estimar 3 meses de gastos fijos esenciales",
                onPress: () => {
                  void askGoalAgent(
                    "Calcula cuánto debería tener en mi fondo de emergencia según mis gastos esenciales."
                  );
                },
              },
              {
                icon: "trendingUp",
                title: "Crear plan de ahorro gradual",
                subtitle: `Aporte sugerido: ${formatMoney(monthlyPaceCents)}/mes`,
                onPress: () => {
                  void askGoalAgent(
                    "Propón un plan gradual para completar mi fondo de emergencia sin quedar ajustado."
                  );
                },
              },
              {
                icon: "lock",
                title: "Revisar protección de reserva",
                subtitle: `Piso intocable actual: ${formatMoney(state.reserve.amountCents)}`,
                onPress: () => router.push("/preferencias"),
              },
            ]
          : [
              {
                icon: "trendingUp",
                title: "Calcular plan de ahorro",
                subtitle: `${formatMoney(monthlyPaceCents)}/mes durante ${goal.deadlineMonths} meses`,
                onPress: () => {
                  void askGoalAgent(
                    "Ayúdame a estructurar un plan mensual para alcanzar este objetivo."
                  );
                },
              },
              {
                icon: "clock",
                title: "Proponer cambio de plazo",
                subtitle: "Ajustar meses según tu capacidad de ahorro",
                onPress: () => {
                  void askGoalAgent(
                    ` Evalúa pasar el plazo de esta meta a ${goal.deadlineMonths + 1} meses.`
                  );
                },
              },
              {
                icon: "arrowLeftRight",
                title: "Evaluar conversión a USDT",
                subtitle: `Disponible libre: ${formatMoney(availableCents)}`,
                onPress: () => setQuickOp("swap"),
              },
            ];

  const optionsRightBtn = (
    <Pressable
      onPress={() => setEditSheetOpen(true)}
      accessibilityRole="button"
      accessibilityLabel="Editar u organizar meta"
      style={({ pressed }) => [
        styles.headerBtn,
        pressed && { opacity: 0.72 },
      ]}
    >
      <AppIcon name="settings" size={19} color={colors.meta} />
    </Pressable>
  );

  return (
    <View style={[styles.root, { backgroundColor: colors.canvas }]}>
      <StatusBar style={isDark ? "light" : "dark"} />
      <KeyboardAvoidingView
        style={styles.constrained}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        keyboardVerticalOffset={Platform.OS === "ios" ? 12 : 0}
      >
        <View
          style={[
            styles.headerPad,
            { paddingTop: Math.max(insets.top, spacing.s3) },
          ]}
        >
          <ScreenHeader
            title={goal.title}
            isDemo={isDemo}
            liveHealth={state.dataHealth}
            onPressBack={() => goBackOrFallback(router, "/(tabs)/metas")}
            extraRight={optionsRightBtn}
          />
        </View>

        <ScrollView
          ref={scrollRef}
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.section}>
            <GoalCard
              title={goal.title}
              category={category}
              reservedCents={goal.reservedCents}
              targetCents={goal.targetCents}
              percentLabel={formatGoalPercent(
                goal.reservedCents,
                goal.targetCents
              )}
              exactRatio={computeGoalExactRatio(
                goal.reservedCents,
                goal.targetCents
              )}
              footerLeft={`Faltan ${formatMoney(remainingCents)} · Plazo: ${goal.deadlineMonths} ${goal.deadlineMonths === 1 ? "mes" : "meses"}`}
              footerRight={isPaused ? "Pausada" : `${formatMoney(monthlyPaceCents)}/mes`}
            />

            <View style={styles.protagonistWrap}>
              <ActionButton
                label={protagonistCta.label}
                variant="confirm"
                onPress={protagonistCta.onPress}
              />
            </View>
          </View>

          <View style={styles.section}>
            <View style={styles.sectionHead}>
              <AppText role="sectionLabel" tone="sectionCanvas">
                Te ayudo a conseguirlo
              </AppText>
            </View>
            <ListGroup>
              {smartActions.map((act) => (
                <ListRow
                  key={act.title}
                  icon={act.icon}
                  iconTone="neutral"
                  title={act.title}
                  subtitle={act.subtitle}
                  onPress={act.onPress}
                />
              ))}
            </ListGroup>
          </View>

          {category === "purchase" &&
          (compatibleOffersList.length > 0 || discardedOffers.length > 0) ? (
            <View style={styles.section}>
              <View style={styles.sectionHead}>
                <AppText role="sectionLabel" tone="sectionCanvas">
                  Alternativas encontradas
                </AppText>
                {compatibleOffer?.searchSource === "serper_live" ||
                compatibleOffer?.searchSource === "browser_verified" ? (
                  <AppText role="rowMetadata" tone="positive">
                    Web en vivo
                  </AppText>
                ) : null}
              </View>

              {compatibleOffersList.length > 0 ? (
                <ListGroup>
                  {compatibleOffersList.map((off, idx) => {
                    const gap = getOfferGapCents(state, off, true);
                    return (
                      <ListRow
                        key={off.id}
                        icon="tag"
                        merchant={resolveMerchantBrand(off.title)}
                        iconTone="positive"
                        title={off.title}
                        subtitle={`${off.merchantLabel} · ${off.specsLabel}`}
                        rightTop={
                          off.totalCents !== null
                            ? formatMoney(off.totalCents)
                            : "Por verificar"
                        }
                        rightBottom={
                          off.totalCents !== null &&
                          off.totalCents < goal.targetCents
                            ? `Ahorras ${formatMoney(goal.targetCents - off.totalCents)}`
                            : gap && gap > 0
                              ? `Brecha ${formatMoney(gap)}`
                              : "Compatible"
                        }
                        rightBottomTone="positive"
                        onPress={() => {
                          if (idx === 0) {
                            setActiveSheet("offer");
                          } else {
                            setDetailItem({
                              kicker: `ALTERNATIVA COMPATIBLE · ${modeTag}`,
                              title: off.title,
                              subtitle: `${off.merchantLabel} · ${off.foundAtLabel}`,
                              amountLabel:
                                off.totalCents !== null
                                  ? formatMoney(off.totalCents)
                                  : undefined,
                              statusLabel: "Compatible",
                              statusTone: "positive",
                              note: off.conditionNote,
                              details: [
                                { label: "Tienda", value: off.merchantLabel },
                                ...(off.priceNativeLabel
                                  ? [
                                      {
                                        label: "Precio en tienda",
                                        value: off.priceNativeLabel,
                                      },
                                    ]
                                  : []),
                                { label: "Detalle", value: off.specsLabel },
                              ],
                              actionLabel:
                                off.totalCents !== null &&
                                off.totalCents < goal.targetCents
                                  ? `Actualizar meta a ${formatMoney(off.totalCents)}`
                                  : undefined,
                              onAction:
                                off.totalCents !== null &&
                                off.totalCents < goal.targetCents
                                  ? () => {
                                      dispatch({
                                        type: "UPDATE_GOAL_INTENT",
                                        patch: { targetCents: off.totalCents! },
                                      });
                                    }
                                  : undefined,
                              secondaryActionLabel: off.sourceUrl
                                ? "Ver publicación en tienda ↗"
                                : undefined,
                              onSecondaryAction: off.sourceUrl
                                ? () => {
                                    void Linking.openURL(off.sourceUrl!);
                                  }
                                : undefined,
                            });
                          }
                        }}
                      />
                    );
                  })}
                </ListGroup>
              ) : (
                <ListGroup>
                  <ListRow
                    icon="info"
                    iconTone="neutral"
                    title="No encontramos alternativas dentro de tus criterios."
                    subtitle="Puedes flexibilizar la marca o ajustar el presupuesto máximo."
                    rightBottom="Ajustar"
                    rightBottomTone="positive"
                    onPress={() => setEditSheetOpen(true)}
                  />
                </ListGroup>
              )}

              {discardedOffers.length > 0 ? (
                <View style={styles.inlineLink}>
                  <ActionButton
                    label={
                      showDiscarded
                        ? "Ocultar descartadas"
                        : `Ver descartadas por tus filtros (${discardedOffers.length})`
                    }
                    variant="link"
                    onPress={() => setShowDiscarded((prev) => !prev)}
                  />
                </View>
              ) : null}

              {showDiscarded ? (
                <View style={styles.discardedWrap}>
                  <ListGroup>
                    {discardedOffers.map((item) => (
                      <ListRow
                        key={item.id}
                        icon="laptop"
                        merchant={resolveMerchantBrand(item.title)}
                        iconTone="neutral"
                        title={item.title}
                        subtitle={item.discardReason}
                        rightTop={
                          item.totalCents !== null
                            ? formatMoney(item.totalCents)
                            : "Sin cerrar"
                        }
                        rightBottom="Descartada"
                        rightBottomTone="muted"
                        onPress={() =>
                          setDetailItem({
                            kicker: `DESCARTADA · ${modeTag}`,
                            title: item.title,
                            subtitle: item.merchantLabel,
                            amountLabel:
                              item.totalCents !== null
                                ? formatMoney(item.totalCents)
                                : "Costo incompleto",
                            statusLabel: "Descartada",
                            statusTone: "muted",
                            note:
                              item.discardReason ??
                              "No cumple tus criterios actuales.",
                            details: [
                              { label: "Comercio", value: item.merchantLabel },
                              {
                                label: "Especificaciones",
                                value: item.specsLabel,
                              },
                            ],
                            secondaryActionLabel: item.sourceUrl
                              ? "Ver publicación original ↗"
                              : undefined,
                            onSecondaryAction: item.sourceUrl
                              ? () => {
                                  void Linking.openURL(item.sourceUrl!);
                                }
                              : undefined,
                          })
                        }
                      />
                    ))}
                  </ListGroup>
                </View>
              ) : null}
            </View>
          ) : null}

          {goalMessages.length > 0 || isAskingGoalAgent ? (
            <View style={styles.section}>
              <View style={styles.sectionHead}>
                <AppText role="sectionLabel" tone="sectionCanvas">
                  Hilo de esta meta
                </AppText>
                <ActionButton
                  label="Continuar en Agente ›"
                  variant="link"
                  onPress={() =>
                    router.push({
                      pathname: "/(tabs)/agente",
                      params: {
                        context: `Meta en foco · ${goal.title}`,
                        goalId: goal.id,
                      },
                    })
                  }
                />
              </View>
              <View style={styles.threadCard}>
                {goalMessages.map((turn) => {
                  if (turn.sender === "user") {
                    return (
                      <View
                        key={turn.id}
                        style={[
                          styles.userTurn,
                          {
                            backgroundColor: colors.buttonSecondaryBg,
                            borderColor: colors.buttonBorder,
                          },
                        ]}
                      >
                        <AppText role="kvLabel">{turn.text}</AppText>
                      </View>
                    );
                  }

                  return (
                    <View key={turn.id} style={styles.agentTurnWrap}>
                      {turn.blocks && turn.blocks.length > 0 ? (
                        renderAgentBlocks(turn.blocks, (v) => void askGoalAgent(v))
                      ) : (
                        <AgentBubble text={turn.text} />
                      )}

                      {turn.embeddedObject?.kind === "goal_draft_preview" ||
                      turn.embeddedObject?.kind === "goal_update_preview" ? (
                        <GoalDraftCard
                          draft={turn.embeddedObject.draft}
                          applied={turn.embeddedObject.applied}
                          previousTargetCents={
                            turn.embeddedObject.kind === "goal_update_preview"
                              ? turn.embeddedObject.previousTargetCents
                              : undefined
                          }
                          previousDeadlineMonths={
                            turn.embeddedObject.kind === "goal_update_preview"
                              ? turn.embeddedObject.previousDeadlineMonths
                              : undefined
                          }
                          onConfirm={() => {
                            void handleConfirmGoalDraftInWorkspace(
                              turn.embeddedObject!.kind ===
                                "goal_draft_preview" ||
                                turn.embeddedObject!.kind ===
                                  "goal_update_preview"
                                ? turn.embeddedObject!.draft
                                : ({} as GoalDraftProposal),
                              turn.id
                            );
                          }}
                          onEdit={() => setEditSheetOpen(true)}
                        />
                      ) : turn.embeddedObject?.kind === "proposal_preview" ? (
                        <View
                          style={[
                            styles.inlineCard,
                            {
                              backgroundColor: colors.surface,
                              borderColor: colors.cardBorder,
                            },
                            mode === "light" ? elevation.cardShadow : undefined,
                          ]}
                        >
                          <View style={styles.inlineCardHeader}>
                            <IconCircle icon="arrowLeftRight" tone="positive" />
                            <View style={{ flex: 1 }}>
                              <AppText role="rowTitle">
                                Cotización preparada
                              </AppText>
                              <AppText role="rowMetadata" tone="muted">
                                Revisa monto, reglas y aprueba con 2FA
                              </AppText>
                            </View>
                          </View>
                          <ActionButton
                            label="Revisar y autorizar"
                            variant="compact"
                            onPress={() => setContributionOpen(true)}
                          />
                        </View>
                      ) : turn.embeddedObject?.kind === "offer_preview" ? (
                        <View
                          style={[
                            styles.inlineCard,
                            {
                              backgroundColor: colors.surface,
                              borderColor: colors.cardBorder,
                            },
                            mode === "light" ? elevation.cardShadow : undefined,
                          ]}
                        >
                          <View style={styles.inlineCardHeader}>
                            <IconCircle icon="tag" tone="positive" />
                            <View style={{ flex: 1 }}>
                              <AppText role="rowTitle">
                                {turn.embeddedObject.title ??
                                  "Alternativa compatible"}
                              </AppText>
                              <AppText role="rowMetadata" tone="muted">
                                {turn.embeddedObject.subtitle}
                              </AppText>
                            </View>
                          </View>
                          <ActionButton
                            label="Ver análisis"
                            variant="compact"
                            onPress={() => setActiveSheet("offer")}
                          />
                        </View>
                      ) : null}
                    </View>
                  );
                })}
                {isAskingGoalAgent ? (
                  <AppText role="rowMetadata" tone="muted">
                    Analizando tu meta…
                  </AppText>
                ) : null}
              </View>
            </View>
          ) : null}
        </ScrollView>

        <View
          style={{
            paddingBottom: Math.max(insets.bottom, spacing.s1),
            backgroundColor: colors.canvas,
          }}
        >
          <AgentComposer
            value={composerText}
            onChangeText={setComposerText}
            onSend={askGoalAgent}
            placeholder="Pregunta o pide ajustar tu meta…"
            disabled={isAskingGoalAgent}
          />
        </View>
      </KeyboardAvoidingView>

      <DecisionSheet
        visible={editSheetOpen}
        onClose={() => setEditSheetOpen(false)}
        kicker={`GESTIONAR META · ${modeTag}`}
        title="Editar u organizar meta"
        subtitle="Estos cambios actualizan tu planificación sin retirar fondos de Belo."
        maxHeightRatio={0.88}
        footer={
          <View style={styles.sheetFooter}>
            <ActionButton
              label="Guardar cambios"
              variant="confirm"
              onPress={() => {
                void handleSaveGoalEdits();
              }}
            />
            <ActionButton
              label={isPaused ? "Reanudar seguimiento" : "Pausar meta"}
              variant="secondary"
              onPress={() => {
                dispatch({ type: "TOGGLE_GOAL_SEARCH_PAUSE" });
                setEditSheetOpen(false);
              }}
            />
            <ActionButton
              label="Archivar meta"
              variant="ghost"
              onPress={async () => {
                dispatch({ type: "ARCHIVE_GOAL", goalId: goal.id });
                if (isLive) {
                  await beloClient
                    .saveGoal({ action: "archive", goal })
                    .catch(() => {});
                }
                setEditSheetOpen(false);
                router.replace("/(tabs)/metas");
              }}
            />
          </View>
        }
      >
        <View style={styles.formStack}>
          <View style={styles.field}>
            <AppText role="rowMetadata" tone="muted">
              Nombre del objetivo
            </AppText>
            <TextInput
              value={titleInput}
              onChangeText={setTitleInput}
              style={[
                styles.input,
                TYPOGRAPHY.kvLabel,
                {
                  color: colors.text,
                  backgroundColor: colors.surface,
                  borderColor: colors.cardBorder,
                },
              ]}
            />
          </View>

          <View style={styles.field}>
            <AppText role="rowMetadata" tone="muted">
              {category === "travel"
                ? "Destino y duración"
                : "Especificaciones o criterios clave"}
            </AppText>
            <TextInput
              value={specsInput}
              onChangeText={setSpecsInput}
              style={[
                styles.input,
                TYPOGRAPHY.kvLabel,
                {
                  color: colors.text,
                  backgroundColor: colors.surface,
                  borderColor: colors.cardBorder,
                },
              ]}
            />
          </View>

          {category === "purchase" ? (
            <>
              <View style={styles.field}>
                <AppText role="rowMetadata" tone="muted">
                  Marca preferida
                </AppText>
                <TextInput
                  value={brandInput}
                  onChangeText={setBrandInput}
                  style={[
                    styles.input,
                    TYPOGRAPHY.kvLabel,
                    {
                      color: colors.text,
                      backgroundColor: colors.surface,
                      borderColor: colors.cardBorder,
                    },
                  ]}
                />
              </View>
              <View style={styles.field}>
                <AppText role="rowMetadata" tone="muted">
                  Filtro de marca
                </AppText>
                <SegmentedTabs
                  options={[
                    { value: "strict", label: "Estricta" },
                    { value: "flexible", label: "Flexible" },
                  ]}
                  value={brandStrict ? "strict" : "flexible"}
                  onChange={(v) => setBrandStrict(v === "strict")}
                />
              </View>
            </>
          ) : null}

          <View style={styles.rowFields}>
            <View style={[styles.field, { flex: 1 }]}>
              <AppText role="rowMetadata" tone="muted">
                Objetivo (US$)
              </AppText>
              <TextInput
                value={targetUsd}
                onChangeText={setTargetUsd}
                keyboardType="decimal-pad"
                style={[
                  styles.input,
                  TYPOGRAPHY.kvLabel,
                  {
                    color: colors.text,
                    backgroundColor: colors.surface,
                    borderColor: colors.cardBorder,
                  },
                ]}
              />
            </View>
            <View style={[styles.field, { flex: 1 }]}>
              <AppText role="rowMetadata" tone="muted">
                Tope máximo (US$)
              </AppText>
              <TextInput
                value={ceilingUsd}
                onChangeText={setCeilingUsd}
                keyboardType="decimal-pad"
                style={[
                  styles.input,
                  TYPOGRAPHY.kvLabel,
                  {
                    color: colors.text,
                    backgroundColor: colors.surface,
                    borderColor: colors.cardBorder,
                  },
                ]}
              />
            </View>
          </View>

          <View style={styles.field}>
            <AppText role="rowMetadata" tone="muted">
              Plazo (meses)
            </AppText>
            <TextInput
              value={deadlineMonths}
              onChangeText={setDeadlineMonths}
              keyboardType="number-pad"
              style={[
                styles.input,
                TYPOGRAPHY.kvLabel,
                {
                  color: colors.text,
                  backgroundColor: colors.surface,
                  borderColor: colors.cardBorder,
                },
              ]}
            />
          </View>
        </View>
      </DecisionSheet>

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
        onAskAgent={(prompt) => {
          void askGoalAgent(prompt);
        }}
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
        item={detailItem}
        onClose={() => setDetailItem(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  constrained: {
    flex: 1,
    width: "100%",
    maxWidth: 680,
    alignSelf: "center",
  },
  headerPad: {
    paddingHorizontal: spacing.s5,
  },
  headerBtn: {
    width: metrics.minTouchTarget,
    height: metrics.minTouchTarget,
    alignItems: "center",
    justifyContent: "center",
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: spacing.s5,
    paddingBottom: spacing.s6,
  },
  section: {
    marginBottom: spacing.s6,
  },
  sectionHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    minHeight: 28,
    marginBottom: spacing.s3,
  },
  protagonistWrap: {
    marginTop: spacing.s3,
  },
  inlineLink: {
    marginTop: spacing.s2,
    alignItems: "flex-start",
  },
  discardedWrap: {
    marginTop: spacing.s3,
  },
  threadCard: {
    gap: spacing.s3,
  },
  userTurn: {
    alignSelf: "flex-end",
    maxWidth: "86%",
    borderRadius: radii.card,
    borderWidth: 1,
    paddingHorizontal: spacing.s3,
    paddingVertical: 10,
  },
  agentTurnWrap: {
    alignSelf: "flex-start",
    width: "100%",
    gap: spacing.s2,
  },
  inlineCard: {
    width: "100%",
    borderRadius: radii.card,
    borderWidth: 1,
    padding: spacing.s4,
    gap: spacing.s3,
    alignItems: "flex-start",
  },
  inlineCardHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.s3,
  },
  turnText: {
    lineHeight: 21,
  },
  formStack: {
    gap: spacing.s4,
    marginTop: spacing.s1,
  },
  field: {
    gap: spacing.s1,
  },
  rowFields: {
    flexDirection: "row",
    gap: spacing.s3,
  },
  input: {
    minHeight: metrics.minTouchTarget,
    borderRadius: radii.cta,
    borderWidth: 1,
    paddingHorizontal: spacing.s3,
    paddingVertical: 8,
  },
  sheetFooter: {
    gap: spacing.s1,
  },
});

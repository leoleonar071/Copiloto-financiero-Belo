import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  KeyboardAvoidingView,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  type ScrollViewInstance,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { AgentComposer } from "@/src/components/finance/AgentComposer";
import { ContributionSheet } from "@/src/components/finance/ContributionSheet";
import { GoalDraftCard } from "@/src/components/finance/GoalDraftCard";
import {
  HomeSheetKind,
  HomeSheets,
} from "@/src/components/finance/HomeSheets";
import { VoiceSessionModal } from "@/src/components/finance/VoiceSessionModal";
import { ActionButton } from "@/src/components/ui/ActionButton";
import { AppIcon } from "@/src/components/ui/AppIcon";
import { AppText } from "@/src/components/ui/AppText";
import { DecisionSheet } from "@/src/components/ui/DecisionSheet";
import { IconCircle } from "@/src/components/ui/IconCircle";
import { ListGroup, ListRow } from "@/src/components/ui/ListGroup";
import { MerchantBadge } from "@/src/components/ui/MerchantBadge";
import { ScreenHeader } from "@/src/components/ui/ScreenHeader";
import { useDemo } from "@/src/demo/DemoContext";
import { formatMoney } from "@/src/demo/format";
import { resolveMerchantBrand } from "@/src/demo/merchants";
import { buildGoalFromDraft } from "@/src/demo/reducer";
import {
  getActiveGoals,
  getAvailableCents,
  getUnreadNotificationsCount,
} from "@/src/demo/selectors";
import type { GoalDraftProposal } from "@/src/demo/types";
import { centsToDecimalString } from "@/src/domain/decimalMoney";
import { beloClient } from "@/src/services/beloClient";
import { useTheme, useThemeTokens } from "@/src/theme/ThemeProvider";
import { metrics, radii, spacing } from "@/src/theme/tokens";
import { TYPOGRAPHY } from "@/src/theme/typography";
import {
  AgentBubble,
  renderAgentBlocks,
  renderInlineMarkdown,
} from "@/src/components/finance/MessageBlocks";

const LIVE_QUICK_PROMPTS = [
  "¿Cuánto puedo gastar hoy?",
  "Quiero crear una nueva meta",
  "Cotizar swap de 0.50 USDT a ARGt",
  "Mostrar dirección para depositar USDT",
];

const DEMO_QUICK_PROMPTS = [
  "¿Cuánto saldo libre real tengo?",
  "Quiero crear una nueva meta",
  "Pasar 15 USDT desde ARGt",
  "Ver mis reglas",
];

/**
 * Screen 04 — Agente conversacional (DS V6 §7.9 + CardOps 4.0 Belo MCP):
 * - Preserves structured Generative UI cards and unified 2FA ContributionSheet.
 * - Supports interactive GoalDraftCard (slot-filling -> draft confirmation before persistence).
 * - Uses shared AgentComposer with editable dictation and generous TextInput width.
 */
export default function AgenteScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{
    prompt?: string;
    context?: string;
    goalId?: string;
  }>();
  const insets = useSafeAreaInsets();
  const { isDark } = useTheme();
  const { colors, elevation, mode } = useThemeTokens();
  const { state, dispatch, refreshLiveContext } = useDemo();
  const [input, setInput] = useState("");
  const [isConsultingBelo, setIsConsultingBelo] = useState(false);
  const [contextBanner, setContextBanner] = useState<string | undefined>(
    params.context
  );
  const [focusedGoalId, setFocusedGoalId] = useState<string | undefined>(
    params.goalId
  );
  const [activeSheet, setActiveSheet] = useState<HomeSheetKind>(null);
  const [contributionOpen, setContributionOpen] = useState(false);
  const [voiceModalOpen, setVoiceModalOpen] = useState(false);

  // Editable draft sheet when user taps "Editar detalles" on a proposed goal draft
  const [editingDraft, setEditingDraft] = useState<{
    draft: GoalDraftProposal;
    messageId: string;
  } | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editTargetUsd, setEditTargetUsd] = useState("");
  const [editMonths, setEditMonths] = useState("");
  const [editSpecs, setEditSpecs] = useState("");

  const scrollRef = useRef<ScrollViewInstance>(null);
  const lastHandledPromptRef = useRef<string | null>(null);
  const stateRef = useRef(state);
  stateRef.current = state;
  const focusedGoalRef = useRef(focusedGoalId);
  focusedGoalRef.current = focusedGoalId;

  const isDemo = state.dataSourceMode === "demo";
  const unreadCount = getUnreadNotificationsCount(state);
  const availableCents = getAvailableCents(state);
  const activeGoals = getActiveGoals(state);
  const quickPrompts = !isDemo ? LIVE_QUICK_PROMPTS : DEMO_QUICK_PROMPTS;

  useEffect(() => {
    if (params.context) {
      setContextBanner(params.context);
    }
    if (params.goalId) {
      setFocusedGoalId(params.goalId);
    }
  }, [params.context, params.goalId]);

  const sendMessageFlow = useCallback(
    async (rawText: string) => {
      const content = rawText.trim();
      if (!content) return;

      const snapshot = stateRef.current;
      if (snapshot.dataSourceMode === "demo") {
        dispatch({ type: "SEND_AGENT_MESSAGE", text: content });
        setTimeout(
          () => scrollRef.current?.scrollToEnd({ animated: true }),
          80
        );
        return;
      }

      dispatch({ type: "APPEND_USER_MESSAGE", text: content });
      setIsConsultingBelo(true);
      setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 80);

      try {
        const res = await beloClient.sendAgentChat({
          message: content,
          state: snapshot,
          contextScope: focusedGoalRef.current
            ? { kind: "goal", goalId: focusedGoalRef.current }
            : { kind: "general" },
        });
        dispatch({ type: "RECEIVE_LIVE_AGENT_REPLY", response: res });
      } catch (err) {
        const errMsg =
          err instanceof Error
            ? err.message
            : "No pude consultar tu cuenta en Belo en este momento.";
        dispatch({
          type: "RECEIVE_LIVE_AGENT_REPLY",
          response: {
            ok: true,
            replyText: `No pude completar la consulta en vivo: ${errMsg}`,
          },
        });
      } finally {
        setIsConsultingBelo(false);
        setTimeout(
          () => scrollRef.current?.scrollToEnd({ animated: true }),
          100
        );
      }
    },
    [dispatch]
  );

  useEffect(() => {
    const incoming = params.prompt?.trim();
    if (incoming && incoming !== lastHandledPromptRef.current) {
      lastHandledPromptRef.current = incoming;
      void sendMessageFlow(incoming);
    }
  }, [params.prompt, sendMessageFlow]);

  const handleSend = (textToSend?: string) => {
    if (isConsultingBelo) return;
    const content = (textToSend ?? input).trim();
    if (!content) return;
    if (!textToSend) setInput("");
    void sendMessageFlow(content);
  };

  const handleConfirmGoalDraft = async (
    draft: GoalDraftProposal,
    messageId: string
  ) => {
    const existing = draft.goalId
      ? state.goals.find((g) => g.id === draft.goalId)
      : undefined;
    const builtGoal = buildGoalFromDraft(
      draft,
      existing,
      state.dataSourceMode
    );

    dispatch({
      type: "APPLY_GOAL_DRAFT",
      draft: { ...draft, goalId: builtGoal.id },
      messageId,
    });

    if (!isDemo) {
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
        // Local persistence preserved if network drops
      }
    }
  };

  const openDraftEditor = (draft: GoalDraftProposal, messageId: string) => {
    setEditTitle(draft.title);
    setEditTargetUsd(String(Math.round(draft.targetCents / 100)));
    setEditMonths(String(draft.deadlineMonths));
    setEditSpecs(draft.specsSummary);
    setEditingDraft({ draft, messageId });
  };

  const handleSaveEditedDraft = () => {
    if (!editingDraft) return;
    const targetDollars = Math.max(10, Number(editTargetUsd) || 100);
    const months = Math.max(1, Math.round(Number(editMonths) || 3));
    const adjusted: GoalDraftProposal = {
      ...editingDraft.draft,
      title: editTitle.trim() || editingDraft.draft.title,
      targetCents: Math.round(targetDollars * 100),
      ceilingCents: Math.max(
        Math.round(targetDollars * 115),
        editingDraft.draft.ceilingCents
      ),
      deadlineMonths: months,
      specsSummary: editSpecs.trim() || editingDraft.draft.specsSummary,
    };
    const msgId = editingDraft.messageId;
    setEditingDraft(null);
    void handleConfirmGoalDraft(adjusted, msgId);
  };

  const welcomeSuggestions = [
    {
      icon: "dollarSign" as const,
      title: "¿Cuánto puedo gastar hoy?",
      subtitle: "Liquidez libre real, rendimientos y reserva",
      prompt: !isDemo
        ? "¿Qué saldos y rendimientos reales tengo?"
        : "¿Cuánto saldo libre real tengo?",
    },
    {
      icon: "goals" as const,
      title:
        activeGoals.length > 0
          ? `Revisar o ajustar «${activeGoals[0].title}»`
          : "Crear una meta paso a paso",
      subtitle:
        activeGoals.length > 0
          ? "Buscar precios reales o ajustar plazo"
          : "Te haré las preguntas clave antes de guardarla",
      prompt:
        activeGoals.length > 0
          ? `Busca ofertas reales para mi meta «${activeGoals[0].title}»`
          : "Quiero crear una nueva meta financiera",
    },
    {
      icon: "movements" as const,
      title: "Analizar mis movimientos",
      subtitle: "Verificar actividad reciente y reglas activas",
      prompt: "Auditar seguridad y movimientos",
    },
  ];

  const ttsToggleControl = (
    <Pressable
      onPress={() => setVoiceModalOpen(true)}
      accessibilityRole="button"
      accessibilityLabel="Abrir modo conversacional por voz"
      style={({ pressed }) => [
        styles.headerIconBtn,
        pressed && { opacity: 0.72 },
      ]}
    >
      <AppIcon name="volume" size={19} color={colors.iconPositiveFg} />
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
            title="Agente"
            isDemo={isDemo}
            liveHealth={state.dataHealth}
            onPressDemo={() => setActiveSheet("demoControls")}
            onPressLive={() => {
              void refreshLiveContext();
            }}
            onPressNotifications={() => router.push("/notificaciones")}
            onPressSettings={() => router.push("/preferencias")}
            hasUnreadNotifications={unreadCount > 0}
            extraRight={ttsToggleControl}
          />
          <AppText role="rowMetadata" tone="muted" style={styles.demoNotice}>
            Tú autorizas las operaciones con 2FA de Belo.
          </AppText>
        </View>

        <ScrollView
          ref={scrollRef}
          style={styles.thread}
          contentContainerStyle={styles.threadContent}
          showsVerticalScrollIndicator={false}
        >
          {state.agentMessages.length === 0 && !isConsultingBelo ? (
            <View style={styles.welcomeWrap}>
              <View style={styles.welcomeHeader}>
                <IconCircle icon="agent" tone="positive" />
                <AppText role="sheetTitle">
                  ¿Qué quieres hacer con tu dinero?
                </AppText>
                <AppText role="rowMetadata" tone="muted">
                  Consulta tus saldos reales, estructura nuevas metas o prepara operaciones listas para autorizar.
                </AppText>
              </View>

              <ListGroup>
                {welcomeSuggestions.map((sug) => (
                  <ListRow
                    key={sug.title}
                    icon={sug.icon}
                    iconTone="neutral"
                    title={sug.title}
                    subtitle={sug.subtitle}
                    onPress={() => handleSend(sug.prompt)}
                  />
                ))}
              </ListGroup>
            </View>
          ) : null}

          {state.agentMessages.map((msg) => {
            const isUser = msg.sender === "user";

            if (isUser) {
              return (
                <View key={msg.id} style={[styles.messageWrap, styles.userAlign]}>
                  <View
                    style={[
                      styles.userBubble,
                      {
                        backgroundColor: colors.buttonSecondaryBg,
                        borderColor: colors.buttonBorder,
                      },
                    ]}
                  >
                    <AppText role="kvLabel">{msg.text}</AppText>
                  </View>
                  <AppText role="rowMetadata" tone="muted" style={styles.msgTime}>
                    {msg.timestampLabel}
                  </AppText>
                </View>
              );
            }

            if (
              msg.embeddedObject?.kind === "goal_draft_preview" ||
              msg.embeddedObject?.kind === "goal_update_preview"
            ) {
              const draftObj = msg.embeddedObject;
              return (
                <View key={msg.id} style={[styles.messageWrap, styles.agentAlign]}>
                  <AgentBubble text={msg.text} />
                  <GoalDraftCard
                    draft={draftObj.draft}
                    applied={draftObj.applied}
                    previousTargetCents={
                      draftObj.kind === "goal_update_preview"
                        ? draftObj.previousTargetCents
                        : undefined
                    }
                    previousDeadlineMonths={
                      draftObj.kind === "goal_update_preview"
                        ? draftObj.previousDeadlineMonths
                        : undefined
                    }
                    onConfirm={() => {
                      void handleConfirmGoalDraft(draftObj.draft, msg.id);
                    }}
                    onEdit={() => openDraftEditor(draftObj.draft, msg.id)}
                    onOpenGoal={() => router.push("/intencion")}
                    onViewGoalsTab={() => router.push("/(tabs)/metas")}
                  />
                  <AppText role="rowMetadata" tone="muted" style={styles.msgTime}>
                    {msg.timestampLabel}
                  </AppText>
                </View>
              );
            }

            return (
              <View key={msg.id} style={[styles.messageWrap, styles.agentAlign]}>
                {msg.blocks && msg.blocks.length > 0 ? (
                  renderAgentBlocks(msg.blocks, (v) => void sendMessageFlow(v))
                ) : (
                  <AgentBubble text={msg.text} />
                )}

                {msg.embeddedObject ? (
                  <View
                    style={[
                      styles.objectCard,
                      {
                        backgroundColor: colors.surface,
                        borderColor: colors.cardBorder,
                      },
                      mode === "light" ? elevation.cardShadow : undefined,
                    ]}
                  >
                    {msg.embeddedObject.kind === "intent_summary" ? (
                      <>
                        <View style={styles.objectHeader}>
                          <IconCircle icon="goals" tone="positive" />
                          <View style={styles.objectHeaderText}>
                            <AppText role="rowTitle">Meta: {state.goal.title}</AppText>
                            <AppText role="rowMetadata" tone="muted">
                              {`${state.goal.brand ? `${state.goal.brand} · ` : ""}Objetivo ${formatMoney(state.goal.targetCents)} · Plazo ${state.goal.deadlineMonths} meses`}
                            </AppText>
                          </View>
                        </View>
                        <View style={styles.objectAction}>
                          <ActionButton
                            label="Abrir meta"
                            variant="compact"
                            onPress={() => router.push("/intencion")}
                          />
                        </View>
                      </>
                    ) : null}

                    {msg.embeddedObject.kind === "offer_preview" ? (
                      <>
                        <View style={styles.objectHeader}>
                          {resolveMerchantBrand(
                            msg.embeddedObject.title ?? ""
                          ) ? (
                            <MerchantBadge
                              brand={
                                resolveMerchantBrand(
                                  msg.embeddedObject.title ?? ""
                                )!
                              }
                            />
                          ) : (
                            <IconCircle icon="tag" tone="positive" />
                          )}
                          <View style={styles.objectHeaderText}>
                            <AppText role="rowTitle">
                              {msg.embeddedObject.title ?? "Alternativa encontrada"}
                            </AppText>
                            <AppText role="rowMetadata" tone="muted">
                              {msg.embeddedObject.subtitle ??
                                "Ver detalles y compatibilidad"}
                            </AppText>
                          </View>
                        </View>
                        <View style={styles.objectActionRow}>
                          <ActionButton
                            label={
                              msg.embeddedObject.gapCents !== undefined &&
                              msg.embeddedObject.gapCents > 0
                                ? `Ver análisis (faltan ${formatMoney(msg.embeddedObject.gapCents)})`
                                : "Ver análisis"
                            }
                            variant="compact"
                            onPress={() => setActiveSheet("offer")}
                          />
                          {msg.embeddedObject.sourceUrl ? (
                            <ActionButton
                              label="Ir a tienda ↗"
                              variant="link"
                              onPress={() => {
                                void Linking.openURL(
                                  msg.embeddedObject!.kind === "offer_preview"
                                    ? msg.embeddedObject!.sourceUrl!
                                    : ""
                                );
                              }}
                            />
                          ) : null}
                        </View>
                      </>
                    ) : null}

                    {msg.embeddedObject.kind === "plan_preview" ? (
                      <>
                        <View style={styles.objectHeader}>
                          <IconCircle icon="dollarSign" tone="warning" />
                          <View style={styles.objectHeaderText}>
                            <AppText role="rowTitle">Cobro retrasado · Cliente A</AppText>
                            <AppText role="rowMetadata" tone="muted">
                              US$ 600 pendientes · Esenciales y reserva protegidos
                            </AppText>
                          </View>
                        </View>
                        <View style={styles.objectAction}>
                          <ActionButton
                            label="Ver plan"
                            variant="compact"
                            onPress={() => setActiveSheet("plan")}
                          />
                        </View>
                      </>
                    ) : null}

                    {msg.embeddedObject.kind === "proposal_preview"
                      ? (() => {
                          const cardProposal =
                            state.activeProposal &&
                            state.activeProposal.id ===
                              msg.embeddedObject.proposalId
                              ? state.activeProposal
                              : msg.embeddedObject.proposalSnapshot ??
                                state.activeProposal;
                          const pStatus =
                            cardProposal?.status ?? "pendingApproval";
                          const pKind = cardProposal?.kind;
                          const dstRecipient =
                            cardProposal?.preview?.recipientLabel;
                          const srcAmt =
                            cardProposal?.preview?.sourceAmountLabel ??
                            (cardProposal
                              ? formatMoney(cardProposal.amountCents)
                              : "");
                          const dstAmt = cardProposal?.preview?.targetAmountLabel;
                          const rawRef = cardProposal?.referenceId;
                          const shortRef = rawRef
                            ? rawRef.length > 12
                              ? `#${rawRef.slice(0, 8).toUpperCase()}`
                              : rawRef
                            : null;
                          const isCurrentActive =
                            state.activeProposal?.id === cardProposal?.id;

                          const iconName =
                            pStatus === "confirmed"
                              ? "check"
                              : pStatus === "awaiting_2fa" ||
                                  pStatus === "uncertain"
                                ? "clock"
                                : pStatus === "blocked"
                                  ? "lock"
                                  : pStatus === "rejected" ||
                                      pStatus === "failed" ||
                                      pStatus === "expired"
                                    ? "circleX"
                                    : pKind === "swap"
                                      ? "arrowLeftRight"
                                      : "send";

                          const iconTone =
                            pStatus === "confirmed" ||
                            pStatus === "pendingApproval"
                              ? "positive"
                              : pStatus === "awaiting_2fa" ||
                                  pStatus === "uncertain"
                                ? "warning"
                                : pStatus === "blocked" || pStatus === "failed"
                                  ? "risk"
                                  : "neutral";

                          const cardTitle =
                            pStatus === "confirmed"
                              ? pKind === "transfer"
                                ? `¡Envío realizado!${dstRecipient ? ` · ${dstRecipient}` : ""}`
                                : pKind === "swap"
                                  ? "¡Cambio completado!"
                                  : pKind === "pix_payout"
                                    ? `¡Pago Pix enviado!${dstRecipient ? ` · ${dstRecipient}` : ""}`
                                    : "¡Operación confirmada!"
                              : pStatus === "awaiting_2fa"
                                ? "Pendiente de tu 2FA en Belo"
                                : pStatus === "rejected"
                                  ? "Operación cancelada"
                                  : pStatus === "expired"
                                    ? "Cotización vencida"
                                    : pStatus === "failed"
                                      ? "No completada en Belo"
                                      : pStatus === "blocked"
                                        ? "Cotización frenada por tus reglas"
                                        : pKind === "swap"
                                          ? `Cotización Swap ${cardProposal?.preview?.sourceCurrency ?? "USDT"} → ${cardProposal?.preview?.targetCurrency ?? "ARGt"}`
                                          : pKind === "pix_payout"
                                            ? `Cotización Pix${dstRecipient ? ` · ${dstRecipient}` : ""}`
                                            : pKind === "transfer"
                                              ? `Cotización lista${dstRecipient ? ` · ${dstRecipient}` : ""}`
                                              : "Propuesta lista";

                          const cardSubtitle =
                            pStatus === "confirmed"
                              ? `${srcAmt}${pKind === "swap" && dstAmt ? ` → ${dstAmt}` : ""} · Confirmado en Belo${shortRef ? ` (${shortRef})` : ""}`
                              : pStatus === "awaiting_2fa"
                                ? `${srcAmt}${dstRecipient ? ` para ${dstRecipient}` : ""} · Esperando tu aprobación`
                                : pStatus === "rejected" ||
                                    pStatus === "failed" ||
                                    pStatus === "expired"
                                  ? `${srcAmt}${dstRecipient ? ` para ${dstRecipient}` : ""} · Sin movimiento de fondos`
                                  : pStatus === "blocked"
                                    ? cardProposal?.blockReason ??
                                      "Supera tu límite activo"
                                    : pKind === "swap"
                                      ? `${srcAmt}${dstAmt ? ` → ${dstAmt}` : ""}`
                                      : `${srcAmt} · ${cardProposal?.preview?.feeLabel ?? "Sin comisión adicional"}`;

                          return (
                            <>
                              <View style={styles.objectHeader}>
                                <IconCircle icon={iconName} tone={iconTone} />
                                <View style={styles.objectHeaderText}>
                                  <AppText role="rowTitle">{cardTitle}</AppText>
                                  <AppText
                                    role="rowMetadata"
                                    tone={
                                      pStatus === "confirmed"
                                        ? "positive"
                                        : "muted"
                                    }
                                  >
                                    {cardSubtitle}
                                  </AppText>
                                </View>
                              </View>
                              {pStatus === "pendingApproval" ? (
                                <View style={styles.objectAction}>
                                  <ActionButton
                                    label="Revisar y autorizar"
                                    variant="compact"
                                    onPress={() => setContributionOpen(true)}
                                  />
                                </View>
                              ) : pStatus === "awaiting_2fa" &&
                                isCurrentActive ? (
                                <View style={styles.objectAction}>
                                  <ActionButton
                                    label="Continuar 2FA"
                                    variant="compact"
                                    onPress={() => setContributionOpen(true)}
                                  />
                                </View>
                              ) : pStatus === "confirmed" ? (
                                <View style={styles.objectAction}>
                                  <ActionButton
                                    label={
                                      isCurrentActive
                                        ? "Ver comprobante"
                                        : "Ver movimientos"
                                    }
                                    variant="compact"
                                    onPress={() => {
                                      if (isCurrentActive) {
                                        setContributionOpen(true);
                                      } else {
                                        router.push("/(tabs)/movimientos");
                                      }
                                    }}
                                  />
                                </View>
                              ) : null}
                            </>
                          );
                        })()
                      : null}

                    {msg.embeddedObject.kind === "balance_summary" ? (
                      <>
                        <View style={styles.objectHeader}>
                          <IconCircle icon="dollarSign" tone="positive" />
                          <View style={styles.objectHeaderText}>
                            <AppText role="rowTitle">
                              Libre hoy: {formatMoney(availableCents)}
                            </AppText>
                            <AppText role="rowMetadata" tone="muted">
                              {state.currencyBalances
                                .map(
                                  (b) =>
                                    `${b.displayAmountLabel}${b.yieldRatePercent > 0 ? ` (${b.yieldRatePercent}% anual)` : ""}`
                                )
                                .join(" · ")}
                            </AppText>
                          </View>
                        </View>
                        <View style={styles.objectAction}>
                          <ActionButton
                            label="Ver desglose"
                            variant="compact"
                            onPress={() => setActiveSheet("breakdown")}
                          />
                        </View>
                      </>
                    ) : null}

                    {msg.embeddedObject.kind === "guardrail_block" ? (
                      <>
                        <View style={styles.objectHeader}>
                          <IconCircle icon="lock" tone="risk" />
                          <View style={styles.objectHeaderText}>
                            <AppText role="rowTitle">
                              Operación frenada por tus reglas
                            </AppText>
                            <AppText role="rowMetadata" tone="muted">
                              {msg.embeddedObject.reason}
                            </AppText>
                          </View>
                        </View>
                        <View style={styles.objectAction}>
                          {msg.embeddedObject.maxSafeCents > 0 ? (
                            <ActionButton
                              label={`Cotizar dentro del tope (${formatMoney(msg.embeddedObject.maxSafeCents)})`}
                              variant="compact"
                              onPress={() => {
                                const safeDec = centsToDecimalString(
                                  msg.embeddedObject!.kind === "guardrail_block"
                                    ? msg.embeddedObject!.maxSafeCents
                                    : 50
                                );
                                if (!isDemo) {
                                  handleSend(
                                    "Cotizar swap de 0.50 USDT a ARGt"
                                  );
                                } else {
                                  handleSend(
                                    `Pasar ${safeDec} USDT desde ARGt`
                                  );
                                }
                              }}
                            />
                          ) : (
                            <ActionButton
                              label="Ver reglas"
                              variant="compact"
                              onPress={() => router.push("/preferencias")}
                            />
                          )}
                        </View>
                      </>
                    ) : null}

                    {msg.embeddedObject.kind === "security_audit" ? (
                      <>
                        <View style={styles.objectHeader}>
                          <IconCircle
                            icon="shieldCheck"
                            tone={
                              msg.embeddedObject.status === "ok"
                                ? "positive"
                                : "warning"
                            }
                          />
                          <View style={styles.objectHeaderText}>
                            <AppText role="rowTitle">
                              Reglas y liquidez ·{" "}
                              {msg.embeddedObject.status === "ok"
                                ? "Sin alertas"
                                : "Revisar"}
                            </AppText>
                            <AppText role="rowMetadata" tone="muted">
                              {msg.embeddedObject.summary}
                            </AppText>
                          </View>
                        </View>
                        <View style={styles.objectAction}>
                          <ActionButton
                            label="Ajustar reglas"
                            variant="compact"
                            onPress={() => router.push("/preferencias")}
                          />
                        </View>
                      </>
                    ) : null}

                    {msg.embeddedObject.kind === "funding_info" ? (
                      <>
                        <View style={styles.objectHeader}>
                          <IconCircle icon="dollarSign" tone="positive" />
                          <View style={styles.objectHeaderText}>
                            <AppText role="rowTitle">
                              Depósito {msg.embeddedObject.currency} · Red{" "}
                              {msg.embeddedObject.network}
                            </AppText>
                            <AppText
                              role="rowMetadata"
                              tone="muted"
                              selectable
                            >
                              {msg.embeddedObject.address}
                            </AppText>
                          </View>
                        </View>
                        <View style={styles.objectAction}>
                          <ActionButton
                            label="Actualizar saldos"
                            variant="compact"
                            onPress={() => {
                              void refreshLiveContext();
                            }}
                          />
                        </View>
                      </>
                    ) : null}

                    {msg.embeddedObject.kind === "tx_receipt" ? (
                      <>
                        <View style={styles.objectHeader}>
                          <IconCircle icon="receipt" tone="positive" />
                          <View style={styles.objectHeaderText}>
                            <AppText role="rowTitle">
                              Comprobante verificado
                            </AppText>
                            <AppText role="rowMetadata" tone="muted">
                              Ref: {msg.embeddedObject.referenceId}
                            </AppText>
                          </View>
                        </View>
                        <View style={styles.objectAction}>
                          <ActionButton
                            label="Ver movimientos"
                            variant="compact"
                            onPress={() => router.push("/(tabs)/movimientos")}
                          />
                        </View>
                      </>
                    ) : null}
                  </View>
                ) : null}

                <AppText role="rowMetadata" tone="muted" style={styles.msgTime}>
                  {msg.timestampLabel}
                </AppText>
              </View>
            );
          })}

          {isConsultingBelo ? (
            <View style={[styles.messageWrap, styles.agentAlign]}>
              <AppText role="rowMetadata" tone="muted">
                Consultando tus datos y opciones…
              </AppText>
            </View>
          ) : null}
        </ScrollView>

        <AgentComposer
          value={input}
          onChangeText={setInput}
          onSend={handleSend}
          placeholder="Escribe o dicta tu consulta…"
          quickPrompts={
            state.agentMessages.length > 0 ? quickPrompts : undefined
          }
          disabled={isConsultingBelo}
          contextLabel={contextBanner}
          onClearContext={
            contextBanner
              ? () => {
                  setContextBanner(undefined);
                  setFocusedGoalId(undefined);
                }
              : undefined
          }
          onFallbackAudioBlob={
            !isDemo
              ? async (audioBase64, mimeType) => {
                  const res = await beloClient.sendVoiceTurn({
                    audioBase64,
                    audioMimeType: mimeType,
                    synthesizeAudio: false,
                    state: stateRef.current,
                    contextScope: focusedGoalRef.current
                      ? { kind: "goal", goalId: focusedGoalRef.current }
                      : { kind: "general" },
                  });
                  return res.transcript || null;
                }
              : undefined
          }
          onOpenVoiceMode={() => setVoiceModalOpen(true)}
        />
      </KeyboardAvoidingView>

      <DecisionSheet
        visible={editingDraft !== null}
        onClose={() => setEditingDraft(null)}
        kicker="AJUSTAR BORRADOR"
        title="Revisar detalles de tu meta"
        subtitle="Ajusta los valores antes de confirmarla."
        footer={
          <View style={styles.sheetFooter}>
            <ActionButton
              label="Guardar y crear meta"
              variant="confirm"
              onPress={handleSaveEditedDraft}
            />
            <ActionButton
              label="Cancelar"
              variant="ghost"
              onPress={() => setEditingDraft(null)}
            />
          </View>
        }
      >
        <View style={styles.formStack}>
          <View style={styles.field}>
            <AppText role="rowMetadata" tone="muted">
              Nombre
            </AppText>
            <TextInput
              value={editTitle}
              onChangeText={setEditTitle}
              style={[
                styles.sheetInput,
                TYPOGRAPHY.kvLabel,
                {
                  color: colors.text,
                  backgroundColor: colors.surface,
                  borderColor: colors.cardBorder,
                },
              ]}
            />
          </View>
          <View style={styles.rowFields}>
            <View style={[styles.field, { flex: 1 }]}>
              <AppText role="rowMetadata" tone="muted">
                Objetivo (US$)
              </AppText>
              <TextInput
                value={editTargetUsd}
                onChangeText={setEditTargetUsd}
                keyboardType="decimal-pad"
                style={[
                  styles.sheetInput,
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
                Plazo (meses)
              </AppText>
              <TextInput
                value={editMonths}
                onChangeText={setEditMonths}
                keyboardType="number-pad"
                style={[
                  styles.sheetInput,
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
              Criterios / especificaciones
            </AppText>
            <TextInput
              value={editSpecs}
              onChangeText={setEditSpecs}
              style={[
                styles.sheetInput,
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

      <ContributionSheet
        visible={contributionOpen}
        onClose={() => setContributionOpen(false)}
        state={state}
        dispatch={dispatch}
        onOpenGoal={() => router.push("/(tabs)/metas")}
        onOpenHistory={() => router.push("/(tabs)/movimientos")}
      />

      <VoiceSessionModal
        visible={voiceModalOpen}
        onClose={() => setVoiceModalOpen(false)}
        state={state}
        dispatch={dispatch}
        contextScope={
          focusedGoalId
            ? { kind: "goal", goalId: focusedGoalId }
            : { kind: "general" }
        }
        onOpenGoalWorkspace={() => router.push("/intencion")}
        onOpenMovements={() => router.push("/(tabs)/movimientos")}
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
    paddingBottom: spacing.s2,
  },
  headerIconBtn: {
    width: metrics.minTouchTarget,
    height: metrics.minTouchTarget,
    alignItems: "center",
    justifyContent: "center",
  },
  demoNotice: {
    marginTop: -spacing.s3,
    marginBottom: spacing.s2,
  },
  thread: {
    flex: 1,
  },
  threadContent: {
    paddingHorizontal: spacing.s5,
    paddingVertical: spacing.s3,
    gap: spacing.s5,
  },
  welcomeWrap: {
    gap: spacing.s5,
    paddingVertical: spacing.s3,
  },
  welcomeHeader: {
    gap: spacing.s2,
    alignItems: "flex-start",
  },
  messageWrap: {
    gap: spacing.s2,
  },
  userAlign: {
    alignSelf: "flex-end",
    alignItems: "flex-end",
    maxWidth: "85%",
  },
  agentAlign: {
    alignSelf: "flex-start",
    alignItems: "flex-start",
    width: "100%",
  },
  userBubble: {
    borderRadius: radii.card,
    borderWidth: 1,
    paddingHorizontal: spacing.s3,
    paddingVertical: 10,
  },
  agentBubble: {
    borderRadius: radii.card,
    borderWidth: 1,
    paddingHorizontal: spacing.s3,
    paddingVertical: 10,
    maxWidth: "85%",
    alignSelf: "flex-start",
  },
  agentText: {
    lineHeight: 21,
  },
  objectCard: {
    width: "100%",
    borderRadius: radii.card,
    borderWidth: 1,
    padding: spacing.s4,
    gap: spacing.s1,
  },
  objectHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.s3,
  },
  objectHeaderText: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  objectAction: {
    alignItems: "flex-start",
    marginTop: spacing.s2,
  },
  objectActionRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.s3,
    marginTop: spacing.s2,
  },
  msgTime: {
    fontSize: 11,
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
  sheetInput: {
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

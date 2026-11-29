import React, { useEffect, useState } from "react";
import { Pressable, StyleSheet, TextInput, View } from "react-native";
import { formatMoney } from "@/src/demo/format";
import {
  getAvailableCents,
  getEssentialCommitmentsCents,
  getFlexibleCommitmentsCents,
  getReserveCents,
} from "@/src/demo/selectors";
import type {
  DemoState,
  GoalCategory,
  GoalDraftProposal,
} from "@/src/demo/types";
import type {
  GoalPlanAnswer,
  GoalPlanOption,
  GoalPlanQuestion,
  GoalPlanResponse,
} from "@/src/domain/contracts";
import { beloClient } from "@/src/services/beloClient";
import { useThemeTokens } from "@/src/theme/ThemeProvider";
import { metrics, radii, spacing } from "@/src/theme/tokens";
import { TYPOGRAPHY } from "@/src/theme/typography";
import { ActionButton } from "../ui/ActionButton";
import { AppIcon } from "../ui/AppIcon";
import { AppText } from "../ui/AppText";
import { DecisionSheet } from "../ui/DecisionSheet";
import { SegmentedTabs } from "../ui/SegmentedTabs";
import { AgentComposer } from "./AgentComposer";
import { GoalDraftCard } from "./GoalDraftCard";

const CATEGORY_OPTIONS: { value: GoalCategory; label: string }[] = [
  { value: "purchase", label: "Compra" },
  { value: "travel", label: "Viaje" },
  { value: "emergency", label: "Emergencia" },
  { value: "savings", label: "Ahorro" },
];

const INITIAL_INSPIRATION_CHIPS = [
  "Comprar una laptop para programar",
  "Planear un viaje a Brasil",
  "Armar mi fondo de emergencia",
];

type SheetPhase = "prompt" | "options" | "review" | "manual";

interface GuidedGoalSheetProps {
  visible: boolean;
  onClose: () => void;
  state: DemoState;
  onConfirmDraft: (draft: GoalDraftProposal) => Promise<void> | void;
}

/**
 * Local deterministic planner used exclusively in Demo mode (or offline fallback)
 * so the exact same Antigravity-style 3-option UX works both in Demo and Belo Live.
 */
function runLocalFallbackPlanner(
  rawInput: string,
  answers: GoalPlanAnswer[],
  state: DemoState
): GoalPlanResponse {
  const freeCents = getAvailableCents(state);
  const commitmentsCents =
    getEssentialCommitmentsCents(state) + getFlexibleCommitmentsCents(state);
  const reserveCents = Math.max(
    getReserveCents(state),
    state.guardrails.minProtectedReserveCents
  );
  const summaryParts = [`Libre hoy: ${formatMoney(freeCents)}`];
  if (commitmentsCents > 0) {
    summaryParts.push(`Compromisos: ${formatMoney(commitmentsCents)}`);
  }
  if (reserveCents > 0) {
    summaryParts.push(`Reserva: ${formatMoney(reserveCents)}`);
  }
  const financialSummaryLabel = summaryParts.join(" · ");

  const trimmed = rawInput.trim();
  const letters = trimmed.replace(/[^a-záéíóúñü]/gi, "");
  const vowels = letters.match(/[aeiouáéíóúü]/gi)?.length ?? 0;
  const isNonsense =
    trimmed.length < 4 ||
    letters.length < 3 ||
    (letters.length >= 5 && vowels === 0) ||
    /[bcdfghjklmnpqrstvwxyz]{4,}/i.test(trimmed) ||
    /^(hola|test|asdf[a-z]*|qwer[a-z]*|zxcv[a-z]*|nose|no se|algo|cosa|meta|plata|dinero|comprar)$/i.test(
      trimmed
    );

  if (answers.length === 0 && isNonsense) {
    return {
      ok: true,
      status: "needs_rephrase",
      assistantMessage:
        "No terminé de entender qué objetivo quieres armar. Cuéntame en una frase qué te gustaría comprar, a dónde viajar o qué respaldo crear.",
      financialSummaryLabel,
      suggestions: INITIAL_INSPIRATION_CHIPS,
    };
  }

  const combined = [
    trimmed,
    ...answers.map((a) => `${a.selectedLabel} ${a.selectedValue}`),
  ].join(" ");
  const lower = combined.toLowerCase();

  const category: GoalCategory = /\b(viaj|vuelo|brasil|r[ií]o|vacacion|escapada)\b/.test(
    lower
  )
    ? "travel"
    : /\b(emergencia|colch[oó]n|reserva|imprevisto)\b/.test(lower)
      ? "emergency"
      : /\b(laptop|notebook|compu|macbook|celular|iphone|samsung|monitor|ps5|comprar)\b/.test(
            lower
          )
        ? "purchase"
        : "savings";

  const usdMatch =
    combined.match(/(?:us\$|usd|u\$s|\$)\s*(\d{2,6})/i) ??
    combined.match(/(\d{2,6})\s*(?:usd|d[oó]lares|dolares)/i);
  const monthsMatch = combined.match(/(\d{1,2})\s*(?:mes|meses)/i);

  const explicitCents = usdMatch ? Number(usdMatch[1]) * 100 : 0;
  const explicitMonths = monthsMatch ? Number(monthsMatch[1]) : 0;

  if (answers.length === 0 && (explicitCents <= 0 || explicitMonths <= 0)) {
    const questions: GoalPlanQuestion[] = [];
    const defaultTarget = category === "travel" ? 95000 : category === "emergency" ? 60000 : 95000;

    if (explicitCents <= 0) {
      questions.push({
        id: "scope_tier",
        title:
          category === "travel"
            ? "Alcance y presupuesto estimado del viaje"
            : category === "emergency"
              ? "Tamaño de tu colchón de liquidez"
              : "Gama y especificaciones recomendadas",
        customPlaceholder: "Escribir especificación o monto personalizado...",
        options:
          category === "purchase" && /\b(laptop|notebook|compu)\b/.test(lower)
            ? [
                {
                  id: "opt_1",
                  label: "Lenovo / Asus 16GB RAM · 512GB SSD (~US$ 950)",
                  subtitle: "Equilibrio ideal para trabajo/programación sin sobrepagar.",
                  value: "Notebook Lenovo 16GB RAM 512GB SSD nueva, presupuesto 950 USD",
                  recommended: true,
                },
                {
                  id: "opt_2",
                  label: "Uso estudio y oficina · 16GB RAM (~US$ 680)",
                  subtitle: "Menor esfuerzo mensual cuidando tu saldo libre.",
                  value: "Notebook 16GB RAM 256GB SSD estudio, presupuesto 680 USD",
                },
                {
                  id: "opt_3",
                  label: "MacBook Air M2/M3 16GB (~US$ 1.450)",
                  subtitle: "Gama profesional con mayor plazo de ahorro.",
                  value: "Apple MacBook Air 16GB RAM 512GB SSD, presupuesto 1450 USD",
                },
              ]
            : [
                {
                  id: "opt_1",
                  label: `Opción equilibrada (~${formatMoney(defaultTarget)})`,
                  subtitle: "Calibrada según precios reales y tu liquidez actual.",
                  value: `${trimmed}, presupuesto ${Math.round(defaultTarget / 100)} USD`,
                  recommended: true,
                },
                {
                  id: "opt_2",
                  label: `Opción ágil (~${formatMoney(Math.round(defaultTarget * 0.6))})`,
                  subtitle: "Meta más corta y liviana por mes.",
                  value: `${trimmed}, presupuesto ${Math.round((defaultTarget * 0.6) / 100)} USD`,
                },
                {
                  id: "opt_3",
                  label: `Opción superior (~${formatMoney(Math.round(defaultTarget * 1.5))})`,
                  subtitle: "Mayor alcance extendiendo el plazo.",
                  value: `${trimmed}, presupuesto ${Math.round((defaultTarget * 1.5) / 100)} USD`,
                },
              ],
      });
    }

    if (explicitMonths <= 0) {
      const refTarget = explicitCents > 0 ? explicitCents : defaultTarget;
      const recMonths = commitmentsCents > freeCents ? 6 : 4;
      questions.push({
        id: "timeline_plan",
        title: "Plazo según tu saldo libre y compromisos",
        customPlaceholder: "Ej: 5 meses",
        options: [
          {
            id: "time_1",
            label: `${recMonths} meses (~${formatMoney(Math.ceil(refTarget / recMonths))}/mes)`,
            subtitle: "Mantiene tu reserva intacta y cubre tus compromisos.",
            value: `${recMonths} meses`,
            recommended: true,
          },
          {
            id: "time_2",
            label: `3 meses (~${formatMoney(Math.ceil(refTarget / 3))}/mes)`,
            subtitle: "Ritmo intensivo para lograrla antes.",
            value: "3 meses",
          },
          {
            id: "time_3",
            label: `8 meses (~${formatMoney(Math.ceil(refTarget / 8))}/mes)`,
            subtitle: "Ritmo holgado con menor impacto mensual.",
            value: "8 meses",
          },
        ],
      });
    }

    return {
      ok: true,
      status: "needs_options",
      assistantMessage:
        commitmentsCents > 0
          ? `Tomé en cuenta tus ${formatMoney(freeCents)} libres y tus compromisos (${formatMoney(commitmentsCents)}). Elige la opción que prefieras:`
          : `Con tus ${formatMoney(freeCents)} libres hoy, te preparé opciones claras para estructurar bien tu meta:`,
      financialSummaryLabel,
      questions,
    };
  }

  const finalTarget = explicitCents > 0 ? explicitCents : 85000;
  const finalMonths = explicitMonths > 0 ? explicitMonths : 4;
  const brandMatch = combined.match(/\b(Lenovo|Apple|Asus|Samsung|Dell|HP|Sony)\b/i);
  const brand = brandMatch ? brandMatch[1] : "";
  const cleanTitle =
    trimmed
      .replace(/^(quiero|necesito)\s+(comprar|crear|armar|ahorrar\s+para)\s+/i, "")
      .slice(0, 46)
      .trim() || "Meta planificada";

  return {
    ok: true,
    status: "ready",
    assistantMessage:
      "¡Listo! Normalicé los criterios para evitar búsquedas ambiguas y cuidar tu liquidez.",
    financialSummaryLabel,
    draft: {
      id: `draft-local-${Date.now()}`,
      mode: "create",
      title: cleanTitle.charAt(0).toUpperCase() + cleanTitle.slice(1),
      category,
      targetCents: finalTarget,
      ceilingCents: Math.round(finalTarget * 1.15),
      deadlineMonths: finalMonths,
      brand,
      brandStrict: Boolean(brand),
      specsSummary:
        answers.find((a) => a.questionId === "scope_tier")?.selectedLabel ??
        trimmed,
      market: "Argentina",
      summaryNote: `Ritmo sugerido: ${formatMoney(Math.ceil(finalTarget / finalMonths))}/mes durante ${finalMonths} meses.`,
    },
  };
}

/**
 * Antigravity Plan-Mode Inspired Goal Creation Sheet.
 * Step 1: Single conversational/voice input bar with live financial context.
 * Step 2: Structured 3-option cards (1 Recommended + 2 alternatives + Custom option)
 *         if input is incomplete, or gentle rephrase prompt if gibberish/nonsense.
 * Step 3: Clean, typo-free GoalDraftCard ready for confirmation & Serper search.
 */
export function GuidedGoalSheet({
  visible,
  onClose,
  state,
  onConfirmDraft,
}: GuidedGoalSheetProps) {
  const { colors } = useThemeTokens();
  const isDemo = state.dataSourceMode === "demo";
  const modeTag = isDemo ? "DEMO" : "BELO LIVE";

  const [phase, setPhase] = useState<SheetPhase>("prompt");
  const [promptText, setPromptText] = useState("");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [assistantMessage, setAssistantMessage] = useState<string | null>(null);
  const [suggestions, setSuggestions] = useState<string[]>(
    INITIAL_INSPIRATION_CHIPS
  );

  const [questions, setQuestions] = useState<GoalPlanQuestion[]>([]);
  const [selectedByQuestion, setSelectedByQuestion] = useState<
    Record<string, string>
  >({});
  const [customByQuestion, setCustomByQuestion] = useState<
    Record<string, string>
  >({});
  const [draft, setDraft] = useState<GoalDraftProposal | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Manual adjustment / fallback fields
  const [manualCategory, setManualCategory] =
    useState<GoalCategory>("purchase");
  const [manualTitle, setManualTitle] = useState("");
  const [manualSpecs, setManualSpecs] = useState("");
  const [manualTargetUsd, setManualTargetUsd] = useState("850");
  const [manualMonths, setManualMonths] = useState("4");
  const [manualBrand, setManualBrand] = useState("");

  const freeCents = getAvailableCents(state);
  const commitmentsCents =
    getEssentialCommitmentsCents(state) + getFlexibleCommitmentsCents(state);
  const reserveCents = Math.max(
    getReserveCents(state),
    state.guardrails.minProtectedReserveCents
  );

  useEffect(() => {
    if (!visible) {
      setPhase("prompt");
      setPromptText("");
      setLoading(false);
      setSaving(false);
      setAssistantMessage(null);
      setSuggestions(INITIAL_INSPIRATION_CHIPS);
      setQuestions([]);
      setSelectedByQuestion({});
      setCustomByQuestion({});
      setDraft(null);
      setErrorMsg(null);
    }
  }, [visible]);

  const applyPlanResponse = (res: GoalPlanResponse) => {
    setAssistantMessage(res.assistantMessage);
    if (res.status === "needs_rephrase") {
      setSuggestions(res.suggestions ?? INITIAL_INSPIRATION_CHIPS);
      setPhase("prompt");
      return;
    }

    if (res.status === "needs_options" && res.questions?.length) {
      setQuestions(res.questions);
      const defaults: Record<string, string> = {};
      for (const q of res.questions) {
        const rec = q.options.find((o) => o.recommended) ?? q.options[0];
        if (rec) {
          defaults[q.id] = rec.id;
        }
      }
      setSelectedByQuestion(defaults);
      setCustomByQuestion({});
      setPhase("options");
      return;
    }

    if (res.draft) {
      setDraft(res.draft);
      setPhase("review");
    }
  };

  const handleAnalyzeInitialPrompt = async (overrideText?: string) => {
    const clean = (overrideText ?? promptText).trim();
    if (!clean || loading) return;

    setErrorMsg(null);
    setPromptText(clean);
    setLoading(true);

    try {
      const res = isDemo
        ? runLocalFallbackPlanner(clean, [], state)
        : await beloClient.planGoal({
            userInput: clean,
            state,
          });
      applyPlanResponse(res);
    } catch {
      const fallback = runLocalFallbackPlanner(clean, [], state);
      applyPlanResponse(fallback);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmitSelectedOptions = async () => {
    if (loading) return;
    setErrorMsg(null);

    const answers: GoalPlanAnswer[] = [];
    for (const q of questions) {
      const selId = selectedByQuestion[q.id];
      if (selId === "__custom__") {
        const customVal = (customByQuestion[q.id] ?? "").trim();
        if (customVal.length < 2) {
          setErrorMsg(
            `Completa tu respuesta personalizada en «${q.title}» o elige una opción sugerida.`
          );
          return;
        }
        answers.push({
          questionId: q.id,
          questionTitle: q.title,
          selectedLabel: customVal,
          selectedValue: customVal,
        });
      } else {
        const chosen: GoalPlanOption | undefined =
          q.options.find((o) => o.id === selId) ?? q.options[0];
        if (chosen) {
          answers.push({
            questionId: q.id,
            questionTitle: q.title,
            selectedLabel: chosen.label,
            selectedValue: chosen.value,
          });
        }
      }
    }

    setLoading(true);
    try {
      const res = isDemo
        ? runLocalFallbackPlanner(promptText, answers, state)
        : await beloClient.planGoal({
            userInput: promptText,
            answers,
            state,
          });
      if (res.draft) {
        setAssistantMessage(res.assistantMessage);
        setDraft(res.draft);
        setPhase("review");
      } else {
        const localReady = runLocalFallbackPlanner(promptText, answers, state);
        applyPlanResponse(localReady);
      }
    } catch {
      const localReady = runLocalFallbackPlanner(promptText, answers, state);
      applyPlanResponse(localReady);
    } finally {
      setLoading(false);
    }
  };

  const openManualAdjustment = (sourceDraft?: GoalDraftProposal | null) => {
    setErrorMsg(null);
    if (sourceDraft) {
      setManualCategory(sourceDraft.category);
      setManualTitle(sourceDraft.title);
      setManualSpecs(sourceDraft.specsSummary);
      setManualTargetUsd(String(Math.round(sourceDraft.targetCents / 100)));
      setManualMonths(String(sourceDraft.deadlineMonths));
      setManualBrand(sourceDraft.brand ?? "");
    } else if (promptText.trim()) {
      setManualTitle(promptText.trim());
    }
    setPhase("manual");
  };

  const handleSaveManualToReview = () => {
    setErrorMsg(null);
    const cleanTitle = manualTitle.trim();
    if (cleanTitle.length < 4) {
      setErrorMsg("Ingresa un nombre claro de al menos 4 caracteres.");
      return;
    }
    const parsedUsd = Number(manualTargetUsd.replace(",", ".").trim());
    if (!Number.isFinite(parsedUsd) || parsedUsd <= 0) {
      setErrorMsg("Ingresa un importe válido en dólares.");
      return;
    }
    if (
      (manualCategory === "purchase" || manualCategory === "travel") &&
      manualSpecs.trim().length < 5
    ) {
      setErrorMsg(
        manualCategory === "purchase"
          ? "Detalla especificaciones mínimas (ej. «16GB RAM, 512GB SSD») para buscar sin ruido."
          : "Indica destino y duración aproximada."
      );
      return;
    }

    const targetCents = Math.round(parsedUsd * 100);
    const months = Math.max(1, Math.min(60, Math.round(Number(manualMonths) || 4)));
    const updatedDraft: GoalDraftProposal = {
      id: draft?.id ?? `draft-manual-${Date.now()}`,
      mode: "create",
      title: cleanTitle,
      category: manualCategory,
      targetCents,
      ceilingCents: Math.round(targetCents * 1.15),
      deadlineMonths: months,
      brand: manualCategory === "purchase" ? manualBrand.trim() : "",
      brandStrict: manualCategory === "purchase" && Boolean(manualBrand.trim()),
      specsSummary:
        manualSpecs.trim() ||
        (manualCategory === "emergency"
          ? "Colchón de liquidez protegida"
          : "Ahorro planificado"),
      market: draft?.market ?? "Argentina",
      summaryNote: `Ritmo estimado: ${formatMoney(Math.ceil(targetCents / months))}/mes durante ${months} ${months === 1 ? "mes" : "meses"}.`,
    };
    setDraft(updatedDraft);
    setAssistantMessage("Revisemos los datos finales antes de guardar tu meta:");
    setPhase("review");
  };

  const handleConfirmFinalDraft = async () => {
    if (!draft || saving) return;
    setSaving(true);
    try {
      await onConfirmDraft(draft);
    } finally {
      setSaving(false);
    }
  };

  const sheetTitle =
    phase === "options"
      ? "Afinemos tu meta"
      : phase === "review"
        ? "Confirmar meta"
        : phase === "manual"
          ? "Ajustar detalles"
          : "¿Cuál es tu próxima meta?";

  const sheetSubtitle =
    phase === "prompt"
      ? "Cuéntasela en una frase al agente. Evaluará tu saldo libre, compromisos y precios reales antes de crearla."
      : phase === "options"
        ? "Elige una recomendación adaptada a tus finanzas o escribe la tuya."
        : undefined;

  const renderFooter = () => {
    if (phase === "options") {
      return (
        <View style={styles.footerStack}>
          <ActionButton
            label={
              loading
                ? "Estructurando borrador…"
                : "Continuar con mi selección"
            }
            variant="confirm"
            disabled={loading}
            onPress={() => {
              void handleSubmitSelectedOptions();
            }}
          />
          <ActionButton
            label="‹ Cambiar lo que escribí"
            variant="ghost"
            disabled={loading}
            onPress={() => {
              setErrorMsg(null);
              setPhase("prompt");
            }}
          />
        </View>
      );
    }

    if (phase === "manual") {
      return (
        <View style={styles.footerStack}>
          <ActionButton
            label="Revisar borrador limpio"
            variant="confirm"
            onPress={handleSaveManualToReview}
          />
          <ActionButton
            label="‹ Volver al asistente"
            variant="ghost"
            onPress={() => {
              setErrorMsg(null);
              setPhase(draft ? "review" : "prompt");
            }}
          />
        </View>
      );
    }

    return undefined;
  };

  return (
    <DecisionSheet
      visible={visible}
      onClose={onClose}
      kicker={`ASISTENTE DE METAS · ${modeTag}`}
      title={sheetTitle}
      subtitle={sheetSubtitle}
      maxHeightRatio={0.9}
      footer={renderFooter()}
    >
      <View style={styles.container}>
        {/* Discreet real-time financial snapshot pill */}
        <View
          style={[
            styles.contextBanner,
            {
              backgroundColor: colors.surface,
              borderColor: colors.cardBorder,
            },
          ]}
        >
          <AppIcon name="shieldCheck" size={16} color={colors.iconPositiveFg} />
          <AppText role="rowMetadata" tone="muted" style={styles.contextText}>
            Libre hoy: {formatMoney(freeCents)}
            {commitmentsCents > 0
              ? ` · Compromisos: ${formatMoney(commitmentsCents)}`
              : ""}
            {reserveCents > 0 ? ` · Reserva: ${formatMoney(reserveCents)}` : ""}
          </AppText>
        </View>

        {/* Agent feedback bubble when rephrasing or guiding */}
        {assistantMessage ? (
          <View
            style={[
              styles.agentNote,
              {
                backgroundColor: colors.surface,
                borderColor: colors.cardBorder,
              },
            ]}
          >
            <AppText role="kvLabel">{assistantMessage}</AppText>
          </View>
        ) : null}

        {/* PHASE 1: Single conversational / voice bar */}
        {phase === "prompt" ? (
          <View style={styles.promptBlock}>
            <AgentComposer
              value={promptText}
              onChangeText={setPromptText}
              onSend={(override) => {
                void handleAnalyzeInitialPrompt(override);
              }}
              placeholder="Ej: Quiero una laptop para programar o viajar a Brasil…"
              quickPrompts={suggestions}
              disabled={loading}
              onFallbackAudioBlob={
                !isDemo
                  ? async (audioBase64, mimeType) => {
                      const voiceRes = await beloClient.sendVoiceTurn({
                        audioBase64,
                        audioMimeType: mimeType,
                        state,
                      });
                      return voiceRes.transcript || null;
                    }
                  : undefined
              }
            />

            {loading ? (
              <View style={styles.loadingRow}>
                <AppText role="rowMetadata" tone="positive">
                  Analizando tu liquidez, compromisos y opciones recomendadas…
                </AppText>
              </View>
            ) : (
              <View style={styles.subtleManualWrap}>
                <ActionButton
                  label="Ya tengo todos los datos exactos (carga manual) ›"
                  variant="link"
                  onPress={() => openManualAdjustment(null)}
                />
              </View>
            )}
          </View>
        ) : null}

        {/* PHASE 2: Antigravity-style 3-option cards + Custom option */}
        {phase === "options" ? (
          <View style={styles.questionsStack}>
            {questions.map((q, qIndex) => {
              const selectedId = selectedByQuestion[q.id];
              const isCustomSelected = selectedId === "__custom__";

              return (
                <View key={q.id} style={styles.questionGroup}>
                  <AppText role="sectionLabel" tone="section">
                    {questions.length > 1
                      ? `PASO ${qIndex + 1} DE ${questions.length} · ${q.title.toUpperCase()}`
                      : q.title.toUpperCase()}
                  </AppText>

                  <View style={styles.optionsList}>
                    {q.options.map((opt) => {
                      const isSelected = selectedId === opt.id;
                      return (
                        <Pressable
                          key={opt.id}
                          accessibilityRole="radio"
                          accessibilityState={{ checked: isSelected }}
                          onPress={() =>
                            setSelectedByQuestion((prev) => ({
                              ...prev,
                              [q.id]: opt.id,
                            }))
                          }
                          style={[
                            styles.optionCard,
                            {
                              backgroundColor: colors.surface,
                              borderColor: isSelected
                                ? colors.focus
                                : colors.cardBorder,
                            },
                          ]}
                        >
                          <View style={styles.optionHeader}>
                            <View
                              style={[
                                styles.radioOuter,
                                {
                                  borderColor: isSelected
                                    ? colors.focus
                                    : colors.muted,
                                },
                              ]}
                            >
                              {isSelected ? (
                                <View
                                  style={[
                                    styles.radioInner,
                                    { backgroundColor: colors.focus },
                                  ]}
                                />
                              ) : null}
                            </View>

                            <View style={styles.optionTextWrap}>
                              <View style={styles.optionTitleRow}>
                                {opt.recommended ? (
                                  <View
                                    style={[
                                      styles.recBadge,
                                      { backgroundColor: colors.iconPositiveBg },
                                    ]}
                                  >
                                    <AppText
                                      role="demoBadge"
                                      style={{ color: colors.iconPositiveFg }}
                                    >
                                      RECOMENDADA
                                    </AppText>
                                  </View>
                                ) : null}
                                <AppText
                                  role="stateLabel"
                                  style={styles.optionTitle}
                                >
                                  {opt.label}
                                </AppText>
                              </View>

                              {opt.subtitle ? (
                                <AppText role="rowMetadata" tone="muted">
                                  {opt.subtitle}
                                </AppText>
                              ) : null}
                            </View>
                          </View>
                        </Pressable>
                      );
                    })}

                    {/* 4th Option: Custom user specification */}
                    <Pressable
                      accessibilityRole="radio"
                      accessibilityState={{ checked: isCustomSelected }}
                      onPress={() =>
                        setSelectedByQuestion((prev) => ({
                          ...prev,
                          [q.id]: "__custom__",
                        }))
                      }
                      style={[
                        styles.optionCard,
                        {
                          backgroundColor: colors.surface,
                          borderColor: isCustomSelected
                            ? colors.focus
                            : colors.cardBorder,
                        },
                      ]}
                    >
                      <View style={styles.optionHeader}>
                        <View
                          style={[
                            styles.radioOuter,
                            {
                              borderColor: isCustomSelected
                                ? colors.focus
                                : colors.muted,
                            },
                          ]}
                        >
                          {isCustomSelected ? (
                            <View
                              style={[
                                styles.radioInner,
                                { backgroundColor: colors.focus },
                              ]}
                            />
                          ) : null}
                        </View>
                        <View style={styles.optionTextWrap}>
                          <AppText role="stateLabel">
                            Otra opción personalizada…
                          </AppText>
                        </View>
                      </View>

                      {isCustomSelected ? (
                        <TextInput
                          value={customByQuestion[q.id] ?? ""}
                          onChangeText={(txt) =>
                            setCustomByQuestion((prev) => ({
                              ...prev,
                              [q.id]: txt,
                            }))
                          }
                          placeholder={q.customPlaceholder}
                          placeholderTextColor={colors.meta}
                          autoFocus
                          style={[
                            styles.customInput,
                            {
                              color: colors.text,
                              backgroundColor: colors.canvas,
                              borderColor: colors.buttonBorder,
                            },
                          ]}
                        />
                      ) : null}
                    </Pressable>
                  </View>
                </View>
              );
            })}
          </View>
        ) : null}

        {/* PHASE 3: Curated GoalDraftCard preview */}
        {phase === "review" && draft ? (
          <View style={styles.reviewBlock}>
            <GoalDraftCard
              draft={draft}
              onConfirm={() => {
                void handleConfirmFinalDraft();
              }}
              onEdit={() => openManualAdjustment(draft)}
            />
            <ActionButton
              label="‹ Volver a las opciones sugeridas"
              variant="ghost"
              disabled={saving}
              onPress={() => {
                setErrorMsg(null);
                setPhase(questions.length > 0 ? "options" : "prompt");
              }}
            />
          </View>
        ) : null}

        {/* PHASE 4: Optional manual fine-tuning */}
        {phase === "manual" ? (
          <View style={styles.manualForm}>
            <View style={styles.fieldGroup}>
              <AppText role="rowMetadata" tone="muted">
                Tipo de objetivo
              </AppText>
              <SegmentedTabs
                options={CATEGORY_OPTIONS}
                value={manualCategory}
                onChange={setManualCategory}
              />
            </View>

            <View style={styles.fieldGroup}>
              <AppText role="rowMetadata" tone="muted">
                Nombre limpio del objetivo
              </AppText>
              <TextInput
                value={manualTitle}
                onChangeText={setManualTitle}
                placeholder="Ej: Notebook Lenovo IdeaPad 15"
                placeholderTextColor={colors.meta}
                style={[
                  styles.input,
                  {
                    color: colors.text,
                    backgroundColor: colors.surface,
                    borderColor: colors.buttonBorder,
                  },
                ]}
              />
            </View>

            <View style={styles.fieldGroup}>
              <AppText role="rowMetadata" tone="muted">
                {manualCategory === "travel"
                  ? "Destino y duración"
                  : "Especificaciones mínimas para buscar sin ruido"}
              </AppText>
              <TextInput
                value={manualSpecs}
                onChangeText={setManualSpecs}
                placeholder={
                  manualCategory === "travel"
                    ? "Ej: Río de Janeiro, 7 noches"
                    : "Ej: 16GB RAM, 512GB SSD, nueva"
                }
                placeholderTextColor={colors.meta}
                style={[
                  styles.input,
                  {
                    color: colors.text,
                    backgroundColor: colors.surface,
                    borderColor: colors.buttonBorder,
                  },
                ]}
              />
            </View>

            <View style={styles.rowFields}>
              <View style={[styles.fieldGroup, styles.halfField]}>
                <AppText role="rowMetadata" tone="muted">
                  Importe (US$)
                </AppText>
                <TextInput
                  value={manualTargetUsd}
                  onChangeText={setManualTargetUsd}
                  keyboardType="decimal-pad"
                  placeholder="950"
                  placeholderTextColor={colors.meta}
                  style={[
                    styles.input,
                    {
                      color: colors.text,
                      backgroundColor: colors.surface,
                      borderColor: colors.buttonBorder,
                    },
                  ]}
                />
              </View>

              <View style={[styles.fieldGroup, styles.halfField]}>
                <AppText role="rowMetadata" tone="muted">
                  Plazo (meses)
                </AppText>
                <TextInput
                  value={manualMonths}
                  onChangeText={setManualMonths}
                  keyboardType="number-pad"
                  placeholder="4"
                  placeholderTextColor={colors.meta}
                  style={[
                    styles.input,
                    {
                      color: colors.text,
                      backgroundColor: colors.surface,
                      borderColor: colors.buttonBorder,
                    },
                  ]}
                />
              </View>
            </View>

            {manualCategory === "purchase" ? (
              <View style={styles.fieldGroup}>
                <AppText role="rowMetadata" tone="muted">
                  Marca preferida (opcional)
                </AppText>
                <TextInput
                  value={manualBrand}
                  onChangeText={setManualBrand}
                  placeholder="Ej: Lenovo, Apple, Asus"
                  placeholderTextColor={colors.meta}
                  style={[
                    styles.input,
                    {
                      color: colors.text,
                      backgroundColor: colors.surface,
                      borderColor: colors.buttonBorder,
                    },
                  ]}
                />
              </View>
            ) : null}
          </View>
        ) : null}

        {errorMsg ? (
          <AppText role="rowMetadata" tone="risk">
            {errorMsg}
          </AppText>
        ) : null}
      </View>
    </DecisionSheet>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.s3,
    paddingBottom: spacing.s2,
  },
  contextBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.s2,
    paddingHorizontal: spacing.s3,
    paddingVertical: spacing.s2,
    borderRadius: radii.secondaryButton,
    borderWidth: 1,
  },
  contextText: {
    flex: 1,
  },
  agentNote: {
    padding: spacing.s3,
    borderRadius: radii.card,
    borderWidth: 1,
  },
  promptBlock: {
    gap: spacing.s3,
  },
  loadingRow: {
    paddingVertical: spacing.s2,
  },
  subtleManualWrap: {
    alignItems: "flex-start",
    paddingTop: spacing.s1,
  },
  questionsStack: {
    gap: spacing.s4,
  },
  questionGroup: {
    gap: spacing.s2,
  },
  optionsList: {
    gap: spacing.s2,
  },
  optionCard: {
    borderRadius: radii.cta,
    borderWidth: 1,
    padding: spacing.s3,
    gap: spacing.s2,
  },
  optionHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: spacing.s3,
  },
  radioOuter: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1.75,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 2,
  },
  radioInner: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  optionTextWrap: {
    flex: 1,
    gap: 4,
  },
  optionTitleRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: spacing.s2,
  },
  recBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: radii.demoBadge,
  },
  optionTitle: {
    flexShrink: 1,
  },
  customInput: {
    minHeight: metrics.minTouchTarget,
    borderRadius: radii.secondaryButton,
    borderWidth: 1,
    paddingHorizontal: spacing.s3,
    fontSize: TYPOGRAPHY.kvLabel.fontSize,
    fontFamily: TYPOGRAPHY.kvLabel.fontFamily,
  },
  reviewBlock: {
    gap: spacing.s2,
  },
  footerStack: {
    gap: spacing.s2,
  },
  manualForm: {
    gap: spacing.s3,
  },
  fieldGroup: {
    gap: 6,
  },
  rowFields: {
    flexDirection: "row",
    gap: spacing.s3,
  },
  halfField: {
    flex: 1,
  },
  input: {
    minHeight: metrics.ctaHeight,
    borderRadius: radii.cta,
    borderWidth: 1,
    paddingHorizontal: spacing.s3,
    fontSize: TYPOGRAPHY.kvLabel.fontSize,
    fontFamily: TYPOGRAPHY.kvLabel.fontFamily,
  },
});

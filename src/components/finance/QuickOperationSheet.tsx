import React, { useEffect, useState } from "react";
import { StyleSheet, TextInput, View } from "react-native";
import { formatMoney } from "@/src/demo/format";
import type { DemoAction } from "@/src/demo/reducer";
import { getAvailableCents } from "@/src/demo/selectors";
import type { DemoState } from "@/src/demo/types";
import { convertCurrencyDecimalToUsdCents } from "@/src/domain/decimalMoney";
import { beloClient } from "@/src/services/beloClient";
import { useThemeTokens } from "@/src/theme/ThemeProvider";
import { metrics, radii, spacing } from "@/src/theme/tokens";
import { TYPOGRAPHY } from "@/src/theme/typography";
import { ActionButton } from "../ui/ActionButton";
import { AppText } from "../ui/AppText";
import { DecisionSheet } from "../ui/DecisionSheet";
import { SegmentedTabs } from "../ui/SegmentedTabs";

export type QuickOperationKind = "transfer" | "swap" | "pix_payout" | null;

interface QuickOperationSheetProps {
  kind: QuickOperationKind;
  onClose: () => void;
  state: DemoState;
  dispatch: React.Dispatch<DemoAction>;
  onProposalReady: () => void;
  onAskAgent: (prompt: string) => void;
}

/**
 * Compact Editorial V6 form sheet for direct financial actions (Enviar, Convertir, Pagar Pix).
 * Never executes transactions directly — always prepares a validated quote/proposal
 * and hands off to the unified ContributionSheet for explicit authorization and 2FA.
 */
export function QuickOperationSheet({
  kind,
  onClose,
  state,
  dispatch,
  onProposalReady,
  onAskAgent,
}: QuickOperationSheetProps) {
  const { colors } = useThemeTokens();
  const isLive = state.dataSourceMode === "belo_live";
  const availableCents = getAvailableCents(state);
  const modeTag = isLive ? "BELO LIVE" : "DEMO";

  const [recipient, setRecipient] = useState("");
  const [rail, setRail] = useState<"BELOTAG" | "CVU" | "TRON">("BELOTAG");
  const [transferCurrency, setTransferCurrency] = useState<"USDT" | "ARGt">(
    isLive ? "USDT" : "ARGt"
  );
  const [swapPair, setSwapPair] = useState<"ARGT_USDT" | "USDT_ARGT">(
    isLive ? "USDT_ARGT" : "ARGT_USDT"
  );
  const [pixKey, setPixKey] = useState("");
  const [amountInput, setAmountInput] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!kind) return;
    setErrorMsg(null);
    setSubmitting(false);
    if (kind === "swap") {
      setSwapPair(isLive ? "USDT_ARGT" : "ARGT_USDT");
      setAmountInput(isLive ? "0.50" : "15");
    } else if (kind === "pix_payout") {
      setAmountInput(isLive ? "5" : "50");
    } else {
      setTransferCurrency(isLive ? "USDT" : "ARGt");
      setAmountInput(isLive ? "0.50" : "10");
    }
  }, [kind, isLive]);

  if (!kind) return null;

  const cleanAmount = amountInput.replace(",", ".").trim();
  const numericVal = Number(cleanAmount);

  const handlePrepareQuote = async () => {
    setErrorMsg(null);
    if (!cleanAmount || Number.isNaN(numericVal) || numericVal <= 0) {
      setErrorMsg("Ingresa un importe mayor a cero.");
      return;
    }

    if (kind === "transfer" && !recipient.trim()) {
      setErrorMsg(
        rail === "BELOTAG"
          ? "Ingresa el $belotag del destinatario."
          : rail === "CVU"
            ? "Ingresa el CVU, CBU o alias en ARS."
            : "Ingresa la dirección de red TRON."
      );
      return;
    }

    if (kind === "pix_payout" && !pixKey.trim()) {
      setErrorMsg("Ingresa la llave Pix (CPF, correo, teléfono o aleatoria).");
      return;
    }

    if (isLive) {
      setSubmitting(true);
      try {
        if (kind === "swap") {
          const sourceCurrency = swapPair === "ARGT_USDT" ? "ARGt" : "USDT";
          const targetCurrency = swapPair === "ARGT_USDT" ? "USDT" : "ARGt";
          const res = await beloClient.previewOperation(
            {
              kind: "swap",
              sourceCurrency,
              targetCurrency,
              quoteAmount: cleanAmount,
              quoteCurrency: "USDT",
              reason: `Conversión ${sourceCurrency} → ${targetCurrency}`,
            },
            state
          );
          dispatch({ type: "SET_LIVE_PROPOSAL", proposal: res.proposal });
        } else if (kind === "transfer") {
          const res = await beloClient.previewOperation(
            {
              kind: "transfer",
              address: recipient.trim(),
              addressType: rail,
              currency: transferCurrency,
              quoteAmount: cleanAmount,
              quoteCurrency: transferCurrency,
              recipientLabel: recipient.trim(),
              reason: `Envío a ${recipient.trim()}`,
            },
            state
          );
          dispatch({ type: "SET_LIVE_PROPOSAL", proposal: res.proposal });
        } else {
          const res = await beloClient.previewOperation(
            {
              kind: "pix_payout",
              pixKey: pixKey.trim(),
              brlAmount: cleanAmount,
              recipientLabel: pixKey.trim(),
              reason: `Pago Pix a ${pixKey.trim()}`,
            },
            state
          );
          dispatch({ type: "SET_LIVE_PROPOSAL", proposal: res.proposal });
        }
        onClose();
        onProposalReady();
      } catch (err) {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : "No pudimos obtener la cotización en Belo."
        );
      } finally {
        setSubmitting(false);
      }
      return;
    }

    // Deterministic Demo quote handoff to unified ContributionSheet
    if (kind === "swap") {
      const sourceCurrency = swapPair === "ARGT_USDT" ? "ARGt" : "USDT";
      const targetCurrency = swapPair === "ARGT_USDT" ? "USDT" : "ARGt";
      const usdCents = Math.max(100, Math.round(numericVal * 100));
      const argtFormatted = Math.round(numericVal * 1200).toLocaleString("es-AR");
      dispatch({
        type: "CREATE_OPERATION_PROPOSAL",
        kind: "swap",
        amountCents: usdCents,
        reason: `Conversión ${sourceCurrency} → ${targetCurrency}`,
        preview: {
          sourceCurrency,
          sourceAmountLabel:
            sourceCurrency === "ARGt"
              ? `${argtFormatted} ARGt`
              : `${numericVal} USDT`,
          targetCurrency,
          targetAmountLabel:
            targetCurrency === "USDT"
              ? `${numericVal} USDT`
              : `${argtFormatted} ARGt`,
          rateLabel: "1 USDT = 1.200 ARGt",
          feeLabel: "Sin comisión adicional",
        },
      });
    } else if (kind === "transfer") {
      const usdCents =
        transferCurrency === "ARGt"
          ? convertCurrencyDecimalToUsdCents(cleanAmount, "ARGt")
          : Math.max(50, Math.round(numericVal * 100));
      dispatch({
        type: "CREATE_OPERATION_PROPOSAL",
        kind: "transfer",
        amountCents: Math.max(50, usdCents),
        reason: `Transferencia a ${recipient.trim()}`,
        preview: {
          sourceCurrency: transferCurrency,
          sourceAmountLabel: `${cleanAmount} ${transferCurrency}`,
          recipientLabel: recipient.trim(),
          recipientRail: rail === "CVU" ? "CVU_ARS" : rail,
          feeLabel: "Sin comisión de red",
        },
      });
    } else {
      const usdCents = Math.max(
        50,
        convertCurrencyDecimalToUsdCents(cleanAmount, "BRL")
      );
      dispatch({
        type: "CREATE_OPERATION_PROPOSAL",
        kind: "pix_payout",
        amountCents: usdCents,
        reason: `Pago Pix a ${pixKey.trim()}`,
        preview: {
          sourceCurrency: "ARGt",
          sourceAmountLabel: `${Math.round((usdCents / 100) * 1200).toLocaleString("es-AR")} ARGt`,
          targetCurrency: "BRL",
          targetAmountLabel: `${cleanAmount} BRL`,
          recipientLabel: pixKey.trim(),
          recipientRail: "PIX",
          rateLabel: "1 USD ≈ 5,80 BRL",
          feeLabel: "Incluida en cotización",
        },
      });
    }

    onClose();
    onProposalReady();
  };

  const title =
    kind === "swap"
      ? "Convertir moneda"
      : kind === "pix_payout"
        ? "Pagar con Pix"
        : "Enviar dinero";

  const subtitle = `Disponible libre: ${formatMoney(availableCents)} · Tope por operación: ${formatMoney(state.guardrails.maxPerOperationCents)}`;

  const agentHelperPrompt =
    kind === "swap"
      ? isLive
        ? "Ayúdame a cotizar una conversión conveniente según mis saldos"
        : "Pasar 15 USDT desde ARGt"
      : kind === "pix_payout"
        ? "Ayúdame a preparar un pago por Pix"
        : "Quiero hacer una transferencia a un contacto de Belo";

  return (
    <DecisionSheet
      visible
      onClose={onClose}
      kicker={`PREPARAR OPERACIÓN · ${modeTag}`}
      title={title}
      subtitle={subtitle}
      maxHeightRatio={0.85}
      footer={
        <View style={styles.footerStack}>
          <ActionButton
            label={
              submitting ? "Preparando cotización..." : "Cotizar y revisar"
            }
            variant="confirm"
            disabled={submitting}
            onPress={() => {
              void handlePrepareQuote();
            }}
          />
          <ActionButton
            label="Pedir ayuda al agente ›"
            variant="ghost"
            disabled={submitting}
            onPress={() => {
              onClose();
              onAskAgent(agentHelperPrompt);
            }}
          />
        </View>
      }
    >
      <View style={styles.formStack}>
        {kind === "transfer" ? (
          <>
            <View style={styles.field}>
              <AppText role="rowMetadata" tone="muted">
                Riel de envío
              </AppText>
              <SegmentedTabs
                options={[
                  { value: "BELOTAG", label: "$belotag" },
                  { value: "CVU", label: "CVU / Alias" },
                  { value: "TRON", label: "Red TRON" },
                ]}
                value={rail}
                onChange={setRail}
              />
            </View>

            <View style={styles.field}>
              <AppText role="rowMetadata" tone="muted">
                Destinatario
              </AppText>
              <TextInput
                value={recipient}
                onChangeText={setRecipient}
                placeholder={
                  rail === "BELOTAG"
                    ? "Ej: $martin"
                    : rail === "CVU"
                      ? "Alias o CVU en pesos"
                      : "Dirección USDT (TRC-20)"
                }
                placeholderTextColor={colors.meta}
                autoCapitalize="none"
                autoCorrect={false}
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

            <View style={styles.rowFields}>
              <View style={[styles.field, { flex: 1 }]}>
                <AppText role="rowMetadata" tone="muted">
                  Moneda
                </AppText>
                <SegmentedTabs
                  options={[
                    { value: "USDT", label: "USDT" },
                    { value: "ARGt", label: "ARGt" },
                  ]}
                  value={transferCurrency}
                  onChange={setTransferCurrency}
                />
              </View>
              <View style={[styles.field, { flex: 1 }]}>
                <AppText role="rowMetadata" tone="muted">
                  {`Importe (${transferCurrency})`}
                </AppText>
                <TextInput
                  value={amountInput}
                  onChangeText={setAmountInput}
                  keyboardType="decimal-pad"
                  placeholder="0.50"
                  placeholderTextColor={colors.meta}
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
          </>
        ) : null}

        {kind === "swap" ? (
          <>
            <View style={styles.field}>
              <AppText role="rowMetadata" tone="muted">
                Par de conversión
              </AppText>
              <SegmentedTabs
                options={[
                  { value: "ARGT_USDT", label: "ARGt → USDT" },
                  { value: "USDT_ARGT", label: "USDT → ARGt" },
                ]}
                value={swapPair}
                onChange={setSwapPair}
              />
            </View>

            <View style={styles.field}>
              <AppText role="rowMetadata" tone="muted">
                Importe equivalente en USDT
              </AppText>
              <TextInput
                value={amountInput}
                onChangeText={setAmountInput}
                keyboardType="decimal-pad"
                placeholder="0.50"
                placeholderTextColor={colors.meta}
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
          </>
        ) : null}

        {kind === "pix_payout" ? (
          <>
            <View style={styles.field}>
              <AppText role="rowMetadata" tone="muted">
                Llave Pix en Brasil
              </AppText>
              <TextInput
                value={pixKey}
                onChangeText={setPixKey}
                placeholder="CPF, correo, +55... o chave aleatória"
                placeholderTextColor={colors.meta}
                autoCapitalize="none"
                autoCorrect={false}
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
                Importe a acreditar (BRL)
              </AppText>
              <TextInput
                value={amountInput}
                onChangeText={setAmountInput}
                keyboardType="decimal-pad"
                placeholder="10.00"
                placeholderTextColor={colors.meta}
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
          </>
        ) : null}

        {errorMsg ? (
          <AppText role="stateLabel" tone="risk">
            {errorMsg}
          </AppText>
        ) : (
          <AppText role="rowMetadata" tone="muted">
            Revisarás la cotización exacta, comisiones y tus reglas antes de autorizar con 2FA.
          </AppText>
        )}
      </View>
    </DecisionSheet>
  );
}

const styles = StyleSheet.create({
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
  footerStack: {
    gap: spacing.s1,
  },
});

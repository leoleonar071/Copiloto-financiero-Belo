import React, { useCallback, useEffect, useState } from "react";
import { Linking, Platform, StyleSheet, View } from "react-native";
import { formatMoney } from "@/src/demo/format";
import { DemoAction } from "@/src/demo/reducer";
import {
  canAuthorizeProposal,
  getAvailableCents,
  validateGuardrailsForOperation,
} from "@/src/demo/selectors";
import { DemoState } from "@/src/demo/types";
import { beloClient } from "@/src/services/beloClient";
import { useThemeTokens } from "@/src/theme/ThemeProvider";
import { spacing } from "@/src/theme/tokens";
import { ActionButton } from "../ui/ActionButton";
import { AppIcon } from "../ui/AppIcon";
import { AppText, MoneyText } from "../ui/AppText";
import { DecisionSheet } from "../ui/DecisionSheet";

interface ContributionSheetProps {
  visible: boolean;
  onClose: () => void;
  state: DemoState;
  dispatch: React.Dispatch<DemoAction>;
  onOpenGoal?: () => void;
  onOpenHistory?: () => void;
}

function KV({ label, value }: { label: string; value: string }) {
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

/**
 * S-16 (Authorization) + S-17 (Simulated Result & Receipt).
 * Handles eligible C -> D authorization, E blocked state with "Editar monto",
 * rejection, failed, and uncertain states safely.
 */
export function ContributionSheet({
  visible,
  onClose,
  state,
  dispatch,
  onOpenGoal,
  onOpenHistory,
}: ContributionSheetProps) {
  const { colors } = useThemeTokens();
  const [submitting, setSubmitting] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [liveStatusHint, setLiveStatusHint] = useState<string | null>(null);
  const [openedProposalId, setOpenedProposalId] = useState<string | null>(null);

  const proposal = state.activeProposal;
  const availableCents = getAvailableCents(state);
  const authCheck = canAuthorizeProposal(state);
  const modeTag = state.dataSourceMode === "belo_live" ? "BELO MCP" : "DEMO";

  const openBeloConsentUrl = useCallback(
    (url: string, propId: string): boolean => {
      if (Platform.OS === "web" && typeof window !== "undefined") {
        const popup = window.open(url, "_blank", "noopener,noreferrer");
        if (popup) {
          setOpenedProposalId(propId);
          return true;
        }
        return false;
      }
      void Linking.openURL(url);
      setOpenedProposalId(propId);
      return true;
    },
    []
  );

  const proposalId = proposal?.id;
  const proposalStatus = proposal?.status;
  const isLiveMode = state.dataSourceMode === "belo_live";
  const reserveCents = state.reserve.amountCents;
  const goalReservedCents = state.goal.reservedCents;

  // Automatically wait for the user's decision in Belo (`waitForApproval: true` on backend)
  useEffect(() => {
    if (
      !visible ||
      !isLiveMode ||
      !proposalId ||
      proposalStatus !== "awaiting_2fa"
    ) {
      return;
    }

    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const pollOnce = async () => {
      if (cancelled) return;
      try {
        const res = await beloClient.verifyOperation({
          id: proposalId,
          reserveCents,
          goalCents: goalReservedCents,
        });
        if (cancelled) return;
        if (res.status !== "awaiting_2fa") {
          dispatch({ type: "APPLY_LIVE_VERIFY_RESULT", result: res });
          return;
        }
        timer = setTimeout(() => {
          void pollOnce();
        }, 1800);
      } catch {
        if (!cancelled) {
          timer = setTimeout(() => {
            void pollOnce();
          }, 3000);
        }
      }
    };

    void pollOnce();

    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [
    visible,
    isLiveMode,
    proposalId,
    proposalStatus,
    reserveCents,
    goalReservedCents,
    dispatch,
  ]);

  const getOperationCopy = (kind?: string) => {
    switch (kind) {
      case "swap":
        return {
          kicker: `REVISIÓN DE SWAP · ${modeTag}`,
          title: "Proteger ahorro con Swap",
          subtitle: `De ${proposal?.preview?.sourceCurrency ?? "ARGt"} a ${proposal?.preview?.targetCurrency ?? "USDT"} para ${state.goal.title.toLowerCase()}`,
          confirmedTitle: "¡Cambio completado!",
        };
      case "pix_payout":
        return {
          kicker: `REVISIÓN PIX · ${modeTag}`,
          title: "Autorizar pago por Pix",
          subtitle: proposal?.preview?.recipientLabel ?? "Pago internacional en BRL",
          confirmedTitle: "¡Pago Pix enviado!",
        };
      case "transfer":
        return {
          kicker: `REVISIÓN TRANSFERENCIA · ${modeTag}`,
          title: "Autorizar transferencia",
          subtitle: proposal?.preview?.recipientLabel ?? "Envío desde Belo",
          confirmedTitle: "¡Envío exitoso!",
        };
      default:
        return {
          kicker: `REVISIÓN DE APORTE · ${modeTag}`,
          title: "Aportar a tu meta",
          subtitle: `De saldo operativo a ${state.goal.title.toLowerCase()}`,
          confirmedTitle: "¡Aporte confirmado!",
        };
    }
  };

  if (!proposal) {
    return (
      <DecisionSheet
        visible={visible}
        onClose={onClose}
        kicker={`REVISIÓN DE OPERACIÓN · ${modeTag}`}
        title="Sin propuesta pendiente"
        subtitle="Pídele al agente un swap ARGt → USDT, un pago Pix o revisa tus compromisos."
        footer={
          <ActionButton label="Cerrar" onPress={onClose} variant="secondary" />
        }
      >
        <AppText role="rowMetadata" tone="muted">
          No hay operaciones pendientes de autorización en este momento.
        </AppText>
      </DecisionSheet>
    );
  }

  const opCopy = getOperationCopy(proposal.kind);

  // S-17 Awaiting Belo 2FA confirmation
  if (proposal.status === "awaiting_2fa") {
    const hasRealUrl =
      Boolean(proposal.approvalUrl) &&
      !proposal.approvalUrl!.startsWith("belo://demo");
    const hasOpenedLink = openedProposalId === proposal.id;

    const handleVerify2fa = async () => {
      if (verifying) return;
      if (state.dataSourceMode !== "belo_live") {
        dispatch({
          type: "VERIFY_2FA_CONFIRMED",
          proposalId: proposal.id,
          referenceId:
            proposal.beloTxId ??
            `BELO-${(proposal.kind ?? "OP").toUpperCase()}-${String(proposal.amountCents).padStart(4, "0")}`,
        });
        return;
      }

      setVerifying(true);
      setLiveStatusHint(null);
      try {
        const res = await beloClient.verifyOperation({
          id: proposal.id,
          reserveCents: state.reserve.amountCents,
          goalCents: state.goal.reservedCents,
        });
        if (res.status === "awaiting_2fa") {
          setLiveStatusHint(res.message);
        } else {
          dispatch({ type: "APPLY_LIVE_VERIFY_RESULT", result: res });
        }
      } catch (err) {
        setLiveStatusHint(
          err instanceof Error
            ? err.message
            : "No se pudo verificar el estado en Belo todavía."
        );
      } finally {
        setVerifying(false);
      }
    };

    return (
      <DecisionSheet
        visible={visible}
        onClose={onClose}
        kicker={`APROBACIÓN 2FA · ${modeTag}`}
        title="Confirma en Belo (2FA)"
        subtitle="Revisa monto y destino en Belo para aprobar. Detectaremos tu confirmación automáticamente."
        footer={
          <View style={styles.footerStack}>
            {hasRealUrl ? (
              <ActionButton
                label={
                  hasOpenedLink
                    ? "Volver a abrir ventana de Belo"
                    : "Abrir confirmación en Belo"
                }
                onPress={() => {
                  if (proposal.approvalUrl) {
                    const ok = openBeloConsentUrl(
                      proposal.approvalUrl,
                      proposal.id
                    );
                    if (ok) {
                      setLiveStatusHint(
                        "Esperando tu confirmación en Belo... Esta pantalla se actualizará sola apenas apruebes."
                      );
                    }
                  }
                }}
                variant={hasOpenedLink ? "secondary" : "confirm"}
              />
            ) : null}
            <ActionButton
              label={
                verifying
                  ? "Consultando estado en Belo..."
                  : "Ya aprobé en Belo, verificar"
              }
              onPress={() => {
                void handleVerify2fa();
              }}
              variant={!hasRealUrl || hasOpenedLink ? "confirm" : "secondary"}
              disabled={verifying}
            />
            <ActionButton
              label="Cancelar solicitud"
              onPress={() =>
                dispatch({ type: "REJECT_PROPOSAL", proposalId: proposal.id })
              }
              variant="ghost"
              disabled={verifying}
            />
          </View>
        }
      >
        <MoneyText
          cents={proposal.amountCents}
          role="hero"
          style={styles.sheetHero}
        />

        <View style={styles.statusRow}>
          <AppIcon name="clock" size={16} color={colors.textWarning} />
          <AppText role="stateLabel" tone="warning" style={{ flex: 1 }}>
            {liveStatusHint ??
              "Esperando aprobación 2FA en tu app o enlace oficial de Belo."}
          </AppText>
        </View>

        {proposal.preview ? (
          <View style={styles.kvList}>
            <KV
              label="Operación"
              value={`${proposal.preview.sourceAmountLabel}${proposal.preview.targetAmountLabel ? ` → ${proposal.preview.targetAmountLabel}` : ""}`}
            />
            {proposal.preview.recipientLabel ? (
              <KV label="Destino" value={proposal.preview.recipientLabel} />
            ) : null}
            <KV
              label="Reserva protegida"
              value={formatMoney(state.reserve.amountCents)}
            />
          </View>
        ) : null}

        <AppText role="rowMetadata" tone="muted" style={styles.metaNote}>
          Revisa monto, destino y comisión en Belo antes de ingresar tu código. Una vez confirmada, la operación es irreversible.
        </AppText>
      </DecisionSheet>
    );
  }

  // S-17 Receipt / Outcome view
  if (
    proposal.status === "confirmed" ||
    proposal.status === "rejected" ||
    proposal.status === "failed" ||
    proposal.status === "uncertain"
  ) {
    const receipt = state.lastReceipt;
    const isConfirmed = proposal.status === "confirmed";
    const isUncertain = proposal.status === "uncertain";
    const isFailed = proposal.status === "failed";
    const isSendKind =
      proposal.kind === "transfer" || proposal.kind === "pix_payout";
    const isSwapKind = proposal.kind === "swap";

    const rawRef = receipt?.referenceId ?? proposal.referenceId;
    const shortRef = rawRef
      ? rawRef.length > 12
        ? `#${rawRef.slice(0, 8).toUpperCase()}`
        : rawRef
      : null;

    const title = isConfirmed
      ? opCopy.confirmedTitle
      : isUncertain
        ? "Resultado por verificar"
        : isFailed
          ? "Operación no completada"
          : "Operación cancelada";

    const statusText = isConfirmed
      ? state.dataSourceMode === "belo_live"
        ? "Confirmado en Belo · Comprobante verificado"
        : "Confirmado con 2FA · Saldos actualizados"
      : isUncertain
        ? "Resultado no confirmado; no repetir ciegamente."
        : isFailed
          ? "No se completó; tu saldo sigue intacto."
          : "Cancelada · sin movimiento de fondos.";

    const statusTone = isConfirmed
      ? "positive"
      : isUncertain
        ? "warning"
        : isFailed
          ? "risk"
          : "muted";

    const kickerLabel = isConfirmed
      ? `COMPROBANTE${shortRef ? ` · ${shortRef}` : ""}`
      : isFailed
        ? "OPERACIÓN NO COMPLETADA"
        : isUncertain
          ? "VERIFICACIÓN PENDIENTE"
          : "SIN MOVIMIENTO DE FONDOS";

    const friendlyFooterNote = isConfirmed
      ? proposal.kind === "transfer"
        ? `Enviado de forma instantánea${proposal.preview?.recipientLabel ? ` a ${proposal.preview.recipientLabel}` : ""} desde tu cuenta de Belo.`
        : proposal.kind === "pix_payout"
          ? "Tu pago Pix ya fue acreditado y verificado en Belo."
          : proposal.kind === "swap"
            ? "Conversión acreditada al instante en tu billetera de Belo."
            : receipt?.note ?? "Operación completada."
      : receipt?.note ?? "No se movió dinero de tu cuenta.";

    return (
      <DecisionSheet
        visible={visible}
        onClose={onClose}
        kicker={kickerLabel}
        title={title}
        subtitle={receipt?.timestampLabel ?? "Ahora · Belo"}
        footer={
          <View style={styles.footerStack}>
            <ActionButton
              label="Listo"
              onPress={onClose}
              variant={isConfirmed ? "confirm" : "secondary"}
            />
            {isSendKind && onOpenHistory ? (
              <ActionButton
                label="Ver movimientos"
                onPress={() => {
                  onClose();
                  onOpenHistory();
                }}
                variant="ghost"
              />
            ) : !isSendKind && onOpenGoal ? (
              <ActionButton
                label="Ver meta"
                onPress={() => {
                  onClose();
                  onOpenGoal();
                }}
                variant="ghost"
              />
            ) : null}
          </View>
        }
      >
        <MoneyText
          cents={proposal.amountCents}
          role="hero"
          style={styles.sheetHero}
        />

        <View style={styles.statusRow}>
          <AppIcon
            name={isConfirmed ? "check" : isUncertain ? "clock" : "info"}
            size={16}
            color={
              isConfirmed
                ? colors.textPositive
                : isUncertain
                  ? colors.textWarning
                  : isFailed
                    ? colors.textRisk
                    : colors.meta
            }
          />
          <AppText role="stateLabel" tone={statusTone} style={{ flex: 1 }}>
            {statusText}
          </AppText>
        </View>

        {receipt ? (
          <View style={styles.kvList}>
            {isSendKind ? (
              <>
                <KV
                  label={isConfirmed ? "Enviaste" : "Monto"}
                  value={
                    proposal.preview?.sourceAmountLabel ??
                    formatMoney(proposal.amountCents)
                  }
                />
                {proposal.preview?.recipientLabel ||
                receipt.counterpartyLabel ? (
                  <KV
                    label="Destinatario"
                    value={
                      proposal.preview?.recipientLabel ??
                      receipt.counterpartyLabel ??
                      "—"
                    }
                  />
                ) : null}
                <KV
                  label="Saldo disponible"
                  value={
                    isConfirmed
                      ? `${formatMoney(receipt.beforeOperatingCents)} → ${formatMoney(receipt.afterOperatingCents)}`
                      : formatMoney(receipt.afterOperatingCents)
                  }
                />
                {isConfirmed && shortRef ? (
                  <KV label="Comprobante Belo" value={shortRef} />
                ) : null}
              </>
            ) : isSwapKind ? (
              <>
                <KV
                  label={isConfirmed ? "Convertiste" : "Cambio"}
                  value={`${proposal.preview?.sourceAmountLabel ?? formatMoney(proposal.amountCents)}${proposal.preview?.targetAmountLabel ? ` → ${proposal.preview.targetAmountLabel}` : ""}`}
                />
                <KV
                  label="Saldo disponible"
                  value={
                    isConfirmed
                      ? `${formatMoney(receipt.beforeOperatingCents)} → ${formatMoney(receipt.afterOperatingCents)}`
                      : formatMoney(receipt.afterOperatingCents)
                  }
                />
                {isConfirmed && shortRef ? (
                  <KV label="Comprobante Belo" value={shortRef} />
                ) : null}
              </>
            ) : (
              <>
                <KV
                  label="Saldo operativo"
                  value={`${formatMoney(receipt.beforeOperatingCents)} → ${formatMoney(receipt.afterOperatingCents)}`}
                />
                <KV
                  label="Fondo de meta"
                  value={`${formatMoney(receipt.beforeGoalCents)} → ${formatMoney(receipt.afterGoalCents)}`}
                />
                {receipt.reserveCents > 0 ? (
                  <KV
                    label="Reserva protegida"
                    value={formatMoney(receipt.reserveCents)}
                  />
                ) : null}
              </>
            )}
          </View>
        ) : null}

        <AppText role="rowMetadata" tone="muted" style={styles.metaNote}>
          {friendlyFooterNote}
        </AppText>
      </DecisionSheet>
    );
  }

  // S-16 Blocked state (Scenario E or insufficient/stale)
  const isBlocked = proposal.status === "blocked" || !authCheck.valid;
  if (isBlocked) {
    const shortfall =
      authCheck.shortfallCents > 0
        ? authCheck.shortfallCents
        : Math.max(0, proposal.amountCents - availableCents);
    const extraEssential = state.commitments.find(
      (c) => c.id === "com-extra-essential"
    );

    return (
      <DecisionSheet
        visible={visible}
        onClose={onClose}
        kicker="CONTROL DE SEGURIDAD · DEMO"
        title="Aporte bloqueado"
        subtitle={`Propuesta de aporte a ${state.goal.title.toLowerCase()}`}
        footer={
          <View style={styles.footerStack}>
            <ActionButton
              label="Autorizar"
              onPress={() => {}}
              variant="confirm"
              disabled
            />
            {availableCents > 0 ? (
              <ActionButton
                label="Editar monto"
                onPress={() =>
                  dispatch({
                    type: "CREATE_REVISED_PROPOSAL",
                    amountCents: availableCents,
                  })
                }
                variant="ghost"
                recommended
              />
            ) : (
              <ActionButton
                label="Cerrar"
                onPress={onClose}
                variant="ghost"
              />
            )}
          </View>
        }
      >
        <MoneyText
          cents={proposal.amountCents}
          role="hero"
          style={styles.sheetHero}
        />

        <View style={styles.statusRow}>
          <AppIcon name="lock" size={16} color={colors.textRisk} />
          <AppText role="stateLabel" tone="risk" style={{ flex: 1 }}>
            {shortfall > 0
              ? `Faltan ${formatMoney(shortfall)} de saldo libre.`
              : authCheck.reason ?? "Propuesta bloqueada."}
          </AppText>
        </View>

        <View style={styles.kvList}>
          <KV label="Saldo libre actual" value={formatMoney(availableCents)} />
          {extraEssential ? (
            <KV
              label="Nuevo gasto esencial"
              value={formatMoney(extraEssential.amountCents)}
            />
          ) : null}
          <KV
            label="Reserva protegida"
            value={formatMoney(state.reserve.amountCents)}
          />
        </View>
      </DecisionSheet>
    );
  }

  // S-16 Eligible authorization (Scenario C or Swap/Transfer/Pix preview)
  const guardrailCheck = validateGuardrailsForOperation(state, {
    amountCents: proposal.amountCents,
    sourceCurrency: proposal.preview?.sourceCurrency,
    rail: proposal.preview?.recipientRail,
  });
  const afterAvailable = availableCents - proposal.amountCents;
  const isGoalSaving =
    proposal.kind === "swap" ||
    proposal.kind === "demo_contribution" ||
    !proposal.kind;
  const afterGoal = isGoalSaving
    ? state.goal.reservedCents + proposal.amountCents
    : state.goal.reservedCents;

  const handleConfirm = async () => {
    if (submitting || !guardrailCheck.allowed) return;
    setSubmitting(true);
    setLiveStatusHint(null);

    try {
      if (
        state.dataSourceMode === "belo_live" &&
        (proposal.kind === "swap" ||
          proposal.kind === "transfer" ||
          proposal.kind === "pix_payout")
      ) {
        const authRes = await beloClient.authorizeOperation({
          proposalId: proposal.id,
          snapshotVersion: proposal.snapshotVersion,
          state,
        });
        if (authRes.status === "awaiting_2fa") {
          dispatch({
            type: "START_2FA_APPROVAL",
            proposalId: proposal.id,
            approvalUrl: authRes.approvalUrl ?? "",
            beloTxId: authRes.beloTxId,
          });
          if (
            authRes.approvalUrl &&
            !authRes.approvalUrl.startsWith("belo://demo")
          ) {
            const opened = openBeloConsentUrl(authRes.approvalUrl, proposal.id);
            setLiveStatusHint(
              opened
                ? "Abrimos tu confirmación oficial en Belo. Apenas apruebes con tu 2FA, esta pantalla se actualizará sola."
                : "Toca «Abrir confirmación en Belo» abajo para aprobar con tu 2FA. Se actualizará automáticamente."
            );
          } else {
            setLiveStatusHint(authRes.message);
          }
        } else {
          dispatch({
            type: "APPLY_LIVE_VERIFY_RESULT",
            result: {
              ok: false,
              proposalId: proposal.id,
              status: authRes.status,
              lifecycleState: authRes.lifecycleState,
              message: authRes.message,
            },
          });
        }
        return;
      }

      if (
        proposal.kind === "swap" ||
        proposal.kind === "transfer" ||
        proposal.kind === "pix_payout"
      ) {
        dispatch({
          type: "START_2FA_APPROVAL",
          proposalId: proposal.id,
          approvalUrl: `belo://demo-2fa/${proposal.id}`,
          beloTxId: `BELO-${proposal.kind.toUpperCase()}-${String(proposal.amountCents).padStart(4, "0")}`,
        });
      } else {
        dispatch({
          type: "AUTHORIZE_PROPOSAL",
          proposalId: proposal.id,
          snapshotVersion: proposal.snapshotVersion,
        });
      }
    } catch (err) {
      setLiveStatusHint(
        err instanceof Error
          ? err.message
          : "No se pudo iniciar la aprobación 2FA en Belo."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <DecisionSheet
      visible={visible}
      onClose={onClose}
      kicker={opCopy.kicker}
      title={opCopy.title}
      subtitle={opCopy.subtitle}
      footer={
        <View style={styles.footerStack}>
          <ActionButton
            label={
              submitting
                ? "Enviando a Belo..."
                : proposal.kind === "swap" ||
                    proposal.kind === "transfer" ||
                    proposal.kind === "pix_payout"
                  ? "Autorizar y pasar a 2FA"
                  : "Autorizar"
            }
            onPress={() => {
              void handleConfirm();
            }}
            variant="confirm"
            disabled={submitting || !guardrailCheck.allowed}
          />
          <ActionButton
            label="No autorizar"
            onPress={() =>
              dispatch({ type: "REJECT_PROPOSAL", proposalId: proposal.id })
            }
            variant="ghost"
          />
        </View>
      }
    >
      <MoneyText
        cents={proposal.amountCents}
        role="hero"
        style={styles.sheetHero}
      />

      <View style={styles.statusRow}>
        <AppIcon
          name={guardrailCheck.allowed ? "check" : "lock"}
          size={16}
          color={
            guardrailCheck.allowed ? colors.textPositive : colors.textRisk
          }
        />
        <AppText
          role="stateLabel"
          tone={
            liveStatusHint
              ? "risk"
              : guardrailCheck.allowed
                ? "positive"
                : "risk"
          }
          style={{ flex: 1 }}
        >
          {liveStatusHint ??
            (guardrailCheck.allowed
              ? "Compromisos, guardrails y reserva protegidos."
              : guardrailCheck.reason ?? "Bloqueado por tus reglas.")}
        </AppText>
      </View>

      <View style={styles.kvList}>
        {proposal.preview ? (
          <>
            <KV
              label="Debitas"
              value={proposal.preview.sourceAmountLabel}
            />
            {proposal.preview.targetAmountLabel ? (
              <KV
                label="Recibes / Envías"
                value={proposal.preview.targetAmountLabel}
              />
            ) : null}
            {proposal.preview.rateLabel ? (
              <KV label="Cotización" value={proposal.preview.rateLabel} />
            ) : null}
            {proposal.preview.feeLabel ? (
              <KV label="Comisión" value={proposal.preview.feeLabel} />
            ) : null}
            {proposal.preview.recipientLabel ? (
              <KV label="Destino" value={proposal.preview.recipientLabel} />
            ) : null}
            {proposal.preview.yieldBenefitLabel ? (
              <KV
                label="Rendimiento"
                value={proposal.preview.yieldBenefitLabel}
              />
            ) : null}
          </>
        ) : null}
        <KV
          label="Saldo libre antes → después"
          value={`${formatMoney(availableCents)} → ${formatMoney(afterAvailable)}`}
        />
        {isGoalSaving ? (
          <KV
            label="Progreso meta antes → después"
            value={`${formatMoney(state.goal.reservedCents)} → ${formatMoney(afterGoal)}`}
          />
        ) : null}
        <KV
          label="Reserva protegida"
          value={formatMoney(state.reserve.amountCents)}
        />
      </View>
    </DecisionSheet>
  );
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
});

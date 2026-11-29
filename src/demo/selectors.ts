import type { AppIconName } from "../components/ui/AppIcon";
import type { SemanticTone } from "../components/ui/AppText";
import type { IconCircleTone } from "../components/ui/IconCircle";
import { computeGoalExactRatio, formatGoalPercent, formatMoney } from "./format";
import { MerchantBrand, resolveMerchantBrand } from "./merchants";
import {
  AnomalyResolution,
  DemoState,
  Goal,
  Offer,
  ReconciliationSuggestion,
  TransactionItem,
} from "./types";

export function getEssentialCommitmentsCents(state: DemoState): number {
  return state.commitments
    .filter((c) => c.kind === "essential" && c.status === "upcoming")
    .reduce((sum, c) => sum + c.amountCents, 0);
}

export function getFlexibleCommitmentsCents(state: DemoState): number {
  return state.commitments
    .filter((c) => c.kind === "flexible" && c.status === "upcoming")
    .reduce((sum, c) => sum + c.amountCents, 0);
}

export function getReserveCents(state: DemoState): number {
  return state.reserve.amountCents;
}

export function getCommittedAndProtectedCents(state: DemoState): number {
  return (
    getEssentialCommitmentsCents(state) +
    getFlexibleCommitmentsCents(state) +
    getReserveCents(state)
  );
}

export function getGrossFreeCents(state: DemoState): number {
  return state.operatingBalanceCents - getCommittedAndProtectedCents(state);
}

export function getAvailableCents(state: DemoState): number {
  return Math.max(0, getGrossFreeCents(state));
}

export function getDeficitCents(state: DemoState): number {
  return Math.max(0, -getGrossFreeCents(state));
}

export function getOwnTotalCents(state: DemoState): number {
  return state.operatingBalanceCents + state.goal.reservedCents;
}

export function getPendingIncomeCents(state: DemoState): number {
  return state.incomes
    .filter((i) => i.status === "expected" || i.status === "late")
    .reduce((sum, i) => sum + i.amountCents, 0);
}

export function hasLateIncome(state: DemoState): boolean {
  return state.incomes.some((i) => i.status === "late");
}

export function getPrimaryCompatibleOffer(state: DemoState): Offer | undefined {
  return state.offers.find((o) => o.validity === "compatible");
}

export function getDiscardedOffers(state: DemoState): Offer[] {
  return state.offers.filter((o) => o.validity !== "compatible");
}

export function getOfferGapCents(
  state: DemoState,
  offer: Offer,
  includeFreeBalance = true
): number | null {
  if (offer.totalCents === null) return null;
  const usable =
    state.goal.reservedCents +
    (includeFreeBalance ? getAvailableCents(state) : 0);
  return Math.max(0, offer.totalCents - usable);
}

export function isOfferFinanciable(
  state: DemoState,
  offer: Offer,
  includeFreeBalance = true
): boolean {
  if (state.dataHealth === "error" || state.dataHealth === "stale") {
    return false;
  }
  if (
    offer.validity !== "compatible" ||
    !offer.inStock ||
    offer.totalCents === null
  ) {
    return false;
  }
  if (offer.totalCents > state.goal.ceilingCents) {
    return false;
  }
  const gap = getOfferGapCents(state, offer, includeFreeBalance);
  return gap !== null && gap === 0;
}

export function getGoalProgressPercentLabel(state: DemoState): string {
  return formatGoalPercent(state.goal.reservedCents, state.goal.targetCents);
}

export function getGoalProgressRatio(state: DemoState): number {
  return computeGoalExactRatio(state.goal.reservedCents, state.goal.targetCents);
}

export function getUnreadNotificationsCount(state: DemoState): number {
  return state.notifications.filter((n) => !n.read).length;
}

export function canAuthorizeProposal(state: DemoState): {
  valid: boolean;
  shortfallCents: number;
  reason?: string;
} {
  const proposal = state.activeProposal;
  if (!proposal) {
    return {
      valid: false,
      shortfallCents: 0,
      reason: "No hay propuesta activa.",
    };
  }
  if (state.dataHealth === "error" || state.dataHealth === "stale") {
    return {
      valid: false,
      shortfallCents: 0,
      reason: "Datos desactualizados o sin conexión.",
    };
  }
  if (proposal.status !== "pendingApproval") {
    return {
      valid: false,
      shortfallCents: 0,
      reason: `Propuesta en estado ${proposal.status}.`,
    };
  }
  if (proposal.amountCents <= 0) {
    return { valid: false, shortfallCents: 0, reason: "Importe inválido." };
  }
  const available = getAvailableCents(state);
  if (proposal.amountCents > available) {
    return {
      valid: false,
      shortfallCents: proposal.amountCents - available,
      reason: "Saldo libre insuficiente sin afectar compromisos ni reserva.",
    };
  }
  return { valid: true, shortfallCents: 0 };
}

export function getTotalYieldMonthCents(state: DemoState): number {
  return state.currencyBalances.reduce((sum, b) => sum + b.yieldMonthCents, 0);
}

export function getYieldSummaryLabel(state: DemoState): string {
  const yielding = state.currencyBalances.find((b) => b.yieldRatePercent > 0);
  if (!yielding) {
    return "Sin rendimientos activos";
  }
  const rate = yielding.yieldRatePercent.toString().replace(".", ",");
  const monthCents = getTotalYieldMonthCents(state);
  if (monthCents <= 0) {
    return `${yielding.currency} · ${rate}% anual`;
  }
  const monthWhole = (monthCents / 100).toFixed(2).replace(".", ",");
  return `${yielding.currency} · ${rate}% anual · +US$\u00A0${monthWhole} este mes`;
}

export interface LiquiditySegments {
  totalCents: number;
  availableCents: number;
  commitmentsCents: number;
  reserveCents: number;
  availableRatio: number;
  commitmentsRatio: number;
  reserveRatio: number;
}

export function getLiquiditySegments(state: DemoState): LiquiditySegments {
  const availableCents = getAvailableCents(state);
  const commitmentsCents =
    getEssentialCommitmentsCents(state) + getFlexibleCommitmentsCents(state);
  const reserveCents = getReserveCents(state);
  const reconciledTotal = Math.max(
    state.operatingBalanceCents,
    availableCents + commitmentsCents + reserveCents
  );

  if (reconciledTotal <= 0) {
    return {
      totalCents: 0,
      availableCents: 0,
      commitmentsCents: 0,
      reserveCents: 0,
      availableRatio: 0,
      commitmentsRatio: 0,
      reserveRatio: 0,
    };
  }

  return {
    totalCents: reconciledTotal,
    availableCents,
    commitmentsCents,
    reserveCents,
    availableRatio: availableCents / reconciledTotal,
    commitmentsRatio: commitmentsCents / reconciledTotal,
    reserveRatio: reserveCents / reconciledTotal,
  };
}

export function getActiveGoals(state: DemoState): Goal[] {
  const list = state.goals ?? [];
  return list.filter((g) => g.searchState !== "archived");
}

export function getArchivedGoals(state: DemoState): Goal[] {
  const list = state.goals ?? [];
  return list.filter((g) => g.searchState === "archived");
}

export type TransactionVisualKind =
  | "duplicate"
  | "protected"
  | "swap"
  | "pix"
  | "deposit"
  | "transfer_out"
  | "payment";

export interface TransactionVisualMeta {
  kind: TransactionVisualKind;
  icon: AppIconName;
  iconTone: IconCircleTone;
  typeLabel: string;
  isInflow: boolean;
  excludeFromCashFlow: boolean;
}

export function classifyTransactionVisual(
  tx: TransactionItem,
  anomalyResolution: AnomalyResolution = "pending"
): TransactionVisualMeta {
  if (tx.flag === "possible_duplicate") {
    return {
      kind: "duplicate",
      icon: "shieldAlert",
      iconTone: anomalyResolution === "legitimate" ? "positive" : "risk",
      typeLabel: "Posible duplicado",
      isInflow: false,
      excludeFromCashFlow: false,
    };
  }

  if (tx.stateLabel === "Protegida") {
    return {
      kind: "protected",
      icon: "lock",
      iconTone: "positive",
      typeLabel: "Reserva protegida",
      isInflow: false,
      excludeFromCashFlow: true,
    };
  }

  const combined = `${tx.title} ${tx.subtitle}`.toLowerCase();

  if (
    combined.includes("swap") ||
    combined.includes("conversión") ||
    combined.includes("conversion") ||
    combined.includes("cambio")
  ) {
    return {
      kind: "swap",
      icon: "arrowLeftRight",
      iconTone: "neutral",
      typeLabel: "Conversión propia",
      isInflow: false,
      excludeFromCashFlow: true,
    };
  }

  if (combined.includes("pix")) {
    return {
      kind: "pix",
      icon: "zap",
      iconTone: "neutral",
      typeLabel: "Pago Pix",
      isInflow: false,
      excludeFromCashFlow: false,
    };
  }

  if (
    combined.includes("depósito") ||
    combined.includes("deposito") ||
    combined.includes("recibido") ||
    combined.includes("acredit") ||
    combined.includes("ingreso")
  ) {
    return {
      kind: "deposit",
      icon: "trendingUp",
      iconTone: "positive",
      typeLabel: "Ingreso recibido",
      isInflow: true,
      excludeFromCashFlow: false,
    };
  }

  if (
    combined.includes("envío") ||
    combined.includes("envio") ||
    combined.includes("transferencia") ||
    combined.includes("retiro")
  ) {
    return {
      kind: "transfer_out",
      icon: "send",
      iconTone: "neutral",
      typeLabel: "Transferencia enviada",
      isInflow: false,
      excludeFromCashFlow: false,
    };
  }

  return {
    kind: "payment",
    icon: "receipt",
    iconTone: "neutral",
    typeLabel: "Pago",
    isInflow: false,
    excludeFromCashFlow: false,
  };
}

export interface ActivityCashFlowSummary {
  inflowCents: number;
  outflowCents: number;
  netCents: number;
  internalSwapCount: number;
  externalCount: number;
}

export function getActivityCashFlow(state: DemoState): ActivityCashFlowSummary {
  let inflowCents = 0;
  let outflowCents = 0;
  let internalSwapCount = 0;
  let externalCount = 0;

  for (const tx of state.transactions) {
    if (tx.stateLabel === "Fallida") continue;
    const meta = classifyTransactionVisual(tx, state.anomaly.resolution);
    if (meta.kind === "swap") {
      internalSwapCount += 1;
      continue;
    }
    if (meta.excludeFromCashFlow) {
      continue;
    }
    externalCount += 1;
    if (meta.isInflow) {
      inflowCents += tx.amountCents;
    } else {
      outflowCents += tx.amountCents;
    }
  }

  return {
    inflowCents,
    outflowCents,
    netCents: inflowCents - outflowCents,
    internalSwapCount,
    externalCount,
  };
}

export type SmartPriorityTarget =
  | { kind: "proposal" }
  | { kind: "plan" }
  | { kind: "anomaly"; anomalyId: string }
  | { kind: "recurring"; commitmentId: string }
  | { kind: "reconciliation"; suggestion: ReconciliationSuggestion }
  | { kind: "offer"; goalId?: string };

export interface SmartPriorityItem {
  id: string;
  testID?: string;
  icon: AppIconName;
  iconTone: IconCircleTone;
  merchant?: MerchantBrand;
  title: string;
  subtitle: string;
  actionLabel: string;
  actionTone: SemanticTone;
  target: SmartPriorityTarget;
}

export function getSmartPriorities(state: DemoState): SmartPriorityItem[] {
  const items: SmartPriorityItem[] = [];

  // 1. Critical pending 2FA or blocked operation
  if (
    state.activeProposal &&
    (state.activeProposal.status === "awaiting_2fa" ||
      state.activeProposal.status === "pendingApproval" ||
      state.activeProposal.status === "blocked")
  ) {
    const p = state.activeProposal;
    const is2fa = p.status === "awaiting_2fa";
    const isBlocked = p.status === "blocked";
    items.push({
      id: `prio-prop-${p.id}`,
      icon: isBlocked ? "lock" : is2fa ? "clock" : "arrowLeftRight",
      iconTone: isBlocked ? "risk" : is2fa ? "warning" : "positive",
      title: is2fa
        ? "Aprobación 2FA pendiente en Belo"
        : isBlocked
          ? "Propuesta frenada por tus reglas"
          : "Operación lista para autorizar",
      subtitle: isBlocked
        ? p.blockReason ?? "Ajusta el monto para cumplir tu reserva"
        : `${p.preview?.sourceAmountLabel ?? formatMoney(p.amountCents)}${p.preview?.recipientLabel ? ` · ${p.preview.recipientLabel}` : ""}`,
      actionLabel: is2fa ? "Confirmar 2FA" : "Revisar",
      actionTone: isBlocked ? "risk" : is2fa ? "warning" : "positive",
      target: { kind: "proposal" },
    });
  }

  // 2. Real-time movement <-> commitment/income reconciliation match
  const firstReconciliation = state.reconciliationSuggestions?.[0];
  if (firstReconciliation) {
    const isCom = firstReconciliation.kind === "commitment_paid";
    items.push({
      id: `prio-rec-match-${firstReconciliation.id}`,
      icon: isCom ? "check" : "trendingUp",
      iconTone: "positive",
      title: isCom
        ? `¿Ya pagaste «${firstReconciliation.targetTitle}»?`
        : `¿Se acreditó «${firstReconciliation.targetTitle}»?`,
      subtitle: firstReconciliation.reason,
      actionLabel: "Conciliar",
      actionTone: "positive",
      target: { kind: "reconciliation", suggestion: firstReconciliation },
    });
  }

  // 3. Liquidity / late or pending expected income
  const pendingIncomeCents = getPendingIncomeCents(state);
  if (pendingIncomeCents > 0) {
    const late = hasLateIncome(state);
    items.push({
      id: "prio-income",
      testID: "priority-late-income",
      icon: "dollarSign",
      iconTone: late ? "warning" : "neutral",
      title: late ? "Cobro retrasado" : "Cobro previsto",
      subtitle: `${formatMoney(pendingIncomeCents)} pendientes · No sumados al saldo libre`,
      actionLabel: "Ver plan",
      actionTone: late ? "warning" : "muted",
      target: { kind: "plan" },
    });
  }

  // 3. Unresolved anomaly requiring user review
  if (
    state.anomaly.resolution === "pending" &&
    state.anomaly.movements.length > 0 &&
    state.anomaly.amountCents > 0
  ) {
    items.push({
      id: `prio-anom-${state.anomaly.id}`,
      testID: "activity-duplicate-row",
      icon: "shieldAlert",
      iconTone: "risk",
      title: "Revisa dos movimientos similares",
      subtitle: `${state.anomaly.merchant} · ${formatMoney(state.anomaly.amountCents)}`,
      actionLabel: "Revisar",
      actionTone: "risk",
      target: { kind: "anomaly", anomalyId: state.anomaly.id },
    });
  }

  // 4. Upcoming flexible subscription renewal
  const recurringItem = state.commitments.find(
    (c) => c.kind === "flexible" && c.status === "upcoming"
  );
  if (recurringItem) {
    items.push({
      id: `prio-rec-${recurringItem.id}`,
      testID: "activity-recurring-row",
      icon: "repeat",
      iconTone: "warning",
      merchant: recurringItem.merchant,
      title: `${recurringItem.title} vence pronto`,
      subtitle: `${formatMoney(recurringItem.amountCents, { suffix: "/mes" })} · Suscripción flexible`,
      actionLabel: "Ver compromiso",
      actionTone: "warning",
      target: { kind: "recurring", commitmentId: recurringItem.id },
    });
  }

  // 5. Compatible goal offer (only when an active purchase goal actually exists)
  const activeGoals = getActiveGoals(state);
  const purchaseGoal = activeGoals.find(
    (g) => (g.category ?? "purchase") === "purchase" && g.searchState === "active"
  );
  const primaryOffer = purchaseGoal ? getPrimaryCompatibleOffer(state) : undefined;
  if (purchaseGoal && primaryOffer) {
    const gap = getOfferGapCents(state, primaryOffer, true);
    items.push({
      id: `prio-offer-${primaryOffer.id}`,
      testID: "priority-offer-lenovo",
      icon: "tag",
      iconTone: gap === 0 ? "positive" : "neutral",
      merchant: resolveMerchantBrand(primaryOffer.title),
      title: primaryOffer.title,
      subtitle: `${formatMoney(primaryOffer.totalCents ?? 0)} · ${primaryOffer.specsLabel}`,
      actionLabel:
        gap !== null && gap > 0 ? `Faltan ${formatMoney(gap)}` : "Ver alternativa",
      actionTone: gap === 0 ? "positive" : "muted",
      target: { kind: "offer", goalId: purchaseGoal.id },
    });
  }

  return items.slice(0, 2);
}

export function validateGuardrailsForOperation(
  state: DemoState,
  params: {
    amountCents: number;
    sourceCurrency?: string;
    rail?: string;
  }
): { allowed: boolean; reason?: string; maxSafeCents: number } {
  const available = getAvailableCents(state);
  const maxSafeCents = Math.min(available, state.guardrails.maxPerOperationCents);

  if (params.rail) {
    const upper = params.rail.toUpperCase();
    const unsupported = [
      "CBU_USD",
      "ALIAS_USD",
      "BREB",
      "ACH",
      "SEPA",
      "INTERNATIONAL_ACCOUNT",
    ];
    if (unsupported.includes(upper)) {
      return {
        allowed: false,
        maxSafeCents,
        reason: `El riel ${upper} no está soportado por el MCP de Belo. Usa BELOTAG, CVU/CBU en ARS, Pix o red cripto.`,
      };
    }
  }

  if (
    params.sourceCurrency &&
    state.guardrails.protectedCurrencies.includes(params.sourceCurrency)
  ) {
    return {
      allowed: false,
      maxSafeCents,
      reason: `${params.sourceCurrency} está protegida en tus reglas para conservar rendimiento. Prioriza operar desde ARGt.`,
    };
  }

  if (params.amountCents > available) {
    return {
      allowed: false,
      maxSafeCents,
      reason: `Excede tu saldo libre (US$\u00A0${Math.round(available / 100)}) sin tocar compromisos ni reserva.`,
    };
  }

  if (params.amountCents > state.guardrails.maxPerOperationCents) {
    return {
      allowed: false,
      maxSafeCents,
      reason: `Supera tu tope por operación configurado (US$\u00A0${Math.round(state.guardrails.maxPerOperationCents / 100)}).`,
    };
  }

  return { allowed: true, maxSafeCents };
}

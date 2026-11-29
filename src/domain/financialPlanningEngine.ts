import type {
  BeloTransactionAnalyticsSummary,
  FinancialCadence,
  FinancialCashflowItem,
  FinancialCashflowItemType,
  FinancialProfileRecord,
} from "./contracts";

/**
 * Deterministic Financial Planning Engine & Context Gate (0 tokens, pure).
 *
 * All arithmetic uses integer cents; no floats, no LLM, no I/O.
 * Consumes the persisted financial profile, declared cashflow items and the
 * (optionally) cached Belo transaction analytics to produce honest projections.
 */

export interface FinancialGoalInput {
  id: string;
  title: string;
  reservedCents: number;
  targetCents: number;
  ceilingCents: number;
  deadlineMonths: number;
  searchState?: string;
}

export interface FinancialPlanningInput {
  nowMs: number;
  operatingBalanceCents: number;
  reserveCents: number;
  spendableNowCents: number;
  upcomingCommitmentsCents: number;
  profile: FinancialProfileRecord | null;
  cashflowItems: FinancialCashflowItem[];
  txAnalytics: BeloTransactionAnalyticsSummary | null;
  goals: FinancialGoalInput[];
  focusedGoalId?: string;
}

export interface SavingsCapacity {
  conservative: number;
  average: number;
  favorable: number;
}

export interface IncomeEstimate {
  average: number;
  conservative: number;
  favorable: number;
  source: "declared" | "belo_inferred" | "none";
}

export interface CashFlowForecast {
  spendableNowCents: number;
  projectedIncomeCents: number;
  expectedMonthlyExpensesCents: number;
  upcomingObligationsCents: number;
  projectedMonthEndBalanceCents: number;
  reachesMonthEnd: boolean;
  monthEndDeficitCents: number;
  scenarios: {
    conservative: number;
    average: number;
    favorable: number;
  };
}

export interface GoalFeasibilityAlternative {
  kind:
    | "extend_deadline"
    | "reduce_target"
    | "variable_savings"
    | "reprioritize"
    | "postpone";
  label: string;
  recommendedMonths?: number;
  recommendedTargetCents?: number;
}

export interface GoalFeasibility {
  goalId: string;
  remainingCents: number;
  requiredMonthlySavingCents: number;
  savingsCapacity: SavingsCapacity;
  sufficientContext: boolean;
  feasibleConservative: boolean | null;
  feasibleAverage: boolean | null;
  feasibleFavorable: boolean | null;
  estimatedCompletionMonthsConservative: number | null;
  competingGoalsConflictCents: number;
  alternatives: GoalFeasibilityAlternative[];
}

export type FinancialDataStatus =
  | "known"
  | "stale"
  | "confirmed_none"
  | "unknown";

export type GateTopic = "income" | "expenses" | "debts";

export type FinancialProfileReadiness =
  | "READY"
  | "INCOMPLETE"
  | "STALE"
  | "CONFLICTING"
  | "UNAVAILABLE";

export interface FinancialContextGateResult {
  gateRequired: boolean;
  sufficient: boolean;
  canRecommend: boolean;
  readiness: FinancialProfileReadiness;
  incomeStatus: FinancialDataStatus;
  expensesStatus: FinancialDataStatus;
  debtsStatus: FinancialDataStatus;
  // Backward-compatible aliases:
  knownIncome: boolean;
  staleIncome: boolean;
  knownExpenses: boolean;
  missing: string[];
  missingTopics: GateTopic[];
  questions: string[];
  questionTopics: GateTopic[];
}

const CADENCE_MONTHLY_FACTOR: Record<FinancialCadence, number> = {
  once: 0,
  weekly: 4.33,
  biweekly: 2.17,
  monthly: 1,
  quarterly: 1 / 3,
  annual: 1 / 12,
  irregular: 1,
};

const DAY_MS = 86_400_000;
const CYCLE_DAYS = 30;

function isIncomeType(t: FinancialCashflowItemType): boolean {
  return t === "income_fixed" || t === "income_variable";
}

function isExpenseType(t: FinancialCashflowItemType): boolean {
  return (
    t === "expense_essential" ||
    t === "expense_recurring" ||
    t === "expense_variable" ||
    t === "expense_extraordinary" ||
    t === "debt_installment" ||
    t === "family_obligation"
  );
}

function monthlyAmount(item: FinancialCashflowItem): number {
  const factor = CADENCE_MONTHLY_FACTOR[item.cadence] ?? 1;
  return Math.round(item.amountUsdCents * factor);
}

function isDueWithinCycle(nextDateIso: string | null | undefined, nowMs: number): boolean {
  if (!nextDateIso) return false;
  const parsed = Date.parse(nextDateIso);
  if (Number.isNaN(parsed)) return false;
  const daysUntil = (parsed - nowMs) / DAY_MS;
  return daysUntil <= CYCLE_DAYS;
}

function isItemStale(item: FinancialCashflowItem, nowMs: number): boolean {
  if (item.isStale === true) return true;
  const validUntil = Date.parse(item.validUntilIso);
  if (Number.isNaN(validUntil)) return false;
  return nowMs > validUntil;
}

export function computeIncomeEstimate(
  input: FinancialPlanningInput
): IncomeEstimate {
  let declaredAverage = 0;
  let declaredConservative = 0;
  let declaredFavorable = 0;
  let hasVariableIncome = false;

  const nowMs = input.nowMs;

  const activeIncomeItems = input.cashflowItems.filter(
    (i) => isIncomeType(i.itemType) && i.status === "active"
  );
  // The user said *something* about income (a value or explicitly "none").
  const hasIncomeSignal = activeIncomeItems.length > 0;

  for (const item of activeIncomeItems) {
    if (item.confirmedNone) continue; // explicit zero from the user
    if (isItemStale(item, nowMs)) continue; // stale items are not trusted for projections

    const monthly = monthlyAmount(item);
    if (item.itemType === "income_fixed") {
      declaredAverage += monthly;
      declaredConservative += monthly;
      declaredFavorable += monthly;
    } else {
      hasVariableIncome = true;
      const min =
        item.rangeMinUsdCents !== null && item.rangeMinUsdCents !== undefined
          ? item.rangeMinUsdCents
          : Math.round(monthly * 0.7);
      const max =
        item.rangeMaxUsdCents !== null && item.rangeMaxUsdCents !== undefined
          ? item.rangeMaxUsdCents
          : Math.round(monthly * 1.1);
      declaredAverage += Math.round((min + max) / 2);
      declaredConservative += min;
      declaredFavorable += max;
    }
  }

  const tx = input.txAnalytics;
  const profileVariable =
    input.profile?.incomeStability === "variable" ||
    input.profile?.workModality === "freelance";

  let average = declaredAverage;
  let conservative = declaredConservative;
  let favorable = declaredFavorable;
  let source: IncomeEstimate["source"] = hasIncomeSignal ? "declared" : "none";

  // Only infer from Belo when the user has NOT declared anything about income
  // AND the Belo history is complete enough to be representative.
  if (
    !hasIncomeSignal &&
    tx &&
    tx.historyCompleteness === "sufficient" &&
    tx.averageMonthlyInflowCents > 0
  ) {
    average = tx.averageMonthlyInflowCents;
    conservative =
      tx.conservativeMonthlyInflowCents ||
      tx.medianMonthlyInflowCents ||
      average;
    favorable = Math.max(average, tx.averageMonthlyInflowCents);
    source = "belo_inferred";
  }

  if (hasVariableIncome || profileVariable) {
    if (
      tx &&
      tx.historyCompleteness === "sufficient" &&
      tx.conservativeMonthlyInflowCents > 0
    ) {
      conservative =
        declaredConservative > 0
          ? Math.min(declaredConservative, tx.conservativeMonthlyInflowCents)
          : tx.conservativeMonthlyInflowCents;
      average =
        declaredAverage > 0 ? declaredAverage : Math.max(average, conservative);
    }
  }

  if (favorable < average) favorable = average;
  if (conservative > average) conservative = average;
  if (conservative < 0) conservative = 0;
  if (average < 0) average = 0;
  if (favorable < 0) favorable = 0;

  return { average, conservative, favorable, source };
}

export function computeMonthlyExpenses(input: FinancialPlanningInput): {
  monthlyCents: number;
  upcomingDebtCents: number;
} {
  let monthlyCents = 0;
  let upcomingDebtCents = 0;

  for (const item of input.cashflowItems) {
    if (!isExpenseType(item.itemType) || item.status !== "active") continue;
    if (item.confirmedNone) continue;
    const monthly = monthlyAmount(item);

    if (item.itemType === "debt_installment" || item.itemType === "expense_extraordinary") {
      if (isDueWithinCycle(item.nextDateIso, input.nowMs)) {
        upcomingDebtCents += item.amountUsdCents;
      } else {
        monthlyCents += monthly;
      }
    } else {
      monthlyCents += monthly;
    }
  }

  if (input.profile?.externalMonthlyExpenseCents) {
    monthlyCents += input.profile.externalMonthlyExpenseCents;
  }

  // NOTE: Belo outflows are intentionally NOT treated as the user's total
  // monthly expenses. They only represent spending visible in Belo.

  return { monthlyCents, upcomingDebtCents };
}

export function computeSavingsCapacity(input: FinancialPlanningInput): SavingsCapacity {
  const income = computeIncomeEstimate(input);
  const { monthlyCents } = computeMonthlyExpenses(input);
  return {
    conservative: income.conservative - monthlyCents,
    average: income.average - monthlyCents,
    favorable: income.favorable - monthlyCents,
  };
}

export function forecastCashFlow(input: FinancialPlanningInput): CashFlowForecast {
  const income = computeIncomeEstimate(input);
  const { monthlyCents, upcomingDebtCents } = computeMonthlyExpenses(input);
  const upcomingObligationsCents =
    input.upcomingCommitmentsCents + upcomingDebtCents;

  const project = (incomeForProjection: number) =>
    input.spendableNowCents + incomeForProjection - monthlyCents - upcomingDebtCents;

  const conservative = project(income.conservative);
  const average = project(income.average);
  const favorable = project(income.favorable);

  const projectedMonthEndBalanceCents = conservative;
  const reachesMonthEnd = projectedMonthEndBalanceCents >= 0;

  return {
    spendableNowCents: input.spendableNowCents,
    projectedIncomeCents: income.conservative,
    expectedMonthlyExpensesCents: monthlyCents,
    upcomingObligationsCents,
    projectedMonthEndBalanceCents,
    reachesMonthEnd,
    monthEndDeficitCents: Math.max(0, -projectedMonthEndBalanceCents),
    scenarios: { conservative, average, favorable },
  };
}

export function detectCompetingGoalsConflict(input: FinancialPlanningInput): number {
  const capacity = computeSavingsCapacity(input).conservative;
  const activeGoals = input.goals.filter(
    (g) => g.searchState !== "archived" && g.targetCents > 0
  );
  if (activeGoals.length < 2) return 0;

  const totalRequiredMonthly = activeGoals.reduce((sum, g) => {
    const remaining = Math.max(0, g.targetCents - g.reservedCents);
    const months = Math.max(1, g.deadlineMonths);
    return sum + Math.ceil(remaining / months);
  }, 0);

  return Math.max(0, totalRequiredMonthly - capacity);
}

export function assessGoalFeasibility(
  input: FinancialPlanningInput,
  goal: FinancialGoalInput
): GoalFeasibility {
  const remainingCents = Math.max(0, goal.targetCents - goal.reservedCents);
  const months = Math.max(1, goal.deadlineMonths);
  const requiredMonthlySavingCents = Math.ceil(remainingCents / months);
  const savingsCapacity = computeSavingsCapacity(input);

  const gate = evaluateFinancialContextGate(input, true);
  const sufficientContext = gate.canRecommend;

  // Without sufficient financial context we never emit a personalized
  // feasibility conclusion (nor alternatives), even if a sparse Belo history
  // produced a nonzero "capacity".
  if (!sufficientContext) {
    return {
      goalId: goal.id,
      remainingCents,
      requiredMonthlySavingCents,
      savingsCapacity,
      sufficientContext: false,
      feasibleConservative: null,
      feasibleAverage: null,
      feasibleFavorable: null,
      estimatedCompletionMonthsConservative: null,
      competingGoalsConflictCents: 0,
      alternatives: [],
    };
  }

  const competingGoalsConflictCents = detectCompetingGoalsConflict(input);

  const feasibleConservative =
    savingsCapacity.conservative >= requiredMonthlySavingCents;
  const feasibleAverage = savingsCapacity.average >= requiredMonthlySavingCents;
  const feasibleFavorable =
    savingsCapacity.favorable >= requiredMonthlySavingCents;

  const estimatedCompletionMonthsConservative =
    savingsCapacity.conservative > 0 && remainingCents > 0
      ? Math.ceil(remainingCents / savingsCapacity.conservative)
      : remainingCents === 0
        ? 0
        : null;

  const alternatives: GoalFeasibilityAlternative[] = [];
  if (!feasibleConservative) {
    if (savingsCapacity.conservative > 0) {
      const recommendedMonths = Math.ceil(
        remainingCents / savingsCapacity.conservative
      );
      if (recommendedMonths > months) {
        alternatives.push({
          kind: "extend_deadline",
          label: `Extender el plazo de ${months} a ${recommendedMonths} meses con tu ritmo actual.`,
          recommendedMonths,
        });
      }
    }
    const affordableTarget = Math.max(
      0,
      goal.reservedCents + savingsCapacity.conservative * months
    );
    if (affordableTarget < goal.targetCents) {
      alternatives.push({
        kind: "reduce_target",
        label: `Bajar el objetivo a un techo alcanzable de aproximadamente US$ ${(affordableTarget / 100).toFixed(2)} en ${months} meses.`,
        recommendedTargetCents: affordableTarget,
      });
    }
    alternatives.push({
      kind: "variable_savings",
      label:
        "Ahorro variable atado a tus cobros (aportar más en meses buenos y menos en meses flojos).",
    });
    if (competingGoalsConflictCents > 0) {
      alternatives.push({
        kind: "reprioritize",
        label:
          "Reasignar prioridad entre tus metas activas: hoy compiten por la misma liquidez.",
      });
    }
    alternatives.push({
      kind: "postpone",
      label: "Posponer la compra hasta despejar deudas próximas o aumentar tu ingreso.",
    });
  }

  return {
    goalId: goal.id,
    remainingCents,
    requiredMonthlySavingCents,
    savingsCapacity,
    sufficientContext: true,
    feasibleConservative,
    feasibleAverage,
    feasibleFavorable,
    estimatedCompletionMonthsConservative,
    competingGoalsConflictCents,
    alternatives,
  };
}

function isNonDebtExpenseType(t: FinancialCashflowItemType): boolean {
  return isExpenseType(t) && t !== "debt_installment";
}

function dimensionStatus(
  input: FinancialPlanningInput,
  predicate: (t: FinancialCashflowItemType) => boolean
): FinancialDataStatus {
  const nowMs = input.nowMs;
  const items = input.cashflowItems.filter(
    (i) => predicate(i.itemType) && i.status === "active"
  );
  if (items.some((i) => i.confirmedNone)) return "confirmed_none";
  if (items.some((i) => !isItemStale(i, nowMs) && i.amountUsdCents > 0)) {
    return "known";
  }
  if (items.some((i) => isItemStale(i, nowMs))) return "stale";
  return "unknown";
}

export function evaluateFinancialContextGate(
  input: FinancialPlanningInput,
  gated: boolean
): FinancialContextGateResult {
  if (!gated) {
    return {
      gateRequired: false,
      sufficient: true,
      canRecommend: true,
      readiness: "READY",
      incomeStatus: "known",
      expensesStatus: "known",
      debtsStatus: "known",
      knownIncome: true,
      staleIncome: false,
      knownExpenses: true,
      missing: [],
      missingTopics: [],
      questions: [],
      questionTopics: [],
    };
  }

  const incomeStatus = dimensionStatus(input, isIncomeType);
  const rawExpensesStatus = dimensionStatus(input, isNonDebtExpenseType);
  const debtsStatus = dimensionStatus(input, (t) => t === "debt_installment");

  // A declared external expense in the profile counts as a "known" expense signal.
  const expensesStatus: FinancialDataStatus =
    rawExpensesStatus === "unknown" &&
    (input.profile?.externalMonthlyExpenseCents ?? 0) > 0
      ? "known"
      : rawExpensesStatus;

  const missing: string[] = [];
  const missingTopics: GateTopic[] = [];
  const questions: string[] = [];
  const questionTopics: GateTopic[] = [];

  if (incomeStatus === "unknown") {
    missing.push("tus ingresos mensuales");
    missingTopics.push("income");
    questions.push(
      "¿Cuánto estás cobrando por mes aproximadamente (o cada cuánto)?"
    );
    questionTopics.push("income");
  } else if (incomeStatus === "stale") {
    missing.push("tus ingresos actuales");
    missingTopics.push("income");
    questions.push("¿Seguís cobrando alrededor del mismo monto o cambió?");
    questionTopics.push("income");
  }

  if (expensesStatus === "unknown") {
    missing.push("tus gastos esenciales");
    missingTopics.push("expenses");
    if (questions.length < 1) {
      questions.push(
        "¿Qué gastos fijos tenés por mes (alquiler, comida, servicios)?"
      );
      questionTopics.push("expenses");
    }
  } else if (expensesStatus === "stale") {
    missing.push("tus gastos actuales");
    missingTopics.push("expenses");
  }

  if (debtsStatus === "unknown") {
    missing.push("si tenés deudas o cuotas");
    missingTopics.push("debts");
    if (questions.length < 1) {
      questions.push("¿Tenés deudas, cuotas o préstamos pendientes?");
      questionTopics.push("debts");
    }
  }

  const sufficient = missing.length === 0;
  const hasStale =
    incomeStatus === "stale" ||
    expensesStatus === "stale" ||
    debtsStatus === "stale";
  const readiness: FinancialProfileReadiness = sufficient
    ? "READY"
    : hasStale
      ? "STALE"
      : "INCOMPLETE";

  return {
    gateRequired: true,
    sufficient,
    canRecommend: readiness === "READY",
    readiness,
    incomeStatus,
    expensesStatus,
    debtsStatus,
    knownIncome: incomeStatus === "known",
    staleIncome: incomeStatus === "stale",
    knownExpenses: expensesStatus === "known",
    missing,
    missingTopics,
    questions: questions.slice(0, 1),
    questionTopics: questionTopics.slice(0, 1),
  };
}

export function formatCentstoUsd(cents: number): string {
  const sign = cents < 0 ? "-" : "";
  const abs = Math.abs(Math.round(cents));
  const whole = Math.floor(abs / 100);
  const rem = abs % 100;
  return `${sign}${whole}.${rem.toString().padStart(2, "0")}`;
}

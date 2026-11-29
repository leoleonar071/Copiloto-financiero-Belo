import type { TransactionItem } from "../../../src/demo/types";
import type { BeloTransactionAnalyticsSummary } from "../../../src/domain/contracts";
import { mapBeloTransactions } from "../belo/mappers";
import type { IBeloMcpPort } from "../belo/mcpAdapter";
import type { AccountRepository } from "../storage/repository";

/**
 * Deterministic intelligence over Belo movements (0 tokens, integer cents only).
 *
 * Accounting hygiene rules enforced here:
 *  - `internal_swap` (e.g. ARGt -> USDT) => internal FX conversion, net US$ 0.
 *  - `self_transfer` (own bank -> Belo) => own funding, NEVER salary/income.
 *  - `refund` => nets a prior expense, NOT new income.
 *  - possible duplicates, pending and failed movements are excluded from averages
 *    (pending outflows are still reserved by prudence in liquidity).
 */

const DAY_MS = 86_400_000;

function monthKey(iso?: string): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

function mean(values: number[]): number {
  if (values.length === 0) return 0;
  return Math.round(values.reduce((a, b) => a + b, 0) / values.length);
}

function percentile(values: number[], p: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = (p / 100) * (sorted.length - 1);
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sorted[lo];
  const w = idx - lo;
  return Math.round(sorted[lo] * (1 - w) + sorted[hi] * w);
}

function median(values: number[]): number {
  return percentile(values, 50);
}

function computeVariability(values: number[]): "low" | "moderate" | "high" | "unknown" {
  if (values.length < 2) return "unknown";
  const m = mean(values);
  if (m === 0) return "unknown";
  const avgDev = mean(values.map((v) => Math.abs(v - m)));
  const cv = avgDev / m;
  if (cv < 0.15) return "low";
  if (cv <= 0.35) return "moderate";
  return "high";
}

function detectRecurringAmount(values: number[], tolerance = 0.15): number | null {
  const clusters: number[][] = [];
  for (const v of values) {
    let placed = false;
    for (const c of clusters) {
      const cMed = median(c);
      if (Math.abs(v - cMed) <= Math.max(1, Math.round(cMed * tolerance))) {
        c.push(v);
        placed = true;
        break;
      }
    }
    if (!placed) clusters.push([v]);
  }
  const recurring = clusters.filter((c) => c.length >= 2);
  if (recurring.length === 0) return null;
  recurring.sort(
    (a, b) => b.reduce((x, y) => x + y, 0) - a.reduce((x, y) => x + y, 0)
  );
  return median(recurring[0]);
}

export function computeTransactionAnalytics(
  items: TransactionItem[],
  windowDays: number,
  nowMs = Date.now()
): BeloTransactionAnalyticsSummary {
  let excludedInternalSwapsCount = 0;
  let excludedSelfTransfersCount = 0;
  let excludedDuplicatesCount = 0;
  let excludedRefundsCount = 0;
  let pendingOutflowCents = 0;

  const external: TransactionItem[] = [];

  for (const tx of items) {
    if (tx.flag === "possible_duplicate") {
      excludedDuplicatesCount++;
      continue;
    }
    if (tx.direction === "internal_swap") {
      excludedInternalSwapsCount++;
      continue;
    }
    if (tx.direction === "self_transfer") {
      excludedSelfTransfersCount++;
      continue;
    }
    if (tx.direction === "refund") {
      excludedRefundsCount++;
      continue;
    }
    if (tx.status !== "posted" || tx.stateLabel === "Fallida") {
      if (tx.direction !== "inflow") pendingOutflowCents += tx.amountCents;
      continue;
    }
    external.push(tx);
  }

  const inflows = external.filter((t) => t.direction === "inflow");
  const outflows = external.filter((t) => t.direction !== "inflow");

  const inflowByMonth = new Map<string, number>();
  const outflowByMonth = new Map<string, number>();
  for (const t of inflows) {
    const k = monthKey(t.createdAtIso) ?? "unknown";
    inflowByMonth.set(k, (inflowByMonth.get(k) ?? 0) + t.amountCents);
  }
  for (const t of outflows) {
    const k = monthKey(t.createdAtIso) ?? "unknown";
    outflowByMonth.set(k, (outflowByMonth.get(k) ?? 0) + t.amountCents);
  }

  const inflowVals = Array.from(inflowByMonth.values());
  const outflowVals = Array.from(outflowByMonth.values());

  const averageMonthlyInflowCents = mean(inflowVals);
  const medianMonthlyInflowCents = median(inflowVals);
  const inflowVariability = computeVariability(inflowVals);

  const recurringInflowAmount = detectRecurringAmount(
    inflows.map((t) => t.amountCents)
  );
  const recurringInflowDetected = recurringInflowAmount !== null;
  const possibleSalaryCents = recurringInflowAmount;

  const conservativeMonthlyInflowCents = recurringInflowDetected
    ? possibleSalaryCents ?? 0
    : Math.min(medianMonthlyInflowCents, percentile(inflowVals, 25));

  const averageMonthlyOutflowCents = mean(outflowVals);

  // Outflow classification: recurring clusters vs variable vs extraordinary spikes.
  const recurringOutflowAmount = detectRecurringAmount(
    outflows.map((t) => t.amountCents)
  );
  let recurringOutflowCents = 0;
  let variableOutflowCents = 0;
  let extraordinaryOutflowCents = 0;
  const outMed = median(outflows.map((t) => t.amountCents));

  for (const t of outflows) {
    if (
      recurringOutflowAmount !== null &&
      Math.abs(t.amountCents - recurringOutflowAmount) <=
        Math.max(1, Math.round(recurringOutflowAmount * 0.15))
    ) {
      recurringOutflowCents += t.amountCents;
    } else if (outMed > 0 && t.amountCents > outMed * 2) {
      extraordinaryOutflowCents += t.amountCents;
    } else {
      variableOutflowCents += t.amountCents;
    }
  }

  const historicalMonthlySavingsCents =
    averageMonthlyInflowCents - averageMonthlyOutflowCents;

  const externalMovementCount = external.length;
  const historyCompleteness: BeloTransactionAnalyticsSummary["historyCompleteness"] =
    externalMovementCount < 4 || windowDays < 25
      ? "insufficient"
      : windowDays < 90
        ? "partial"
        : "sufficient";

  const inferredInsights: BeloTransactionAnalyticsSummary["inferredInsights"] = [];
  if (recurringInflowDetected && possibleSalaryCents) {
    inferredInsights.push({
      id: "insight-salary",
      kind: "possible_salary",
      label: "Posible ingreso recurrente (sueldo/salario) detectado",
      amountUsdCents: possibleSalaryCents,
      confidence: "high",
    });
  }
  if (recurringOutflowCents > 0) {
    inferredInsights.push({
      id: "insight-recurring-expense",
      kind: "recurring_expense",
      label: "Gasto recurrente detectado",
      amountUsdCents: recurringOutflowCents,
      confidence: "high",
    });
  }
  if (extraordinaryOutflowCents > 0) {
    inferredInsights.push({
      id: "insight-spending-spike",
      kind: "spending_spike",
      label: "Pico de gasto extraordinario detectado",
      amountUsdCents: extraordinaryOutflowCents,
      confidence: "medium",
    });
  }

  return {
    windowDays,
    txCount: items.length,
    externalMovementCount,
    historyCompleteness,
    averageMonthlyInflowCents,
    medianMonthlyInflowCents,
    conservativeMonthlyInflowCents,
    inflowVariability,
    recurringInflowDetected,
    possibleSalaryCents,
    averageMonthlyOutflowCents,
    recurringOutflowCents,
    variableOutflowCents,
    extraordinaryOutflowCents,
    historicalMonthlySavingsCents,
    excludedInternalSwapsCount,
    excludedSelfTransfersCount,
    excludedDuplicatesCount,
    excludedRefundsCount,
    pendingOutflowCents,
    inferredInsights,
    computedAtIso: new Date(nowMs).toISOString(),
  };
}

export class TransactionIntelligenceService {
  private readonly repo: AccountRepository;
  private readonly belo: IBeloMcpPort;

  constructor(repo: AccountRepository, belo: IBeloMcpPort) {
    this.repo = repo;
    this.belo = belo;
  }

  async getAnalytics(
    accountId: string,
    options: {
      windowDays?: number;
      maxPages?: number;
      pageSize?: number;
      force?: boolean;
    } = {}
  ): Promise<BeloTransactionAnalyticsSummary> {
    const nowMs = Date.now();
    if (!options.force) {
      const cached = this.repo.getCachedBeloTxAnalytics(accountId, nowMs);
      if (cached) return cached;
    }

    const windowDays = options.windowDays ?? 180;
    const pageSize = options.pageSize ?? 100;
    const maxPages = options.maxPages ?? 3;
    const fromIso = new Date(nowMs - windowDays * DAY_MS).toISOString();

    const all: TransactionItem[] = [];
    for (let page = 0; page < maxPages; page++) {
      const raw = await this.belo.listTransactions({
        limit: pageSize,
        page,
        from: fromIso,
      });
      const { transactions } = mapBeloTransactions(raw);
      all.push(...transactions);
      if (transactions.length < pageSize) break;
    }

    const summary = computeTransactionAnalytics(all, windowDays, nowMs);
    this.repo.setCachedBeloTxAnalytics(accountId, summary);
    return summary;
  }

  async invalidate(accountId: string): Promise<void> {
    this.repo.invalidateBeloTxAnalytics(accountId);
  }
}

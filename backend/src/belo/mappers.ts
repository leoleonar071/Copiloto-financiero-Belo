import type {
  AnomalyCase,
  CurrencyBalance,
  TransactionItem,
  VaultSummary,
} from "../../../src/demo/types";
import type { BeloContactSummary } from "../../../src/domain/contracts";
import { isUnsupportedBeloRail } from "../../../src/domain/guardrails";
import {
  convertCurrencyDecimalToUsdCents,
  DEFAULT_REFERENCE_UNITS_PER_USD,
  formatBeloNativeAmount,
  parseDecimalToScaled,
  parsePercentageRate,
} from "../../../src/domain/decimalMoney";
import {
  BeloBalanceItemSchema,
  BeloContactSchema,
  BeloTransactionSchema,
  BeloVaultItemSchema,
  RawBeloConfirmOutcome,
} from "./schemas";

function extractArray<T>(raw: unknown, keys: string[]): T[] {
  if (Array.isArray(raw)) return raw as T[];
  if (raw && typeof raw === "object") {
    const rec = raw as Record<string, unknown>;
    for (const k of keys) {
      if (Array.isArray(rec[k])) {
        return rec[k] as T[];
      }
    }
  }
  return [];
}

export function mapBeloBalances(
  raw: unknown,
  unitsPerUsd: Record<string, string> = DEFAULT_REFERENCE_UNITS_PER_USD
): {
  currencyBalances: CurrencyBalance[];
  rawCurrencyBalances: Record<string, string>;
  operatingBalanceCents: number;
} {
  const list = extractArray<unknown>(raw, ["balances", "data", "items", "result"]);
  const currencyBalances: CurrencyBalance[] = [];
  const rawCurrencyBalances: Record<string, string> = {};
  let operatingBalanceCents = 0;

  for (const item of list) {
    const parsed = BeloBalanceItemSchema.safeParse(item);
    if (!parsed.success) continue;
    const val = parsed.data;
    const currency = val.currency ?? val.currencyCode ?? val.asset;
    const amountStr = val.available ?? val.balance ?? val.amount ?? "0";
    if (!currency) continue;

    rawCurrencyBalances[currency] = amountStr;
    const usdEquivalentCents = convertCurrencyDecimalToUsdCents(
      amountStr,
      currency,
      unitsPerUsd
    );
    operatingBalanceCents += usdEquivalentCents;

    const yieldRatePercent = parsePercentageRate(
      val.yield?.totalYield ?? val.yield?.rate ?? null
    );
    const yieldTodayCents = convertCurrencyDecimalToUsdCents(
      val.earned?.today ?? "0",
      currency,
      unitsPerUsd
    );
    const yieldMonthCents = convertCurrencyDecimalToUsdCents(
      val.earned?.month ?? "0",
      currency,
      unitsPerUsd
    );
    const yieldTotalCents = convertCurrencyDecimalToUsdCents(
      val.earned?.total ?? "0",
      currency,
      unitsPerUsd
    );

    currencyBalances.push({
      currency,
      displayAmountLabel: formatBeloNativeAmount(amountStr, currency),
      usdEquivalentCents,
      yieldRatePercent,
      yieldTodayCents,
      yieldMonthCents,
      yieldTotalCents,
    });
  }

  const priorityOrder: Record<string, number> = {
    USDT: 1,
    USDC: 2,
    ARGt: 3,
    BRAt: 4,
    BRL: 5,
  };
  currencyBalances.sort((a, b) => {
    const aHasFunds =
      parseDecimalToScaled(rawCurrencyBalances[a.currency] ?? "0") > 0n ? 1 : 0;
    const bHasFunds =
      parseDecimalToScaled(rawCurrencyBalances[b.currency] ?? "0") > 0n ? 1 : 0;
    if (aHasFunds !== bHasFunds) return bHasFunds - aHasFunds;
    if (a.usdEquivalentCents !== b.usdEquivalentCents) {
      return b.usdEquivalentCents - a.usdEquivalentCents;
    }
    const aPrio = priorityOrder[a.currency] ?? 99;
    const bPrio = priorityOrder[b.currency] ?? 99;
    return aPrio - bPrio;
  });

  return {
    currencyBalances,
    rawCurrencyBalances,
    operatingBalanceCents,
  };
}

export function mapBeloVaults(
  raw: unknown,
  unitsPerUsd: Record<string, string> = DEFAULT_REFERENCE_UNITS_PER_USD
): VaultSummary[] {
  const list = extractArray<unknown>(raw, ["vaults", "data", "items", "result"]);
  const out: VaultSummary[] = [];

  for (const item of list) {
    const parsed = BeloVaultItemSchema.safeParse(item);
    if (!parsed.success) continue;
    const v = parsed.data;
    const currency = v.currencyCode ?? v.currency ?? "USDT";
    const name = v.details?.name ?? v.name ?? `Alcancía ${v.id}`;
    const balanceCents = convertCurrencyDecimalToUsdCents(
      v.balance,
      currency,
      unitsPerUsd
    );
    const goalStr = v.details?.goal ?? v.details?.target ?? v.balance;
    const targetCents = Math.max(
      balanceCents,
      convertCurrencyDecimalToUsdCents(goalStr ?? "0", currency, unitsPerUsd)
    );
    const yieldRatePercent =
      v.isYieldActive === false ? 0 : parsePercentageRate(v.rate ?? null);

    out.push({
      id: v.id,
      name,
      currency,
      balanceCents,
      targetCents,
      yieldRatePercent,
      readOnly: true,
    });
  }

  return out;
}

function formatShortDateLabel(iso?: string): string {
  if (!iso) return "Reciente";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "Reciente";
  return d.toLocaleDateString("es-AR", { day: "2-digit", month: "short" });
}

export function mapBeloTransactions(
  raw: unknown,
  unitsPerUsd: Record<string, string> = DEFAULT_REFERENCE_UNITS_PER_USD
): { transactions: TransactionItem[]; anomaly: AnomalyCase | null } {
  const list = extractArray<unknown>(raw, ["transactions", "data", "items", "result"]);
  const transactions: TransactionItem[] = [];

  for (const item of list) {
    const parsed = BeloTransactionSchema.safeParse(item);
    if (!parsed.success) continue;
    const tx = parsed.data;

    const primaryDebit = tx.receipt?.debits?.[0];
    const currency = tx.currency ?? primaryDebit?.currency ?? "USDT";
    const amountDecimal =
      tx.amount ?? primaryDebit?.amount ?? tx.receipt?.netAmount ?? "0";
    const amountCents = Math.abs(
      convertCurrencyDecimalToUsdCents(amountDecimal, currency, unitsPerUsd)
    );

    const counterpartyName =
      tx.receipt?.counterparty?.name ??
      tx.receipt?.counterparty?.belotag ??
      (tx.type === "swap"
        ? "Conversión en Belo"
        : tx.type === "pix_payout"
          ? "Retiro Pix"
          : tx.type === "deposit"
            ? "Depósito recibido"
            : "Transferencia Belo");

    const rawStatus = (tx.status ?? "success").toLowerCase();
    const status: TransactionItem["status"] =
      rawStatus === "pending" || rawStatus === "awaiting_approval"
        ? "pending"
        : "posted";

    const subtitleParts = [
      formatBeloNativeAmount(amountDecimal, currency),
      tx.receipt?.network ?? tx.type ?? "Belo",
    ];

    const receiptRef =
      tx.receipt?.transactionHash ??
      tx.receipt?.hash ??
      tx.receipt?.bankReference ??
      tx.id;

    const rawTypeLower = (tx.type ?? "").toLowerCase();
    const combinedDesc = `${counterpartyName} ${tx.type ?? ""} ${JSON.stringify(tx.metadata ?? {})}`.toLowerCase();
    let direction: TransactionItem["direction"] = "outflow";
    if (
      rawTypeLower === "swap" ||
      rawTypeLower === "exchange" ||
      rawTypeLower === "conversion" ||
      /\b(swap|conversi[oó]n|cambio de moneda)\b/i.test(combinedDesc)
    ) {
      direction = "internal_swap";
    } else if (
      rawTypeLower === "refund" ||
      /\b(reembolso|devoluci[oó]n|reintegro|reverso|cashback)\b/i.test(combinedDesc)
    ) {
      direction = "refund";
    } else if (
      tx.metadata?.selfTransfer === true ||
      tx.metadata?.ownAccount === true ||
      /\b(cuenta propia|transferencia propia|fondeo propio|mi cuenta|misma titularidad)\b/i.test(
        combinedDesc
      )
    ) {
      direction = "self_transfer";
    } else if (
      rawTypeLower === "deposit" ||
      rawTypeLower === "receive" ||
      rawTypeLower === "credit" ||
      rawTypeLower === "inflow" ||
      rawTypeLower === "payroll" ||
      /\b(dep[oó]sito recibido|ingreso|acreditaci[oó]n|cobro|sueldo|salario|honorarios)\b/i.test(
        combinedDesc
      )
    ) {
      direction = "inflow";
    }

    transactions.push({
      id: tx.id,
      title: counterpartyName,
      subtitle: subtitleParts.join(" · "),
      amountCents,
      dateLabel: formatShortDateLabel(tx.createdAt),
      cardLast4: "BELO",
      status,
      stateLabel:
        rawStatus === "awaiting_approval"
          ? "Esperando 2FA"
          : rawStatus === "failed"
            ? "Fallida"
            : undefined,
      alreadyAccountedInBalance: status === "posted",
      currency,
      receiptNote: `Ref: ${receiptRef}`,
      rawType: tx.type,
      createdAtIso: tx.createdAt,
      direction,
      counterpartyBelotag: tx.receipt?.counterparty?.belotag ?? undefined,
      counterpartyBank: tx.receipt?.counterparty?.bank ?? undefined,
      amountDecimal,
    });
  }

  let anomaly: AnomalyCase | null = null;
  for (let i = 0; i < transactions.length; i++) {
    for (let j = i + 1; j < transactions.length; j++) {
      const a = transactions[i];
      const b = transactions[j];
      if (
        a.amountCents > 0 &&
        a.amountCents === b.amountCents &&
        a.title === b.title &&
        a.dateLabel === b.dateLabel
      ) {
        const aWasPending = a.status === "pending";
        a.flag = "possible_duplicate";
        a.status = "reviewed";
        a.stateLabel = "Verificar";
        anomaly = {
          id: `anom-${a.id}`,
          title: "Posible movimiento duplicado",
          merchant: a.title,
          amountCents: a.amountCents,
          reason: "Mismo destinatario e importe detectados en la misma fecha.",
          resolution: "pending",
          movements: [
            {
              id: a.id,
              label: `${a.title} · ${a.subtitle}`,
              dateLabel: a.dateLabel,
              status: aWasPending ? "pending" : "posted",
            },
            {
              id: b.id,
              label: `${b.title} · ${b.subtitle}`,
              dateLabel: b.dateLabel,
              status: b.status === "pending" ? "pending" : "posted",
            },
          ],
        };
        break;
      }
    }
    if (anomaly) break;
  }

  return { transactions, anomaly };
}

export function mapBeloContacts(raw: unknown): BeloContactSummary[] {
  const list = extractArray<unknown>(raw, ["contacts", "data", "items", "result"]);
  const out: BeloContactSummary[] = [];

  for (const item of list) {
    const parsed = BeloContactSchema.safeParse(item);
    if (!parsed.success) continue;
    const c = parsed.data;
    out.push({
      id: c.id,
      name: c.name ?? c.nickname ?? "Contacto Belo",
      nickname: c.nickname ?? undefined,
      addresses: c.addresses.map((a) => ({
        address: a.address,
        addressType: a.addressType,
        supported: !isUnsupportedBeloRail(a.addressType),
      })),
    });
  }

  return out;
}

export function sanitizeBeloApprovalUrl(
  outcome: RawBeloConfirmOutcome
): string | undefined {
  const candidate = outcome.approvalUrl ?? outcome.url ?? outcome.link;
  if (!candidate || typeof candidate !== "string") return undefined;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== "https:") return undefined;
    const host = parsed.hostname.toLowerCase();
    if (host === "belo.app" || host.endsWith(".belo.app")) {
      return parsed.toString();
    }
    return undefined;
  } catch {
    return undefined;
  }
}

import type { AgentGuardrails, Commitment, TransactionItem } from "../demo/types";
import {
  BeloDebitEntry,
  UNSUPPORTED_BELO_RAILS,
  VOLATILE_CRYPTO_ASSETS,
} from "./contracts";
import { compareDecimalStrings } from "./decimalMoney";

export interface AuthoritativeLiquidityInput {
  operatingBalanceCents: number;
  commitments: Commitment[];
  reserveCents: number;
  activeReservationsCents?: number;
}

export interface AuthoritativeLiquiditySummary {
  operatingBalanceCents: number;
  essentialCommitmentsCents: number;
  flexibleCommitmentsCents: number;
  reserveCents: number;
  activeReservationsCents: number;
  committedAndProtectedCents: number;
  grossFreeCents: number;
  spendableCents: number;
  deficitCents: number;
}

export function computeAuthoritativeLiquidity(
  input: AuthoritativeLiquidityInput
): AuthoritativeLiquiditySummary {
  const essentialCommitmentsCents = input.commitments
    .filter((c) => c.kind === "essential" && c.status === "upcoming")
    .reduce((sum, c) => sum + c.amountCents, 0);

  const flexibleCommitmentsCents = input.commitments
    .filter((c) => c.kind === "flexible" && c.status === "upcoming")
    .reduce((sum, c) => sum + c.amountCents, 0);

  const activeReservationsCents = Math.max(0, input.activeReservationsCents ?? 0);
  const committedAndProtectedCents =
    essentialCommitmentsCents +
    flexibleCommitmentsCents +
    input.reserveCents +
    activeReservationsCents;

  const grossFreeCents = input.operatingBalanceCents - committedAndProtectedCents;
  const spendableCents = Math.max(0, grossFreeCents);
  const deficitCents = Math.max(0, -grossFreeCents);

  return {
    operatingBalanceCents: input.operatingBalanceCents,
    essentialCommitmentsCents,
    flexibleCommitmentsCents,
    reserveCents: input.reserveCents,
    activeReservationsCents,
    committedAndProtectedCents,
    grossFreeCents,
    spendableCents,
    deficitCents,
  };
}

export interface ServerGuardrailEvaluationInput {
  amountUsdCents: number;
  liquidity: AuthoritativeLiquiditySummary;
  guardrails: AgentGuardrails;
  serverMaxOperationCents?: number;
  sourceCurrency?: string;
  targetCurrency?: string;
  rail?: string;
  purpose?: "goal_protection" | "general";
  debits?: BeloDebitEntry[];
  rawCurrencyBalances?: Record<string, string>;
}

export interface ServerGuardrailEvaluationResult {
  allowed: boolean;
  reason?: string;
  code?:
    | "UNSUPPORTED_RAIL"
    | "VOLATILE_ASSET_FOR_GOAL"
    | "PROTECTED_CURRENCY"
    | "INSUFFICIENT_CURRENCY_BALANCE"
    | "EXCEEDS_FREE_LIQUIDITY"
    | "EXCEEDS_USER_OPERATION_LIMIT"
    | "EXCEEDS_SERVER_SAFETY_CAP"
    | "INVALID_AMOUNT";
  maxSafeCents: number;
}

export function isUnsupportedBeloRail(rail?: string): boolean {
  if (!rail) return false;
  const upper = rail.trim().toUpperCase();
  return (UNSUPPORTED_BELO_RAILS as readonly string[]).includes(upper);
}

export function isVolatileCryptoAsset(currency?: string): boolean {
  if (!currency) return false;
  const upper = currency.trim().toUpperCase();
  return (VOLATILE_CRYPTO_ASSETS as readonly string[]).includes(upper);
}

export function evaluateAuthoritativeGuardrails(
  input: ServerGuardrailEvaluationInput
): ServerGuardrailEvaluationResult {
  const effectiveMaxCap =
    input.serverMaxOperationCents !== undefined && input.serverMaxOperationCents > 0
      ? Math.min(input.guardrails.maxPerOperationCents, input.serverMaxOperationCents)
      : input.guardrails.maxPerOperationCents;

  const maxSafeCents = Math.max(
    0,
    Math.min(input.liquidity.spendableCents, effectiveMaxCap)
  );

  if (!Number.isFinite(input.amountUsdCents) || input.amountUsdCents <= 0) {
    return {
      allowed: false,
      code: "INVALID_AMOUNT",
      maxSafeCents,
      reason: "El monto solicitado debe ser mayor a cero.",
    };
  }

  if (input.rail && isUnsupportedBeloRail(input.rail)) {
    const upper = input.rail.trim().toUpperCase();
    return {
      allowed: false,
      code: "UNSUPPORTED_RAIL",
      maxSafeCents,
      reason: `El riel ${upper} no está soportado por Belo. Usa Belotag, CVU/CBU en pesos (ARGt), retiro Pix en reales o una red cripto habilitada.`,
    };
  }

  if (
    (input.purpose === "goal_protection" || !input.purpose) &&
    input.targetCurrency &&
    isVolatileCryptoAsset(input.targetCurrency)
  ) {
    return {
      allowed: false,
      code: "VOLATILE_ASSET_FOR_GOAL",
      maxSafeCents,
      reason: `Para proteger ahorros y metas de corto plazo no exponemos tu liquidez a activos volátiles (${input.targetCurrency.toUpperCase()}). Te recomiendo dólares digitales estables (USDT o USDC).`,
    };
  }

  const currenciesDebited = new Set<string>();
  if (input.sourceCurrency) {
    currenciesDebited.add(input.sourceCurrency);
  }
  if (input.debits) {
    for (const d of input.debits) {
      currenciesDebited.add(d.currency);
    }
  }

  for (const curr of currenciesDebited) {
    if (input.guardrails.protectedCurrencies.includes(curr)) {
      return {
        allowed: false,
        code: "PROTECTED_CURRENCY",
        maxSafeCents,
        reason: `${curr} está protegida en tus reglas para conservar rendimiento. Prioriza operar desde tu saldo en ARGt.`,
      };
    }
  }

  if (input.debits && input.rawCurrencyBalances) {
    for (const debit of input.debits) {
      const availableInCurrency = input.rawCurrencyBalances[debit.currency] ?? "0";
      if (compareDecimalStrings(debit.amount, availableInCurrency) > 0) {
        return {
          allowed: false,
          code: "INSUFFICIENT_CURRENCY_BALANCE",
          maxSafeCents,
          reason: `No tienes suficiente saldo disponible en ${debit.currency} para cubrir ${debit.amount} ${debit.currency}.`,
        };
      }
    }
  }

  if (input.amountUsdCents > input.liquidity.spendableCents) {
    const freeUsd = (input.liquidity.spendableCents / 100).toFixed(2).replace(".", ",");
    return {
      allowed: false,
      code: "EXCEEDS_FREE_LIQUIDITY",
      maxSafeCents,
      reason: `Excede tu saldo libre ejecutable (US$\u00A0${freeUsd}) respetando tus compromisos y tu reserva protegida.`,
    };
  }

  if (
    input.serverMaxOperationCents !== undefined &&
    input.serverMaxOperationCents > 0 &&
    input.amountUsdCents > input.serverMaxOperationCents
  ) {
    const capUsd = (input.serverMaxOperationCents / 100)
      .toFixed(2)
      .replace(".", ",");
    return {
      allowed: false,
      code: "EXCEEDS_SERVER_SAFETY_CAP",
      maxSafeCents,
      reason: `Supera el tope máximo de seguridad activo para pruebas en vivo (US$\u00A0${capUsd}).`,
    };
  }

  if (input.amountUsdCents > input.guardrails.maxPerOperationCents) {
    const limitUsd = (input.guardrails.maxPerOperationCents / 100)
      .toFixed(2)
      .replace(".", ",");
    return {
      allowed: false,
      code: "EXCEEDS_USER_OPERATION_LIMIT",
      maxSafeCents,
      reason: `Supera tu tope máximo por operación configurado en tus reglas (US$\u00A0${limitUsd}).`,
    };
  }

  return { allowed: true, maxSafeCents };
}

export function isQuoteExpired(
  expiresAtIso?: string | null,
  nowMs = Date.now(),
  safetyBufferMs = 3_000
): boolean {
  if (!expiresAtIso) return false;
  const parsed = Date.parse(expiresAtIso);
  if (Number.isNaN(parsed)) return true;
  return nowMs + safetyBufferMs >= parsed;
}

export function detectPossibleDuplicateTransactions(
  items: TransactionItem[]
): { duplicateIds: Set<string>; summaryLabel?: string } {
  const duplicateIds = new Set<string>();
  let summaryLabel: string | undefined;

  for (let i = 0; i < items.length; i++) {
    for (let j = i + 1; j < items.length; j++) {
      const a = items[i];
      const b = items[j];
      if (
        a.amountCents > 0 &&
        a.amountCents === b.amountCents &&
        a.title.trim().toLowerCase() === b.title.trim().toLowerCase() &&
        a.dateLabel === b.dateLabel
      ) {
        duplicateIds.add(a.id);
        duplicateIds.add(b.id);
        if (!summaryLabel) {
          summaryLabel = `Dos movimientos idénticos en "${a.title}" en la misma fecha (${a.dateLabel}).`;
        }
      }
    }
  }

  return { duplicateIds, summaryLabel };
}

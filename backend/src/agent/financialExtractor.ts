import type {
  FinancialCadence,
  FinancialCashflowItemType,
} from "../../../src/domain/contracts";
import { parseLooseAmountToCents } from "../../../src/domain/moneySpeech";

/**
 * Deterministic financial-declaration extractor (0 tokens, 0 I/O).
 *
 * Parses natural-language statements like "gano 780 dólares por mes",
 * "gasto 300 en alquiler", "debo 500" or "no tengo deudas" so the orchestrator
 * can persist them to SQLite regardless of whether the LLM later calls the
 * persistence tools. This is the "deterministic fallback" that prevents the
 * agent from only *remembering* declared data inside its own context window.
 */

export interface FinancialDeclaration {
  kind: "income" | "expense" | "debt" | "confirmed_none";
  itemType: FinancialCashflowItemType;
  label: string;
  amountUsdCents: number;
  cadence: FinancialCadence;
}

function inferCadence(message: string): FinancialCadence {
  if (/semana|semanal/i.test(message)) return "weekly";
  if (/quincena|quincenal|15\s*d[ií]as|dos\s*semanas/i.test(message)) {
    return "biweekly";
  }
  return "monthly";
}

function tryIncome(message: string): FinancialDeclaration | null {
  const m = message.match(
    /\b(?:gano|ganas|gana|estoy\s+cobrando|cobro|cobrando|recibo|recibiendo|me\s+entran|sueldo\s+de|ingreso\s+de|ingresos?\s+(?:son|es)\s+de|ingresos?\s+mensuales?\s+de|mi\s+sueldo\s+es(?:\s+de)?|mi\s+ingreso\s+(?:es|son)\s+(?:de\s+)?)\b\s*[\$]?\s*(\d[\d.,]*)/i
  );
  if (!m) return null;
  const cents = parseLooseAmountToCents(m[1]);
  if (cents === null || cents <= 0) return null;
  return {
    kind: "income",
    itemType: "income_fixed",
    label: "Ingreso mensual",
    amountUsdCents: cents,
    cadence: inferCadence(message),
  };
}

function tryExpense(message: string): FinancialDeclaration | null {
  const m =
    message.match(
      /\b(?:gasto|gastos|egresos?)\b[\s\S]{0,25}?\b(?:son|es|de)\b\s*[\$]?\s*(\d[\d.,]*)/i
    ) ||
    message.match(
      /\b(?:gasto|gastos|pago|pagar|destino)\b\s+(?:de|en)?\s*[\$]?\s*(\d[\d.,]*)/i
    );
  if (!m) return null;
  const cents = parseLooseAmountToCents(m[1]);
  if (cents === null || cents <= 0) return null;
  const labelMatch = message.match(/\b(?:en|de)\s+([a-záéíóúñ]{2,25})\b/i);
  return {
    kind: "expense",
    itemType: "expense_essential",
    label: labelMatch ? labelMatch[1].trim() : "Gastos esenciales",
    amountUsdCents: cents,
    cadence: inferCadence(message),
  };
}

function tryDebt(message: string): FinancialDeclaration | null {
  const m = message.match(
    /\b(?:deuda|debo|cuota|pr[eé]stamo|prestamo|cr[eé]dito)\b\s+(?:de\s+)?[\$]?\s*(\d[\d.,]*)/i
  );
  if (!m) return null;
  const cents = parseLooseAmountToCents(m[1]);
  if (cents === null || cents <= 0) return null;
  return {
    kind: "debt",
    itemType: "debt_installment",
    label: "Deuda",
    amountUsdCents: cents,
    cadence: "monthly",
  };
}

function tryConfirmedNone(message: string): FinancialDeclaration | null {
  if (
    /no\s+(?:tengo|tiene|ten[eé]s|tienes)\s+(?:deudas|cuotas|pr[eé]stamos|prestamos|cr[eé]ditos)/i.test(
      message
    )
  ) {
    return {
      kind: "confirmed_none",
      itemType: "debt_installment",
      label: "Deudas",
      amountUsdCents: 0,
      cadence: "monthly",
    };
  }
  if (/no\s+(?:tengo|tiene)\s+(?:gastos|egresos)/i.test(message)) {
    return {
      kind: "confirmed_none",
      itemType: "expense_essential",
      label: "Gastos",
      amountUsdCents: 0,
      cadence: "monthly",
    };
  }
  if (/no\s+(?:tengo|tiene)\s+(?:ingresos|trabajo|sueldo|salario|empleo)/i.test(message)) {
    return {
      kind: "confirmed_none",
      itemType: "income_fixed",
      label: "Ingresos",
      amountUsdCents: 0,
      cadence: "monthly",
    };
  }
  return null;
}

export function extractFinancialDeclarations(
  message: string
): FinancialDeclaration[] {
  const confirmed = tryConfirmedNone(message);
  if (confirmed) return [confirmed];

  const out: FinancialDeclaration[] = [];
  const income = tryIncome(message);
  if (income) out.push(income);
  const expense = tryExpense(message);
  if (expense) out.push(expense);
  const debt = tryDebt(message);
  if (debt) out.push(debt);
  return out;
}

/**
 * Deterministic preferred-name extraction so "me llamo Lele" / "llámame Lele"
 * is persisted even if the LLM does not call `save_user_preferred_name`.
 */
export function extractPreferredName(message: string): string | null {
  const m = message.match(
    /\b(?:me\s+llamo|ll[aá]mame|mi\s+nombre\s+es)\s+([a-záéíóúñ]{2,30})/i
  );
  if (!m) return null;
  const name = m[1].trim();
  return name || null;
}

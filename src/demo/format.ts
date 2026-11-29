/**
 * CardOps 3.0 — Financial & Percentage Formatters
 * Rules (DS V6 §3.1):
 * - Non-breaking space (\u00A0) between currency code and amount: US$\u00A0799
 * - Omit ,00 for whole integer amounts: US$\u00A035
 * - Two decimals with comma for fractional amounts: US$\u00A015,50
 * - Dot as thousands separator: US$\u00A01.220
 * - Progress label rounded to integer: 720/850 -> 85%
 * - Progress bar ratio uses exact proportion clamped to [0, 1]
 */

const NBSP = "\u00A0";
const MINUS = "\u2212";

function formatThousands(intPart: number): string {
  const str = Math.abs(intPart).toString();
  return str.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

export interface FormatMoneyOptions {
  /** Uses typographic minus before currency code when negative or explicitly signed */
  signedNegative?: boolean;
  /** Optional suffix such as "/mes" */
  suffix?: string;
}

export function formatMoney(
  cents: number,
  options: FormatMoneyOptions = {}
): string {
  const safeCents = Math.round(cents);
  const isNegative = safeCents < 0 || Boolean(options.signedNegative);
  const absCents = Math.abs(safeCents);
  const whole = Math.floor(absCents / 100);
  const remainder = absCents % 100;

  const formattedWhole = formatThousands(whole);
  const numberPart =
    remainder === 0
      ? formattedWhole
      : `${formattedWhole},${remainder.toString().padStart(2, "0")}`;

  const prefix = isNegative ? `${MINUS}US$${NBSP}` : `US$${NBSP}`;
  const suffix = options.suffix ? options.suffix : "";
  return `${prefix}${numberPart}${suffix}`;
}

export function computeGoalExactRatio(
  reservedCents: number,
  targetCents: number
): number {
  if (targetCents <= 0) return 0;
  const raw = reservedCents / targetCents;
  return Math.max(0, Math.min(1, raw));
}

export function formatGoalPercent(
  reservedCents: number,
  targetCents: number
): string {
  if (targetCents <= 0) return "0%";
  const pct = Math.round((reservedCents / targetCents) * 100);
  return `${pct}%`;
}

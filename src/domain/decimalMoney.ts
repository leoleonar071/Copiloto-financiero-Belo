/**
 * Deterministic Fixed-Point Decimal Arithmetic (BigInt, 18 decimal places).
 * Belo MCP returns all monetary amounts as decimal strings ("1500.00").
 * Never parse authoritative monetary amounts as IEEE-754 floats.
 */

const DECIMALS = 18;
const SCALE = BigInt("1000000000000000000"); // 10^18
const CENTS_DIVISOR = BigInt("10000000000000000"); // 10^16 (since 10^18 / 10^2 = 10^16)
const HALF_CENTS_DIVISOR = BigInt("5000000000000000"); // 0.5 * 10^16

const DECIMAL_REGEX = /^(-?)(\d+)(?:\.(\d+))?$/;

export function isValidDecimalString(value: unknown): value is string {
  return typeof value === "string" && DECIMAL_REGEX.test(value.trim());
}

export function parseDecimalToScaled(value: string): bigint {
  const trimmed = value.trim();
  const match = DECIMAL_REGEX.exec(trimmed);
  if (!match) {
    throw new Error(`Invalid decimal monetary string: "${value}"`);
  }
  const [, sign, wholePart, fracPart = ""] = match;
  const paddedFrac = fracPart.slice(0, DECIMALS).padEnd(DECIMALS, "0");
  const roundDigit = fracPart.length > DECIMALS ? Number(fracPart[DECIMALS]) : 0;
  let combined = BigInt(wholePart) * SCALE + BigInt(paddedFrac || "0");
  if (roundDigit >= 5) {
    combined += BigInt(1);
  }
  return sign === "-" ? -combined : combined;
}

export function formatScaledToDecimal(
  scaled: bigint,
  decimals = 2,
  trimTrailingZeros = false
): string {
  if (decimals < 0 || decimals > DECIMALS) {
    throw new Error(`Invalid decimals precision: ${decimals}`);
  }
  const isNeg = scaled < BigInt(0);
  const abs = isNeg ? -scaled : scaled;

  const factorDecimals = DECIMALS - decimals;
  const factor = BigInt(10) ** BigInt(factorDecimals);
  const halfFactor = factor / BigInt(2);
  const rounded = factorDecimals > 0 ? (abs + halfFactor) / factor : abs;

  const outScale = BigInt(10) ** BigInt(decimals);
  const whole = rounded / outScale;
  const frac = rounded % outScale;

  const signPrefix = isNeg && (whole > BigInt(0) || frac > BigInt(0)) ? "-" : "";
  if (decimals === 0) {
    return `${signPrefix}${whole.toString()}`;
  }

  let fracStr = frac.toString().padStart(decimals, "0");
  if (trimTrailingZeros) {
    fracStr = fracStr.replace(/0+$/, "");
    if (fracStr.length === 0) {
      return `${signPrefix}${whole.toString()}`;
    }
  }
  return `${signPrefix}${whole.toString()}.${fracStr}`;
}

export function addDecimalStrings(a: string, b: string, decimals = 8): string {
  const res = parseDecimalToScaled(a) + parseDecimalToScaled(b);
  return formatScaledToDecimal(res, decimals, true);
}

export function subDecimalStrings(a: string, b: string, decimals = 8): string {
  const res = parseDecimalToScaled(a) - parseDecimalToScaled(b);
  return formatScaledToDecimal(res, decimals, true);
}

export function mulDecimalStrings(a: string, b: string, decimals = 8): string {
  const sa = parseDecimalToScaled(a);
  const sb = parseDecimalToScaled(b);
  const product = (sa * sb) / SCALE;
  return formatScaledToDecimal(product, decimals, true);
}

export function divDecimalStrings(a: string, b: string, decimals = 8): string {
  const sa = parseDecimalToScaled(a);
  const sb = parseDecimalToScaled(b);
  if (sb === BigInt(0)) {
    throw new Error("Division by zero in monetary calculation");
  }
  const quotient = (sa * SCALE) / sb;
  return formatScaledToDecimal(quotient, decimals, true);
}

export function compareDecimalStrings(a: string, b: string): -1 | 0 | 1 {
  const sa = parseDecimalToScaled(a);
  const sb = parseDecimalToScaled(b);
  if (sa < sb) return -1;
  if (sa > sb) return 1;
  return 0;
}

export function decimalToCents(value: string): number {
  const scaled = parseDecimalToScaled(value);
  const isNeg = scaled < BigInt(0);
  const abs = isNeg ? -scaled : scaled;
  const centsBig = (abs + HALF_CENTS_DIVISOR) / CENTS_DIVISOR;
  const cents = Number(centsBig);
  return isNeg ? -cents : cents;
}

export function centsToDecimalString(cents: number): string {
  if (!Number.isFinite(cents)) {
    throw new Error(`Invalid cents value: ${cents}`);
  }
  const rounded = Math.round(cents);
  const isNeg = rounded < 0;
  const abs = Math.abs(rounded);
  const whole = Math.floor(abs / 100);
  const rem = abs % 100;
  const sign = isNeg && abs > 0 ? "-" : "";
  return `${sign}${whole}.${rem.toString().padStart(2, "0")}`;
}

export interface UsdRateMap {
  /** Units of currency per 1 USD (e.g. ARGt: "1200", BRL: "5.80", USDT: "1", USDC: "1") */
  unitsPerUsd: Record<string, string>;
}

export const DEFAULT_REFERENCE_UNITS_PER_USD: Record<string, string> = {
  USD: "1",
  USDT: "1",
  USDC: "1",
  ARGt: "1200",
  ARS: "1200",
  BRL: "5.80",
  BRAt: "5.80",
  MEXt: "20.20",
  CHLt: "980",
  COLt: "4150",
  BOLt: "6.96",
  PERt: "3.75",
  BTC: "0.0000105",
  ETH: "0.00032",
  SOL: "0.0055",
};

export function convertCurrencyDecimalToUsdCents(
  amountDecimal: string,
  currency: string,
  unitsPerUsdMap: Record<string, string> = DEFAULT_REFERENCE_UNITS_PER_USD
): number {
  const normalized = currency.trim();
  const unitsPerUsd =
    unitsPerUsdMap[normalized] ??
    unitsPerUsdMap[normalized.toUpperCase()] ??
    (normalized.toUpperCase() === "ARGT" ? unitsPerUsdMap.ARGt : undefined);

  if (!unitsPerUsd) {
    return 0;
  }
  const usdDecimal = divDecimalStrings(amountDecimal, unitsPerUsd, 6);
  return decimalToCents(usdDecimal);
}

export function parsePercentageRate(rateInput?: string | number | null): number {
  if (rateInput === null || rateInput === undefined) return 0;
  if (typeof rateInput === "number") {
    return Number.isFinite(rateInput) ? rateInput : 0;
  }
  const clean = rateInput.replace("%", "").replace(",", ".").trim();
  if (!DECIMAL_REGEX.test(clean)) return 0;
  const scaled = parseDecimalToScaled(clean);
  const hundredths = Number((scaled + HALF_CENTS_DIVISOR) / CENTS_DIVISOR);
  return hundredths / 100;
}

export function formatBeloNativeAmount(
  amountDecimal: string,
  currency: string
): string {
  const scaled = parseDecimalToScaled(amountDecimal);
  const isZeroDecimalFiat =
    currency === "ARGt" ||
    currency === "ARS" ||
    currency === "CHLt" ||
    currency === "COLt";
  const formatted = formatScaledToDecimal(
    scaled,
    isZeroDecimalFiat ? 0 : 2,
    !isZeroDecimalFiat
  );
  const [whole, frac] = formatted.split(".");
  const sign = whole.startsWith("-") ? "\u2212" : "";
  const absWhole = whole.replace("-", "");
  const withThousands = absWhole.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  const displayCurrency = currency === "ARGt" ? "ARGt" : currency;
  if (!frac || /^0+$/.test(frac)) {
    return `${sign}${withThousands} ${displayCurrency}`;
  }
  return `${sign}${withThousands},${frac.padEnd(2, "0").slice(0, 2)} ${displayCurrency}`;
}

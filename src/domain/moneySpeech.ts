/**
 * Deterministic Spanish money-to-speech formatter (0 tokens, 0 I/O).
 *
 * Used to convert amounts like "US$0.82", "$750 USD" or "US$1.200,50" into a
 * natural spoken form for Text-to-Speech. It never confuses 0.82 dollars
 * (82 cents) with 82 dollars.
 */

const UNITS = [
  "cero",
  "uno",
  "dos",
  "tres",
  "cuatro",
  "cinco",
  "seis",
  "siete",
  "ocho",
  "nueve",
  "diez",
  "once",
  "doce",
  "trece",
  "catorce",
  "quince",
  "dieciséis",
  "diecisiete",
  "dieciocho",
  "diecinueve",
];

const TWENTIES = [
  "veinte",
  "veintiuno",
  "veintidós",
  "veintitrés",
  "veinticuatro",
  "veinticinco",
  "veintiséis",
  "veintisiete",
  "veintiocho",
  "veintinueve",
];

const TENS = [
  "",
  "",
  "veinte",
  "treinta",
  "cuarenta",
  "cincuenta",
  "sesenta",
  "setenta",
  "ochenta",
  "noventa",
];

const HUNDREDS = [
  "",
  "ciento",
  "doscientos",
  "trescientos",
  "cuatrocientos",
  "quinientos",
  "seiscientos",
  "setecientos",
  "ochocientos",
  "novecientos",
];

function spanishUpTo99(n: number): string {
  if (n < 20) return UNITS[n];
  if (n < 30) return TWENTIES[n - 20];
  const tens = TENS[Math.floor(n / 10)];
  const unit = n % 10;
  return unit === 0 ? tens : `${tens} y ${UNITS[unit]}`;
}

function spanishUpTo999(n: number): string {
  if (n < 100) return spanishUpTo99(n);
  if (n === 100) return "cien";
  const hundreds = HUNDREDS[Math.floor(n / 100)];
  const rest = n % 100;
  return rest === 0 ? hundreds : `${hundreds} ${spanishUpTo99(rest)}`;
}

function spanishNumber(n: number): string {
  if (n === 0) return "cero";
  if (n < 1000) return spanishUpTo999(n);
  const thousands = Math.floor(n / 1000);
  const rest = n % 1000;
  const thLabel = thousands === 1 ? "mil" : `${spanishUpTo999(thousands)} mil`;
  return rest === 0 ? thLabel : `${thLabel} ${spanishUpTo999(rest)}`;
}

/**
 * Converts an integer amount in cents to a natural Spanish spoken phrase.
 * - 82        -> "ochenta y dos centavos"
 * - 75000     -> "setecientos cincuenta dólares"
 * - 120050    -> "mil doscientos dólares con cincuenta centavos"
 */
export function formatMoneySpoken(cents: number): string {
  const rounded = Math.round(cents);
  const isNegative = rounded < 0;
  const abs = Math.abs(rounded);
  const whole = Math.floor(abs / 100);
  const centsPart = abs % 100;
  const sign = isNegative ? "menos " : "";

  if (whole === 0 && centsPart === 0) return "cero dólares";
  if (whole === 0) {
    return `${sign}${spanishUpTo99(centsPart)} centavo${centsPart === 1 ? "" : "s"}`;
  }

  const base =
    whole === 1 ? "un dólar" : `${spanishNumber(whole)} dólares`;
  if (centsPart === 0) return `${sign}${base}`;
  return `${sign}${base} con ${spanishUpTo99(centsPart)} centavo${centsPart === 1 ? "" : "s"}`;
}

/**
 * Parses a loose numeric string (as captured from a monetary token) into cents.
 * Handles:
 * - "1.200,50" (es-AR: dot thousands, comma decimal) -> 120050
 * - "1.200"    (dot thousands)                     -> 120000
 * - "0.82"     (dot decimal)                       -> 82
 * - "750"      (plain integer)                     -> 75000
 * Returns null when the string cannot be safely interpreted.
 */
export function parseLooseAmountToCents(raw: string): number | null {
  const t = raw.trim();
  if (!t) return null;

  if (t.includes(",")) {
    const [intPartRaw, decPartRaw] = t.split(",");
    if (decPartRaw && decPartRaw.length > 2) return null;
    const intDigits = intPartRaw.replace(/\./g, "");
    if (!/^\d+$/.test(intDigits)) return null;
    const dec = (decPartRaw || "").padEnd(2, "0").slice(0, 2) || "00";
    if (!/^\d{1,2}$/.test(dec)) return null;
    const cents = parseInt(intDigits || "0", 10) * 100 + parseInt(dec, 10);
    return Number.isFinite(cents) ? cents : null;
  }

  if (/^\d{1,3}(\.\d{3})+$/.test(t)) {
    const cents = parseInt(t.replace(/\./g, ""), 10) * 100;
    return Number.isFinite(cents) ? cents : null;
  }

  if (/^\d{1,3}\.\d{1,2}$/.test(t)) {
    const [intPart, decPart] = t.split(".");
    const dec = (decPart || "").padEnd(2, "0").slice(0, 2);
    const cents = parseInt(intPart || "0", 10) * 100 + parseInt(dec, 10);
    return Number.isFinite(cents) ? cents : null;
  }

  if (/^\d+$/.test(t)) {
    const cents = parseInt(t, 10) * 100;
    return Number.isFinite(cents) ? cents : null;
  }

  return null;
}

/**
 * Replaces `US$X` / `$X` / `$X USD` monetary tokens inside a text with their
 * spoken Spanish form, leaving everything else untouched. Unparseable tokens
 * are kept as-is (safe fallback).
 */
export function speakMoneyAmounts(text: string): string {
  return text.replace(
    /(?:US\$|\$)\s?([\d][\d.,]*)(?:\s?(?:USD|dólares?|centavos))?/gi,
    (match, num: string) => {
      const cents = parseLooseAmountToCents(num);
      return cents === null ? match : formatMoneySpoken(cents);
    }
  );
}

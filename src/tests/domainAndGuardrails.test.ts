import {
  addDecimalStrings,
  centsToDecimalString,
  compareDecimalStrings,
  convertCurrencyDecimalToUsdCents,
  decimalToCents,
  formatBeloNativeAmount,
  mulDecimalStrings,
  parsePercentageRate,
  subDecimalStrings,
} from "../domain/decimalMoney";
import {
  computeAuthoritativeLiquidity,
  evaluateAuthoritativeGuardrails,
  isQuoteExpired,
} from "../domain/guardrails";
import { createH01Fixture } from "../demo/fixtures";

describe("CardOps 4.0 Authoritative Decimal Money & Server Guardrails", () => {
  test("exact decimal string arithmetic avoids floating-point drift", () => {
    expect(addDecimalStrings("0.1", "0.2")).toBe("0.3");
    expect(subDecimalStrings("1500.00", "0.01")).toBe("1499.99");
    expect(mulDecimalStrings("1.25", "1200")).toBe("1500");
    expect(compareDecimalStrings("1.000000", "1")).toBe(0);
    expect(compareDecimalStrings("0.99", "1.00")).toBe(-1);
    expect(decimalToCents("1.00")).toBe(100);
    expect(decimalToCents("15.505")).toBe(1551);
    expect(centsToDecimalString(100)).toBe("1.00");
    expect(formatBeloNativeAmount("18000.00", "ARGt")).toBe("18.000 ARGt");
    expect(formatBeloNativeAmount("15.50", "USDT")).toBe("15,50 USDT");
    expect(parsePercentageRate("35.00%")).toBe(35);
    expect(parsePercentageRate("5.4%")).toBe(5.4);
  });

  test("converts Belo native currency decimal strings to USD cents accurately", () => {
    expect(convertCurrencyDecimalToUsdCents("1200.00", "ARGt")).toBe(100);
    expect(convertCurrencyDecimalToUsdCents("280.00", "USDT")).toBe(28000);
    expect(convertCurrencyDecimalToUsdCents("5.80", "BRL")).toBe(100);
  });

  test("blocks unsupported rails, volatile assets, protected debits, and $1 live safety cap", () => {
    const state = createH01Fixture("B");
    const liquidity = computeAuthoritativeLiquidity({
      operatingBalanceCents: state.operatingBalanceCents,
      commitments: state.commitments,
      reserveCents: state.reserve.amountCents,
    });
    expect(liquidity.spendableCents).toBe(3500);

    for (const badRail of [
      "CBU_USD",
      "ALIAS_USD",
      "BREB",
      "ACH",
      "SEPA",
      "INTERNATIONAL_ACCOUNT",
    ]) {
      const res = evaluateAuthoritativeGuardrails({
        amountUsdCents: 50,
        liquidity,
        guardrails: state.guardrails,
        rail: badRail,
      });
      expect(res.allowed).toBe(false);
      expect(res.code).toBe("UNSUPPORTED_RAIL");
    }

    for (const volatileAsset of ["BTC", "ETH", "SOL"]) {
      const res = evaluateAuthoritativeGuardrails({
        amountUsdCents: 50,
        liquidity,
        guardrails: state.guardrails,
        sourceCurrency: "ARGt",
        targetCurrency: volatileAsset,
        purpose: "goal_protection",
      });
      expect(res.allowed).toBe(false);
      expect(res.code).toBe("VOLATILE_ASSET_FOR_GOAL");
    }

    const protectedSplitDebit = evaluateAuthoritativeGuardrails({
      amountUsdCents: 50,
      liquidity,
      guardrails: state.guardrails,
      debits: [
        { currency: "ARGt", amount: "300" },
        { currency: "USDT", amount: "0.25" },
      ],
    });
    expect(protectedSplitDebit.allowed).toBe(false);
    expect(protectedSplitDebit.code).toBe("PROTECTED_CURRENCY");

    const exceedsOneDollarCap = evaluateAuthoritativeGuardrails({
      amountUsdCents: 150,
      liquidity,
      guardrails: state.guardrails,
      serverMaxOperationCents: 100,
      sourceCurrency: "ARGt",
      targetCurrency: "USDT",
    });
    expect(exceedsOneDollarCap.allowed).toBe(false);
    expect(exceedsOneDollarCap.code).toBe("EXCEEDS_SERVER_SAFETY_CAP");
    expect(exceedsOneDollarCap.maxSafeCents).toBe(100);

    const validUnderOneDollar = evaluateAuthoritativeGuardrails({
      amountUsdCents: 100,
      liquidity,
      guardrails: state.guardrails,
      serverMaxOperationCents: 100,
      sourceCurrency: "ARGt",
      targetCurrency: "USDT",
      debits: [{ currency: "ARGt", amount: "1200.00" }],
      rawCurrencyBalances: { ARGt: "264000.00", USDT: "280.00" },
    });
    expect(validUnderOneDollar.allowed).toBe(true);
  });

  test("quote expiration enforces safety buffer", () => {
    const now = 1_700_000_000_000;
    const futureValid = new Date(now + 30_000).toISOString();
    const nearlyExpired = new Date(now + 2_000).toISOString();
    expect(isQuoteExpired(futureValid, now)).toBe(false);
    expect(isQuoteExpired(nearlyExpired, now)).toBe(true);
  });
});

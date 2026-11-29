import { describe, expect, it } from "vitest";
import {
  formatMoneySpoken,
  parseLooseAmountToCents,
  speakMoneyAmounts,
} from "../../src/domain/moneySpeech";

describe("Formateador monetario hablado determinista", () => {
  it("formatea centavos sin confundirlos con dólares", () => {
    expect(formatMoneySpoken(82)).toBe("ochenta y dos centavos");
    expect(formatMoneySpoken(8200)).toBe("ochenta y dos dólares");
    expect(formatMoneySpoken(82)).not.toBe(formatMoneySpoken(8200));
  });

  it("formatea montos enteros y mixtos", () => {
    expect(formatMoneySpoken(75000)).toBe("setecientos cincuenta dólares");
    expect(formatMoneySpoken(120050)).toBe(
      "mil doscientos dólares con cincuenta centavos"
    );
    expect(formatMoneySpoken(100)).toBe("un dólar");
    expect(formatMoneySpoken(0)).toBe("cero dólares");
  });

  it("convierte tokens monetarios dentro de un texto", () => {
    expect(speakMoneyAmounts("Tienes US$0.82")).toBe(
      "Tienes ochenta y dos centavos"
    );
    expect(speakMoneyAmounts("Gano $750 USD al mes")).toBe(
      "Gano setecientos cincuenta dólares al mes"
    );
    expect(speakMoneyAmounts("Son $200 USD mensuales")).toBe(
      "Son doscientos dólares mensuales"
    );
  });

  it("interpreta separadores de miles y decimales", () => {
    expect(parseLooseAmountToCents("1.200,50")).toBe(120050);
    expect(parseLooseAmountToCents("1.200")).toBe(120000);
    expect(parseLooseAmountToCents("0.82")).toBe(82);
    expect(parseLooseAmountToCents("750")).toBe(75000);
    expect(parseLooseAmountToCents("12.345.678,90")).toBe(1234567890);
    expect(parseLooseAmountToCents("12.34.56")).toBeNull();
  });
});

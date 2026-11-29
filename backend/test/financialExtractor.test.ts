import { describe, expect, it } from "vitest";
import {
  extractFinancialDeclarations,
  extractPreferredName,
} from "../src/agent/financialExtractor";

describe("Extractor determinista de declaraciones financieras", () => {
  it("detecta un ingreso mensual declarado", () => {
    const [d] = extractFinancialDeclarations("Gano 780 dólares por mes");
    expect(d).toBeDefined();
    expect(d.kind).toBe("income");
    expect(d.amountUsdCents).toBe(78000);
    expect(d.cadence).toBe("monthly");
  });

  it("detecta 'estoy cobrando X' como ingreso", () => {
    const [d] = extractFinancialDeclarations("Estoy cobrando 780 dólares por mes");
    expect(d?.kind).toBe("income");
    expect(d?.amountUsdCents).toBe(78000);
  });

  it("detecta un gasto con concepto", () => {
    const [d] = extractFinancialDeclarations("gasto 300 en alquiler");
    expect(d?.kind).toBe("expense");
    expect(d?.amountUsdCents).toBe(30000);
    expect(d?.label.toLowerCase()).toBe("alquiler");
  });

  it("detecta 'mis gastos esenciales son de X' y 'mis ingresos son de X'", () => {
    const [gasto] = extractFinancialDeclarations(
      "Mis gastos esenciales son de 300 dólares"
    );
    expect(gasto?.kind).toBe("expense");
    expect(gasto?.amountUsdCents).toBe(30000);

    const [ingreso] = extractFinancialDeclarations(
      "Mis ingresos son de 780 dólares"
    );
    expect(ingreso?.kind).toBe("income");
    expect(ingreso?.amountUsdCents).toBe(78000);
  });

  it("detecta una deuda", () => {
    const [d] = extractFinancialDeclarations("debo 500 dólares");
    expect(d?.kind).toBe("debt");
    expect(d?.amountUsdCents).toBe(50000);
  });

  it("detecta ausencia confirmada de deudas", () => {
    const [d] = extractFinancialDeclarations("no tengo deudas");
    expect(d?.kind).toBe("confirmed_none");
    expect(d?.itemType).toBe("debt_installment");
  });

  it("no extrae de preguntas ni de menciones de precios", () => {
    expect(extractFinancialDeclarations("¿cuánto gano?")).toHaveLength(0);
    expect(extractFinancialDeclarations("la notebook cuesta 800")).toHaveLength(0);
    expect(extractFinancialDeclarations("cotizá un swap de 0.50 usdt")).toHaveLength(0);
  });

  it("extrae el nombre preferido declarado", () => {
    expect(extractPreferredName("Me llamo Lele")).toBe("Lele");
    expect(extractPreferredName("llámame Lele")).toBe("Lele");
    expect(extractPreferredName("mi nombre es Lele")).toBe("Lele");
    expect(extractPreferredName("gano 780 dólares")).toBeNull();
  });
});

# ADR 0001 — Dinero con `BigInt`, nunca punto flotante

- **Estado:** aceptado
- **Fecha:** 2026-11-29
- **Contexto:** hackathon 30X × Makers — Belo: banca agéntica

## Contexto

CardOps suma saldos, descuenta compromisos, reserva fondos y convierte entre
monedas (ARGt/ARS, USDT/USDC, BRL). Con `number` (IEEE 754) aparecen errores de
redondeo que en dinero son inaceptables y, además, difíciles de detectar en
revisión.

## Decisión

Todo monto circula como **string decimal** y se opera con un núcleo propio
sobre `BigInt` (`src/domain/decimalMoney.ts`). La UI formatea; el dominio
calcula. Ningún monto se guarda ni se compara como `number`.

## Alternativas consideradas

1. **`number` con redondeo al centavo.** Simple, pero propenso a errores
   acumulados y a diferencias entre plataformas.
2. **Librería externa (decimal.js, big.js).** Válida, pero agrega dependencia y
   superficie de ataque en el camino crítico; el proyecto necesitaba control
   total y tests propios.
3. **Enteros de centavos.** Funciona para una sola moneda con escala fija;
   falla con monedas de distinta precisión y con montos cripto.

## Consecuencias

- Los tests de invariantes (`src/tests/financialInvariants.test.ts`) cubren
  sumas, conversiones y límites.
- Cualquier monto que cruce la frontera LLM ↔ UI se serializa como string.
- Costo: verbosidad en el código y necesidad de usar helpers en todos lados.
- Beneficio: cero ambigüedad contable y resultados reproducibles.

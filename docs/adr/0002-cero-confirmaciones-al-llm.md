# ADR 0002 — Cero herramientas `confirm_*` expuestas al LLM

- **Estado:** aceptado
- **Fecha:** 2026-11-29

## Contexto

El producto es un agente que conversa sobre dinero. El riesgo principal de un
agente financiero es que una instrucción ambigua, una alucinación o un prompt
injection terminen ejecutando una operación monetaria.

## Decisión

El registro de herramientas que ve el modelo **no incluye ninguna función de
confirmación**. El agente solo puede leer contexto y preparar propuestas
(`prepare_transfer`, `prepare_currency_swap`, `prepare_pix_payment`,
`propose_guardrail_update`). La ejecución vive detrás de un endpoint separado
que exige autorización explícita del usuario, 2FA de Belo y verificación del
`receipt`.

## Alternativas consideradas

1. **`confirm_*` con confirmación en el prompt** ("¿seguro?"). Se descartó:
   un texto puede simular la confirmación y el modelo no es una frontera de
   seguridad.
2. **Permitir confirmar solo con un flag del cliente.** Se descartó: el flag
   puede forjarse y no prueba intención humana.
3. **Confirmación por voz.** Se descartó: misma debilidad que el texto.

## Consecuencias

- Es **imposible** mover dinero desde un mensaje de chat o voz.
- Toda operación pasa por: propuesta inmutable → hoja de revisión → 2FA →
  verificación.
- El estado `awaiting_2fa` no puede resolverse desde el agente; requiere a la
  persona en la app de Belo.
- Costo: un paso más de UX en cada operación.

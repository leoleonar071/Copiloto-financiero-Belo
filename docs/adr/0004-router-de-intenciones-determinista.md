# ADR 0004 — Router de intenciones determinista antes del LLM

- **Estado:** aceptado
- **Fecha:** 2026-11-29

## Contexto

Durante la auditoría se comprobó un fallo real: ante *"¿crees que pueda
comprarlo teniendo en cuenta mi estado financiero?"* con una meta en foco, el
agente respondía con una búsqueda comercial en vez de evaluar la viabilidad.
La causa era que la única herramienta asociada a la meta combinaba evaluación
financiera y búsqueda de ofertas, y el prompt empujaba a usarla.

## Decisión

Clasificar el turno **antes** de llamar al modelo con un router determinista
(`backend/src/agent/intentRouter.ts`, 0 tokens) en 12 intenciones
(`product_search`, `affordability_eval`, `goal_viability`,
`month_end_liquidity`, `balance_inquiry`, `income_analysis`, `expense_analysis`,
`financial_education`, `goal_modification`, `simulation`, `operation_prep`,
`authorized_execution_attempt`).

Las herramientas se filtran según la intención. La búsqueda comercial solo se
expone cuando la intención es explícitamente `product_search`.

## Alternativas consideradas

1. **Confiar en el prompt.** Ya falló; el sesgo por `<META_EN_FOCO>` era
   reproducible.
2. **Un clasificador con LLM.** Agrega latencia, costo y una nueva fuente de
   error; no resuelve el problema de fondo (la selección de herramientas).
3. **Reglas solo por palabras clave.** Insuficiente para español coloquial y
   para mezclar intenciones.

## Consecuencias

- La intención financiera ya no se "secuestra" por una meta en foco.
- Costo cero y comportamiento testeable (`financialContextAndMemory.test.ts`).
- El router debe mantenerse si se agregan nuevas intenciones o idiomas.

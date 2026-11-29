# Changelog

Todos los cambios relevantes de este proyecto se documentan aquí.

El formato sigue [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/) y
el versionado [SemVer](https://semver.org/lang/es/).

## [4.0.0] — 2026-11-29

Primera versión pública, presentada al hackathon **30X × Makers — Belo: banca
agéntica**.

### Añadido

- **Copiloto conversacional** con chat y voz sobre el MCP de Belo, con memoria
  por hilo y perfil financiero compartido entre ambos canales.
- **Núcleo financiero determinista:** aritmética decimal con `BigInt`
  (`src/domain/decimalMoney.ts`), liquidez y guardrails
  (`src/domain/guardrails.ts`) y motor de planificación con escenarios
  (`src/domain/financialPlanningEngine.ts`).
- **Integración con las 18 herramientas del MCP:** saldos, vaults, depósitos,
  historial, contactos, redes, Pix y previews de swap, transferencia y pago.
- **Revisión humana y 2FA:** propuesta inmutable, hoja estructurada, estado
  `awaiting_2fa`, verificación del `receipt` y conciliación durable.
- **Guardrails editables:** tope por operación, reserva mínima protegida,
  monedas protegidas y bloqueo de rieles no soportados.
- **Router de intenciones determinista** (0 tokens) que desacopla la
  evaluación financiera de la búsqueda comercial.
- **Inteligencia de movimientos:** excluye swaps, transferencias propias,
  reembolsos, pendientes y duplicados; calcula mediana, promedio y
  variabilidad.
- **Perfil financiero persistente** en SQLite del Durable Object, con fuente,
  confirmación, incertidumbre y vigencia (`valid_until_iso`).
- **Modo dual** `demo` / `belo_live`, sin mezclar datos sintéticos con saldos
  reales.
- **Design System Dark & Light Editorial V6** aplicado a la app móvil.

### Seguridad

- El LLM no recibe ninguna herramienta `confirm_*`: es imposible ejecutar
  dinero desde un mensaje.
- Límite duro de gasto de IA (`MAX_AI_BUDGET_USD`, US$ 1.00 por defecto y
  configurable por entorno) con ledger decimal acumulado y bloqueo pre-LLM.
- Tope configurable por operación en vivo (`MAX_LIVE_OPERATION_USD`).
- Guardrail post-LLM contra afirmaciones de operaciones o metas no
  persistidas.
- Detección de colisión de fondos entre metas y prevención de doble conteo.

### Corregido

- Sesgo que enviaba consultas de liquidez o viabilidad a la búsqueda comercial
  cuando había una meta en foco.
- Persistencia colateral de metas durante la búsqueda de ofertas.
- Pérdida de contexto y memoria al cambiar de Chat a Voz.
- Pérdida de metadatos contables (`type`, dirección, timestamp ISO) al mapear
  transacciones de Belo.
- Plantillas robóticas reemplazadas por respuestas conversacionales.

### Pruebas

- 33 pruebas de backend (Vitest) y 17 de frontend (Jest): **50 en verde**.
- `tsc --noEmit` sin errores en app y backend.
- Validación local con **0 llamadas externas** y **US$ 0.00** de costo.

### Documentación

- Especificación de producto V4 y Design System Editorial V6.
- Auditoría de contexto financiero, intención y memoria persistente
  (`docs/audit/`).
- Arquitectura, ADRs, diagramas, guía de evaluación y guion de demo.

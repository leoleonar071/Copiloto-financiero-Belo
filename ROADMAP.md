# Roadmap

Estado honesto del proyecto: qué está hecho, qué sigue y qué **no** se puede
hacer con el MCP de Belo.

## Hecho (v4.0.0)

- [x] Núcleo decimal exacto y guardrails deterministas con tests de invariantes.
- [x] Orquestador conversacional único para chat y voz, con memoria por hilo.
- [x] Integración con las 18 herramientas del MCP de Belo.
- [x] Propuesta inmutable → revisión → 2FA → verificación de `receipt`.
- [x] Perfil financiero persistente en SQLite con vigencia y privacidad.
- [x] Router de intenciones determinista y desacople de la búsqueda comercial.
- [x] Inteligencia de movimientos (swaps, transferencias propias, reembolsos,
      duplicados, mediana y variabilidad).
- [x] Modo Demo aislado y Modo Belo Live.
- [x] 50 pruebas deterministas y typecheck en verde.

## Siguiente

- [ ] **M-07 — Insights proactivos no intrusivos:** máximo 1 alerta contextual
      ante vencimiento crítico, gasto inusual o conflicto real entre metas.
- [ ] **Validar paginación del MCP** (`offset` / `cursor` / `limit`) contra el
      endpoint productivo y ajustar la ventana histórica de 3–6 meses.
- [ ] **Unificar entrypoints** del Worker (`src/index.ts` con Agents SDK y
      `src/edgeWorker.ts`, usado por el deploy) para eliminar la dualidad.
- [ ] **Capturas y video demo** dentro del repositorio.
- [ ] **Cobertura de tests** en componentes de UI y en el pipeline de voz.

## Explícitamente fuera de alcance

- **Congelar tarjetas:** el MCP de Belo no expone esa operación; la app lo dice
  en lugar de simularlo.
- **Mover dinero dentro de un vault:** las alcancías son de solo lectura.
- **Reversión de operaciones confirmadas:** no existe esa capacidad en el MCP.
- **Rieles `CBU_USD`, `ACH`, `SEPA`:** bloqueados por diseño.
- **Activos volátiles** (BTC, ETH, SOL) para metas de corto plazo: el agente
  nunca los propone.
- **Producción:** el proyecto es un MVP de hackathon; faltan auditoría externa,
  observabilidad, rate limiting por usuario y revisión legal.

## Ideas a evaluar

- Exportar el resumen financiero a PDF para el usuario.
- Notificaciones push cuando una propuesta queda `awaiting_2fa`.
- Modo "solo simulación" con escenarios configurables por el usuario.
- Panel de administración para métricas de uso (sin datos personales).

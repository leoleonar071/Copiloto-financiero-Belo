# ADR 0003 — SQLite por cuenta en Durable Objects

- **Estado:** aceptado
- **Fecha:** 2026-11-29

## Contexto

CardOps necesita persistir propuestas, idempotencia, presupuesto de IA, cachés,
perfil financiero e historial de auditoría, con dos requisitos fuertes:
privacidad por usuario y consistencia fuerte para operaciones de dinero.

## Decisión

Cada cuenta tiene su propio **Durable Object** (`CardOpsAgent`) con un archivo
**SQLite** (`this.ctx.storage.sql`). Los datos sensibles viven solo ahí y se
exponen al modelo como un dossier compacto, nunca completos.

## Alternativas consideradas

1. **D1.** Base compartida; requiere diseñar aislamiento por fila y suma
   latencia de red dentro del Worker.
2. **KV.** Consistencia eventual: inaceptable para saldos e idempotencia.
3. **Vectorize / embeddings.** Aproximado por naturaleza; el dinero necesita
   exactitud, no similitud.
4. **`this.setState` del Agents SDK.** Transmite estado a clientes por
   WebSocket; no apto para información financiera sensible.

## Consecuencias

- Aislamiento natural por `accountId` y lecturas síncronas en el mismo hilo.
- Sin infraestructura adicional: `new_sqlite_classes` en `wrangler.jsonc`.
- Backup/exportación por cuenta es responsabilidad del operador.
- El esquema se migra dentro de `AccountRepository.initSchema()`.

# ADR 0006 — Arquitectura Cloudflare-first

- **Estado:** aceptado
- **Fecha:** 2026-11-29

## Contexto

La hackathon es de Belo (banca agéntica) y el proyecto debía demostrar un
agente real, con estado por usuario, sin operar infraestructura ni asumir
costos recurrentes.

## Decisión

Construir sobre **Cloudflare Workers** con **Agents SDK**, **Durable Objects**
con SQLite y **Workers AI**:

- el Worker expone la API y orquesta;
- el Durable Object guarda el estado por cuenta;
- Workers AI cubre LLM, STT y TTS sin proveedores externos;
- los secretos viven en Cloudflare, nunca en la app.

## Alternativas consideradas

1. **Vercel/Node + Postgres.** Viable, pero suma una base externa, latencia y
   costo, y complica el aislamiento por cuenta.
2. **Supabase + Edge Functions.** Buen DX, pero el estado financiero sensible
   quedaría en un tercero y el modelo de permisos sería más difícil de auditar.
3. **Backend local (solo demo).** No demuestra producción ni 2FA real.

## Consecuencias

- Costo de infraestructura cercano a cero en el rango de la hackathon.
- Un Durable Object por cuenta: aislamiento y consistencia fuerte.
- Dependencia del ecosistema Cloudflare (bindings, límites de CPU y de
  Workers AI).
- El presupuesto de IA se controla en el propio Durable Object, sin servicios
  externos de facturación.

# Pull request

> **Repositorio propietario.** No se aceptan pull requests externos.
> Este template existe solo para el flujo interno del autor. Ver
> [CONTRIBUTING.md](../CONTRIBUTING.md) y [LICENSE](../LICENSE).

## Qué cambia

<!-- Resumen en 2–3 líneas. -->

## Tipo de cambio

- [ ] Feature
- [ ] Fix
- [ ] Refactor
- [ ] Documentación
- [ ] Tests / CI

## Checklist

- [ ] `npx tsc --noEmit` pasa en la raíz
- [ ] `npx jest --watchAll=false` pasa
- [ ] `cd backend && npm run typecheck && npm test` pasa
- [ ] No se agregaron secretos ni datos reales
- [ ] Se actualizó `CHANGELOG.md` si aplica
- [ ] Se actualizaron diagramas/ADRs si cambió la arquitectura

## Riesgos

<!-- ¿Afecta el camino del dinero, la seguridad o los guardrails? ¿Cómo se probó? -->

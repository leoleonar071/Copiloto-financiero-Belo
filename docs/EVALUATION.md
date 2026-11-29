# Guía para evaluadores

Esta página está pensada para que el jurado entienda el proyecto **sin clonar
el repositorio** y, si quiere verificarlo, lo haga en menos de 5 minutos.

## Opción 0 — Demo en vivo (sin instalar nada)

- **App:** <https://cardops-web.cardops-belo.workers.dev>
- **API (health):** <https://cardops-agent-backend.cardops-belo.workers.dev/api/health>

La app abre directamente en Modo Belo Live con la cuenta demo ya vinculada. Si
el agente se queda sin presupuesto de IA, revisa
[`docs/DEPLOY_WEB.md`](DEPLOY_WEB.md) para el procedimiento.

## En 60 segundos

1. Lee el [README](../README.md) (problema → solución → diferenciación).
2. Mira el diagrama de secuencia del dinero en
   [ARCHITECTURE.md](ARCHITECTURE.md#el-camino-del-dinero).
3. Abre [`SECURITY.md`](../SECURITY.md): la seguridad es la propuesta de valor.
4. Revisa los tests: `src/tests/` y `backend/test/`.

## Qué demuestra el proyecto

| Criterio típico de evaluación | Evidencia en el repositorio |
| --- | --- |
| **Problema real y usuario claro** | README §El problema; app con multimoneda LATAM (ARGt, USDT, BRL/Pix) |
| **Producto funcionando** | App Expo con Modo Demo completo; Worker con API real; 50 tests |
| **Uso profundo de Belo** | 18 tools del MCP en `backend/src/belo/mcpAdapter.ts`; OAuth PKCE; previews y 2FA reales |
| **IA con criterio** | Router de intenciones determinista, tool-calling acotado, presupuesto de US$ 1, guardrails post-LLM |
| **Seguridad / confianza** | Cero `confirm_*` al LLM, propuesta inmutable, 2FA humano, idempotencia, `SECURITY.md` |
| **Calidad de ingeniería** | TypeScript estricto, dominio compartido, tests de invariantes, ADRs, CI |
| **Diseño / UX** | Design System Editorial V6, hoja de revisión, chat con tarjetas embebidas, voz |
| **Honestidad** | Limitaciones documentadas; lo que el MCP no permite se dice, no se simula |

## Cómo verificarlo en local

```bash
# 1. App en Modo Demo (no requiere credenciales de Belo)
npm install
npx expo start
# elige "Explorar en modo Demo"

# 2. Tests y tipos
npx tsc --noEmit
npx jest --watchAll=false
cd backend && npm run typecheck && npm test
```

Para el Modo Belo Live hace falta `backend/.dev.vars` con credenciales del MCP
(ver README §Empezar en local).

## Qué es real y qué es simulado

| Pieza | Estado |
| --- | --- |
| App, dominio, guardrails y UI | Implementados |
| Worker, API y Durable Object SQLite | Implementados |
| Integración con las 18 tools del MCP | Implementada (Live requiere credenciales) |
| 2FA y verificación de `receipt` | Implementados contra Belo |
| Chat y voz con Workers AI | Implementados (Live requiere credenciales) |
| Datos del Modo Demo | **Ficticios**, para demostración |
| Congelar tarjetas / mover dentro de vault | **No soportado** por el MCP; se comunica |

## Preguntas frecuentes del jurado

**¿El agente puede mover dinero solo?**
No. No existe ninguna herramienta de confirmación expuesta al modelo. Toda
operación nace como propuesta y requiere revisión humana + 2FA de Belo.

**¿Cómo evitan que la IA invente cifras?**
El dinero se calcula con `BigInt` en código determinista; el modelo recibe
resultados ya calculados y solo los explica. Además hay un guardrail que
corrige afirmaciones sobre operaciones no persistidas.

**¿Qué pasa si el usuario pide algo que Belo no permite?**
El agente lo explica en lenguaje simple y ofrece la alternativa válida. No se
simula una capacidad inexistente.

**¿Esto es producción?**
No. Es un MVP de hackathon con limitaciones documentadas en
[ROADMAP.md](../ROADMAP.md).

**¿Por qué es propietario y no open source?**
El repositorio es público para evaluación; el código es propiedad de su autor
y no se concede licencia de uso (ver [LICENSE](../LICENSE)).

## Contacto

**Leonardo Aldoradin** — autor del proyecto. Canal de contacto: el oficial del
hackathon 30X × Makers.

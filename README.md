# CardOps 4.0

### El copiloto financiero de Belo que decide contigo, no por ti.

[![CI](https://github.com/leoleonar071/Copiloto-financiero-Belo/actions/workflows/ci.yml/badge.svg)](https://github.com/leoleonar071/Copiloto-financiero-Belo/actions/workflows/ci.yml)
![Licencia](https://img.shields.io/badge/licencia-propietaria-red)
[![Demo en vivo](https://img.shields.io/badge/demo-en%20vivo-brightgreen)](https://cardops-web.cardops-belo.workers.dev)
![Pruebas](https://img.shields.io/badge/pruebas-50%20deterministas-brightgreen)
![Stack](https://img.shields.io/badge/stack-Expo%20%2B%20Cloudflare-blue)
![Estado](https://img.shields.io/badge/estado-MVP%20hackathon-orange)

CardOps convierte el MCP de Belo en una conversación útil: preguntas en
lenguaje natural y recibes una respuesta con números reales —cuánto puedes
gastar sin romper tus metas, si llegas a fin de mes, qué hacer con tus ARGt—.
Cuando toca mover dinero, recibes una propuesta revisable que solo se ejecuta
con tu aprobación y el 2FA de Belo.

Proyecto construido para el hackathon **30X × Makers — Belo: banca agéntica**.

**Demo en vivo:** [cardops-web.cardops-belo.workers.dev](https://cardops-web.cardops-belo.workers.dev)
· **API:** [cardops-agent-backend.cardops-belo.workers.dev/api/health](https://cardops-agent-backend.cardops-belo.workers.dev/api/health)

[Demo](#demo) · [Arquitectura](docs/ARCHITECTURE.md) · [Seguridad](SECURITY.md) · [Para el jurado](docs/EVALUATION.md) · [Cómo se construyó](#cómo-se-construyó)

> **Propiedad:** este repositorio es público únicamente para su evaluación.
> El código es propietario y no se concede licencia de uso. Ver
> [LICENSE](LICENSE).

## Capturas

| Inicio | Agente | Voz en vivo |
| :---: | :---: | :---: |
| <img src="docs/assets/01-inicio.png" width="250" alt="Inicio con saldo libre ejecutable" /> | <img src="docs/assets/02-agente.png" width="250" alt="Agente conversacional" /> | <img src="docs/assets/03-voz.png" width="250" alt="Sesión de voz" /> |

<img src="docs/assets/04-inicio-desktop.png" width="720" alt="Vista de escritorio" />

> Capturas tomadas de la demo en vivo (Modo Belo Live). Nuevas capturas de la
> hoja de revisión, el 2FA y el comprobante: ver
> [docs/assets/README.md](docs/assets/README.md).

---

## El problema

Tu app de banco sabe cuánto tienes. No sabe si te alcanza.

- **Multimoneda real:** ARGt/ARS, USDT/USDC y BRL/Pix conviven en la misma
  vida financiera, y cada una tiene su propio costo de oportunidad.
- **Ingresos variables:** el saldo de hoy no dice nada del flujo de fin de mes.
- **Metas que compiten:** dos objetivos, una sola liquidez, y nadie avisa del
  choque entre ambos.
- **Agentes que ejecutan por chat:** un malentendido no puede costar dinero.

## La solución

Un solo agente que conversa (texto y voz), entiende el contexto financiero
real de Belo, calcula la viabilidad con aritmética determinista y prepara
operaciones que el usuario revisa y autoriza.

```text
Pregunta en lenguaje natural
        │
        ▼
Contexto real de Belo (18 tools del MCP)
        │
        ▼
Cálculo determinista: liquidez, guardrails, viabilidad
        │
        ▼
Propuesta inmutable + hoja de revisión
        │
        ▼
2FA de Belo (aprobación humana)
        │
        ▼
Verificación del comprobante y conciliación durable
```

## Qué puedes hacer

| Capacidad | Qué obtiene el usuario | Dónde está |
| --- | --- | --- |
| **Saldo libre ejecutable** | disponible − compromisos próximos − reserva protegida − guardrails | `src/domain/guardrails.ts` |
| **Viabilidad de metas y fin de mes** | escenarios conservador, promedio y favorable | `src/domain/financialPlanningEngine.ts` |
| **Chat + voz con memoria** | mismo orquestador, hilo por meta, perfil vigente | `backend/src/agent/chatOrchestrator.ts` |
| **Swap, transferencia y Pix** | preview → revisión → 2FA → receipt verificado | `backend/src/belo/mcpAdapter.ts` |
| **Guardrails editables** | tope por operación, reserva mínima, monedas protegidas | `app/preferencias.tsx` |
| **Higiene de movimientos** | excluye swaps, transferencias propias, reembolsos y duplicados | `backend/src/operations/transactionIntelligence.ts` |
| **Alertas y prioridades** | duplicados, cobros próximos, suscripciones por optimizar | `src/demo/selectors.ts` |
| **Modo Demo / Live** | probar todos los flujos sin credenciales ni fondos reales | `src/demo/` |

## Por qué es distinto

1. **Seguridad por arquitectura, no por prompt.** El LLM no tiene ninguna
   herramienta `confirm_*`: es imposible ejecutar dinero desde un mensaje.
   Toda operación pasa por propuesta inmutable → revisión humana → 2FA de
   Belo → verificación del comprobante. Ver
   `backend/src/agent/chatOrchestrator.ts`.
2. **El LLM redacta; el código decide.** Un router de intenciones determinista
   (0 tokens) decide qué herramientas se exponen; el motor de liquidez y el de
   planificación calculan; el modelo solo explica. Ver
   `backend/src/agent/intentRouter.ts`.
3. **Integración profunda con las 18 tools del MCP**, no un wrapper de saldos:
   previews, titular real de la llave Pix, redes, comisiones, alcancías en
   solo lectura y conciliación durable de cada operación.
4. **Multimoneda LATAM desde el día uno**, no un "modo dólar" adaptado a la
   fuerza.
5. **Cloudflare-first:** un Durable Object con SQLite por cuenta, aislamiento
   y privacidad de los datos, sin infraestructura adicional.

## Arquitectura

```mermaid
flowchart LR
    U[Usuario] -->|chat y voz| APP[App Expo<br/>React Native + TypeScript]
    APP -->|HTTPS / JSON| W[Cloudflare Worker<br/>Hono + Agent]
    W --> DO[(Durable Object<br/>SQLite por cuenta)]
    W --> AI[Workers AI<br/>LLM · STT · TTS]
    W --> MCP[Belo MCP<br/>18 herramientas]
    W --> SRCH[Serper<br/>ofertas en vivo]
    MCP --> BELO[(Belo<br/>saldos · vaults · pagos)]
```

Diagramas completos (contexto, secuencia del dinero, estados, pipeline,
modelo de datos y despliegue) en [`docs/diagrams/`](docs/diagrams/), y las
decisiones de diseño en [`docs/adr/`](docs/adr/).

## Seguridad

- **HITL obligatorio:** ninguna confirmación monetaria se ejecuta por texto.
- **Propuestas inmutables** con idempotencia por operación.
- **2FA nativo de Belo** y verificación del `receipt` real antes de dar por
  confirmada una operación.
- **Presupuesto duro de IA configurable** (US$ 1.00 por defecto en el código,
  US$ 5.00 en la demo desplegada) y tope por operación en vivo
  (`MAX_LIVE_OPERATION_USD`, por defecto US$ 1.00).
- **Datos sensibles solo en SQLite del servidor**, nunca en el prompt ni en el
  estado enviado por WebSocket.

Detalle completo, modelo de amenazas y qué **no** hace el sistema en
[SECURITY.md](SECURITY.md).

## Cómo se construyó

CardOps no salió de prompts sueltos. Salió de un spec, un núcleo determinista
y una auditoría.

1. **Spec primero (V3 → V4).** Empezó como maqueta de UI (V3) y evolucionó a
   banca agéntica real (V4) sin romper el Design System Editorial V6.
2. **Núcleo antes que IA.** Aritmética decimal con `BigInt` y guardrails con
   tests de invariantes antes de conectar ningún modelo.
3. **Contrato del MCP.** Las 18 herramientas tipadas y mapeadas; el dinero
   nunca pasa por el LLM.
4. **Agente + voz + UI.** Un solo orquestador para chat y voz, con memoria por
   hilo y el mismo perfil financiero.
5. **Auditoría y endurecimiento.** [`docs/audit/`](docs/audit/) documenta los
   hallazgos (sesgo de intención, alucinaciones de metas, doble conteo de
   fondos entre metas, pérdida de memoria Chat↔Voz, mapeo contable) y las
   mejoras M-01 → M-06 implementadas, con 19 pruebas nuevas.

## Demo

Guion de 2 minutos, datos y plan B en [docs/DEMO.md](docs/DEMO.md).

Resumen: saldo libre → pregunta de viabilidad → swap con 2FA → intento
bloqueado por guardrail → Pix con titular validado → comprobante.

La app desplegada abre con una cuenta demo ya vinculada (sin login ni
registro); el despliegue y las URLs están en [docs/DEPLOY_WEB.md](docs/DEPLOY_WEB.md).

## Empezar en local

Requisitos: Node.js 20 o superior, npm, y una cuenta de Cloudflare solo si
quieres desplegar. Para el **Modo Demo** no necesitas credenciales de Belo.

### 1. Backend (Cloudflare Worker)

```bash
cd backend
cp .dev.vars.example .dev.vars    # Windows: copy .dev.vars.example .dev.vars
# Completa BELO_MCP_URL y BELO_MCP_AUTH_TOKEN si vas a usar Belo Live
npm install
npm run dev                        # http://localhost:8787
```

### 2. App (Expo)

```bash
npm install
npx expo start
```

Opcional: copia `.env.example` a `.env.local` si pruebas desde un dispositivo
o contra una URL desplegada.

### 3. Elegir modo

En la pantalla de bienvenida: **Explorar en modo Demo** (datos ficticios, sin
red) o **Conectar con Belo** (usa el MCP real y tu 2FA).

## Pruebas y calidad

```bash
# Frontend + dominio compartido
npx tsc --noEmit
npm run lint
npx jest --watchAll=false

# Backend
cd backend
npm run typecheck
npm test
```

Estado actual: **50 pruebas deterministas** (33 de backend con Vitest + 17 de
frontend con Jest), typecheck en verde en ambos paquetes y cero llamadas
externas durante la validación.

## Estructura del repositorio

```text
.
├── app/                  # Rutas y pantallas Expo Router
├── src/
│   ├── domain/           # Dinero decimal, guardrails, planificación (compartido)
│   ├── components/       # UI Editorial V6
│   ├── demo/             # Fixtures, selectores y estado del Modo Demo
│   └── services/         # Cliente HTTP del backend
├── backend/              # Cloudflare Worker + Agent + Durable Object SQLite
│   ├── src/agent/        # Orquestador, router de intenciones, planificador
│   ├── src/belo/         # Cliente MCP, esquemas y mappers
│   ├── src/operations/   # Motor, especialistas, inteligencia de movimientos
│   └── src/storage/      # Repositorio SQLite por cuenta
├── docs/                 # Arquitectura, evaluación, demo, ADRs y diagramas
└── .github/              # CI y plantillas de issues/PR
```

## Limitaciones conocidas

- **Belo Live en local requiere credenciales** del MCP; sin ellas solo funciona
  el Modo Demo (la demo desplegada ya trae una cuenta vinculada).
- **Alcancías (`vaults`) en solo lectura:** el MCP no permite mover dinero
  dentro de un vault.
- **No se congelan tarjetas:** el MCP de Belo no expone esa operación, y la app
  lo dice en lugar de simularlo.
- **Insights proactivos (M-07)** aún pendientes; el resto del plan M-01 → M-06
  está implementado.
- **Dos entrypoints** comparten el núcleo (`src/index.ts` con Agents SDK y
  `src/edgeWorker.ts`, usado por `npm run deploy`). Documentado en
  [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).
- **Paginación del MCP** pendiente de validar contra el endpoint productivo.
- Proyecto de hackathon: **no es un producto listo para producción**.

## Propiedad y uso

Copyright © 2026 **Leonardo Aldoradin**. Todos los derechos reservados.

Este repositorio se publica para que el jurado del hackathon pueda evaluarlo.
No se concede licencia de uso, copia, modificación, distribución ni explotación
comercial. Ver [LICENSE](LICENSE) y [NOTICE](NOTICE).

## Créditos

- Producto, diseño e implementación: **Leonardo Aldoradin**.
- Design System **Dark & Light Editorial V6**.
- Construido sobre [Expo](https://expo.dev), [Cloudflare Workers](https://workers.cloudflare.com),
  [Agents SDK](https://developers.cloudflare.com/agents/) y el MCP de Belo.

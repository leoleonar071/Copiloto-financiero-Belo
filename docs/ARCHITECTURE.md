# Arquitectura

> **CardOps 4.0** — copiloto financiero conversacional para Belo.
> Documento de referencia para evaluadores y para quien mantenga el código.

## Principios de diseño

1. **El dinero no pasa por el LLM.** El modelo interpreta y redacta; los
   montos, las reglas y las decisiones se calculan en TypeScript determinista.
2. **Nada se ejecuta por texto.** El LLM no tiene herramientas `confirm_*`; solo
   puede preparar propuestas que un humano revisa y autoriza con 2FA.
3. **Un solo orquestador, dos canales.** Chat y voz comparten memoria,
   guardrails y perfil financiero.
4. **Aislamiento por cuenta.** Un Durable Object y un archivo SQLite por
   `accountId`; los datos sensibles nunca salen de ahí completos.
5. **Cloudflare-first.** Sin bases externas ni infraestructura adicional.

## Vista de contexto

```mermaid
flowchart LR
    U[Usuario] -->|chat y voz| APP[App Expo<br/>React Native + TS]
    APP -->|HTTPS / JSON| W[Cloudflare Worker<br/>Hono + Agent]
    W --> DO[(Durable Object<br/>SQLite por cuenta)]
    W --> AI[Workers AI<br/>LLM · STT · TTS]
    W --> MCP[Belo MCP<br/>18 herramientas]
    W --> SRCH[Serper<br/>ofertas en vivo]
    MCP --> BELO[(Belo<br/>saldos · vaults · pagos)]
```

Diagramas: [`docs/diagrams/01-contexto.mmd`](diagrams/01-contexto.mmd),
[`06-despliegue.mmd`](diagrams/06-despliegue.mmd).

## Capas

| Capa | Ubicación | Responsabilidad |
| --- | --- | --- |
| UI | `app/`, `src/components/` | Pantallas, hoja de revisión, chat y voz, Design System V6 |
| Dominio compartido | `src/domain/` | Dinero decimal, liquidez, guardrails, planificación, contratos |
| Cliente | `src/services/beloClient.ts` | HTTP tipado contra el Worker |
| Worker / API | `backend/src/index.ts`, `backend/src/edgeWorker.ts` | Rutas, auth, proxy al Durable Object |
| Agente | `backend/src/agent/` | Orquestador, router de intenciones, planificador de metas |
| Operaciones | `backend/src/operations/` | Motor, especialistas, inteligencia de movimientos |
| Integración Belo | `backend/src/belo/` | Cliente MCP, esquemas Zod, mappers |
| Persistencia | `backend/src/storage/repository.ts` | SQLite del Durable Object |
| IA | `backend/src/ai/` | Workers AI: LLM, STT y TTS |

## El camino del dinero

Es la secuencia que explica la propuesta de valor: el agente **prepara**, el
humano **autoriza**, Belo **ejecuta** y el sistema **verifica**.

```mermaid
sequenceDiagram
    actor U as Usuario
    participant APP as App Expo
    participant A as CardOpsAgent (DO)
    participant E as Motor determinista
    participant M as MCP Belo
    participant B as 2FA Belo

    U->>APP: "Pasa 40.000 ARGt a USDT"
    APP->>A: POST /api/agent/chat
    A->>E: intentRouter + liquidez + guardrails
    E-->>A: viable / bloqueado
    A->>M: belo_preview_swap
    M-->>A: cotización y comisión
    A-->>APP: propuesta inmutable
    APP->>U: Hoja de revisión (montos, destino, reserva)
    U->>APP: Autorizar
    APP->>A: POST /api/operations/:id/authorize
    A->>M: belo_confirm_swap
    M->>B: solicitud de aprobación
    B-->>U: aprobar en la app de Belo
    U->>APP: "Ya aprobé, verificar"
    APP->>A: POST /api/operations/:id/verify
    A->>M: belo_get_transaction
    M-->>A: receipt real
    A-->>APP: comprobante + saldos actualizados
```

Fuente: [`docs/diagrams/02-secuencia-dinero.mmd`](diagrams/02-secuencia-dinero.mmd).

## Estados de una propuesta

Estados reales del dominio (`src/demo/types.ts`):

```mermaid
stateDiagram-v2
    [*] --> pendingApproval
    pendingApproval --> blocked: guardrail o liquidez insuficiente
    pendingApproval --> awaiting_2fa: usuario autoriza
    pendingApproval --> rejected: usuario rechaza
    awaiting_2fa --> executing: Belo acepta
    awaiting_2fa --> uncertain: sin respuesta o timeout
    uncertain --> confirmed: reconciliación exitosa
    uncertain --> failed: reconciliación fallida
    executing --> confirmed
    executing --> failed
    confirmed --> [*]
    failed --> [*]
    rejected --> [*]
    blocked --> [*]
```

Fuente: [`docs/diagrams/03-estados-propuesta.mmd`](diagrams/03-estados-propuesta.mmd).

## Pipeline determinista

```mermaid
flowchart TD
    MSG[Mensaje de chat o voz] --> IR[Intent Router<br/>0 tokens]
    IR --> SEL[Selección de herramientas<br/>según intención]
    SEL --> LLM[LLM con tool-calling]
    LLM --> ENG[Motor de liquidez<br/>y planificación]
    ENG --> GR{Guardrails}
    GR -->|pasa| PROP[Propuesta inmutable]
    GR -->|bloquea| BLOCK[Explicación + monto seguro]
    PROP --> OUT[Respuesta + tarjeta embebida]
    BLOCK --> OUT
    OUT --> POST[Guardrail post-LLM]
    POST --> USER[Usuario]
```

El router de intenciones (`backend/src/agent/intentRouter.ts`) clasifica el
turno antes de llamar al modelo y evita que una consulta de liquidez termine en
una búsqueda comercial. El guardrail post-LLM (`chatOrchestrator.ts`) corrige
afirmaciones sobre operaciones o metas que aún no se persistieron.

Fuente: [`docs/diagrams/04-pipeline-determinista.mmd`](diagrams/04-pipeline-determinista.mmd).

## Modelo de datos

Cada cuenta tiene su propio archivo SQLite dentro de su Durable Object.

| Tabla | Propósito |
| --- | --- |
| `proposals` | Propuestas inmutables y su estado (incluye 2FA) |
| `idempotency_records` | Evita duplicar autorizaciones |
| `ai_budget_ledger` | Gasto acumulado de IA en decimal |
| `pix_recipient_cache` | Caché de titulares de llaves Pix |
| `account_flags` | Preferencias, metas, compromisos e ingresos |
| `audit_events` | Bitácora de eventos |
| `offer_search_cache` | Ofertas con TTL de 6 horas |
| `financial_profile` | Perfil financiero con vigencia y fuente |
| `financial_cashflow_items` | Ingresos, gastos, deudas y cuotas |
| `belo_tx_analytics_cache` | Métricas deterministas del historial |

Fuente: [`docs/diagrams/05-modelo-datos.mmd`](diagrams/05-modelo-datos.mmd).

## API del Worker

| Método y ruta | Función |
| --- | --- |
| `GET /api/health` | Estado del servicio |
| `GET /api/belo/status` | Estado de la conexión con Belo |
| `POST /api/belo/connect` | Inicia OAuth PKCE |
| `POST /api/belo/disconnect` | Revoca la sesión |
| `GET /api/context` | Contexto financiero (saldos, metas, prioridades) |
| `POST /api/agent/chat` | Turno de chat |
| `POST /api/agent/voice` | Turno de voz (STT → agente → TTS) |
| `POST /api/operations/preview` | Crea una propuesta (`preview_*`) |
| `POST /api/operations/:id/authorize` | Autoriza y dispara el 2FA |
| `POST /api/operations/:id/verify` | Verifica el `receipt` real |
| `POST /api/operations/pix-terms` | Acepta términos de Pix |
| `GET /api/transactions/:id` | Comprobante de una transacción |
| `POST /api/goals/hunt` | Busca ofertas para una meta |
| `POST /api/goals/save` | Guarda una meta confirmada |
| `POST /api/goals/plan` | Planifica una meta |
| `POST /api/obligations/save` | Guarda compromisos |

Las rutas `/internal/*` (`/internal/context`, `/internal/chat`,
`/internal/voice`) son el contrato interno con el Durable Object.

## Entrypoints y despliegue

Hay dos entrypoints que comparten el mismo núcleo:

- `backend/src/index.ts` — variante basada en **Agents SDK** (`CardOpsAgent`
  extiende `Agent`).
- `backend/src/edgeWorker.ts` — entrypoint que usa `npm run deploy`, con
  `CardOpsAgent` como Durable Object y proxy `/api/*` → `/internal/*`.

Esta dualidad está documentada como limitación conocida y está en el roadmap
para unificarse. Para evaluar, el camino desplegado es `edgeWorker.ts`.

```bash
cd backend
npx wrangler deploy            # usa src/edgeWorker.ts
```

## Decisiones de arquitectura (ADRs)

| ADR | Decisión |
| --- | --- |
| [0001](adr/0001-dinero-decimal-bigint.md) | Dinero con `BigInt`, nunca punto flotante |
| [0002](adr/0002-cero-confirmaciones-al-llm.md) | Cero herramientas `confirm_*` expuestas al LLM |
| [0003](adr/0003-sqlite-por-cuenta-en-durable-object.md) | SQLite por cuenta en Durable Objects |
| [0004](adr/0004-router-de-intenciones-determinista.md) | Router de intenciones determinista antes del LLM |
| [0005](adr/0005-modo-dual-demo-live.md) | Modo dual Demo / Belo Live |
| [0006](adr/0006-cloudflare-first.md) | Arquitectura Cloudflare-first |

## Compromisos y riesgos conocidos

- **Latencia:** varias llamadas al MCP por turno (lecturas + preview) suman
  tiempo; se mitiga con caché y con inferencia secuencial.
- **Costo de IA:** acotado por el presupuesto de US$ 1.00; el modelo cae a un
  fallback determinista si se agota.
- **Dependencia del MCP:** los límites de Belo (vaults read-only, sin congelar
  tarjetas, rieles no soportados) son parte del producto y se comunican.
- **Dualidad de entrypoints:** riesgo de divergencia; ver roadmap.

# CardOps 4.0 — Especificación Conversacional & Integración Belo MCP

> **Agente financiero conversacional multimoneda sobre el MCP de Belo.**
> Conversa en lenguaje simple, protege tu liquidez con reglas claras y ejecuta operaciones reales con aprobación 2FA.

| Campo | Valor |
|---|---|
| Producto | CardOps (Evolución v3.0 → v4.0 Belo Agentic) |
| Contexto | Hackathon 30X × Makers — Belo: Banca agéntica |
| Base anterior | `CardOps_v3.0_Documento_Maestro_de_Producto.md`, `CardOps_v3.0_Especificacion_Funcional_PRD.md`, `CardOps_v3.0_UX_Flows_y_Arquitectura_de_Informacion.md`, `01_CardOps_3.0_Dark_Light_Editorial_V6_Design_System.md` |
| Estética vigente | Dark & Light Editorial V6 (sin rediseñar tokens ni jerarquía visual) |
| Estado | Especificación de evolución para implementación del MVP competitivo |

---

## 1. Qué cambia respecto a los documentos v3.0 anteriores

Los documentos v3.0 fueron diseñados para una **maqueta UI sin backend ni IA**. Esta especificación v4.0 conserva toda la arquitectura de seguridad, liquidez y diseño Editorial V6, pero evoluciona el producto hacia una **banca agéntica conversacional real** conectada a las **18 herramientas del MCP de Belo**.

| Área | Versión anterior (v3.0 / maqueta V6) | Evolución v4.0 (Conversacional + Belo MCP) |
|---|---|---|
| **Interacción principal** | Pantallas estáticas y chat `S-12` guiado sin LLM real (`QUICK_PROMPTS` fijos). | **Modo conversacional transversal:** LLM real con *tool-calling* en tono humano, natural y explicativo; desde cualquier tarjeta se puede abrir conversación en contexto. |
| **Conexión con Belo** | Prohibida en `Prompt_Maestro_Expo_UI_V6.md`; datos 100% en `src/demo/fixtures.ts`. | **Modo Dual:** **Belo Live** (conectado vía bridge al MCP de Belo) + **Modo Demo** como respaldo offline. |
| **Control de tarjetas (`S-19`)** | `app/tarjetas.tsx` con toggle simulado de congelar tarjeta. | **Retirado del flujo principal.** El MCP de Belo no expone control de tarjetas. Se reemplaza por protección de saldos, rieles y detección sobre movimientos reales. |
| **Metas y Alcancías (`S-11`, `S-16`)** | "Aporte simulado a meta" restando un saldo único en `US$`. | **Alcancías (`vaults`) en solo lectura** para progreso + **Operación real ejecutada vía MCP:** `swap` (`ARGt → USDT/USDC` para blindar ahorro y ganar `yield`), `transfer` o `pix_payout`. |
| **Aprobación y resultado (`S-17`)** | Estados locales (`confirmed`, `rejected`, `failed`, `uncertain`) sin operación real. | **2FA nativo de Belo:** `preview_*` → revisión humana en `ContributionSheet` → `confirm_*` → estado `awaiting_2fa` (link/notificación de Belo) → verificación de `receipt` real con `belo_get_transaction`. |
| **Monedas y público** | Centrado en un único perfil en `US$`. | **Multimoneda LATAM real:** `ARGt/ARS`, `USDT/USDC` (con `yield.rate`), `BRL` vía Pix y redes cripto habilitadas. |
| **Reglas del agente (`S-20`)** | Toggles pasivos en `app/preferencias.tsx`. | **Guardrails ejecutables:** tope máximo por operación, reserva mínima intocable, monedas protegidas y bloqueo de rieles no soportados (`CBU_USD`, `ACH`, `SEPA`). |

---

## 2. Principios innegociables (Seguridad + Tono Conversacional)

1. **Conversar sí, autorizar dinero por texto NO:** el usuario puede pedir cualquier análisis, simulación o cotización hablando natural, pero **ningún mensaje de texto ejecuta `belo_confirm_*`**. Toda operación monetaria abre la hoja estructurada (`ContributionSheet`) y exige confirmación explícita + 2FA de Belo.
2. **El agente no apuesta ahorros en activos volátiles:** para metas de corto plazo o protección de liquidez, el agente **nunca** propone cripto volátil (`BTC`, `ETH`, `SOL`). Solo propone proteger excedentes en dólares digitales (`USDT`/`USDC`) o ejecutar pagos autorizados (`transfer` / `pix_payout`).
3. **Liquidez real antes que deseo:** antes de generar cualquier `preview_*`, el motor valida:
   `Saldo disponible por moneda − Compromisos próximos − Reserva protegida − Guardrails = Saldo libre ejecutable`.
4. **Honestidad frente a límites de Belo:** si el usuario pide algo que el MCP no permite (congelar tarjeta, mover dinero dentro de un Vault, transferir a `CBU_USD`/`ACH`/`SEPA`, crear contacto o revertir una operación confirmada), el agente lo explica claro en tono humano y ofrece la alternativa válida.

---

## 3. Arquitectura e Integración con las 18 herramientas del MCP de Belo

```text
[ App Expo (React Native) ]
   │  HTTPS / JSON (src/services/beloClient.ts)
   ▼
[ Agent Bridge (Node.js / TypeScript) ]
   ├── 1. Orquestador Conversacional (LLM + System Prompt + Memoria de sesión)
   ├── 2. Motor de Liquidez y Guardrails (reglas equivalentes a selectors.ts)
   └── 3. Cliente MCP Belo (18 herramientas)
```

### Mapeo exacto de las 18 herramientas MCP

| Grupo | Herramientas MCP | Uso en CardOps 4.0 |
|---|---|---|
| **Contexto y Rendimientos** | `belo_get_balances`, `belo_list_vaults`, `belo_get_vault`, `belo_get_deposit_addresses` | Leer saldos reales por moneda, `yield.rate` y ganancias (`today`, `month`, `total`); leer alcancías en solo lectura para progreso; mostrar dirección de depósito si falta liquidez. |
| **Auditoría e Historial** | `belo_list_transactions`, `belo_get_transaction` | Alimentar `Actividad` y `Por revisar`; detectar recurrentes y posibles duplicados; obtener el `receipt` real tras confirmar una operación. |
| **Destinatarios y Rieles** | `belo_list_contacts`, `belo_get_contact`, `belo_get_transfer_networks`, `belo_find_pix_recipient`, `belo_get_pix_payout_price` | Resolver contactos guardados sin inventarlos; mostrar red, comisión y mínimo; verificar titular de llave Pix y cotización en `BRL`. |
| **Operaciones (2 pasos + 2FA)** | `belo_preview_swap` + `belo_confirm_swap`<br>`belo_preview_transfer` + `belo_confirm_transfer`<br>`belo_accept_pix_payout_terms` + `belo_preview_pix_payout` + `belo_confirm_pix_payout` | Cotizar primero (`preview_*`), mostrar desglose en `ContributionSheet` y ejecutar (`confirm_*`) disparando la aprobación 2FA de Belo. |

---

## 4. Los 6 Flujos de la App (Paso a Paso)

### Flujo F-01: Bienvenida, Conexión y Diagnóstico Conversacional (`S-01`, `S-02`, `S-03`)
1. El usuario elige **Conectar con Belo (Live)** o **Explorar en modo Demo** en `app/bienvenida.tsx`.
2. El bridge consulta `belo_get_balances`, `belo_list_vaults` y `belo_list_transactions`.
3. En **Inicio (`S-02`)**:
   * El **Hero** muestra el **Saldo libre ejecutable** (y un resumen de monedas + rendimiento activo, ej. `USDT · X% anual`), con acceso a **Ver desglose**.
   * Aparece un **Insight conversacional del agente** (breve, natural, con botón **"Hablar con el agente"**) resumiendo qué requiere atención hoy (ej. un cobro pendiente, rendimiento ganado o una oportunidad de proteger pesos libres).
   * Debajo, la lista de prioridades (`ListGroup`) agrupa lo accionable (posible duplicado, compromiso próximo, oferta compatible).

### Flujo F-02: Reglas Claras / Guardrails del Agente (`S-20` en `app/preferencias.tsx` y por chat)
1. El usuario puede configurar sus reglas tanto en **Preferencias** como conversando (*"No toques más de US$ 40 por operación y protege US$ 200 de reserva"*):
   * **Reserva mínima protegida** (intocable).
   * **Tope máximo por propuesta** (ej. US$ 50).
   * **Moneda preferida para gastar vs. moneda protegida** (ej. gastar `ARGt`, preservar `USDT` que rinde `yield`).
   * **Bloqueo automático ante cobros retrasados**.
2. Cada regla modificada devuelve confirmación clara y actualiza los guardrails usados por el LLM y el backend.

### Flujo F-03: Auditoría de Movimientos, Recurrentes y Posibles Duplicados (`S-04`, `S-05`, `S-06`, `S-10`)
1. `Movimientos > Actividad` muestra las transacciones reales de `belo_list_transactions` con su moneda y estado; al tocar una fila, consulta `belo_get_transaction` para abrir el comprobante (`receipt`).
2. `Movimientos > Compromisos` lista obligaciones próximas + reserva protegida.
3. `Movimientos > Por revisar` agrupa:
   * **Posible duplicado** detectado sobre movimientos reales → el usuario revisa ambos cargos y marca `Es legítimo` o `No lo reconozco` (o abre el chat para analizar qué hacer, aclarando que el agente no revierte cargos ya liquidados ni congela tarjetas vía MCP).
   * **Suscripción por optimizar** → comparador de planes (`S-10`) o pago puntual del compromiso si vence hoy.

### Flujo F-04: Protección Inteligente y Bloqueo por Regla (`S-16` Bloqueado — Escenario E)
1. Desde el chat (*"Pasa 40.000 ARGt a USDT para la laptop"*) o desde Metas, el usuario solicita mover un monto que supera el saldo libre o viola un guardrail (por ejemplo, por un cobro retrasado o un gasto esencial próximo).
2. El motor de liquidez detiene la operación **antes** de llamar a `belo_confirm_*`.
3. Se abre `ContributionSheet` en estado **Bloqueado**:
   * El agente explica en lenguaje simple qué regla frenó la operación y cuánto falta.
   * El botón **Autorizar** permanece deshabilitado.
   * Si hay un saldo libre menor válido, ofrece **"Editar monto"** al máximo seguro (sin ejecutar automáticamente) o **"Preguntar cómo resolverlo"** en el chat (donde puede mostrar `belo_get_deposit_addresses` para fondear).

### Flujo F-05: Operación Estrella 1 — Proteger Meta con Swap (`ARGt → USDT/USDC`) (`S-11`, `S-16`, `S-17`)
1. En **Metas**, las alcancías leídas con `belo_list_vaults` + el saldo asignado muestran el progreso real hacia la meta (ej. *Laptop US$ 799*). Se indica explícitamente que las alcancías son de seguimiento (solo lectura).
2. Cuando hay excedente libre en `ARGt`, el agente (en Inicio, Metas o Agente) explica en tono conversacional: *"Tienes ARGt libres sin comprometer tu alquiler. Si los pasamos a USDT, proteges el valor de tu laptop y sumas X% anual."*
3. Al tocar **Revisar conversión**, el bridge llama a **`belo_preview_swap`**.
4. `ContributionSheet` (`S-16`) muestra:
   * Monto a debitar (`ARGt`), monto estimado a recibir (`USDT`), cotización y comisión.
   * `Saldo libre antes → después`, `Progreso de meta antes → después` y `Reserva protegida` intacta.
5. El usuario toca **Autorizar** → el bridge llama a **`belo_confirm_swap`**.
6. La hoja pasa a **`awaiting_2fa`** (`S-17`): muestra la instrucción clara para aprobar la notificación en la app de Belo / abrir el enlace de aprobación 2FA e ingresar el código de correo.
7. Al tocar **"Ya aprobé, verificar"**, el bridge consulta `belo_get_transaction` / `belo_get_balances`, valida la ejecución real y muestra el comprobante (`receipt`) y los saldos actualizados.

### Flujo F-06: Operación Estrella 2 — Pago / Envío Cross-Border (`Transfer` o `Pix Payout`) (`S-12`, `S-16`, `S-17`)
1. El usuario pide en el **Agente** (o desde una oferta/compromiso): *"Págale 150 BRL por Pix a esta llave"* o *"Transfiere 20.000 ARGt a @belotag / contacto"*.
2. **Resolución previa:**
   * Para **Pix**: `belo_find_pix_recipient` (muestra nombre del titular real para evitar errores) + `belo_get_pix_payout_price` → valida liquidez/guardrails → `belo_preview_pix_payout` (y `belo_accept_pix_payout_terms` si aplica).
   * Para **Transfer**: `belo_list_contacts` + `belo_get_transfer_networks` → valida que el destino no sea un riel no soportado (`CBU_USD`, `ACH`, `SEPA`, etc.) → `belo_preview_transfer`.
3. El agente responde en tono conversacional resumiendo titular, comisión, moneda debitada y si afecta o no tus metas, junto a una **tarjeta embebida** con botón **"Revisar y autorizar"**.
4. Se abre `ContributionSheet` → usuario toca **Autorizar** → `belo_confirm_*` → **2FA de Belo** → verificación real con `belo_get_transaction`.

---

## 5. Actualizaciones sugeridas en la UI y el Frontend

Estas modificaciones mantienen intacto el Design System **Dark & Light Editorial V6** (sin container soup, sin gradientes ruidosos, misma tipografía y tokens), adaptando solo lo necesario para el flujo conversacional + Belo MCP:

### 5.1. Pantalla `Agente` (`app/(tabs)/agente.tsx`) — Corazón conversacional
* **Reemplazar el aviso demo estático** (`"Conversación guiada demo..."`) por un indicador discreto de modo y seguridad: `"CardOps · Solo apruebas tú con 2FA de Belo"` (o indicador de modo Live/Demo).
* **Prompts rápidos contextuales reales (`QUICK_PROMPTS`):** actualizar los 3 chips por intenciones multimoneda y de MCP reales:
  * `"¿Cuánto saldo libre real tengo hoy?"`
  * `"Proteger ARGt libres en USDT"`
  * `"¿Cuánto rendí este mes?"`
  * `"Pagar por Pix o transferir"`
* **Ampliar las tarjetas embebidas (`embeddedObject.kind`) en el hilo del chat:** además de `intent_summary`, `offer_preview`, `plan_preview` y `proposal_preview`, agregar tarjetas limpias Editorial V6 para:
  * `balance_summary`: desglose rápido multimoneda + `yield.rate` por moneda.
  * `swap_preview` / `transfer_preview` / `pix_preview`: resumen del `preview_*` con CTA compacto **"Revisar operación"** que abre `ContributionSheet`.
  * `guardrail_block`: explicación clara de por qué se frenó la solicitud + CTA **"Ajustar monto"** o **"Ver cómo fondear"** (`deposit_addresses`).
  * `tx_receipt`: tarjeta con el comprobante real tras aprobar el 2FA.
* **Estado de "pensando / consultando Belo":** mostrar un indicador sutil en texto (`"Consultando saldos y cotización en Belo..."`) mientras el bridge ejecuta las herramientas de lectura o `preview_*`.

### 5.2. `ContributionSheet.tsx` (`src/components/finance/ContributionSheet.tsx`) — Revisión + 2FA Real
* **Generalizar títulos y filas según tipo de operación (`swap` | `transfer` | `pix_payout` | `demo_contribution`):**
  * Mostrar explícitamente: **Envías / Debitas**, **Recibe / Destino** (con titular Pix o `@belotag`), **Cotización / Red**, **Comisión** y **Reserva protegida** intacta.
* **Nuevo estado `awaiting_2fa` en `S-17`:**
  * Evolucionar la rama `uncertain` actual para mostrar:
    * Título: **"Confirma en Belo (2FA)"**
    * Explicación: *"Te enviamos la solicitud de aprobación a Belo. Revisa monto y destino e ingresa el código de tu correo."*
    * CTA primario: **"Abrir aprobación en Belo"** (si `approvalUrl` existe, abrir con `expo-linking` / `expo-web-browser`).
    * CTA secundario: **"Ya aprobé, verificar estado"** (consulta `belo_get_transaction` / `belo_list_transactions`).

### 5.3. `Inicio` (`app/(tabs)/index.tsx`) y `HeroBalance`
* **Desglose multimoneda en el Hero o en `HomeSheets` (`breakdown`):**
  * Mantener el número grande limpio en el Hero (`Saldo libre estimado` en moneda principal o USD equivalente), y agregar una línea meta sutil debajo con el **rendimiento activo** (ej. `USDT rindiendo X% anual · +US$ Y este mes`) y botón **"Preguntar al agente ›"** además de **"Ver desglose ›"**.
* **Botón contextual de conversación en tarjetas clave:** al abrir el detalle de una oferta, cobro retrasado o anomalía en `HomeSheets`, añadir un botón secundario **"Conversar con el agente"** que navegue a `/(tabs)/agente` precargando el contexto de ese ítem.

### 5.4. `Metas` (`app/(tabs)/metas.tsx`)
* **Mostrar Alcancías de Belo (`belo_list_vaults`) en solo lectura:** una sección/fila discreta bajo `Mi objetivo` mostrando las alcancías sincronizadas desde Belo con la etiqueta `"Solo lectura · Belo"`.
* **Cambiar el CTA de aporte:** en vez de `"Simular aporte"`, usar **"Proteger saldo para meta (Swap)"** (cuando haya excedente en moneda local) o **"Pagar oferta con Belo"** (si ya está al 100% y el comercio acepta Pix/transfer).

### 5.5. `Movimientos` (`app/(tabs)/movimientos.tsx`) y `Tarjetas` (`app/tarjetas.tsx`)
* **Eliminar el acceso principal a `app/tarjetas.tsx`** (o archivarlo fuera del flujo competitivo) para no prometer congelamiento de tarjetas que Belo MCP no soporta.
* **En `Actividad` y `Por revisar`:** mostrar badge de moneda real (`ARGt`, `USDT`, `BRL`) y al tocar cualquier movimiento ver los campos reales del `receipt` de Belo (contraparte, red/CVU/Pix, comisiones e impuestos).

### 5.6. `Preferencias` (`app/preferencias.tsx`)
* Agregar bloque **"Reglas del agente (Guardrails)"** con edición rápida de:
  * **Tope por operación**
  * **Reserva mínima protegida**
  * **Monedas protegidas**
* Agregar selector **"Fuente de datos: Belo MCP (Live) / Demo local"** en lugar de depender únicamente del badge `DEMO` en `ScreenHeader`.

### 5.7. Capa de Datos y Servicios (`src/`)
* Crear `src/services/beloClient.ts` para hablar con el bridge.
* Extender `src/demo/types.ts` (o `src/domain/types.ts`) para soportar multimoneda (`currency`, `yield`), `ProposalKind` (`swap` | `transfer` | `pix_payout`), `approvalUrl`, `beloTxId` y `AgentGuardrails`.
* Reutilizar `src/demo/selectors.ts` (manteniendo sus tests de invariantes en `src/tests/financialInvariants.test.ts` pasando al 100%) para que las reglas matemáticas funcionen igual tanto con datos reales de Belo como en modo demo.

---

## 6. Checklist sugerido de ejecución

1. **Hito A — Bridge + MCP Belo:** levantar el servidor Node/TS que conecta con las 18 herramientas de Belo y expone `/context`, `/agent/chat`, `/operations/preview`, `/operations/confirm` y `/transactions/:id`.
2. **Hito B — Dominio Multimoneda + Guardrails en Frontend:** extender `types.ts`, `selectors.ts` y `preferencias.tsx` sin romper los tests actuales.
3. **Hito C — Agente Conversacional + `ContributionSheet` 2FA:** conectar `agente.tsx` al LLM con *tool-calling* y adaptar `ContributionSheet.tsx` para `swap` / `transfer` / `pix_payout` + `awaiting_2fa` + `receipt`.
4. **Hito D — Pulido de `Inicio`, `Metas` y `Movimientos` + Retiro de `tarjetas.tsx`:** conectar lecturas reales (`balances`, `vaults`, `transactions`, `contacts`) y ensayar la demo de punta a punta.

# CARDOPS — AUDITORÍA DE CONTEXTO FINANCIERO, INTENCIÓN Y MEMORIA PERSISTENTE

**Fecha de auditoría:** 2026-11-29  
**Alcance:** Agente conversacional financiero CardOps (Chat + Voz), motor determinista y persistencia en Cloudflare Durable Objects SQLite.  
**Restricción económica aplicada:** Inspección estática + ejecución de suites locales con mocks en memoria.  
**Llamadas a servicios externos (Workers AI / Belo MCP / Serper / Browser):** `0`  
**Coste total incurrido en auditoría:** `US$ 0.00` (Presupuesto objetivo: `US$ 0.00` / Máximo autorizado: `US$ 1.00`)

> **Estado de implementación (2026-11-29):** Las mejoras **M-01 → M-06** ya están implementadas y validadas localmente. La batería de **18+1 pruebas deterministas** pasa en verde y los dos `tsc --noEmit` (backend y frontend) compilan sin errores. Pendiente únicamente **M-07** (insights proactivos, P2) y la validación manual con Belo real de los parámetros de paginación del MCP.

---

## 1. Causa raíz de los problemas observados

### 1.1 Problema 1: Respuesta de búsqueda comercial ante consulta de liquidez y viabilidad financiera
- **Caso real:** En el contexto de la meta *«Notebook para programación»* (US$ 800, plazo máximo 4 meses), el usuario preguntó:  
  *«¿Y crees que pueda llegar a fin de mes o crees que pueda llegar a comprarlo teniendo en cuenta mi estado financiero?»*  
  El agente respondió:  
  *«Analicé 7 resultados recientes en vivo y descarté 7 por superar tu techo de US$800, marca o falta de precio final cerrado. No encontré ofertas compatibles con tus criterios de búsqueda».*
- **Causas raíz comprobadas en código:**
  1. **Acoplamiento semántico en la herramienta `evaluate_goal_and_hunt_offers`:** En `backend/src/agent/chatOrchestrator.ts` (líneas 277–297), el registro `CARDOPS_SEMANTIC_TOOLS` define una única herramienta para metas activas cuyo nombre (`evaluate_goal_and_hunt_offers`) y descripción combinan *«evaluar una meta y calcular la brecha frente al saldo libre»* con *«buscar ofertas y precios reales recientes en la web (Google Shopping / tiendas)»*. **No existe ninguna herramienta semántica dedicada a evaluar capacidad de ahorro, viabilidad en meses o flujo de efectivo a fin de mes.**
  2. **Sesgo inducido por `<META_EN_FOCO>` y restricción en `buildSystemPrompt`:** Cuando el usuario conversa desde la pantalla de detalle de meta (`app/intencion.tsx`, líneas 272–276) o con foco en una meta, `CardOpsChatOrchestrator.handleChatTurn` inyecta el bloque `<META_EN_FOCO>` (`chatOrchestrator.ts`, líneas 690–701). Simultáneamente, `buildSystemPrompt` (`chatOrchestrator.ts`, línea 396) instruye: *«NO gastes turnos llamando `get_financial_overview` ni `get_recent_transactions`»*. Ante la pregunta *«¿crees que pueda llegar a comprarlo?»*, el modelo selecciona `evaluate_goal_and_hunt_offers` por ser la única herramienta asociada a evaluar la meta en foco.
  3. **Plantilla robótica literal en `GoalHunterSpecialist.evaluateAndHuntAsync`:** En `backend/src/operations/specialists.ts` (línea 374), cuando ninguna oferta cumple el filtro, el especialista devuelve literalmente la cadena:
     ```ts
     summary = `Analicé ${evaluatedOffers.length} resultados recientes en vivo y descarté ${discardedCount} por superar tu techo de US$ ${centsToDecimalString(mergedGoal.ceilingCents)}, marca o falta de precio final cerrado.`;
     ```
     El paso de síntesis final (`chatOrchestrator.ts`, líneas 872–900) toma ese resultado de herramienta como eje de la respuesta y omite responder si el usuario llega a fin de mes o si su capacidad de ahorro soporta los US$ 800 en 4 meses.

### 1.2 Problema 2: Afirmación prematura de actualización de meta con propuesta pendiente
- **Caso real:** El agente afirmó haber actualizado la meta cuando el cambio era todavía una propuesta (`GoalDraftProposal`) pendiente de confirmación del usuario en la UI.
- **Causas raíz comprobadas en código:**
  1. **Ausencia de guardrail post-respuesta para borradores de metas:** En `backend/src/agent/chatOrchestrator.ts` (líneas 914–924), el filtro anti-alucinación solo intercepta afirmaciones sobre cotizaciones monetarias (`claimsQuote` contra `turnEffects.activeProposal?.status !== "pendingApproval"`). **No existe validación equivalente** cuando `turnEffects.embeddedObject?.kind` es `"goal_update_preview"` o `"goal_draft_preview"` (`persistedYet: false`) y el LLM redacta *«Acabo de actualizar tu meta»* o *«Ya quedó actualizado el plazo»*.
  2. **Falta de instrucción `guidance` en el retorno exitoso de `propose_goal_draft_or_update`:** En `chatOrchestrator.ts`, cuando faltan datos en modo `create` (líneas 1390–1396) sí se devuelve `guidance: "NO digas que creaste la meta..."`, pero cuando el borrador se construye en modo `create`, `update` o `archive` (líneas 1314–1318, 1442–1446 y 1499–1503), solo retorna `{ status: "UPDATE_PREVIEW_READY_FOR_USER_CONFIRMATION", persistedYet: false, draft }` sin recordatorio explícito para el turno de síntesis.
  3. **Mutación colateral silenciosa en `huntGoalOffers`:** En `backend/src/operations/engine.ts` (línea 307) y `backend/src/operations/specialists.ts` (líneas 353–355 y 585–587), `evaluateAndHuntAsync` recibe `persistGoal: true` por defecto y ejecuta `this.saveGoalExplicitly("upsert", mergedGoal)` durante una búsqueda de ofertas, persistiendo cambios de `brand` o `ceilingCents` en SQLite sin confirmación del usuario.

---

## 2. Errores adicionales comprobados en la inspección estática

| ID | Severidad | Archivo y líneas | Descripción técnica del error comprobado |
| :--- | :--- | :--- | :--- |
| **E-01** | Crítica | `backend/src/agent/chatOrchestrator.ts` (L277–297, L690–701) | Sesgo de selección hacia `evaluate_goal_and_hunt_offers` en consultas de liquidez/viabilidad cuando existe una meta activa o en foco. |
| **E-02** | Crítica | `backend/src/agent/chatOrchestrator.ts` (L914–924, L1499–1503) | Sin guardrail anti-alucinación cuando una creación/modificación/archivo de meta queda en estado borrador pendiente (`persistedYet: false`). |
| **E-03** | Alta | `backend/src/operations/specialists.ts` (L315–323, L353–355) | **Sobreescritura y doble conteo de fondos en metas:** `evaluateAndHuntAsync` asigna `reservedCents: vaultReservedCents` (suma total de todas las alcancías de Belo) a cualquier meta evaluada y la persiste. Si el usuario tiene 2 metas, ambas reclaman el 100% del mismo saldo en alcancías. |
| **E-04** | Alta | `src/services/beloClient.ts` (L257–282) y `backend/src/edgeWorker.ts` (L902–906) | **Pérdida de contexto al cambiar de Chat a Voz:** `sendVoiceTurn` no transmite `contextScope` ni lee `goalThreads[goalId]`, provocando que Voz use siempre el hilo `general` e ignore la memoria reciente de la meta activa (`agent_mem_${accountId}_goal_${goalId}`). |
| **E-05** | Media | `backend/src/belo/mappers.ts` (L171–237) | **Pérdida de metadatos contables al mapear transacciones de Belo:** `mapBeloTransactions` convierte `createdAt` en `dateLabel` corto (`"20 nov"`) y descarta `tx.type` (`swap`, `deposit`, `transfer`, `pix_payout`) y la dirección exacta del flujo, impidiendo cálculos deterministas fiables de ventanas de 3–6 meses, conversiones de divisas y transferencias propias. |
| **E-06** | Media | `backend/wrangler.jsonc` (L4), `backend/package.json` (L8), `src/index.ts`, `src/edgeWorker.ts` | **Dualidad de entrypoints en el Worker:** `wrangler.jsonc` define `"main": "src/index.ts"` (`CardOpsAgent extends Agent`), mientras `npm run deploy` publica `src/edgeWorker.ts` (`CardOpsAgent extends DurableObject`). Ambos comparten `AccountRepository`, `CardOpsFinancialService` y `CardOpsChatOrchestrator`, por lo que toda mejora debe implementarse en esos módulos compartidos (y mantener paridad en el endpoint `/internal/voice`). |

---

## 3. Inventario del sistema actual y reutilización

### 3.1 Componentes existentes que debemos reutilizar (sin duplicar)
1. **Núcleo aritmético exacto:** `src/domain/decimalMoney.ts` (`BigInt` escalado sin punto flotante, conversión multimoneda a centavos USD y formateo nativo).
2. **Liquidez y Guardrails deterministas:** `src/domain/guardrails.ts` (`computeAuthoritativeLiquidity`, `evaluateAuthoritativeGuardrails`, `detectPossibleDuplicateTransactions`).
3. **Persistencia SQLite por cuenta autenticada:** `backend/src/storage/repository.ts` (`AccountRepository` sobre `this.ctx.storage.sql` en el Durable Object `CardOpsAgent`).
4. **Orquestador conversacional unificado (Chat + Voz):** `backend/src/agent/chatOrchestrator.ts` (`CardOpsChatOrchestrator`, límite secuencial de rondas, control duro de presupuesto `ai_budget_ledger` de US$ 1.00 y bloqueo pre-LLM de confirmaciones por texto).
5. **Arquitecto estructurado de metas:** `backend/src/agent/goalPlanner.ts` (`planStructuredGoal` con fallback 100% determinista sin IA).
6. **Especialistas deterministas:** `backend/src/operations/specialists.ts` (`SecurityGuardianSpecialist`, `GoalHunterSpecialist`, `ObligationsReconciliationSpecialist`).
7. **Pipeline multimodal de Voz:** `backend/src/ai/voicePipeline.ts` + `src/components/finance/VoiceSessionModal.tsx` (STT Nova-3 → Whisper-v3-Turbo, TTS Aura-2-ES → Web Speech, Barge-In y tarjetas interactivas).

### 3.2 Estado de funcionalidades (Implementadas vs. Parciales vs. Faltantes)

| Área auditada | Estado actual | Qué existe hoy | Qué falta |
| :--- | :--- | :--- | :--- |
| **System prompt** | Parcial | Identidad latina cercana, reglas de seguridad Belo y `<ESTADO_ACTUAL_BELO>`. | Reglas explícitas de desambiguación intención comercial vs. financiera, manejo de incertidumbre, anti-exclamaciones excesivas y estado borrador de metas. |
| **Clasificación de intenciones** | Parcial | Solo regex para confirmación (`isDirectChatConfirmationAttempt`) y texto vago en `goalPlanner.ts`. | Clasificador determinista de las 12 intenciones financieras/operativas/comerciales en el flujo principal de chat/voz. |
| **Selección de herramientas** | Parcial | 11 tools semánticas sin `confirm_*` (garantía HITL sólida). | Desacoplar búsqueda comercial de evaluación financiera, filtrar tools irrelevantes por intención y añadir tools de perfil/flujo/viabilidad. |
| **Gestión de metas** | Parcial | Creación guiada, borradores `GoalDraftCard`, edición y archivo. | Evitar persistencia colateral en `huntGoalOffers`, asignar ahorro por meta sin duplicar alcancías y detectar colisión de fondos entre metas. |
| **Memoria conversacional** | Implementada (con brecha menor) | Últimos 4 turnos resumidos en `account_flags` (`agent_mem_*`) separados por hilo `general` y `goal_*`. | Sincronizar `contextScope` en modo Voz para compartir memoria de hilos de metas con Chat. |
| **Memoria / Perfil financiero** | Faltante / Muy básica | Solo guarda `user_preferred_name` y arreglos JSON planos de `goals`, `commitments` e `incomes` en `account_flags`. | Perfil persistente estructurado (situación/modalidad laboral, estabilidad, frecuencia, gastos/ingresos fuera de Belo, deudas/cuotas, reserva deseada) con moneda, fuente, confirmación, incertidumbre y vigencia (`valid_until_iso`). |
| **Integración con Belo** | Implementada | OAuth PKCE + Bearer, saldos, yields, alcancías read-only, previews (swap/transfer/Pix), 2FA y verificación. | Paginación acotada de movimientos históricos (3–6 meses con caché SQLite) y preservación de `type`, signo e ISO timestamp en el mapeo. |
| **Inteligencia sobre movimientos** | Parcial | Excluye swaps básicos por texto en conciliación y detecta cargos idénticos en la misma fecha. | Clasificación determinista de ingresos recurrentes/salarios vs. variables, transferencias propias, reembolsos, conversiones FX, mediana/promedio/variabilidad y tasa histórica de ahorro. |
| **Financial Context Gate** | Faltante | Solo existe validación de campos de producto al crear meta (`missingFields` en `propose_goal_draft_or_update`). | Gate determinista previo a recomendaciones que evalúe suficiencia y vigencia de datos financieros, permita consultas simples sin fricción y guíe 1–2 preguntas progresivas naturales (aceptando rangos). |
| **Financial Planning Engine** | Parcial | Liquidez instantánea (`spendableCents`) y división lineal `target / months`. | Motor determinista con escenarios (conservador, promedio, favorable), calendario de cobros/vencimientos, prevención de doble descuento y catálogo de alternativas cuando una meta no es viable. |
| **Guardrails** | Implementada (monetaria) / Parcial (conversacional) | Tope duro US$ 1.00, rieles bloqueados, monedas protegidas, activos volátiles bloqueados y 2FA humano obligatorio. | Guardrail post-LLM para borradores de metas (`persistedYet: false`) y bloqueo de promesas financieras categóricas sin respaldo de datos. |
| **Recomendaciones proactivas** | Parcial | Alertas de duplicados, sugerencias de conciliación en Home (`getSmartPriorities` máx. 2). | Insights contextuales no intrusivos en conversación (desvío de gasto, vencimiento inminente, colisión entre metas, ritmo de ahorro flexible). |

---

## 4. Diagnóstico y diseño de Memoria Financiera Persistente (`Durable Objects SQLite`)

### 4.1 Diagnóstico del almacenamiento SQLite actual
En `backend/src/storage/repository.ts` (`AccountRepository.initSchema`, líneas 104–190), cada instancia del Durable Object `CardOpsAgent` (aislada por `accountId`) inicializa hoy **7 tablas**:
1. `proposals`: propuestas monetarias inmutables y estado 2FA.
2. `idempotency_records`: idempotencia de autorizaciones.
3. `ai_budget_ledger`: control decimal acumulado del presupuesto de Workers AI.
4. `pix_recipient_cache`: caché de titulares Pix.
5. `account_flags`: tabla clave-valor donde hoy se serializan como JSON plano `user_preferred_name`, `active_goals_list_json`, `active_commitments_list_json`, `active_incomes_list_json`, `active_offers_*` y `agent_mem_*`.
6. `audit_events`: bitácora de auditoría.
7. `offer_search_cache`: caché de búsquedas comerciales con TTL de 6 horas.

**Limitación actual:** No existen las tablas `financial_profile`, `income_sources`, `financial_obligations` ni `financial_insights`. Los arreglos JSON en `account_flags` carecen de moneda original, fecha de actualización por registro, fecha de vigencia (`valid_until_iso`), nivel de incertidumbre y diferenciación completa entre `belo_verified`, `user_declared` e `inferred`.

### 4.2 Por qué Durable Objects SQLite (`this.ctx.storage.sql`) es la mejor opción en Cloudflare
- **Cero infraestructura adicional y coste US$ 0.00:** Ya está habilitado mediante `"new_sqlite_classes": ["CardOpsAgent"]` en `backend/wrangler.jsonc`. Evita crear bases D1 externas, namespaces KV (consistencia eventual) o índices Vectorize (que exigirían llamadas extra a Workers AI para embeddings y devolverían aproximaciones en lugar de cifras exactas).
- **Privacidad y consistencia fuerte:** Cada usuario tiene su propio archivo SQLite aislado dentro de su Durable Object, con lecturas síncronas en 0 ms en el mismo hilo de ejecución que sirve tanto `/internal/chat` como `/internal/voice`.
- **Uso correcto frente a `this.setState` del Agents SDK:** `this.setState` transmite el estado por WebSocket a los clientes conectados; la información financiera sensible debe residir exclusivamente en SQLite del servidor (`this.ctx.storage.sql` vía `AccountRepository`), exponiendo al modelo o al cliente únicamente los resúmenes autorizados.

### 4.3 Esquema SQLite mínimo propuesto (sin duplicar ni romper lo actual)
Se añadirán **3 tablas normalizadas** en `AccountRepository.initSchema()`, manteniendo sincronizados los métodos `getStoredCommitments()` / `getStoredIncomes()` / `getStoredGoals()` existentes para preservar el 100% de compatibilidad con las pantallas actuales de la app móvil:

1. **`financial_profile`** *(1 fila por `account_id`)*:
   - Campos: `account_id PRIMARY KEY`, `occupation TEXT`, `work_modality TEXT` (`fixed_salary` | `freelance` | `mixed` | `business` | `unemployed` | `unknown`), `income_stability TEXT` (`stable` | `moderate` | `variable` | `unknown`), `pay_frequency TEXT` (`monthly` | `biweekly` | `weekly` | `per_project` | `irregular`), `typical_pay_days_json TEXT`, `preferred_emergency_reserve_cents INTEGER`, `preferred_reserve_currency TEXT`, `has_external_accounts INTEGER`, `external_monthly_income_range_min_cents INTEGER`, `external_monthly_income_range_max_cents INTEGER`, `external_monthly_expense_cents INTEGER`, `family_obligations_note TEXT`, `financial_preferences_json TEXT`, `source TEXT`, `confirmation_status TEXT`, `uncertainty_level TEXT`, `updated_at_iso TEXT`, `valid_until_iso TEXT`.
2. **`financial_cashflow_items`** *(unifica fuentes de ingreso, gastos esenciales/recurrentes/variables/extraordinarios, deudas, cuotas y vencimientos, tanto en Belo como externos)*:
   - Campos: `item_id PRIMARY KEY`, `account_id TEXT`, `item_type TEXT` (`income_fixed` | `income_variable` | `expense_essential` | `expense_recurring` | `expense_variable` | `expense_extraordinary` | `debt_installment`), `label TEXT`, `amount_decimal TEXT`, `currency TEXT`, `amount_usd_cents INTEGER`, `range_min_usd_cents INTEGER`, `range_max_usd_cents INTEGER`, `cadence TEXT` (`once` | `weekly` | `biweekly` | `monthly` | `quarterly` | `annual` | `irregular`), `next_date_iso TEXT`, `remaining_installments INTEGER`, `is_external_to_belo INTEGER`, `status TEXT` (`active` | `paid` | `credited` | `cancelled`), `source TEXT` (`belo_verified` | `user_declared` | `inferred`), `confirmation_status TEXT` (`confirmed` | `pending_confirmation` | `rejected`), `uncertainty_level TEXT` (`low` | `medium` | `high`), `updated_at_iso TEXT`, `valid_until_iso TEXT`.
3. **`belo_tx_analytics_cache`** *(caché efímera de resumen determinista sobre historial Belo de 3–6 meses)*:
   - Campos: `account_id PRIMARY KEY`, `window_days INTEGER`, `tx_count INTEGER`, `history_completeness TEXT` (`insufficient` | `partial` | `sufficient`), `metrics_json TEXT`, `computed_at_iso TEXT`, `expires_at_iso TEXT` (TTL corto de 15 min o invalidación al confirmar operación).

### 4.4 Ciclo de vida: Persistencia, Recuperación, Vigencia, Privacidad y Sincronización Chat/Voz
- **Persistencia con 0 inferencias extra:** El agente actualiza `financial_profile` y `financial_cashflow_items` dentro del mismo turno conversacional invocando herramientas validadas (`update_financial_profile`, `upsert_financial_item`, `delete_financial_profile_data`) cuando el usuario declara o corrige un dato. Además, un extractor determinista de respaldo captura correcciones numéricas explícitas si el modelo responde sin invocar tool.
- **Control de vigencia (`valid_until_iso`):**
  - Salario fijo / ocupación declarada: vigencia por defecto **90 días**.
  - Ingresos variables / gastos externos estimados: vigencia **35 días**.
  - Inferencias sobre Belo (`pending_confirmation`): vigencia **14 días** hasta ser confirmadas o descartadas.
  - Cuotas / deudas con fecha: vigentes hasta `next_date_iso` o liquidación.
  - Cuando `now > valid_until_iso`, el registro no se borra silenciosamente: pasa a estado `stale` y el *Financial Context Gate* solicita una reconfirmación breve (*«¿Sigues cobrando alrededor de US$ X al mes o cambió?»*) solo si una decisión actual depende de ese dato.
- **Recuperación compacta y selectiva:** Nunca se vuelca SQLite completo al prompt. `buildCompactFinancialDossier()` genera un bloque de **120 a 220 tokens** filtrando únicamente los datos vigentes relevantes para la intención detectada en el turno actual.
- **Privacidad y borrado:** Prohibición por esquema (Zod + sanitizador) de almacenar contraseñas, semillas, códigos 2FA, documentos de identidad o números completos de tarjeta/cuenta. Se incluye acción explícita de corrección puntual y borrado integral del perfil (`clearFinancialProfile(accountId)`).
- **Compartición exacta Chat ↔ Voz:** Ambos canales (`/internal/chat` y `/internal/voice` tanto en `CardOpsAgent.ts` como en `edgeWorker.ts`) leen la misma instancia de `AccountRepository` por `accountId`, y `VoiceSessionModal` enviará `contextScope` para compartir también la memoria del hilo activo.

---

## 5. Diseño de las mejoras funcionales clave

### 5.1 Clasificación determinista de las 12 intenciones y filtrado de herramientas (`Intent Router`)
Función pura `classifyFinancialTurnIntent(message, contextScope)` en TypeScript (0 tokens) que clasifica el turno antes de llamar al LLM en una o más de las 12 categorías requeridas:
1. `product_search` (*«Busca una notebook de US$ 800»*)
2. `affordability_eval` (*«¿Puedo permitirme una notebook de US$ 800?»*)
3. `goal_viability` (*«¿Puedo comprarla en cuatro meses?»*)
4. `month_end_liquidity` / `cashflow_projection` (*«¿Puedo llegar a fin de mes?»*)
5. `balance_inquiry` (*«¿Cuánto saldo libre tengo?»*)
6. `income_analysis` (*«¿Cuánto vengo ganando por mes?»*)
7. `expense_analysis` (*«¿En qué se me está yendo la plata?»*)
8. `financial_education` (*«¿Qué diferencia hay entre USDT y ARGt?»*)
9. `goal_modification` (*«Cambia el plazo de la meta a 6 meses»* / *«Guarda que gano US$ 1.200»*)
10. `simulation` (*«¿Qué pasa si ahorro US$ 150 por mes?»*)
11. `operation_prep` (*«Transfiérele 0.50 USDT a @ana»*)
12. `authorized_execution_attempt` (interceptado antes del LLM por el guardrail HITL actual).

**Regla de oro anti-secuestro:** `evaluate_goal_and_hunt_offers` (renombrada internamente / restringida a intención comercial) **solo se incluye en `tools` cuando el clasificador detecta intención comercial explícita (`product_search`)**. Tener `<META_EN_FOCO>` jamás habilita por sí solo la búsqueda web de tiendas.

### 5.2 Inteligencia determinista sobre movimientos de Belo (`TransactionIntelligence`)
Módulo puro en TypeScript que procesa el historial paginado de `belo_list_transactions` (ventana objetivo 90–180 días, máx. 3 páginas acotadas y cacheadas en `belo_tx_analytics_cache`):
- **Exclusiones contables estrictas:**
  - `type === "swap"` o pares simultáneos débito/crédito multimoneda → **conversión interna de divisas** (0 ingreso, 0 gasto).
  - Contraparte coincidente con titular/alias propio o auto-transferencia → **transferencia entre cuentas propias**.
  - Palabras clave/metadatos de devolución/reverso contra gasto previo → **reembolso** (netea gasto, no suma salario).
  - Movimientos `pending`, `awaiting_approval`, `failed` o marcados como `possible_duplicate` → excluidos de promedios consolidados (los pendientes de salida sí se reservan por prudencia en liquidez).
- **Cálculos estadísticos en `decimalMoney` / centavos enteros:** ingreso mensual promedio, **mediana mensual**, desviación/variabilidad (`low` < 15%, `moderate` 15–35%, `high` > 35%), ingreso conservador estimado ($\min(\text{mediana}, \text{P25})$ cuando es variable), gastos recurrentes vs. discrecionales y capacidad histórica de ahorro neto. Si el historial cubre < 25 días o < 4 movimientos externos, marca `historyCompleteness = "insufficient"` y evita extrapolar promedios falsos.

### 5.3 *Financial Context Gate* y Perfilado Progresivo
- **Sin fricción en consultas simples:** `balance_inquiry`, `financial_education` y `operation_prep` dentro de saldo libre no piden completar perfil.
- **Gate para `affordability_eval`, `goal_viability`, `month_end_liquidity` y `goal_modification`:** verifica determinísticamente: (1) liquidez actual en Belo, (2) ingresos vigentes y su estabilidad, (3) gastos esenciales/obligaciones próximas (incluyendo fuera de Belo), y (4) fondos comprometidos en otras metas + reserva protegida.
- **Comportamiento cuando faltan datos o están vencidos:** entrega primero un cálculo preliminar honesto con lo que sí consta en Belo (usando escenarios o rangos si el usuario dio cifras aproximadas como *«entre US$ 900 y US$ 1.200»*) y formula **máximo 1 o 2 preguntas conversacionales naturales** adaptadas al hueco más crítico, sin repetir preguntas ya respondidas y vigentes.

### 5.4 *Financial Planning Engine* y Alternativas Responsables
- Calcula en TypeScript: `averageMonthlyIncomeCents`, `conservativeMonthlyIncomeCents`, `expectedMonthlyExpensesCents`, `upcomingObligationsCents` (ponderadas por fecha de vencimiento vs. próxima fecha de cobro), `spendableNowCents`, `projectedMonthEndBalanceCents`, `monthlySavingsCapacity` (`conservative` / `average` / `favorable`), `goalRemainingCents`, `requiredMonthlySavingCents`, `estimatedCompletionDateIso` y `competingGoalsConflictCents`.
- **Cero doble descuento:** separa contablemente `reserveCents` (colchón intocable), `upcomingCommitments` (pagos pendientes del ciclo) y `allocatedGoalFunds` (asignación explícita por `goal.id`, nunca volcando toda la alcancía global a múltiples metas a la vez).
- **Cuando una meta no es viable** (ej. requiere US$ 200/mes y la capacidad conservadora libre es US$ 90/mes): genera opciones estructuradas respetando necesidades esenciales: extender plazo (ej. de 4 a 8–9 meses), reducir tope/gama, esquema de ahorro variable atado a cobros de proyectos, reasignar prioridad entre metas activas o posponer la compra hasta despejar una deuda próxima.

### 5.5 Personalidad Conversacional y Guardrails de Respuesta
- Tono de copiloto cercano, claro, profesional y empático en chat y voz: 1 a 3 oraciones concisas en voz, sin tecnicismos, sin optimismo artificial, sin exceso de signos de exclamación y sin narrar procesos internos.
- Reemplazo de plantillas robóticas en `specialists.ts` (ej. *«Por ahora no encontré una opción que encaje en tu presupuesto de US$ 800»* en lugar de *«Analicé 7 resultados recientes en vivo y descarté 7...»*).
- Nuevo guardrail post-síntesis en `chatOrchestrator.ts`: si hay un `goal_draft_preview` o `goal_update_preview` sin aplicar (`persistedYet: false`) y el texto afirma ejecución consumada (*«actualicé tu meta»*, *«ya cambié el plazo»*, *«quedó guardada»*), se normaliza automáticamente a *«Te preparé un ajuste para tu meta aquí abajo; confírmalo si te cierra»*.

---

## 6. Plan de mejoras priorizado y archivos involucrados

| Prioridad | ID | Mejora propuesta | Archivos y funciones principales | Complejidad |
| :--- | :--- | :--- | :--- | :--- |
| **P0** | **M-01** | **Intent Router determinista + desacoplamiento de búsqueda comercial:** separar intención financiera/liquidez/viabilidad de `product_search`, ocultar búsqueda web cuando no se piden ofertas y eliminar `persistGoal: true` automático en `huntGoalOffers`. | `backend/src/agent/intentRouter.ts` *(nuevo módulo ligero)*, `backend/src/agent/chatOrchestrator.ts` (`handleChatTurn`, `CARDOPS_SEMANTIC_TOOLS`), `backend/src/operations/specialists.ts` (`evaluateAndHuntAsync`) | Baja |
| **P0** | **M-02** | **Guardrail anti-alucinación para borradores de metas + plantillas naturales:** impedir afirmar que una meta ya se actualizó cuando está pendiente (`persistedYet: false`) y humanizar mensajes de `specialists.ts` y `buildSystemPrompt`. | `backend/src/agent/chatOrchestrator.ts` (`handleChatTurn`, `propose_goal_draft_or_update`, `buildSystemPrompt`), `backend/src/operations/specialists.ts` | Baja |
| **P0** | **M-03** | **Esquema SQLite de Perfil Financiero Persistente + vigencia y privacidad:** crear `financial_profile`, `financial_cashflow_items` y `belo_tx_analytics_cache` en `AccountRepository`, con metadatos de fuente/confirmación/incertidumbre/`valid_until_iso`, actualización, corrección y borrado. | `backend/src/storage/repository.ts` (`initSchema` + métodos CRUD tipados), `src/domain/contracts.ts` | Media |
| **P0** | **M-04** | **Financial Planning Engine + Context Gate determinista:** cálculo de flujo a fin de mes por fechas, escenarios (conservador/promedio/favorable), prevención de doble descuento/colisión entre metas, alternativas responsables y detección de 1–2 preguntas progresivas. | `src/domain/financialPlanningEngine.ts` *(o extensión en `src/domain/guardrails.ts`)*, `backend/src/operations/engine.ts`, `backend/src/agent/chatOrchestrator.ts` (tools `get_financial_context`, `update_financial_profile`, `assess_goal_feasibility`, `forecast_cash_flow`) | Media |
| **P1** | **M-05** | **Inteligencia determinista sobre movimientos de Belo (3–6 meses):** preservar `type`, dirección e ISO fecha en `mappers.ts`; paginar con caché SQLite; excluir swaps, transferencias propias, duplicados y pendientes; calcular mediana, promedio y variabilidad. | `backend/src/belo/mappers.ts` (`mapBeloTransactions`), `backend/src/operations/transactionIntelligence.ts` *(o en `specialists.ts`)* | Media |
| **P1** | **M-06** | **Sincronización completa Chat ↔ Voz:** enviar `contextScope` en `sendVoiceTurn`, compartir exactamente el mismo perfil SQLite y memoria de hilo en `CardOpsAgent.ts` y `edgeWorker.ts`. | `src/services/beloClient.ts` (`sendVoiceTurn`), `src/components/finance/VoiceSessionModal.tsx`, `backend/src/agent/CardOpsAgent.ts`, `backend/src/edgeWorker.ts` | Baja |
| **P2** | **M-07** | **Insights proactivos contextuales no intrusivos:** inyectar máximo 1 alerta relevante cuando exista vencimiento próximo crítico, gasto inusual o conflicto real entre metas activas. | `backend/src/agent/chatOrchestrator.ts`, `src/demo/selectors.ts` | Baja |

> **Estado por mejora (2026-11-29):**
> - ✅ **M-01 → M-06 implementadas.** Archivos reales creados/cambiados: `backend/src/agent/intentRouter.ts` *(nuevo)*, `src/domain/financialPlanningEngine.ts` *(nuevo)*, `backend/src/operations/transactionIntelligence.ts` *(nuevo)*, `backend/src/agent/chatOrchestrator.ts`, `backend/src/operations/specialists.ts`, `backend/src/operations/engine.ts`, `src/services/beloClient.ts`, `src/components/finance/VoiceSessionModal.tsx`, `app/(tabs)/agente.tsx`, `backend/src/agent/CardOpsAgent.ts`, `backend/src/edgeWorker.ts`.
> - ⏳ **M-07 pendiente** (P2, no requerida para los 18 escenarios).

---

## 7. Pruebas locales ejecutadas y diseño de la batería de 18 escenarios

### 7.1 Pruebas base ejecutadas durante esta auditoría (0 llamadas externas)
Se verificó previamente que las suites existentes usan exclusivamente `node:sqlite` en memoria (`:memory:`) y mocks deterministas (`vi.fn()`):
- **Backend (`npx vitest run` en `backend/`):** `14/14` pruebas aprobadas en `461 ms` (`test/engineAndSecurity.test.ts`).
- **Dominio y UI (`npx jest --watchAll=false`):** `17/17` pruebas aprobadas en `2/2` suites (`src/tests/domainAndGuardrails.test.ts` y `src/tests/financialInvariants.test.ts`).

### 7.1.1 Resultado final de la implementación (2026-11-29)
| Verificación | Resultado |
| :--- | :--- |
| `npx vitest run` en `backend/` | **33/33** ✅ (14 existentes + 19 nuevas de `financialContextAndMemory.test.ts`) |
| `npx jest --watchAll=false` (raíz) | **17/17** ✅ |
| `npx tsc --noEmit` en `backend/` | ✅ sin errores |
| `npx tsc --noEmit` en raíz (frontend) | ✅ sin errores |
| Coste incurrido | **US$ 0.00** (0 llamadas externas) |

### 7.2 Diseño agrupado de la nueva suite local (`backend/test/financialContextAndMemory.test.ts`)
Para minimizar consumo de CPU y tokens del agente de código, los **18 casos obligatorios** se agruparán en **4 bloques `describe` deterministas** sobre SQLite `:memory:` con mocks de `IBeloMcpPort` y `AgentInferenceProvider` (0 llamadas a red):

1. **Bloque A — Interpretación de intenciones, selección de herramientas y consultas sin bloqueo (Casos 1, 2, 17, 18):**
   - *(1)* «¿Puedo permitirme una notebook de US$ 800?» → ruta a `assess_goal_feasibility`, nunca expone ni invoca `evaluate_goal_and_hunt_offers`.
   - *(2)* «¿Puedo llegar a fin de mes?» → ruta a `forecast_cash_flow` con fechas de cobro y vencimiento.
   - *(17)* Usuario con ingresos y liquidez holgados → evaluación favorable directa sin bloqueos ni preguntas redundantes.
   - *(18)* Consulta general («¿Cuánto saldo tengo?» / educación financiera) → 0 exigencia de completar perfil financiero.
2. **Bloque B — Memoria persistente, vigencia, correcciones y compartición Chat ↔ Voz (Casos 4, 6, 7, 8, 14):**
   - *(4)* Gastos externos a Belo registrados se descuentan de la capacidad mensual de ahorro aunque el saldo en Belo parezca alto.
   - *(6)* Salario vigente en `financial_profile` → el Context Gate marca ingreso como conocido y prohíbe volver a preguntarlo.
   - *(7)* Salario con `valid_until_iso` vencido → marcado como `stale`, dispara 1 pregunta breve de reconfirmación antes de comprometer una meta grande.
   - *(8)* Usuario corrige sus ingresos («Ahora cobro US$ 1.400 fijos») → sobrescribe valor, actualiza `updated_at_iso` y `valid_until_iso` sin duplicar fuentes.
   - *(14)* Cambio de Chat a Voz con `contextScope: { kind: "goal", goalId }` → Voz recupera el mismo perfil SQLite y la memoria del hilo de la meta.
3. **Bloque C — Higiene contable de movimientos Belo e incertidumbre (Casos 3, 5, 9, 10):**
   - *(3)* Ingresos variables (freelance con dispersión alta) → el motor usa escenario conservador (mediana/P25) y nunca promete el promedio como garantizado.
   - *(5)* Historial insuficiente (< 4 movimientos o pocos días) → `historyCompleteness = "insufficient"`, activa Context Gate sin inventar ingresos.
   - *(9)* Transferencia desde cuenta bancaria propia hacia Belo → clasificada como fondeo propio, no como salario/ingreso neto.
   - *(10)* Swap `ARGt → USDT` o `USDT → BRL` → clasificado como conversión interna (efecto neto US$ 0 en ingresos y gastos).
4. **Bloque D — Planificación de metas, deudas, colisión de fondos y borradores pendientes (Casos 11, 12, 13, 15, 16):**
   - *(11)* Deuda/cuota con vencimiento antes del próximo cobro → reduce liquidez de fin de mes y frena compras inmediatas riesgosas.
   - *(12)* Meta con ahorro ya acumulado (`reservedCents > 0`) → descuenta correctamente lo acumulado del esfuerzo restante sin doble descuento.
   - *(13)* Dos metas activas compitiendo por la misma liquidez/alcancías → detecta colisión de fondos y evita asignar los mismos dólares dos veces.
   - *(15)* Propuesta de cambio de meta (`goal_update_preview`, `persistedYet: false`) → incluso si el mock del LLM devuelve «Acabo de actualizar tu meta», el guardrail post-respuesta lo corrige a «Te preparé un ajuste para tu meta» y SQLite mantiene intacta la versión previa hasta confirmación explícita.
   - *(16)* Meta incompatible con capacidad financiera (ej. US$ 800 en 4 meses con capacidad de US$ 70/mes) → diagnóstico honesto + alternativas concretas (ampliar plazo, bajar tope, ahorro variable) sin tocar gastos esenciales.

> **Nota:** Los 18 casos obligatorios (más 1 auxiliar del guardrail 15) están implementados en `backend/test/financialContextAndMemory.test.ts` y pasan en verde.

---

## 8. Limitaciones de la validación y resumen económico

### 8.1 Limitaciones de la validación actual
1. **Sin inferencia real en Workers AI durante esta fase:** De acuerdo con las restricciones obligatorias, no se ejecutaron llamadas reales a `@cf/openai/gpt-oss-120b`, `@cf/google/gemma-4-26b-a4b-it`, `@cf/deepgram/nova-3` ni `@cf/deepgram/aura-2-es`. La calidad prosódica final, los matices de redacción libre del LLM y el comportamiento ante transcripciones con ruido acústico real quedan pendientes para una prueba manual controlada por el titular una vez implementados los cambios.
2. **Sin invocación al MCP real de Belo:** Los esquemas de paginación y tipos de transacción se auditaron contra `backend/src/belo/schemas.ts`, `mappers.ts` y los fixtures verificados de `engineAndSecurity.test.ts`. Verificar en sesión manual real qué parámetros exactos de paginación (`offset`/`cursor`/`limit`) expone el endpoint productivo `https://b2b.belo.app/mcp` permitirá ajustar el límite óptimo de ventana histórica sin errores RPC.

### 8.2 Contabilidad de recursos y costes de esta revisión
- **Llamadas a Workers AI (LLM / STT / TTS):** `0`
- **Llamadas a Belo MCP / OAuth:** `0`
- **Llamadas a Serper / Browser Rendering:** `0`
- **Recursos adicionales de Cloudflare creados o desplegados:** `0`
- **Coste total estimado e incurrido:** **`US$ 0.00`**

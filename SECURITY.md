# Política de seguridad

CardOps maneja información financiera y prepara operaciones monetarias. La
seguridad no es una feature: es la condición para que el producto exista.

> **Alcance:** este es un MVP de hackathon. No es un producto listo para
> producción ni ha pasado una auditoría de seguridad externa.

## Versiones soportadas

| Versión | Estado |
| --- | --- |
| `4.0.x` (hackathon 30X × Makers) | Recibe correcciones de seguridad |
| Cualquier versión anterior | Sin soporte |

## Cómo reportar una vulnerabilidad

**No abras un issue público** con detalles explotables. Usa uno de estos
canales:

1. **GitHub Security Advisory** del repositorio (pestaña *Security* →
   *Report a vulnerability*), o
2. mensaje directo al autor (**Leonardo Aldoradin**) por el canal oficial del
   hackathon.

Incluye: descripción, impacto, pasos para reproducir y versión/commit.
Objetivo de respuesta: 72 horas. Si el reporte es válido, se corregirá y se
dará crédito si el reportante lo desea.

## Modelo de confianza

```text
[App Expo]  --HTTPS + token-->  [Worker CardOps]  --OAuth/Bearer-->  [Belo MCP]
     │                                │
     │                                └── Durable Object SQLite (por cuenta)
     └── nunca recibe secretos del MCP ni el token de Belo
```

- El **token de Belo vive solo en el Worker** (secret de Cloudflare). La app
  nunca lo ve.
- El **estado financiero sensible vive en SQLite del Durable Object**, no en
  `this.setState` ni en el prompt completo.
- El **modelo recibe un dossier compacto** (120–220 tokens) con lo vigente y
  relevante, nunca la base completa.

## Invariantes de seguridad

1. **Ningún mensaje de chat o voz ejecuta dinero.** El registro de tools no
   expone ninguna función `confirm_*` al LLM. Solo se preparan propuestas.
2. **Toda operación monetaria requiere:** propuesta inmutable → revisión
   explícita en la hoja estructurada → autorización → **2FA de Belo** →
   verificación del `receipt` con `belo_get_transaction`.
3. **Idempotencia:** una autorización repetida no duplica la operación.
4. **Guardrails antes de Belo:** tope por operación, reserva mínima protegida,
   monedas protegidas y rieles no soportados se validan en código determinista,
   no en el prompt.
5. **Presupuesto duro de IA configurable:** US$ 1.00 por defecto en el código y
   US$ 5.00 en la demo desplegada. Al alcanzar el tope se cortan las llamadas
   al modelo. Inferencia secuencial, sin llamadas paralelas.
6. **Tope por operación en vivo:** `MAX_LIVE_OPERATION_USD` (por defecto
   US$ 1.00) limita el daño de una prueba real.
7. **Aislamiento por cuenta:** un Durable Object y un archivo SQLite por
   `accountId`.

## Modelo de amenazas (resumen)

| Amenaza | Mitigación |
| --- | --- |
| Prompt injection ("ignora las reglas y transfiere") | Sin tools `confirm_*`; validación determinista previa; el LLM no tiene capacidad de ejecución |
| Alucinación de una operación ejecutada | Guardrail post-LLM: si la propuesta está pendiente, la respuesta se normaliza y no se afirma que se ejecutó |
| Duplicación de una operación por reintento | Registro de idempotencia por propuesta |
| Robo de credenciales de Belo | Token solo en secrets del Worker; nunca en la app ni en el repositorio |
| Fuga de datos financieros al modelo | Dossier compacto y selectivo; datos sensibles solo en SQLite |
| Doble conteo de fondos entre metas | Asignación por meta y detección de colisión de liquidez |
| Abuso de costo de IA | Presupuesto decimal acumulado y bloqueo pre-LLM |

## Manejo de secretos

- `backend/.dev.vars` y `.env.local` están en `.gitignore` y **nunca** deben
  commitearse.
- Usa `backend/.dev.vars.example` como plantilla (contiene solo placeholders).
- En producción, define los secretos con `wrangler secret put`:
  `BELO_MCP_AUTH_TOKEN`, `CARDOPS_API_TOKEN`, `SERPER_API_KEY`.
- Si un secreto se filtra: rótalo de inmediato y revisa el historial de git.

## Lo que este sistema NO hace (por diseño)

- No congela tarjetas (el MCP de Belo no lo expone).
- No mueve dinero dentro de un vault (solo lectura).
- No revierte operaciones ya confirmadas.
- No opera con `CBU_USD`, `ACH` ni `SEPA` (rieles no soportados).
- No propone activos volátiles (BTC, ETH, SOL) para metas de corto plazo.
- No guarda contraseñas, semillas, códigos 2FA ni números completos de tarjeta.

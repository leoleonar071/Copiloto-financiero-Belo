# Guion de demo

Objetivo: mostrar en **2 minutos** que el producto funciona y que la seguridad
es real, no una diapositiva.

## Antes de empezar

- Batería y notificaciones listas; modo avión desactivado.
- App abierta en **Modo Demo** (plan A, no depende de red ni de Belo).
- Si hay Belo Live: sesión conectada y 2FA a mano (plan B).
- Video pregrabado de respaldo (plan C) por si falla el proyector o la red.

## Guion (2 minutos)

| Tiempo | Qué haces | Qué dices |
| --- | --- | --- |
| 0:00 | Pantalla de bienvenida | "Tu banco te dice cuánto tienes, no si te alcanza. CardOps sí." |
| 0:10 | Inicio | "Este es el saldo libre ejecutable: no es el saldo total, ya descuenta compromisos, reserva protegida y tus reglas." |
| 0:25 | Pregunta en el chat: *"¿Puedo comprar una notebook de US$ 800 en 4 meses?"* | "No promete: calcula la brecha mensual y muestra escenarios conservador, promedio y favorable." |
| 0:45 | Pide: *"Pasa 40.000 ARGt a USDT"* | "Prepara una propuesta, no ejecuta. Mirá el desglose: monto, cotización, comisión y cómo queda tu reserva." |
| 1:05 | Autorizar → estado 2FA | "Acá se detiene: hace falta mi aprobación en Belo. El agente no puede saltarse este paso." |
| 1:20 | "Ya aprobé, verificar" → comprobante | "Verifica el receipt real contra Belo y recién ahí marca la operación como confirmada." |
| 1:35 | Intento que supera el tope | "Esto se bloquea antes de llamar a Belo. La regla se explica en lenguaje simple y se ofrece el monto máximo seguro." |
| 1:50 | Pix con titular | "Valida el titular real de la llave antes de confirmar: evita pagarle a la persona equivocada." |
| 2:00 | Cierre | "El agente conversa, el código decide, vos autorizás con 2FA." |

## Plan A — Modo Demo (sin credenciales)

```bash
npm install
npx expo start
```

En la app: **Explorar en modo Demo**. Los datos son ficticios y el flujo es
completo (propuesta, revisión, estados y comprobante simulado).

## Plan B — Belo Live

```bash
cd backend
cp .dev.vars.example .dev.vars   # completa BELO_MCP_URL y BELO_MCP_AUTH_TOKEN
npm install
npm run dev                      # http://localhost:8787
```

```bash
# en la raíz, otra terminal
npm install
npx expo start
```

En la app: **Conectar con Belo** y completa el OAuth/2FA. Mantén
`MAX_LIVE_OPERATION_USD=1.00` para una demo segura.

## Plan C — Si algo falla

1. Video pregrabado de 2 minutos (mismo guion).
2. Capturas en `docs/assets/` (Inicio, chat, propuesta, bloqueo, comprobante).
3. Si falla solo Belo: continúa en Modo Demo; el flujo y la seguridad son los
   mismos.

## Preguntas que pueden hacerte

- **"¿Y si le digo que ignore las reglas?"** → No hay tools de confirmación
  expuestas; el modelo no puede ejecutar. Se puede probar en vivo.
- **"¿De dónde sale el saldo libre?"** → `src/domain/guardrails.ts`; mostralo
  en pantalla o en el código.
- **"¿Cuánto cuesta cada conversación?"** → Presupuesto duro de US$ 1.00
  acumulado, con corte automático.
- **"¿Funciona sin internet?"** → El Modo Demo sí; Live depende de Belo.
